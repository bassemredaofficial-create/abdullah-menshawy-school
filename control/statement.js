/* ================= بيان الدرجات (كشف رصد درجات الفصل) =================
   نسخة مطابقة لكشف «نتيجة درجات» الرسمي في ملف المدرسة:
   رأس (محافظة/إدارة/مدرسة) + عنوان + العام الدراسي، وأعمدة المواد
   مع صف النهاية العظمى وصف النهاية الصغرى، ثم صفوف التلاميذ
   والمجموع والتقدير، وتوقيعات أسفل الكشف.

   قواعد الحساب مأخوذة حرفيًا من معادلات الملف:
   - درجة المادة في الترم = (أعمال السنة + التحريري) × النهاية العظمى للترم ÷ ١٠٠
   - النهاية العظمى للترم = النهاية العظمى آخر العام ÷ ٢، والصغرى = النهاية الصغرى آخر العام ÷ ٢
   - الغياب «غ» مش صفر
   - التقدير: أقل من الصغرى «دون المستوى»، ثم ٦٤.٩٪ «مقبول»، ٧٤.٩٪ «جيد»، ٨٤.٩٪ «جيد جدًا»، والباقي «ممتاز»
   - التلميذ المنازل: درجة التحريري تتوزّع على (التحريري + العملي)
*/
window.Statement = (function () {
  const AR = '٠١٢٣٤٥٦٧٨٩';
  const ar = (v) => String(v == null ? '' : v).replace(/[0-9]/g, (d) => AR[+d]);
  const ui = () => (App.statementUI = App.statementUI || { grade: '', classId: '', term: 1 });
  /* أرقام عربية-هندية، الكسر العشري بفاصلة عربية، ومن غير أصفار زيادة */
  function fmt(v) {
    if (v === '' || v === null || v === undefined) return '';
    if (v === 'غ') return 'غ';
    const n = Number(v);
    if (!isFinite(n)) return String(v);
    const r = Math.round(n * 10) / 10;
    const txt = Number.isInteger(r) ? String(r) : r.toFixed(1);
    return ar(txt.replace('.', '٫'));
  }

  /* أعمدة الكشف: أساسية + عمود لكل مادة + المجموع + النتيجة */
  const BASE_COLS = [
    { key: 'no', label: 'م' },
    { key: 'name', label: 'الاسم', required: true },
    { key: 'seat', label: 'رقم الجلوس' },
    { key: 'class', label: 'الفصل' }
  ];
  function allCols(subs) {
    return BASE_COLS
      .concat((subs || []).map((s2) => ({ key: 'sub:' + s2.id, label: s2.name })))
      .concat([{ key: 'sum', label: 'المجموع' }, { key: 'result', label: 'النتيجة' }]);
  }
  function chosenCols(subs) {
    const cols = allCols(subs);
    const keys = (typeof Cols !== 'undefined' && Cols.enabled) ? Cols.enabled('statement', cols) : cols.map((c) => c.key);
    return { cols, keys, has: (k) => keys.includes(k) };
  }

  function subjects() {
    return (App.state.subjects || [])
      .filter((s) => s.active !== false)
      .sort((a, b) => (a.order || 0) - (b.order || 0));
  }
  function classes() {
    const u = ui();
    return (App.state.classes || [])
      .filter((c) => !u.grade || c.grade === u.grade)
      .sort((a, b) => String(a.name).localeCompare(String(b.name), 'ar', { numeric: true }));
  }
  function curClass() {
    const u = ui();
    return (App.state.classes || []).find((c) => c.id === u.classId) || classes()[0] || null;
  }
  function studentsOf(cls) {
    if (!cls) return [];
    return (App.state.students || [])
      .filter((s) => s.classId === cls.id && (s.status || 'مقيد') !== 'محوَّل خارجاً')
      .sort((a, b) => U.compareNames(a.name, b.name));
  }

  /* ---- الحساب ---- */
  /* الدين استثناء: نصيبه في الترم = النهاية العظمى والصغرى السنوية كاملة (٤٠ / ٢٨) */
  const termFull = (s) => !!s.termFull || /الدين/.test(String(s.name || ''));
  const maxOf = (s) => (Number(s.annualMax) || 0) / (termFull(s) ? 1 : 2);
  const minOf = (s) => (Number(s.annualMin) || 0) / (termFull(s) ? 1 : 2);

  function rawOf(student, s, term) {
    const rec = (App.state.grades || []).find((g) => g.id === student.id + '|' + s.id + '|' + term);
    if (!rec) return { empty: true, value: null, absent: false };
    const comp = rec.comp || {};
    const ywMax = Number(s.yearWork) || 0;
    const exMax = Number(s.exam) || 0;
    const prMax = Number(s.practical) || 0;
    const prac = Number(rec.practical) || 0;
    let yw = null;
    if (rec.mode === 'combined') yw = rec.yearWorkTotal == null ? null : Number(rec.yearWorkTotal);
    else {
      /* بنجمع المكوّنات المسجّلة فعلًا — لو فيه مكوّن فاضي مش بنسقط باقي الدرجات */
      const parts = ['monthly', 'behavior', 'homework', 'weekly']
        .map((k) => comp[k])
        .filter((v) => v !== null && v !== undefined && v !== '')
        .map(Number);
      if (parts.length) yw = parts.reduce((a, b) => a + b, 0);
    }
    const examAbsent = !!rec.examAbsent || rec.exam === 'غ';
    const exam = (rec.exam == null || rec.exam === '' || rec.exam === 'غ') ? null : Number(rec.exam);
    const home = (student.status === 'منازل') || (student.residence === 'منازل');
    if (examAbsent && yw === null) return { empty: false, value: null, absent: true };
    let total = 0;
    if (home) {
      // منازل: درجة التحريري بتتحوّل على (تحريري + عملي)
      if (exam === null) return { empty: false, value: null, absent: true };
      total = exam * ((ywMax + exMax + prMax) / (exMax || 1));
    } else {
      if (examAbsent) return { empty: false, value: null, absent: true };
      total = (yw || 0) + prac + (exam || 0);
    }
    return { empty: false, value: total, absent: false };
  }

  /* درجة المادة في الترم = النسبة من النهاية العظمى للترم */
  function markOf(student, s, term) {
    const r = rawOf(student, s, term);
    if (r.absent) return 'غ';
    if (r.value === null) return '';
    const mx = maxOf(s);
    const v = r.value * mx / 100;
    return Math.round(v * 10) / 10;
  }

  function gradeText(value, max, min) {
    if (value === 'غ') return 'غ';
    if (value === '' || value === null) return '';
    const v = Number(value);
    if (!max) return '';
    if (v === 0 || v < min) return 'دون المستوى';
    if (v <= max * 0.649) return 'مقبول';
    if (v <= max * 0.749) return 'جيد';
    if (v <= max * 0.849) return 'جيد جدًا';
    if (v <= max) return 'ممتاز';
    return '';
  }

  function rowOf(student, term) {
    const subs = subjects();
    const cells = {};
    subs.forEach((s) => { cells[s.id] = markOf(student, s, term); });
    const main = subs.filter((s) => s.countsInTotal);
    let sum = 0, anyAbsent = false, anyValue = false;
    main.forEach((s) => {
      const v = cells[s.id];
      if (v === 'غ') { anyAbsent = true; return; }
      if (v === '' || v === null) return;
      anyValue = true;
      sum += Number(v);
    });
    const sumMax = main.reduce((a, s) => a + maxOf(s), 0);
    const sumMin = main.reduce((a, s) => a + minOf(s), 0);
    const total = anyAbsent ? 'غ' : (anyValue ? Math.round(sum * 10) / 10 : '');
    const verdict = anyAbsent ? 'غ' : (anyValue ? gradeText(total, sumMax, sumMin) : '');
    return { student, cells, total, sumMax, sumMin, verdict };
  }

  /* ---- الشاشة ---- */
  Screens.statement = function () {
    const u = ui();
    const gradesList = (App.state.settings && App.state.settings.grades) || [];
    if (!u.grade && gradesList.length) u.grade = gradesList[0];
    const cls = curClass();
    if (cls && u.classId !== cls.id) u.classId = cls.id;
    const subs = subjects();
    const mainSubs = subs.filter((s) => s.countsInTotal);
    const otherSubs = subs.filter((s) => !s.countsInTotal);
    const rows = studentsOf(cls).map((st) => rowOf(st, u.term));

    const head = `<tr>
      <th class="num">م</th><th>الاسم</th><th class="num">رقم الجلوس</th><th>الفصل</th>
      ${mainSubs.map((s) => `<th>${U.esc(s.name)}</th>`).join('')}
      <th class="num">المجموع</th>
      ${otherSubs.map((s) => `<th>${U.esc(s.name)}</th>`).join('')}
      <th>النتيجة</th></tr>`;
    const maxRow = `<tr class="stmt-limits stmt-max">
      <td colspan="4" class="muted">النهاية العظمى</td>
      ${mainSubs.map((s) => `<td class="num"><b>${fmt(maxOf(s))}</b></td>`).join('')}
      <td class="num"><b>${fmt(rows.length ? rows[0].sumMax : 0)}</b></td>
      ${otherSubs.map((s) => `<td class="num"><b>${fmt(maxOf(s))}</b></td>`).join('')}
      <td></td></tr>
    <tr class="stmt-limits stmt-min">
      <td colspan="4" class="muted">النهاية الصغرى</td>
      ${mainSubs.map((s) => `<td class="num">${fmt(minOf(s))}</td>`).join('')}
      <td class="num">${fmt(rows.length ? rows[0].sumMin : 0)}</td>
      ${otherSubs.map((s) => `<td class="num">${fmt(minOf(s))}</td>`).join('')}
      <td></td></tr>`;

    const body = rows.length ? rows.map((r, i) => `<tr>
      <td class="num">${U.ar(i + 1)}</td>
      <td>${U.esc(r.student.name)}${r.student.inclusion ? ' ' + '<span style="font-size:9px;color:#7a1f2b;border:1px solid #7a1f2b;border-radius:3px;padding:0 3px;margin-inline-start:4px;white-space:nowrap">دمج</span>' : ''}</td>
      <td class="num">${r.student.seatNumber ? U.ar(r.student.seatNumber) : ''}</td>
      <td>${U.esc(cls ? cls.name : '')}</td>
      ${mainSubs.map((s) => `<td class="num${r.cells[s.id] === 'غ' ? ' stmt-absent' : ''}">${fmt(r.cells[s.id])}</td>`).join('')}
      <td class="num"><b>${fmt(r.total)}</b></td>
      ${otherSubs.map((s) => `<td class="num${r.cells[s.id] === 'غ' ? ' stmt-absent' : ''}">${fmt(r.cells[s.id])}</td>`).join('')}
      <td>${U.esc(r.verdict)}</td></tr>`).join('')
      : `<tr><td colspan="${subs.length + 6}" class="muted" style="text-align:center;padding:18px">مفيش تلاميذ في الفصل ده — ضيف تلاميذ الأول.</td></tr>`;

    return `
    <div class="card">
      <div class="card-head"><div><h3>بيان الدرجات</h3><div class="sub">كشف رصد درجات الفصل — نفس شكل كشف المدرسة الرسمي</div></div>
        <div class="row" style="gap:8px">
          ${(typeof Cols !== 'undefined' && Cols.buttonHTML) ? Cols.buttonHTML('statement') : ''}
          <button class="btn" data-action="stmt-print" type="button">طباعة الكشف</button>
          <button class="btn" data-action="stmt-excel" type="button">تصدير Excel</button>
        </div>
      </div>
      <div class="card-body">
        <div class="toolbar">
          <label class="inline-field"><span>الصف</span>
            <select class="inline" id="stGrade">${UI.options(gradesList, u.grade, 'كل الصفوف')}</select></label>
          <label class="inline-field"><span>الفصل</span>
            <select class="inline" id="stClass">${classes().map((c) => `<option value="${c.id}"${c.id === u.classId ? ' selected' : ''}>${U.esc(c.name)}</option>`).join('') || '<option value="">—</option>'}</select></label>
          <label class="inline-field"><span>الترم</span>
            <select class="inline" id="stTerm">
              <option value="1"${u.term === 1 ? ' selected' : ''}>الترم الأول</option>
              <option value="2"${u.term === 2 ? ' selected' : ''}>الترم الثاني</option>
            </select></label>
        </div>
      </div>
      <div class="card-body tight" style="overflow:auto">
        <table class="tbl stmt-tbl"><thead>${head}${maxRow}</thead><tbody>${body}</tbody></table>
      </div>
    </div>`;
  };

  App.bindStatement = function () {
    if (typeof Cols !== 'undefined' && Cols.bindAll) {
      Cols.bindAll({ statement: { cols: allCols(subjects()), onChange: () => App.render() } });
    }
    const g = document.getElementById('stGrade');
    const c = document.getElementById('stClass');
    const t = document.getElementById('stTerm');
    if (g) g.addEventListener('change', () => { ui().grade = g.value; ui().classId = ''; App.render(); });
    if (c) c.addEventListener('change', () => { ui().classId = c.value; App.render(); });
    if (t) t.addEventListener('change', () => { ui().term = Number(t.value) || 1; App.render(); });
  };

  /* ---- الطباعة ---- */
  function sheetHTML() {
    const u = ui();
    const cls = curClass();
    const st = App.state.settings || {};
    const subs = subjects();
    const rows = studentsOf(cls).map((x) => rowOf(x, u.term));
    const termName = u.term === 2 ? 'الفصل الدراسى الثانى' : 'الفصل الدراسى الأول';
    const gradeName = (cls && cls.grade) || u.grade || '';

    const pick = chosenCols(subs);
    const showSub = subs.filter((s2) => pick.has('sub:' + s2.id));
    const lead = BASE_COLS.filter((c) => pick.has(c.key));
    const leadCount = lead.length;
    const showSum = pick.has('sum');
    const showResult = pick.has('result');

    const th = lead.map((c) => `<th>${U.esc(c.label)}</th>`).join('')
      + showSub.map((s2) => `<th>${U.esc(s2.name)}</th>`).join('')
      + (showSum ? '<th>المجموع</th>' : '')
      + (showResult ? '<th>النتيجة</th>' : '');
    const limitsMax = `<tr class="limits limits-max"><td colspan="${leadCount}">النهاية العظمى</td>`
      + showSub.map((s2) => `<td>${fmt(maxOf(s2))}</td>`).join('')
      + (showSum ? `<td>${fmt(rows.length ? rows[0].sumMax : 0)}</td>` : '')
      + (showResult ? '<td></td>' : '') + '</tr>';
    const limitsMin = `<tr class="limits limits-min"><td colspan="${leadCount}">النهاية الصغرى</td>`
      + showSub.map((s2) => `<td>${fmt(minOf(s2))}</td>`).join('')
      + (showSum ? `<td>${fmt(rows.length ? rows[0].sumMin : 0)}</td>` : '')
      + (showResult ? '<td></td>' : '') + '</tr>';
    const body = rows.map((r, i) => `<tr>`
      + lead.map((c) => {
        if (c.key === 'no') return `<td>${U.ar(i + 1)}</td>`;
        if (c.key === 'name') return `<td class="name">${U.esc(r.student.name)}${r.student.inclusion ? ' <span style="font-size:7pt;color:#7a1f2b">(دمج)</span>' : ''}</td>`;
        if (c.key === 'seat') return `<td>${r.student.seatNumber ? U.ar(r.student.seatNumber) : ''}</td>`;
        return `<td>${U.esc(cls ? cls.name : '')}</td>`;
      }).join('')
      + showSub.map((s2) => `<td>${fmt(r.cells[s2.id])}</td>`).join('')
      + (showSum ? `<td><b>${fmt(r.total)}</b></td>` : '')
      + (showResult ? `<td>${U.esc(r.verdict)}</td>` : '')
      + '</tr>').join('');

    return `<div class="page stmt-page">
      <div class="stmt-head">
        <div class="stmt-loc">محافظة ${U.esc(st.governorate || '')}<br>إدارة ${U.esc(st.administration || '')}<br>مدرسة ${U.esc(st.schoolName || '')}</div>
        <div class="stmt-title">
          <div class="t">كشف رصد درجات ${termName} لتلاميذ ${U.esc(gradeName)}</div>
          <div class="s">العام الدراسى ${U.esc(U.ar(st.academicYear || ''))}م</div>
        </div>
      </div>
      <table class="p-tbl stmt-print">
        <thead>
          <tr>${th}</tr>
          ${limitsMax}
          ${limitsMin}
        </thead>
        <tbody>${body}</tbody>
      </table>
      <div class="stmt-sign">
        <div>مسئول الحاسب الآلى<br><b>${U.esc(st.computerOfficer || '')}</b></div>
        <div>رئيس الكنترول<br><b>${U.esc(st.controlHead || '')}</b></div>
        <div>رئيس اللجان<br><b>${U.esc(st.principal || '')}</b></div>
      </div>
    </div>`;
  }

  function printSheet() {
    const cls = curClass();
    if (!cls) return UI.toast('اختار فصل الأول', 'bad');
    Print.open(sheetHTML());
  }

  /* ---- تصدير Excel (جدول HTML بيفتح في Excel بنفس التنسيق) ---- */
  function exportExcel() {
    const cls = curClass();
    if (!cls) return UI.toast('اختار فصل الأول', 'bad');
    const u = ui();
    const st = App.state.settings || {};
    const subs = subjects();
    const rows = studentsOf(cls).map((x) => rowOf(x, u.term));
    const termName = u.term === 2 ? 'الفصل الدراسى الثانى' : 'الفصل الدراسى الأول';
    const esc = (v) => String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;');
    const cell = (v) => `<td style="border:1px solid #000;text-align:center">${esc(v)}</td>`;
    const pick = chosenCols(subs);
    const showSub = subs.filter((s2) => pick.has('sub:' + s2.id));
    const lead = BASE_COLS.filter((c) => pick.has(c.key));
    const showSum = pick.has('sum');
    const showResult = pick.has('result');
    const leadLabel = lead.map((c) => c.label);
    const head = `<tr style="background:#d9d9d9;font-weight:bold">`
      + leadLabel.map((l) => `<th style="border:1px solid #000;background:#d9d9d9">${esc(l)}</th>`).join('')
      + showSub.map((s2) => `<th style="border:1px solid #000;background:#d9d9d9">${esc(s2.name)}</th>`).join('')
      + (showSum ? '<th style="border:1px solid #000;background:#d9d9d9">المجموع</th>' : '')
      + (showResult ? '<th style="border:1px solid #000;background:#d9d9d9">النتيجة</th>' : '')
      + '</tr>';
    const limits = `<tr style="background:#f2f2f2">`
      + `<td style="border:1px solid #000;text-align:center" colspan="${lead.length}">النهاية العظمى</td>`
      + showSub.map((s2) => cell(maxOf(s2))).join('')
      + (showSum ? cell(rows.length ? rows[0].sumMax : 0) : '')
      + (showResult ? cell('') : '')
      + `</tr><tr style="background:#f2f2f2">`
      + `<td style="border:1px solid #000;text-align:center" colspan="${lead.length}">النهاية الصغرى</td>`
      + showSub.map((s2) => cell(minOf(s2))).join('')
      + (showSum ? cell(rows.length ? rows[0].sumMin : 0) : '')
      + (showResult ? cell('') : '')
      + `</tr>`;
    const body = rows.map((r, i) => `<tr>`
      + lead.map((c) => cell(c.key === 'no' ? i + 1 : c.key === 'name' ? r.student.name : c.key === 'seat' ? (r.student.seatNumber || '') : cls.name)).join('')
      + showSub.map((s2) => cell(r.cells[s2.id] === 'غ' ? 'غ' : r.cells[s2.id])).join('')
      + (showSum ? cell(r.total) : '')
      + (showResult ? cell(r.verdict) : '')
      + `</tr>`).join('');
    const colCount = lead.length + showSub.length + (showSum ? 1 : 0) + (showResult ? 1 : 0);
    const html = `<html dir="rtl"><head><meta charset="utf-8"></head><body>
      <table cellspacing="0" cellpadding="3" style="font-family:Arial;font-size:10pt">
        <tr><td colspan="${colCount}" style="text-align:center;font-size:12pt;font-weight:bold">كشف رصد درجات ${termName} لتلاميذ ${esc(cls.grade || u.grade || '')}</td></tr>
        <tr><td colspan="${colCount}" style="text-align:center">${esc(st.administration || '')} — ${esc(st.schoolName || '')} — العام الدراسى ${esc(U.ar(st.academicYear || ''))}م</td></tr>
        ${head}${limits}${body}
      </table></body></html>`;
    const blob = new Blob(['\ufeff' + html], { type: 'application/vnd.ms-excel;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'بيان الدرجات - ' + (cls.name || '') + ' - الترم ' + u.term + '.xls';
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
    UI.toast('تم تصدير الملف', 'ok');
  }

  Actions['stmt-print'] = printSheet;
  Actions['stmt-excel'] = exportExcel;

  return { printSheet, exportExcel, sheetHTML, rowOf, subjects, curClass, allCols };
})();
