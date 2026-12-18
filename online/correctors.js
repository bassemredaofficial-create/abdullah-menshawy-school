/* ================= المصححون =================
   جدول المصححين منفصل تمامًا عن المراقبين وأعضاء الكنترول والتلاميذ.
   بيتخزن في إعدادات المدرسة: settings.correctors = [{id,name,phone,note,order,assignments:[...]}]
   - assignments: [{id, subjectId, grade, type}]
       subjectId: من «المواد والنهايات»
       grade: من صفوف البرنامج (settings.grades)
       type: تصحيح أول / تصحيح ثاني / رصد
   المصحح الواحد ممكن يكون له أكتر من إسناد (مادة + صف + نوع عمل).
   كل قراءة للإسنادات بتعدّي على corAssignments() عشان أي إضافة بعدين تبقى من مكان واحد.
*/
window.Screens = window.Screens || {};
window.Actions = window.Actions || {};

(function () {
  const TYPES = ['تصحيح أول', 'تصحيح ثاني', 'رصد'];

  function list() {
    const st = App.state.settings || {};
    const arr = Array.isArray(st.correctors) ? st.correctors : [];
    return arr.slice().sort((a, b) => (a.order || 0) - (b.order || 0) || String(a.name).localeCompare(String(b.name), 'ar'));
  }

  function corAssignments(cor) {
    return (cor && Array.isArray(cor.assignments)) ? cor.assignments : [];
  }

  function grades() {
    const st = App.state.settings || {};
    return (Array.isArray(st.grades) ? st.grades : []).slice();
  }

  function subjects() {
    return (App.state.subjects || []).slice();
  }

  function subjectName(id) {
    const s = subjects().find((x) => x.id === id);
    return s ? s.name : '—';
  }

  function subjectOptions() {
    return subjects().map((s) => ({ value: s.id, label: s.name }));
  }

  function assignLabel(a) {
    return `${subjectName(a.subjectId)} — ${a.grade || '—'} — ${a.type || '—'}`;
  }

  function allAssignments() {
    const out = [];
    list().forEach((c) => corAssignments(c).forEach((a) => out.push({ cor: c, a })));
    return out;
  }

  function filterState() {
    App.corFilters = App.corFilters || { q: '', subjectId: '', grade: '', type: '' };
    return App.corFilters;
  }

  function matchesCor(cor, f) {
    const term = String(f.q || '').trim();
    if (term) {
      const hay = [cor.name, cor.phone, cor.note].join(' ');
      if (!(U.toLatin(hay).indexOf(U.toLatin(term)) >= 0 || hay.indexOf(term) >= 0)) return false;
    }
    const asg = corAssignments(cor);
    if (f.subjectId && !asg.some((a) => a.subjectId === f.subjectId)) return false;
    if (f.grade && !asg.some((a) => a.grade === f.grade)) return false;
    if (f.type && !asg.some((a) => a.type === f.type)) return false;
    return true;
  }

  function rowsFiltered() {
    const f = filterState();
    return list().filter((c) => matchesCor(c, f));
  }

  function tableRows(rows) {
    if (!rows.length) return `<tr><td colspan="7" class="muted" style="text-align:center;padding:18px">مفيش مصححين مطابقين.</td></tr>`;
    return rows.map((cor, i) => {
      const asg = corAssignments(cor);
      const chips = asg.length
        ? asg.map((a) => `<span class="badge badge-ok" style="margin:2px;display:inline-block">${U.esc(assignLabel(a))}</span>`).join(' ')
        : UI.badge('من غير إسناد', 'warn');
      return `<tr>
        <td class="num">${U.ar(i + 1)}</td>
        <td><b>${U.esc(cor.name)}</b></td>
        <td class="num keep-latin" style="direction:ltr">${U.esc(cor.phone || '—')}</td>
        <td>${chips}</td>
        <td class="small muted">${U.esc(cor.note || '—')}</td>
        <td class="small">${U.esc(App.daysLabel ? App.daysLabel(cor) : '—')}</td>
        <td class="num">
          <button class="btn btn-sm" data-action="cor-card-print" data-id="${U.esc(cor.id)}">كشفه</button>
          <button class="btn btn-sm btn-ghost" data-action="cor-card-excel" data-id="${U.esc(cor.id)}">Excel</button>
          ${App.can('edit') ? `
          <button class="btn btn-sm" data-action="cor-edit" data-id="${U.esc(cor.id)}">تعديل</button>
          <button class="btn btn-sm btn-danger" data-action="cor-del" data-id="${U.esc(cor.id)}">حذف</button>` : ''}
        </td>
      </tr>`;
    }).join('');
  }

  App.filterCorrectors = function () {
    const tb = document.querySelector('#corTable tbody');
    if (tb) tb.innerHTML = tableRows(rowsFiltered());
  };

  App.setCorFilter = function (key, value) {
    filterState()[key] = value;
    App.render();
  };

  /* ملخص: كل مادة × كل صف — كام مصحح، وتفصيل أنواع العمل */
  function summaryRows() {
    const out = [];
    subjects().forEach((s) => {
      grades().forEach((g) => {
        const hits = [];
        list().forEach((c) => {
          corAssignments(c).forEach((a) => {
            if (a.subjectId === s.id && a.grade === g) hits.push({ cor: c, a });
          });
        });
        out.push({ subject: s, grade: g, hits });
      });
    });
    return out;
  }

  Screens.correctors = function () {
    const all = list();
    const asgAll = allAssignments();
    const noAssign = all.filter((c) => !corAssignments(c).length).length;
    const f = filterState();
    const rows = rowsFiltered();
    const sum = summaryRows();
    const empty = sum.filter((r) => !r.hits.length);
    const withAny = sum.filter((r) => r.hits.length);

    const sumRows = sum.map((r) => {
      const types = {};
      r.hits.forEach((h) => { types[h.a.type || '—'] = (types[h.a.type || '—'] || 0) + 1; });
      const typeTxt = Object.keys(types).map((t) => `${U.esc(t)}: ${U.ar(types[t])}`).join(' · ') || '—';
      return `<tr>
        <td>${U.esc(r.subject.name)}</td>
        <td>${U.esc(r.grade)}</td>
        <td class="num">${r.hits.length ? U.ar(r.hits.length) : UI.badge('مفيش مصحح', 'warn')}</td>
        <td class="small muted">${typeTxt}</td>
        <td class="num">
          ${r.hits.length ? `<button class="btn btn-sm" data-action="cor-print" data-subject="${U.esc(r.subject.id)}" data-grade="${U.esc(r.grade)}">كشف المادة</button>
          <button class="btn btn-sm btn-ghost" data-action="cor-excel" data-subject="${U.esc(r.subject.id)}" data-grade="${U.esc(r.grade)}">Excel</button>` : '—'}
        </td>
      </tr>`;
    }).join('');

    return `
    <div class="stats">
      ${UI.stat('إجمالي المصححين', U.ar(all.length), 'جدول مستقل عن المراقبين والتلاميذ')}
      ${UI.stat('عدد الإسنادات', U.ar(asgAll.length), 'مادة + صف + نوع عمل')}
      ${UI.stat('بدون إسناد', U.ar(noAssign), noAssign ? 'محتاجين إسناد' : 'الكل مسند', noAssign ? 'warn' : 'ok')}
      ${UI.stat('مواد/صفوف من غير مصحح', U.ar(empty.length), empty.length ? 'محتاجة مصححين' : 'كل المواد مغطاة', empty.length ? 'warn' : 'ok')}
    </div>

    <div class="card">
      <div class="card-head">
        <div><h3>المصححون</h3><div class="sub">أسماء المصححين وبياناتهم وإسناد كل واحد منهم (المادة + الصف + نوع العمل)</div></div>
        <div class="row" style="gap:8px">
          ${App.can('edit') ? `<button class="btn btn-primary" data-action="cor-add" type="button">+ إضافة مصحح</button>` : UI.badge('للعرض فقط', 'mute')}
        </div>
      </div>
      <div class="card-body">
        <div class="toolbar" style="margin-bottom:10px;gap:8px">
          <input id="corSearch" placeholder="بحث بالاسم أو الموبايل أو الملاحظة" style="min-width:240px" value="${U.esc(f.q || '')}" oninput="App.corFilters.q=this.value;App.filterCorrectors()">
          <select onchange="App.setCorFilter('subjectId', this.value)">
            ${UI.options(subjectOptions(), f.subjectId, 'كل المواد')}
          </select>
          <select onchange="App.setCorFilter('grade', this.value)">
            ${UI.options(grades(), f.grade, 'كل الصفوف')}
          </select>
          <select onchange="App.setCorFilter('type', this.value)">
            ${UI.options(TYPES, f.type, 'كل أنواع العمل')}
          </select>
          <span class="spacer"></span>
          <span class="pill-count">ظاهر: ${U.ar(rows.length)} من ${U.ar(all.length)}</span>
        </div>
        <div class="table-wrap">
          <table class="tbl" id="corTable">
            <thead><tr>
              <th class="num">م</th><th>الاسم</th><th class="num">الموبايل</th>
              <th>الإسنادات</th><th>ملاحظة</th><th>أيام الحضور</th><th class="num">أدوات</th>
            </tr></thead>
            <tbody>${tableRows(rows)}</tbody>
          </table>
        </div>
      </div>
    </div>

    ${empty.length ? `<div class="alert alert-warn">${U.ar(empty.length)} مادة/صف من غير مصحح: ${empty.slice(0, 12).map((r) => U.esc(r.subject.name) + ' — ' + U.esc(r.grade)).join('، ')}${empty.length > 12 ? ' وغيرها' : ''}</div>` : `<div class="alert alert-ok">كل المواد والصفوف عليها مصححين.</div>`}

    <div class="card">
      <div class="card-head"><div><h3>ملخّص التوزيع على المواد والصفوف</h3><div class="sub">عدد المصححين في كل مادة وكل صف، وكشف جاهز للطباعة أو التصدير</div></div></div>
      <div class="card-body tight">
        <div class="table-wrap" style="max-height:460px;overflow:auto">
          <table class="tbl">
            <thead><tr><th>المادة</th><th>الصف</th><th class="num">عدد المصححين</th><th>أنواع العمل</th><th class="num">أدوات</th></tr></thead>
            <tbody>${sumRows || `<tr><td colspan="5" class="muted" style="text-align:center;padding:18px">مفيش مواد أو صفوف مسجلة.</td></tr>`}</tbody>
            <tfoot><tr><td>الإجمالي</td><td>${U.ar(grades().length)} صف</td><td class="num">${U.ar(withAny.length)} مادة/صف مغطاة</td><td colspan="2"></td></tr></tfoot>
          </table>
        </div>
      </div>
    </div>`;
  };

  /* ------------ إضافة/تعديل مصحح مع إسناداته ------------ */
  function form(item) {
    const isNew = !item;
    const working = corAssignments(item).map((a) => Object.assign({}, a));
    const m = UI.modal({
      title: isNew ? 'إضافة مصحح' : 'تعديل مصحح',
      body: `
        <div class="grid-2">
          ${UI.field('الاسم * (اكتبه أو اختاره من المراقبين)', `<input id="corName" list="corNameList" value="${U.esc(item ? item.name : '')}" required>
            <datalist id="corNameList">${(App.state.settings.invigilators || []).map((i) => `<option value="${U.esc(i.name)}"></option>`).join('')}</datalist>`)}
          ${UI.field('رقم الموبايل', `<input id="corPhone" class="keep-latin" inputmode="tel" placeholder="01xxxxxxxxx" value="${U.esc(item ? (item.phone || '') : '')}">`)}
        </div>
        ${UI.field('ملاحظة (اختياري)', `<input id="corNote" value="${U.esc(item ? (item.note || '') : '')}">`)}
        <div style="margin-top:8px">
          <div class="small muted" style="margin-bottom:6px">أيام الحضور (من الجدول الامتحاني) — سايبها فاضية = موجود كل الأيام</div>
          <div class="row" style="gap:10px;flex-wrap:wrap">
            ${(App.examDates ? App.examDates() : []).map((d) => `<label class="row" style="gap:4px;align-items:center">
              <input type="checkbox" class="cor-day" value="${U.esc(d.date)}" ${item && item.days && item.days[d.date] ? 'checked' : ''}>
              <span class="small">${U.esc(d.day)} ${U.fmtDateShort(d.date)}</span>
            </label>`).join('') || '<span class="small muted">مفيش جدول امتحاني بعد</span>'}
          </div>
          <button class="btn btn-sm" type="button" data-all-days style="margin-top:6px">كل الأيام</button>
        </div>
        <div style="margin-top:10px">
          <div class="small muted" style="margin-bottom:6px">الإسنادات — المادة والصف ونوع العمل (ممكن أكتر من إسناد)</div>
          <div class="row" style="gap:6px;align-items:flex-end;flex-wrap:wrap">
            <label class="inline-field"><span>المادة</span><select id="corAsgSubject">${UI.options(subjectOptions(), '', 'اختر المادة')}</select></label>
            <label class="inline-field"><span>الصف</span><select id="corAsgGrade">${UI.options(grades(), '', 'اختر الصف')}</select></label>
            <label class="inline-field"><span>نوع العمل</span><select id="corAsgType">${UI.options(TYPES, TYPES[0])}</select></label>
            <button class="btn btn-sm btn-primary" data-add-asg type="button">+ إضافة إسناد</button>
          </div>
          <div id="corAsgList" style="margin-top:8px"></div>
        </div>`,
      footer: `<button class="btn btn-primary" data-save type="button">حفظ</button><button class="btn" data-cancel type="button">إلغاء</button>`
    });

    const listBox = m.body.querySelector('#corAsgList');
    function paint() {
      listBox.innerHTML = working.length
        ? working.map((a, i) => `<div class="row" style="gap:8px;align-items:center;padding:3px 0">
            <span class="badge badge-ok">${U.esc(assignLabel(a))}</span>
            <a href="#" data-rm="${i}" style="text-decoration:none;color:inherit">✕</a>
          </div>`).join('')
        : `<span class="small muted">مفيش إسنادات لسه.</span>`;
      listBox.querySelectorAll('[data-rm]').forEach((el) => {
        el.addEventListener('click', (e) => {
          e.preventDefault();
          working.splice(Number(el.dataset.rm), 1);
          paint();
        });
      });
    }
    paint();

    m.body.querySelector('[data-add-asg]').addEventListener('click', async () => {
      const subjectId = m.body.querySelector('#corAsgSubject').value;
      const grade = m.body.querySelector('#corAsgGrade').value;
      const type = m.body.querySelector('#corAsgType').value;
      if (!subjectId) return UI.toast('اختار المادة', 'warn');
      if (!grade) return UI.toast('اختار الصف', 'warn');
      /* الموانع: ممنوع مصحح على صف فيه قريبه */
      if (App.conflicts && item) {
        const ids = (App.state.students || []).filter((st) => {
          const cl = (App.state.classes || []).find((x) => x.id === st.classId);
          return cl && cl.grade === grade;
        }).map((st) => st.id);
        const hits = App.conflicts.clashes({ correctorId: item.id, name: item.name, kind: 'correct', studentIds: ids });
        const spec = hits.filter((h) => !h.general);
        if (spec.length) {
          UI.toast('مانع: ' + item.name + ' عنده قريب في ' + grade + ' — ' + spec.map((h) => App.conflicts.describeClash(h)).join('، '), 'bad', 9000);
          return;
        }
        if (hits.some((h) => h.general)) {
          const ok = await UI.confirm({
            title: 'تنبيه مانع عام',
            message: item.name + ' عنده مانع مسجّل بدون طالب محدد (مانع عام) على التصحيح. تحب تكمل الإسناد؟',
            okText: 'أكمل', danger: false
          });
          if (!ok) return;
        }
      }
      if (working.some((a) => a.subjectId === subjectId && a.grade === grade && a.type === type)) {
        return UI.toast('الإسناد ده موجود بالفعل', 'warn');
      }
      /* أيام الحضور: لازم يكون موجود في يوم امتحان المادة */
      if (item && App.personAvailableOn) {
        const dates = (App.state.schedule || []).filter((r) => r.subjectId === subjectId && r.date).map((r) => r.date);
        const anyOk = !dates.length || dates.some((d) => App.personAvailableOn({ days: (() => { const o = {}; [...m.body.querySelectorAll('.cor-day:checked')].forEach((x) => { o[x.value] = true; }); return o; })() }, d));
        if (!anyOk) return UI.toast('أيام حضور ' + item.name + ' مش بتشمل يوم امتحان المادة دي', 'bad', 6000);
      }
      working.push({ id: 'ca' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), subjectId, grade, type });
      paint();
    });

    const corNameEl = m.body.querySelector('#corName');
    if (corNameEl) corNameEl.addEventListener('change', () => {
      const nm = corNameEl.value.trim();
      const src = (App.state.settings.invigilators || []).find((i) => String(i.name).trim() === nm);
      if (!src) return;
      const ph = m.body.querySelector('#corPhone');
      if (ph && !ph.value.trim() && src.phone) ph.value = src.phone;
      const nt = m.body.querySelector('#corNote');
      if (nt && !nt.value.trim() && src.role) nt.value = src.role;
      if (src.days && Object.keys(src.days).length) {
        m.body.querySelectorAll('.cor-day').forEach((x) => { if (src.days[x.value]) x.checked = true; });
      }
      UI.toast('اتملأت بياناته من قايمة المراقبين — عدّلها لو محتاج', 'ok');
    });
    const allDaysBtn2 = m.body.querySelector('[data-all-days]');
    if (allDaysBtn2) allDaysBtn2.addEventListener('click', () => {
      const boxes = [...m.body.querySelectorAll('.cor-day')];
      const allOn = boxes.every((b) => b.checked);
      boxes.forEach((b) => { b.checked = !allOn; });
    });
    m.foot.querySelector('[data-cancel]').addEventListener('click', () => m.close());
    m.foot.querySelector('[data-save]').addEventListener('click', async () => {
      const name = m.body.querySelector('#corName').value.trim();
      const dupCor = list().find((x) => String(x.name).trim() === name && x.id !== (item && item.id));
      if (dupCor) return UI.toast('الاسم ده موجود بالفعل في المصححين — عدّله بدل ما تضيفه مرتين', 'bad', 6000);
      if (!name) return UI.toast('اكتب اسم المصحح', 'bad');
      const rec = Object.assign({}, item || {}, {
        id: (item && item.id) || ('cor' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6)),
        name,
        phone: U.toLatin(m.body.querySelector('#corPhone').value).trim(),
        note: m.body.querySelector('#corNote').value.trim(),
        days: (() => {
          const out = {};
          [...m.body.querySelectorAll('.cor-day:checked')].forEach((x) => { out[x.value] = true; });
          return out;
        })(),
        assignments: working
      });
      const next = list().filter((x) => x.id !== rec.id).concat([rec]);
      await persist(next, item ? 'تعديل مصحح' : 'إضافة مصحح', name);
      m.close();
      UI.toast(item ? 'تم تعديل المصحح' : 'تمت إضافة المصحح', 'ok');
    });
  }

  async function persist(next, action, itemName) {
    const st = App.state.settings;
    st.correctors = next.map((x, i) => Object.assign({}, x, { order: i }));
    st.updatedAt = new Date().toISOString();
    await DB.setMeta('settings', st);
    App.log(action, 'settings', 'correctors', itemName || '', '', '');
    App.render();
  }

  Actions['cor-add'] = function () { if (!App.can('edit')) return UI.toast('غير مسموح لك بالتعديل', 'bad'); form(null); };
  Actions['cor-edit'] = function (el) {
    if (!App.can('edit')) return UI.toast('غير مسموح لك بالتعديل', 'bad');
    const cor = list().find((x) => x.id === el.dataset.id);
    if (cor) form(cor);
  };
  Actions['cor-del'] = async function (el) {
    if (!App.can('edit')) return UI.toast('غير مسموح لك بالتعديل', 'bad');
    const cor = list().find((x) => x.id === el.dataset.id);
    if (!cor) return;
    const ok = await UI.confirm({ title: 'حذف مصحح', message: 'حذف «' + cor.name + '» من جدول المصححين؟', danger: true });
    if (!ok) return;
    await persist(list().filter((x) => x.id !== cor.id), 'حذف مصحح', cor.name);
    UI.toast('تم حذف المصحح', 'ok');
  };

  /* ------------ كشوف الطباعة و Excel ------------ */
  function sheetRows(subjectId, grade) {
    const out = [];
    list().forEach((c) => {
      const asg = corAssignments(c).filter((a) => a.subjectId === subjectId && a.grade === grade);
      if (asg.length) out.push({ cor: c, types: asg.map((a) => a.type).filter(Boolean) });
    });
    return out;
  }

  Actions['cor-print'] = function (el) {
    const subjectId = el.dataset.subject;
    const grade = el.dataset.grade;
    const rows = sheetRows(subjectId, grade);
    if (!rows.length) return UI.toast('مفيش مصححين على المادة والصف دول', 'warn');
    Print.open(Print.correctorsSheetPage(subjectName(subjectId), grade, rows));
  };

  Actions['cor-excel'] = function (el) {
    const subjectId = el.dataset.subject;
    const grade = el.dataset.grade;
    const rows = sheetRows(subjectId, grade);
    const st = App.state.settings || {};
    const esc = (v) => String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;');
    const th = ['م', 'الاسم', 'الموبايل', 'نوع العمل', 'ملاحظة'].map((h) => `<th style="border:1px solid #000;background:#e8e8e8">${esc(h)}</th>`).join('');
    const tr = rows.map((r, i) => `<tr>
      <td style="border:1px solid #000;text-align:center">${i + 1}</td>
      <td style="border:1px solid #000">${esc(r.cor.name)}</td>
      <td style="border:1px solid #000;text-align:center">${esc(r.cor.phone || '')}</td>
      <td style="border:1px solid #000;text-align:center">${esc(r.types.join(' / '))}</td>
      <td style="border:1px solid #000">${esc(r.cor.note || '')}</td>
    </tr>`).join('');
    const html = `<html dir="rtl"><head><meta charset="utf-8"></head><body>
      <table cellspacing="0" cellpadding="4" style="font-family:Arial;font-size:10pt">
        <tr><td colspan="5" style="text-align:center;font-size:13pt;font-weight:bold">مصححو مادة ${esc(subjectName(subjectId))} — ${esc(grade)}</td></tr>
        <tr><td colspan="5" style="text-align:center">${esc(st.schoolName || '')} — العام الدراسي ${esc(U.toLatin(st.academicYear || ''))}</td></tr>
        <tr>${th}</tr>${tr}
      </table></body></html>`;
    const blob = new Blob(['\ufeff' + html], { type: 'application/vnd.ms-excel;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'مصححي ' + subjectName(subjectId) + ' - ' + grade + '.xls';
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
    UI.toast('تم تصدير كشف المصححين', 'ok');
  };

  Actions['cor-card-print'] = function (el) {
    const cor = list().find((x) => x.id === el.dataset.id);
    if (!cor) return;
    Print.open(Print.correctorCardPage(cor, corAssignments(cor)));
  };

  Actions['cor-card-excel'] = function (el) {
    const cor = list().find((x) => x.id === el.dataset.id);
    if (!cor) return;
    const rows = corAssignments(cor);
    const st = App.state.settings || {};
    const esc = (v) => String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;');
    const th = ['م', 'المادة', 'الصف', 'نوع العمل'].map((h) => `<th style="border:1px solid #000;background:#e8e8e8">${esc(h)}</th>`).join('');
    const tr = rows.map((a, i) => `<tr>
      <td style="border:1px solid #000;text-align:center">${i + 1}</td>
      <td style="border:1px solid #000">${esc(subjectName(a.subjectId))}</td>
      <td style="border:1px solid #000;text-align:center">${esc(a.grade || '')}</td>
      <td style="border:1px solid #000;text-align:center">${esc(a.type || '')}</td>
    </tr>`).join('');
    const html = `<html dir="rtl"><head><meta charset="utf-8"></head><body>
      <table cellspacing="0" cellpadding="4" style="font-family:Arial;font-size:10pt">
        <tr><td colspan="4" style="text-align:center;font-size:13pt;font-weight:bold">إسنادات المصحح: ${esc(cor.name)}</td></tr>
        <tr><td colspan="4" style="text-align:center">${esc(st.schoolName || '')} — ${esc(cor.phone || '')}</td></tr>
        <tr>${th}</tr>${tr || `<tr><td colspan="4" style="text-align:center;border:1px solid #000">لا توجد إسنادات</td></tr>`}
      </table></body></html>`;
    const blob = new Blob(['\ufeff' + html], { type: 'application/vnd.ms-excel;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'إسنادات ' + cor.name + '.xls';
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
    UI.toast('تم تصدير إسنادات المصحح', 'ok');
  };

  App.bindCorrectors = function () {};
})();
