/* ================= طبقة المزامنة مع السيرفر (Supabase) =================
   البرنامج يفضل شغال أوفلاين بالكامل: كل كتابة تتحفظ محلياً أولاً، وتتسجل في
   طابور «للرفع». لما النت يبقى موجود الطابور يترفع، وبعدها بنسحب أي تغييرات
   جديدة من السيرفر. التعارض: الأحدث يفوز على مستوى الصف الواحد. */
window.Sync = (function () {
  // إعدادات السيرفر مثبتة جوه البرنامج — مفيش خانات للمستخدم يكتبها
  const SUPABASE_URL = 'https://vfmkmpgwvbevtkcmmjew.supabase.co';
  const SUPABASE_KEY = 'sb_publishable_SjsR9IoipVHOilSQCpAbeA_76E24ppz';

  const TABLES = ['settings', 'classes', 'students', 'subjects', 'committees', 'schedule', 'grades', 'locks'];
  const SYNCED = TABLES.concat(['audit']);
  const CFG_KEY = 'mc_sync_cfg';
  const SESSION_KEY = 'mc_sync_session';
  const DEVICE_KEY = 'mc_device_id';
  const PULL_KEY = 'mc_sync_lastpull';
  const EMAIL_DOMAIN = '@menshawy.local';

  let cfg = null, session = null, busy = false, timer = null, applyingRemote = false;
  let authLostHandler = null;
  const state = { configured: false, signedIn: false, online: navigator.onLine, pending: 0, lastSync: null, error: '', running: false };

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
    session = loadJSON(SESSION_KEY) || null;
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
      timer = setInterval(() => { if (canSync()) syncNow('interval'); }, 30000);
      setTimeout(() => syncNow('start'), 1500);
    }
    return state;
  }

  function canSync() { return state.configured && state.signedIn && state.online; }

  /* ---------------- الطابور ---------------- */
  let enqueueChain = Promise.resolve();
  function enqueue(table, op, rows) {
    /* كل الإضافات بتمشي ورا بعضها عشان مايحصلش إدخالين لنفس الصف في نفس اللحظة */
    enqueueChain = enqueueChain.then(() => enqueueInner(table, op, rows)).catch((e) => console.warn('enqueue', e));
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
    const res = await fetch(cfg.url.replace(/\/$/, '') + path, { method: o.method || 'GET', headers, body: o.body });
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
    const allowSignup = !(opts && opts.allowSignup === false);
    const email = emailFor(username);
    let data = null;
    try {
      data = await api('/auth/v1/token?grant_type=password', {
        method: 'POST', noAuth: true,
        body: JSON.stringify({ email, password: String(password || '') })
      });
    } catch (e) {
      // الحساب مش موجود على السيرفر: نعمل حساب جديد بنفس رقم الدخول وكلمة المرور
      const msg = String(e.message || '');
      if (/invalid|credentials|not found|does not exist/i.test(msg) && !allowSignup) {
        throw new Error('رقم الدخول أو كلمة المرور غير صحيحة على السيرفر');
      }
      if (/invalid|credentials|not found|does not exist/i.test(msg)) {
        let up = null;
        try {
          up = await api('/auth/v1/signup', { method: 'POST', noAuth: true, body: JSON.stringify({ email, password: String(password || '') }) });
        } catch (e2) {
          throw new Error('تعذر إنشاء حساب على السيرفر: ' + e2.message);
        }
        if (!up || !up.access_token) {
          throw new Error('رقم الدخول أو كلمة المرور غير صحيحة على السيرفر (الحساب موجود بكلمة مرور مختلفة)');
        }
        data = up;
      } else {
        throw e;
      }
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
    practical: 'practical', activity: 'activity', absenceDays: 'absence_days', exam: 'exam', examAbsent: 'exam_absent'
  };

  function toServer(table, row) {
    const base = { updated_at: row.updatedAt || new Date().toISOString(), device_id: deviceId(), deleted: !!row.deleted };
    if (table === 'students' || table === 'grades') {
      const map = table === 'students' ? STUDENT_MAP : GRADE_MAP;
      const out = Object.assign({ id: row.id }, base);
      Object.keys(map).forEach(k => { if (k !== 'id' && row[k] !== undefined) out[map[k]] = row[k]; });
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
      if (rows.length) {
        await api('/rest/v1/audit?on_conflict=id', {
          method: 'POST',
          headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
          body: JSON.stringify(sameKeys(rows))
        });
      }
      for (const it of items2) await DB.del('outbox', it.seq);
      sent += items2.length;
      delete byTable.audit;
    }
    for (const table of Object.keys(byTable)) {
      const all = byTable[table];
      /* أحدث مدخل لكل معرّف: بيمنع إن نفس الصف يتبعت مرتين في نفس الدفعة،
         وبيمسح التكرار المتراكم في الطابور في نفس اللفة */
      const latest = new Map();
      all.forEach(it => {
        const k = String(it.id);
        const cur = latest.get(k);
        if (!cur || (Number(it.ts) || 0) >= (Number(cur.ts) || 0)) latest.set(k, it);
      });
      const list = Array.from(latest.values()).slice(0, 200);
      const sentIds = new Set(list.map(i => String(i.id)));
      const upserts = dedupeById(list.filter(i => i.op !== 'delete' && i.payload).map(i => toServer(table, i.payload)));
      const deletes = list.filter(i => i.op === 'delete');
      // حماية من الكتابة القديمة فوق الأحدث: نقارن updated_at الموجود على السيرفر
      let skipIds = new Set();
      if (upserts.length) {
        const ids = upserts.map(u => u.id);
        try {
          const cur = await api(`/rest/v1/${table}?select=id,updated_at&id=in.(${ids.map(encodeURIComponent).join(',')})`);
          (cur || []).forEach(row => {
            const local = upserts.find(u => u.id === row.id);
            if (local && row.updated_at && new Date(row.updated_at) > new Date(local.updated_at)) skipIds.add(row.id);
          });
        } catch (e) { /* لو الجدول فاضي أو مش موجود نكمل عادي */ }
      }
      const toSend = upserts.filter(u => !skipIds.has(u.id));
      if (toSend.length) {
        await api(`/rest/v1/${table}?on_conflict=id`, {
          method: 'POST',
          headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
          body: JSON.stringify(sameKeys(toSend))
        });
      }
      if (deletes.length) {
        const ids = deletes.map(d => d.id);
        await api(`/rest/v1/${table}?id=in.(${ids.map(encodeURIComponent).join(',')})`, { method: 'DELETE' });
      }
      for (const it of all) { if (sentIds.has(String(it.id))) await DB.del('outbox', it.seq); }
      sent += list.length;
    }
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
    const since = lastPull('audit');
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
    setLastPull('audit', maxTs);
    return added;
  }

  /* ---------------- السحب ---------------- */
  function lastPull(table) {
    const all = loadJSON(PULL_KEY) || {};
    return all[table] || '1970-01-01T00:00:00.000Z';
  }
  function setLastPull(table, iso) {
    const all = loadJSON(PULL_KEY) || {};
    all[table] = iso;
    saveJSON(PULL_KEY, all);
  }

  async function pull() {
    await ensureToken();
    let changed = 0;
    {
      for (const table of TABLES) {
        const since = lastPull(table);
        let rows = [];
        try {
          rows = await api(`/rest/v1/${table}?select=*&updated_at=gt.${encodeURIComponent(since)}&order=updated_at.asc&limit=1000`);
        } catch (e) { continue; }
        if (!rows || !rows.length) continue;
        let maxTs = since;

        try {
        if (table === 'settings') {
          const remote = rows[rows.length - 1];
          if (remote.updated_at > maxTs) maxTs = remote.updated_at;
          const localSettings = await DB.getMeta('settings', null);
          const localTs = (localSettings && localSettings.updatedAt) || '';
          if (!localTs || new Date(remote.updated_at) > new Date(localTs)) {
            const obj = fromServer('settings', remote);
            applyingRemote = true;
            try { await DB.setMeta('settings', obj); } finally { applyingRemote = false; }
            changed++;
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
            if (!curTs || new Date(r.updated_at) > new Date(curTs)) {
              applyingRemote = true;
              try { await DB.put(table, obj); } finally { applyingRemote = false; }
              changed++;
            }
          }
        }
        setLastPull(table, maxTs);
        } catch (err) { console.warn('pull ' + table, err); }
      }
      try { changed += await pullAudit(); } catch (e) { console.warn('pull audit', e); }
    }
    return changed;
  }

  async function pullProfile() {
    try {
      const rows = await api('/rest/v1/profiles?select=*&id=eq.' + encodeURIComponent(session.user_id));
      if (rows && rows[0]) { state.profile = rows[0]; saveJSON('mc_sync_profile', rows[0]); }
    } catch (e) {}
  }

  /* ---------------- التزامن الكامل ---------------- */
  async function syncNow(reason) {
    if (busy) return { skipped: true };
    if (!canSync()) { await refreshPending(); return { skipped: true }; }
    busy = true; state.running = true; state.error = ''; renderChip();
    try {
      const sent = await push();
      const got = await pull();
      state.lastSync = new Date().toISOString();
      saveJSON('mc_sync_last', state.lastSync);
      if (got && typeof App !== 'undefined' && App.reload) { await App.reload(); if (App.render) App.render(); }
      return { sent, got };
    } catch (e) {
      state.error = e.message || String(e);
      if (e.status === 401) {
        try { await refreshSession(); state.signedIn = true; }
        catch (e2) { lostSession('انتهت الجلسة على السيرفر — سجّل دخول تاني'); }
      }
      return { error: state.error };
    } finally {
      busy = false; state.running = false; renderChip();
    }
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
    try { localStorage.removeItem(PULL_KEY); } catch (e) {}
    return syncNow('resync');
  }

  async function pushAll() {
    if (!canSync()) throw new Error('سجّل الدخول للسيرفر الأول');
    await ensureToken();
    const tables = ['settings', 'classes', 'students', 'subjects', 'committees', 'schedule', 'grades', 'locks'];
    let total = 0;
    for (const t of tables) {
      let rows = [];
      if (t === 'settings') {
        const st = await DB.getMeta('settings', null);
        if (st) rows = [Object.assign({ id: 'settings' }, st)];
      } else {
        rows = dedupeById(await DB.getAll(t));
      }
      if (!rows.length) continue;
      for (let i = 0; i < rows.length; i += 200) {
        const batch = sameKeys(rows.slice(i, i + 200).map(r => toServer(t, r)));
        await api(`/rest/v1/${t}?on_conflict=id`, {
          method: 'POST',
          headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
          body: JSON.stringify(batch)
        });
        total += batch.length;
      }
    }
    state.lastSync = new Date().toISOString();
    saveJSON('mc_sync_last', state.lastSync);
    renderChip();
    return total;
  }

  /* ---------------- النسخ الاحتياطي على السيرفر ---------------- */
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
    if (state.error) return 'خطأ: ' + state.error;
    const t = state.lastSync ? new Date(state.lastSync) : null;
    const hh = t ? String(t.getHours()).padStart(2, '0') + ':' + String(t.getMinutes()).padStart(2, '0') : '';
    return 'متصل' + (t ? ' · آخر مزامنة ' + U.ar(hh) : '') + (state.pending ? ` · ${U.ar(state.pending)} في الانتظار` : '');
  }

  /* نافذة صغيرة من شارة المزامنة: الحالة + «مزامنة الآن» + «تسجيل الدخول للسيرفر».
     متاحة لأي مستخدم — من غير فتح شاشة الإعدادات ومن غير أي صلاحية إضافية. */
  function statusBits() {
    const bits = [];
    bits.push('السيرفر: ' + (state.configured ? 'متصل' : 'غير مفعّل'));
    bits.push('الدخول: ' + (state.signedIn ? 'مسجل' : 'غير مسجل'));
    bits.push('النت: ' + (state.online ? 'متاح' : 'مقطوع'));
    if (state.pending) bits.push('في الانتظار: ' + U.ar(state.pending));
    if (state.lastSync) bits.push('آخر مزامنة: ' + U.fmtDateTime(state.lastSync));
    if (state.error) bits.push('خطأ: ' + state.error);
    return bits.join(' · ');
  }

  function panel() {
    if (typeof UI === 'undefined') return;
    const user = (typeof App !== 'undefined' && App.state && App.state.user) || {};
    const needPass = !state.signedIn;
    const m = UI.modal({
      title: 'المزامنة مع السيرفر',
      narrow: true,
      body: `<div id="syncPanelStatus" class="small" style="line-height:1.9;margin-bottom:10px">${U.esc(statusBits())}</div>
        ${needPass ? `<label class="field"><span>كلمة المرور</span><input id="syncPanelPass" type="password" autocomplete="off"></label>
        <div class="small muted">رقم الدخول على السيرفر: <b class="keep-latin">${U.esc(emailFor(user.username || ''))}</b></div>` : ''}
        <div class="small muted" style="margin-top:8px">المزامنة بتشتغل لوحدها كل ٣٠ ثانية — «مزامنة الآن» للتزامن الفوري.</div>
        <div class="small muted" style="margin-top:4px">«إعادة سحب كاملة» بتنزّل كل البيانات من السيرفر من الأول — آمنة: مش بتمسح أي بيانات عندك، والأحدث بس هو اللي بيتكتب فوق الأقدم.</div>`,
      footer: `<button class="btn" data-close>إغلاق</button>
        ${needPass ? '<button class="btn btn-primary" data-signin>تسجيل الدخول للسيرفر</button>'
                  : '<button class="btn" data-resync>إعادة سحب كاملة</button><button class="btn btn-primary" data-now>مزامنة الآن</button>'}`
    });
    const paint = () => {
      const el = m.body.querySelector('#syncPanelStatus');
      if (el) el.textContent = statusBits();
    };
    m.foot.querySelector('[data-close]').addEventListener('click', () => m.close());
    const nowBtn = m.foot.querySelector('[data-now]');
    if (nowBtn) nowBtn.addEventListener('click', async () => {
      nowBtn.disabled = true; nowBtn.textContent = 'جارٍ التزامن…';
      const r = await (window.Sync && Sync.syncNow ? Sync.syncNow('manual') : syncNow('manual'));
      nowBtn.disabled = false; nowBtn.textContent = 'مزامنة الآن';
      if (r && r.error) UI.toast('تعذر التزامن: ' + r.error, 'bad', 5000);
      else if (r && r.skipped) UI.toast('المزامنة غير متاحة دلوقتي', 'warn');
      else UI.toast(`تم التزامن: رفع ${U.ar(r.sent || 0)} وسحب ${U.ar(r.got || 0)}`, 'ok', 4000);
      paint();
    });
    const resyncBtn = m.foot.querySelector('[data-resync]');
    if (resyncBtn) resyncBtn.addEventListener('click', async () => {
      resyncBtn.disabled = true; resyncBtn.textContent = 'جارٍ السحب الكامل…';
      const r = await (window.Sync && Sync.resyncAll ? Sync.resyncAll() : resyncAll());
      resyncBtn.disabled = false; resyncBtn.textContent = 'إعادة سحب كاملة';
      if (r && r.error) UI.toast('تعذر السحب الكامل: ' + r.error, 'bad', 6000);
      else if (r && r.skipped) UI.toast('فيه مزامنة شغالة دلوقتي — استنى لحظة وجرب تاني', 'warn');
      else UI.toast(`تم السحب الكامل: رفع ${U.ar(r.sent || 0)} وسحب ${U.ar(r.got || 0)}`, 'ok', 5000);
      paint();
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
    const cls = !state.configured ? 'off' : (!state.signedIn ? 'idle' : (!state.online ? 'warn' : (state.error ? 'bad' : 'ok')));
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
    init, configure, signIn, signOut, syncNow, resyncAll, pushAll, panel, statusBits, backupToServer, updatePassword, createAccount, ensureFreshSession, onAuthLost, state, renderChip, emailFor,
    get cfg() { return cfg; }, get session() { return session; }
  };
})();
