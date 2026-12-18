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

  /* أيام الامتحانات الفعلية من الجدول الامتحاني */
  function examDates() {
    const map = {};
    (App.state.schedule || []).forEach((r) => {
      if (!r.date) return;
      if (!map[r.date]) map[r.date] = { date: r.date, day: r.day || '' };
    });
    return Object.keys(map).sort().map((d) => map[d]);
  }

  function dayKeys(days) {
    return Object.keys(days || {}).filter((k) => days[k]);
  }

  /* المعلم اللي أيامه مش محددة = موجود كل الأيام (افتراضي، عشان التوزيع القديم ما يتكسرش) */
  function availableOn(person, date) {
    const keys = dayKeys(person && person.days);
    if (!keys.length) return true;
    if (!date) return true;
    return keys.indexOf(date) >= 0;
  }

  function daysLabel(person) {
    const keys = dayKeys(person && person.days).sort();
    if (!keys.length) return 'كل الأيام';
    return keys.map((d) => U.fmtDateShort(d)).join('، ');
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
    if (!rows.length) return `<tr><td colspan="8" class="muted" style="text-align:center;padding:18px">مفيش مراقبين مطابقين.</td></tr>`;
    return rows.map((inv, i) => {
      const n = invCommitteeOf(inv);
      return `<tr>
        <td class="num">${U.ar(i + 1)}</td>
        <td><b>${U.esc(inv.name)}</b></td>
        <td>${U.esc(inv.role || '—')}</td>
        <td class="num keep-latin" style="direction:ltr">${U.esc(inv.phone || '—')}</td>
        <td>${n ? U.esc(committeeLabel(n)) : UI.badge('بدون لجنة', 'warn')}</td>
        <td class="small muted">${U.esc(inv.note || '—')}</td>
        <td class="small">${U.esc(daysLabel(inv))}</td>
        <td class="num">
          <button class="btn btn-sm" data-action="inv-card-print" data-id="${U.esc(inv.id)}">جدوله</button>
          <button class="btn btn-sm btn-ghost" data-action="inv-card-excel" data-id="${U.esc(inv.id)}">Excel</button>
          ${App.can('edit') ? `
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
              <th>اللجنة</th><th>ملاحظة</th><th>أيام الحضور</th><th class="num">أدوات</th>
            </tr></thead>
            <tbody>${tableRows(invRows(''))}</tbody>
          </table>
        </div>
      </div>
    </div>

    ${examCard()}

    <div class="card">
      <div class="card-head"><div><h3>ملخّص اللجان الأساسية</h3><div class="sub">كشف كل لجنة جاهز للطباعة أو التصدير</div></div></div>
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
          ${UI.field('الاسم * (اكتبه أو اختاره من المصححين)', `<input id="invName" list="invNameList" value="${U.esc(item ? item.name : '')}" required>
            <datalist id="invNameList">${(App.state.settings.correctors || []).map((c) => `<option value="${U.esc(c.name)}"></option>`).join('')}</datalist>`)}
          ${UI.field('رقم الموبايل', `<input id="invPhone" class="keep-latin" inputmode="tel" placeholder="01xxxxxxxxx" value="${U.esc(item ? (item.phone || '') : '')}">`)}
          ${UI.field('الصفة', `<select id="invRole">${ROLES.map((r) => `<option value="${U.esc(r)}" ${item && item.role === r ? 'selected' : ''}>${U.esc(r)}</option>`).join('')}</select>`)}
          ${UI.field('اللجنة الأساسية (اختياري)', `<select id="invCommittee">
            <option value="">بدون لجنة</option>
            ${numbers.map((n) => `<option value="${n}" ${item && Number(item.committeeNumber) === n ? 'selected' : ''}>${U.esc(committeeLabel(n))}</option>`).join('')}
          </select>`)}
        </div>
        ${UI.field('ملاحظة (اختياري)', `<input id="invNote" value="${U.esc(item ? (item.note || '') : '')}">`)}
        <div style="margin-top:8px">
          <div class="small muted" style="margin-bottom:6px">أيام الحضور (من الجدول الامتحاني) — سايبها فاضية = موجود كل الأيام</div>
          <div class="row" style="gap:10px;flex-wrap:wrap">
            ${examDates().map((d) => `<label class="row" style="gap:4px;align-items:center">
              <input type="checkbox" class="inv-day" value="${U.esc(d.date)}" ${item && dayKeys(item.days).indexOf(d.date) >= 0 ? 'checked' : ''}>
              <span class="small">${U.esc(d.day)} ${U.fmtDateShort(d.date)}</span>
            </label>`).join('') || '<span class="small muted">مفيش جدول امتحاني بعد</span>'}
          </div>
          <button class="btn btn-sm" type="button" data-all-days style="margin-top:6px">كل الأيام</button>
        </div>`,
      footer: `<button class="btn btn-primary" data-save type="button">حفظ</button><button class="btn" data-cancel type="button">إلغاء</button>`
    });
    const nameEl = m.body.querySelector('#invName');
    if (nameEl) nameEl.addEventListener('change', () => {
      const nm = nameEl.value.trim();
      const src = (App.state.settings.correctors || []).find((c) => String(c.name).trim() === nm);
      if (!src) return;
      const ph = m.body.querySelector('#invPhone');
      if (ph && !ph.value.trim() && src.phone) ph.value = src.phone;
      const nt = m.body.querySelector('#invNote');
      if (nt && !nt.value.trim() && src.job) nt.value = src.job;
      if (src.days && Object.keys(src.days).length) {
        m.body.querySelectorAll('.inv-day').forEach((x) => { if (src.days[x.value]) x.checked = true; });
      }
      UI.toast('اتملأت بياناته من قايمة المصححين — عدّلها لو محتاج', 'ok');
    });
    const allDaysBtn = m.body.querySelector('[data-all-days]');
    if (allDaysBtn) allDaysBtn.addEventListener('click', () => {
      const boxes = [...m.body.querySelectorAll('.inv-day')];
      const allOn = boxes.every((b) => b.checked);
      boxes.forEach((b) => { b.checked = !allOn; });
    });
    m.foot.querySelector('[data-cancel]').addEventListener('click', () => m.close());
    m.foot.querySelector('[data-save]').addEventListener('click', async () => {
      const name = m.body.querySelector('#invName').value.trim();
      if (!name) return UI.toast('اكتب اسم المراقب', 'bad');
      const dup = list().find((x) => String(x.name).trim() === name && x.id !== (item && item.id));
      if (dup) return UI.toast('الاسم ده موجود بالفعل في المراقبين — عدّله بدل ما تضيفه مرتين', 'bad', 6000);
      const rec = Object.assign({}, item || {}, {
        id: (item && item.id) || ('inv' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6)),
        name,
        phone: U.toLatin(m.body.querySelector('#invPhone').value).trim(),
        role: m.body.querySelector('#invRole').value,
        committeeNumber: Number(m.body.querySelector('#invCommittee').value) || 0,
        note: m.body.querySelector('#invNote').value.trim(),
        days: (() => {
          const out = {};
          [...m.body.querySelectorAll('.inv-day:checked')].forEach((x) => { out[x.value] = true; });
          return out;
        })()
      });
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
  App.examDates = examDates;
  App.personAvailableOn = availableOn;
  App.daysLabel = daysLabel;

  /* ---------------- توزيع المراقبين على الامتحانات ----------------
     كل امتحان = سجل في «الجدول الامتحاني» (المادة + التاريخ + من/إلى).
     التوزيع بيتخزن في settings.invDuty = { [examId]: { "1": [invId, invId], ... } }
     لجنة واحدة تقبل أكتر من مراقب، وممنوع نفس المراقب في لجنتين في نفس الامتحان. */

  function exams() {
    const list = (App.state.schedule || []).slice();
    const subjName = (id) => {
      const s = (App.state.subjects || []).find((x) => x.id === id);
      return s ? s.name : '—';
    };
    return list
      .map((r) => Object.assign({}, r, { subjectName: subjName(r.subjectId) }))
      .sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')) || String(a.from || '').localeCompare(String(b.from || '')));
  }

  function examLabel(e) {
    if (!e) return '';
    const d = e.date ? U.fmtDateShort(e.date) : (e.day || '');
    const t = [e.from, e.to].filter(Boolean).join(' – ');
    return `${e.subjectName || 'امتحان'} — ${d}${t ? ' — ' + t : ''}`;
  }

  function dutyAll() {
    const st = App.state.settings || {};
    if (!st.invDuty || typeof st.invDuty !== 'object') st.invDuty = {};
    return st.invDuty;
  }

  function dutyOf(examId) {
    const d = dutyAll();
    if (!d[examId] || typeof d[examId] !== 'object') d[examId] = {};
    return d[examId];
  }

  function currentExamId() {
    const ex = exams();
    const sel = document.getElementById('invExam');
    if (sel && sel.value) return sel.value;
    return App.invExamId || (ex[0] && ex[0].id) || '';
  }

  function assignedElsewhere(examId, committeeNumber) {
    const map = dutyOf(examId);
    const out = {};
    Object.keys(map).forEach((n) => {
      if (Number(n) === Number(committeeNumber)) return;
      (map[n] || []).forEach((id) => { out[id] = Number(n); });
    });
    return out;
  }

  function examCard() {
    const ex = exams();
    if (!ex.length) {
      return `<div class="card"><div class="card-head"><div><h3>توزيع المراقبين على الامتحانات</h3><div class="sub">محتاج الجدول الامتحاني الأول</div></div></div>
        <div class="card-body"><div class="alert alert-info">الجدول الامتحاني فاضي. أضف مواعيد المواد من شاشة «الجدول الامتحاني» وبعدها توزّع المراقبين على كل امتحان.</div></div></div>`;
    }
    const examId = currentExamId();
    const exam = ex.find((e) => e.id === examId) || ex[0];
    const map = dutyOf(exam.id);
    const all = list();
    const byId = {};
    all.forEach((i) => { byId[i.id] = i; });
    const numbers = planNumbers();
    const used = {};
    Object.keys(map).forEach((n) => (map[n] || []).forEach((id) => { used[id] = true; }));

    const rows = numbers.map((n) => {
      const ids = (map[n] || []).filter((id) => byId[id]);
      const names = ids.map((id) => `<span class="badge badge-ok" style="margin:2px">${U.esc(byId[id].name)}
        ${App.can('edit') ? `<a href="#" data-action="inv-unassign" data-n="${n}" data-id="${U.esc(id)}" style="text-decoration:none;color:inherit">✕</a>` : ''}</span>`).join(' ') || UI.badge('من غير مراقب', 'warn');
      return `<tr>
        <td>${U.esc(committeeLabel(n))}</td>
        <td>${names}</td>
        <td class="num">${U.ar(ids.length)}</td>
        <td class="num">${App.can('edit') ? `<button class="btn btn-sm" data-action="inv-assign" data-n="${n}">+ مراقب</button>` : ''}</td>
      </tr>`;
    }).join('');

    const empty = numbers.filter((n) => !(map[n] || []).length);
    const unassigned = all.filter((i) => !used[i.id]);

    return `<div class="card">
      <div class="card-head">
        <div><h3>توزيع المراقبين على الامتحانات</h3><div class="sub">كل امتحان له توزيعه — واللجنة تقبل أكتر من مراقب</div></div>
        <div class="row" style="gap:8px">
          ${App.can('edit') ? `<button class="btn" data-action="inv-copy-prev" type="button">انسخ توزيع الامتحان السابق</button>` : ''}
          <button class="btn btn-sm" data-action="inv-exam-print" type="button">كشف المراقبين</button>
          <button class="btn btn-sm btn-ghost" data-action="inv-exam-excel" type="button">Excel</button>
        </div>
      </div>
      <div class="card-body">
        <div class="toolbar" style="margin-bottom:10px">
          <label class="inline-field"><span>الامتحان</span>
            <select id="invExam" onchange="App.render()">
              ${ex.map((e) => `<option value="${U.esc(e.id)}" ${e.id === exam.id ? 'selected' : ''}>${U.esc(examLabel(e))}</option>`).join('')}
            </select>
          </label>
          <span class="spacer"></span>
          <span class="pill-count">متوزّع: ${U.ar(Object.keys(used).length)} · من غير توزيع: ${U.ar(unassigned.length)}</span>
        </div>
        ${empty.length ? `<div class="alert alert-warn">${U.ar(empty.length)} لجنة من غير مراقب في الامتحان ده: ${empty.map((n) => U.ar(n)).join('، ')}</div>` : `<div class="alert alert-ok">كل اللجان عليها مراقبين في الامتحان ده.</div>`}
        <div class="table-wrap">
          <table class="tbl">
            <thead><tr><th>اللجنة</th><th>المراقبون</th><th class="num">العدد</th><th class="num">أدوات</th></tr></thead>
            <tbody>${rows}</tbody>
          </table>
        </div>
        ${unassigned.length ? `<div class="small muted" style="margin-top:8px">من غير توزيع في الامتحان ده: ${unassigned.map((i) => U.esc(i.name)).join('، ')}</div>` : ''}
      </div>
    </div>`;
  }

  App.invExamCard = examCard;

  Actions['inv-assign'] = function (el) {
    if (!App.can('edit')) return UI.toast('غير مسموح لك بالتعديل', 'bad');
    const n = Number(el.dataset.n);
    const examId = currentExamId();
    const busy = assignedElsewhere(examId, n);
    const map = dutyOf(examId);
    const cur = map[n] || [];
    const examObj = exams().find((e) => e.id === examId) || {};
    const examDay = examObj.date || '';
    const options = list().filter((i) => !busy[i.id] && !cur.includes(i.id) && availableOn(i, examDay));
    if (!options.length) return UI.toast('مفيش مراقبين متاحين للجنة دي في اليوم ده (الباقي متوزعين على لجان تانية أو أيام حضورهم مش بتشمل اليوم)', 'warn', 6000);
    const m = UI.modal({
      title: 'إضافة مراقب — ' + committeeLabel(n),
      body: `<div class="small muted" style="margin-bottom:8px">المراقب اللي متوزّع على لجنة تانية في نفس الامتحان مش بيظهر هنا.</div>
        <div style="max-height:320px;overflow:auto">
        ${options.map((i) => {
          const cm = (App.state.committees || []).find((x) => Number(x.number) === Number(n));
          const ids = cm ? (App.state.students || []).filter((st) => st.committeeId === cm.id).map((st) => st.id) : [];
          const all = (App.conflicts && ids.length) ? App.conflicts.clashes({ invigilatorId: i.id, name: i.name, kind: 'monitor', studentIds: ids }) : [];
          const blocked = all.filter((h) => !h.general).length;
          const general = all.filter((h) => h.general).length;
          return `<label class="row" style="gap:8px;align-items:center;padding:4px 0">
          <input type="checkbox" class="inv-pick" value="${U.esc(i.id)}" ${blocked ? 'disabled' : ''}>
          <span>${U.esc(i.name)} <span class="small muted">— ${U.esc(i.role || '')}${i.phone ? ' · ' + U.esc(i.phone) : ''}</span></span>
          ${blocked ? UI.badge('عنده قريب في اللجنة — ممنوع', 'bad') : ''}
          ${(!blocked && general) ? UI.badge('مانع عام (بدون طالب محدد) — تنبيه', 'warn') : ''}
        </label>`;
        }).join('')}
        </div>`,
      footer: `<button class="btn btn-primary" data-save type="button">إضافة</button><button class="btn" data-cancel type="button">إلغاء</button>`
    });
    m.foot.querySelector('[data-cancel]').addEventListener('click', () => m.close());
    m.foot.querySelector('[data-save]').addEventListener('click', async () => {
      const picked = [...m.body.querySelectorAll('.inv-pick:checked')].map((x) => x.value);
      if (!picked.length) return UI.toast('اختار مراقب واحد على الأقل', 'warn');
      /* الموانع: ممنوع مراقب على لجنة فيها قريبه */
      const committee = (App.state.committees || []).find((cm) => Number(cm.number) === Number(n));
      const inCommittee = committee ? (App.state.students || []).filter((st) => st.committeeId === committee.id) : [];
      if (App.conflicts && inCommittee.length) {
        const studentIds = inCommittee.map((st) => st.id);
        const bad = [];
        const warn = [];
        picked.forEach((id) => {
          const inv = list().find((x) => x.id === id);
          if (!inv) return;
          const hits = App.conflicts.clashes({ invigilatorId: id, name: inv.name, kind: 'monitor', studentIds });
          const spec = hits.filter((h) => !h.general);
          if (spec.length) bad.push({ inv, hits: spec });
          else if (hits.some((h) => h.general)) warn.push(inv);
        });
        if (bad.length) {
          const msg = bad.map((b) => `${b.inv.name}: ${b.hits.map((h) => App.conflicts.describeClash(h)).join('، ')}`).join(' | ');
          UI.toast('مانع: ' + msg, 'bad', 9000);
          return;
        }
        if (warn.length) {
          const ok = await UI.confirm({
            title: 'تنبيه مانع عام',
            message: warn.map((w) => w.name).join('، ') + ' — عندهم مانع مسجّل بدون طالب محدد (مانع عام). تحب تكمل التوزيع؟',
            okText: 'أكمل', danger: false
          });
          if (!ok) return;
        }
      }
      const duty = dutyAll();
      if (!duty[examId]) duty[examId] = {};
      duty[examId][n] = (duty[examId][n] || []).concat(picked);
      await saveDuty('توزيع مراقبين — ' + committeeLabel(n));
      m.close();
      UI.toast('تم توزيع ' + U.ar(picked.length) + ' مراقب على ' + committeeLabel(n), 'ok');
    });
  };

  Actions['inv-unassign'] = async function (el) {
    if (!App.can('edit')) return UI.toast('غير مسموح لك بالتعديل', 'bad');
    const n = Number(el.dataset.n);
    const id = el.dataset.id;
    const examId = currentExamId();
    const duty = dutyAll();
    if (duty[examId] && duty[examId][n]) {
      duty[examId][n] = duty[examId][n].filter((x) => x !== id);
    }
    await saveDuty('إلغاء توزيع مراقب — ' + committeeLabel(n));
    UI.toast('اتشال من اللجنة', 'ok');
  };

  Actions['inv-copy-prev'] = async function () {
    if (!App.can('edit')) return UI.toast('غير مسموح لك بالتعديل', 'bad');
    const ex = exams();
    const examId = currentExamId();
    const idx = ex.findIndex((e) => e.id === examId);
    if (idx <= 0) return UI.toast('مفيش امتحان سابق في الجدول', 'warn');
    const prev = ex[idx - 1];
    const duty = dutyAll();
    const src = duty[prev.id] || {};
    if (!Object.keys(src).length) return UI.toast('الامتحان السابق نفسه من غير توزيع', 'warn');
    const ok = await UI.confirm({
      title: 'نسخ توزيع الامتحان السابق',
      message: 'هيتنسخ توزيع «' + examLabel(prev) + '» على «' + examLabel(ex[idx]) + '».',
      detail: 'التوزيع الحالي للامتحان ده هيتستبدل. تقدر تعدّل بعده.'
    });
    if (!ok) return;
    duty[examId] = JSON.parse(JSON.stringify(src));
    await saveDuty('نسخ توزيع مراقبين');
    UI.toast('اتنسخ توزيع الامتحان السابق', 'ok');
  };

  async function saveDuty(action) {
    const st = App.state.settings;
    st.updatedAt = new Date().toISOString();
    await DB.setMeta('settings', st);
    App.log(action, 'settings', 'invDuty', currentExamId(), '', '');
    App.render();
  }

  /* كشوف الامتحان */
  Actions['inv-exam-print'] = function () {
    const examId = currentExamId();
    const exam = exams().find((e) => e.id === examId);
    if (!exam) return UI.toast('اختار امتحان', 'warn');
    const map = dutyOf(exam.id);
    const byId = {};
    list().forEach((i) => { byId[i.id] = i; });
    const data = planNumbers().map((n) => ({
      number: n,
      label: committeeLabel(n),
      names: (map[n] || []).map((id) => (byId[id] ? byId[id].name : '')).filter(Boolean)
    }));
    Print.open(Print.invigilatorsExamPage(exam, data, { label: examLabel(exam) }));
  };

  Actions['inv-exam-excel'] = function () {
    const examId = currentExamId();
    const exam = exams().find((e) => e.id === examId);
    if (!exam) return UI.toast('اختار امتحان', 'warn');
    const map = dutyOf(exam.id);
    const byId = {};
    list().forEach((i) => { byId[i.id] = i; });
    const esc = (v) => String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;');
    const th = ['اللجنة', 'المراقبون', 'العدد'].map((h) => `<th style="border:1px solid #000;background:#e8e8e8">${esc(h)}</th>`).join('');
    const tr = planNumbers().map((n) => {
      const names = (map[n] || []).map((id) => (byId[id] ? byId[id].name : '')).filter(Boolean);
      return `<tr><td style="border:1px solid #000">${esc(committeeLabel(n))}</td><td style="border:1px solid #000">${esc(names.join('، '))}</td><td style="border:1px solid #000;text-align:center">${names.length}</td></tr>`;
    }).join('');
    const html = `<html dir="rtl"><head><meta charset="utf-8"></head><body>
      <table cellspacing="0" cellpadding="4" style="font-family:Arial;font-size:10pt">
        <tr><td colspan="3" style="text-align:center;font-size:13pt;font-weight:bold">مراقبو امتحان ${esc(exam.subjectName || '')} — ${esc(exam.date || exam.day || '')}</td></tr>
        <tr>${th}</tr>${tr}
      </table></body></html>`;
    exportXls(html, 'مراقبو امتحان ' + (exam.subjectName || ''));
  };

  Actions['inv-card-print'] = function (el) {
    const inv = list().find((x) => x.id === el.dataset.id);
    if (!inv) return;
    Print.open(Print.invigilatorCardPage(inv, invSchedule(inv.id), { label: inv.role || '' }));
  };

  Actions['inv-card-excel'] = function (el) {
    const inv = list().find((x) => x.id === el.dataset.id);
    if (!inv) return;
    const rows = invSchedule(inv.id);
    const esc = (v) => String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;');
    const th = ['التاريخ', 'اليوم', 'المادة', 'من', 'إلى', 'اللجنة'].map((h) => `<th style="border:1px solid #000;background:#e8e8e8">${esc(h)}</th>`).join('');
    const tr = rows.map((r) => `<tr>
      <td style="border:1px solid #000;text-align:center">${esc(r.date || '')}</td>
      <td style="border:1px solid #000;text-align:center">${esc(r.day || '')}</td>
      <td style="border:1px solid #000">${esc(r.subjectName || '')}</td>
      <td style="border:1px solid #000;text-align:center">${esc(r.from || '')}</td>
      <td style="border:1px solid #000;text-align:center">${esc(r.to || '')}</td>
      <td style="border:1px solid #000;text-align:center">${esc(r.committee || '')}</td>
    </tr>`).join('');
    const html = `<html dir="rtl"><head><meta charset="utf-8"></head><body>
      <table cellspacing="0" cellpadding="4" style="font-family:Arial;font-size:10pt">
        <tr><td colspan="6" style="text-align:center;font-size:13pt;font-weight:bold">جدول مراقبة: ${esc(inv.name)}</td></tr>
        <tr>${th}</tr>${tr}
      </table></body></html>`;
    exportXls(html, 'جدول مراقبة ' + inv.name);
  };

  function exportXls(html, name) {
    const blob = new Blob(['\ufeff' + html], { type: 'application/vnd.ms-excel;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name + '.xls';
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
    UI.toast('تم التصدير', 'ok');
  }

  /* جدول مراقبة مراقب واحد في كل الامتحانات */
  function invSchedule(invId) {
    const duty = dutyAll();
    const out = [];
    exams().forEach((e) => {
      const map = duty[e.id] || {};
      Object.keys(map).forEach((n) => {
        if ((map[n] || []).includes(invId)) {
          out.push({ date: e.date, day: e.day, subjectName: e.subjectName, from: e.from, to: e.to, committee: committeeLabel(Number(n)) });
        }
      });
    });
    return out;
  }
  App.invSchedule = invSchedule;
})();
