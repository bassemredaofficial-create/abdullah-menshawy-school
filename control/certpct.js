/* ================= شهادة النسبة المئوية =================
   صفحة A4 لكل تلميذ بنفس هيكل النموذج الرسمي:
   الترويسة (محافظة/مديرية/إدارة/مدرسة/شئون الطلبة + الشعار) — العنوان —
   بيانات التلميذ — جدول المواد بأعمدة الفصل الدراسي الثاني ومتوسط الفصلين
   والدرجة النهائية — مواد غير مضافة (التربية الدينية) — صندوق نسبة الحضور
   والأنشطة — الحالة — سطر مجموع الدرجات المحددة — التوقيعات.

   الأعمدة (من اليمين): المادة | الاختبارات التحريرية | المواظبة والسلوك |
   التوقيعات | التقويم الأسبوعي | اختبار الفصل الدراسي الثاني |
   مجموع الفصل الدراسي الثاني | متوسط الفصلين | الدرجة النهائية.
*/
window.Screens = window.Screens || {};
window.Actions = window.Actions || {};

window.CertPct = (function () {
  const AR = '٠١٢٣٤٥٦٧٨٩';
  const ar = (v) => String(v == null ? '' : v).replace(/[0-9]/g, (d) => AR[+d]);
  const esc = (v) => String(v == null ? '' : v)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  function fmt(v) {
    if (v === '' || v === null || v === undefined) return '—';
    if (v === 'غ') return 'غ';
    const n = Number(v);
    if (!isFinite(n)) return esc(v);
    const r = Math.round(n * 10) / 10;
    const txt = Number.isInteger(r) ? String(r) : r.toFixed(1);
    return ar(txt.replace('.', '٫'));
  }

  const ui = () => (App.certPctUI = App.certPctUI || { grade: '', classId: '', studentId: 'all' });

  const subjects = () => (App.state.subjects || [])
    .filter((s) => s.active !== false)
    .sort((a, b) => (a.order || 0) - (b.order || 0));

  const isReligion = (s) => !!s.termFull || /الدين/.test(String(s.name || ''));
  const maxOf = (s) => Number(s.annualMax) || 0;
  const minOf = (s) => Number(s.annualMin) || 0;
  const compMax = (s, k) => Number((s.components || {})[k]) || 0;
  const examMax = (s) => (Number(s.exam) || 0) + (Number(s.practical) || 0);
  const num = (v) => (v === null || v === undefined || v === '' || v === 'غ') ? null
    : (isFinite(Number(v)) ? Number(v) : null);

  function gradesList() {
    const l = (App.state.settings && App.state.settings.grades) || [];
    if (l.length) return l;
    return Array.from(new Set((App.state.classes || []).map((c) => c.grade).filter(Boolean)));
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

  function recOf(sid, subId, term) {
    return (App.state.grades || []).find((g) => g.id === sid + '|' + subId + '|' + term) || null;
  }

  /* ---- تفصيل درجات ترم واحد: خمسة مكوّنات + المجموع من ١٠٠ ---- */
  function termParts(student, s, term) {
    const rec = recOf(student.id, s.id, term);
    const comp = (rec && rec.comp) || {};
    const combined = !!(rec && rec.mode === 'combined');
    const examAbsent = !!(rec && (rec.examAbsent || rec.exam === 'غ'));
    const monthly = combined ? null : num(comp.monthly);
    const behavior = combined ? null : num(comp.behavior);
    const homework = combined ? null : num(comp.homework);
    const weekly = combined ? null : num(comp.weekly);
    const ywTotal = combined ? num(rec && rec.yearWorkTotal) : null;
    const examCol = examAbsent ? null : ((num(rec && rec.exam) || 0) + (num(rec && rec.practical) || 0));
    let total = null;
    if (examAbsent) total = 'غ';
    else if (combined) {
      total = (ywTotal === null && examCol === null) ? null : (ywTotal || 0) + (examCol || 0);
    } else {
      const anyPart = [monthly, behavior, homework, weekly].some((p) => p !== null);
      total = (anyPart || examCol !== null)
        ? (monthly || 0) + (behavior || 0) + (homework || 0) + (weekly || 0) + (examCol || 0)
        : null;
    }
    return { monthly, behavior, homework, weekly, examCol, total, absent: examAbsent };
  }

  /* ---- حساب صف التلميذ كامل ---- */
  function calc(student) {
    const subs = subjects();
    const rows = subs.map((s) => {
      const p1 = termParts(student, s, 1);
      const p2 = termParts(student, s, 2);
      const rel = isReligion(s);
      let avg = null;
      if (rel) {
        avg = (typeof p2.total === 'number') ? p2.total : (typeof p1.total === 'number' ? p1.total : null);
      } else {
        const a = (typeof p1.total === 'number') ? p1.total : null;
        const b = (typeof p2.total === 'number') ? p2.total : null;
        if (a !== null && b !== null) avg = (a + b) / 2;
        else if (b !== null) avg = b;
        else if (a !== null) avg = a;
      }
      let final = '';
      if (p2.total === 'غ' || p1.total === 'غ') final = 'غ';
      else if (avg !== null) final = Math.round((avg * maxOf(s) / 100) * 10) / 10;
      const p1n = (typeof p1.total === 'number') ? p1.total : null;
      const p2n = (typeof p2.total === 'number') ? p2.total : null;
      return { s, p1, p2, rel, avg, final, p1n, p2n };
    });

    const main = rows.filter((r) => r.s.countsInTotal);
    const relRows = rows.filter((r) => r.rel && !r.s.countsInTotal);
    const actRows = rows.filter((r) => !r.s.countsInTotal && !r.rel);

    let total = 0, sumMax = 0, anyAbsent = false, sum2 = 0, sumAvg = 0, sum2Max = 0;
    main.forEach((r) => {
      sumMax += maxOf(r.s);
      sum2Max += 100;
      if (typeof r.p2n === 'number') sum2 += r.p2n;
      if (r.avg !== null) sumAvg += r.avg;
      if (r.final === 'غ') { anyAbsent = true; return; }
      if (typeof r.final === 'number') total += r.final;
    });
    const pct = sumMax ? Math.round((total / sumMax) * 1000) / 10 : 0;

    const failed = main.filter((r) => {
      if (r.final === 'غ') return true;
      if (typeof r.final !== 'number') return false;
      return r.final < minOf(r.s);
    });
    const relFail = relRows.filter((r) => typeof r.final === 'number' && maxOf(r.s) && (r.final / maxOf(r.s)) * 100 < 70);

    /* مجموع الدرجات المحددة (١٠٠٠): مجموع درجتي الفصلين لكل مادة أساسية على مقياس ١٠٠ */
    let fixedSum = 0, fixedMax = 0;
    main.forEach((r) => {
      fixedMax += 200;
      if (r.p1n !== null) fixedSum += r.p1n;
      if (r.p2n !== null) fixedSum += r.p2n;
    });

    return { rows, main, relRows, actRows, total: Math.round(total * 100) / 100, sumMax, pct, failed, relFail, anyAbsent, fixedSum, fixedMax,
      sum2: Math.round(sum2 * 100) / 100, sumAvg: Math.round(sumAvg * 100) / 100, sum2Max };
  }

  function gradeText(pct) {
    if (pct >= 85) return 'ممتاز';
    if (pct >= 75) return 'جيد جدًا';
    if (pct >= 65) return 'جيد';
    if (pct >= 50) return 'مقبول';
    return 'دون المستوى';
  }

  function nextGradeName(gradeName) {
    const list = gradesList();
    const i = list.findIndex((g) => g === gradeName);
    if (i >= 0 && i + 1 < list.length) return list[i + 1];
    return '';
  }

  function statusText(c, gradeName) {
    if (c.anyAbsent) return 'الطالب غائب عن بعض المواد — يستكمل';
    if (c.failed.length) return 'الطالب له دور ثانٍ في: ' + c.failed.map((r) => r.s.name).join('، ');
    if (c.relFail.length) return 'الطالب لم يحقق نسبة النجاح في: ' + c.relFail.map((r) => r.s.name).join('، ');
    const nx = nextGradeName(gradeName);
    return nx ? 'الطالب ناجح و منقول للصف ' + nx : 'الطالب ناجح';
  }

  function attendancePct(student) {
    const st = App.state.settings || {};
    const days = (Number(st.term1Days) || 93) + (Number(st.term2Days) || 90);
    let absence = 0;
    subjects().forEach((s) => {
      [1, 2].forEach((t) => {
        const rec = recOf(student.id, s.id, t);
        const a = num(rec && rec.absenceDays);
        if (a !== null && a > absence) absence = a;
      });
    });
    if (!days) return 100;
    return Math.max(0, Math.round(((days - absence) / days) * 1000) / 10);
  }

  /* ---- صفحة التلميذ ---- */
  function studentPage(student, cls, c) {
    const st = App.state.settings || {};
    const data = c || calc(student);
    const gradeName = (cls && cls.grade) || ui().grade || '';
    const year = st.academicYear ? String(st.academicYear) : '';
    const logoImg = (typeof Logo !== 'undefined' && Logo.img) ? Logo.img('./logo192.webp') : './logo192.webp';
    const att = attendancePct(student);

    const cell2 = (v, mx) => `<td class="v">${fmt(v)}<span class="mx">${fmt(mx)}</span></td>`;
    const bodyRows = data.main.map((r) => `<tr>
        <th class="sub">${esc(r.s.name)}</th>
        ${cell2(r.p2.monthly, compMax(r.s, 'monthly'))}
        ${cell2(r.p2.behavior, compMax(r.s, 'behavior'))}
        ${cell2(r.p2.homework, compMax(r.s, 'homework'))}
        ${cell2(r.p2.weekly, compMax(r.s, 'weekly'))}
        ${cell2(r.p2.examCol, examMax(r.s))}
        ${cell2(r.p2.total, 100)}
        ${cell2(r.avg === null ? '' : r.avg, 100)}
        ${cell2(r.final, maxOf(r.s))}
      </tr>`).join('');

    const relRow = data.relRows.map((r) => `<tr class="rel">
        <th class="sub">${esc(r.s.name)}</th>
        ${cell2(r.p2.monthly, compMax(r.s, 'monthly'))}
        ${cell2(r.p2.behavior, compMax(r.s, 'behavior'))}
        ${cell2(r.p2.homework, compMax(r.s, 'homework'))}
        ${cell2(r.p2.weekly, compMax(r.s, 'weekly'))}
        ${cell2(r.p2.examCol, examMax(r.s))}
        ${cell2(r.p2.total, 100)}
        ${cell2(r.avg, 100)}
        ${cell2(r.final, maxOf(r.s))}
      </tr>`).join('');

    const actCells = data.actRows.map((r) => `<td class="act-name">${esc(r.s.name)}</td><td class="act-val">${fmt(r.final)}<span class="mx">${fmt(maxOf(r.s))}</span></td>`).join('');
    const actRowsHTML = [];
    for (let i = 0; i < actCells.length; i += 4) { /* two activity pairs per row */ }

    const actPairs = [];
    for (let i = 0; i < data.actRows.length; i += 2) {
      const a = data.actRows[i], b = data.actRows[i + 1];
      actPairs.push(`<tr>
        <td class="act-name">${esc(a.s.name)}</td><td class="act-val">${fmt(a.final)}<span class="mx">${fmt(maxOf(a.s))}</span></td>
        ${b ? `<td class="act-name">${esc(b.s.name)}</td><td class="act-val">${fmt(b.final)}<span class="mx">${fmt(maxOf(b.s))}</span></td>` : '<td colspan="2"></td>'}
      </tr>`);
    }

    return `<div class="page pct-page">
      <div class="pct-top">
        <div class="pct-loc">
          <div>محافظة ${esc(st.governorate || '')}</div>
          <div>مديرية التربية والتعليم</div>
          <div>إدارة ${esc(st.administration || '')}</div>
          <div>مدرسة ${esc(st.schoolName || '')}</div>
          <div>إدارة شئون الطلبة والامتحانات</div>
        </div>
        ${logoImg ? `<div class="pct-logo"><img src="${esc(logoImg)}" alt=""></div>` : ''}
      </div>

      <div class="pct-title">
        <div class="t1">شهادة النسبة المئوية</div>
        <div class="t2">الصف ${esc(gradeName)} — العام الدراسي ${esc(ar(year))} م</div>
      </div>

      <table class="pct-info">
        <tr>
          <th>اسم الطالب</th><td class="wide">${esc(student.name || '')}${student.inclusion ? ' <span class="pct-inc">دمج</span>' : ''}</td>
          <th>رقم الجلوس</th><td>${student.seatNumber ? esc(ar(student.seatNumber)) : '—'}</td>
          <th>الفصل</th><td>${esc(cls ? cls.name : '')}</td>
        </tr>
      </table>

      <table class="pct-tbl">
        <thead>
          <tr>
            <th rowspan="2" class="sub-h">المادة</th>
            <th colspan="4">أعمال السنة</th>
            <th rowspan="2">اختبار الفصل<br>الدراسي الثاني</th>
            <th rowspan="2">مجموع الفصل<br>الدراسي الثاني</th>
            <th rowspan="2">متوسط<br>الفصلين</th>
            <th rowspan="2">الدرجة<br>النهائية</th>
          </tr>
          <tr>
            <th>الاختبارات<br>التحريرية</th>
            <th>المواظبة<br>والسلوك</th>
            <th>التوقيعات</th>
            <th>التقويم<br>الأسبوعي</th>
          </tr>
        </thead>
        <tbody>
          ${bodyRows}
          <tr class="tot">
            <th class="sub">المجموع</th>
            <td colspan="5"></td>
            <td class="v">${fmt(data.sum2)}<span class="mx">${fmt(data.sum2Max)}</span></td>
            <td class="v">${fmt(data.sumAvg)}<span class="mx">${fmt(data.sum2Max)}</span></td>
            <td class="v">${fmt(data.total)}<span class="mx">${fmt(data.sumMax)}</span></td>
          </tr>
        </tbody>
      </table>

      ${data.relRows.length ? `<div class="pct-sec-title">مواد غير مضافة</div>
      <table class="pct-tbl small">
        <tbody>
          ${relRow}
        </tbody>
      </table>
      <div class="pct-note">(يشترط النجاح في مادة التربية الدينية حصول الطالب على ٧٠٪ على الأقل من الدرجة النهائية)</div>` : ''}

      <div class="pct-act">
        <div class="pct-att">النسبة المئوية للحضور ${fmt(att)}٪</div>
        ${data.actRows.length ? `<table class="pct-act-tbl"><tbody>${actPairs.join('')}</tbody></table>` : ''}
      </div>

      <table class="pct-state">
        <tr><th>الحالة</th><td>${esc(statusText(data, gradeName))}</td><td class="pct-gr"><b>${fmt(data.pct)}٪</b> — ${esc(gradeText(data.pct))}</td></tr>
      </table>

      <div class="pct-fixed">مجموع درجات محددة (١٠٠٠): ${fmt(data.fixedSum)} — (الاختبارات التحريرية + المواظبة والسلوك + التقويم الأسبوعي + اختبار الفصل الدراسي الأول)</div>

      <div class="pct-sign">
        <div><span>معلّم المادة</span><b></b></div>
        <div><span>رئيس الكنترول</span><b>${esc(st.controlHead || '')}</b></div>
        <div><span>مسئول الحاسب الآلي</span><b>${esc(st.computerOfficer || '')}</b></div>
        <div><span>مدير المدرسة</span><b>${esc(st.principal || '')}</b></div>
      </div>
    </div>`;
  }

  function css() {
    return `<style>
      .pct-page{background:#fff;color:#111;font-family:'Cairo',Arial,sans-serif;padding:8mm 8mm 6mm;box-sizing:border-box;display:flex;flex-direction:column;min-height:281mm}
      .pct-page .pct-top{display:flex;align-items:flex-start;justify-content:space-between;gap:10px;border-bottom:2px solid #1b3a2b;padding-bottom:6px;margin-bottom:6px}
      .pct-page .pct-loc{font-size:12.5px;line-height:1.75;text-align:right;font-weight:700;flex:1}
      .pct-page .pct-logo img{width:22mm;height:22mm;object-fit:contain}
      .pct-page .pct-title{text-align:center;margin:6px 0 8px}
      .pct-page .pct-title .t1{display:inline-block;font-size:19px;font-weight:800;border:1.5px solid #111;border-radius:4px;padding:3px 22px}
      .pct-page .pct-title .t2{font-size:12.5px;font-weight:700;margin-top:5px}
      .pct-page table{width:100%;border-collapse:collapse}
      .pct-page .pct-info th,.pct-page .pct-info td{border:1px solid #333;padding:5px 6px;font-size:12px;text-align:center}
      .pct-page .pct-info th{background:#f1f1f1;font-weight:700;width:78px}
      .pct-page .pct-info td.wide{text-align:right;font-weight:700}
      .pct-page .pct-inc{font-size:9px;color:#7a1f2b;border:1px solid #7a1f2b;border-radius:3px;padding:0 4px;margin-inline-start:6px}
      .pct-page .pct-tbl{margin-top:8px}
      .pct-page .pct-tbl th,.pct-page .pct-tbl td{border:1px solid #333;padding:3px 2px;font-size:10.5px;text-align:center;line-height:1.25}
      .pct-page .pct-tbl thead th{background:#e9efe9;font-weight:700;font-size:10px}
      .pct-page .pct-tbl th.sub{background:#f6f6f2;font-weight:700;text-align:right;padding-right:5px;font-size:11px;white-space:nowrap}
      .pct-page .pct-tbl td.v{font-weight:700;font-size:11px}
      .pct-page .pct-tbl td.v .mx{display:block;font-weight:400;font-size:9px;color:#555;border-top:1px dotted #bbb;margin-top:1px}
      .pct-page .pct-tbl tr.tot td,.pct-page .pct-tbl tr.tot th{background:#efe6cf;font-weight:700}
      .pct-page .pct-tbl.small td,.pct-page .pct-tbl.small th{font-size:10px}
      .pct-page .pct-sec-title{text-align:center;font-weight:800;font-size:12px;margin:8px 0 3px;background:#e9efe9;border:1px solid #333;padding:2px}
      .pct-page .pct-note{font-size:10px;text-align:center;margin-top:3px;font-weight:600}
      .pct-page .pct-act{margin-top:8px;border:1.5px solid #111;border-radius:4px;padding:5px 7px}
      .pct-page .pct-att{text-align:center;font-weight:800;font-size:12px;border-bottom:1px solid #999;padding-bottom:3px;margin-bottom:4px}
      .pct-page .pct-act-tbl th,.pct-page .pct-act-tbl td{border:1px solid #333;padding:2px 4px;font-size:10px;text-align:center}
      .pct-page .pct-act-tbl td.act-name{text-align:right;font-weight:600;background:#f8f8f4;width:30%}
      .pct-page .pct-act-tbl td.act-val{font-weight:700}
      .pct-page .pct-act-tbl td.act-val .mx{font-weight:400;font-size:8.5px;color:#555}
      .pct-page .pct-state{margin-top:8px}
      .pct-page .pct-state th,.pct-page .pct-state td{border:1px solid #333;padding:6px;font-size:12.5px;text-align:center}
      .pct-page .pct-state th{background:#e9efe9;width:80px;font-weight:800}
      .pct-page .pct-state td{text-align:right;font-weight:700}
      .pct-page .pct-state td.pct-gr{text-align:center;width:150px;font-weight:700;background:#fcfcf5}
      .pct-page .pct-fixed{margin-top:6px;border:1px solid #333;padding:5px 8px;font-size:10.5px;font-weight:600;text-align:center}
      .pct-page .pct-sign{display:flex;justify-content:space-between;margin-top:auto;padding-top:14px;font-size:11.5px;text-align:center}
      .pct-page .pct-sign div{width:24%}
      .pct-page .pct-sign span{display:block;color:#333;margin-bottom:16px;font-weight:600}
      .pct-page .pct-sign b{display:block;border-top:1px dotted #555;padding-top:3px;min-height:14px;font-weight:700}
      .pct-preview-wrap{overflow:auto;background:#e9e6df;padding:12px;border-radius:10px}
      .pct-preview{background:#fff;width:210mm;min-height:297mm;padding:0;margin:0 auto;box-shadow:0 4px 18px rgba(0,0,0,.18);transform-origin:top center}
      @media (max-width:1100px){.pct-preview{transform:scale(.7);margin-bottom:-85mm}}
      @media print{
        @page{size:A4 portrait;margin:6mm}
        .page.pct-page{width:198mm!important;min-height:285mm!important;max-height:285mm;overflow:hidden;box-shadow:none;margin:0;padding:0;page-break-after:always;break-after:page}
        .page.pct-page:last-child{page-break-after:auto;break-after:auto}
        .print-bar{display:none!important}
      }
    </style>`;
  }

  function pagesHTML(students, cls) {
    return css() + students.map((s) => studentPage(s, cls)).join('');
  }

  function selected() {
    const u = ui();
    const cls = curClass();
    const list = studentsOf(cls);
    if (u.studentId && u.studentId !== 'all') {
      const one = list.find((s) => s.id === u.studentId);
      return one ? [one] : [];
    }
    return list;
  }

  /* ---- الشاشة ---- */
  Screens.certpct = function () {
    const u = ui();
    const cls = curClass();
    if (cls && u.classId !== cls.id) u.classId = cls.id;
    const list = studentsOf(cls);
    const chosen = selected();
    const preview = chosen.length
      ? `<div class="pct-preview">${studentPage(chosen[0], cls)}</div>`
      : `<div class="alert alert-warn">مفيش تلاميذ في الفصل ده.</div>`;

    return `${css()}
      <div class="card">
        <div class="card-head">
          <div><h3>شهادة النسبة المئوية</h3><div class="sub">صفحة A4 لكل تلميذ — النسبة والتقدير والدرجة النهائية لكل مادة</div></div>
          <div class="row" style="gap:8px">
            <button class="btn" data-action="pct-excel" type="button">تصدير Excel</button>
            <button class="btn btn-primary" data-action="pct-print" type="button">طباعة الشهادة</button>
          </div>
        </div>
        <div class="card-body">
          <div class="toolbar">
            <label class="inline-field"><span>الصف</span>
              <select class="inline" id="cpGrade">${UI.options(gradesList(), u.grade, 'كل الصفوف')}</select></label>
            <label class="inline-field"><span>الفصل</span>
              <select class="inline" id="cpClass">${UI.options(classes().map((c) => ({ value: c.id, label: c.name })), u.classId, 'كل الفصول')}</select></label>
            <label class="inline-field"><span>التلميذ</span>
              <select class="inline" id="cpStudent">
                <option value="all"${u.studentId === 'all' ? ' selected' : ''}>الفصل كله (${U.ar(list.length)} تلميذ)</option>
                ${list.map((s) => `<option value="${esc(s.id)}"${u.studentId === s.id ? ' selected' : ''}>${esc(s.name)}</option>`).join('')}
              </select></label>
          </div>
          <div class="alert alert-info" style="margin:10px 0">
            هيتطبع ${U.ar(chosen.length)} شهادة، صفحة A4 لكل تلميذ. المعاينة تحت لأول تلميذ في الاختيار.
          </div>
          <div class="pct-preview-wrap">${preview}</div>
        </div>
      </div>`;
  };

  App.bindCertpct = function () {
    const g = document.getElementById('cpGrade');
    const c = document.getElementById('cpClass');
    const s = document.getElementById('cpStudent');
    if (g) g.addEventListener('change', () => { ui().grade = g.value; ui().classId = ''; ui().studentId = 'all'; App.render(); });
    if (c) c.addEventListener('change', () => { ui().classId = c.value; ui().studentId = 'all'; App.render(); });
    if (s) s.addEventListener('change', () => { ui().studentId = s.value; App.render(); });
  };

  function printSelected() {
    const cls = curClass();
    const list = selected();
    if (!cls || !list.length) return UI.toast('اختار فصل فيه تلاميذ الأول', 'bad');
    Print.open(pagesHTML(list, cls));
  }
  Actions['pct-print'] = printSelected;

  function exportExcel() {
    const cls = curClass();
    const list = selected();
    if (!cls || !list.length) return UI.toast('اختار فصل فيه تلاميذ الأول', 'bad');
    const cell = (v, b) => `<td style="border:1px solid #000;text-align:center${b ? ';font-weight:bold' : ''}">${esc(v)}</td>`;
    const subs = subjects();
    const head = `<tr style="background:#d9d9d9;font-weight:bold">`
      + ['م', 'اسم الطالب', 'رقم الجلوس', 'الفصل']
      + subs.map((s) => `<th style="border:1px solid #000">${esc(s.name)}</th>`).join('')
      + ['المجموع', 'النهاية العظمى', 'النسبة المئوية', 'التقدير', 'الحالة', 'نسبة الحضور'].map((h) => `<th style="border:1px solid #000">${esc(h)}</th>`).join('')
      + '</tr>';
    const body = list.map((st, i) => {
      const c = calc(st);
      const bySub = {};
      c.rows.forEach((r) => { bySub[r.s.id] = r.final; });
      return `<tr>${cell(i + 1)}${cell(st.name)}${cell(st.seatNumber || '')}${cell(cls.name)}`
        + subs.map((s) => cell(bySub[s.id] === undefined ? '' : bySub[s.id])).join('')
        + cell(c.total, 1) + cell(c.sumMax) + cell(c.pct) + cell(gradeText(c.pct)) + cell(statusText(c, cls.grade)) + cell(attendancePct(st))
        + '</tr>';
    }).join('');
    const html = `<html dir="rtl"><head><meta charset="utf-8"></head><body><table dir="rtl" style="border-collapse:collapse;font-family:Arial">`
      + `<tr><td colspan="${6 + subs.length}" style="font-size:16px;font-weight:bold;text-align:center">شهادة النسبة المئوية — ${esc(cls.grade || '')} — ${esc(cls.name || '')}</td></tr>`
      + head + body + '</table></body></html>';
    const blob = new Blob(['\ufeff' + html], { type: 'application/vnd.ms-excel;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'شهادة النسبة المئوية - ' + (cls.name || '') + '.xls';
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
    UI.toast('تم تصدير الملف', 'ok');
  }
  Actions['pct-excel'] = exportExcel;

  return { studentPage, pagesHTML, printSelected, exportExcel, calc, curClass, studentsOf };
})();
