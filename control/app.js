/* ================= تشغيل البرنامج والتنقل والرئيسية ================= */
window.Screens = window.Screens || {};
window.Actions = window.Actions || {};

const App = (function () {
  const PERMS = {
    admin: ['settings', 'users', 'edit', 'print', 'backup'],
    data: ['edit', 'print', 'backup'],
    view: ['print'],
    teacher: ['print']
  };

  const state = {
    settings: null, students: [], classes: [], subjects: [], committees: [],
    schedule: [], users: [], audit: [], user: null, view: 'dashboard'
  };

  const VIEW_TITLES = {
    dashboard: 'الرئيسية', students: 'التلاميذ', seating: 'الجلوس واللجان', settings: 'بيانات المدرسة والعام',
    subjects: 'المواد والنهايات', classes: 'الصفوف والفصول', schedule: 'الجدول الامتحاني',
    print: 'الطباعة', users: 'المستخدمون', audit: 'سجل التعديلات', backup: 'النسخ الاحتياطي'
  };

  function can(perm) {
    const role = state.user ? state.user.role : null;
    return !!(role && (PERMS[role] || []).includes(perm));
  }

  /* ---------------- الإعداد الافتراضي للمواد ---------------- */
  function defaultSubjects() {
    const base = [
      { name: 'اللغة العربية والخط العربي', yearWork: 70, exam: 30, practical: 0, termActual: 40, annualMax: 80, annualMin: 40, passPct: 50, countsInTotal: true },
      { name: 'اللغة الإنجليزية', yearWork: 70, exam: 30, practical: 0, termActual: 30, annualMax: 60, annualMin: 30, passPct: 50, countsInTotal: true },
      { name: 'الدراسات الاجتماعية', yearWork: 70, exam: 30, practical: 0, termActual: 20, annualMax: 40, annualMin: 20, passPct: 50, countsInTotal: true },
      { name: 'الرياضيات', yearWork: 70, exam: 30, practical: 0, termActual: 30, annualMax: 60, annualMin: 30, passPct: 50, countsInTotal: true },
      { name: 'العلوم', yearWork: 70, exam: 24, practical: 6, termActual: 20, annualMax: 40, annualMin: 20, passPct: 50, countsInTotal: true },
      { name: 'التربية الفنية', yearWork: 70, exam: 30, practical: 0, termActual: 10, annualMax: 20, annualMin: 10, passPct: 50, countsInTotal: false },
      { name: 'الكمبيوتر وتكنولوجيا المعلومات', yearWork: 70, exam: 24, practical: 6, termActual: 10, annualMax: 20, annualMin: 10, passPct: 50, countsInTotal: false },
      { name: 'التربية الدينية', yearWork: 70, exam: 30, practical: 0, termActual: 20, annualMax: 40, annualMin: 20, passPct: 50, countsInTotal: false },
      { name: 'نشاط اختياري ١', yearWork: 100, exam: 0, practical: 0, termActual: 10, annualMax: 20, annualMin: 10, passPct: 50, countsInTotal: false },
      { name: 'نشاط اختياري ٢', yearWork: 100, exam: 0, practical: 0, termActual: 10, annualMax: 20, annualMin: 10, passPct: 50, countsInTotal: false },
      { name: 'التربية الرياضية', yearWork: 100, exam: 0, practical: 0, termActual: 10, annualMax: 20, annualMin: 10, passPct: 50, countsInTotal: false },
      { name: 'التربية الموسيقية', yearWork: 100, exam: 0, practical: 0, termActual: 10, annualMax: 20, annualMin: 10, passPct: 50, countsInTotal: false }
    ];
    return base.map((s, i) => ({
      id: 'sub-default-' + (i + 1),
      order: i + 1,
      active: true,
      components: s.yearWork === 100
        ? { monthly: 40, behavior: 20, homework: 20, weekly: 20 }
        : { monthly: 30, behavior: 10, homework: 10, weekly: 20 },
      ...s
    }));
  }

  /* ---------------- تحميل البيانات ---------------- */
  async function reload() {
    const [students, classes, subjects, committees, schedule, users, audit] = await Promise.all([
      DB.getAll('students'), DB.getAll('classes'), DB.getAll('subjects'),
      DB.getAll('committees'), DB.getAll('schedule'), DB.getAll('users'), DB.getAll('audit')
    ]);
    state.students = students || [];
    state.classes = classes || [];
    state.subjects = subjects || [];
    state.committees = committees || [];
    state.schedule = schedule || [];
    state.users = users || [];
    state.audit = (audit || []).sort((a, b) => (b.ts || '').localeCompare(a.ts || '')).slice(0, 2000);
    state.settings = await DB.getMeta('settings', null);
  }

  async function restoreData(data) {
    for (const store of ['students', 'classes', 'subjects', 'committees', 'schedule', 'users']) {
      await DB.clear(store);
      const rows = data[store] || [];
      if (rows.length) await DB.bulkPut(store, rows);
    }
    if (data.settings) await DB.setMeta('settings', data.settings);
    await reload();
    applyBrand();
  }

  async function snapshot(label) {
    const data = await DB.dumpAll();
    await DB.put('snapshots', { ts: new Date().toISOString(), label: label || '', data });
    const all = await DB.getAll('snapshots');
    if (all.length > 10) {
      all.sort((a, b) => (b.ts || '').localeCompare(a.ts || ''));
      for (const s of all.slice(10)) await DB.del('snapshots', s.id);
    }
  }

  async function log(action, entity, entityId, item, oldValue, newValue) {
    await DB.put('audit', {
      ts: new Date().toISOString(),
      userId: state.user ? state.user.id : '',
      userName: state.user ? (state.user.displayName || state.user.username) : 'النظام',
      action, entity, entityId: entityId || '', item: item || '',
      oldValue: oldValue || '', newValue: newValue || ''
    });
  }

  /* ---------------- الشاشات ---------------- */
  function dashboard() {
    const active = state.students.filter(s => (s.status || 'مقيد') !== 'محوَّل خارجاً');
    const boys = active.filter(s => s.gender === 'ذكر').length;
    const girls = active.filter(s => s.gender === 'أنثى').length;
    const noNid = active.filter(s => !s.nationalId).length;
    const noClass = active.filter(s => !s.classId).length;
    const noSeat = active.filter(s => !s.seatNumber).length;
    const noRel = active.filter(s => !s.religion).length;
    const noEnroll = active.filter(s => !s.enrollmentStatus).length;
    const committees = state.committees;
    const assigned = active.filter(s => s.committeeId).length;
    const subjects = state.subjects.filter(s => s.active);
    const termTotal = subjects.filter(s => s.countsInTotal).reduce((a, s) => a + (Number(s.termActual) || 0), 0);
    const annualTotal = subjects.filter(s => s.countsInTotal).reduce((a, s) => a + (Number(s.annualMax) || 0), 0);
    const lastBackup = state.settings.lastBackupAt;
    const backupOld = !lastBackup || (Date.now() - new Date(lastBackup).getTime() > 7 * 86400000);

    const alerts = [];
    if (!active.length) alerts.push(['info', 'لم يتم إدخال تلاميذ بعد. ابدأ من شاشة التلاميذ أو استورد ملف Excel.']);
    if (noNid) alerts.push(['warn', `${U.ar(noNid)} تلميذاً بدون رقم قومي — يظهرون في تقرير جودة البيانات.`]);
    if (noClass) alerts.push(['warn', `${U.ar(noClass)} تلميذاً بدون فصل.`]);
    if (noRel) alerts.push(['warn', `${U.ar(noRel)} تلميذاً بدون ديانة.`]);
    if (noEnroll) alerts.push(['warn', `${U.ar(noEnroll)} تلميذاً بدون حالة قيد.`]);
    if (noSeat) alerts.push(['warn', `${U.ar(noSeat)} تلميذاً بدون رقم جلوس.`]);
    if (active.length && committees.length && assigned !== active.length) alerts.push(['warn', `${U.ar(active.length - assigned)} تلميذاً بدون لجنة.`]);
    if (active.length && !committees.length) alerts.push(['warn', 'لم يتم توزيع اللجان بعد.']);
    if (!state.schedule.length) alerts.push(['info', 'الجدول الامتحاني فارغ — لن يظهر في كارت الجلوس.']);
    if (termTotal !== 140) alerts.push(['warn', `مجموع الدرجات الفعلية للمواد الأساسية ${U.ar(termTotal)} بدلاً من ١٤٠.`]);
    if (annualTotal !== 280) alerts.push(['warn', `النهاية العظمى آخر العام ${U.ar(annualTotal)} بدلاً من ٢٨٠.`]);
    if (backupOld) alerts.push(['warn', lastBackup ? 'آخر نسخة احتياطية مر عليها أكثر من أسبوع.' : 'لم تُعمل نسخة احتياطية بعد.']);

    const recent = state.audit.slice(0, 8).map(a => `<li><span>${U.esc(a.action)} — ${U.esc(a.item || '')}</span><span class="small muted">${U.fmtDateTime(a.ts)}</span></li>`).join('');

    return `
    <div class="stats">
      ${UI.stat('إجمالي التلاميذ', U.ar(active.length), `${U.ar(boys)} بنين · ${U.ar(girls)} بنات`)}
      ${UI.stat('الفصول', U.ar(state.classes.length), `${U.ar((state.settings.grades || []).length)} صفوف`)}
      ${UI.stat('اللجان', U.ar(committees.length), committees.length ? `${U.ar(assigned)} تلميذاً موزعين` : 'لم تُوزع بعد', committees.length ? 'ok' : 'warn')}
      ${UI.stat('المواد المفعّلة', U.ar(subjects.length), `${U.ar(subjects.filter(s => !s.active).length)} موقوفة · ${U.ar(subjects.filter(s => s.countsInTotal).length)} تضاف للمجموع · ${U.ar(subjects.filter(s => !s.countsInTotal).length)} لا تضاف`)}
    </div>

    <div class="card">
      <div class="card-head"><div><h3>تنبيهات ونواقص</h3><div class="sub">${alerts.length ? `${U.ar(alerts.length)} تنبيه` : 'لا توجد تنبيهات'}</div></div></div>
      <div class="card-body">
        ${alerts.length ? alerts.map(([k, t]) => `<div class="alert alert-${k}">${U.esc(t)}</div>`).join('') : '<div class="alert alert-ok">كل البيانات الأساسية مكتملة.</div>'}
      </div>
    </div>

    <div class="card">
      <div class="card-head"><div><h3>خطوات البدء</h3><div class="sub">من إعداد المدرسة إلى طباعة الكشوف</div></div></div>
      <div class="card-body">
        <div class="row">
          <button class="btn" data-nav="settings">١. بيانات المدرسة والعام</button>
          <button class="btn" data-nav="subjects">٢. المواد والنهايات</button>
          <button class="btn" data-nav="classes">٣. الصفوف والفصول</button>
          <button class="btn" data-nav="students">٤. التلاميذ والاستيراد</button>
          <button class="btn" data-nav="seating">٥. أرقام الجلوس واللجان</button>
          <button class="btn btn-primary" data-nav="print">٦. الطباعة</button>
        </div>
      </div>
    </div>

    <div class="card">
      <div class="card-head"><div><h3>آخر التعديلات</h3><div class="sub">أحدث ${U.ar(8)} عمليات في السجل</div></div>
        <button class="btn btn-sm" data-nav="audit">كل السجل</button></div>
      <div class="card-body">
        ${recent ? `<ul class="list-plain">${recent}</ul>` : '<div class="muted">لا توجد تعديلات بعد.</div>'}
      </div>
    </div>`;
  }

  Screens.dashboard = dashboard;

  /* ---------------- الرسم والتنقل ---------------- */
  async function render() {
    if (!state.user) return;
    const title = VIEW_TITLES[state.view] || '';
    document.getElementById('pageTitle').textContent = title;
    document.querySelectorAll('.nav-item').forEach(b => b.classList.toggle('active', b.dataset.nav === state.view));
    const el = document.getElementById('views');
    const fn = Screens[state.view];
    if (!fn) { el.innerHTML = '<div class="alert alert-warn">الشاشة غير متاحة</div>'; return; }
    try {
      const html = await fn();
      el.innerHTML = html;
    } catch (err) {
      console.error(err);
      el.innerHTML = `<div class="alert alert-bad">خطأ في عرض الشاشة: ${U.esc(err.message)}</div>`;
    }
    const binder = App['bind' + state.view.charAt(0).toUpperCase() + state.view.slice(1)];
    if (binder) binder();
    updateSub();
  }

  function updateSub() {
    const sub = document.getElementById('pageSub');
    if (!sub) return;
    const st = state.settings;
    sub.textContent = st ? `${st.schoolName} — ${st.academicYear}` : '';
  }

  function go(view) {
    if (view === 'settings' && !can('settings')) { UI.toast('غير مسموح لك بفتح الإعدادات', 'bad'); return; }
    if (view === 'users' && !can('users')) { UI.toast('غير مسموح لك بفتح المستخدمين', 'bad'); return; }
    state.view = view;
    if (document.getElementById('printRoot').classList.contains('on')) Print.close();
    render();
  }

  function applyBrand() {
    const st = state.settings || {};
    const bn = document.getElementById('brandName');
    const by = document.getElementById('brandYear');
    if (bn) bn.textContent = st.schoolName || 'مدرسة عبد الله المنشاوي';
    if (by) by.textContent = st.academicYear || '';
    const ls = document.getElementById('loginSchool');
    if (ls) ls.textContent = st.schoolName || 'مدرسة عبد الله المنشاوي الإعدادية';
    document.title = 'كنترول ' + (st.schoolName || 'مدرسة عبد الله المنشاوي');
    const chip = document.getElementById('userName');
    const role = document.getElementById('userRole');
    if (chip && state.user) chip.textContent = state.user.displayName || state.user.username;
    if (role && state.user) role.textContent = App.roleLabel(state.user.role);
    document.querySelectorAll('[data-nav="settings"],[data-nav="users"]').forEach(b => {
      b.style.display = can(b.dataset.nav === 'settings' ? 'settings' : 'users') ? '' : 'none';
    });
  }

  /* ---------------- الدخول ---------------- */
  function show(el) {
    ['loginScreen', 'setupScreen', 'app'].forEach(id => {
      document.getElementById(id).hidden = (id !== el);
    });
  }

  async function afterLogin(user) {
    state.user = user;
    sessionStorage.setItem('mc_session', user.id);
    user.lastLoginAt = new Date().toISOString();
    await DB.put('users', user);
    await reload();
    state.user = state.users.find(u => u.id === user.id) || user;
    show('app');
    applyBrand();
    go('dashboard');
    startClock();
  }

  function logout() {
    sessionStorage.removeItem('mc_session');
    state.user = null;
    if (document.getElementById('printRoot').classList.contains('on')) Print.close();
    show('loginScreen');
    const p = document.getElementById('loginPass');
    if (p) p.value = '';
  }

  function bindLogin() {
    const form = document.getElementById('loginForm');
    form.addEventListener('submit', async e => {
      e.preventDefault();
      const username = document.getElementById('loginUser').value.trim();
      const pass = document.getElementById('loginPass').value;
      const err = document.getElementById('loginError');
      err.hidden = true;
      const users = await DB.getAll('users');
      const user = users.find(u => u.username === username);
      if (!user) { err.textContent = 'اسم المستخدم غير موجود'; err.hidden = false; return; }
      if (user.active === false) { err.textContent = 'هذا الحساب موقوف'; err.hidden = false; return; }
      const { hash } = await U.hashPassword(pass, user.salt);
      if (hash !== user.passHash) { err.textContent = 'كلمة المرور غير صحيحة'; err.hidden = false; return; }
      await afterLogin(user);
    });
  }

  function bindSetup() {
    const form = document.getElementById('setupForm');
    form.addEventListener('submit', async e => {
      e.preventDefault();
      const f = new FormData(form);
      const err = document.getElementById('setupError');
      err.hidden = true;
      const pass = String(f.get('password'));
      if (pass !== String(f.get('password2'))) { err.textContent = 'تأكيد كلمة المرور غير مطابق'; err.hidden = false; return; }
      if (pass.length < 4) { err.textContent = 'كلمة المرور قصيرة (٤ أحرف على الأقل)'; err.hidden = false; return; }
      const settings = {
        schoolName: String(f.get('schoolName')).trim(),
        governorate: String(f.get('governorate')).trim(),
        administration: String(f.get('administration')).trim(),
        academicYear: String(f.get('academicYear')).trim(),
        principal: String(f.get('principal')).trim(),
        controlHead: String(f.get('controlHead')).trim(),
        computerOfficer: String(f.get('computerOfficer')).trim(),
        studentAffairs: String(f.get('studentAffairs')).trim(),
        seatStart: U.num(f.get('seatStart')) || 1,
        ageDate: f.get('ageDate'),
        term1Days: U.num(f.get('term1Days')) || 106,
        term2Days: U.num(f.get('term2Days')) || 65,
        studentsPerCommittee: U.num(f.get('studentsPerCommittee')) || 20,
        term2Start: f.get('term2Start') || '',
        grades: ['الصف الأول الإعدادي', 'الصف الثاني الإعدادي'],
        rules: {
          gradeThresholds: { acceptable: 64.9, good: 74.9, veryGood: 84.9 },
          religionPass: 50,
          noRounding: true,
          rankingScope: 'school',
          topStudentsScale: 140,
          examMinTerm2: 9,
          quality65Base: 'attendees-exam-only',
          secondRound: 'any-failing-subject',
          enrollmentStatuses: ['مستجد', 'منقول', 'معيد', 'منازل'],
          transferredIsSeparateFlag: true
        },
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };
      await DB.setMeta('settings', settings);
      await DB.bulkPut('subjects', defaultSubjects());
      const { hash, salt } = await U.hashPassword(pass);
      const user = {
        id: U.uid('usr'),
        username: String(f.get('username')).trim() || 'admin',
        displayName: String(f.get('displayName')).trim(),
        role: 'admin',
        active: true,
        passHash: hash, salt,
        createdAt: new Date().toISOString()
      };
      await DB.put('users', user);
      await afterLogin(user);
      await log('إعداد البرنامج لأول مرة', 'settings', 'settings', settings.schoolName, '', settings.academicYear);
      UI.toast('تم إنشاء البرنامج بنجاح', 'ok', 4000);
    });
  }

  /* ---------------- الساعة وحالة الاتصال ---------------- */
  let clockTimer = null;
  function startClock() {
    const el = document.getElementById('clock');
    const fmt = new Intl.DateTimeFormat('ar-EG', {
      timeZone: 'Africa/Cairo', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
      hour: '2-digit', minute: '2-digit'
    });
    const tick = () => { if (el) el.textContent = fmt.format(new Date()); };
    tick();
    if (clockTimer) clearInterval(clockTimer);
    clockTimer = setInterval(tick, 20000);
  }

  function netStatus() {
    const dot = document.getElementById('netDot');
    const badge = document.getElementById('offlineBadge');
    const online = navigator.onLine;
    if (dot) { dot.classList.toggle('off', !online); dot.title = online ? 'متصل' : 'غير متصل — يعمل من الذاكرة المحلية'; }
    if (badge) {
      badge.textContent = online ? 'يعمل بدون إنترنت' : 'غير متصل — يعمل';
      badge.className = 'badge ' + (online ? 'badge-ok' : 'badge-warn');
    }
  }

  /* ---------------- التشغيل ---------------- */
  async function boot() {
    await DB.open();
    bindLogin();
    bindSetup();
    const settings = await DB.getMeta('settings', null);
    const users = await DB.getAll('users');
    if (!settings || !users.length) {
      show('setupScreen');
    } else {
      state.settings = settings;
      applyBrand();
      const sid = sessionStorage.getItem('mc_session');
      const user = users.find(u => u.id === sid && u.active !== false);
      if (user) await afterLogin(user);
      else show('loginScreen');
    }
    netStatus();
    window.addEventListener('online', netStatus);
    window.addEventListener('offline', netStatus);

    document.getElementById('nav').addEventListener('click', e => {
      const b = e.target.closest('[data-nav]');
      if (b) go(b.dataset.nav);
    });
    document.addEventListener('click', e => {
      const nav = e.target.closest('[data-nav]');
      if (nav && !nav.closest('#nav')) { go(nav.dataset.nav); return; }
      const el = e.target.closest('[data-action]');
      if (!el) return;
      const action = el.dataset.action;
      if (action === 'logout') { logout(); return; }
      const editActions = ['student-add', 'student-edit', 'student-transfer', 'students-import', 'students-sort', 'subject-add', 'subject-edit', 'subject-toggle', 'subject-up', 'subject-down', 'class-add', 'class-edit', 'class-del', 'grade-del', 'committee-add', 'committee-edit', 'committee-del', 'seating-auto-seats', 'seating-auto-committees', 'seating-apply-ranges', 'schedule-add', 'schedule-edit', 'schedule-del', 'backup-import', 'snapshot-restore', 'snapshot-del'];
      if (editActions.includes(action) && !can('edit')) { UI.toast('غير مسموح لك بتعديل البيانات', 'bad'); return; }
      const fn = Actions[action];
      if (fn) { try { fn(el, e); } catch (err) { console.error(err); UI.toast('حدث خطأ: ' + err.message, 'bad'); } }
    });

    // تسجيل عامل الخدمة للعمل بدون إنترنت
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('./sw.js').then(reg => {
        reg.addEventListener('updatefound', () => {
          const w = reg.installing;
          if (!w) return;
          w.addEventListener('statechange', () => {
            if (w.state === 'installed' && navigator.serviceWorker.controller) {
              UI.toast('تم تنزيل تحديث للبرنامج. أغلق الصفحة وافتحها لتطبيقه.', 'warn', 6000);
            }
          });
        });
      }).catch(err => console.warn('SW', err));
    }
  }

  const api = {
    state, can, reload, render, go, applyBrand, snapshot, log, restoreData, boot, logout,
    roleLabel: v => v, ROLE_LABELS: {}
  };
  return api;
})();

window.App = App;
document.addEventListener('DOMContentLoaded', () => {
  App.boot().catch(err => {
    console.error(err);
    document.body.insertAdjacentHTML('afterbegin', `<div style="padding:20px;background:#fbe8ea;color:#a11f2c;font-family:Tahoma">تعذر تشغيل البرنامج: ${err.message}</div>`);
  });
});
