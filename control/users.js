/* ================= المستخدمون والصلاحيات والدخول ================= */
window.Screens = window.Screens || {};
window.Actions = window.Actions || {};

(function () {
  const ROLES = [
    { value: 'admin', label: 'مسئول الحاسب — كل الصلاحيات' },
    { value: 'control', label: 'رئيس الكنترول — الرصد والمراجعة والقفل والطباعة' },
    { value: 'system', label: 'رئيس لجنة النظام والمراقبة — الرصد والمراجعة والقفل والطباعة' },
    { value: 'teacher', label: 'مدرس / راصد — رصد المواد المكلّف بها' },
    { value: 'viewer', label: 'مشاهد — قراءة وتقارير فقط' }
  ];
  App.ROLES = ROLES;
  App.roleLabel = v => (ROLES.find(r => r.value === v) || {}).label || v;

  const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  function newCode() {
    const a = new Uint8Array(8);
    crypto.getRandomValues(a);
    return Array.from(a).map(b => ALPHA[b % ALPHA.length]).join('');
  }

  async function issueCode(user) {
    const code = newCode();
    const { hash, salt } = await U.hashPassword(code);
    user.otp = { hash, salt, expiresAt: new Date(Date.now() + 48 * 3600 * 1000).toISOString() };
    user.mustSetPassword = true;
    return code;
  }

  async function verifyCode(user, code) {
    if (!user.otp) return true;
    if (user.otp.expiresAt && new Date(user.otp.expiresAt).getTime() < Date.now()) return false;
    const { hash } = await U.hashPassword(String(code || '').trim().toUpperCase(), user.otp.salt);
    return hash === user.otp.hash;
  }

  function codeModal(title, code, user) {
    UI.modal({
      title,
      narrow: true,
      body: `<p>كود لمرة واحدة للمستخدم <b>${U.esc(user.displayName || user.username)}</b> — رقم الدخول <b class="keep-latin">${U.esc(user.username)}</b>.</p>
        <div class="otp-box keep-latin" id="otpCode">${U.esc(code)}</div>
        <div class="alert alert-warn">الكود يظهر مرة واحدة بس ومش بيتخزن كنص. سلّمه للمستخدم، وهو هيدخل بيه ويحدد كلمة السر بنفسه. صلاحيته ٤٨ ساعة.</div>`,
      footer: `<button class="btn btn-primary" data-ok>تم</button>`
    }).foot.querySelector('[data-ok]').addEventListener('click', () => UI.closeAll());
  }

  /* ---------------- شاشة المستخدمين ---------------- */
  Screens.users = function () {
    if (!App.can('users')) return `<div class="alert alert-warn">هذه الشاشة لمسئول الحاسب فقط.</div>`;
    const users = App.state.users.slice().sort((a, b) => (a.createdAt || '').localeCompare(b.createdAt || ''));
    /* الاسم والوظيفة والدور من السيرفر لما تكون متاحة — المحلي ممكن يكون بقايا قديمة */
    let srvProfiles = null;
    try { srvProfiles = JSON.parse(localStorage.getItem('mc_profiles') || 'null'); } catch (e) { srvProfiles = null; }
    const srvOf = (u) => {
      if (!Array.isArray(srvProfiles)) return null;
      const key = String(u.username || '').trim();
      return srvProfiles.find(p => String(p.username || '').trim() === key) || null;
    };
    const rows = users.map(u => {
      const sp = srvOf(u);
      const name = (sp && sp.name) || u.displayName || '';
      const job = (sp && sp.job) || u.job || '—';
      const role = (sp && sp.role) || u.role;
      return `<tr class="${u.active === false ? 'muted' : ''}">
      <td class="keep-latin"><b>${U.esc(u.username)}</b></td>
      <td>${U.esc(name)}${sp ? ' ' + UI.badge('من السيرفر', 'info') : ''}</td>
      <td>${U.esc(job)}</td>
      <td>${U.esc(App.roleLabel(role))}</td>
      <td class="small">${u.role === 'teacher' ? U.esc(subjectNames(u)) : '—'}</td>
      <td>${u.mustSetPassword ? UI.badge('لم يحدد كلمة السر', 'warn') : UI.badge('كلمة السر محددة', 'ok')}</td>
      <td>${u.active === false ? UI.badge('موقوف', 'mute') : UI.badge('نشط', 'ok')}</td>
      <td class="num small">${u.lastLoginAt ? U.fmtDateTime(u.lastLoginAt) : '—'}</td>
      <td class="num">
        <button class="btn btn-sm" data-action="user-edit" data-id="${u.id}">تعديل</button>
        <button class="btn btn-sm" data-action="user-reset" data-id="${u.id}">كود جديد</button>
        <button class="btn btn-sm btn-ghost" data-action="user-toggle" data-id="${u.id}">${u.active === false ? 'تنشيط' : 'إيقاف'}</button>
      </td>
    </tr>`;
    }).join('');

    return `
    <div class="stats">
      ${UI.stat('المستخدمون', U.ar(users.filter(u => u.active !== false).length), `${U.ar(users.filter(u => u.active === false).length)} موقوف`)}
      ${UI.stat('مسئولو الحاسب', U.ar(users.filter(u => u.role === 'admin' && u.active !== false).length), 'كل الصلاحيات')}
      ${UI.stat('رؤساء الكنترول والنظام', U.ar(users.filter(u => (u.role === 'control' || u.role === 'system') && u.active !== false).length), 'رصد وقفل وطباعة')}
      ${UI.stat('مدرسون ومشاهدون', U.ar(users.filter(u => (u.role === 'teacher' || u.role === 'viewer') && u.active !== false).length), 'رصد مقيّد أو قراءة')}
    </div>

    <div class="card">
      <div class="card-head"><div><h3>المستخدمون والصلاحيات</h3><div class="sub">كل مستخدم برقم دخول ودور؛ كلمة السر يحددها هو في أول دخول</div></div>
        <button class="btn btn-primary" data-action="user-add">إضافة مستخدم</button></div>
      <div class="card-body tight">
        <div class="table-wrap"><table class="tbl compact">
          <thead><tr><th>رقم الدخول</th><th>الاسم</th><th>الوظيفة</th><th>الدور</th><th>المواد المسموحة</th><th>كلمة السر</th><th>الحالة</th><th class="num">آخر دخول</th><th class="num">أدوات</th></tr></thead>
          <tbody>${rows || `<tr><td colspan="9">${UI.emptyState('لا يوجد مستخدمون')}</td></tr>`}</tbody>
        </table></div>
      </div>
    </div>

    <div class="card">
      <div class="card-head"><div><h3>الصلاحيات حسب الدور</h3><div class="sub">ما يقدر كل دور يفتحه أو يعدّله</div></div></div>
      <div class="card-body tight">
        <div class="table-wrap"><table class="tbl compact">
          <thead><tr><th>الصلاحية</th><th>مسئول الحاسب</th><th>رئيس الكنترول</th><th>مدرس / راصد</th><th>مشاهد</th></tr></thead>
          <tbody>
            ${[['رصد الدرجات', 1, 1, 1, 0], ['المراجعة والتحقق', 1, 1, 0, 0], ['قفل المادة', 1, 1, 0, 0], ['فتح مادة مقفولة', 1, 1, 0, 0],
               ['الطباعة والكشوف', 1, 1, 1, 1], ['التلاميذ والفصول والمواد', 1, 0, 0, 0], ['إعدادات النظام', 1, 0, 0, 0],
               ['إدارة المستخدمين', 1, 0, 0, 0], ['النسخ الاحتياطي', 1, 0, 0, 0]]
              .map(r => `<tr><td>${U.esc(r[0])}</td>${r.slice(1).map(v => `<td class="num">${v ? '✓' : '—'}</td>`).join('')}</tr>`).join('')}
          </tbody>
        </table></div>
      </div>
    </div>

    <div class="alert alert-info">مفيش أي كلمة سر مكتوبة في البرنامج: كل كلمة سر بتتخزن مشفّرة (هاش)، وأي إعادة تعيين بتكون بكود لمرة واحدة بيظهر لمسئول الحاسب مرة واحدة بس.</div>`;
  };

  function subjectNames(u) {
    const ids = u.allowedSubjects || [];
    if (!ids.length) return 'كل المواد';
    return ids.map(id => (App.state.subjects.find(s => s.id === id) || {}).name).filter(Boolean).join('، ');
  }

  function userForm(u) {
    const isNew = !u;
    const roles = ROLES;
    const subj = App.state.subjects.filter(s => s.active).sort((a, b) => (a.order || 0) - (b.order || 0));
    const m = UI.modal({
      title: isNew ? 'إضافة مستخدم' : 'تعديل مستخدم',
      wide: true,
      body: `
        <div class="grid-3">
          ${UI.field('رقم الدخول (أرقام إنجليزي)', `<input id="usUser" class="keep-latin" value="${U.esc(u ? u.username : '')}" ${isNew ? '' : 'disabled'}>`, 'مثال: 01028138022')}
          ${UI.field('الاسم', `<input id="usName" value="${U.esc(u ? (u.displayName || '') : '')}">`)}
          ${UI.field('الوظيفة', `<input id="usJob" value="${U.esc(u ? (u.job || '') : '')}" placeholder="مثال: مسئول الحاسب">`)}
        </div>
        <div class="grid-2">
          ${UI.field('الدور', `<select id="usRole">${UI.options(roles, u ? u.role : 'teacher')}</select>`)}
          <div></div>
        </div>
        <div id="usTeacherBox" ${u && u.role === 'teacher' ? '' : 'hidden'}>
          <hr>
          <h4 style="color:var(--maroon);margin-bottom:8px">المواد المسموحة بالرصد</h4>
          <div class="grid-3">
            ${subj.map(s => `<label class="check"><input type="checkbox" class="us-subj" value="${s.id}" ${u && (u.allowedSubjects || []).includes(s.id) ? 'checked' : ''}> ${U.esc(s.name)}</label>`).join('')}
          </div>
          <div class="small muted" style="margin-top:6px">لو مفيش ولا مادة محددة، المدرس يشوف كل المواد.</div>
        </div>`,
      footer: `<button class="btn btn-primary" data-save>حفظ</button><button class="btn" data-cancel>إلغاء</button>`
    });
    const roleSel = m.body.querySelector('#usRole');
    const box = m.body.querySelector('#usTeacherBox');
    roleSel.addEventListener('change', () => { box.hidden = roleSel.value !== 'teacher'; });
    m.foot.querySelector('[data-cancel]').addEventListener('click', () => m.close());
    m.foot.querySelector('[data-save]').addEventListener('click', async () => {
      const username = (isNew ? m.body.querySelector('#usUser').value : u.username).trim();
      if (!username) return UI.toast('أدخل رقم الدخول', 'bad');
      if (isNew && App.state.users.some(x => String(x.username).trim() === username)) return UI.toast('رقم الدخول مستخدم بالفعل', 'bad');
      const role = roleSel.value;
      const obj = {
        id: u ? u.id : U.uid('usr'),
        username,
        displayName: m.body.querySelector('#usName').value.trim(),
        job: m.body.querySelector('#usJob').value.trim(),
        role,
        active: u ? u.active !== false : true,
        allowedSubjects: role === 'teacher' ? [...m.body.querySelectorAll('.us-subj:checked')].map(x => x.value) : [],
        passHash: u ? u.passHash : undefined,
        salt: u ? u.salt : undefined,
        mustSetPassword: u ? u.mustSetPassword !== false : true,
        otp: u ? u.otp : null,
        createdAt: u ? u.createdAt : new Date().toISOString(),
        lastLoginAt: u ? u.lastLoginAt : ''
      };
      let code = null;
      if (isNew) code = await issueCode(obj);
      await DB.put('users', obj);
      await App.reload();
      await App.log(isNew ? 'إضافة مستخدم' : 'تعديل مستخدم', 'users', obj.id, obj.username, '', App.roleLabel(role));
      m.close();
      if (code) codeModal('كود الدخول لأول مرة', code, obj);
      else UI.toast('تم الحفظ', 'ok');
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
      return UI.toast('يجب وجود مسئول حاسب نشط واحد على الأقل', 'bad');
    }
    u.active = u.active === false;
    await DB.put('users', u);
    await App.reload();
    await App.log(u.active ? 'تنشيط مستخدم' : 'إيقاف مستخدم', 'users', u.id, u.username, '', '');
    App.render();
  };
  Actions['user-reset'] = async el => {
    const u = App.state.users.find(x => x.id === el.dataset.id);
    if (!u) return;
    const ok = await UI.confirm({ title: 'كود جديد', message: `إصدار كود لمرة واحدة لـ ${u.displayName || u.username}؟`, detail: 'كلمة السر القديمة هتتلغي، والمستخدم هيحدد واحدة جديدة بالكود.' });
    if (!ok) return;
    const code = await issueCode(u);
    await DB.put('users', u);
    await App.reload();
    await App.log('إعادة تعيين كلمة السر بكود', 'users', u.id, u.username, '', 'كود لمرة واحدة');
    codeModal('كود إعادة التعيين', code, u);
    App.render();
  };

  /* ---------------- أول دخول: تعيين كلمة السر ---------------- */
  App.Auth = {
    ROLES, issueCode, verifyCode,
    openSetPassword(user) {
      const scr = document.getElementById('setpassScreen');
      scr.hidden = false;
      document.getElementById('loginScreen').hidden = true;
      document.getElementById('setupScreen').hidden = true;
      document.getElementById('app').hidden = true;
      document.getElementById('spUser').value = user.id;
      document.getElementById('spName').textContent = user.displayName || user.username;
      const needCode = !!(user.otp);
      const codeField = document.getElementById('spCodeField');
      if (codeField) codeField.hidden = !needCode;
      document.getElementById('spError').hidden = true;
      document.getElementById('spPass').value = '';
      document.getElementById('spPass2').value = '';
      const c = document.getElementById('spCode');
      if (c) c.value = '';
      setTimeout(() => { const f = needCode ? document.getElementById('spCode') : document.getElementById('spPass'); if (f) f.focus(); }, 80);
    },
    hide() {
      document.getElementById('setpassScreen').hidden = true;
      document.getElementById('loginScreen').hidden = false;
    }
  };

  App.bindSetPassword = function () {
    const form = document.getElementById('setpassForm');
    if (!form || form.dataset.bound) return;
    form.dataset.bound = '1';
    form.addEventListener('submit', async e => {
      e.preventDefault();
      const err = document.getElementById('spError');
      err.hidden = true;
      const id = document.getElementById('spUser').value;
      const users = await DB.getAll('users');
      const user = users.find(u => u.id === id);
      if (!user) { err.textContent = 'المستخدم غير موجود'; err.hidden = false; return; }
      if (user.otp) {
        const okCode = await App.Auth.verifyCode(user, document.getElementById('spCode').value);
        if (!okCode) { err.textContent = 'الكود غير صحيح أو منتهي'; err.hidden = false; return; }
      }
      const p1 = document.getElementById('spPass').value;
      const p2 = document.getElementById('spPass2').value;
      if (p1.length < 6) { err.textContent = 'كلمة السر ٦ أحرف على الأقل'; err.hidden = false; return; }
      if (p1 !== p2) { err.textContent = 'تأكيد كلمة السر غير مطابق'; err.hidden = false; return; }
      const { hash, salt } = await U.hashPassword(p1);
      user.passHash = hash; user.salt = salt;
      user.mustSetPassword = false; user.otp = null;
      await DB.put('users', user);
      await App.afterLogin(user);
      await App.log('تعيين كلمة السر', 'users', user.id, user.username, '', '');
      UI.toast('تم تعيين كلمة السر — أهلًا ' + (user.displayName || user.username), 'ok', 4000);
    });
  };
})();
