/* ================= تشغيل البرنامج والتنقل والرئيسية ================= */
window.Screens = window.Screens || {};
window.Actions = window.Actions || {};

const APP_VERSION = '٢٠٢٦.١٢.١٥٨';

const App = (function () {
  const PERMS = {
    admin: ['settings', 'users', 'edit', 'print', 'backup', 'grades', 'lock', 'unlock'],
    control: ['grades', 'lock', 'unlock', 'print'],
    /* رئيس لجنة النظام والمراقبة: نفس صلاحيات رئيس الكنترول بالظبط —
       رصد ومراجعة وقفل وطباعة وكل الصفوف، ومن غير إدارة مستخدمين أو إعدادات أو حذف */
    system: ['grades', 'lock', 'unlock', 'print'],
    teacher: ['grades', 'print'],
    viewer: ['print']
  };

  const state = {
    settings: null, students: [], classes: [], subjects: [], committees: [],
    schedule: [], users: [], audit: [], grades: [], locks: [], user: null, view: 'dashboard'
  };

  const VIEW_TITLES = {
    dashboard: 'الرئيسية', students: 'التلاميذ', inclusion: 'تدقيق الدمج والمعيدين', seating: 'الجلوس واللجان', grades: 'الرصد والدرجات', rs1: 'الشيت اليدوي أولى إعدادي', rs2: 'الشيت اليدوي تانية إعدادي', settings: 'بيانات المدرسة والعام',
    subjects: 'المواد والنهايات', classes: 'الصفوف والفصول', schedule: 'الجدول الامتحاني',
    print: 'الطباعة', printcalc: 'حاسبة الطباعة', invigilators: 'المراقبون', correctors: 'المصححون', conflicts: 'الموانع', statement: 'بيان الدرجات', passcert: 'بيان نجاح', certpct: 'شهادة النسبة المئوية', users: 'المستخدمون', audit: 'سجل التعديلات', backup: 'النسخ الاحتياطي', account: 'حسابي'
  };

  const COPYRIGHT = () => '© ' + U.ar(new Date().getFullYear()) + ' Mr. Bassem Reda — جميع الحقوق محفوظة';

  function paintCopyright() {
    const txt = COPYRIGHT();
    ['copyright', 'copyrightLogin'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.textContent = txt;
    });
  }

  function can(perm) {
    const role = state.user ? state.user.role : null;
    return !!(role && (PERMS[role] || []).includes(perm));
  }

  /* ---------------- الإعداد الافتراضي للمواد ---------------- */
  function defaultSubjects() {
    const base = [
      { name: 'اللغة العربية والخط العربي', yearWork: 70, exam: 30, practical: 0, termActual: 40, annualMax: 80, annualMin: 40, passPct: 50, passMark: 9, countsInTotal: true },
      { name: 'اللغة الإنجليزية', yearWork: 70, exam: 30, practical: 0, termActual: 30, annualMax: 60, annualMin: 30, passPct: 50, passMark: 9, countsInTotal: true },
      { name: 'الدراسات الاجتماعية', yearWork: 70, exam: 30, practical: 0, termActual: 20, annualMax: 40, annualMin: 20, passPct: 50, passMark: 9, countsInTotal: true },
      { name: 'الرياضيات', yearWork: 70, exam: 30, practical: 0, termActual: 30, annualMax: 60, annualMin: 30, passPct: 50, passMark: 9, countsInTotal: true },
      { name: 'العلوم', yearWork: 70, exam: 24, practical: 6, termActual: 20, annualMax: 40, annualMin: 20, passPct: 50, passMark: 9, countsInTotal: true },
      { name: 'التربية الفنية', yearWork: 70, exam: 30, practical: 0, termActual: 10, annualMax: 20, annualMin: 10, passPct: 50, passMark: 9, countsInTotal: false },
      { name: 'الكمبيوتر وتكنولوجيا المعلومات', yearWork: 70, exam: 24, practical: 6, termActual: 10, annualMax: 20, annualMin: 10, passPct: 50, passMark: 9, countsInTotal: false },
      { name: 'التربية الدينية', yearWork: 70, exam: 30, practical: 0, termActual: 40, annualMax: 40, annualMin: 28, passPct: 70, passMark: 9, countsInTotal: false, termFull: true },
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

  /* ترقية ناعمة: ضبط درجة النجاح في الترم الثاني والنهاية الصغرى الرسمية
     لأي مادة قديمة مش موجود فيها الحقل — من غير ما نلمس أي درجة أو إعداد تاني. */
  const OFFICIAL_LIMITS = {
    'اللغة العربية والخط العربي': { max: 80, min: 40 },
    'اللغة الإنجليزية': { max: 60, min: 30 },
    'الدراسات الاجتماعية': { max: 40, min: 20 },
    'الرياضيات': { max: 60, min: 30 },
    'العلوم': { max: 40, min: 20 },
    'التربية الفنية': { max: 20, min: 10 },
    'الكمبيوتر وتكنولوجيا المعلومات': { max: 20, min: 10 },
    'التربية الدينية': { max: 40, min: 28 },
    'نشاط اختياري ١': { max: 20, min: 10 },
    'نشاط اختياري ٢': { max: 20, min: 10 },
    'التربية الرياضية': { max: 20, min: 10 },
    'التربية الموسيقية': { max: 20, min: 10 }
  };
  const OFFICIAL_PASS = {
    'التربية الدينية': { passMark: 9, annualMin: 28, passPct: 70, annualMax: 40, termActual: 40, termFull: true }
  };
  function migrateSubjects(list) {
    let changed = false;
    (list || []).forEach((s) => {
      /* النهايات الرسمية: أي مادة نهايتها الصغرى أو العظمى مخزّنة صفر تتاخد من الرسمي */
      const offMax = OFFICIAL_LIMITS[s.name];
      if (offMax) {
        if (!Number(s.annualMax)) { s.annualMax = offMax.max; changed = true; }
        if (!Number(s.annualMin)) { s.annualMin = offMax.min; changed = true; }
        if (!Number(s.termActual)) { s.termActual = s.termFull ? offMax.max : offMax.max / 2; changed = true; }
      }
      const off2 = OFFICIAL_PASS[s.name];
      if (off2 && (Number(s.passMark) !== off2.passMark || Number(s.passPct) !== off2.passPct || Number(s.annualMin) !== off2.annualMin || Number(s.annualMax) !== off2.annualMax || Number(s.termActual) !== off2.termActual || !s.termFull)) {
        s.passMark = off2.passMark; s.passPct = off2.passPct; s.annualMin = off2.annualMin;
        s.annualMax = off2.annualMax; s.termActual = off2.termActual; s.termFull = true;
        s.updatedAt = U.nowStamp(); changed = true; return;
      }
      if (s.passMark === undefined || s.passMark === null || s.passMark === '' || Number(s.passMark) === 0) {
        const off = OFFICIAL_PASS[s.name] || {};
        s.passMark = off.passMark != null ? off.passMark : 9;
        if (off.annualMin && !Number(s.annualMin)) s.annualMin = off.annualMin;
        if (off.passPct) s.passPct = off.passPct;
        s.updatedAt = s.updatedAt || new Date().toISOString();
        changed = true;
      }
    });
    return changed;
  }

  /* ---------------- تحميل البيانات ---------------- */
  /* حذف آمن للمزامنة: بنعلّم الصف deleted بدل ما نشيله من الجهاز،
     عشان الحذف يوصل للسيرفر وباقي الأجهزة (الحذف المحلي لوحده كان بيضيع) */
  async function softDelete(table, id) {
    try {
      const row = await DB.get(table, id);
      if (!row) { await DB.del(table, id); return; }
      row.deleted = true;
      row.updatedAt = (window.Sync && Sync.nowIso) ? Sync.nowIso() : new Date().toISOString();
      await DB.put(table, row);
    } catch (e) { console.warn('softDelete', e); }
  }
  async function reload() {
    const [students, classes, subjects, committees, schedule, users, audit, grades, locks] = await Promise.all([
      DB.getAll('students'), DB.getAll('classes'), DB.getAll('subjects'),
      DB.getAll('committees'), DB.getAll('schedule'), DB.getAll('users'), DB.getAll('audit'),
      DB.getAll('grades'), DB.getAll('locks')
    ]);
    const alive = (list) => (list || []).filter(r => !(r && r.deleted));
    state.grades = alive(grades);
    state.locks = alive(locks);
    state.students = alive(students);
    state.classes = alive(classes);
    const liveSubjects = alive(subjects);
    if (migrateSubjects(liveSubjects)) { try { await DB.bulkPut('subjects', liveSubjects); } catch (e) { console.warn('subject migrate', e); } }
    state.subjects = liveSubjects;
    state.committees = alive(committees);
    state.schedule = alive(schedule);
    state.users = users || [];
    state.audit = (audit || []).sort((a, b) => (b.ts || '').localeCompare(a.ts || '')).slice(0, 2000);
    state.settings = await DB.getMeta('settings', null);
    try { if (window.Logo && Logo.load) await Logo.load(); } catch (e) { /* لا شيء */ }
  }

  async function restoreData(data) {
    /* الاسترجاع بيغيّر كل حاجة محليًا، فمينفعش يتبعت للسيرفر تلقائيًا:
       بنعلّق إخطار المزامنة أثناء الكتابة، وبنفضّي طابور الرفع القديم.
       الرفع للسيرفر يبقى قرار المستخدم (زرار «رفع نسخة الآن»). */
    await DB.suspendAsync(async () => {
      for (const store of ['students', 'classes', 'subjects', 'committees', 'schedule', 'users', 'grades', 'locks']) {
        await DB.clear(store);
        const rows = data[store] || [];
        if (rows.length) await DB.bulkPut(store, rows);
      }
      if (data.settings) await DB.setMeta('settings', data.settings, true);
      try { await DB.clear('outbox'); } catch (e) { /* لا شيء */ }
    });
    await reload();
    applyBrand();
  }

  /* نسخة تلقائية يومية — نقطة استرجاع لو حصل أي حاجة */
  async function autoSnapshot() {
    try {
      const snaps = await DB.getAll('snapshots');
      const last = snaps.map(x => x.ts || '').sort().pop() || '';
      if (last && (Date.now() - new Date(last).getTime()) < 24 * 3600 * 1000) return false;
      const snap = await snapshot('نسخة يومية');
      /* نفس النسخة تترفع على السيرفر في الخلفية (لو مش مسجل دخول بترجع skipped) */
      try {
        /* مش بنرفع قبل ما يكون فيه سحب من السيرفر في الجلسة دي — عشان ما تترفعش نسخة ناقصة */
        const pulled = window.Sync && Sync.state && Sync.state.lastPulled;
        if (window.Sync && Sync.uploadBackup && pulled) {
          Sync.uploadBackup(snap).then((r) => {
            if (r && r.error) console.warn('backup upload', r.error);
          }).catch((e) => console.warn('backup upload', e));
        }
      } catch (e) { /* لا شيء */ }
      return true;
    } catch (e) { return false; }
  }

  async function snapshot(label) {
    const data = await DB.dumpAll();
    const snap = { id: 'snap-' + Date.now().toString(36), ts: new Date().toISOString(), label: label || '', data };
    await DB.put('snapshots', snap);
    const all = await DB.getAll('snapshots');
    if (all.length > 10) {
      all.sort((a, b) => (b.ts || '').localeCompare(a.ts || ''));
      for (const s of all.slice(10)) await DB.del('snapshots', s.id);
    }
    return snap;
  }

  async function log(action, entity, entityId, item, oldValue, newValue) {
    await DB.put('audit', {
      id: 'aud-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8),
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
      <div class="card-head"><div><h3>الرصد</h3><div class="sub">حالة رصد المواد للترم الأول</div></div>
        <button class="btn btn-sm btn-primary" data-nav="grades">فتح الرصد</button></div>
      <div class="card-body">
        ${gradeCard()}
      </div>
    </div>

    <div class="card">
      <div class="card-head"><div><h3>خطوات البدء</h3><div class="sub">من إعداد المدرسة إلى طباعة الكشوف</div></div></div>
      <div class="card-body">
        <div class="row">
          ${[
            ['settings', 'بيانات المدرسة والعام', 'settings'],
            ['subjects', 'المواد والنهايات'],
            ['classes', 'الصفوف والفصول'],
            ['students', 'التلاميذ والاستيراد'],
            ['seating', 'أرقام الجلوس واللجان'],
            ['print', 'الطباعة', '', 'btn-primary']
          ].filter(x => !x[2] || can(x[2])).map((x, i) => `<button class="btn ${x[3] || ''}" data-nav="${x[0]}">${U.ar(i + 1)}. ${x[1]}</button>`).join('')}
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

  function gradeCard() {
    if (typeof Grades === 'undefined') return '<div class="muted">وحدة الرصد غير محمّلة.</div>';
    const act = state.students.filter(s => (s.status || 'مقيد') !== 'محوَّل خارجاً');
    const subs = state.subjects.filter(s => s.active);
    if (!act.length || !subs.length || !state.classes.length) {
      return '<div class="alert alert-info">أدخل التلاميذ والفصول والمواد أولاً، وبعدها يبدأ الرصد.</div>';
    }
    const rows = subs.slice(0, 6).map(s => {
      let total = 0, yw = 0, ex = 0;
      state.classes.forEach(c => {
        const list = act.filter(x => x.classId === c.id);
        if (!list.length) return;
        total += list.length;
        list.forEach(st => {
          const rec = state.grades.find(g => g.id === Grades.recId(st.id, s.id, 1));
          if (Grades.ywDone(rec)) yw++;
          if (Grades.examDone(rec, s)) ex++;
        });
      });
      const p = total ? Math.round((yw / total) * 100) : 0;
      return `<li><span>${U.esc(s.name)}</span><span class="small muted">أعمال السنة ${U.ar(yw)}/${U.ar(total)} · الامتحان ${U.ar(ex)}/${U.ar(total)}</span></li>`;
    }).join('');
    return `<ul class="list-plain">${rows}</ul>`;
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
    /* الحفاظ على خانة البحث: لو المستخدم بيكتب، نرجّع التركيز والمؤشر بعد إعادة البناء */
    const active = document.activeElement;
    const keepId = (active && active.id && el.contains(active) && /^(INPUT|TEXTAREA|SELECT)$/.test(active.tagName)) ? active.id : null;
    let caret = null;
    if (keepId && active.tagName !== 'SELECT' && typeof active.selectionStart === 'number') {
      caret = [active.selectionStart, active.selectionEnd];
    }
    try {
      const html = await fn();
      el.innerHTML = html;
      if (keepId) {
        const again = document.getElementById(keepId);
        if (again) {
          again.focus();
          if (caret && typeof again.setSelectionRange === 'function') {
            try { again.setSelectionRange(caret[0], caret[1]); } catch (e) { /* لا شيء */ }
          }
        }
      }
    } catch (err) {
      console.error(err);
      el.innerHTML = `<div class="alert alert-bad">خطأ في عرض الشاشة: ${U.esc(err.message)}</div>`;
    }
    const binder = App['bind' + state.view.charAt(0).toUpperCase() + state.view.slice(1)];
    if (binder) binder();
    if (U.arabizeInputs) U.arabizeInputs(el);
    if (window.Sync && Sync.renderChip) Sync.renderChip();
    updateSub();
  }

  function updateSub() {
    const sub = document.getElementById('pageSub');
    if (!sub) return;
    const st = state.settings;
    sub.textContent = st ? `${st.schoolName} — ${U.ar(st.academicYear)}` : '';
  }

  function go(view) {
    if (view === 'settings' && !can('settings')) { UI.toast('غير مسموح لك بفتح الإعدادات', 'bad'); return; }
    if (view === 'users' && !can('users')) { UI.toast('غير مسموح لك بفتح المستخدمين', 'bad'); return; }
    state.view = view;
    if (document.getElementById('printRoot').classList.contains('on')) Print.close();
    render();
  }

  /* ---------------- الهوية الرسمية للمدرسة ----------------
     الاسم الرسمي: مدرسة عبدالله المنشاوي للتعليم الأساسي
     والتوقيعات: مسئول الحاسب والجدول أ/ باسم رضا حلمي — مدير المدرسة أ/ إيناس فتحي غانم */
  const SCHOOL_NAME_OFFICIAL = 'مدرسة عبدالله المنشاوي للتعليم الأساسي';
  const LEGACY_SCHOOL_NAMES = ['مدرسة عبد الله المنشاوي الإعدادية', 'مدرسة عبدالله المنشاوي الإعدادية', 'مدرسة عبد الله المنشاوي', 'مدرسة عبدالله المنشاوي'];
  function normalizeIdentity(st) {
    if (!st) return false;
    let changed = false;
    const nm = String(st.schoolName || '').trim();
    if (!nm || LEGACY_SCHOOL_NAMES.includes(nm)) { st.schoolName = SCHOOL_NAME_OFFICIAL; changed = true; }
    const pr = String(st.principal || '').trim();
    if (!pr || pr === 'إبراهيم السيد') { st.principal = 'أ/ إيناس فتحي غانم'; changed = true; }
    const co = String(st.computerOfficer || '').trim();
    if (!co || co === 'باسم رضا') { st.computerOfficer = 'أ/ باسم رضا حلمي'; changed = true; }
    if (changed) {
      try { DB.setMeta('settings', st, true); } catch (e) { /* لا شيء */ }
      try { App.log('ضبط الاسم الرسمي للمدرسة والتوقيعات', 'settings', 'settings', st.schoolName, '', ''); } catch (e) { /* لا شيء */ }
    }
    return changed;
  }

  function applyBrand() {
    const st = state.settings || {};
    try { normalizeIdentity(st); } catch (e) { /* لا شيء */ }
    try { if (window.Logo && Logo.apply) Logo.apply(); } catch (e) { /* لا شيء */ }
    try { if (window.Theme && Theme.apply) Theme.apply(st); } catch (e) { /* لا شيء */ }
    const bn = document.getElementById('brandName');
    const by = document.getElementById('brandYear');
    paintCopyright();
    const verEl = document.getElementById('appVersion');
    if (verEl) verEl.textContent = 'الإصدار ' + APP_VERSION;
    const tbs = document.getElementById('tbSchool');
    const name = st.schoolName || SCHOOL_NAME_OFFICIAL;
    if (bn) {
      bn.textContent = name;
      // تصغير الخط تدريجياً حتى يظهر الاسم كامل في سطرين بدون قطع
      let fs = 13;
      bn.style.fontSize = fs + 'px';
      let guard = 0;
      while (bn.scrollHeight > bn.clientHeight + 1 && fs > 9.5 && guard++ < 20) {
        fs -= 0.5;
        bn.style.fontSize = fs + 'px';
      }
    }
    if (tbs) tbs.textContent = name;
    if (by) by.textContent = U.ar(st.academicYear || '');
    const ls = document.getElementById('loginSchool');
    if (ls) ls.textContent = st.schoolName || SCHOOL_NAME_OFFICIAL;
    document.title = 'كنترول ' + (st.schoolName || SCHOOL_NAME_OFFICIAL);
    const chip = document.getElementById('userName');
    const role = document.getElementById('userRole');
    if (chip && state.user) chip.textContent = state.user.displayName || state.user.username;
    if (role && state.user) role.textContent = App.roleLabel(state.user.role);
    document.querySelectorAll('[data-nav="settings"],[data-nav="users"],[data-nav="backup"]').forEach(b => {
      const perm = b.dataset.nav === 'settings' ? 'settings' : b.dataset.nav === 'users' ? 'users' : 'backup';
      b.style.display = can(perm) ? '' : 'none';
    });

  }

  const OWNER_PHONE = '01028138022';
  function samePhone(v) { return U.toLatin(String(v || '')).replace(/[^0-9]/g, '') === OWNER_PHONE; }

  /** يتأكد إن حساب مسئول الحاسب برقم المدرسة موجود — يصلّح قواعد البيانات القديمة */
  async function ensureOwnerAccount() {
    const settings = await DB.getMeta('settings', null);
    if (!settings) return null;
    const users = await DB.getAll('users');
    const existing = users.find(u => samePhone(u.username));
    if (existing) return existing;
    const user = {
      id: U.uid('usr'),
      username: OWNER_PHONE,
      displayName: 'باسم رضا',
      job: 'مسئول الحاسب',
      role: 'admin',
      active: true,
      allowedSubjects: [],
      mustSetPassword: true,
      otp: null,
      createdAt: new Date().toISOString(),
      migrated: true
    };
    await DB.put('users', user);
    try {
      await log('إنشاء حساب مسئول الحاسب تلقائياً', 'users', user.id, user.username, '',
        users.length ? 'ترقية قاعدة بيانات قديمة' : 'قاعدة بيانات بدون مستخدمين');
    } catch (e) { /* التسجيل مش حرج */ }
    return user;
  }

  /* ---------------- الدخول ---------------- */
  function show(el) {
    ['loginScreen', 'setupScreen', 'setpassScreen', 'app'].forEach(id => {
      document.getElementById(id).hidden = (id !== el);
    });
  }

  /* الجلسة: لو «البقاء متصلاً» شغال بتتخزن في localStorage (بتفضل بعد قفل البرنامج)،
     ولو مقفول بتتخزن في sessionStorage (بتنتهي مع قفل البرنامج). */
  const SESSION_KEY_PERSIST = 'mc_session';
  const SESSION_KEY_TEMP = 'mc_session_tmp';

  function saveSession(userId, remember) {
    try {
      if (remember) {
        localStorage.setItem(SESSION_KEY_PERSIST, userId);
        sessionStorage.removeItem(SESSION_KEY_TEMP);
      } else {
        sessionStorage.setItem(SESSION_KEY_TEMP, userId);
        localStorage.removeItem(SESSION_KEY_PERSIST);
      }
    } catch (e) {}
  }

  function readSession() {
    try {
      return sessionStorage.getItem(SESSION_KEY_TEMP) || localStorage.getItem(SESSION_KEY_PERSIST) || null;
    } catch (e) { return null; }
  }

  function clearSession() {
    try { sessionStorage.removeItem(SESSION_KEY_TEMP); } catch (e) {}
    try { localStorage.removeItem(SESSION_KEY_PERSIST); } catch (e) {}
  }

  /* الاسم/الوظيفة/الدور بيتقروا من السيرفر بعد الدخول (قراءة بس — مفيش كتابة على profiles) */
  async function refreshOwnProfileFromServer(user) {
    try {
      const prof = (window.Sync && Sync.state && Sync.state.profile) || null;
      if (!prof || !user) return user;
      const patch = {};
      if (prof.name && prof.name !== user.displayName) patch.displayName = prof.name;
      if (prof.job && prof.job !== user.job) patch.job = prof.job;
      if (prof.role && prof.role !== user.role) patch.role = prof.role;
      if (!Object.keys(patch).length) return user;
      Object.assign(user, patch);
      await DB.put('users', user);
      const i = state.users.findIndex(u => u.id === user.id);
      if (i >= 0) Object.assign(state.users[i], patch);
    } catch (e) { /* لا شيء */ }
    return user;
  }

  /* تحديث بيانات المستخدم المحلي من بروفايل السيرفر — بيخلي الصلاحيات تتغيّر فورًا */
  async function applyServerProfile(prof) {
    try {
      const u = state.user;
      if (!u || !prof) return;
      let changed = false;
      if (prof.name && prof.name !== u.displayName) { u.displayName = prof.name; changed = true; }
      if (prof.job && prof.job !== u.job) { u.job = prof.job; changed = true; }
      if (prof.role && prof.role !== u.role) { u.role = prof.role; changed = true; }
      if (!changed) return;
      await DB.put('users', u);
      const i = state.users.findIndex(x => x.id === u.id);
      if (i >= 0) Object.assign(state.users[i], { displayName: u.displayName, job: u.job, role: u.role });
      try { render(); } catch (e) { /* لا شيء */ }
      UI.toast('تم تحديث بياناتك وصلاحياتك من السيرفر', 'ok', 6000);
    } catch (e) { /* لا شيء */ }
  }

  async function afterLogin(user, remember) {
    state.user = user;
    saveSession(user.id, remember !== false);
    user.lastLoginAt = new Date().toISOString();
    await DB.put('users', user);
    await refreshOwnProfileFromServer(user);
    await reload();
    state.user = state.users.find(u => u.id === user.id) || user;
    show('app');
    applyBrand();
    go('dashboard');
    startClock();
    try { await autoSnapshot(); } catch (e) { /* لا شيء */ }
  }

  function logout() {
    clearSession();
    if (window.Sync && Sync.signOut) { try { Sync.signOut(); } catch (e) {} }
    state.user = null;
    if (document.getElementById('printRoot').classList.contains('on')) Print.close();
    show('loginScreen');
    const p = document.getElementById('loginPass');
    if (p) p.value = '';
  }

  /* رابط «إعداد المدرسة لأول مرة» بيظهر لمسئول الحاسب بس: جهاز جديد + رقمه هو اللي مكتوب */
  function maybeShowSetupLink() {
    const box = document.getElementById('setupLink');
    const inp = document.getElementById('loginUser');
    if (!box) return;
    const typed = U.toLatin((inp && inp.value) || '').replace(/[^0-9]/g, '');
    box.hidden = !(!state.settings && typed && samePhone(typed));
  }

  function bindSetupLink() {
    const goSetup = document.getElementById('goSetup');
    if (goSetup) goSetup.addEventListener('click', () => {
      show('setupScreen');
      if (U.enhanceDates) U.enhanceDates(document.getElementById('setupScreen') || document);
    });
    const inp = document.getElementById('loginUser');
    if (inp) {
      inp.addEventListener('input', maybeShowSetupLink);
      inp.addEventListener('change', maybeShowSetupLink);
    }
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
      /* مطابقة مرنة: نفس الرقم بمسافات أو +20 أو أرقام عربية يلاقي حسابه */
      const norm = (v) => {
        let t = String(v == null ? '' : v).trim();
        if (U.toLatin) t = U.toLatin(t);
        t = t.replace(/\s+/g, '').replace(/^\+?20/, '').replace(/^00/, '');
        return t;
      };
      const user = users.find(u => String(u.username).trim() === username)
        || users.find(u => norm(u.username) && norm(u.username) === norm(username));
      let srvErr = null;
      if (!user && window.Sync && navigator.onLine && pass) {
        // جهاز جديد: الدخول من السيرفر ثم تنزيل البيانات وإنشاء الحساب محلياً
        const remEl = document.getElementById('loginRemember');
        try { await serverLoginAndCreate(username, pass, !remEl || remEl.checked); return; }
        catch (e) { srvErr = e; console.warn('server login', e.message); }
      }
      if (!user) {
        const m = String((srvErr && srvErr.message) || '');
        if (/not confirmed|email_not_confirmed/i.test(m)) {
          err.textContent = 'الحساب موجود على السيرفر بس لسه محتاج تأكيد الإيميل، والسيرفر بيقفل الدخول لحد ما يتأكد. مسئول الحاسب يقفل «Confirm email» من إعدادات السيرفر، وبعدها الدخول هيفتح.';
          err.hidden = false;
          return;
        }
        if (srvErr && /رقم الدخول|invalid|credentials|غير صحيحة/i.test(m)) {
          err.textContent = 'رقم الدخول أو الكود غير صحيح. اتأكد إن رقم الدخول مكتوب بالحرف زي ما هو في شاشة «أعضاء الكنترول» — ممكن يكون حروف مش رقم تليفون.';
          err.hidden = false;
          return;
        }
        if (srvErr) {
          err.textContent = 'تعذر الدخول للسيرفر: ' + m;
          err.hidden = false;
          return;
        }
        err.innerHTML = 'الحساب ده مش موجود على الجهاز ده ومش موجود على السيرفر — كلّم مسئول الحاسب.' +
          (samePhone(username) ? ' <button type="button" class="btn btn-sm" id="selfHealBtn" style="margin-top:6px">إنشاء حساب مسئول الحاسب على الجهاز ده</button>' : '');
        err.hidden = false;
        maybeShowSetupLink();
        const heal = document.getElementById('selfHealBtn');
        if (heal) heal.addEventListener('click', async () => {
          /* إنشاء صريح بتأكيد — ومحلي بس، مفيش أي كتابة على السيرفر */
          const ok = await UI.confirm({
            title: 'إنشاء حساب مسئول الحاسب',
            message: 'هيتعمل حساب «مسئول الحاسب» على الجهاز ده بس (مش على السيرفر)، وبتختار له كلمة سر بعد كده.',
            detail: 'استخدمه بس لو فعلاً مفيش أي حساب على الجهاز. لو رقمك موجود على السيرفر، اقفل الرسالة واكتب رقمك وكلمة السر ودوس «دخول».',
            okText: 'إنشاء'
          });
          if (!ok) return;
          const created = await ensureOwnerAccount();
          if (!created) { UI.toast('مفيش بيانات مدرسة على الجهاز ده — اعمل إعداد أول مرة', 'bad', 4000); return; }
          App.Auth.openSetPassword(created);
        });
        return;
      }
      if (user.active === false) { err.textContent = 'هذا الحساب موقوف'; err.hidden = false; return; }
      if (user.mustSetPassword) { App.Auth.openSetPassword(user); return; }
      if (!pass) { err.textContent = 'اكتب كلمة المرور'; err.hidden = false; return; }
      const { hash } = await U.hashPassword(pass, user.salt);
      const rememberEl = document.getElementById('loginRemember');
      const remember = !rememberEl || rememberEl.checked;
      let localOk = (hash === user.passHash);
      if (!localOk) {
        /* الباسورد المحلي مش مطابق: بنسأل السيرفر قبل ما نرفض.
           لو السيرفر قبلها يبقى الباسورد صح والبصمة المحلية قديمة — بنحدّثها وندخل. */
        if (window.Sync && navigator.onLine) {
          try {
            await Sync.signIn(user.username, pass, { allowSignup: false });
            const fresh = await U.hashPassword(pass);
            user.salt = fresh.salt;
            user.passHash = fresh.hash;
            await DB.put('users', user);
            localOk = true;
          } catch (e) {
            const m = String(e.message || '');
            if (e.code === 'bad_credentials' || /غير صحيحة|invalid|credentials/i.test(m)) {
              err.textContent = 'كلمة المرور غير صحيحة. لو نسيتها، مسئول الحاسب يقدر يعيّنلك واحدة جديدة من شاشة الأعضاء.';
            } else {
              err.textContent = 'تعذر التحقق من كلمة المرور على السيرفر: ' + m + ' — جرّب تاني لما النت يرجع.';
            }
            err.hidden = false;
            return;
          }
        } else {
          err.textContent = 'كلمة المرور غير صحيحة (والجهاز مش متصل بالنت عشان نتأكد من السيرفر).';
          err.hidden = false;
          return;
        }
      } else if (window.Sync && navigator.onLine) {
        try { await Sync.signIn(user.username, pass, { allowSignup: false }); } catch (e) { console.warn('sync signin', e.message); }
      }
      await afterLogin(user, remember);
    });
  }

  async function serverLoginAndCreate(username, pass, remember) {
    await Sync.signIn(username, pass, { allowSignup: false });
    const prof = Sync.state.profile || {};
    const { hash, salt } = await U.hashPassword(pass);
    const created = {
      id: U.uid('usr'), username, name: prof.name || username, job: prof.job || '',
      role: prof.role || 'viewer', subjects: prof.subjects || [],
      passHash: hash, salt, active: true, createdAt: new Date().toISOString()
    };
    await DB.put('users', created);
    await Sync.syncNow('new-device');
    await afterLogin(created, remember !== false);
    return created;
  }

  function bindSetup() {
    const form = document.getElementById('setupForm');
    // الدخول بحساب موجود على السيرفر من شاشة الإعداد الأولى (جهاز جديد)
    const srvGo = document.getElementById('srvGo');
    if (srvGo && window.Sync) {
      srvGo.addEventListener('click', async () => {
        const errEl = document.getElementById('srvErr');
        errEl.hidden = true;
        const u = document.getElementById('srvUser').value.trim();
        const pw = document.getElementById('srvPass').value;
        if (!u || !pw) { errEl.textContent = 'اكتب رقم الدخول وكلمة المرور'; errEl.hidden = false; return; }
        srvGo.disabled = true; srvGo.textContent = 'جارٍ الدخول وتنزيل البيانات…';
        try {
          await serverLoginAndCreate(u, pw);
          UI.toast('تم تنزيل بيانات المدرسة من السيرفر', 'ok', 5000);
        } catch (e) {
          const msg = String(e && e.message || e);
          let friendly = msg;
          if (/Failed to fetch|NetworkError|Load failed|network/i.test(msg)) friendly = 'تعذر الاتصال بالسيرفر — تأكد من الإنترنت';
          else if (/Invalid login credentials|غير صحيحة/i.test(msg)) friendly = 'رقم الدخول أو كلمة المرور غير صحيحة';
          errEl.textContent = 'فشل الدخول: ' + friendly;
          errEl.hidden = false;
        } finally {
          srvGo.disabled = false; srvGo.textContent = 'دخول وتنزيل البيانات';
        }
      });
    }
    form.addEventListener('submit', async e => {
      e.preventDefault();
      const f = new FormData(form);
      const err = document.getElementById('setupError');
      err.hidden = true;
      const settings = {
        schoolName: String(f.get('schoolName')).trim(),
        governorate: String(f.get('governorate')).trim(),
        administration: String(f.get('administration')).trim(),
        academicYear: U.toLatin(String(f.get('academicYear') || '')).trim(),
        principal: String(f.get('principal')).trim(),
        controlHead: String(f.get('controlHead')).trim(),
        computerOfficer: String(f.get('computerOfficer')).trim(),
        studentAffairs: String(f.get('studentAffairs')).trim(),
        seatStart: U.num(f.get('seatStart')) || 1,
        ageDate: f.get('ageDate'),
        term1Days: U.num(f.get('term1Days')) || 93,
        term2Days: U.num(f.get('term2Days')) || 90,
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
        updatedAt: U.nowStamp()
      };
      await DB.setMeta('settings', settings);
      await DB.bulkPut('subjects', defaultSubjects());
      const user = {
        id: U.uid('usr'),
        username: String(f.get('username')).trim() || '01028138022',
        displayName: String(f.get('displayName')).trim() || 'مسئول الحاسب',
        job: 'مسئول الحاسب',
        role: 'admin',
        active: true,
        allowedSubjects: [],
        mustSetPassword: true,
        otp: null,
        createdAt: new Date().toISOString()
      };
      await DB.put('users', user);
      await log('إعداد البرنامج لأول مرة', 'settings', 'settings', settings.schoolName, '', settings.academicYear);
      UI.toast('تم إنشاء البرنامج — حدد كلمة السر دلوقتي', 'ok', 4000);
      App.Auth.openSetPassword(user);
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

  let pendingSaves = 0;

  /** هل آمن نعمل reload دلوقتي؟ (مفيش كتابة ولا نافذة مفتوحة) */
  function canReloadNow() {
    const a = document.activeElement;
    const typing = a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.tagName === 'SELECT' || a.isContentEditable);
    if (typing) return false;
    if (pendingSaves > 0) return false;
    if (document.querySelector('.modal-back')) return false;
    return true;
  }

  function showUpdateBar() {
    if (document.getElementById('updateBar')) return;
    const bar = document.createElement('div');
    bar.id = 'updateBar';
    bar.className = 'update-bar';
    bar.innerHTML = '<span>فيه تحديث جديد للبرنامج — الحفظ اتم، تحديث دلوقتي آمن</span>' +
      '<button class="btn btn-sm btn-gold" id="updateNow" type="button">تحديث الآن</button>' +
      '<button class="btn btn-sm" id="updateLater" type="button">لاحقاً</button>';
    document.body.appendChild(bar);
    const now = document.getElementById('updateNow');
    const later = document.getElementById('updateLater');
    if (now) now.addEventListener('click', () => forceUpdate());
    if (later) later.addEventListener('click', () => bar.remove());
  }

  async function forceUpdate() {
    try {
      const regs = await navigator.serviceWorker.getRegistrations();
      for (const r of regs) {
        if (r.waiting) r.waiting.postMessage('skipWaiting');
        try { await r.update(); } catch (e) {}
      }
    } catch (e) {}
    try {
      const keys = await caches.keys();
      await Promise.all(keys.map(k => caches.delete(k)));
    } catch (e) {}
    sessionStorage.removeItem('mc_sw_reloaded');
    location.reload();
  }

  /* ---------------- التشغيل ---------------- */
  async function boot() {
    await DB.open();
    paintCopyright();
    if (window.Sync) {
      try { Sync.init(); } catch (e) { console.warn('sync init', e); }
      // لو جلسة السيرفر انتهت أو اتلغت: نرجّعه لشاشة الدخول برسالة مفهومة
      if (Sync.onAuthLost) Sync.onAuthLost(function (reason) {
        clearSession();
        state.user = null;
        show('loginScreen');
        const err = document.getElementById('loginError');
        if (err) {
          err.textContent = reason || 'انتهت الجلسة — سجّل دخول تاني';
          err.hidden = false;
        }
        const p = document.getElementById('loginPass');
        if (p) p.value = '';
      });
    }
    if (window.Sync && Sync.onProfileChange) Sync.onProfileChange(applyServerProfile);
    bindLogin();
    bindSetupLink();
    bindSetup();
    if (App.bindSetPassword) App.bindSetPassword();
    const spBack = document.getElementById('spBack');
    if (spBack) spBack.addEventListener('click', () => { App.Auth.hide(); document.getElementById('loginScreen').hidden = false; });
    let settings = await DB.getMeta('settings', null);
    let users = await DB.getAll('users');
    /* ممنوع إنشاء أي حساب تلقائيًا عند فتح البرنامج.
       الحساب بيتعمل بس من شاشة «إعداد أول مرة» أو شاشة الأعضاء أو بزر صريح من المستخدم. */
    if (!settings || !users.length) {
      /* جهاز جديد: شاشة دخول بس. بيانات المدرسة مش بتظهر لحد —
         اللي معاه حساب بيدخل برقمه وكوده والبيانات بتنزل من السيرفر،
         وإعداد المدرسة لأول مرة متاح لمسئول الحاسب بس بعد ما يكتب رقمه. */
      state.settings = settings || null;
      show('loginScreen');
      const foot = document.getElementById('loginFoot');
      if (foot) foot.textContent = 'أول مرة على الجهاز ده؟ اكتب رقم الدخول والكود وهينزل كل حاجة من سيرفر المدرسة.';
      maybeShowSetupLink();
    } else {
      state.settings = settings;
      applyBrand();
      const sid = readSession();
      const user = users.find(u => u.id === sid && u.active !== false);
      if (user) await afterLogin(user, localStorage.getItem(SESSION_KEY_PERSIST) === user.id);
      else show('loginScreen');
    }
    // تحويل الأرقام إلى عربية-هندية أثناء الكتابة نفسها (مع الحفاظ على مكان المؤشر)
    document.addEventListener('input', ev => {
      const el = ev.target;
      if (!el || el.tagName !== 'INPUT') return;
      if (['date', 'time', 'file', 'number', 'password', 'checkbox', 'radio'].includes(el.type)) return;
      if (el.dataset.latin === '1' || el.classList.contains('keep-latin')) return;
      const v = el.value;
      const conv = v.replace(/[0-9]/g, d => '٠١٢٣٤٥٦٧٨٩'[+d]);
      if (conv === v) return;
      const s = el.selectionStart, e = el.selectionEnd;
      el.value = conv;
      if (s !== null && e !== null) {
        try { el.setSelectionRange(s, e); } catch (err) {}
      }
    }, true);

    // توحيد الأرقام المعروضة إلى أرقام عربية-هندية في خانات الإدخال (ما عدا الرقم القومي والتليفون والسري)
    document.addEventListener('change', e => {
      const el = e.target;
      if (!el || el.tagName !== 'INPUT') return;
      if (el.type === 'date' || el.type === 'time' || el.type === 'file' || el.type === 'checkbox') return;
      if (el.dataset.latin === '1' || el.classList.contains('keep-latin')) return;
      const im = (el.getAttribute('inputmode') || '');
      if (im !== 'numeric' && im !== 'decimal') return;
      const v = U.toLatin(el.value).trim();
      if (v !== '' && /^-?\d+(\.\d+)?$/.test(v)) el.value = U.ar(v);
    }, true);

    netStatus();
    window.addEventListener('online', netStatus);
    window.addEventListener('offline', netStatus);

    document.getElementById('nav').addEventListener('click', e => {
      const b = e.target.closest('[data-nav]');
      if (b) { document.getElementById('app').classList.remove('side-open'); go(b.dataset.nav); }
    });
    const tbMenu = document.getElementById('tbMenu');
    if (tbMenu) tbMenu.addEventListener('click', () => document.getElementById('app').classList.toggle('side-open'));
    document.addEventListener('click', e => {
      const app = document.getElementById('app');
      if (!app.classList.contains('side-open')) return;
      if (e.target.closest('#sidebar') || e.target.closest('#tbMenu')) return;
      app.classList.remove('side-open');
    });
    document.addEventListener('click', e => {
      const nav = e.target.closest('[data-nav]');
      if (nav && !nav.closest('#nav')) { go(nav.dataset.nav); return; }
      const el = e.target.closest('[data-action]');
      if (!el) return;
      const action = el.dataset.action;
      if (action === 'logout') { logout(); return; }
      const editActions = ['grades-import', 'grade-export', 'student-add', 'student-edit', 'student-transfer', 'students-import', 'students-sort', 'students-bulk-religion', 'subject-add', 'subject-edit', 'subject-toggle', 'subject-up', 'subject-down', 'class-add', 'class-edit', 'class-del', 'grade-del', 'committee-add', 'committee-edit', 'committee-del', 'cm-member-add', 'cm-member-edit', 'cm-member-del', 'cm-member-up', 'cm-member-down', 'seating-auto-seats', 'seating-auto-committees', 'seating-apply-ranges', 'schedule-add', 'schedule-edit', 'schedule-del', 'sch-extra-del', 'cf-del', 'cor-del', 'inv-del', 'backup-import', 'snapshot-restore', 'snapshot-del', 'backup-server-delete', 'backup-server-now'];
      if (editActions.includes(action) && !can('edit')) { UI.toast('غير مسموح لك بتعديل البيانات', 'bad'); return; }
      const fn = Actions[action];
      if (fn) { try { fn(el, e); } catch (err) { console.error(err); UI.toast('حدث خطأ: ' + err.message, 'bad'); } }
    });

    // تسجيل عامل الخدمة: تحديث تلقائي بدون مسح بيانات
    if ('serviceWorker' in navigator) {
      let reloading = false;
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (reloading) return;
        if (sessionStorage.getItem('mc_sw_reloaded') === '1') { showUpdateBar(); return; }
        if (!canReloadNow()) { showUpdateBar(); return; }
        sessionStorage.setItem('mc_sw_reloaded', '1');
        reloading = true;
        location.reload();
      });
      navigator.serviceWorker.register('./sw.js?v=' + encodeURIComponent(APP_VERSION), { updateViaCache: 'none' }).then(reg => {
        const check = () => reg.update().catch(() => {});
        check();
        setTimeout(check, 3000);
        setInterval(check, 60 * 1000);
        document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); });
        window.addEventListener('focus', check);
        reg.addEventListener('updatefound', () => {
          const w = reg.installing;
          if (!w) return;
          w.addEventListener('statechange', () => {
            if (w.state === 'installed' && navigator.serviceWorker.controller) {
              try { w.postMessage('skipWaiting'); } catch (e) {}
              if (canReloadNow()) return; // الـcontrollerchange هيعمل reload
              /* مش بنسأل: بنستنى لحد ما المستخدم يخلص كتابة وبعدها نعيد التحميل لوحدنا مرة واحدة */
              try {
                if (!sessionStorage.getItem('mc_sw_reloaded')) {
                  showUpdateBar();
                  const iv = setInterval(() => {
                    if (canReloadNow()) {
                      clearInterval(iv);
                      sessionStorage.setItem('mc_sw_reloaded', '1');
                      location.reload();
                    }
                  }, 3000);
                  setTimeout(() => clearInterval(iv), 10 * 60 * 1000);
                }
              } catch (e) { showUpdateBar(); }
            }
          });
        });
      }).catch(err => console.warn('SW', err));
    }

    // زر تحديث البرنامج: ينضّف الكاش ويعيد التحميل بدون أي مساس ببيانات المدرسة
    const forceBtn = document.getElementById('forceUpdate');
    if (forceBtn) forceBtn.addEventListener('click', () => {
      forceBtn.disabled = true;
      forceBtn.textContent = 'جارٍ التحديث…';
      forceUpdate();
    });
  }

  const api = {
    state, can, reload, render, go, applyBrand, snapshot, log, restoreData, boot, logout, afterLogin, softDelete,
    roleLabel: v => v, ROLE_LABELS: {}, version: APP_VERSION, canReloadNow, showUpdateBar, bumpPending: n => { pendingSaves += n; }
  };
  return api;
})();

