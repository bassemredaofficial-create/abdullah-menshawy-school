/* ================= المستخدمون + سجل التعديلات + النسخ الاحتياطي ================= */
window.Screens = window.Screens || {};
window.Actions = window.Actions || {};

(function () {
  const ROLES = [
    { value: 'admin', label: 'رئيس الكنترول — كل الصلاحيات' },
    { value: 'data', label: 'مسئول الحاسب — إدخال وتعديل البيانات' },
    { value: 'view', label: 'مدير المدرسة — عرض وطباعة' },
    { value: 'teacher', label: 'مدرس أول — عرض وطباعة' },
    { value: 'system', label: 'رئيس لجنة النظام والمراقبة — الرصد والمراجعة والقفل والطباعة' }
  ];
  App.ROLES = ROLES;
  App.roleLabel = v => (ROLES.find(r => r.value === v) || {}).label || v;

  /* ---------------- المستخدمون ---------------- */
  Screens.users = function () {
    if (!App.can('users')) return `<div class="alert alert-warn">هذه الشاشة لرئيس الكنترول فقط.</div>`;
    const rows = App.state.users.map(u => `<tr>
      <td><b>${U.esc(u.username)}</b></td>
      <td>${U.esc(u.displayName || '')}</td>
      <td>${U.esc(App.roleLabel(u.role))}</td>
      <td>${u.active === false ? UI.badge('موقوف', 'mute') : UI.badge('نشط', 'ok')}</td>
      <td class="num">${U.fmtDateTime(u.lastLoginAt)}</td>
      <td class="num">
        <button class="btn btn-sm" data-action="user-edit" data-id="${u.id}">تعديل</button>
        <button class="btn btn-sm" data-action="user-toggle" data-id="${u.id}">${u.active === false ? 'تنشيط' : 'إيقاف'}</button>
      </td>
    </tr>`).join('');
    return `
    <div class="card">
      <div class="card-head"><div><h3>المستخدمون والصلاحيات</h3><div class="sub">كل مستخدم بكلمة مرور ودور محدد</div></div>
        <button class="btn btn-primary" data-action="user-add">إضافة مستخدم</button></div>
      <div class="card-body tight">
        <table class="tbl">
          <thead><tr><th>اسم المستخدم</th><th>الاسم</th><th>الدور</th><th>الحالة</th><th class="num">آخر دخول</th><th class="num">أدوات</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    </div>
    <div class="alert alert-info">صلاحية «رئيس الكنترول» وحدها تفتح إعدادات المدرسة وإدارة المستخدمين. «مسئول الحاسب» يدخل ويعدّل التلاميذ والفصول واللجان والطباعة والنسخ الاحتياطي.</div>`;
  };

  function userForm(u) {
    const isNew = !u;
    const m = UI.modal({
      title: isNew ? 'إضافة مستخدم' : 'تعديل مستخدم',
      narrow: true,
      body: `
        ${UI.field('اسم المستخدم (للدخول)', `<input id="usUser" value="${U.esc(u ? u.username : '')}" ${isNew ? '' : 'disabled'}>`)}
        ${UI.field('الاسم الكامل', `<input id="usName" value="${U.esc(u ? (u.displayName || '') : '')}">`)}
        ${UI.field('الدور', `<select id="usRole">${UI.options(ROLES, u ? u.role : 'data')}</select>`)}
        ${UI.field(isNew ? 'كلمة المرور' : 'كلمة مرور جديدة (اتركها فارغة لعدم التغيير)', `<input id="usPass" type="password" ${isNew ? 'required' : ''} minlength="4">`)}`,
      footer: `<button class="btn btn-primary" data-save>حفظ</button><button class="btn" data-cancel>إلغاء</button>`
    });
    m.foot.querySelector('[data-cancel]').addEventListener('click', () => m.close());
    m.foot.querySelector('[data-save]').addEventListener('click', async () => {
      const username = m.body.querySelector('#usUser').value.trim();
      if (!username) return UI.toast('أدخل اسم المستخدم', 'bad');
      if (isNew && App.state.users.some(x => x.username === username)) return UI.toast('اسم المستخدم موجود', 'bad');
      const pass = m.body.querySelector('#usPass').value;
      const obj = {
        id: u ? u.id : U.uid('usr'),
        username: u ? u.username : username,
        displayName: m.body.querySelector('#usName').value.trim(),
        role: m.body.querySelector('#usRole').value,
        active: u ? u.active !== false : true,
        createdAt: u ? u.createdAt : new Date().toISOString()
      };
      if (pass) {
        if (pass.length < 4) return UI.toast('كلمة المرور قصيرة', 'bad');
        const { hash, salt } = await U.hashPassword(pass);
        obj.passHash = hash; obj.salt = salt;
      } else if (isNew) return UI.toast('أدخل كلمة المرور', 'bad');
      else { obj.passHash = u.passHash; obj.salt = u.salt; }
      await DB.put('users', obj);
      await App.reload();
      App.log(isNew ? 'إضافة مستخدم' : 'تعديل مستخدم', 'users', obj.id, obj.username, '', obj.role);
      m.close();
      UI.toast('تم الحفظ', 'ok');
      App.render();
    });
  }

  Actions['user-add'] = () => userForm(null);
  Actions['user-edit'] = el => {
    const u = App.state.users.find(x => x.id === el.dataset.id);
    if (u) userForm(u);
  };
  Actions['user-toggle'] = async el => {
    const u = App.state.users.find(x => x.id === el.dataset.id);
    if (!u) return;
    if (u.id === App.state.user.id) return UI.toast('لا يمكنك إيقاف حسابك الحالي', 'bad');
    if (u.role === 'admin' && u.active !== false && App.state.users.filter(x => x.role === 'admin' && x.active !== false).length <= 1) {
      return UI.toast('يجب وجود رئيس كنترول نشط واحد على الأقل', 'bad');
    }
    u.active = u.active === false;
    await DB.put('users', u);
    await App.reload();
    App.log(u.active ? 'تنشيط مستخدم' : 'إيقاف مستخدم', 'users', u.id, u.username, '', '');
    App.render();
  };

  /* ---------------- سجل التعديلات ---------------- */
  App.auditFilter = { q: '', limit: 200 };

  Screens.audit = function () {
    const f = App.auditFilter;
    let rows = App.state.audit.slice().sort((a, b) => (b.ts || '').localeCompare(a.ts || ''));
    if (f.q) {
      const q = f.q.trim();
      rows = rows.filter(r => [r.userName, r.action, r.item, r.oldValue, r.newValue].join(' ').includes(q));
    }
    rows = rows.slice(0, f.limit);
    return `
    <div class="card">
      <div class="card-head"><div><h3>سجل التعديلات</h3><div class="sub">من غيّر ماذا ومتى — السجل للعرض فقط ولا يمكن حذفه</div></div>
        <div class="search-box"><input id="auditQ" placeholder="بحث في السجل" value="${U.esc(f.q)}"></div>
      </div>
      <div class="card-body tight">
        ${rows.length ? `<div class="table-wrap"><table class="tbl compact">
          <thead><tr><th class="num">الوقت</th><th>المستخدم</th><th>العملية</th><th>العنصر</th><th>القيمة القديمة</th><th>القيمة الجديدة</th></tr></thead>
          <tbody>${rows.map(r => `<tr>
            <td class="num small">${U.fmtDateTime(r.ts)}</td>
            <td>${U.esc(r.userName || '')}</td>
            <td>${U.esc(r.action || '')}</td>
            <td>${U.esc(r.item || '')}</td>
            <td class="small">${U.esc(String(r.oldValue || '').slice(0, 120))}</td>
            <td class="small">${U.esc(String(r.newValue || '').slice(0, 120))}</td>
          </tr>`).join('')}</tbody>
        </table></div>` : UI.emptyState('لا توجد تعديلات مسجلة بعد')}
      </div>
    </div>`;
  };

  App.bindAudit = function () {
    const q = document.getElementById('auditQ');
    if (q) q.addEventListener('input', U.debounce(e => { App.auditFilter.q = e.target.value; App.render(); }, 250));
  };

  /* ---------------- النسخ الاحتياطي ---------------- */
  Screens.backup = async function () {
    const snaps = (await DB.getAll('snapshots')).sort((a, b) => (b.ts || '').localeCompare(a.ts || ''));
    const st = App.state.settings;
    const last = st.lastBackupAt;
    return `
    <div class="stats">
      ${UI.stat('آخر نسخة احتياطية', last ? U.fmtDateTime(last) : 'لا يوجد', last ? '' : 'اعمل نسخة الآن', last ? 'ok' : 'bad')}
      ${UI.stat('نسخ تلقائية محفوظة', U.ar(snaps.length), 'قبل العمليات الكبيرة')}
      ${UI.stat('التلاميذ', U.ar(App.state.students.length))}
      ${UI.stat('حجم البيانات', '—', 'كل شيء على هذا الجهاز')}
    </div>

    <div class="card">
      <div class="card-head"><div><h3>النسخ على السيرفر</h3><div class="sub">آخر ٧ نسخ محفوظة خارج هذا الجهاز</div></div>
        <div class="row">
          <button class="btn btn-sm btn-primary" data-action="backup-server-now">رفع نسخة الآن</button>
          <button class="btn btn-sm" data-action="backup-server-refresh">تحديث القائمة</button>
        </div></div>
      <div class="card-body tight">
        <div class="small muted" id="backupStatusLine" style="margin-bottom:8px">${backupStatusText()}</div>
      </div>
      <div class="card-body tight" id="serverBackupsBox">
        <div class="small muted">اضغط «تحديث القائمة» لعرض النسخ المحفوظة على السيرفر.</div>
      </div>
    </div>

    <div class="card">
      <div class="card-head"><div><h3>نسخة احتياطية بملف</h3><div class="sub">ملف JSON واحد يحتوي كل بيانات البرنامج</div></div></div>
      <div class="card-body">
        <div class="row">
          <button class="btn btn-primary" data-action="backup-export">تنزيل نسخة احتياطية</button>
          <button class="btn" data-action="backup-import">استرجاع من ملف</button>
          <button class="btn" data-action="backup-fix-grades">استرجاع الدرجات من سجل التعديلات</button>
        </div>
        <p class="small muted" style="margin-top:10px">احفظ الملف على فلاشة أو على جهاز آخر. الاسترجاع يستبدل البيانات الحالية بالكامل بعد أخذ نسخة تلقائية من الحالة الحالية.</p>
      </div>
    </div>

    <div class="card">
      <div class="card-head"><div><h3>نسخ تلقائية (نقاط استرجاع)</h3><div class="sub">تُؤخذ قبل الاستيراد والترتيب والتوزيع والحذف</div></div></div>
      <div class="card-body tight">
        ${snaps.length ? `<table class="tbl compact">
          <thead><tr><th>التاريخ والوقت</th><th>الوصف</th><th class="num">تلاميذ</th><th class="num">أدوات</th></tr></thead>
          <tbody>${snaps.map(s => `<tr>
            <td class="num">${U.fmtDateTime(s.ts)}</td>
            <td>${U.esc(s.label || '')}</td>
            <td class="num">${U.ar(s.data && s.data.students ? s.data.students.length : 0)}</td>
            <td class="num">
              <button class="btn btn-sm" data-action="snapshot-restore" data-id="${s.id}">استرجاع</button>
              <button class="btn btn-sm btn-danger" data-action="snapshot-del" data-id="${s.id}">حذف</button>
            </td>
          </tr>`).join('')}</tbody>
        </table>` : UI.emptyState('لا توجد نسخ تلقائية بعد')}
      </div>
    </div>`;
  };

  /* حالة آخر رفع — بتظهر على الشاشة بدل ما الخطأ يتخفي */
  function backupStatusText() {
    const st = (window.Sync && Sync.state) || {};
    const up = st.lastBackupUpload || null;
    if (st.lastBackupError) return 'آخر محاولة رفع فشلت: ' + U.esc(String(st.lastBackupError));
    if (up && up.name) return 'آخر رفع ناجح: ' + U.fmtDateTime(up.at) + ' — ' + U.esc(up.name) + (up.pruned ? ' · اتحذفت ' + U.ar(up.pruned) + ' نسخة قديمة' : '');
    return 'لسه محصلش رفع من الجهاز ده في الجلسة الحالية.';
  }

  Actions['backup-server-refresh'] = async function () {
    const box = document.getElementById('serverBackupsBox');
    if (!box) return;
    if (!window.Sync || !Sync.listBackups) { box.innerHTML = '<div class="small muted">المزامنة غير متاحة.</div>'; return; }
    box.innerHTML = '<div class="small muted">جارٍ التحميل…</div>';
    const line = document.getElementById('backupStatusLine');
    if (line) line.innerHTML = backupStatusText();
    const rows = await Sync.listBackups();
    if (!rows.length) {
      box.innerHTML = '<div class="small muted">مفيش نسخ على السيرفر بعد. النسخة اليومية بتترفع لوحدها أول ما المزامنة تكون شغالة.</div>';
      return;
    }
    box.innerHTML = `<table class="tbl compact">
      <thead><tr><th>التاريخ والوقت</th><th>الوصف</th><th class="num">الحجم</th><th>أدوات</th></tr></thead>
      <tbody>${rows.map(r => `<tr>
        <td class="num">${U.fmtDateTime(r.created_at)}</td>
        <td>${U.esc(r.label || '—')}${r.empty ? ' <span class="badge badge-bad">فاضية — متستخدمهاش</span>' : ''}</td>
        <td class="num">${U.ar(Math.max(1, Math.round((Number(r.size_bytes) || 0) / 1024)))} ك.ب</td>
        <td>${r.empty
          ? `<button class="btn btn-sm" disabled title="نسخة فاضية">استرجاع</button>`
          : `<button class="btn btn-sm" data-action="backup-server-restore" data-id="${U.esc(r.id)}">استرجاع من النسخة دي</button>`}
          <button class="btn btn-sm btn-danger" data-action="backup-server-delete" data-id="${U.esc(r.id)}">حذف</button></td>
      </tr>`).join('')}</tbody></table>`;
  };

  Actions['backup-server-now'] = async function (el) {
    if (!App.can || !App.can('settings')) return UI.toast('غير مسموح لك بهذا الإجراء', 'bad');
    if (!window.Sync || !Sync.uploadBackup) return UI.toast('المزامنة غير متاحة', 'bad');
    const label = el ? el.textContent : '';
    if (el) { el.disabled = true; el.textContent = 'جارٍ الرفع…'; }
    try {
      const snap = await App.snapshot('رفع يدوي على السيرفر');
      const r = await Sync.uploadBackup(snap);
      if (r && r.ok) UI.toast('تم رفع النسخة على السيرفر: ' + r.name, 'ok', 8000);
      else if (r && r.skipped) UI.toast('مش مسجل دخول للسيرفر — سجّل الدخول وكرر', 'bad', 8000);
      else UI.toast('تعذر الرفع: ' + ((r && r.error) || 'سبب غير معروف'), 'bad', 9000);
    } catch (e) {
      UI.toast('تعذر الرفع: ' + e.message, 'bad', 9000);
    }
    if (el) { el.disabled = false; el.textContent = label || 'رفع نسخة الآن'; }
    Actions['backup-server-refresh']();
  };

  Actions['backup-server-delete'] = async function (el) {
    if (!App.can || !App.can('settings')) return UI.toast('غير مسموح لك بهذا الإجراء', 'bad');
    const id = el && el.dataset.id;
    if (!id) return;
    const ok = await UI.confirm({
      title: 'حذف نسخة من السيرفر',
      message: 'النسخة: ' + id,
      detail: 'هتتشال من السيرفر نهائيًا. النسخ المحلية على الجهاز مش بتتأثر.',
      danger: true, okText: 'حذف'
    });
    if (!ok) return;
    try {
      await Sync.deleteBackup(id);
      UI.toast('اتحذفت من السيرفر', 'ok', 5000);
    } catch (e) {
      UI.toast('تعذر الحذف: ' + e.message, 'bad', 7000);
    }
    Actions['backup-server-refresh']();
  };

  Actions['backup-server-restore'] = async function (el) {
    if (!App.can || !App.can('settings')) return UI.toast('غير مسموح لك بهذا الإجراء', 'bad');
    const id = el.dataset.id;
    let row = null;
    try { row = await Sync.downloadBackup(id); } catch (e) { return UI.toast('تعذر تحميل النسخة: ' + e.message, 'bad', 6000); }
    if (!row || !row.data) return UI.toast('النسخة دي فاضية أو مش موجودة', 'bad');
    const total = (window.Sync && Sync.snapRows) ? Sync.snapRows(row.data) : 1;
    if (!total) return UI.toast('النسخة دي فاضية — الاسترجاع مرفوض', 'bad', 7000);
    const d = row.data || {};
    const now = {
      students: App.state.students.length, classes: App.state.classes.length, subjects: App.state.subjects.length,
      committees: App.state.committees.length, schedule: App.state.schedule.length, grades: App.state.grades.length, locks: App.state.locks.length
    };
    const bak = {
      students: (d.students || []).length, classes: (d.classes || []).length, subjects: (d.subjects || []).length,
      committees: (d.committees || []).length, schedule: (d.schedule || []).length, grades: (d.grades || []).length, locks: (d.locks || []).length
    };
    const LAB = { students: 'تلاميذ', classes: 'فصول', subjects: 'مواد', committees: 'لجان', schedule: 'جدول', grades: 'درجات', locks: 'أقفال' };
    const lines = Object.keys(LAB).map(k => LAB[k] + ': عندك الآن ' + U.ar(now[k]) + ' · في النسخة ' + U.ar(bak[k]) + (now[k] !== bak[k] ? ' ⚠' : '')).join('\n');
    const ok = await UI.confirm({
      title: 'استرجاع من نسخة على السيرفر',
      message: 'النسخة: ' + U.fmtDateTime(row.created_at) + (row.label ? ' — ' + row.label : ''),
      detail: lines + '\n\nالاسترجاع هيستبدل البيانات الحالية على الجهاز ده ببيانات النسخة.\nهيتم أخذ نسخة من الحالة الحالية قبل الاسترجاع.',
      danger: true, okText: 'استرجاع'
    });
    if (!ok) return;
    await App.snapshot('قبل استرجاع من نسخة على السيرفر');
    try {
      await App.restoreData(row.data);
      UI.toast('تم الاسترجاع من نسخة السيرفر', 'ok', 6000);
      App.render();
    } catch (e) {
      UI.toast('تعذر الاسترجاع: ' + e.message, 'bad', 7000);
    }
  };

  Actions['backup-export'] = async function () {
    const data = await DB.dumpAll();
    const payload = {
      app: 'menshawy-control',
      version: 1,
      exportedAt: new Date().toISOString(),
      data
    };
    /* اسم لاتيني بسيط: بيتفتح على أي جهاز وأي فلاشة من غير مشاكل ترميز، ومرتب بالتاريخ */
    const name = `menshawy-backup-${U.todayISO()}.json`;
    U.download(name, JSON.stringify(payload, null, 1));
    const st = App.state.settings;
    st.lastBackupAt = new Date().toISOString();
    await DB.setMeta('settings', st);
    App.log('نسخة احتياطية', 'backup', '', name, '', '');
    UI.toast('تم تنزيل النسخة الاحتياطية', 'ok');
    App.render();
  };

  Actions['backup-fix-grades'] = async function () {
    if (!App.can || !App.can('settings')) return UI.toast('غير مسموح لك بهذا الإجراء', 'bad');
    const rep = App.gradesRecoveryReport ? await App.gradesRecoveryReport() : null;
    if (!rep || !rep.planTotal) return UI.toast('مفيش تعديلات درجات في السجل', 'warn', 5000);
    const LAB = { monthly: 'شهري', behavior: 'سلوك', homework: 'واجب', weekly: 'أسبوعي', exam: 'امتحان',
      practical: 'عملي', activity: 'نشاط', absenceDays: 'غياب', yearWorkTotal: 'أعمال السنة' };
    const lines = rep.cols.map(c => (LAB[c] || c) + ': في السجل ' + U.ar(rep.planBy[c] || 0) + ' · فاضي على الجهاز ' + U.ar(rep.emptyBy[c] || 0)).join('\n');
    const rejLines = Object.keys(rep.rejBy || {}).length
      ? '\n\nمرفوض (' + U.ar(rep.rejects) + '): ' + Object.keys(rep.rejBy).map(k => k + ' ' + U.ar(rep.rejBy[k])).join(' · ')
      : '';
    const ok = await UI.confirm({
      title: 'استرجاع الدرجات من سجل التعديلات',
      message: 'هيتم تعبئة الخانات الفاضية فقط من السجل (' + U.ar(rep.planTotal) + ' قيمة مقبولة على ' + U.ar(rep.rows) + ' صف). الخانة اللي فيها قيمة حاليًا مش هتتغيّر.',
      detail: lines + rejLines + '\n\nمفيش قيمة أكبر من النهاية العظمى هتتكتب، وأي عمود مش معروف بيترفض.\nاللي مش في السجل مش هيتسترجع (الخانة اللي كانت فاضية أول مرة مااتسجلتش).\nمش بيتمسح أي صف.'
    });
    if (!ok) return;
    const r = await App.recoverGradesFromAudit(true);
    UI.toast('اتسترجع ' + U.ar(r.applied || 0) + ' قيمة' + (r.kept ? ' · ' + U.ar(r.kept) + ' خانة فيها قيمة أحدث اتسابت زي ما هي' : '') + (r.rejected ? ' · ' + U.ar(r.rejected) + ' سطر مرفوض' : '') + (r.bad ? ' · ' + U.ar(r.bad) + ' قيمة عدّت النهاية العظمى اترفضت' : '') + (r.missing ? ' · ' + U.ar(r.missing) + ' صف مش موجود' : ''), 'ok', 9000);
  };

  Actions['backup-import'] = function () {
    const m = UI.modal({
      title: 'استرجاع من ملف نسخة احتياطية',
      narrow: true,
      body: `<div class="alert alert-warn">الاسترجاع يستبدل كل البيانات على <b>الجهاز ده</b> فقط. سيتم أخذ نسخة تلقائية من الحالة الحالية قبل الاسترجاع، والسيرفر مش هيتغيّر.</div>
             <input type="file" id="bkFile" accept=".json">
             <div id="bkInfo" class="small muted" style="margin-top:10px"></div>`,
      footer: `<button class="btn btn-danger" data-go disabled>استرجاع</button><button class="btn" data-cancel>إلغاء</button>`
    });
    let parsed = null;
    const go = m.foot.querySelector('[data-go]');
    m.foot.querySelector('[data-cancel]').addEventListener('click', () => m.close());
    m.body.querySelector('#bkFile').addEventListener('change', async e => {
      const file = e.target.files[0];
      if (!file) return;
      try {
        const txt = await U.readFileText(file);
        parsed = JSON.parse(txt);
        if (!parsed || !parsed.data || !Array.isArray(parsed.data.students)) throw new Error('الملف لا يحتوي على بيانات كنترول صحيحة');
        if (parsed.app && parsed.app !== 'menshawy-control') throw new Error('الملف ده مش نسخة احتياطية من برنامج الكنترول');
        if (parsed.version && Number(parsed.version) > 1) throw new Error('الملف من نسخة أحدث من البرنامج (' + U.esc(String(parsed.version)) + ') — حدّث البرنامج الأول');
        const d = parsed.data;
        const users = (d.users || []).filter(u => u && u.active !== false);
        m.body.querySelector('#bkInfo').innerHTML = `
          <div class="alert alert-ok">ملف صالح — ${U.ar(d.students.length)} تلميذاً · ${U.ar((d.classes || []).length)} فصلاً · ${U.ar((d.committees || []).length)} لجنة · ${U.ar((d.grades || []).length)} سجل درجات · ${U.ar(users.length)} مستخدم<br>
          تاريخ النسخة: ${U.fmtDateTime(parsed.exportedAt)}</div>
          ${users.length ? '' : '<div class="alert alert-bad">الملف مفيهوش أي مستخدم مفعّل — بعد الاسترجاع مش هتقدر تدخل. متكملش بالملف ده.</div>'}`;
        go.disabled = users.length ? false : true;
      } catch (err) {
        parsed = null;
        go.disabled = true;
        m.body.querySelector('#bkInfo').innerHTML = `<div class="alert alert-bad">${U.esc(err.message)}</div>`;
      }
    });
    go.addEventListener('click', async () => {
      if (!parsed) return;
      const ok = await UI.confirm({
        title: 'تأكيد الاسترجاع',
        message: 'استبدال كل البيانات الحالية ببيانات الملف؟',
        detail: 'الاسترجاع على الجهاز ده فقط — السيرفر مش هيتغيّر ومش هيتبعتله حاجة تلقائيًا.\nلو بترجع على جهاز جديد، هتدخل بعدها برقم الدخول وكلمة المرور اللي في النسخة (مش اللي عملته على الجهاز الجديد).',
        danger: true, okText: 'استرجاع'
      });
      if (!ok) return;
      await App.snapshot('قبل استرجاع نسخة احتياطية');
      await App.restoreData(parsed.data);
      App.log('استرجاع نسخة احتياطية', 'backup', '', '', '', parsed.exportedAt || '');
      m.close();
      UI.toast('تم الاسترجاع على الجهاز ده. السيرفر زي ما هو — لو عايز ترفع النسخة اضغط «رفع نسخة الآن».', 'ok', 8000);
      App.render();
    });
  };

  Actions['snapshot-restore'] = async function (el) {
    const snap = await DB.get('snapshots', Number(el.dataset.id));
    if (!snap) return;
    const ok = await UI.confirm({
      title: 'استرجاع نقطة',
      message: `استرجاع البيانات كما كانت في ${U.fmtDateTime(snap.ts)}؟`,
      detail: 'سيتم استبدال البيانات الحالية. سيتم أخذ نسخة تلقائية من الحالة الحالية أولاً.',
      danger: true, okText: 'استرجاع'
    });
    if (!ok) return;
    await App.snapshot('قبل استرجاع نقطة زمنية');
    await App.restoreData(snap.data);
    App.log('استرجاع نقطة زمنية', 'backup', '', U.fmtDateTime(snap.ts), '', '');
    UI.toast('تم الاسترجاع', 'ok');
    App.render();
  };

  Actions['snapshot-del'] = async function (el) {
    const ok = await UI.confirm({ title: 'حذف نسخة', message: 'حذف نقطة الاسترجاع هذه؟', danger: true, okText: 'حذف' });
    if (!ok) return;
    await DB.del('snapshots', Number(el.dataset.id));
    App.render();
  };
})();
