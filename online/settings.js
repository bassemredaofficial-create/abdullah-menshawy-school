/* ================= الإعداد: بيانات المدرسة والعام + الصفوف والفصول ================= */
window.Screens = window.Screens || {};
window.Actions = window.Actions || {};

(function () {

  /* ---------------- شاشة «حسابي» — لكل المستخدمين ---------------- */
  Screens.account = function () {
    const u = App.state.user || {};
    return `
    <div class="card">
      <div class="card-head"><div><h3>حسابي</h3><div class="sub">بيانات دخولك على البرنامج</div></div></div>
      <div class="card-body">
        <div class="grid-3">
          ${UI.field('الاسم', `<input value="${U.esc(u.displayName || '')}" disabled>`)}
          ${UI.field('رقم الدخول', `<input class="keep-latin" value="${U.esc(u.username || '')}" disabled>`)}
          ${UI.field('الصلاحية', `<input value="${U.esc(App.roleLabel(u.role) || '')}" disabled>`)}
        </div>
      </div>
    </div>

    <div class="card">
      <div class="card-head"><div><h3>كلمة المرور</h3><div class="sub">تغيير كلمة مرورك أنت — مش بتظهر لحد، ولا لمسئول الحاسب</div></div></div>
      <div class="card-body">
        <form id="passForm" autocomplete="off">
          <div class="grid-3">
            ${UI.field('كلمة المرور الحالية', '<input name="old" type="password" required>')}
            ${UI.field('كلمة المرور الجديدة', '<input name="new1" type="password" required minlength="4">')}
            ${UI.field('تأكيد الجديدة', '<input name="new2" type="password" required minlength="4">')}
          </div>
          <button class="btn btn-primary" type="submit">تغيير كلمة المرور</button>
        </form>
        <div class="small muted" style="margin-top:8px">الكود اللي استلمته من مسئول الحاسب بيتغيّر من هنا — بعد التغيير ادخل بكلمة المرور الجديدة.</div>
      </div>
    </div>`;
  };

  App.bindAccount = function () {
    const pf = document.getElementById('passForm');
    if (!pf) return;
    pf.addEventListener('submit', async e => {
      e.preventDefault();
      const f = new FormData(pf);
      const user = App.state.user;
      const check = await U.hashPassword(String(f.get('old')), user.salt);
      if (check.hash !== user.passHash) return UI.toast('كلمة المرور الحالية غير صحيحة', 'bad');
      if (String(f.get('new1')) !== String(f.get('new2'))) return UI.toast('تأكيد كلمة المرور غير مطابق', 'bad');
      const { hash, salt } = await U.hashPassword(String(f.get('new1')));
      user.passHash = hash; user.salt = salt;
      await DB.put('users', user);
      App.state.users = await DB.getAll('users');
      App.log('تغيير كلمة المرور', 'users', user.id, user.username, '', '');
      let serverNote = '';
      if (window.Sync && Sync.state.signedIn) {
        try { await Sync.updatePassword(String(f.get('new1'))); serverNote = ' وعلى السيرفر كمان'; }
        catch (e) { serverNote = ' — لكن تحديث كلمة المرور على السيرفر فشل: ' + e.message; }
      }
      UI.toast('تم تغيير كلمة المرور' + serverNote, serverNote.includes('فشل') ? 'warn' : 'ok', 5000);
      pf.reset();
    });
  };

  Screens.settings = function () {
    if (!App.can('settings')) {
      return '<div class="card"><div class="card-body"><div class="alert alert-bad">بيانات المدرسة متاحة لمسئول الحاسب فقط.</div></div></div>';
    }
    const st = App.state.settings;
    const canEdit = App.can('settings');
    return `
    <div class="card">
      <div class="card-head">
        <div><h3>بيانات المدرسة والعام الدراسي</h3><div class="sub">تظهر هذه البيانات في رأس كل كشف وشهادة</div></div>
        ${canEdit ? '' : UI.badge('للعرض فقط', 'mute')}
      </div>
      <div class="card-body">
        <form id="settingsForm" autocomplete="off">
          <div class="grid-2">
            ${UI.field('اسم المدرسة', `<input name="schoolName" required value="${U.esc(st.schoolName)}" ${canEdit ? '' : 'disabled'}>`)}
            ${UI.field('المحافظة', `<input name="governorate" required value="${U.esc(st.governorate)}" ${canEdit ? '' : 'disabled'}>`)}
            ${UI.field('الإدارة التعليمية', `<input name="administration" required value="${U.esc(st.administration)}" ${canEdit ? '' : 'disabled'}>`)}
            ${UI.field('العام الدراسي', `<input name="academicYear" required value="${U.esc(U.ar(st.academicYear))}" ${canEdit ? '' : 'disabled'}>`)}
            ${UI.field('مدير المدرسة', `<input name="principal" required value="${U.esc(st.principal)}" ${canEdit ? '' : 'disabled'}>`)}
            ${UI.field('رئيس الكنترول', `<input name="controlHead" required value="${U.esc(st.controlHead)}" ${canEdit ? '' : 'disabled'}>`)}
            ${UI.field('مسئول الحاسب', `<input name="computerOfficer" required value="${U.esc(st.computerOfficer)}" ${canEdit ? '' : 'disabled'}>`)}
            ${UI.field('مسئول شئون الطلبة', `<input name="studentAffairs" value="${U.esc(st.studentAffairs || '')}" ${canEdit ? '' : 'disabled'}>`)}
          </div>
          <hr>
          <div class="grid-3">
            ${UI.field('بداية أرقام الجلوس', `<input name="seatStart" inputmode="numeric" required value="${U.esc(st.seatStart)}" ${canEdit ? '' : 'disabled'}>`)}
            ${UI.field('تاريخ حساب السن', `<input name="ageDate" type="date" required value="${U.esc(st.ageDate)}" ${canEdit ? '' : 'disabled'}>`, 'يُحسب سن التلميذ في هذا التاريخ')}
            ${UI.field('عدد التلاميذ في اللجنة', `<input name="studentsPerCommittee" inputmode="numeric" required value="${U.esc(st.studentsPerCommittee)}" ${canEdit ? '' : 'disabled'}>`)}
            ${UI.field('أيام الترم الأول', `<input name="term1Days" inputmode="numeric" required value="${U.esc(st.term1Days)}" ${canEdit ? '' : 'disabled'}>`)}
            ${UI.field('أيام الترم الثاني', `<input name="term2Days" inputmode="numeric" required value="${U.esc(st.term2Days)}" ${canEdit ? '' : 'disabled'}>`)}
            ${UI.field('بداية الدور الثاني', `<input name="term2Start" type="date" value="${U.esc(st.term2Start || '')}" ${canEdit ? '' : 'disabled'}>`)}
          </div>
          ${canEdit ? `<div class="row" style="margin-top:8px"><button class="btn btn-primary" type="submit">حفظ البيانات</button>
            <span class="small muted">آخر تعديل: ${U.fmtDateTime(st.updatedAt)}</span></div>` : ''}
        </form>
      </div>
    </div>


    ${window.Committee ? Committee.card() : ''}

    <div class="card">
      <div class="card-head"><div><h3>اللوجو وألوان الواجهة</h3><div class="sub">اللوجو يظهر في الهيدر والقائمة الجانبية وكل الكشوف المطبوعة — والألوان تتطبق فورًا</div></div>
        ${canEdit ? '' : UI.badge('للعرض فقط', 'mute')}</div>
      <div class="card-body">
        <div class="grid-2">
          <div>
            <h4 style="margin:0 0 8px">لوجو المدرسة</h4>
            <div style="display:flex;align-items:center;gap:14px;flex-wrap:wrap">
              <img id="logoPreview" src="${(App.state.logo || './logo192.webp')}" alt="لوجو المدرسة" style="width:88px;height:88px;object-fit:contain;border:1px solid var(--line);border-radius:10px;background:#fff;padding:6px">
              <div>
                <input type="file" id="logoFile" accept="image/png,image/jpeg,image/webp" ${canEdit ? '' : 'disabled'}>
                <div class="small muted" style="margin-top:6px">PNG أو JPG حتى ٢ ميجا — الصورة بتتصغّر تلقائيًا (أقصى ٥١٢ بكسل).</div>
                <div class="row" style="gap:8px;margin-top:8px">
                  <button class="btn btn-ghost btn-sm" type="button" data-action="logo-reset" ${canEdit ? '' : 'disabled'}>رجوع للوجو الأصلي</button>
                </div>
              </div>
            </div>
          </div>
          <div>
            <h4 style="margin:0 0 8px">ألوان الثيم</h4>
            <div class="grid-2">
              ${UI.field('اللون الأساسي', `<input type="color" id="thPrimary" name="themePrimary" value="${Theme.current().primary}" ${canEdit ? '' : 'disabled'}>`)}
              ${UI.field('اللون الثانوي', `<input type="color" id="thSecondary" name="themeSecondary" value="${Theme.current().secondary}" ${canEdit ? '' : 'disabled'}>`)}
            </div>
            <div class="row" style="gap:6px;flex-wrap:wrap;margin-top:6px">
              ${Theme.PRESETS.map((p2, i) => `<button class="btn btn-sm" type="button" data-theme-preset="${i}" title="${U.esc(p2.name)}">
                <span style="display:inline-block;width:12px;height:12px;border-radius:3px;background:${p2.primary};margin-inline-end:5px"></span>
                <span style="display:inline-block;width:12px;height:12px;border-radius:3px;background:${p2.secondary}"></span>
                ${U.esc(p2.name)}</button>`).join('')}
            </div>
            <div class="small muted" style="margin-top:6px">الطباعة تفضل بخلفية بيضاء ونصوص سودا، واللون الأساسي بيستخدم في خطوط وعناوين الجداول بس.</div>
          </div>
        </div>
      </div>
    </div>

    <div class="card">
      <div class="card-head"><div><h3>المزامنة مع السيرفر</h3><div class="sub">اتصال بقاعدة بيانات Supabase — البرنامج يفضل شغال أوفلاين والتغييرات تتزامن لما النت يرجع</div></div></div>
      <div class="card-body">
        <div class="small muted" style="margin-bottom:10px" id="syncStateLine"></div>
        <div class="alert alert-info" style="margin-bottom:10px">السيرفر متصل تلقائيًا — مفيش إعدادات مطلوبة. كل اللي محتاجه رقم الدخول وكلمة المرور.</div>
        <div class="row" style="margin-top:8px;flex-wrap:wrap;gap:8px">
          <button class="btn btn-primary" type="button" id="syncSignIn">تسجيل الدخول للسيرفر</button>
          <button class="btn" type="button" id="syncNowBtn">مزامنة الآن</button>
          <button class="btn btn-primary" type="button" id="syncAllBtn">رفع كل البيانات للسيرفر</button>
          <button class="btn btn-gold" type="button" id="syncBackup">نسخة احتياطية على السيرفر</button>
          <button class="btn btn-ghost" type="button" id="syncOut">خروج من السيرفر</button>
        </div>
        <div class="small muted" style="margin-top:8px">الاتصال محمي بسياسات أمان على السيرفر (RLS): كل مستخدم يشوف ويعدّل حسب دوره فقط.</div>
      </div>
    </div>

    `;
  };

  Actions['logo-reset'] = async function () {
    if (!App.can('settings')) return UI.toast('غير مسموح لك بالتعديل', 'bad');
    await Logo.reset();
    const pv = document.getElementById('logoPreview');
    if (pv) pv.src = './logo192.webp';
    App.log('رجوع لوجو المدرسة للأصلي', 'settings', 'logo', '', '', '');
    UI.toast('رجع اللوجو الأصلي', 'ok', 2200);
    App.applyBrand();
  };

  App.bindSettings = function () {
    /* اللوجو */
    const lf = document.getElementById('logoFile');
    if (lf) lf.addEventListener('change', async () => {
      const file = lf.files && lf.files[0];
      if (!file) return;
      if (file.size > 2 * 1024 * 1024) { UI.toast('حجم الصورة أكبر من ٢ ميجا', 'bad', 3500); lf.value = ''; return; }
      try {
        const dataUrl = await Logo.fromFile(file, 512);
        await Logo.save(dataUrl);
        const pv = document.getElementById('logoPreview');
        if (pv) pv.src = dataUrl;
        App.log('تغيير لوجو المدرسة', 'settings', 'logo', file.name, '', '');
        UI.toast('تم حفظ اللوجو — ظاهر في الهيدر وكل الكشوف', 'ok', 3000);
      } catch (err) {
        UI.toast(err.message || 'تعذّر قراءة الصورة', 'bad', 3500);
      }
    });
    /* ألوان الثيم — تطبيق فوري */
    const tp = document.getElementById('thPrimary');
    const ts = document.getElementById('thSecondary');
    const live = () => Theme.apply({ themePrimary: tp ? tp.value : '', themeSecondary: ts ? ts.value : '' });
    if (tp) tp.addEventListener('input', live);
    if (ts) ts.addEventListener('input', live);
    document.querySelectorAll('[data-theme-preset]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const p2 = Theme.PRESETS[Number(btn.dataset.themePreset)];
        if (!p2) return;
        if (tp) tp.value = p2.primary;
        if (ts) ts.value = p2.secondary;
        const st = App.state.settings;
        st.themePrimary = p2.primary;
        st.themeSecondary = p2.secondary;
        st.updatedAt = new Date().toISOString();
        await DB.setMeta('settings', st);
        Theme.apply(st);
        UI.toast('اتطبقت ألوان «' + p2.name + '»', 'ok', 2200);
      });
    });
    const form = document.getElementById('settingsForm');
    if (form) form.addEventListener('submit', async e => {
      e.preventDefault();
      if (!App.can('settings')) return;
      const f = new FormData(form);
      const st = App.state.settings;
      const before = { ...st };
      ['schoolName', 'governorate', 'administration', 'principal', 'controlHead', 'computerOfficer', 'studentAffairs'].forEach(k => {
        st[k] = String(f.get(k) || '').trim();
      });
      st.seatStart = U.num(f.get('seatStart')) || 1;
      st.ageDate = f.get('ageDate');
      st.studentsPerCommittee = U.num(f.get('studentsPerCommittee')) || 20;
      st.term1Days = U.num(f.get('term1Days')) || 0;
      st.term2Days = U.num(f.get('term2Days')) || 0;
      st.term2Start = f.get('term2Start') || '';
      st.academicYear = U.toLatin(String(f.get('academicYear') || '')).trim();
      if (Theme.hexOk(f.get('themePrimary'))) st.themePrimary = String(f.get('themePrimary'));
      if (Theme.hexOk(f.get('themeSecondary'))) st.themeSecondary = String(f.get('themeSecondary'));
      st.updatedAt = new Date().toISOString();
      await DB.setMeta('settings', st);
      App.log('تعديل بيانات المدرسة', 'settings', 'settings', st.schoolName, JSON.stringify(before).slice(0, 300), JSON.stringify(st).slice(0, 300));
      App.applyBrand();
      UI.toast('تم حفظ البيانات', 'ok');
      App.render();
    });


    // ===== المزامنة =====
    (function bindSync() {
      if (!window.Sync) return;
      const st = Sync.state;
      const line = document.getElementById('syncStateLine');
      const paint = () => {
        if (!line) return;
        const bits = [];
        bits.push('السيرفر: متصل');
        bits.push(st.signedIn ? 'الدخول: مسجل' : 'الدخول: غير مسجل');
        bits.push(st.online ? 'النت: متاح' : 'النت: مقطوع');
        if (st.pending) bits.push('في الانتظار: ' + U.ar(st.pending));
        if (st.lastSync) bits.push('آخر مزامنة: ' + U.fmtDateTime(st.lastSync));
        if (st.error) bits.push('خطأ: ' + st.error);
        line.textContent = bits.join(' · ');
      };
      paint();
      const signInBtn = document.getElementById('syncSignIn');
      if (signInBtn) signInBtn.addEventListener('click', () => {
        const user = App.state.user;
        const m = UI.modal({
          title: 'تسجيل الدخول للسيرفر',
          narrow: true,
          body: `<p>اكتب كلمة مرور حسابك «${U.esc(user.name || user.username)}» للدخول على السيرفر.</p>
                 <label class="field"><span>كلمة المرور</span><input id="syncPass" type="password" autocomplete="off"></label>
                 <div class="small muted">رقم الدخول على السيرفر: ${U.esc(Sync.emailFor(user.username))}</div>`,
          footer: `<button class="btn" data-cancel>إلغاء</button><button class="btn btn-primary" data-ok>دخول</button>`
        });
        m.foot.querySelector('[data-cancel]').addEventListener('click', () => m.close());
        m.foot.querySelector('[data-ok]').addEventListener('click', async () => {
          const pass = m.body.querySelector('#syncPass').value;
          try {
            await Sync.signIn(user.username, pass);
            m.close();
            UI.toast('تم الدخول للسيرفر', 'ok');
            paint();
          } catch (e) {
            UI.toast('فشل الدخول: ' + e.message, 'bad', 5000);
          }
        });
      });
      const nowBtn = document.getElementById('syncNowBtn');
      if (nowBtn) nowBtn.addEventListener('click', async () => {
        const r = await Sync.syncNow('manual');
        if (r && r.error) UI.toast('تعذر التزامن: ' + r.error, 'bad', 5000);
        else if (r && r.skipped) UI.toast('المزامنة غير متاحة دلوقتي', 'warn');
        else UI.toast(`تم التزامن: رفع ${U.ar(r.sent || 0)} وسحب ${U.ar(r.got || 0)}`, 'ok', 4000);
        paint();
      });
      const allBtn = document.getElementById('syncAllBtn');
      if (allBtn) allBtn.addEventListener('click', async () => {
        if (!Sync.state.signedIn) return UI.toast('سجّل الدخول للسيرفر الأول', 'warn');
        const ok = await UI.confirm({
          title: 'رفع كل البيانات للسيرفر',
          message: 'هيتم رفع كل التلاميذ والفصول والمواد والدرجات والإعدادات الموجودة على الجهاز إلى السيرفر.',
          detail: 'الصفوف اللي نسخة السيرفر أحدث منها بتتخطى — مش بنكتب فوق أي صف أحدث.'
        });
        if (!ok) return;
        allBtn.disabled = true; allBtn.textContent = 'جارٍ الرفع…';
        try {
          const r = await Sync.pushAll();
          UI.toast('تم رفع ' + U.ar(r.sent || 0) + ' صفاً للسيرفر' + (r.skipped ? ' وتخطى ' + U.ar(r.skipped) + ' صف السيرفر أحدث منه' : ''), 'ok', 6000);
        } catch (e) {
          UI.toast('فشل الرفع: ' + e.message, 'bad', 6000);
        } finally {
          allBtn.disabled = false; allBtn.textContent = 'رفع كل البيانات للسيرفر';
          paint();
        }
      });
      const bk = document.getElementById('syncBackup');
      if (bk) bk.addEventListener('click', async () => {
        try {
          const r = await Sync.backupToServer('نسخة يدوية من شاشة الإعدادات');
          UI.toast('تم رفع النسخة: ' + r.name, 'ok', 5000);
        } catch (e) { UI.toast('فشل النسخ: ' + e.message, 'bad', 6000); }
      });
      const out = document.getElementById('syncOut');
      if (out) out.addEventListener('click', () => { Sync.signOut(); UI.toast('تم الخروج من السيرفر', 'ok'); paint(); });
    })();
  };

  /* ---------------- الصفوف والفصول ---------------- */
  Screens.classes = function () {
    const st = App.state.settings;
    const grades = st.grades || [];
    const classes = App.state.classes.slice().sort((a, b) => {
      const ga = grades.indexOf(a.grade), gb = grades.indexOf(b.grade);
      if (ga !== gb) return ga - gb;
      return U.compareNames(a.name, b.name);
    });
    const counts = {};
    App.state.students.forEach(s => { counts[s.classId] = (counts[s.classId] || 0) + 1; });

    const rows = classes.map(c => `
      <tr>
        <td>${U.esc(c.grade)}</td>
        <td><b>${U.esc(c.name)}</b></td>
        <td class="num">${c.capacity ? U.ar(c.capacity) : '—'}</td>
        <td>${U.esc(c.room || '—')}</td>
        <td class="num">${U.ar(counts[c.id] || 0)}</td>
        <td class="num">
          <button class="btn btn-sm" data-action="class-edit" data-id="${c.id}">تعديل</button>
          <button class="btn btn-sm btn-danger" data-action="class-del" data-id="${c.id}">حذف</button>
        </td>
      </tr>`).join('');

    return `
    <div class="card">
      <div class="card-head"><div><h3>الصفوف</h3><div class="sub">الصفوف الدراسية الموجودة بالمدرسة</div></div></div>
      <div class="card-body">
        <div class="row" style="margin-bottom:12px">
          ${grades.map(g => `<span class="chip">${U.esc(g)} <button class="btn btn-sm btn-ghost" data-action="grade-del" data-name="${U.esc(g)}" title="حذف">×</button></span>`).join('') || '<span class="muted">لا توجد صفوف</span>'}
        </div>
        <form id="gradeForm" class="row" autocomplete="off">
          <input id="gradeName" placeholder="اسم الصف، مثال: الصف الثالث الإعدادي" style="flex:1;min-width:220px;padding:9px 11px;border:1px solid var(--line);border-radius:9px">
          <button class="btn" type="submit">إضافة صف</button>
        </form>
      </div>
    </div>

    <div class="card">
      <div class="card-head">
        <div><h3>الفصول</h3><div class="sub">${U.ar(classes.length)} فصلاً · ${U.ar(App.state.students.length)} تلميذاً</div></div>
        <button class="btn btn-primary" data-action="class-add">إضافة فصل</button>
      </div>
      <div class="card-body tight">
        ${classes.length ? `<div class="table-wrap"><table class="tbl">
          <thead><tr><th>الصف</th><th>اسم الفصل</th><th class="num">السعة</th><th>الحجرة</th><th class="num">عدد التلاميذ</th><th class="num">أدوات</th></tr></thead>
          <tbody>${rows}</tbody></table></div>` : UI.emptyState('لا توجد فصول', 'أضف فصلاً لكل مجموعة تلاميذ، مثال ١/١')}
      </div>
    </div>`;
  };

  App.bindClasses = function () {
    const gf = document.getElementById('gradeForm');
    if (gf) gf.addEventListener('submit', async e => {
      e.preventDefault();
      const input = document.getElementById('gradeName');
      const name = input.value.trim();
      if (!name) return;
      const st = App.state.settings;
      st.grades = st.grades || [];
      if (st.grades.includes(name)) return UI.toast('الصف موجود بالفعل', 'warn');
      st.grades.push(name);
      await DB.setMeta('settings', st);
      App.log('إضافة صف', 'settings', 'grades', name, '', '');
      input.value = '';
      App.render();
    });
  };

  Actions['grade-del'] = async function (el) {
    const name = el.dataset.name;
    const used = App.state.classes.some(c => c.grade === name);
    if (used) return UI.toast('لا يمكن حذف صف عليه فصول', 'bad');
    const st = App.state.settings;
    st.grades = (st.grades || []).filter(g => g !== name);
    await DB.setMeta('settings', st);
    App.log('حذف صف', 'settings', 'grades', name, '', '');
    App.render();
  };

  Actions['class-add'] = () => classForm(null);
  Actions['class-edit'] = el => {
    const c = App.state.classes.find(x => x.id === el.dataset.id);
    if (c) classForm(c);
  };

  function classForm(c) {
    const st = App.state.settings;
    const grades = st.grades || [];
    if (!grades.length) return UI.toast('أضف صفاً أولاً', 'warn');
    const v = c || { name: '', grade: grades[0], capacity: 30, room: '' };
    const m = UI.modal({
      title: c ? 'تعديل فصل' : 'إضافة فصل',
      narrow: true,
      body: `
        ${UI.field('الصف', `<select id="clGrade">${UI.options(grades, v.grade)}</select>`)}
        ${UI.field('اسم الفصل', `<input id="clName" value="${U.esc(v.name)}" placeholder="مثال: ١/١">`, 'نفس الاسم المستخدم في كشوف المدرسة')}
        <div class="grid-2">
          ${UI.field('السعة', `<input id="clCap" inputmode="numeric" value="${U.ar(v.capacity || '')}">`)}
          ${UI.field('الحجرة', `<input id="clRoom" value="${U.esc(v.room || '')}">`)}
        </div>`,
      footer: `<button class="btn btn-primary" data-save>حفظ</button><button class="btn" data-cancel>إلغاء</button>`
    });
    m.foot.querySelector('[data-cancel]').addEventListener('click', () => m.close());
    m.foot.querySelector('[data-save]').addEventListener('click', async () => {
      const name = m.body.querySelector('#clName').value.trim();
      if (!name) return UI.toast('أدخل اسم الفصل', 'bad');
      const dup = App.state.classes.find(x => x.name === name && x.id !== (c && c.id));
      if (dup) return UI.toast('اسم الفصل مستخدم بالفعل', 'bad');
      const obj = {
        id: c ? c.id : U.uid('cls'),
        name,
        grade: m.body.querySelector('#clGrade').value,
        capacity: U.num(m.body.querySelector('#clCap').value),
        room: m.body.querySelector('#clRoom').value.trim(),
        updatedAt: new Date().toISOString()
      };
      await DB.put('classes', obj);
      await App.reload();
      App.log(c ? 'تعديل فصل' : 'إضافة فصل', 'classes', obj.id, obj.name, '', '');
      m.close();
      UI.toast('تم الحفظ', 'ok');
      App.render();
    });
  }

  Actions['class-del'] = async function (el) {
    const c = App.state.classes.find(x => x.id === el.dataset.id);
    if (!c) return;
    const n = App.state.students.filter(s => s.classId === c.id).length;
    if (n) return UI.toast(`لا يمكن حذف الفصل: به ${U.ar(n)} تلميذاً. انقلهم لفصل آخر أولاً.`, 'bad', 5000);
    const ok = await UI.confirm({ title: 'حذف فصل', message: `حذف الفصل ${U.esc(c.name)}؟`, danger: true, okText: 'حذف' });
    if (!ok) return;
    await App.softDelete('classes', c.id);
    await App.reload();
    App.log('حذف فصل', 'classes', c.id, c.name, '', '');
    UI.toast('تم الحذف', 'ok');
    App.render();
  };
})();