window.App = App;
/* أي خطأ غير متوقع لازم يبان للمستخدم بدل ما العملية تفشل في سكوت */
try {
  window.addEventListener('error', (e) => {
    try { if (window.UI && UI.toast) UI.toast('خطأ غير متوقع: ' + (e && e.message ? e.message : ''), 'bad', 6000); } catch (x) { /* لا شيء */ }
  });
  window.addEventListener('unhandledrejection', (e) => {
    try {
      const m = e && e.reason && (e.reason.message || e.reason);
      if (window.UI && UI.toast) UI.toast('خطأ غير متوقع: ' + String(m || ''), 'bad', 6000);
    } catch (x) { /* لا شيء */ }
  });
} catch (e) { /* لا شيء */ }
document.addEventListener('DOMContentLoaded', () => {
  App.boot().catch(err => {
    console.error(err);
    document.body.insertAdjacentHTML('afterbegin', `<div style="padding:20px;background:#fbe8ea;color:#a11f2c;font-family:Tahoma">تعذر تشغيل البرنامج: ${err.message}</div>`);
  });
});

  /* ---------- تعديل رقم الجلوس يدويًا (شاشة التلاميذ وشاشة الجلوس) ---------- */
  App.setSeat = async function (id, raw, el, nextId) {
    if (!App.can('edit')) { UI.toast('غير مسموح لك بتعديل البيانات', 'bad'); App.render(); return; }
    const obj = App.state.students.find(x => x.id === id);
    if (!obj) return;
    const restore = () => { if (el) el.value = (obj.seatNumber == null || obj.seatNumber === '') ? '' : U.ar(obj.seatNumber); };
    const v = U.toLatin(String(raw == null ? '' : raw)).trim();
    if (v === '') {
      if (obj.seatNumber == null || obj.seatNumber === '') { restore(); return; }
      await DB.put('students', Object.assign({}, obj, { seatNumber: null, updatedAt: U.nowStamp() }));
      await App.reload();
      App.log('مسح رقم جلوس', 'students', id, obj.name, String(obj.seatNumber), '');
      UI.toast('اتمسح رقم الجلوس — ' + obj.name, 'ok', 2200);
      App.renderKeepPlace(nextId ? '[data-seat-for="' + nextId + '"]' : '');
      return;
    }
    const num = Number(v);
    if (!Number.isFinite(num) || num < 1 || Math.floor(num) !== num) { UI.toast('اكتب رقم صحيح أكبر من صفر', 'bad', 3500); restore(); return; }
    const dup = App.state.students.find(x => x.id !== id && Number(x.seatNumber) === num && (x.status || 'مقيد') === 'مقيد');
    if (dup) {
      UI.toast('الرقم ' + U.ar(num) + ' مستخدم بالفعل عند: ' + dup.name, 'bad', 5000);
      if (el) el.classList.add('bad');
      const other = document.querySelector('[data-seat-for="' + dup.id + '"]');
      if (other) other.classList.add('bad');
      setTimeout(() => { if (el) el.classList.remove('bad'); if (other) other.classList.remove('bad'); }, 2600);
      restore();
      return;
    }
    if (Number(obj.seatNumber) === num) { restore(); return; }
    const before = (obj.seatNumber == null) ? '' : String(obj.seatNumber);
    await DB.put('students', Object.assign({}, obj, { seatNumber: num, updatedAt: U.nowStamp() }));
    await App.reload();
    App.log('تعديل رقم جلوس', 'students', id, obj.name, before, String(num));
    UI.toast('اتحفظ رقم الجلوس ' + U.ar(num) + ' — ' + obj.name, 'ok', 2400);
    App.renderKeepPlace(nextId ? '[data-seat-for="' + nextId + '"]' : '');
  };

  /* ---------- الرقم السري (بيتخزن في secretCode1 — نفس العمود اللي التقارير بتقراه) ---------- */
  App.secretOf = function (st) { return String((st && (st.secretCode1 || st.secretNo || st.secretCode2)) || ''); };

  App.setSecret = async function (id, raw, el, nextId) {
    if (!App.can('edit')) { UI.toast('غير مسموح لك بتعديل البيانات', 'bad'); App.render(); return; }
    const obj = App.state.students.find(x => x.id === id);
    if (!obj) return;
    const restore = () => { if (el) el.value = U.ar(App.secretOf(obj)); };
    const goNext = () => {
      if (!nextId) return;
      const nx = document.querySelector('[data-secret-for="' + nextId + '"]');
      if (nx) { try { nx.focus({ preventScroll: true }); } catch (e) { nx.focus(); } try { nx.select(); } catch (e) {} }
    };
    const v = U.toLatin(String(raw == null ? '' : raw)).trim();
    if (v === '') {
      if (!App.secretOf(obj)) { restore(); goNext(); return; }
      await DB.put('students', Object.assign({}, obj, { secretCode1: null, updatedAt: U.nowStamp() }));
      await App.reload();
      App.log('مسح رقم سري', 'students', id, obj.name, App.secretOf(obj), '');
      UI.toast('اتمسح الرقم السري — ' + obj.name, 'ok', 2200);
      App.renderKeepPlace(nextId ? '[data-secret-for="' + nextId + '"]' : '');
      return;
    }
    const dup = App.state.students.find(x => x.id !== id && (String(x.secretCode1 || '') === v || String(x.secretCode2 || '') === v) && (x.status || 'مقيد') === 'مقيد');
    if (dup) {
      UI.toast('الرقم السري ' + U.esc(v) + ' مستخدم بالفعل عند: ' + dup.name, 'bad', 5000);
      if (el) el.classList.add('bad');
      const other = document.querySelector('[data-secret-for="' + dup.id + '"]');
      if (other) other.classList.add('bad');
      setTimeout(() => { if (el) el.classList.remove('bad'); if (other) other.classList.remove('bad'); }, 2600);
      restore();
      return;
    }
    if (App.secretOf(obj) === v) { restore(); goNext(); return; }
    await DB.put('students', Object.assign({}, obj, { secretCode1: v, updatedAt: U.nowStamp() }));
    await App.reload();
    App.log('تعديل رقم سري', 'students', id, obj.name, App.secretOf(obj), v);
    UI.toast('اتحفظ الرقم السري — ' + obj.name, 'ok', 2200);
    App.renderKeepPlace(nextId ? '[data-secret-for="' + nextId + '"]' : '');
  };

  /* ---------- تعديل لجنة التلميذ يدويًا (رقم اللجنة) ---------- */
  App.committeeNumberOf = function (st) {
    const c = (App.state.committees || []).find(x => x.id === (st && st.committeeId));
    return c ? String(c.number) : '';
  };

  App.setCommittee = async function (id, raw, el, nextId) {
    if (!App.can('edit')) { UI.toast('غير مسموح لك بتعديل البيانات', 'bad'); App.render(); return; }
    const obj = App.state.students.find(x => x.id === id);
    if (!obj) return;
    const before = App.committeeNumberOf(obj);
    const restore = () => { if (el) el.value = before ? U.ar(before) : ''; };
    const goNext = () => {
      if (!nextId) return;
      const nx = document.querySelector('[data-committee-for="' + nextId + '"]');
      if (nx) { nx.focus(); try { nx.select(); } catch (e) {} }
    };
    const v = U.toLatin(String(raw == null ? '' : raw)).trim();
    if (v === '') {
      if (!obj.committeeId) { restore(); return; }
      await DB.put('students', Object.assign({}, obj, { committeeId: '', updatedAt: U.nowStamp() }));
      await App.reload();
      App.log('إزالة لجنة تلميذ', 'students', id, obj.name, 'لجنة ' + before, '');
      UI.toast('اتشالت لجنة ' + obj.name, 'ok', 2200);
      App.renderKeepPlace(nextId ? '[data-committee-for="' + nextId + '"]' : '');
      return;
    }
    const num = Number(v);
    if (!Number.isFinite(num) || num < 1 || Math.floor(num) !== num) { UI.toast('اكتب رقم لجنة صحيح', 'bad', 3500); restore(); return; }
    let com = (App.state.committees || []).find(c => Number(c.number) === num);
    if (!com) {
      com = {
        id: U.uid('com'), number: num, location: 'لجنة ' + U.ar(num), fromSeat: 0, toSeat: 0,
        capacity: Number(App.state.settings.studentsPerCommittee) || 40, createdAt: new Date().toISOString()
      };
      await DB.put('committees', Object.assign({}, com, { updatedAt: U.nowStamp() }));
      await App.reload();
      App.log('إنشاء لجنة', 'committees', com.id, 'لجنة ' + U.ar(num), '', 'اتعملت من تعديل لجنة تلميذ');
      com = (App.state.committees || []).find(c => Number(c.number) === num) || com;
    }
    if (obj.committeeId === com.id) { restore(); goNext(); return; }
    const members = (App.state.students || []).filter(x => x.committeeId === com.id && x.id !== id && (x.status || 'مقيد') === 'مقيد');
    const cap = Number(com.capacity || App.state.settings.studentsPerCommittee || 40);
    if (members.length + 1 > cap) {
      UI.toast('تنبيه: لجنة ' + U.ar(num) + ' مكتملة (' + U.ar(cap) + '/' + U.ar(cap) + ') — هتضيف فوق السعة: ' + U.ar(members.length + 1) + ' من ' + U.ar(cap), 'warn', 6000);
    }
    const sg = String(obj.gender || '').trim();
    if (sg && members.length) {
      const same = members.filter(x => String(x.gender || '').trim() === sg).length;
      if (!same) UI.toast('تنبيه: لجنة ' + U.ar(num) + ' فيها ' + String(members[0].gender || '') + ' بس، وانت بتحط فيها ' + sg, 'warn', 5000);
    }
    await DB.put('students', Object.assign({}, obj, { committeeId: com.id, updatedAt: U.nowStamp() }));
    await App.reload();
    App.log('تعديل لجنة تلميذ', 'students', id, obj.name, before ? ('لجنة ' + before) : 'بدون', 'لجنة ' + num);
    UI.toast('اتحفظت لجنة ' + obj.name + ': ' + U.ar(num), 'ok', 2400);
    App.renderKeepPlace(nextId ? '[data-committee-for="' + nextId + '"]' : '');
  };

  /* إعادة رسم مع الحفاظ على مكان الصفحة + تفعيل الخانة اللي بعدها من غير scroll jump */
  App.renderKeepPlace = function (nextSelector) {
    const y = window.scrollY || window.pageYOffset || 0;
    const wraps = Array.from(document.querySelectorAll('.table-wrap')).map((el) => [el, el.scrollTop]);
    App.render();
    window.scrollTo(0, y);
    wraps.forEach(([el, top]) => { try { el.scrollTop = top; } catch (e) {} });
    if (nextSelector) {
      const put = () => {
        const nx = document.querySelector(nextSelector);
        if (!nx) return;
        try { nx.focus({ preventScroll: true }); } catch (e) { nx.focus(); }
        try { nx.select(); } catch (e) {}
        try { nx.scrollIntoView({ block: 'nearest' }); } catch (e) {}
      };
      put();
      /* أي إعادة رسم متأخرة (مزامنة/شبكة) ممكن تسحب التركيز — بنعيده تاني بعد لحظة */
      setTimeout(put, 160);
    }
  };

  /* تعيين لجنة تلميذ من القائمة المنسدلة (بالـid) */
  App.setCommitteeById = async function (studentId, committeeId) {
    if (!App.can('edit')) { UI.toast('غير مسموح لك بتعديل البيانات', 'bad'); App.render(); return; }
    const obj = App.state.students.find(x => x.id === studentId);
    if (!obj) return;
    const before = App.committeeNumberOf(obj);
    if (!committeeId) {
      if (!obj.committeeId) { App.render(); return; }
      await DB.put('students', Object.assign({}, obj, { committeeId: '', updatedAt: U.nowStamp() }));
      await App.reload();
      App.log('إزالة لجنة تلميذ', 'students', studentId, obj.name, before ? ('لجنة ' + before) : 'بدون', 'بدون');
      UI.toast('اتشالت لجنة ' + obj.name, 'ok', 2200);
      App.render();
      return;
    }
    const com = (App.state.committees || []).find(c => c.id === committeeId);
    if (!com) { UI.toast('اللجنة مش موجودة — حدّث الصفحة وجرب', 'bad', 3500); App.render(); return; }
    if (obj.committeeId === com.id) { App.render(); return; }
    const members = (App.state.students || []).filter(x => x.committeeId === com.id && x.id !== studentId && (x.status || 'مقيد') === 'مقيد');
    const cap = Number(com.capacity || App.state.settings.studentsPerCommittee || 40);
    if (members.length + 1 > cap) UI.toast('تنبيه: لجنة ' + U.ar(com.number) + ' مكتملة (' + U.ar(cap) + '/' + U.ar(cap) + ') — هتضيف فوق السعة: ' + U.ar(members.length + 1) + ' من ' + U.ar(cap), 'warn', 6000);
    const kind = String(com.kind || '').trim();
    const sg = String(obj.gender || '').trim();
    if (kind && kind !== 'مشترك' && sg) {
      const ok = (kind === 'بنين' && sg === 'ذكر') || (kind === 'بنات' && sg === 'أنثى');
      if (!ok) UI.toast('تنبيه: لجنة ' + U.ar(com.number) + ' ' + kind + ' وانت بتحط فيها تلميذ ' + sg, 'warn', 5000);
    }
    await DB.put('students', Object.assign({}, obj, { committeeId: com.id, updatedAt: U.nowStamp() }));
    await App.reload();
    App.log('تعديل لجنة تلميذ', 'students', studentId, obj.name, before ? ('لجنة ' + before) : 'بدون', 'لجنة ' + com.number);
    UI.toast('اتحفظت لجنة ' + obj.name + ': ' + U.ar(com.number), 'ok', 2400);
    App.render();
  };

  /* إنشاء لجنة جديدة من شاشة التلاميذ وربط التلميذ بيها */
  App.newCommitteeFor = function (studentId) {
    const m = UI.modal({
      title: 'لجنة جديدة',
      body: `${UI.field('رقم اللجنة', `<input id="ncNum" inputmode="numeric" placeholder="مثال: ٩">`)}
        ${UI.field('النوع', `<select id="ncKind"><option value="">—</option><option value="بنين">بنين</option><option value="بنات">بنات</option><option value="مشترك">مشترك</option></select>`)}
        <div class="small muted">هتتعمل لجنة برقم جديد وتتضاف لقائمة اللجان، والتلميذ هيتحط فيها.</div>`,
      footer: `<button class="btn btn-primary" data-ok>إنشاء وربط</button><button class="btn" data-cancel>إلغاء</button>`
    });
    m.foot.querySelector('[data-cancel]').addEventListener('click', () => { m.close(); App.render(); });
    m.foot.querySelector('[data-ok]').addEventListener('click', async () => {
      const num = Number(U.toLatin(m.body.querySelector('#ncNum').value || '').trim());
      const kind = m.body.querySelector('#ncKind').value;
      if (!Number.isFinite(num) || num < 1) { UI.toast('اكتب رقم لجنة صحيح', 'bad', 3000); return; }
      if ((App.state.committees || []).some(c => Number(c.number) === num)) { UI.toast('فيه لجنة بالرقم ده بالفعل — اختارها من القائمة', 'bad', 3500); return; }
      m.close();
      const com = {
        id: U.uid('com'), number: num, location: 'لجنة ' + U.ar(num), fromSeat: 0, toSeat: 0,
        capacity: Number(App.state.settings.studentsPerCommittee) || 40, kind: kind || '', createdAt: new Date().toISOString()
      };
      await DB.put('committees', Object.assign({}, com, { updatedAt: U.nowStamp() }));
      await App.reload();
      App.log('إنشاء لجنة', 'committees', com.id, 'لجنة ' + U.ar(num), '', kind || '—');
      await App.setCommitteeById(studentId, com.id);
    });
  };

  App.bindCommitteeInputs = function () {
    document.querySelectorAll('[data-committee-for]').forEach((inp) => {
      if (inp.dataset.boundCom === '1') return;
      inp.dataset.boundCom = '1';
      inp.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter') return;
        e.preventDefault();
        const all = Array.from(document.querySelectorAll('[data-committee-for]'));
        const i = all.indexOf(inp);
        const nextId = (i >= 0 && all[i + 1]) ? all[i + 1].dataset.committeeFor : '';
        inp.dataset.saving = '1';
        Promise.resolve(App.setCommittee(inp.dataset.committeeFor, inp.value, inp, nextId)).finally(() => { inp.dataset.saving = ''; });
      });
      inp.addEventListener('change', () => {
        if (inp.dataset.saving === '1' || !inp.isConnected) return;
        App.setCommittee(inp.dataset.committeeFor, inp.value, inp);
      });
    });
  };

  App.bindSecretInputs = function () {
    document.querySelectorAll('[data-secret-for]').forEach((inp) => {
      if (inp.dataset.boundSecret === '1') return;
      inp.dataset.boundSecret = '1';
      inp.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter') return;
        e.preventDefault();
        const all = Array.from(document.querySelectorAll('[data-secret-for]'));
        const i = all.indexOf(inp);
        const nextId = (i >= 0 && all[i + 1]) ? all[i + 1].dataset.secretFor : '';
        inp.dataset.saving = '1';
        Promise.resolve(App.setSecret(inp.dataset.secretFor, inp.value, inp, nextId)).finally(() => { inp.dataset.saving = ''; });
      });
      inp.addEventListener('change', () => {
        if (inp.dataset.saving === '1' || !inp.isConnected) return;
        App.setSecret(inp.dataset.secretFor, inp.value, inp);
      });
    });
  };

  /* ربط خانات رقم الجلوس في أي شاشة (Enter يحفظ وينتقل للخانة اللي بعدها) */
  /* تنقل بالأسهم بين خانات التحرير (رقم الجلوس / الرقم السري / اللجنة) — زي الإكسل */
  App.cellNavKey = function (e) {
    const el = e.target;
    if (!el || el.tagName !== 'INPUT') return false;
    if (!el.dataset.seatFor && !el.dataset.secretFor && !el.dataset.committeeFor) return false;
    const key = e.key;
    const isArrow = key === 'ArrowLeft' || key === 'ArrowRight' || key === 'ArrowUp' || key === 'ArrowDown';
    if (!isArrow && key !== 'Tab') return false;
    const all = Array.from(document.querySelectorAll('[data-seat-for],[data-secret-for],[data-committee-for]'));
    if (!all.length) return false;
    const rows = [];
    all.forEach((inp) => {
      const tr = inp.closest('tr');
      if (!tr) return;
      let r = rows.find((x) => x.tr === tr);
      if (!r) { r = { tr, cells: [] }; rows.push(r); }
      r.cells.push(inp);
    });
    const rowIdx = rows.findIndex((r) => r.cells.indexOf(el) >= 0);
    if (rowIdx < 0) return false;
    const colIdx = rows[rowIdx].cells.indexOf(el);
    const focusCell = (inp) => {
      if (!inp) return;
      inp.focus();
      try { inp.select(); } catch (err) {}
    };
    /* في RTL: أول خانة في الصف هي اليمين — فالسهم الشمال بيروح للخانة اللي بعدها في الترتيب */
    if (key === 'ArrowLeft') { focusCell(rows[rowIdx].cells[colIdx + 1]); e.preventDefault(); return true; }
    if (key === 'ArrowRight' || key === 'Tab') {
      if (key === 'Tab') { e.preventDefault(); }
      focusCell(rows[rowIdx].cells[colIdx - 1]);
      if (key === 'ArrowRight') e.preventDefault();
      return true;
    }
    if (key === 'ArrowDown' || key === 'Enter') {
      if (key === 'Enter') return false; /* Enter بيتعامل معاه حفظ الخانة */
      const next = rows[rowIdx + 1];
      focusCell(next ? next.cells[Math.min(colIdx, next.cells.length - 1)] : null);
      e.preventDefault();
      return true;
    }
    if (key === 'ArrowUp') {
      const prev = rows[rowIdx - 1];
      focusCell(prev ? prev.cells[Math.min(colIdx, prev.cells.length - 1)] : null);
      e.preventDefault();
      return true;
    }
    return false;
  };

  App.bindSeatInputs = function () {
    if (App.bindSecretInputs) App.bindSecretInputs();
    if (App.bindCommitteeInputs) App.bindCommitteeInputs();
    if (!App._cellNavBound) {
      App._cellNavBound = true;
      document.addEventListener('keydown', (e) => { App.cellNavKey(e); }, true);
    }
    document.querySelectorAll('[data-seat-for]').forEach((inp) => {
      if (inp.dataset.boundSeat === '1') return;
      inp.dataset.boundSeat = '1';
      inp.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter') return;
        e.preventDefault();
        const all = Array.from(document.querySelectorAll('[data-seat-for]'));
        const i = all.indexOf(inp);
        const nextId = (i >= 0 && all[i + 1]) ? all[i + 1].dataset.seatFor : '';
        inp.dataset.saving = '1';
        Promise.resolve(App.setSeat(inp.dataset.seatFor, inp.value, inp, nextId)).finally(() => { inp.dataset.saving = ''; });
      });
      inp.addEventListener('change', () => {
        /* بعد Enter الشاشة بتترسم من جديد — الحدث بيتنفذ على خانة قديمة مش موجودة، فنتجاهله */
        if (inp.dataset.saving === '1' || !inp.isConnected) return;
        App.setSeat(inp.dataset.seatFor, inp.value, inp);
      });
    });
  };
