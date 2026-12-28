/* ================= طبقة المزامنة مع السيرفر (Supabase) =================
   البرنامج يفضل شغال أوفلاين بالكامل: كل كتابة تتحفظ محلياً أولاً، وتتسجل في
   طابور «للرفع». لما النت يبقى موجود الطابور يترفع، وبعدها بنسحب أي تغييرات
   جديدة من السيرفر. التعارض: الأحدث يفوز على مستوى الصف الواحد. */
window.Sync = (function () {
  // إعدادات السيرفر مثبتة جوه البرنامج — مفيش خانات للمستخدم يكتبها
  const SUPABASE_URL = 'https://vfmkmpgwvbevtkcmmjew.supabase.co';
  const SUPABASE_KEY = 'sb_publishable_SjsR9IoipVHOilSQCpAbeA_76E24ppz';

  const TABLES = ['settings', 'classes', 'students', 'subjects', 'committees', 'schedule', 'grades', 'locks'];
  const DATA_TABLES = ['settings', 'subjects', 'committees', 'schedule'];
  const SYNCED = TABLES.concat(['audit']);
  const CFG_KEY = 'mc_sync_cfg';
  const SESSION_KEY = 'mc_sync_session';
  const DEVICE_KEY = 'mc_device_id';
  const PULL_KEY = 'mc_sync_lastpull';
  const EMAIL_DOMAIN = '@menshawy.local';

  let cfg = null, session = null, busy = false, busySince = 0, timer = null, watchdogTimer = null, applyingRemote = false;
  /* فرق ساعة الجهاز عن السيرفر (بالمللي ثانية) — بناخده من هيدر Date */
  let skewMs = 0, serverTimeSeen = null;
  let authLostHandler = null;
  const state = { configured: false, signedIn: false, online: navigator.onLine, pending: 0, lastSync: null, error: '', running: false, errors: [], lastPulled: null, pullStats: {} };

  /* سجل أخطاء المزامنة: بنسجّل كل جدول فشل وسببه، بدل ما الخطأ يتخفي */
  function clearErrors() { state.errors = []; state.pullStats = {}; state.futureRows = 0; state.filledEmpty = 0; state.keptLocal = 0; state.skippedEmpty = 0; state.casSkipped = 0; state.writeMismatch = 0; }
  function noteError(op, table, e) {
    const msg = (e && e.message) ? String(e.message) : String(e || 'خطأ غير معروف');
    const status = (e && e.status) || 0;
    const key = op + '|' + table + '|' + status + '|' + msg;
    if (state.errors.some(x => x.key === key)) return;
    state.errors.push({ key, op, table, status, msg, at: new Date().toISOString() });
    if (state.errors.length > 12) state.errors.shift();
  }

  function loadJSON(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } }
  function builtinCfg() { return { url: SUPABASE_URL, key: SUPABASE_KEY, locked: true }; }
  function saveJSON(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }

  function deviceId() {
    let d = localStorage.getItem(DEVICE_KEY);
    if (!d) { d = 'dev-' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36); localStorage.setItem(DEVICE_KEY, d); }
    return d;
  }

  function init() {
    cfg = builtinCfg();
    try { localStorage.removeItem(CFG_KEY); } catch (e) {}
    try { localStorage.removeItem(PULL_KEY); } catch (e) {}   /* المؤشر القديم — بقى في IndexedDB */
    session = loadJSON(SESSION_KEY) || null;
    try { const ls = loadJSON('mc_sync_last'); if (ls) { state.lastSync = ls; state.lastOkAt = ls; } } catch (e) { /* لا شيء */ }
    state.configured = !!(cfg && cfg.url && cfg.key);
    state.signedIn = !!(session && session.access_token);
    if (typeof DB !== 'undefined' && DB.setHooks) DB.setHooks({ onWrite: enqueue });
    window.addEventListener('online', () => { state.online = true; renderChip(); if (canSync()) syncNow('online'); });
    window.addEventListener('offline', () => { state.online = false; renderChip(); });
    refreshPending();
    renderChip();
    try { bindChip(); } catch (e) { /* لا شيء */ }
    if (state.signedIn) { ensureFreshSession(); }
    if (canSync()) {
      if (timer) clearInterval(timer);
      let fallbackTick = 0;
      timer = setInterval(() => {
        if (!canSync()) return;
        fallbackTick++;
        if (fallbackTick % 4 === 0) syncNow('interval'); else fastSync();
      }, 8000);
      setTimeout(() => syncNow('start'), 1500);
    }
    /* حارس المزامنة: كل ٢٠ ثانية يشوف لو فيه كتابات مستنية والمزامنة واقفة */
    if (watchdogTimer) clearInterval(watchdogTimer);
    watchdogTimer = setInterval(watchdog, 20000);
    startWorkerTimer();
    bindWakeEvents();
    return state;
  }

  function canSync() { return state.configured && state.signedIn && state.online; }

  /* Chrome بيثبّط مؤقتات التاب اللي في الخلفية، فالمؤقت الرئيسي بيعتمد على Worker
     (الوركرز مش بتتثبّط بنفس الطريقة) + استيقاظ فوري على الرجوع للتاب أو أي تفاعل. */
  let workerTimer = null;
  function startWorkerTimer() {
    try {
      if (workerTimer || typeof Worker === 'undefined' || typeof Blob === 'undefined' || typeof URL === 'undefined') return false;
      const src = 'var t=null;onmessage=function(e){if(e.data==="start"){if(t)clearInterval(t);t=setInterval(function(){postMessage("tick");},8000);}else if(e.data==="stop"){if(t)clearInterval(t);t=null;}};';
      const url = URL.createObjectURL(new Blob([src], { type: 'application/javascript' }));
      workerTimer = new Worker(url);
      let tickCount = 0;
      workerTimer.onmessage = function () {
        try {
          if (!canSync()) { renderChip(); return; }
          tickCount++;
          if (busy || fastBusy) { renderChip(); return; }
          /* كل ٤ نبضات (٣٢ ثانية) دورة كاملة، والباقي سريع (درجات بس) */
          if (tickCount % 4 === 0) syncNow('worker'); else fastSync();
          renderChip();
        } catch (e) { /* لا شيء */ }
      };
      workerTimer.postMessage('start');
      return true;
    } catch (e) { workerTimer = null; return false; }
  }

  let lastPoke = 0;
  function pokeSync(why) {
    try {
      if (!canSync()) return;
      /* لو فيه نافذة مفتوحة (إدخال/تأكيد) منعملش مزامنة دلوقتي عشان ما نعيدش رسم الشاشة وسط الإدخال */
      if (typeof document !== 'undefined' && document.querySelector && document.querySelector('.modal-back')) return;
      const now = Date.now();
      if (now - lastPoke < 10000) return;         /* ماينفعش كل ضغطة تعمل مزامنة */
      const last = state.lastOkAt ? Date.parse(state.lastOkAt) : 0;
      if (!last || now - last > 45000 || state.pending > 0) { lastPoke = now; syncNow(why || 'wake'); }
    } catch (e) { /* لا شيء */ }
  }
  function bindWakeEvents() {
    try {
      if (bindWakeEvents.done) return;
      bindWakeEvents.done = true;
      document.addEventListener('visibilitychange', () => { if (!document.hidden) pokeSync('visibility'); });
      window.addEventListener('focus', () => pokeSync('focus'));
      ['click', 'keydown', 'touchstart', 'pointerdown'].forEach((ev) => {
        window.addEventListener(ev, () => pokeSync(ev), { passive: true });
      });
    } catch (e) { /* لا شيء */ }
  }

  /* الحارس: لو فيه صفوف مستنية والنت شغال وأكتر من ٩٠ ثانية مفيش محاولة → يعيد بنفسه */
  function watchdog() {
    try {
      if (!canSync()) return;
      if (busy) {
        if (busySince && Date.now() - busySince > 90000) {
          busy = false; busySince = 0;
          state.error = 'دورة مزامنة اتعلقت — اتلغت وهنعيد المحاولة';
        } else return;
      }
      const lastTry = state.lastAttemptAt ? Date.parse(state.lastAttemptAt) : 0;
      const stale = Date.now() - lastTry > 90000;
      if ((state.pending > 0 || state.lastFail) && stale) syncNow('watchdog');
    } catch (e) { /* لا شيء */ }
  }

  /* ---------------- الطابور ---------------- */
  let enqueueChain = Promise.resolve();
  function enqueue(table, op, rows) {
    /* كل الإضافات بتمشي ورا بعضها عشان مايحصلش إدخالين لنفس الصف في نفس اللحظة.
       بناخد قرار «دي كتابة من السحب؟» في نفس اللحظة، مش بعد ما الدور يوصل،
       وإلا كتابة السحب كانت بتدخل الطابور وتترفع تاني (ومع settings كانت بتعمل حلقة). */
    const fromRemote = applyingRemote;
    enqueueChain = enqueueChain.then(() => (fromRemote ? null : enqueueInner(table, op, rows))).catch((e) => console.warn('enqueue', e));
    return enqueueChain;
  }

  async function enqueueInner(table, op, rows) {
    if (applyingRemote) return;
    if (!SYNCED.includes(table) || !rows || !rows.length) return;
    /* لو نفس الصف جاي مرتين في نفس النداء نحتفظ بواحد */
    if (rows.length > 1) {
      const seen = new Map();
      rows.forEach((r) => {
        const k = String(r && r.id !== undefined ? r.id : (r && r.key));
        seen.set(k, r);
      });
      rows = Array.from(seen.values());
    }
    try {
      const existing = await DB.getAll('outbox');
      for (const row of rows) {
        const id = row.id != null ? row.id : (row.key != null ? row.key : '');
        const dup = existing.filter(o => o.table === table && o.id === id);
        for (const d of dup) await DB.del('outbox', d.seq);
      }
      for (const row of rows) {
        const id = row.id != null ? row.id : (row.key != null ? row.key : '');
        await DB.put('outbox', {
          table, op, id,
          payload: op === 'delete' ? null : row,
          ts: Date.now(),
          device: deviceId()
        });
      }
    } catch (e) { console.warn('enqueue', e); }
    refreshPending();
    if (canSync()) schedulePush();
  }

  let pushTimer = null;
  function schedulePush() {
    if (pushTimer) return;
    pushTimer = setTimeout(() => { pushTimer = null; syncNow('write'); }, 1200);
  }

  async function refreshPending() {
    try { state.pending = await DB.count('outbox'); } catch (e) { state.pending = 0; }
    renderChip();
  }

  /* تطبيق التحديث المؤجّل أول ما المستخدم يسيب الخانة أو يقفل النافذة */
  let deferredTimer = null;
  async function applyDeferred() {
    if (!state.deferredReload) return;
    if (typeof App === 'undefined' || !App.reload) return;
    if (App.canReloadNow && !App.canReloadNow()) return;
    state.deferredReload = false;
    try { await App.reload(); if (App.render) App.render(); } catch (e) { /* لا شيء */ }
  }
  function armDeferred() {
    if (deferredTimer) return;
    deferredTimer = setInterval(() => {
      if (!state.deferredReload) { clearInterval(deferredTimer); deferredTimer = null; return; }
      applyDeferred();
    }, 4000);
  }

  /* ---------------- المصادقة ---------------- */
  function emailFor(username) {
    let u = String(username == null ? '' : username).trim();
    if (typeof U !== 'undefined' && U.toLatin) u = U.toLatin(u);
    u = u.replace(/\s+/g, '').toLowerCase();
    return u.includes('@') ? u : (u + EMAIL_DOMAIN);
  }

  async function api(path, opts) {
    const o = opts || {};
    const headers = Object.assign({
      apikey: cfg.key,
      'Content-Type': 'application/json'
    }, o.headers || {});
    const token = session && session.access_token;
    if (token && !o.noAuth) headers.Authorization = 'Bearer ' + token;
    const ctl = (typeof AbortController !== 'undefined') ? new AbortController() : null;
    const to = setTimeout(() => { try { if (ctl) ctl.abort(); } catch (e) { /* لا شيء */ } }, o.timeout || 25000);
    let res;
    try {
      res = await fetch(cfg.url.replace(/\/$/, '') + path, { method: o.method || 'GET', headers, body: o.body, signal: ctl ? ctl.signal : undefined });
    } catch (e) {
      clearTimeout(to);
      if (e && e.name === 'AbortError') { const err = new Error('انتهت مهلة الاتصال بالسيرفر'); err.status = 0; throw err; }
      throw e;
    }
    clearTimeout(to);
    try {
      const dh = res.headers.get('date');
      if (dh) { const t = new Date(dh).getTime(); if (!isNaN(t)) { skewMs = t - Date.now(); serverTimeSeen = new Date(t).toISOString(); } }
    } catch (e) { /* لا شيء */ }
    const text = await res.text();
    let data = null;
    try { data = text ? JSON.parse(text) : null; } catch (e) { data = text; }
    if (!res.ok) {
      const msg = (data && (data.message || data.error_description || data.error || data.msg)) || ('HTTP ' + res.status);
      const err = new Error(msg);
      err.status = res.status;
      err.body = data;
      throw err;
    }
    return data;
  }


  /* إنشاء حساب مستخدم جديد على السيرفر (من شاشة أعضاء الكنترول أو المستخدمين).
     بيستخدم جلسة الأدمن الحالية، ومش بيغيّر جلسة اللي بيعمل الحساب. */
  async function createAccount(opts) {
    const o = opts || {};
    if (!state.configured) throw new Error('إعدادات السيرفر غير مكتملة');
    if (!session || !session.access_token) throw new Error('سجّل الدخول للسيرفر الأول');
    const login = String(o.login == null ? '' : o.login).trim();
    if (!login) throw new Error('اكتب رقم الدخول');
    const pass = String(o.password || '');
    if (pass.length < 4) throw new Error('كلمة المرور قصيرة');
    const email = emailFor(login);
    let up = null;
    try {
      up = await api('/auth/v1/signup', { method: 'POST', noAuth: true, body: JSON.stringify({ email, password: pass }) });
    } catch (e) {
      if (e.status === 422 || /already|registered|exists/i.test(String(e.message || ''))) {
        throw new Error('رقم الدخول ده معمول له حساب على السيرفر قبل كده — اختار رقم تاني، أو امسح الحساب القديم من لوحة Supabase (Authentication ← Users).');
      }
      throw new Error('تعذر إنشاء الحساب: ' + (e.message || e));
    }
    const uid = up && up.user && up.user.id;
    if (!uid) throw new Error('السيرفر مارجّعش بيانات الحساب');
    if (!up.access_token) {
      throw new Error('الحساب اتعمل لكن السيرفر بيطلب تأكيد إيميل — لازم يتقفل «Confirm email» في إعدادات Supabase (Authentication → Sign In / Providers → Email).');
    }
    try {
      await api('/rest/v1/profiles', {
        method: 'POST',
        headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
        body: JSON.stringify([{
          id: uid,
          username: login,
          name: o.name || login,
          role: o.role || 'viewer',
          active: true
        }])
      });
    } catch (e) {
      throw new Error('الحساب اتعمل لكن حفظ الصلاحية فشل: ' + (e.message || e));
    }
    return { id: uid, username: login };
  }

  async function signIn(username, password, opts) {
    if (!state.configured) throw new Error('إعدادات السيرفر غير مكتملة');
    const email = emailFor(username);
    let data = null;
    try {
      data = await api('/auth/v1/token?grant_type=password', {
        method: 'POST', noAuth: true,
        body: JSON.stringify({ email, password: String(password || '') })
      });
    } catch (e) {
      /* ممنوع إنشاء حساب جديد من هنا: الدخول بس. الحساب بيتعمل من شاشة الإعداد لأول مرة. */
      const msg = String(e.message || '');
      if (/invalid|credentials|not found|does not exist|غير صحيحة/i.test(msg)) {
        const err = new Error('رقم الدخول أو كلمة المرور غير صحيحة على السيرفر');
        err.code = 'bad_credentials';
        throw err;
      }
      throw e;
    }
    session = {
      access_token: data.access_token,
      refresh_token: data.refresh_token,
      expires_at: Date.now() + ((data.expires_in || 3600) * 1000),
      user_id: data.user && data.user.id,
      email: (data.user && data.user.email) || email
    };
    saveJSON(SESSION_KEY, session);
    state.signedIn = true;
    state.error = '';
    await pullProfile();
    renderChip();
    syncNow('signin');
    return session;
  }

  /* الجلسة انتهت أو اتلغت من السيرفر: بنقفل الجلسة المحلية ونبلّغ الواجهة
     عشان ترجّع المستخدم لشاشة الدخول برسالة مفهومة بدل ما يفضل معلق. */
  function lostSession(reason) {
    session = null;
    try { localStorage.removeItem(SESSION_KEY); } catch (e) {}
    state.signedIn = false;
    state.error = reason || 'انتهت الجلسة';
    renderChip();
    if (authLostHandler) { try { authLostHandler(state.error); } catch (e) {} }
  }

  /* تغيّر بيانات المستخدم (الاسم/الوظيفة/الدور) على السيرفر — بنبلّغ الواجهة فورًا */
  let profileChangedHandler = null;
  function onProfileChange(fn) { profileChangedHandler = typeof fn === 'function' ? fn : null; }
  function onAuthLost(fn) { authLostHandler = typeof fn === 'function' ? fn : null; }

  /* بنجدّد التوكن قبل ما ينتهي، ولو التجديد فشل بنعتبر الجلسة انتهت */
  async function ensureFreshSession() {
    if (!session || !session.access_token) return false;
    if (session.expires_at && (session.expires_at - 60000) > Date.now()) return true;
    try {
      await refreshSession();
      state.signedIn = true;
      state.error = '';
      renderChip();
      return true;
    } catch (e) {
      lostSession('انتهت الجلسة على السيرفر — سجّل دخول تاني');
      return false;
    }
  }

  async function refreshSession() {
    if (!session || !session.refresh_token) throw new Error('لا توجد جلسة');
    const data = await api('/auth/v1/token?grant_type=refresh_token', {
      method: 'POST', noAuth: true,
      body: JSON.stringify({ refresh_token: session.refresh_token })
    });
    session = Object.assign({}, session, {
      access_token: data.access_token,
      refresh_token: data.refresh_token || session.refresh_token,
      expires_at: Date.now() + ((data.expires_in || 3600) * 1000)
    });
    saveJSON(SESSION_KEY, session);
    return session;
  }

  async function ensureToken() {
    if (!session) throw new Error('غير مسجل الدخول للسيرفر');
    if (session.expires_at && Date.now() > session.expires_at - 60000) await refreshSession();
  }

  async function updatePassword(newPassword) {
    if (!state.signedIn) throw new Error('غير مسجل الدخول للسيرفر');
    await ensureToken();
    await api('/auth/v1/user', { method: 'PUT', body: JSON.stringify({ password: String(newPassword || '') }) });
    return true;
  }

  function signOut() {
    session = null;
    localStorage.removeItem(SESSION_KEY);
    state.signedIn = false;
    renderChip();
  }

  /* ---------------- تحويل الصفوف ---------------- */
  const STUDENT_MAP = {
    id: 'id', name: 'name', nationalId: 'national_id', gender: 'gender', birthDate: 'birth_date',
    religion: 'religion', enrollmentStatus: 'enrollment_status', classId: 'class_id', seatNumber: 'seat_number',
    committeeId: 'committee_id', secretCode1: 'secret_code1', secretCode2: 'secret_code2', code: 'code',
    inclusion: 'inclusion', inclusionType: 'inclusion_type', inclusionDegree: 'inclusion_degree',
    transferredFrom: 'transferred_from', isTransferred: 'is_transferred', status: 'status', notes: 'notes', sequence: 'sequence'
  };
  const GRADE_MAP = {
    id: 'id', studentId: 'student_id', subjectId: 'subject_id', classId: 'class_id', term: 'term',
    monthly: 'monthly', behaviour: 'behaviour', homework: 'homework', weekly: 'weekly', yearTotal: 'year_total',
    practical: 'practical', activity: 'activity', absenceDays: 'absence_days', exam: 'exam', examAbsent: 'exam_absent',
    clearOk: 'clear_ok'
  };

  /* الدرجات: المكوّنات متخزنة محليًا جوه comp، وعلى السيرفر أعمدة منفصلة
     (monthly / behaviour / homework / weekly) — لازم نفتحها قبل الرفع. */
  function gradeSrc(row) {
    const comp = row.comp || {};
    const src = Object.assign({}, row);
    /* comp هو المرجع للمكوّنات الأربعة. الأعمدة المسطّحة اللي بتيجي من السحب
       ممكن تكون قديمة، فممنوع تغلب اللي المستخدم كتبه. (undefined بس هو اللي يخليها تاخد من المسطّح) */
    if (comp.monthly !== undefined) src.monthly = comp.monthly;
    else if (src.monthly == null) src.monthly = comp.monthly;
    if (comp.homework !== undefined) src.homework = comp.homework;
    else if (src.homework == null) src.homework = comp.homework;
    if (comp.weekly !== undefined) src.weekly = comp.weekly;
    else if (src.weekly == null) src.weekly = comp.weekly;
    if (comp.behavior !== undefined) src.behaviour = comp.behavior;
    else if (comp.behaviour !== undefined) src.behaviour = comp.behaviour;
    else if (src.behaviour == null) src.behaviour = (src.behavior != null ? src.behavior : null);
    /* yearWorkTotal هو المرجع، year_total اللي جاي من السحب مايغلبوش */
    if (src.yearWorkTotal !== undefined) src.yearTotal = src.yearWorkTotal;
    else if (src.yearTotal == null && src.yearWorkTotal != null) src.yearTotal = src.yearWorkTotal;
    return src;
  }

  const GRADE_VALUE_COLS = ['monthly', 'behaviour', 'homework', 'weekly', 'yearTotal', 'practical', 'activity', 'absenceDays', 'exam', 'examAbsent'];
  /* تقسيم طلب الدرجات: كل عمود فراغ في طلب لوحده (التريجر بيرفض اتنين في نفس التحديث)،
     وكل طلب بعده بياخد ختم أحدث بمللي ثانية عشان شرط «نسختنا أحدث» يفضل شغال */
  function planGradePasses(u) {
    const nullKeys = Object.keys(u).filter(k => u[k] === null && k !== 'id' && k !== 'updated_at');
    const base = Object.assign({}, u);
    delete base.id;
    if (nullKeys.length <= 1) return { bodies: [base], nullKeys: nullKeys };
    const bodies = nullKeys.map((nk, i) => {
      const b = Object.assign({}, base);
      Object.keys(b).forEach(k => { if (b[k] === null && k !== 'updated_at' && k !== nk) delete b[k]; });
      if (i > 0) b.updated_at = new Date(new Date(base.updated_at).getTime() + i).toISOString();
      return b;
    });
    return { bodies: bodies, nullKeys: nullKeys };
  }
  /* بعد الكتابة: بنخزّن updated_at اللي رجّع من السيرفر على الصف المحلي.
     كده كل مقارنات التعارض بعد كده بتبقى بين ختمين من السيرفر، مش من ساعة الجهاز. */
  async function adoptServerStamp(table, id, stamp) {
    if (!stamp) return;
    try {
      const rec = await DB.get(table, String(id));
      if (!rec || rec.updatedAt === stamp) return;
      rec.updatedAt = stamp;
      applyingRemote = true;
      try { await DB.put(table, rec); } finally { applyingRemote = false; }
      state.serverStampsAdopted = (state.serverStampsAdopted || 0) + 1;
    } catch (e) { /* لا شيء */ }
  }
  /* آخر ٣ أجسام PATCH للدرجات — بتتعرض في لوحة المزامنة للتشخيص */
  function rememberPatch(body) {
    try {
      state.lastPatches = state.lastPatches || [];
      state.lastPatches.push({ at: new Date().toISOString(), body: body });
      if (state.lastPatches.length > 3) state.lastPatches.shift();
    } catch (e) { /* لا شيء */ }
  }
  /* الخانة اللي المستخدم مسحها محليًا (cleared) ممنوع السحب يرجّع فيها قيمة.
     بترجّع صف السيرفر بعد ما نفضّي الخانات الممسوحة ونحافظ على العلامات. */
  function preserveCleared(obj, cur) {
    if (!obj || !cur || !cur.cleared) return obj;
    const keys = Object.keys(cur.cleared);
    if (!keys.length) return obj;
    const out = Object.assign({}, obj);
    out.comp = Object.assign({}, out.comp || {});
    keys.forEach(k => {
      if (k === 'yearWorkTotal') out.yearWorkTotal = null;
      else if (k === 'practical') out.practical = null;
      else if (k === 'exam') out.exam = null;
      else if (k === 'absenceDays') out.absenceDays = null;
      else out.comp[k] = null;
    });
    out.cleared = Object.assign({}, cur.cleared);
    return out;
  }
  function gradePayloadHasData(p) {
    return GRADE_VALUE_COLS.some(k => p && p[GRADE_MAP[k]] !== undefined && p[GRADE_MAP[k]] !== null);
  }
  function toServer(table, row) {
    const base = { updated_at: clampStamp(row.updatedAt || serverIso()), device_id: deviceId(), deleted: !!row.deleted };
    if (table === 'grades') {
      /* حماية على مستوى الكتابة: الفراغ مايتحولش لـnull على السيرفر.
         بنبعت القيم الموجودة بس، والـnull بس لو المستخدم مسح الخانة بنفسه. */
      const src = gradeSrc(row);
      const cleared = row.cleared || {};
      const out = Object.assign({ id: row.id }, base);
      Object.keys(GRADE_MAP).forEach(k => {
        if (k === 'id') return;
        const v = src[k];
        if (v === undefined) return;
        if (v === null && !cleared[k]) return;
        out[GRADE_MAP[k]] = v;
      });
      /* المسح البنيوى من المستخدم بيتبعت null صريح دايمًا، حتى لو المصدر رجّع undefined */
      Object.keys(cleared).forEach(k => {
        if (k === 'id' || !GRADE_MAP[k]) return;
        out[GRADE_MAP[k]] = null;
      });
      return out;
    }
    if (table === 'students') {
      const map = table === 'students' ? STUDENT_MAP : GRADE_MAP;
      const src = table === 'grades' ? gradeSrc(row) : row;
      const out = Object.assign({ id: row.id }, base);
      Object.keys(map).forEach(k => { if (k !== 'id' && src[k] !== undefined) out[map[k]] = src[k]; });
      if (table === 'students' && !out.national_id) out.national_id = null;
      if (table === 'students' && !out.birth_date) out.birth_date = null;
      return out;
    }
    if (table === 'classes') {
      return Object.assign({
        id: row.id, name: row.name || '', grade: row.grade || '',
        capacity: row.capacity != null ? row.capacity : null, room: row.room || ''
      }, base);
    }
    if (table === 'locks') {
      return Object.assign({
        id: row.id,
        subject_id: row.subjectId || null,
        class_id: row.classId || null,
        term: row.term || null,
        locked: !!row.locked,
        locked_by: row.lockedByName || row.lockedBy || null,
        locked_at: row.lockedAt || null,
        reason: row.unlockReason || ''
      }, base);
    }
    return Object.assign({ id: row.id }, base, { data: row });
  }

  function fromServer(table, r) {
    if (table === 'students' || table === 'grades') {
      const map = table === 'students' ? STUDENT_MAP : GRADE_MAP;
      const out = {};
      Object.keys(map).forEach(k => {
        const v = r[map[k]];
        if (v !== undefined) out[k] = v;
      });
      if (table === 'grades') {
        /* نعيد بناء comp من الأعمدة المسطّحة عشان الشاشة تلاقي القيم */
        const comp = {
          monthly: r.monthly != null ? r.monthly : null,
          behavior: (r.behaviour != null ? r.behaviour : (r.behavior != null ? r.behavior : null)),
          homework: r.homework != null ? r.homework : null,
          weekly: r.weekly != null ? r.weekly : null
        };
        out.comp = comp;
        /* مهم: ممنوع نسيب نسخة مسطّحة قديمة جوه الصف — كانت بتغلب comp وقت الرفع */
        delete out.monthly; delete out.behaviour; delete out.behavior;
        delete out.homework; delete out.weekly;
        if (out.yearTotal != null && out.yearWorkTotal == null) out.yearWorkTotal = out.yearTotal;
        delete out.yearTotal;
        const anyComp = ['monthly', 'behavior', 'homework', 'weekly'].some(k => comp[k] != null);
        out.mode = anyComp ? 'detailed' : (r.year_total != null ? 'combined' : 'detailed');
      }
      out.updatedAt = r.updated_at;
      if (r.deleted) out.deleted = true;
      return out;
    }
    if (table === 'classes') {
      const out = { id: r.id, name: r.name || '', grade: r.grade || '', capacity: r.capacity, room: r.room || '', updatedAt: r.updated_at };
      if (r.deleted) out.deleted = true;
      return out;
    }
    if (table === 'locks') {
      const out = {
        id: r.id, subjectId: r.subject_id, classId: r.class_id, term: r.term,
        locked: !!r.locked, lockedByName: r.locked_by || '', lockedAt: r.locked_at || '',
        unlockReason: r.reason || '', updatedAt: r.updated_at
      };
      if (r.deleted) out.deleted = true;
      return out;
    }
    const data = r.data || {};
    const out = Object.assign({}, data, { id: r.id });
    out.updatedAt = r.updated_at;
    if (r.deleted) out.deleted = true;
    return out;
  }

  /* PostgREST بيرفض أي مصفوفة فيها كائنات بمفاتيح مختلفة
     ("All object keys must match")، فبنوحّد المفاتيح ونكمّل الناقص بـnull */
  /* منع تكرار نفس المعرّف في نفس الدفعة — Postgres بيرفض الدفعة كلها
     لو نفس الصف جه مرتين في نفس الـupsert (ON CONFLICT ... second time) */
  function dedupeById(rows) {
    const map = new Map();
    (rows || []).forEach((r) => {
      if (!r || r.id === undefined || r.id === null) return;
      const k = String(r.id);
      const cur = map.get(k);
      if (!cur) { map.set(k, r); return; }
      const a = String(cur.updated_at || cur.updatedAt || '');
      const b = String(r.updated_at || r.updatedAt || '');
      if (b >= a) map.set(k, r);
    });
    return Array.from(map.values());
  }

  function sameKeys(rows) {
    if (!Array.isArray(rows) || rows.length < 2) return rows || [];
    const keys = [];
    const seen = {};
    rows.forEach((r) => Object.keys(r || {}).forEach((k) => { if (!seen[k]) { seen[k] = 1; keys.push(k); } }));
    return rows.map((r) => {
      const o = {};
      keys.forEach((k) => { o[k] = (r && r[k] !== undefined) ? r[k] : null; });
      return o;
    });
  }

  /* ---------------- دمج إعدادات المدرسة ----------------
     إعدادات المدرسة كلها (المراقبون، المصححون، أعضاء الكنترول، خطة اللجان،
     بيانات المدرسة...) في صف واحد على السيرفر. عشان جهازين ما يمسحوش شغل
     بعض، بنعمل دمج ثلاثي: الأساس = آخر نسخة شفناها من السيرفر. */
  const BASE_KEY = 'settingsBase';
  async function getBase() { try { return await DB.getMeta(BASE_KEY, null); } catch (e) { return null; } }
  async function setBase(obj) { try { await DB.setMeta(BASE_KEY, obj); } catch (e) {} }
  function same(a, b) { return JSON.stringify(a === undefined ? null : a) === JSON.stringify(b === undefined ? null : b); }
  /* مقارنة محتوى بدون الختم والمعرّف — عشان فرق updatedAt لوحده مايعملش حلقة رفع */
  function contentSame(a, b) {
    const strip = (o) => {
      const x = Object.assign({}, o || {});
      delete x.id; delete x.updatedAt; delete x.updated_at; delete x.device_id;
      return x;
    };
    return same(strip(a), strip(b));
  }
  function tsOf(v) { const t = new Date(v || 0).getTime(); return isNaN(t) ? 0 : t; }
  function isNewer(a, b) { return tsOf(a) > tsOf(b); }
  /* وقت السيرفر بدل وقت الجهاز: لو ساعة الجهاز مقدمة، التواريخ بتتصحح */
  let lastStampMs = 0;
  function serverNow() { return Date.now() + skewMs; }
  /* ختم متزايد: ممنوع ختمين متساويين، عشان شرط updated_at=lt يفرّق بين الكتابات */
  function serverIso() {
    let t = serverNow();
    if (t <= lastStampMs) t = lastStampMs + 1;
    lastStampMs = t;
    return new Date(t).toISOString();
  }
  function clampStamp(iso) {
    const t = new Date(iso || 0).getTime();
    if (!t || isNaN(t)) return serverIso();
    return new Date(Math.min(t, serverNow() + 1000)).toISOString();
  }
  /* القاعدة الموحّدة: السيرفر أحدث من الأساس المحلي؟ (بتتطبق على كل الجداول وكل الأعمدة،
     لأن المقارنة على ختم الصف مش على العمود) */
  function isServerNewer(serverIso, localIso) {
    if (!serverIso || !localIso) return false;
    return new Date(serverIso) > new Date(localIso);
  }
  function isFutureStamp(iso) { return tsOf(iso) > serverNow() + 120000; }
  /* صف درجة فاضي من القيم كلها؟ (شكل الصفوف اللي اترفعت غلط قبل ١٢.٧٨) */
  function gradeEmpty(g) {
    if (!g) return false;
    const c = g.comp || {};
    return c.monthly == null && c.behavior == null && c.homework == null && c.weekly == null &&
      g.yearWorkTotal == null && g.practical == null && g.exam == null && g.absenceDays == null;
  }

  /* قايمة عناصر ليها id (مراقبين/مصححين/أعضاء كنترول) */
  function idList(arr) {
    if (!Array.isArray(arr)) return null;
    const m = new Map();
    for (const x of arr) { if (!x || x.id == null) return null; m.set(String(x.id), x); }
    return m;
  }

  /* بنضم إضافات الجهازين، واللي اتشال من ناحية بيتشال،
     واللي اتعدّل في الاتنين بناخد نسخة الجهة الأحدث. */
  function mergeList(base, local, remote, preferLocal) {
    const B = idList(base) || new Map();
    const L = idList(local) || new Map();
    const R = idList(remote) || new Map();
    const out = [];
    R.forEach((v, k) => {
      if (B.has(k) && !L.has(k)) return;                 /* اتشال من المحلي */
      out.push(L.has(k) && preferLocal ? L.get(k) : v);
    });
    L.forEach((v, k) => {
      if (R.has(k)) return;
      if (B.has(k)) return;                              /* اتشال من السيرفر */
      out.push(v);                                       /* إضافة محلية جديدة */
    });
    return out.map((x, i) => (x && typeof x === 'object' && x.order != null) ? Object.assign({}, x, { order: i }) : x);
  }

  function mergeSettings(base, local, remote, preferLocal) {
    const b = base || {}, l = local || {}, r = remote || {};
    const out = Object.assign({}, r);
    Object.keys(l).forEach((k) => {
      if (k === 'updatedAt') return;
      const lv = l[k], rv = r[k], bv = b[k];
      if (base && same(lv, bv)) { if (!(k in r)) out[k] = lv; return; }  /* المحلي زي الأساس */
      if (base && same(rv, bv)) { out[k] = lv; return; }                  /* السيرفر زي الأساس */
      const lm = idList(lv), rm = idList(rv);
      if (lm && rm) { out[k] = mergeList(bv, lv, rv, preferLocal); return; }
      if (preferLocal) out[k] = lv;                                       /* تعارض: الأحدث */
    });
    Object.keys(b).forEach((k) => { if (!(k in l) && (k in r) && same(r[k], b[k])) delete out[k]; });
    return out;
  }

  /* رفع صف الإعدادات: بيدمج مع نسخة السيرفر قبل الرفع بدل ما يكتب فوقها */
  async function pushSettings(items) {
    const list = items.slice().sort((a, b) => (Number(a.ts) || 0) - (Number(b.ts) || 0));
    const latest = list[list.length - 1];
    const local = latest && latest.payload ? latest.payload : null;
    if (!local) { for (const it of items) await DB.del('outbox', it.seq); return 0; }
    let remoteRow = null;
    try {
      const cur = await api('/rest/v1/settings?select=*&id=eq.settings');
      remoteRow = (cur || [])[0] || null;
    } catch (e) {
      noteError('رفع', 'settings', e);   /* معرفناش حالة السيرفر — منرفعش ومنمسحش الطابور */
      return 0;
    }
    const base = await getBase();
    const remote = remoteRow ? fromServer('settings', remoteRow) : null;
    const preferLocal = !remote || !isNewer(remote.updatedAt, local.updatedAt);
    const next = remote ? mergeSettings(base, local, remote, preferLocal) : local;
    const stamp = new Date().toISOString();
    const row = toServer('settings', Object.assign({}, next, { updatedAt: stamp }));
    await api('/rest/v1/settings?on_conflict=id', {
      method: 'POST',
      headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify([row])
    });
    const merged = Object.assign({}, next, { updatedAt: stamp });
    try { await DB.setMeta('settings', merged, true); } catch (e) { /* لا شيء */ }
    await setBase(merged);
    for (const it of items) await DB.del('outbox', it.seq);
    return items.length;
  }

  /* ---------------- الرفع ---------------- */
  async function push() {
    const items = await DB.getAll('outbox');
    if (!items.length) return 0;
    await ensureToken();
    const byTable = {};
    items.forEach(it => { (byTable[it.table] = byTable[it.table] || []).push(it); });
    let sent = 0;
    // سجل التعديلات: جدول إضافي فقط (بدون تعديل/حذف)
    if (byTable.audit) {
      const items2 = byTable.audit.slice(0, 300);
      const rows = dedupeById(items2.filter(i => i.payload).map(i => toAudit(i.payload)));
      try {
        if (rows.length) {
          await api('/rest/v1/audit?on_conflict=id', {
            method: 'POST',
            headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
            body: JSON.stringify(sameKeys(rows))
          });
        }
        for (const it of items2) await DB.del('outbox', it.seq);
        sent += items2.length;
      } catch (e) { noteError('رفع', 'audit', e); }
      delete byTable.audit;
    }
    for (const table of Object.keys(byTable)) {
      if (table === 'settings') {
        try { sent += await pushSettings(byTable[table]); } catch (e) { noteError('رفع', 'settings', e); }
        continue;
      }
      try {
      const all = byTable[table];
      /* أحدث مدخل لكل معرّف: بيمنع إن نفس الصف يتبعت مرتين في نفس الدفعة،
         وبيمسح التكرار المتراكم في الطابور في نفس اللفة */
      const latest = new Map();
      all.forEach(it => {
        const k = String(it.id);
        const cur = latest.get(k);
        if (!cur || (Number(it.ts) || 0) >= (Number(cur.ts) || 0)) latest.set(k, it);
      });
      let list = Array.from(latest.values()).slice(0, 200);
      const sentIds = new Set();
      const dropIds = new Set();
      /* الحمولة من نسخة الطابور ممكن تكون قديمة لو الصف اتغيّر بعد كده.
         بنقرأ الصف الحالي من الجهاز وقت الرفع، ولو مش موجود (اتمسح) مش بنرفعه. */
      const freshList = [];
      for (const it of list) {
        if (it.op === 'delete' || !it.payload) { freshList.push(it); continue; }
        let fresh = null;
        try { fresh = await DB.get(table, it.id); } catch (e) { fresh = null; }
        if (!fresh) { dropIds.add(String(it.id)); continue; }
        freshList.push(Object.assign({}, it, { payload: fresh }));
      }
      list = freshList;
      /* معرّفات الصفوف اللي فيها مسح خانة بنية المستخدم: دي لازم تترفع حتى لو كل قيمها null */
      const clearIds = new Set();
      if (table === 'grades') {
        list.forEach(it => {
          const cl = it.payload && it.payload.cleared;
          if (cl && Object.keys(cl).length) clearIds.add(String(it.id));
        });
      }
      const serverStamps = new Map();
      const futureIds = new Set();
      let upserts = dedupeById(list.filter(i => i.op !== 'delete' && i.payload).map(i => toServer(table, i.payload)));
      const deletes = list.filter(i => i.op === 'delete');
      // حماية من الكتابة القديمة فوق الأحدث: نقارن updated_at الموجود على السيرفر
      let skipIds = new Set();
      if (upserts.length) {
        const ids = upserts.map(u => u.id);
        try {
          const cols = table === 'grades' ? 'id,updated_at,monthly,behaviour,homework,weekly,year_total' : 'id,updated_at';
          const cur = await api(`/rest/v1/${table}?select=${cols}&id=in.(${ids.map(encodeURIComponent).join(',')})`);
          (cur || []).forEach(row => {
            const local = upserts.find(u => u.id === row.id);
            if (!local || !row.updated_at) return;
            serverStamps.set(String(row.id), row.updated_at);
            /* صف السيرفر فاضي من القيم (رفع قديم كان بيبعت المكوّنات فاضية)
               → بنرفع قيمنا بدل ما نتخطى، من غير ما نكتب فوق قيم موجودة */
            if (table === 'grades' && row.monthly == null && row.behaviour == null && row.homework == null && row.weekly == null && row.year_total == null) {
              state.filledEmpty = (state.filledEmpty || 0) + 1;
              local.updated_at = serverIso();   /* ختم جديد عشان الأجهزة التانية تسحبه */
              return;
            }
            if (!isServerNewer(row.updated_at, local.updated_at)) return;
            /* السيرفر أحدث من الأساس اللي الصف المحلي اتبنى عليه → ممنوع نكتب فوقه.
               (قبل كده كنا بنرفع لو الختم «مستقبلي» وده كان بيخلي جهاز بساعة مقدمة
               يرجّع القيمة القديمة كل دورة ويغلب تعديل الجهاز التاني.) */
            state.serverNewer = (state.serverNewer || 0) + 1;
            skipIds.add(row.id);
            dropIds.add(String(row.id));
          });
        } catch (e) { /* لو الجدول فاضي أو مش موجود نكمل عادي */ }
      }
      /* بعد ما عرفنا حالة السيرفر: صف درجات من غير أي قيمة يترمي،
         إلا لو فيه مسح خانة بنية المستخدم وصف السيرفر موجود (ده محتاج PATCH بـnull) */
      if (table === 'grades') {
        upserts = upserts.filter(u => {
          if (gradePayloadHasData(u)) return true;
          if (clearIds.has(String(u.id))) return true;
          if (serverStamps.has(String(u.id)) && Object.keys(u).some(k => u[k] === null && k !== 'id')) return true;
          state.skippedEmpty = (state.skippedEmpty || 0) + 1;
          dropIds.add(String(u.id));
          return false;
        });
      }
      const toSend = upserts.filter(u => !skipIds.has(u.id));
      const sentNulls = new Map();
      if (toSend.length && table === 'grades') {
        /* الكتابة بشرط: بنعدّل الصف الموجود بس لو نسختنا أحدث (updated_at=lt)
           والصفوف الجديدة بتتضاف لوحدها. الفراغ عمره ما بيتحول لـnull. */
        const patchable = toSend.filter(u => serverStamps.has(String(u.id)) && !futureIds.has(String(u.id)));
        const insertable = toSend.filter(u => !serverStamps.has(String(u.id)) || futureIds.has(String(u.id)));
        if (patchable.length && patchable.length <= 50) {
          for (const u of patchable) {
            const plan = planGradePasses(u);
            let okRow = true;
            for (let pi = 0; pi < plan.bodies.length; pi++) {
              const body = plan.bodies[pi];
              const q = `/rest/v1/grades?id=eq.${encodeURIComponent(u.id)}&updated_at=lt.${encodeURIComponent(body.updated_at)}`;
              rememberPatch(body);
              const res = await api(q, { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify(body) });
              if (Array.isArray(res) && res.length) {
                const got = res[0] || {};
                const bad = Object.keys(body).filter(k => {
                  if (k === 'updated_at' || k === 'device_id' || k === 'deleted') return false;
                  const a = body[k], b = got[k];
                  if (a === null) return b !== null && b !== undefined;
                  return String(a) !== String(b);
                });
                if (bad.length) {
                  noteError('رفع', 'grades', { message: 'السيرفر رجّع قيم مختلفة عن اللي اتبعتت: ' + bad.join(', ') });
                  state.writeMismatch = (state.writeMismatch || 0) + 1;
                  okRow = false;
                  break;
                }
                if (plan.nullKeys.length) {
                  const cur = sentNulls.get(String(u.id)) || [];
                  cur.push(plan.nullKeys[pi]);
                  sentNulls.set(String(u.id), cur);
                }
                /* الختم الرسمي هو اللي رجع من السيرفر — مش ساعة الجهاز */
                if (got && got.updated_at) await adoptServerStamp(table, u.id, got.updated_at);
              } else {
                /* مفيش صف رجع: يا إما السيرفر أحدث (CAS)، يا إما مفيش صلاحية كتابة (RLS).
                   بنجرب مرة تانية بدون شرط الحداثة — لو برضه صفر صف يبقى رفض صلاحية،
                   والصف بيفضل في الطابور والخطأ يظهر بدل ما يتشال بصمت. */
                let retried = false;
                try {
                  const q2 = `/rest/v1/grades?id=eq.${encodeURIComponent(u.id)}`;
                  const res2 = await api(q2, { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify(body) });
                  if (Array.isArray(res2) && res2.length) {
                    const got2 = res2[0] || {};
                    const bad2 = Object.keys(body).filter(k => {
                      if (k === 'updated_at' || k === 'device_id' || k === 'deleted') return false;
                      const a = body[k], b = got2[k];
                      if (a === null) return b !== null && b !== undefined;
                      return String(a) !== String(b);
                    });
                    if (!bad2.length) {
                      retried = true;
                      if (plan.nullKeys.length) {
                        const cur2 = sentNulls.get(String(u.id)) || [];
                        cur2.push(plan.nullKeys[pi]);
                        sentNulls.set(String(u.id), cur2);
                      }
                    }
                  }
                } catch (e2) { noteError('رفع', 'grades', e2); }
                if (retried) continue;
                state.writeRefused = (state.writeRefused || 0) + 1;
                noteError('رفع', 'grades', { message: 'السيرفر رفض كتابة الدرجة (صلاحية أو RLS) — محفوظة على الجهاز وهتتبعت تاني' });
                okRow = false;
                break;
              }
            }
            if (okRow) sentIds.add(String(u.id));
          }
        } else if (patchable.length) {
          const groups = new Map();
          patchable.forEach(u => {
            const k = Object.keys(u).sort().join(',');
            if (!groups.has(k)) groups.set(k, []);
            groups.get(k).push(u);
          });
          for (const arr of groups.values()) {
            await api(`/rest/v1/${table}?on_conflict=id`, {
              method: 'POST',
              headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
              body: JSON.stringify(arr)
            });
            arr.forEach(u => sentIds.add(String(u.id)));
          }
        }
        if (insertable.length) {
          const groups = new Map();
          insertable.forEach(u => {
            const nk = Object.keys(u).filter(k => u[k] === null && k !== 'id');
            if (nk.length > 1) { nk.slice(1).forEach(k => { delete u[k]; }); sentNulls.set(String(u.id), [nk[0]]); }
            else if (nk.length === 1) { sentNulls.set(String(u.id), [nk[0]]); }
            const k = Object.keys(u).sort().join(',');
            if (!groups.has(k)) groups.set(k, []);
            groups.get(k).push(u);
          });
          for (const arr of groups.values()) {
            await api(`/rest/v1/${table}?on_conflict=id`, {
              method: 'POST',
              headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
              body: JSON.stringify(arr)
            });
            arr.forEach(u => sentIds.add(String(u.id)));
          }
        }
      } else if (toSend.length) {
        /* return=representation عشان ناخد ختم السيرفر لكل صف ونخزّنه محليًا */
        let rowsBack = null;
        try {
          rowsBack = await api(`/rest/v1/${table}?on_conflict=id`, {
            method: 'POST',
            headers: { Prefer: 'resolution=merge-duplicates,return=representation' },
            body: JSON.stringify(sameKeys(toSend))
          });
        } catch (e) {
          await api(`/rest/v1/${table}?on_conflict=id`, {
            method: 'POST',
            headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
            body: JSON.stringify(sameKeys(toSend))
          });
        }
        if (Array.isArray(rowsBack)) {
          for (const r of rowsBack) { if (r && r.id && r.updated_at) await adoptServerStamp(table, r.id, r.updated_at); }
        }
        toSend.forEach(u => sentIds.add(String(u.id)));
      }
      if (deletes.length) {
        const ids = deletes.map(d => d.id);
        await api(`/rest/v1/${table}?id=in.(${ids.map(encodeURIComponent).join(',')})`, { method: 'DELETE' });
        deletes.forEach(d => sentIds.add(String(d.id)));
      }
      /* بنمسح من الطابور اللي اترفع فعلًا بس. اللي اتخطى (السيرفر أحدث منه)
         بيفضل في الطابور زي ما هو بدل ما يضيع بصمت. */
      for (const it of all) { if (sentIds.has(String(it.id)) || dropIds.has(String(it.id))) await DB.del('outbox', it.seq); }
      /* علامات المسح اللي اترفعت خلاص تتشال من الصف المحلي، وإلا تفضل تعيد الرفع كل دورة.
         بنشيل العمود اللي اتبعت فعلًا بس — الباقي بيفضل مستني دوره. */
      if (table === 'grades' && sentIds.size) {
        for (const id of sentIds) {
          try {
            const rec = await DB.get('grades', String(id));
            if (rec && rec.cleared) {
              const done = sentNulls.get(String(id));
              if (done && done.length) done.forEach(k => { delete rec.cleared[k]; });
              else delete rec.cleared;
              if (!Object.keys(rec.cleared).length) delete rec.cleared;
              applyingRemote = true;
              try { await DB.put('grades', rec); } finally { applyingRemote = false; }
            }
          } catch (e) { /* لا شيء */ }
        }
      }
      sent += sentIds.size;
      } catch (e) { noteError('رفع', table, e); }
    }
    if ((state.errors || []).length) state.lastPushFailAt = new Date().toISOString();
    else state.lastPushOkAt = new Date().toISOString();
    await refreshPending();
    return sent;
  }

  function toAudit(row) {
    return {
      id: row.id,
      ts: row.ts || new Date().toISOString(),
      user_name: row.userName || '',
      action: row.action || '',
      entity: row.entity || '',
      entity_id: row.entityId || '',
      detail: row.item || '',
      before: row.oldValue || '',
      after: row.newValue || '',
      device_id: deviceId()
    };
  }

  function fromAudit(r) {
    return {
      id: r.id, ts: r.ts, userId: '', userName: r.user_name || '', action: r.action || '',
      entity: r.entity || '', entityId: r.entity_id || '', item: r.detail || '',
      oldValue: r.before || '', newValue: r.after || '', updatedAt: r.ts
    };
  }

  async function pullAudit() {
    const since = await lastPull('audit');
    let rows = [];
    try {
      rows = await api(`/rest/v1/audit?select=*&ts=gt.${encodeURIComponent(since)}&order=ts.asc&limit=1000`);
    } catch (e) { return 0; }
    if (!rows || !rows.length) return 0;
    const local = await DB.getAll('audit');
    const have = new Set(local.map(r => String(r.id)));
    let added = 0, maxTs = since;
    for (const r of rows) {
      if (r.ts > maxTs) maxTs = r.ts;
      if (have.has(String(r.id))) continue;
      applyingRemote = true;
      try { await DB.put('audit', fromAudit(r)); } finally { applyingRemote = false; }
      added++;
    }
    await setLastPull('audit', maxTs);
    return added;
  }

  /* ---------------- السحب ---------------- */
  /* مؤشر السحب بيتخزن مع البيانات في IndexedDB (مش localStorage) عشان لو
     قاعدة البيانات اتمسحت مايفضلش فاكر إنه «مسحوب لحد آخر لحظة». */
  const EPOCH = '1970-01-01T00:00:00.000Z';
  const PULL_OVERLAP_MS = 60 * 60 * 1000;
  async function lastPull(table) {
    try {
      const all = (await DB.getMeta(PULL_KEY, null)) || {};
      const v = all[table] || EPOCH;
      /* بنرجع بساعة قبل المؤشر: لو جهاز تاني ساعته متأخرة، صفوفه كانت بتتفوّت للأبد.
         المقارنة صف-بصف بعد كده بتمنع أي كتابة مكررة. */
      const t = Date.parse(v);
      if (!t || isNaN(t) || t <= 0) return v;
      return new Date(Math.max(0, t - PULL_OVERLAP_MS)).toISOString();
    } catch (e) { return EPOCH; }
  }
  /* مؤشر السحب بيتخزن بساعة تداخل: أجهزة المدرسة ساعاتها مش مضبوطة، ولو جهاز
     كتب صف بتاريخ أقدم من المؤشر كان بيتفوّت للأبد. المقارنة صف-بصف بتمنع التكرار. */
  async function setLastPull(table, iso) {
    try {
      const all = (await DB.getMeta(PULL_KEY, null)) || {};
      const t = Date.parse(iso);
      all[table] = (!t || isNaN(t)) ? iso : new Date(Math.max(0, t - PULL_OVERLAP_MS)).toISOString();
      await DB.setMeta(PULL_KEY, all);
    } catch (e) { /* لا شيء */ }
  }

  async function pull(only) {
    await ensureToken();
    let changed = 0;
    {
      for (const table of (only ? [only] : TABLES)) {
        let since = await lastPull(table);
        /* فحص أمان: لو المؤشر متقدم والجدول فاضي محليًا → نسحب من الأول */
        try {
          const localCount = table === 'settings'
            ? ((await DB.getMeta('settings', null)) ? 1 : 0)
            : await DB.count(table);
          if (!localCount && since !== EPOCH) since = EPOCH;
        } catch (e) { /* لا شيء */ }
        let rows = [];
        try {
          rows = await api(`/rest/v1/${table}?select=*&updated_at=gt.${encodeURIComponent(since)}&order=updated_at.asc&limit=1000`);
        } catch (e) { noteError('سحب', table, e); state.pullStats[table] = { fetched: 0, written: 0, failed: true }; continue; }
        state.pullStats[table] = { fetched: (rows || []).length, written: 0 };
        if (!rows || !rows.length) continue;
        let maxTs = since;

        try {
        if (table === 'settings') {
          const remoteRow = rows[rows.length - 1];
          if (remoteRow.updated_at > maxTs) maxTs = remoteRow.updated_at;
          const remote = fromServer('settings', remoteRow);
          const localSettings = await DB.getMeta('settings', null);
          const base = await getBase();
          let next = null;
          const remoteKeys = Object.keys(remote || {}).filter(k => k !== 'id' && k !== 'updatedAt');
          const keepLocalSettings = !!(localSettings && !remoteKeys.length);
          if (keepLocalSettings) {
            state.keptLocal = (state.keptLocal || 0) + 1;
            try { await DB.put('outbox', { table: 'settings', op: 'upsert', id: 'settings', payload: localSettings, ts: Date.now(), device: deviceId() }); } catch (e) { /* لا شيء */ }
          }
          if (keepLocalSettings) {
            next = null;
          } else if (!localSettings) {
            next = remote;                                  /* جهاز جديد: نسخة السيرفر كاملة */
          } else if (isNewer(remote.updatedAt, localSettings.updatedAt)) {
            next = mergeSettings(base, localSettings, remote, false);  /* السيرفر أحدث → دمج */
          }
          if (next) {
            applyingRemote = true;
            try { await DB.setMeta('settings', next); } finally { applyingRemote = false; }
            await setBase(next);
            state.lastPulled = { table: table, id: String(remoteRow.id || 'settings'), at: new Date().toISOString() };
            if (state.pullStats[table]) state.pullStats[table].written++;
            changed++;
            /* لو الدمج فيه حاجات محلية مش على السيرفر، بترجع للطابور للرفع */
            if (!contentSame(next, remote)) {
              try {
                await DB.put('outbox', { table: 'settings', op: 'upsert', id: 'settings', payload: next, ts: Date.now(), device: deviceId() });
              } catch (e) { /* لا شيء */ }
            }
          } else {
            await setBase(remote);
          }
        } else {
          const local = await DB.getAll(table);
          const localMap = {};
          local.forEach(r => { localMap[r.id] = r; });
          for (const r of rows) {
            const obj = fromServer(table, r);
            if (r.updated_at > maxTs) maxTs = r.updated_at;
            const cur = localMap[r.id];
            const curTs = (cur && cur.updatedAt) || '';
            /* حماية عامة: صف سيرفر فاضي (data فاضية) مايمسحش صف محلي فيه محتوى */
            const dataKeys = Object.keys(r.data || {}).filter(k => k !== 'id' && k !== 'updatedAt');
            const curKeys = cur ? Object.keys(cur).filter(k => k !== 'id' && k !== 'updatedAt' && k !== 'deleted') : [];
            if (DATA_TABLES.indexOf(table) >= 0 && cur && !dataKeys.length && curKeys.length) {
              state.keptLocal = (state.keptLocal || 0) + 1;
              try { await DB.put('outbox', { table: table, op: 'upsert', id: r.id, payload: cur, ts: Date.now(), device: deviceId() }); } catch (e) { /* لا شيء */ }
              continue;
            }
            /* حماية: صف سيرفر فاضي مايمسحش صف محلي فيه قيم — بنرفع نسختنا بدل كده */
            if (table === 'grades' && cur && gradeEmpty(obj) && !gradeEmpty(cur)) {
              state.keptLocal = (state.keptLocal || 0) + 1;
              try {
                await DB.put('outbox', { table: 'grades', op: 'upsert', id: r.id, payload: cur, ts: Date.now(), device: deviceId() });
              } catch (e) { /* لا شيء */ }
              continue;
            }
            if (table === 'grades' && cur && cur.cleared && Object.keys(cur.cleared).length) {
              /* فيه خانة ممسوحة مستنية الرفع: ماينفعش السحب يرجّع قيمتها، والصف يرجع للطابور */
              const safe = preserveCleared(obj, cur);
              applyingRemote = true;
              try { await DB.put(table, safe); } finally { applyingRemote = false; }
              /* نرجّعه للطابور بس لو نسختنا المحلية أحدث من صف السيرفر —
                 لو السيرفر أحدث يبقى تعديله هو اللي يكسب، والمسح المحلي القديم مايتعادش */
              if (!r.updated_at || !cur.updatedAt || new Date(cur.updatedAt) >= new Date(r.updated_at)) {
                try { await DB.put('outbox', { table: 'grades', op: 'upsert', id: r.id, payload: safe, ts: Date.now(), device: deviceId() }); } catch (e) { /* لا شيء */ }
              }
              state.lastPulled = { table: table, id: String(r.id), at: new Date().toISOString() };
              if (state.pullStats[table]) state.pullStats[table].written++;
              changed++;
              continue;
            }
            if (!curTs || new Date(r.updated_at) > new Date(curTs)) {
              applyingRemote = true;
              try { await DB.put(table, obj); } finally { applyingRemote = false; }
              state.lastPulled = { table: table, id: String(r.id), at: new Date().toISOString() };
              if (state.pullStats[table]) state.pullStats[table].written++;
              changed++;
            }
          }
        }
        await setLastPull(table, maxTs);
        } catch (err) { noteError('سحب', table, err); console.warn('pull ' + table, err); }
      }
      if (!only) { try { changed += await pullAudit(); } catch (e) { noteError('سحب', 'audit', e); console.warn('pull audit', e); } }
    }
    state.lastPullTotal = Object.keys(state.pullStats).reduce((a, k) => a + (state.pullStats[k].fetched || 0), 0);
    return changed;
  }

  /* قراءة أسماء وأدوار كل الأعضاء من السيرفر للعرض (قراءة فقط — مفيش كتابة) */
  async function fetchProfiles() {
    if (!canSync()) return null;
    try {
      const rows = await api('/rest/v1/profiles?select=id,username,name,job,role,active');
      if (Array.isArray(rows)) {
        state.profiles = rows;
        saveJSON('mc_profiles', rows);
        return rows;
      }
    } catch (e) { /* RLS ممكن يمنع — بنكمل بالمحلي */ }
    return null;
  }

  async function pullProfile() {
    try {
      const rows = await api('/rest/v1/profiles?select=*&id=eq.' + encodeURIComponent(session.user_id));
      if (rows && rows[0]) { state.profile = rows[0]; saveJSON('mc_sync_profile', rows[0]); }
    } catch (e) {}
  }

  /* دورة سريعة (كل ٨ ثواني): ترفع أي تعديل مستني فورًا وتسحب الدرجات بس —
     أخف من الدورة الكاملة اللي بتسحب كل الجداول كل ٣٠ ثانية. */
  let fastBusy = false;
  async function fastSync() {
    if (!canSync() || busy || fastBusy) return { skipped: true };
    fastBusy = true;
    try {
      try { await push(); } catch (e) { /* الرفع بيرفع خطأه بنفسه */ }
      try { await pull('grades'); } catch (e) { /* لا شيء */ }
      state.lastOkAt = new Date().toISOString();
      state.lastSync = state.lastOkAt;
      renderChip();
      return { ok: true };
    } finally { fastBusy = false; }
  }

  /* ---------------- التزامن الكامل ---------------- */
  async function syncNow(reason) {
    if (busy) {
      /* دورة اتعلقت أكتر من ٩٠ ثانية = ممنوع تسدّ المزامنة للأبد */
      if (busySince && Date.now() - busySince > 90000) {
        busy = false; busySince = 0;
        state.error = 'دورة مزامنة اتعلقت — اتلغت وهنعيد المحاولة';
        noteError('مزامنة', 'watchdog', { message: 'دورة اتعلقت أكتر من ٩٠ ثانية' });
      } else return { skipped: true };
    }
    if (!canSync()) { await refreshPending(); return { skipped: true }; }
    busy = true; busySince = Date.now(); state.running = true; state.error = ''; clearErrors();
    state.lastAttemptAt = new Date().toISOString();
    renderChip();
    try {
      /* لو الجهاز كان واقف فترة: نسحب الأول عشان ما نرفعش نسخة قديمة فوق أحدث */
      const lastOk = state.lastOkAt ? Date.parse(state.lastOkAt) : 0;
      let pendingGrades = false;
      try { const ob = await DB.getAll('outbox'); pendingGrades = (ob || []).some(o => o.table === 'grades'); } catch (e) { /* لا شيء */ }
      if (!pendingGrades && (!lastOk || Date.now() - lastOk > 5 * 60 * 1000)) {
        try { await pull(); } catch (e) { /* نكمل، الرفع هو اللي بيهم */ }
      }
      const sent = await push();
      const got = await pull();
      state.lastSync = new Date().toISOString();
      state.lastOkAt = state.lastSync;
      state.lastFail = '';
      backupCatchup();   /* في الخلفية: تعويض رفع نسخة اليوم لو لسه */
      fetchProfiles();   /* أسماء وأدوار الأعضاء من السيرفر للعرض */
      /* دور المستخدم نفسه بيتقرأ من السيرفر كل دورة — الصلاحيات تتغيّر من غير خروج ودخول */
      try {
        await pullProfile();
        if (state.profile && profileChangedHandler) profileChangedHandler(state.profile);
      } catch (e) { /* لا شيء */ }
      saveJSON('mc_sync_last', state.lastSync);
      if (got && typeof App !== 'undefined' && App.reload) {
        if (App.canReloadNow && !App.canReloadNow()) {
          /* المستخدم بيكتب أو فيه نافذة مفتوحة — نأجّل التحديث بدل ما نضيّع التركيز */
          state.deferredReload = true;
          armDeferred();
        } else {
          await App.reload();
          if (App.render) App.render();
        }
      }
      return { sent, got, fetched: state.lastPullTotal || 0, errors: state.errors.slice(), deferred: !!state.deferredReload };
    } catch (e) {
      state.error = e.message || String(e);
      state.lastFail = state.error;
      state.lastFailAt = new Date().toISOString();
      if (e.status === 401) {
        try { await refreshSession(); state.signedIn = true; }
        catch (e2) { lostSession('انتهت الجلسة على السيرفر — سجّل دخول تاني'); }
      }
      return { error: state.error };
    } finally {
      busy = false; busySince = 0; state.running = false;
      if (!state.lastFail && state.errors.length) {
        state.lastFail = state.errors[0].op + ' ' + (state.errors[0].table || '') + ': ' + (state.errors[0].msg || '');
        state.lastFailAt = new Date().toISOString();
      }
      renderChip();
    }
  }

  /* ---------------- النسخ الاحتياطية على السيرفر ----------------
     بنستخدم مخزن الملفات (bucket) الموجود اسمه backups — منفصل تمامًا عن جداول البيانات. */
  const BACKUP_BUCKET = 'backups';
  async function storageReq(path, opts) {
    const o = opts || {};
    const headers = Object.assign({ apikey: cfg.key }, o.headers || {});
    const token = session && session.access_token;
    if (token) headers.Authorization = 'Bearer ' + token;
    const res = await fetch(cfg.url.replace(/\/$/, '') + path, { method: o.method || 'GET', headers: headers, body: o.body });
    const text = await res.text();
    if (!res.ok) {
      let msg = 'HTTP ' + res.status;
      try { const j = JSON.parse(text); msg = j.message || j.error || msg; } catch (e) { if (text) msg = text.slice(0, 160); }
      const err = new Error(msg); err.status = res.status; throw err;
    }
    return text;
  }
  function backupName(ts) { return 'snap-' + String(ts || new Date().toISOString()).replace(/[:.]/g, '-') + '.json'; }
  /* عدد الصفوف في نسخة — لو صفر يبقى النسخة فاضية ومش بنرفعها */
  const BACKUP_TABLES = ['students', 'classes', 'subjects', 'committees', 'schedule', 'grades', 'locks'];
  function snapRows(data) {
    const d = data || {};
    let n = 0;
    for (const k of BACKUP_TABLES) {
      const v = d[k];
      if (Array.isArray(v)) n += v.length;
      else if (v && typeof v === 'object') n += Object.keys(v).length;
    }
    return n;
  }
  async function uploadBackup(snap) {
    if (!canSync()) return { skipped: true };
    try {
      const data = (snap && snap.data) || {};
      const rows = snapRows(data);
      if (!rows) {
        state.lastBackupError = 'النسخة فاضية — مش هترفع';
        state.lastBackupEmpty = true;
        return { empty: true, error: 'النسخة فاضية — مش هترفع' };
      }
      state.lastBackupEmpty = false;
      const ts = (snap && snap.ts) || new Date().toISOString();
      const name = backupName(ts);
      const body = JSON.stringify({ ts: ts, label: (snap && snap.label) || '', device: deviceId(), data: data });
      await storageReq('/storage/v1/object/' + BACKUP_BUCKET + '/' + encodeURIComponent(name), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-upsert': 'true', 'cache-control': 'no-cache' },
        body: body
      });
      const pruned = await pruneBackups(7, name);
      state.lastBackupUpload = { name: name, at: new Date().toISOString(), pruned: pruned };
      state.lastBackupError = '';
      return { ok: true, name: name, bytes: body.length, pruned: pruned };
    } catch (e) {
      state.lastBackupError = (e && e.message) || String(e);
      noteError('رفع', 'backups', e);
      return { error: state.lastBackupError };
    }
  }
  /* لو نسخة اليوم المحلية مش مرفوعة (مثلًا الجهاز كان مش مسجل دخول وقت أخذها)،
     تترفع أول ما المزامنة تشتغل — مرة كل نص ساعة على الأكثر */
  let lastBackupCatchup = 0;
  async function backupCatchup() {
    if (!canSync()) return;
    const now = Date.now();
    if (now - lastBackupCatchup < 30 * 60 * 1000) return;
    lastBackupCatchup = now;
    try {
      const snaps = await DB.getAll('snapshots');
      if (!snaps || !snaps.length) return;
      snaps.sort((a, b) => String(b.ts || '').localeCompare(String(a.ts || '')));
      const newest = snaps[0];
      const age = now - new Date(newest.ts || 0).getTime();
      if (!(age >= 0) || age > 48 * 3600 * 1000) return;   /* النسخة قديمة — مش بنرفعها */
      const day = String(newest.ts || '').slice(0, 10);
      const rows = await listBackups();
      if ((rows || []).some(r => String(r.id).indexOf(day) >= 0)) return;   /* مرفوعة خلاص */
      await uploadBackup(newest);
    } catch (e) { /* لا شيء */ }
  }

  async function listBackups() {
    if (!canSync()) return [];
    try {
      const text = await storageReq('/storage/v1/object/list/' + BACKUP_BUCKET, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prefix: '', limit: 100, sortBy: { column: 'name', order: 'desc' } })
      });
      const rows = JSON.parse(text || '[]');
      const list = (rows || []).filter(r => r && r.name).map(r => ({
        id: r.name,
        created_at: (r.metadata && r.metadata.lastModified) || r.updated_at || r.created_at || '',
        label: '',
        size_bytes: (r.metadata && r.metadata.size) || 0
      }));
      /* النسخة الفاضية وزنها كيلوبايت واحد — أي نسخة أقل من ٥ ك.ب بنعتبرها تالفة */
      list.forEach(x => { x.empty = (Number(x.size_bytes) || 0) < 5000; });
      /* الترتيب بنعمله هنا: أسماء النسخ بتبدأ بالتاريخ، فالنازل = الأحدث.
         (الـAPI مش مضمون يحترم sortBy، وده كان بيخلي الحذف يمسح الأحدث) */
      list.sort((a, b) => String(b.id).localeCompare(String(a.id)));
      return list;
    } catch (e) { noteError('سحب', 'backups', e); return []; }
  }
  async function downloadBackup(name) {
    if (!canSync()) throw new Error('غير مسجل الدخول للسيرفر');
    const text = await storageReq('/storage/v1/object/' + BACKUP_BUCKET + '/' + encodeURIComponent(name));
    const j = JSON.parse(text);
    const data = j.data || {};
    const rows = snapRows(data);
    if (!rows) throw new Error('النسخة دي فاضية (مفيش أي بيانات) — الاسترجاع مرفوض');
    return { id: name, created_at: j.ts || '', label: j.label || '', data: data, rows: rows };
  }
  /* حذف نسخة من السيرفر (للمدير بس من الشاشة) */
  async function deleteBackup(name) {
    if (!canSync()) throw new Error('غير مسجل الدخول للسيرفر');
    if (!name) throw new Error('اسم النسخة ناقص');
    let lastErr = null;
    /* بنجرب مسار الحذف المفرد الأول، وبعده الدفعة — والاتنين بنتحقق منهم بعدها */
    try {
      await storageReq('/storage/v1/object/' + BACKUP_BUCKET + '/' + encodeURIComponent(name), { method: 'DELETE' });
    } catch (e) { lastErr = e; }
    if (lastErr) {
      try {
        await storageReq('/storage/v1/object/' + BACKUP_BUCKET, {
          method: 'DELETE',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ prefixes: [name] })
        });
        lastErr = null;
      } catch (e2) { lastErr = e2; }
    }
    /* التحقق: لو الملف لسه في القائمة يبقى الحذف ماحصلش */
    const rows = await listBackups();
    const still = (rows || []).some(r => String(r.id) === String(name));
    if (still) {
      const why = lastErr ? (' — ' + (lastErr.message || lastErr)) : '';
      throw new Error('السيرفر رفض حذف الملف أو الصلاحية مش كفاية (الملف لسه موجود)' + why);
    }
    return true;
  }
  /* الاحتفاظ بآخر N نسخة بس */
  async function pruneBackups(keep, keepName) {
    try {
      const rows = (await listBackups()) || [];   /* مرتبة: الأحدث الأول */
      const extra = rows.slice(keep || 7).filter(r => r.id !== keepName);
      if (!extra.length) return 0;
      await storageReq('/storage/v1/object/' + BACKUP_BUCKET, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prefixes: extra.map(r => r.id) })
      });
      return extra.length;
    } catch (e) { return 0; }
  }

  /* ---------------- إعدادات ---------------- */
  // الإعدادات مثبتة جوه البرنامج: أي محاولة تعديل من الواجهة بتتجاهل
  function configure() {
    cfg = builtinCfg();
    state.configured = true;
    renderChip();
    return true;
  }

  /** رفع كل البيانات الموجودة على الجهاز إلى السيرفر (يُستخدم بعد الاسترجاع أو أول تشغيل) */
  /* إعادة سحب كاملة: بتمسح مؤشر آخر سحب وتنزّل كل الجداول من الأول.
     آمنة: مش بتمسح أي بيانات محلية، وسحب كل جدول بيكتب بس الصفوف الأحدث. */
  async function resyncAll() {
    if (!canSync()) return { error: 'سجّل الدخول للسيرفر الأول' };
    if (busy) return { skipped: true };
    try {
      if (typeof App !== 'undefined' && App.snapshot) {
        const snap = await App.snapshot('قبل إعادة سحب كاملة');
        if (snap) await uploadBackup(snap);   /* على السيرفر كمان قبل أي سحب كامل */
      }
    } catch (e) { /* لا شيء */ }
    try { await DB.setMeta(PULL_KEY, {}); } catch (e) {}   /* المؤشر بقى في IndexedDB */
    try { localStorage.removeItem(PULL_KEY); } catch (e) {}
    state.lastPulled = null;
    return syncNow('resync');
  }

  /* أختام السيرفر لدفعة معرّفات — لو النداء فشل بنعتبر الحالة «مش معروفة»
     ومانرفعش الصف (أأمن من إننا نكتب فوق الأحدث). */
  async function serverStamps(table, ids) {
    const map = {};
    const cols = table === 'grades' ? 'id,updated_at,monthly,behaviour,homework,weekly,year_total' : 'id,updated_at';
    for (let i = 0; i < ids.length; i += 100) {
      const batch = ids.slice(i, i + 100);
      try {
        const rows = await api(`/rest/v1/${table}?select=${cols}&id=in.(${batch.map(encodeURIComponent).join(',')})`);
        (rows || []).forEach(r => {
          const empty = table === 'grades' && r.monthly == null && r.behaviour == null && r.homework == null && r.weekly == null && r.year_total == null;
          map[String(r.id)] = { ts: r.updated_at || '', empty: !!empty };
        });
      } catch (e) {
        batch.forEach(id => { map[String(id)] = '__unknown__'; });
      }
    }
    return map;
  }

  /* إعادة رفع كاملة آمنة: بترفع الصفوف المحلية اللي أحدث من السيرفر بس،
     وتتخطى اللي السيرفر أحدث منه، ومش بتمسح أي حاجة من الطابور. */
  async function pushAll() {
    if (!canSync()) throw new Error('سجّل الدخول للسيرفر الأول');
    if (busy) throw new Error('فيه مزامنة شغالة دلوقتي — استنى لحظة وجرب تاني');
    busy = true; state.running = true; state.error = ''; clearErrors(); renderChip();
    const report = { sent: 0, skipped: 0, failed: 0, byTable: {} };
    try {
      await ensureToken();
      for (const t of TABLES) {
        let rows = [];
        if (t === 'settings') {
          const st = await DB.getMeta('settings', null);
          if (st) rows = [Object.assign({ id: 'settings' }, st)];
        } else {
          rows = dedupeById(await DB.getAll(t));
        }
        rows = rows.filter(r => r && r.id != null && !r.deleted);
        const stat = { sent: 0, skipped: 0 };
        for (let i = 0; i < rows.length; i += 100) {
          const batch = rows.slice(i, i + 100);
          const server = await serverStamps(t, batch.map(r => String(r.id)));
          const out = batch.filter(r => {
            const s = server[String(r.id)];
            if (s === '__unknown__') return false;
            if (s === undefined) return true;              /* مش موجود على السيرفر */
            if (s.empty) { report.filledEmpty = (report.filledEmpty || 0) + 1; return true; }  /* السيرفر فاضي من القيم */
            if (isFutureStamp(s.ts)) return true;          /* تاريخ مستقبلي تالف → نرفع نسختنا */
            const local = r.updatedAt || '';
            return !!local && new Date(local) > new Date(s.ts);   /* الأحدث بس */
          });
          stat.skipped += batch.length - out.length;
          if (!out.length) continue;
          const send = out.map(r => {
            const s = server[String(r.id)];
            return (s && s.empty) ? Object.assign({}, r, { updatedAt: serverIso() }) : r;
          });
          try {
            const body = sameKeys(send.map(r => toServer(t, r)));
            await api(`/rest/v1/${t}?on_conflict=id`, {
              method: 'POST',
              headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
              body: JSON.stringify(body)
            });
            stat.sent += body.length;
          } catch (e) {
            stat.skipped += out.length;
            report.failed += out.length;
            noteError('رفع', t, e);
          }
        }
        report.sent += stat.sent; report.skipped += stat.skipped;
        report.byTable[t] = stat;
      }
      state.lastSync = new Date().toISOString();
      saveJSON('mc_sync_last', state.lastSync);
      return report;
    } finally {
      busy = false; busySince = 0; state.running = false;
      if (!state.lastFail && state.errors.length) {
        state.lastFail = state.errors[0].op + ' ' + (state.errors[0].table || '') + ': ' + (state.errors[0].msg || '');
        state.lastFailAt = new Date().toISOString();
      }
      renderChip();
    }
  }

  async function backupToServer(label) {
    if (!canSync()) throw new Error('المزامنة غير متصلة');
    await ensureToken();
    const dump = await DB.dumpAll();
    const body = JSON.stringify({ label: label || 'نسخة يدوية', ts: new Date().toISOString(), data: dump });
    const name = 'backup-' + new Date().toISOString().replace(/[:.]/g, '-') + '.json';
    const res = await fetch(cfg.url.replace(/\/$/, '') + '/storage/v1/object/backups/' + name, {
      method: 'POST',
      headers: { apikey: cfg.key, Authorization: 'Bearer ' + session.access_token, 'Content-Type': 'application/json', 'x-upsert': 'true' },
      body
    });
    if (!res.ok) {
      const t = await res.text();
      throw new Error('فشل رفع النسخة: ' + (t || res.status));
    }
    const meta = { id: 'snap-' + Date.now(), ts: new Date().toISOString(), label: label || 'نسخة يدوية', size_bytes: body.length, storage_path: name, created_by: (session.email || '') };
    await api('/rest/v1/snapshots', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify(meta) });
    return { name, size: body.length };
  }

  /* ---------------- شريط الحالة ---------------- */
  function statusText() {
    if (!state.configured) return 'المزامنة غير مفعّلة';
    if (!state.signedIn) return 'السيرفر جاهز · سجّل الدخول';
    if (!state.online) return 'غير متصل' + (state.pending ? ` · ${U.ar(state.pending)} في الانتظار` : '');
    if (state.running) return 'جارٍ التزامن…';
    const lastOkTs = state.lastOkAt ? Date.parse(state.lastOkAt) : (state.lastSync ? Date.parse(state.lastSync) : 0);
    const ageMin = lastOkTs ? Math.floor((Date.now() - lastOkTs) / 60000) : null;
    if (ageMin !== null && ageMin >= 2) {
      return 'آخر مزامنة من ' + U.ar(ageMin) + ' دقيقة' + (state.pending ? ' · ' + U.ar(state.pending) + ' في الانتظار' : '');
    }
    if (state.lastFail && !state.lastSync) return 'فشل التزامن: ' + state.lastFail;
    if (state.error) return 'خطأ: ' + state.error;
    const t = state.lastSync ? new Date(state.lastSync) : null;
    const hh = t ? String(t.getHours()).padStart(2, '0') + ':' + String(t.getMinutes()).padStart(2, '0') : '';
    const ago = state.lastSyncAgo ? ' · قبل ' + state.lastSyncAgo : '';
    return 'متصل' + (t ? ' · آخر مزامنة ' + U.ar(hh) + ago : '') + (state.pending ? ` · ${U.ar(state.pending)} في الانتظار` : '');
  }

  /* نافذة صغيرة من شارة المزامنة: الحالة + «مزامنة الآن» + «تسجيل الدخول للسيرفر».
     متاحة لأي مستخدم — من غير فتح شاشة الإعدادات ومن غير أي صلاحية إضافية. */
  function statusBits() {
    const bits = [];
    bits.push('السيرفر: ' + (state.configured ? 'متصل' : 'غير مفعّل'));
    bits.push('الدخول: ' + (state.signedIn ? 'مسجل' : 'غير مسجل'));
    bits.push('النت: ' + (state.online ? 'متاح' : 'مقطوع'));
    if (state.pending) bits.push('في الانتظار: ' + U.ar(state.pending));
    if (state.lastSync) bits.push('آخر مزامنة ناجحة: ' + U.fmtDateTime(state.lastSync));
    if (state.lastFail) bits.push('آخر محاولة فاشلة: ' + U.fmtDateTime(state.lastFailAt) + ' — ' + state.lastFail);
    if (state.error) bits.push('خطأ: ' + state.error);
    if (state.errors.length) bits.push('فشل: ' + U.ar(state.errors.length) + ' جدول');
    return bits.join(' · ');
  }

  /* تفاصيل المزامنة: آخر صف اتسحب + أخطاء الجداول بالنص */
  function detailBits() {
    const skewSec = Math.round(skewMs / 1000);
    const clock = '<div style="margin-top:4px">وقت السيرفر: ' + (serverTimeSeen ? U.esc(U.fmtDateTime(serverTimeSeen)) : '—') +
      ' · فرق الساعة: ' + U.ar(skewSec) + ' ثانية' +
      (state.futureRows ? ' · صفوف بتاريخ مستقبلي اترفع فوقها: ' + U.ar(state.futureRows) : '') +
      (state.filledEmpty ? ' · درجات اترفعت بقيمها (السيرفر كان فاضي): ' + U.ar(state.filledEmpty) : '') +
      (state.keptLocal ? ' · صفوف محلية اتحميت من صف سيرفر فاضي: ' + U.ar(state.keptLocal) : '') +
      (state.skippedEmpty ? ' · صفوف درجات فاضية اتجاهلت (مش بترفع ومش بتمسح): ' + U.ar(state.skippedEmpty) : '') +
      (state.casSkipped ? ' · كتابات اترفضت (السيرفر أحدث): ' + U.ar(state.casSkipped) : '') +
      (state.writeMismatch ? ' · كتابات السيرفر رجّع فيها قيم مختلفة (فضلت في الطابور): ' + U.ar(state.writeMismatch) : '') + '</div>';
    const syncLine = '<div style="margin-top:4px">آخر مزامنة ناجحة: <b>' + (state.lastOkAt || state.lastSync ? U.esc(U.fmtDateTime(state.lastOkAt || state.lastSync)) : 'لسه مفيش') + '</b>' +
      (state.lastFail ? ' · آخر محاولة فاشلة: ' + U.esc(U.fmtDateTime(state.lastFailAt)) + ' — <span style="color:var(--bad)">' + U.esc(state.lastFail) + '</span>' : '') + '</div>';
    const lp = state.lastPulled;
    const line1 = '<div>آخر صف اتسحب: ' + (lp
      ? ('<b>' + U.esc(lp.table) + '</b> · <span class="keep-latin">' + U.esc(String(lp.id)) + '</span> · ' + U.esc(U.fmtDateTime(lp.at)))
      : 'مفيش صفوف اتسحبت') + '</div>';
    const st = state.pullStats || {};
    const keys = Object.keys(st);
    let stats = '';
    if (keys.length) {
      stats = '<div style="margin-top:6px"><b>السحب من السيرفر:</b>' + keys.map((k) => {
        const v = st[k] || {};
        const tail = v.failed ? ' — <span style="color:var(--bad)">فشل</span>' : (' نزل ' + U.ar(v.fetched || 0) + ' · اتحدّث ' + U.ar(v.written || 0));
        return '<div style="margin-top:2px">' + U.esc(k) + ':' + tail + '</div>';
      }).join('') + '</div>';
    }
    if (!state.errors.length) {
      return clock + syncLine + line1 + stats + '<div style="margin-top:4px">مفيش أخطاء في آخر مزامنة.</div>';
    }
    const rows = state.errors.map((e) => '<div style="margin-top:5px"><b>' + U.esc(e.table) + '</b> — ' + U.esc(e.op) +
      (e.status ? ' · <span class="keep-latin">HTTP ' + e.status + '</span>' : '') +
      '<div class="small muted" style="direction:ltr;text-align:left">' + U.esc(e.msg) + '</div></div>').join('');
    return clock + syncLine + line1 + stats + '<div class="alert alert-warn" style="margin-top:6px">فشل ' + U.ar(state.errors.length) + ' جدول:' + rows + '</div>';
  }

  function panel() {
    if (typeof UI === 'undefined') return;
    const user = (typeof App !== 'undefined' && App.state && App.state.user) || {};
    const needPass = !state.signedIn;
    const m = UI.modal({
      title: 'المزامنة مع السيرفر',
      narrow: true,
      body: `<div id="syncPanelStatus" class="small" style="line-height:1.9;margin-bottom:6px">${U.esc(statusBits())}</div>
        <div id="syncPanelDetail" class="small" style="line-height:1.8;margin-bottom:10px">${detailBits()}</div>
        ${needPass ? `<label class="field"><span>كلمة المرور</span><input id="syncPanelPass" type="password" autocomplete="off"></label>
        <div class="small muted">رقم الدخول على السيرفر: <b class="keep-latin">${U.esc(emailFor(user.username || ''))}</b></div>` : ''}
        <div class="small muted" style="margin-top:8px">المزامنة بتشتغل لوحدها كل ٣٠ ثانية — «مزامنة الآن» للتزامن الفوري.</div>
        <div class="small muted" style="margin-top:4px">«إعادة سحب كاملة» بتنزّل كل البيانات من السيرفر من الأول — آمنة: مش بتمسح أي بيانات عندك، والأحدث بس هو اللي بيتكتب فوق الأقدم.</div>
        <div class="small muted" style="margin-bottom:4px">التوقيت من السيرفر: أختام <span class="keep-latin">updated_at</span> بتتكتب بـ<span class="keep-latin">now()</span> على السيرفر، والبرنامج بياخد الختم اللي راجع منه بعد كل كتابة — مفيش اعتماد على ساعة الجهاز في التعارض.</div>
        <div class="small muted" style="margin-bottom:6px">قاعدة التعارض: أي صف على السيرفر أحدث من نسختك مايتكتبش فوقه — بتنطبق على كل خانات الدرجات (شهري · أسبوعي · واجب · سلوك · سنوي · عملي · نشاط · غياب · امتحان) وعلى كل الجداول (درجات · تلاميذ · فصول · مواد · لجان · جدول · أقفال).</div>
        <div class="small" style="margin-bottom:8px">مستني الرفع: <b>${U.ar(state.pending || 0)}</b>${state.serverNewer ? ' · اتخطّى ' + U.ar(state.serverNewer) + ' صف لأن السيرفر أحدث' : ''}</div>
        <div class="small" style="margin-bottom:8px">${state.lastPushOkAt ? 'آخر رفع ناجح: ' + U.fmtDateTime(state.lastPushOkAt) : 'لسه محصلش رفع ناجح في الجلسة دي'}${state.lastPushFailAt ? ' · آخر فشل: ' + U.fmtDateTime(state.lastPushFailAt) : ''}${state.writeRefused ? ' · ' + U.ar(state.writeRefused) + ' صف رفضه السيرفر' : ''}</div>
        ${(state.lastPatches && state.lastPatches.length) ? `<details style="margin-top:8px"><summary class="small muted">آخر ${U.ar(state.lastPatches.length)} طلب درجات اتبعت للسيرفر</summary>
          <pre class="small keep-latin" style="white-space:pre-wrap;direction:ltr;text-align:left;max-height:180px;overflow:auto;margin-top:6px">${U.esc(state.lastPatches.map(x => x.at.slice(11, 19) + '  ' + JSON.stringify(x.body)).join('\n'))}</pre></details>` : ''}
        ${needPass ? '' : `<div class="row" style="gap:8px;flex-wrap:wrap;margin-top:10px">
          <button class="btn" data-resync type="button">إعادة سحب كاملة</button>
          <button class="btn" data-pushall type="button">إعادة رفع كاملة آمنة</button>
          <button class="btn btn-primary" data-pushnow type="button">إعادة رفع الآن</button>
        </div>
        <div class="small muted" style="margin-top:6px">«إعادة رفع كاملة آمنة» ترفع اللي عندك اللي أحدث من السيرفر بس، وتتخطى اللي السيرفر أحدث منه — ومش بتمسح أي حاجة من طابور الرفع.</div>`}`,
      footer: `<button class="btn" data-close>إغلاق</button>
        ${needPass ? '<button class="btn btn-primary" data-signin>تسجيل الدخول للسيرفر</button>'
                  : '<button class="btn btn-primary" data-now>مزامنة الآن</button>'}`
    });
    const paint = () => {
      const el = m.body.querySelector('#syncPanelStatus');
      if (el) el.textContent = statusBits();
      const dt = m.body.querySelector('#syncPanelDetail');
      if (dt) dt.innerHTML = detailBits();
    };
    m.foot.querySelector('[data-close]').addEventListener('click', () => m.close());
    const nowBtn = m.foot.querySelector('[data-now]');
    if (nowBtn) nowBtn.addEventListener('click', async () => {
      nowBtn.disabled = true; nowBtn.textContent = 'جارٍ التزامن…';
      const r = await (window.Sync && Sync.syncNow ? Sync.syncNow('manual') : syncNow('manual'));
      nowBtn.disabled = false; nowBtn.textContent = 'مزامنة الآن';
      if (r && r.error) UI.toast('تعذر التزامن: ' + r.error, 'bad', 5000);
      else if (r && r.skipped) UI.toast('المزامنة غير متاحة دلوقتي', 'warn');
      else if (r && r.errors && r.errors.length) UI.toast(`تم التزامن: رفع ${U.ar(r.sent || 0)} · نزل ${U.ar(r.fetched || 0)} · اتحدّث ${U.ar(r.got || 0)} — فشل ${U.ar(r.errors.length)} جدول`, 'warn', 8000);
      else UI.toast(`تم التزامن: رفع ${U.ar(r.sent || 0)} · نزل ${U.ar(r.fetched || 0)} · اتحدّث ${U.ar(r.got || 0)}`, 'ok', 5000);
      paint();
    });
    const pushNowBtn = m.body.querySelector('[data-pushnow]');
    if (pushNowBtn) pushNowBtn.addEventListener('click', async () => {
      pushNowBtn.disabled = true; pushNowBtn.textContent = 'جارٍ الرفع…';
      try {
        const n = await push();
        if ((state.errors || []).length) UI.toast('اترفع ' + U.ar(n || 0) + ' صف — وفيه ' + U.ar(state.errors.length) + ' خطأ: ' + state.errors[0].msg, 'warn', 9000);
        else UI.toast('اترفع ' + U.ar(n || 0) + ' صف للسيرفر', 'ok', 5000);
      } catch (e) { UI.toast('تعذر الرفع: ' + e.message, 'bad', 7000); }
      pushNowBtn.disabled = false; pushNowBtn.textContent = 'إعادة رفع الآن';
      paint();
    });
    const resyncBtn = m.body.querySelector('[data-resync]');
    if (resyncBtn) resyncBtn.addEventListener('click', async () => {
      resyncBtn.disabled = true; resyncBtn.textContent = 'جارٍ السحب الكامل…';
      const r = await (window.Sync && Sync.resyncAll ? Sync.resyncAll() : resyncAll());
      resyncBtn.disabled = false; resyncBtn.textContent = 'إعادة سحب كاملة';
      if (r && r.error) UI.toast('تعذر السحب الكامل: ' + r.error, 'bad', 6000);
      else if (r && r.skipped) UI.toast('فيه مزامنة شغالة دلوقتي — استنى لحظة وجرب تاني', 'warn');
      else if (r && r.errors && r.errors.length) UI.toast(`تم السحب الكامل: نزل ${U.ar(r.fetched || 0)} صف · اتحدّث ${U.ar(r.got || 0)} — فشل ${U.ar(r.errors.length)} جدول`, 'warn', 8000);
      else UI.toast(`تم السحب الكامل: نزل ${U.ar(r.fetched || 0)} صف · اتحدّث ${U.ar(r.got || 0)}`, 'ok', 5000);
      paint();
    });
    const pushAllBtn = m.body.querySelector('[data-pushall]');
    if (pushAllBtn) pushAllBtn.addEventListener('click', async () => {
      const ok = await UI.confirm({
        title: 'إعادة رفع كاملة آمنة',
        message: 'هيتم رفع البيانات الموجودة على الجهاز اللي أحدث من نسخة السيرفر بس.',
        detail: 'اللي السيرفر أحدث منه هيتخطى، ومش هيتكتب فوق أي صف أحدث. مفيش أي مسح للبيانات.'
      });
      if (!ok) return;
      pushAllBtn.disabled = true; pushAllBtn.textContent = 'جارٍ الرفع الآمن…';
      try {
        const r = await (window.Sync && Sync.pushAll ? Sync.pushAll() : pushAll());
        UI.toast(`تم الرفع الآمن: رفع ${U.ar(r.sent || 0)} وتخطى ${U.ar(r.skipped || 0)}` + (r.failed ? ` — فشل ${U.ar(r.failed)}` : ''), r.failed ? 'warn' : 'ok', 6000);
      } catch (e) {
        UI.toast('فشل الرفع الآمن: ' + e.message, 'bad', 6000);
      } finally {
        pushAllBtn.disabled = false; pushAllBtn.textContent = 'إعادة رفع كاملة آمنة';
        paint();
      }
    });
    const signBtn = m.foot.querySelector('[data-signin]');
    if (signBtn) signBtn.addEventListener('click', async () => {
      const pass = (m.body.querySelector('#syncPanelPass') || {}).value || '';
      if (!pass) return UI.toast('اكتب كلمة المرور', 'warn');
      signBtn.disabled = true; signBtn.textContent = 'جارٍ الدخول…';
      try {
        await signIn(user.username, pass);
        UI.toast('تم الدخول للسيرفر', 'ok');
        m.close();
        panel();
      } catch (e) {
        UI.toast('فشل الدخول: ' + e.message, 'bad', 5000);
        signBtn.disabled = false; signBtn.textContent = 'تسجيل الدخول للسيرفر';
      }
    });
  }

  function bindChip() {
    if (bindChip.done) return;
    bindChip.done = true;
    document.addEventListener('click', (ev) => {
      const chip = ev.target && ev.target.closest ? ev.target.closest('#syncChip') : null;
      if (!chip) return;
      ev.preventDefault();
      panel();
    });
  }

  function renderChip() {
    const el = document.getElementById('syncChip');
    if (!el) return;
    const okTs = state.lastOkAt ? Date.parse(state.lastOkAt) : (state.lastSync ? Date.parse(state.lastSync) : 0);
    if (okTs) {
      const sec = Math.max(0, Math.round((Date.now() - okTs) / 1000));
      state.lastSyncAgo = sec < 60 ? (sec + ' ث') : (Math.round(sec / 60) + ' د');
    }
    const stale = okTs ? (Date.now() - okTs > 2 * 60 * 1000) : false;
    const cls = !state.configured ? 'off' : (!state.signedIn ? 'idle' : (!state.online ? 'warn' : (state.error ? 'bad' : (stale ? 'warn' : 'ok'))));
    el.className = 'sync-chip ' + cls;
    el.innerHTML = `<span class="dot"></span><span>${U.esc(statusText())}</span>`;
    el.hidden = false;
  }

  /* ربط شارة المزامنة فورًا (مش معتمد على init) */
  try {
    if (document.readyState !== 'loading') bindChip();
    else document.addEventListener('DOMContentLoaded', bindChip);
  } catch (e) { /* لا شيء */ }

  return {
    _merge: { settings: mergeSettings, list: mergeList, newer: isNewer }, _toServer: toServer, _planGradePasses: planGradePasses, _preserveCleared: preserveCleared, _isServerNewer: isServerNewer, _GRADE_MAP: GRADE_MAP,
    nowIso: serverIso, skewSeconds: function () { return Math.round(skewMs / 1000); },
    init, configure, signIn, signOut, syncNow, resyncAll, pushAll, panel, statusBits, detailBits,
    fastSync, uploadBackup, listBackups, downloadBackup, deleteBackup, fetchProfiles, pruneBackups, snapRows, backupToServer, updatePassword, createAccount, ensureFreshSession, onAuthLost, onProfileChange, state, renderChip, emailFor,
    get cfg() { return cfg; }, get session() { return session; }
  };
})();
