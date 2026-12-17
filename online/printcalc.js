/* ================= حاسبة الطباعة =================
   تحسب عدد الصفحات والأوراق والرزم لكل نموذج على حدة وللإجمالي:
   الصفحات = (طلاب × نسخ لكل طالب + فصول × نسخ لكل فصل) × صفحات النموذج
   ثم يضاف الاحتياطي ٪، والرزم = الصفحات ÷ ٥٠٠ لأعلى.
   الأرقام بتتحفظ آخر مرة، وفيه «املأ من بيانات البرنامج» وطباعة/تصدير Excel.
*/
window.Screens = window.Screens || {};
window.Actions = window.Actions || {};

window.PrintCalc = (function () {
  const KEY = 'menshawy:printcalc';

  const DEFAULT_ROWS = [
    { id: 'class', label: 'كشف الفصل / الرصد', on: true, pages: 1, students: 0, classes: 0, perStudent: 0, perClass: 1 },
    { id: 'statement', label: 'بيان الدرجات', on: true, pages: 1, students: 0, classes: 0, perStudent: 0, perClass: 1 },
    { id: 'passcert', label: 'بيان نجاح', on: true, pages: 1, students: 0, classes: 0, perStudent: 1, perClass: 0 },
    { id: 'inclusion', label: 'كشف طلاب الدمج', on: true, pages: 1, students: 0, classes: 0, perStudent: 0, perClass: 1 },
    { id: 'repeaters', label: 'تدقيق المعيدين', on: true, pages: 1, students: 0, classes: 0, perStudent: 0, perClass: 1 },
    { id: 'certs', label: 'شهادات', on: false, pages: 1, students: 0, classes: 0, perStudent: 1, perClass: 0 },
    { id: 'other', label: 'نموذج آخر', on: false, pages: 1, students: 0, classes: 0, perStudent: 0, perClass: 1 }
  ];

  function state() {
    if (App.printCalc) return App.printCalc;
    let saved = null;
    try {
      const raw = localStorage.getItem(KEY);
      saved = raw ? JSON.parse(raw) : null;
    } catch (e) { saved = null; }
    const rows = DEFAULT_ROWS.map((d) => {
      const s = saved && Array.isArray(saved.rows) ? saved.rows.find((r) => r.id === d.id) : null;
      return Object.assign({}, d, s || {});
    });
    // صفوف إضافية محفوظة من المستخدم
    if (saved && Array.isArray(saved.extra)) {
      saved.extra.forEach((r) => rows.push(Object.assign({ on: false, pages: 1, students: 0, classes: 0, perStudent: 0, perClass: 1 }, r)));
    }
    App.printCalc = { rows, reserve: saved && saved.reserve != null ? saved.reserve : 5 };
    return App.printCalc;
  }

  function save() {
    const st = state();
    try {
      const base = DEFAULT_ROWS.map((d) => d.id);
      localStorage.setItem(KEY, JSON.stringify({
        reserve: st.reserve,
        rows: st.rows.filter((r) => base.includes(r.id)),
        extra: st.rows.filter((r) => !base.includes(r.id))
      }));
    } catch (e) { /* لا شيء */ }
  }

  const num = (v) => {
    const n = Number(String(v == null ? '' : v).replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
    return isFinite(n) && n > 0 ? n : 0;
  };

  function calcRow(r, reserve) {
    const base = (num(r.students) * num(r.perStudent) + num(r.classes) * num(r.perClass)) * num(r.pages);
    const withRes = base * (1 + (Number(reserve) || 0) / 100);
    const pages = Math.ceil(withRes - 1e-9);
    return { base: Math.round(base), pages, sheets: pages, reams: Math.ceil(pages / 500) };
  }

  function totals() {
    const st = state();
    const out = { pages: 0, sheets: 0, reams: 0 };
    st.rows.filter((r) => r.on).forEach((r) => {
      const c = calcRow(r, st.reserve);
      out.pages += c.pages;
      out.sheets += c.sheets;
      out.reams += c.reams;
    });
    out.reams = Math.ceil(out.sheets / 500);
    return out;
  }

  /* عدد الطلاب والفصول من بيانات البرنامج (الصفوف داخل النطاق) */
  function fromData() {
    const classes = (App.state.classes || []).filter((c) => !/ثالث|تالت/.test(String(c.grade || '')));
    const ids = classes.map((c) => c.id);
    const students = (App.state.students || []).filter((s) => ids.includes(s.classId) && (s.status || 'مقيد') !== 'محوَّل خارجاً');
    return { students: students.length, classes: classes.length };
  }

  function gradeBreakdown() {
    const grades = (App.state.settings && App.state.settings.grades) || [];
    const rows = [];
    grades.filter((g) => !/ثالث|تالت/.test(String(g))).forEach((g) => {
      const cls = (App.state.classes || []).filter((c) => c.grade === g);
      const ids = cls.map((c) => c.id);
      const st = (App.state.students || []).filter((s) => ids.includes(s.classId) && (s.status || 'مقيد') !== 'محوّل خارجاً');
      rows.push({ grade: g, classes: cls.length, students: st.length });
    });
    return rows;
  }

  /* ---- الشاشة ---- */
  Screens.printcalc = function () {
    const st = state();
    const rowsHTML = st.rows.map((r, idx) => {
      const c = calcRow(r, st.reserve);
      return `<tr>
        <td><input type="checkbox" data-pc-on="${idx}" ${r.on ? 'checked' : ''}></td>
        <td>${r.id === 'other' || !DEFAULT_ROWS.some((d) => d.id === r.id)
          ? `<input class="inline" style="min-width:130px;width:130px" data-pc-label="${idx}" value="${U.esc(r.label)}">`
          : U.esc(r.label)}</td>
        <td class="num"><input class="inline mini" style="width:62px" inputmode="numeric" data-pc-f="pages" data-pc-i="${idx}" value="${U.ar(r.pages)}"></td>
        <td class="num"><input class="inline mini" style="width:62px" inputmode="numeric" data-pc-f="students" data-pc-i="${idx}" value="${U.ar(r.students)}"></td>
        <td class="num"><input class="inline mini" style="width:62px" inputmode="numeric" data-pc-f="classes" data-pc-i="${idx}" value="${U.ar(r.classes)}"></td>
        <td class="num"><input class="inline mini" style="width:62px" inputmode="numeric" data-pc-f="perStudent" data-pc-i="${idx}" value="${U.ar(r.perStudent)}"></td>
        <td class="num"><input class="inline mini" style="width:62px" inputmode="numeric" data-pc-f="perClass" data-pc-i="${idx}" value="${U.ar(r.perClass)}"></td>
        <td class="num" data-pc-out-pages="${idx}">${U.ar(c.pages)}</td>
        <td class="num" data-pc-out-reams="${idx}">${U.ar(c.reams)}</td>
      </tr>`;
    }).join('');

    const t = totals();
    const brk = gradeBreakdown();
    return `<div class="card">
      <div class="card-head">
        <div><h3>حاسبة الطباعة</h3><div class="sub">احسب ورق الطباعة لكل نموذج على حدة وللإجمالي</div></div>
        <div class="row" style="gap:8px">
          <button class="btn" data-action="pc-fill" type="button">املأ من بيانات البرنامج</button>
          <button class="btn" data-action="pc-print" type="button">طباعة الحاسبة</button>
          <button class="btn btn-ghost" data-action="pc-excel" type="button">تصدير Excel</button>
          <button class="btn btn-ghost" data-action="pc-reset" type="button">رجوع للافتراضي</button>
        </div>
      </div>
      <div class="card-body">
        <div class="toolbar" style="margin-bottom:10px">
          <label class="inline-field"><span>نسبة الاحتياطي ٪</span>
            <input class="inline mini" style="width:70px" inputmode="numeric" id="pcReserve" value="${U.ar(st.reserve)}"></label>
          <button class="btn btn-sm" data-action="pc-add-row" type="button">+ نموذج آخر</button>
          <span class="spacer"></span>
          <span class="pill-count">الصفحات = (طلاب × نسخ/طالب + فصول × نسخ/فصل) × صفحات النموذج + الاحتياطي</span>
        </div>
        <div class="table-wrap"><table class="tbl">
          <thead><tr>
            <th></th><th>النموذج</th><th class="num">صفحات/نسخة</th><th class="num">عدد الطلاب</th><th class="num">عدد الفصول</th>
            <th class="num">نسخ/طالب</th><th class="num">نسخ/فصل</th><th class="num">صفحات</th><th class="num" style="white-space:nowrap">رزم</th>
          </tr></thead>
          <tbody>${rowsHTML}</tbody>
          <tfoot><tr class="total-row">
            <th colspan="7">الإجمالي</th>
            <th class="num" id="pcTotPages">${U.ar(t.pages)}</th>
            <th class="num" id="pcTotReams">${U.ar(t.reams)}</th>
          </tr></tfoot>
        </table></div>
        <div class="stats" style="margin-top:12px">
          ${UI.stat('إجمالي الصفحات', `<span id="pcStatPages">${U.ar(t.pages)}</span>`, 'ورقة A4 وجه واحد')}
          ${UI.stat('أوراق A4', `<span id="pcStatSheets">${U.ar(t.sheets)}</span>`, 'بدون طباعة على الوجهين')}
          ${UI.stat('رزم ورق', `<span id="pcStatReams">${U.ar(t.reams)}</span>`, 'الرزمة ٥٠٠ ورقة', 'ok')}
        </div>
        ${brk.length ? `<h4 style="margin:14px 0 8px">بيانات البرنامج (داخل النطاق)</h4>
          <div class="table-wrap"><table class="tbl">
            <thead><tr><th>الصف</th><th class="num">الفصول</th><th class="num">الطلاب</th></tr></thead>
            <tbody>${brk.map((b) => `<tr><td>${U.esc(b.grade)}</td><td class="num">${U.ar(b.classes)}</td><td class="num">${U.ar(b.students)}</td></tr>`).join('')}
            <tr class="total-row"><th>الإجمالي</th><th class="num">${U.ar(brk.reduce((a, b) => a + b.classes, 0))}</th><th class="num">${U.ar(brk.reduce((a, b) => a + b.students, 0))}</th></tr></tbody>
          </table></div>` : ''}
      </div>
    </div>`;
  };

  function refreshOut() {
    const st = state();
    st.rows.forEach((r, idx) => {
      const c = calcRow(r, st.reserve);
      const p = document.querySelector(`[data-pc-out-pages="${idx}"]`);
      const rm = document.querySelector(`[data-pc-out-reams="${idx}"]`);
      if (p) p.textContent = U.ar(c.pages);
      if (rm) rm.textContent = U.ar(c.reams);
    });
    const t = totals();
    const set = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = U.ar(v); };
    set('pcTotPages', t.pages); set('pcTotReams', t.reams);
    set('pcStatPages', t.pages); set('pcStatSheets', t.sheets); set('pcStatReams', t.reams);
  }

  App.bindPrintcalc = function () {
    const st = state();
    document.querySelectorAll('[data-pc-f]').forEach((inp) => {
      inp.addEventListener('input', U.debounce(() => {
        const idx = Number(inp.dataset.pcI);
        const f = inp.dataset.pcF;
        st.rows[idx][f] = num(inp.value);
        save();
        refreshOut();
      }, 150));
    });
    document.querySelectorAll('[data-pc-on]').forEach((cb) => {
      cb.addEventListener('change', () => {
        st.rows[Number(cb.dataset.pcOn)].on = cb.checked;
        save();
        refreshOut();
      });
    });
    document.querySelectorAll('[data-pc-label]').forEach((inp) => {
      inp.addEventListener('input', U.debounce(() => {
        st.rows[Number(inp.dataset.pcLabel)].label = inp.value;
        save();
      }, 200));
    });
    const res = document.getElementById('pcReserve');
    if (res) res.addEventListener('input', U.debounce(() => {
      st.reserve = num(res.value);
      save();
      refreshOut();
    }, 150));
  };

  /* ---- الأوامر ---- */
  Actions['pc-fill'] = function () {
    const st = state();
    const d = fromData();
    st.rows.forEach((r) => { if (r.on) { r.students = d.students; r.classes = d.classes; } });
    save();
    UI.toast(`اتملى من بيانات البرنامج: ${U.ar(d.students)} تلميذاً · ${U.ar(d.classes)} فصلاً`, 'ok', 2600);
    App.render();
  };

  Actions['pc-add-row'] = function () {
    const st = state();
    st.rows.push({ id: 'x' + Date.now(), label: 'نموذج جديد', on: true, pages: 1, students: fromData().students, classes: 0, perStudent: 1, perClass: 0 });
    save();
    App.render();
  };

  Actions['pc-reset'] = function () {
    try { localStorage.removeItem(KEY); } catch (e) { /* لا شيء */ }
    App.printCalc = null;
    state();
    UI.toast('رجعت الأرقام الافتراضية', 'ok', 2000);
    App.render();
  };

  function tableRows() {
    const st = state();
    return st.rows.filter((r) => r.on).map((r) => {
      const c = calcRow(r, st.reserve);
      return [r.label, num(r.pages), num(r.students), num(r.classes), num(r.perStudent), num(r.perClass), c.pages, c.reams];
    });
  }

  Actions['pc-print'] = function () {
    const st = state();
    const t = totals();
    const s = App.state.settings || {};
    const body = tableRows().map((r) => `<tr>${r.map((v, i) => `<td${i === 0 ? ' class="name"' : ''}>${typeof v === 'number' ? U.ar(v) : U.esc(v)}</td>`).join('')}</tr>`).join('');
    Print.open(`<div class="page">
      ${Print.head('حاسبة الطباعة', `الاحتياطي: ${U.ar(st.reserve)}٪ — الإجمالي: ${U.ar(t.pages)} صفحة · ${U.ar(t.reams)} رزمة`)}
      <table class="p-tbl"><thead><tr>
        <th>النموذج</th><th>صفحات/نسخة</th><th>عدد الطلاب</th><th>عدد الفصول</th><th>نسخ/طالب</th><th>نسخ/فصل</th><th>صفحات</th><th>رزم (٥٠٠)</th>
      </tr></thead><tbody>${body}</tbody>
      <tfoot><tr><th colspan="6">الإجمالي</th><th>${U.ar(t.pages)}</th><th>${U.ar(t.reams)}</th></tr></tfoot></table>
      ${Print.sign()}</div>`);
  };

  Actions['pc-excel'] = function () {
    const st = state();
    const t = totals();
    const s = App.state.settings || {};
    const esc = (v) => String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;');
    const head = ['النموذج', 'صفحات/نسخة', 'عدد الطلاب', 'عدد الفصول', 'نسخ/طالب', 'نسخ/فصل', 'صفحات', 'رزم (٥٠٠)'];
    const rows = tableRows();
    const th = head.map((h) => `<th style="border:1px solid #000;background:#e8e8e8">${esc(h)}</th>`).join('');
    const tr = rows.map((r) => `<tr>${r.map((v) => `<td style="border:1px solid #000;text-align:center">${esc(v)}</td>`).join('')}</tr>`).join('');
    const html = `<html dir="rtl"><head><meta charset="utf-8"></head><body>
      <table cellspacing="0" cellpadding="4" style="font-family:Arial;font-size:10pt">
        <tr><td colspan="8" style="text-align:center;font-size:13pt;font-weight:bold">حاسبة الطباعة</td></tr>
        <tr><td colspan="8" style="text-align:center">${esc(s.schoolName || '')} — الاحتياطي ${esc(st.reserve)}٪ — الإجمالي ${esc(t.pages)} صفحة · ${esc(t.reams)} رزمة</td></tr>
        <tr>${th}</tr>${tr}
        <tr><td colspan="6" style="border:1px solid #000;text-align:center;font-weight:bold">الإجمالي</td><td style="border:1px solid #000;text-align:center;font-weight:bold">${esc(t.pages)}</td><td style="border:1px solid #000;text-align:center;font-weight:bold">${esc(t.reams)}</td></tr>
      </table></body></html>`;
    const blob = new Blob(['\ufeff' + html], { type: 'application/vnd.ms-excel;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'حاسبة الطباعة.xls';
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
    UI.toast('تم تصدير الحاسبة', 'ok');
  };

  return { state, totals, calcRow, fromData, gradeBreakdown, tableRows };
})();
