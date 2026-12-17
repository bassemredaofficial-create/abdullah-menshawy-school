/* ================= أعضاء الكنترول =================
   قايمة أعضاء الكنترول بتتخزن جوه إعدادات البرنامج (settings.committee)
   عشان تتزامن مع باقي البيانات من غير أي جدول جديد أو SQL يدوي.
   كل الحقول اختيارية ما عدا الاسم.
*/
window.Committee = (function () {
  const ROLE_PRESETS = ['رئيس الكنترول', 'رئيس لجنة النظام والمراقبة', 'عضو كنترول', 'مراجع', 'إداري'];
  const OTHER = '__other__';

  function all() {
    const st = (App.state.settings && App.state.settings.committee) || [];
    return st.slice().sort((a, b) => (a.order || 0) - (b.order || 0));
  }

  function roleText(m) {
    if (!m) return '';
    if (m.role === OTHER) return m.customRole || 'دور آخر';
    return m.role || '';
  }

  async function persist(next, action, itemName) {
    const st = App.state.settings;
    st.committee = next.map((m, i) => Object.assign({}, m, { order: i }));
    st.updatedAt = new Date().toISOString();
    await DB.setMeta('settings', st);
    App.log(action, 'settings', 'settings', itemName || '', '', '');
    App.render();
  }

  function card() {
    const canEdit = App.can('settings');
    const rows = all();
    const body = rows.length ? rows.map((m, i) => `<tr>
      <td class="num">${U.ar(i + 1)}</td>
      <td><b>${U.esc(m.name)}</b>${m.note ? `<div class="small muted">${U.esc(m.note)}</div>` : ''}</td>
      <td>${U.esc(m.subject || '—')}</td>
      <td>${U.esc(roleText(m))}</td>
      <td class="num">${U.esc(m.phone || '—')}</td>
      <td>${m.username ? `<b class="keep-latin" style="direction:ltr;display:inline-block">${U.esc(m.username)}</b> ${UI.badge('عنده حساب', 'ok')}` : UI.badge('بدون حساب', 'mute')}</td>
      <td class="num">${canEdit ? `
        <button class="btn btn-sm btn-ghost" data-action="cm-member-up" data-id="${U.esc(m.id)}" title="لأعلى">▲</button>
        <button class="btn btn-sm btn-ghost" data-action="cm-member-down" data-id="${U.esc(m.id)}" title="لأسفل">▼</button>
        <button class="btn btn-sm" data-action="cm-member-edit" data-id="${U.esc(m.id)}">تعديل</button>
        ${m.username ? `<button class="btn btn-sm btn-ghost" data-action="cm-member-unlink" data-id="${U.esc(m.id)}">فك الحساب</button>` : ''}
        <button class="btn btn-sm btn-danger" data-action="cm-member-del" data-id="${U.esc(m.id)}">حذف</button>` : ''}</td>
    </tr>`).join('') : `<tr><td colspan="7" class="muted" style="text-align:center;padding:18px">لسه مفيش أعضاء. اضغط «+ إضافة عضو».</td></tr>`;

    return `<div class="card">
      <div class="card-head">
        <div><h3>أعضاء الكنترول</h3><div class="sub">الاسم والدور والمادة والتوقيع — كل الحقول اختيارية ما عدا الاسم</div></div>
        <div class="row" style="gap:8px">
          ${canEdit ? `<button class="btn btn-primary" data-action="cm-member-add" type="button">+ إضافة عضو</button>` : UI.badge('للعرض فقط', 'mute')}
          <button class="btn" data-action="cm-member-print" type="button">طباعة الكشف</button>
        </div>
      </div>
      <div class="card-body tight">
        <table class="tbl">
          <thead><tr><th class="num">م</th><th>الاسم</th><th>المادة</th><th>الدور</th><th class="num">الهاتف</th><th>رقم الدخول</th><th class="num">أدوات</th></tr></thead>
          <tbody>${body}</tbody>
        </table>
      </div>
    </div>`;
  }

  function form(item) {
    const isNew = !item;
    const m = UI.modal({
      title: isNew ? 'إضافة عضو كنترول' : 'تعديل عضو كنترول',
      body: `
        <div class="grid-2">
          ${UI.field('الاسم *', `<input id="cmName" value="${U.esc(item ? item.name : '')}" required>`)}
          ${UI.field('المادة (اختياري)', `<input id="cmSubject" value="${U.esc(item ? (item.subject || '') : '')}">`)}
          ${UI.field('الدور', `<select id="cmRole">${ROLE_PRESETS.map(r => `<option value="${U.esc(r)}" ${item && item.role === r ? 'selected' : ''}>${U.esc(r)}</option>`).join('')}
            <option value="${OTHER}" ${item && item.role === OTHER ? 'selected' : ''}>دور آخر (اكتبه)</option></select>`)}
          ${UI.field('الدور الآخر', `<input id="cmCustom" value="${U.esc(item ? (item.customRole || '') : '')}" placeholder="اكتب الدور" ${item && item.role === OTHER ? '' : 'disabled'}>`)}
          ${UI.field('رقم الموبايل', `<input id="cmPhone" inputmode="tel" class="keep-latin" placeholder="01xxxxxxxxx" value="${U.esc(item ? (item.phone || '') : '')}">`)}
          ${UI.field('ملاحظة (اختياري)', `<input id="cmNote" value="${U.esc(item ? (item.note || '') : '')}">`)}
        </div>
        <hr>
        <label class="row" style="gap:8px;align-items:center">
          <input type="checkbox" id="cmMakeAccount" ${item && item.username ? 'checked disabled' : ''}>
          <span>إنشاء حساب دخول للبرنامج (اختياري)</span>
        </label>
        <div id="cmAccountBox" style="display:${item && item.username ? 'block' : 'none'};margin-top:8px">
          <div class="grid-3">
            ${UI.field('رقم الدخول', `<input id="cmLogin" class="keep-latin" placeholder="رقم الموبايل" value="${U.esc(item ? (item.username || '') : '')}" ${item && item.username ? 'disabled' : ''}>`)}
            ${UI.field('كود الدخول', `<div class="row" style="gap:6px;align-items:center">
              <input id="cmPass" type="text" class="keep-latin" minlength="4" autocomplete="off" placeholder="٦ أرقام" ${item && item.username ? 'disabled' : ''} style="flex:1">
              <button type="button" class="btn btn-sm" id="cmGenCode" ${item && item.username ? 'disabled' : ''}>توليد كود</button>
            </div>`)}
            ${UI.field('الصلاحية', `<select id="cmLevel" ${item && item.username ? 'disabled' : ''}>
              ${[['viewer', 'مشاهد — قراءة فقط'], ['teacher', 'مدرس — رصد مواده'], ['control', 'رئيس الكنترول — رصد وقفل وطباعة'], ['system', 'رئيس لجنة النظام والمراقبة — رصد وقفل وطباعة'], ['admin', 'مسئول الحاسب — كل الصلاحيات']]
                .map(([v, label]) => `<option value="${v}" ${((item && item.level) || 'viewer') === v ? 'selected' : ''}>${label}</option>`).join('')}
            </select>`, 'اختار صلاحية العضو — الافتراضي «مشاهد» (قراءة فقط)')}
          </div>
          <div class="small muted" id="cmCodeHint">لو الحساب اتعمل خلاص، تعديله من شاشة المستخدمين. الكود بيستخدمه العضو أول دخول وبعد كده يقدر يغيّره من شاشة «حسابي».</div>
        </div>`,
      footer: `<button class="btn btn-primary" data-save type="button">حفظ</button><button class="btn" data-cancel type="button">إلغاء</button>`
    });

    const roleSel = m.body.querySelector('#cmRole');
    const custom = m.body.querySelector('#cmCustom');
    roleSel.addEventListener('change', () => {
      custom.disabled = roleSel.value !== OTHER;
      if (custom.disabled) custom.value = '';
    });
    const chk = m.body.querySelector('#cmMakeAccount');
    const box = m.body.querySelector('#cmAccountBox');
    chk.addEventListener('change', () => { box.style.display = chk.checked ? 'block' : 'none'; });

    /* رقم الموبايل هو رقم الدخول الافتراضي: بننسخه في خانة رقم الدخول وهي فاضية */
    const phoneEl = m.body.querySelector('#cmPhone');
    const loginEl = m.body.querySelector('#cmLogin');
    let lastAuto = '';
    const syncLogin = () => {
      if (!loginEl || loginEl.disabled) return;
      const phone = U.toLatin(phoneEl.value || '').replace(/[^0-9]/g, '');
      if (!phone) return;
      if (!loginEl.value || loginEl.value === lastAuto) {
        loginEl.value = phone;
        lastAuto = phone;
      }
    };
    if (phoneEl) {
      phoneEl.addEventListener('input', syncLogin);
      phoneEl.addEventListener('change', syncLogin);
      if (phoneEl.value) syncLogin();
    }

    /* توليد كود دخول من ٦ أرقام — رقم عشوائي آمن قدر الإمكان */
    const genBtn = m.body.querySelector('#cmGenCode');
    if (genBtn) genBtn.addEventListener('click', () => {
      let code = '';
      const buf = new Uint32Array(6);
      if (window.crypto && crypto.getRandomValues) {
        crypto.getRandomValues(buf);
        code = Array.from(buf, (n) => String(n % 10)).join('');
      } else {
        for (let i = 0; i < 6; i++) code += String(Math.floor(Math.random() * 10));
      }
      const passEl = m.body.querySelector('#cmPass');
      passEl.value = code;
      passEl.dispatchEvent(new Event('input', { bubbles: true }));
      const hint = m.body.querySelector('#cmCodeHint');
      if (hint) hint.textContent = 'الكود: ' + U.ar(code) + ' — اكتبه وابعته للعضو، مش هيتعرض تاني بعد الحفظ.';
    });

    m.foot.querySelector('[data-cancel]').addEventListener('click', () => m.close());
    m.foot.querySelector('[data-save]').addEventListener('click', async () => {
      const name = m.body.querySelector('#cmName').value.trim();
      if (!name) return UI.toast('اكتب اسم العضو', 'bad');
      const role = roleSel.value;
      const customRole = role === OTHER ? custom.value.trim() : '';
      if (role === OTHER && !customRole) return UI.toast('اكتب الدور', 'bad');

      const rec = Object.assign({}, item || {}, {
        id: (item && item.id) || ('cm' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6)),
        name,
        subject: m.body.querySelector('#cmSubject').value.trim(),
        role,
        customRole,
        phone: m.body.querySelector('#cmPhone').value.trim(),
        note: m.body.querySelector('#cmNote').value.trim()
      });

      const makeAccount = chk.checked && !(item && item.username);
      let accountNote = '';
      if (makeAccount) {
        const login = U.toLatin(m.body.querySelector('#cmLogin').value).trim();
        const pass = m.body.querySelector('#cmPass').value;
        const level = m.body.querySelector('#cmLevel').value;
        if (!login || !pass) return UI.toast('اكتب رقم الدخول والكود', 'bad');
        const clash = all().find(x => String(x.username || '').trim() === login && x.id !== rec.id);
        if (clash) return UI.toast('رقم الدخول «' + login + '» مستخدم بالفعل للعضو: ' + clash.name + ' — اختار رقم تاني.', 'bad', 6000);
        try {
          const created = await Sync.createAccount({ login, password: pass, name, role: level });
          rec.username = login;
          rec.level = level;
          rec.userId = created && created.id ? created.id : '';
        } catch (e) {
          return UI.toast('تعذر إنشاء الحساب: ' + (e.message || e), 'bad', 6000);
        }
        accountNote = ' + حساب دخول';
      }

      const next = all().filter(x => x.id !== rec.id).concat([rec]);
      if (item) next.sort((a, b) => (a.order || 0) - (b.order || 0));
      await persist(next, item ? 'تعديل عضو كنترول' : 'إضافة عضو كنترول', name);
      m.close();
      UI.toast((item ? 'تم تعديل العضو' : 'تم إضافة العضو') + accountNote, 'ok');
    });
  }

  /* كشف الطباعة */
  function printSheet() {
    const rows = all();
    if (!rows.length) return UI.toast('مفيش أعضاء لتطبعهم', 'warn');
    const st = App.state.settings || {};
    const cells = rows.map((m, i) => `<tr>
      <td>${U.ar(i + 1)}</td>
      <td class="name">${U.esc(m.name)}</td>
      <td>${U.esc(m.subject || '')}</td>
      <td>${U.esc(roleText(m))}</td>
      <td>${U.esc(m.phone || '')}</td>
      <td style="width:26%"></td>
    </tr>`).join('');
    const html = `<div class="page">
      <div class="p-head">
        <div class="p-t">${U.esc(st.administration || '')} — ${U.esc(st.schoolName || '')}</div>
        <div class="p-s">العام الدراسي ${U.esc(U.ar(st.academicYear || ''))}</div>
        <div class="p-s"><b>كشف أعضاء الكنترول</b></div>
      </div>
      <table class="p-tbl">
        <thead><tr><th style="width:6%">م</th><th>الاسم</th><th style="width:16%">المادة</th><th style="width:18%">الدور</th><th style="width:16%">الهاتف</th><th>التوقيع</th></tr></thead>
        <tbody>${cells}</tbody>
      </table>
      <div class="p-sign" style="margin-top:26px">
        <div>مدير المدرسة<br><b>${U.esc(st.principal || '')}</b></div>
        <div>رئيس الكنترول<br><b>${U.esc(st.controlHead || '')}</b></div>
        <div>مسئول الحاسب<br><b>${U.esc(st.computerOfficer || '')}</b></div>
      </div>
    </div>`;
    Print.open(html);
  }

  /* الأدوات */
  Actions['cm-member-add'] = function () { form(null); };
  Actions['cm-member-edit'] = function (el) {
    const id = el.dataset.id;
    form(all().find(x => x.id === id));
  };
  /* فك ارتباط الحساب من العضو: بيفضّي رقم الدخول والصلاحية من السجل المحلي
     عشان تقدر تحدد رقم دخول جديد. الحساب القديم على السيرفر مابيتمسحش من هنا. */
  Actions['cm-member-unlink'] = async function (el) {
    const id = el.dataset.id;
    const m = all().find(x => x.id === id);
    if (!m || !m.username) return;
    const ok = await UI.confirm({
      title: 'فك حساب الدخول',
      message: 'فك ارتباط حساب «' + m.username + '» من العضو «' + m.name + '»؟',
      detail: 'ده بيمسح رقم الدخول من سجل العضو هنا، وبعدها تقدر تحدد رقم دخول جديد. الحساب القديم بيفضل موجود على سيرفر Supabase — لازم تمسحه من لوحة Supabase (Authentication ← Users) لو مش عايزه.',
      danger: true
    });
    if (!ok) return;
    const next = all().map(x => x.id === id ? Object.assign({}, x, { username: '', userId: '' }) : x);
    await persist(next, 'فك حساب دخول عضو', m.name);
    UI.toast('اتفك الحساب — حدد رقم دخول جديد من «تعديل»', 'ok', 4000);
  };

  Actions['cm-member-del'] = async function (el) {
    const id = el.dataset.id;
    const m = all().find(x => x.id === id);
    if (!m) return;
    const ok = await UI.confirm({
      title: 'حذف عضو',
      message: 'حذف العضو «' + m.name + '» من القايمة؟',
      detail: m.username ? 'الحساب على السيرفر هيفضل موجود — امسحه من شاشة المستخدمين لو تحب.' : '',
      danger: true,
      okText: 'حذف'
    });
    if (!ok) return;
    await persist(all().filter(x => x.id !== id), 'حذف عضو كنترول', m.name);
    UI.toast('تم حذف العضو', 'ok');
  };
  Actions['cm-member-up'] = async function (el) {
    const list = all();
    const i = list.findIndex(x => x.id === el.dataset.id);
    if (i <= 0) return;
    [list[i - 1], list[i]] = [list[i], list[i - 1]];
    await persist(list, 'ترتيب أعضاء الكنترول', '');
  };
  Actions['cm-member-down'] = async function (el) {
    const list = all();
    const i = list.findIndex(x => x.id === el.dataset.id);
    if (i < 0 || i >= list.length - 1) return;
    [list[i + 1], list[i]] = [list[i], list[i + 1]];
    await persist(list, 'ترتيب أعضاء الكنترول', '');
  };
  Actions['cm-member-print'] = function () { printSheet(); };

  return { card, list: all, printSheet };
})();
