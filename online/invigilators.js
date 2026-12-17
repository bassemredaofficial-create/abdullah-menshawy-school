/* ================= المراقبون =================
   جدول المراقبين منفصل تمامًا عن أعضاء الكنترول وعن التلاميذ.
   بيتخزن في إعدادات المدرسة: settings.invigilators = [{id,name,phone,role,committeeNumber,note,order,days}]
   - committeeNumber: رقم اللجنة من خطة اللجان (١..٨) — نفس ترقيم اللجان في شاشة الجلوس واللجان.
   - days: محجوز لتوزيع «لكل يوم امتحان» لو أ. باسم طلبه — سايبه فاضي دلوقتي،
     وأي قراءة للتوزيع بتعدّي على invCommitteeOf() عشان الإضافة بعدين تبقى من غير ما نعيد بناء الشاشة.
*/
window.Screens = window.Screens || {};
window.Actions = window.Actions || {};

(function () {
  const ROLES = ['مراقب أول', 'مراقب', 'ملاحظ'];

  function list() {
    const st = App.state.settings || {};
    const arr = Array.isArray(st.invigilators) ? st.invigilators : [];
    return arr.slice().sort((a, b) => (a.order || 0) - (b.order || 0) || String(a.name).localeCompare(String(b.name), 'ar'));
  }

  /* اللجنة الفعلية للمراقب — مكان واحد عشان لو بقى فيه توزيع لكل يوم بعدين */
  function invCommitteeOf(inv) {
    return Number(inv && inv.committeeNumber) || 0;
  }

  function planNumbers() {
    const st = App.state.settings || {};
    const plan = Array.isArray(st.committeePlan) && st.committeePlan.length ? st.committeePlan : null;
    if (plan) return plan.map((p) => Number(p.number)).filter(Boolean).sort((a, b) => a - b);
    return [1, 2, 3, 4, 5, 6, 7, 8];
  }

  function committeeLabel(n) {
    const st = App.state.settings || {};
    const plan = (Array.isArray(st.committeePlan) ? st.committeePlan : []).find((p) => Number(p.number) === Number(n));
    const gender = plan ? (plan.gender === 'بنين' ? 'بنين' : plan.gender === 'بنات' ? 'بنات' : '') : '';
    return gender ? `لجنة ${U.ar(n)} — ${gender}` : `لجنة ${U.ar(n)}`;
  }

  function invRows(q) {
    const term = String(q || '').trim();
    const fC = (document.getElementById('invFilterCommittee') || {}).value || '';
    const fR = (document.getElementById('invFilterRole') || {}).value || '';
    return list().filter((inv) => {
      if (fC === 'none' ? invCommitteeOf(inv) !== 0 : (fC && invCommitteeOf(inv) !== Number(fC))) return false;
      if (fR && inv.role !== fR) return false;
      if (!term) return true;
      const hay = [inv.name, inv.phone, inv.note, inv.role].join(' ');
      return U.toLatin(hay).indexOf(U.toLatin(term)) >= 0 || hay.indexOf(term) >= 0;
    });
  }

  function tableRows(rows) {
    if (!rows.length) return `<tr><td colspan="7" class="muted" style="text-align:center;padding:18px">مفيش مراقبين مطابقين.</td></tr>`;
    return rows.map((inv, i) => {
      const n = invCommitteeOf(inv);
      return `<tr>
        <td class="num">${U.ar(i + 1)}</td>
        <td><b>${U.esc(inv.name)}</b></td>
        <td>${U.esc(inv.role || '—')}</td>
        <td class="num keep-latin" style="direction:ltr">${U.esc(inv.phone || '—')}</td>
        <td>${n ? U.esc(committeeLabel(n)) : UI.badge('بدون لجنة', 'warn')}</td>
        <td class="small muted">${U.esc(inv.note || '—')}</td>
        <td class="num">${App.can('edit') ? `
          <button class="btn btn-sm" data-action="inv-edit" data-id="${U.esc(inv.id)}">تعديل</button>
          <button class="btn btn-sm btn-danger" data-action="inv-del" data-id="${U.esc(inv.id)}">حذف</button>` : ''}</td>
      </tr>`;
    }).join('');
  }

  App.filterInvigilators = function () {
    const tb = document.querySelector('#invTable tbody');
    if (tb) tb.innerHTML = tableRows(invRows((document.getElementById('invSearch') || {}).value || ''));
  };

  Screens.invigilators = function () {
    const all = list();
    const numbers = planNumbers();
    const noCommittee = all.filter((x) => !invCommitteeOf(x)).length;
    const perCommittee = numbers.map((n) => all.filter((x) => invCommitteeOf(x) === n).length);

    const summary = numbers.map((n, i) => `<tr>
      <td>${U.esc(committeeLabel(n))}</td>
      <td class="num">${U.ar(perCommittee[i])}</td>
      <td class="num">
        <button class="btn btn-sm" data-action="inv-print" data-n="${n}">كشف اللجنة</button>
        <button class="btn btn-sm btn-ghost" data-action="inv-excel" data-n="${n}">Excel</button>
      </td>
    </tr>`).join('');

    return `
    <div class="stats">
      ${UI.stat('إجمالي المراقبين', U.ar(all.length), 'جدول مستقل عن أعضاء الكنترول والتلاميذ')}
      ${UI.stat('موزّعين على لجان', U.ar(all.length - noCommittee), `${U.ar(numbers.length)} لجنة`)}
      ${UI.stat('بدون لجنة', U.ar(noCommittee), noCommittee ? 'محتاجين توزيع' : 'الكل موزّع', noCommittee ? 'warn' : 'ok')}
      ${UI.stat('مراقب أول', U.ar(all.filter((x) => x.role === 'مراقب أول').length), 'باقي الصفات في الجدول')}
    </div>

    <div class="card">
      <div class="card-head">
        <div><h3>المراقبون</h3><div class="sub">أسماء المراقبين وبياناتهم وتوزيعهم على لجان الكنترول (١–${U.ar(numbers.length)})</div></div>
        <div class="row" style="gap:8px">
          ${App.can('edit') ? `<button class="btn btn-primary" data-action="inv-add" type="button">+ إضافة مراقب</button>` : UI.badge('للعرض فقط', 'mute')}
        </div>
      </div>
      <div class="card-body">
        <div class="toolbar" style="margin-bottom:10px;gap:8px">
          <input id="invSearch" placeholder="بحث بالاسم أو الموبايل أو الملاحظة" style="min-width:240px" oninput="App.filterInvigilators()">
          <select id="invFilterCommittee" onchange="App.filterInvigilators()">
            <option value="">كل اللجان</option>
            ${numbers.map((n) => `<option value="${n}">${U.esc(committeeLabel(n))}</option>`).join('')}
            <option value="none">بدون لجنة</option>
          </select>
          <select id="invFilterRole" onchange="App.filterInvigilators()">
            <option value="">كل الصفات</option>
            ${ROLES.map((r) => `<option value="${U.esc(r)}">${U.esc(r)}</option>`).join('')}
          </select>
        </div>
        <div class="table-wrap">
          <table class="tbl" id="invTable">
            <thead><tr>
              <th class="num">م</th><th>الاسم</th><th>الصفة</th><th class="num">الموبايل</th>
              <th>اللجنة</th><th>ملاحظة</th><th class="num">أدوات</th>
            </tr></thead>
            <tbody>${tableRows(invRows(''))}</tbody>
          </table>
        </div>
      </div>
    </div>

    <div class="card">
      <div class="card-head"><div><h3>ملخّص التوزيع على اللجان</h3><div class="sub">كشف كل لجنة جاهز للطباعة أو التصدير</div></div></div>
      <div class="card-body tight">
        <div class="table-wrap">
          <table class="tbl">
            <thead><tr><th>اللجنة</th><th class="num">عدد المراقبين</th><th class="num">أدوات</th></tr></thead>
            <tbody>${summary}
              <tr><td><b>بدون لجنة</b></td><td class="num"><b>${U.ar(noCommittee)}</b></td><td class="num">—</td></tr>
            </tbody>
            <tfoot><tr><td>الإجمالي</td><td class="num">${U.ar(all.length)}</td><td class="num">—</td></tr></tfoot>
          </table>
        </div>
      </div>
    </div>`;
  };

  /* ------------ إضافة/تعديل ------------ */
  function form(item) {
    const numbers = planNumbers();
    const isNew = !item;
    const m = UI.modal({
      title: isNew ? 'إضافة مراقب' : 'تعديل مراقب',
      body: `
        <div class="grid-2">
          ${UI.field('الاسم *', `<input id="invName" value="${U.esc(item ? item.name : '')}" required>`)}
          ${UI.field('رقم الموبايل', `<input id="invPhone" class="keep-latin" inputmode="tel" placeholder="01xxxxxxxxx" value="${U.esc(item ? (item.phone || '') : '')}">`)}
          ${UI.field('الصفة', `<select id="invRole">${ROLES.map((r) => `<option value="${U.esc(r)}" ${item && item.role === r ? 'selected' : ''}>${U.esc(r)}</option>`).join('')}</select>`)}
          ${UI.field('اللجنة', `<select id="invCommittee">
            <option value="">بدون لجنة</option>
            ${numbers.map((n) => `<option value="${n}" ${item && Number(item.committeeNumber) === n ? 'selected' : ''}>${U.esc(committeeLabel(n))}</option>`).join('')}
          </select>`)}
        </div>
        ${UI.field('ملاحظة (اختياري)', `<input id="invNote" value="${U.esc(item ? (item.note || '') : '')}">`)}`,
      footer: `<button class="btn btn-primary" data-save type="button">حفظ</button><button class="btn" data-cancel type="button">إلغاء</button>`
    });
    m.foot.querySelector('[data-cancel]').addEventListener('click', () => m.close());
    m.foot.querySelector('[data-save]').addEventListener('click', async () => {
      const name = m.body.querySelector('#invName').value.trim();
      if (!name) return UI.toast('اكتب اسم المراقب', 'bad');
      const rec = Object.assign({}, item || {}, {
        id: (item && item.id) || ('inv' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6)),
        name,
        phone: U.toLatin(m.body.querySelector('#invPhone').value).trim(),
        role: m.body.querySelector('#invRole').value,
        committeeNumber: Number(m.body.querySelector('#invCommittee').value) || 0,
        note: m.body.querySelector('#invNote').value.trim()
      });
      if (!Array.isArray(rec.days)) rec.days = {};
      const next = list().filter((x) => x.id !== rec.id).concat([rec]);
      await persist(next, item ? 'تعديل مراقب' : 'إضافة مراقب', name);
      m.close();
      UI.toast(item ? 'تم تعديل المراقب' : 'تمت إضافة المراقب', 'ok');
    });
  }

  async function persist(next, action, itemName) {
    const st = App.state.settings;
    st.invigilators = next.map((x, i) => Object.assign({}, x, { order: i }));
    st.updatedAt = new Date().toISOString();
    await DB.setMeta('settings', st);
    App.log(action, 'settings', 'invigilators', itemName || '', '', '');
    App.render();
  }

  Actions['inv-add'] = function () { if (!App.can('edit')) return UI.toast('غير مسموح لك بالتعديل', 'bad'); form(null); };
  Actions['inv-edit'] = function (el) {
    if (!App.can('edit')) return UI.toast('غير مسموح لك بالتعديل', 'bad');
    const inv = list().find((x) => x.id === el.dataset.id);
    if (inv) form(inv);
  };
  Actions['inv-del'] = async function (el) {
    if (!App.can('edit')) return UI.toast('غير مسموح لك بالتعديل', 'bad');
    const inv = list().find((x) => x.id === el.dataset.id);
    if (!inv) return;
    const ok = await UI.confirm({ title: 'حذف مراقب', message: 'حذف «' + inv.name + '» من جدول المراقبين؟', danger: true });
    if (!ok) return;
    await persist(list().filter((x) => x.id !== inv.id), 'حذف مراقب', inv.name);
    UI.toast('تم حذف المراقب', 'ok');
  };

  Actions['inv-print'] = function (el) {
    const n = Number(el.dataset.n);
    const rows = list().filter((x) => invCommitteeOf(x) === n);
    Print.open(Print.invigilatorsSheetPage(n, rows, { label: committeeLabel(n) }));
  };

  Actions['inv-excel'] = function (el) {
    const n = Number(el.dataset.n);
    const rows = list().filter((x) => invCommitteeOf(x) === n);
    const st = App.state.settings || {};
    const esc = (v) => String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;');
    const th = ['م', 'الاسم', 'الصفة', 'الموبايل', 'اللجنة', 'ملاحظة'].map((h) => `<th style="border:1px solid #000;background:#e8e8e8">${esc(h)}</th>`).join('');
    const tr = rows.map((x, i) => `<tr>
      <td style="border:1px solid #000;text-align:center">${i + 1}</td>
      <td style="border:1px solid #000">${esc(x.name)}</td>
      <td style="border:1px solid #000;text-align:center">${esc(x.role || '')}</td>
      <td style="border:1px solid #000;text-align:center">${esc(x.phone || '')}</td>
      <td style="border:1px solid #000;text-align:center">${esc(committeeLabel(n))}</td>
      <td style="border:1px solid #000">${esc(x.note || '')}</td>
    </tr>`).join('');
    const html = `<html dir="rtl"><head><meta charset="utf-8"></head><body>
      <table cellspacing="0" cellpadding="4" style="font-family:Arial;font-size:10pt">
        <tr><td colspan="6" style="text-align:center;font-size:13pt;font-weight:bold">كشف مراقبي ${esc(committeeLabel(n))}</td></tr>
        <tr><td colspan="6" style="text-align:center">${esc(st.schoolName || '')} — العام الدراسي ${esc(U.toLatin(st.academicYear || ''))}</td></tr>
        <tr>${th}</tr>${tr}
      </table></body></html>`;
    const blob = new Blob(['\ufeff' + html], { type: 'application/vnd.ms-excel;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'كشف مراقبي لجنة ' + n + '.xls';
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
    UI.toast('تم تصدير كشف المراقبين', 'ok');
  };

  App.bindInvigilators = function () {};
})();
