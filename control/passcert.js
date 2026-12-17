/* ================= بيان نجاح =================
   صفحة A4 لكل تلميذ بنفس هيكل النموذج الرسمي:
   رأس (محافظة/إدارة/مدرسة + اللوجو) — العنوان — بيانات التلميذ —
   النص الرسمي — جدول المواد (النهاية العظمى/الصغرى/درجة التلميذ/التقدير) —
   المجموع بالحروف والنسبة والنتيجة — سطر ولي الأمر — التوقيعات.

   الحساب كله من نفس محرّك «بيان الدرجات» (Statement.rowOf) عشان الأرقام تتطابق.
*/
window.Screens = window.Screens || {};
window.Actions = window.Actions || {};

window.PassCert = (function () {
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

  /* ---- تفقيط: المجموع بالحروف ---- */
  const ONES = ['', 'واحد', 'اثنان', 'ثلاثة', 'أربعة', 'خمسة', 'ستة', 'سبعة', 'ثمانية', 'تسعة'];
  const TEENS = ['عشرة', 'أحد عشر', 'اثنا عشر', 'ثلاثة عشر', 'أربعة عشر', 'خمسة عشر', 'ستة عشر', 'سبعة عشر', 'ثمانية عشر', 'تسعة عشر'];
  const TENS = ['', 'عشرة', 'عشرون', 'ثلاثون', 'أربعون', 'خمسون', 'ستون', 'سبعون', 'ثمانون', 'تسعون'];
  const HUND = ['', 'مائة', 'مائتان', 'ثلاثمائة', 'أربعمائة', 'خمسمائة', 'ستمائة', 'سبعمائة', 'ثمانمائة', 'تسعمائة'];

  function under1000(n) {
    const h = Math.floor(n / 100);
    const r = n % 100;
    const parts = [];
    if (h) parts.push(HUND[h]);
    if (r) {
      if (r < 10) parts.push(ONES[r]);
      else if (r < 20) parts.push(TEENS[r - 10]);
      else {
        const t = Math.floor(r / 10), o = r % 10;
        parts.push(o ? ONES[o] + ' و' + TENS[t] : TENS[t]);
      }
    }
    return parts.join(' و');
  }

  function words(v) {
    const n = Math.floor(Number(v) || 0);
    if (!n) return 'صفر';
    const th = Math.floor(n / 1000);
    const rest = n % 1000;
    const parts = [];
    if (th) {
      if (th === 1) parts.push('ألف');
      else if (th === 2) parts.push('ألفان');
      else if (th <= 10) parts.push(under1000(th) + ' آلاف');
      else parts.push(under1000(th) + ' ألف');
    }
    if (rest) parts.push(under1000(rest));
    return parts.join(' و');
  }

  function tafqeet(v) {
    if (v === '' || v === null || v === undefined || v === 'غ') return '—';
    const n = Number(v);
    if (!isFinite(n)) return '—';
    const whole = Math.floor(n);
    const frac = Math.round((n - whole) * 10);
    let txt = words(whole);
    if (frac === 5) txt += ' ونصف';
    else if (frac === 2 || frac === 3) txt += ' و' + words(frac) + ' من عشرة';
    else if (frac) txt += ' و' + words(frac) + ' من عشرة';
    return txt;
  }

  /* ---- بيانات الشاشة ---- */
  const ui = () => (App.passCertUI = App.passCertUI || { grade: '', classId: '', term: 1, studentId: 'all' });

  /* أعمدة البيان: المواد إجبارية (ورقة رسمية)، والاختيار للزيادات بس */
  const EXTRA_COLS = [
    { key: 'birth', label: 'تاريخ الميلاد' },
    { key: 'class', label: 'الفصل' },
    { key: 'grade', label: 'الصف' },
    { key: 'guardian', label: 'ولي الأمر' },
    { key: 'phone', label: 'تليفون ولي الأمر', defaultOff: true },
    { key: 'inclusion', label: 'نوع ودرجة الدمج', defaultOff: true }
  ];
  const extrasOn = () => {
    const keys = (typeof Cols !== 'undefined' && Cols.enabled) ? Cols.enabled('passcert', EXTRA_COLS) : EXTRA_COLS.map((c) => c.key);
    return { birth: keys.includes('birth'), class: keys.includes('class'), grade: keys.includes('grade'), guardian: keys.includes('guardian'), phone: keys.includes('phone'), inclusion: keys.includes('inclusion') };
  };

  const subjects = () => (App.state.subjects || [])
    .filter((s) => s.active !== false)
    .sort((a, b) => (a.order || 0) - (b.order || 0));

  function gradesList() {
    const list = (App.state.settings && App.state.settings.grades) || [];
    if (list.length) return list;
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

  const termFull = (s) => !!s.termFull || /الدين/.test(String(s.name || ''));
  const maxOf = (s) => (Number(s.annualMax) || 0) / (termFull(s) ? 1 : 2);
  const minOf = (s) => (Number(s.annualMin) || 0) / (termFull(s) ? 1 : 2);

  function gradeText(value, max, min) {
    if (value === 'غ') return 'غ';
    if (value === '' || value === null || value === undefined) return '—';
    const v = Number(value);
    if (!max) return '—';
    if (v === 0 || v < min) return 'دون المستوى';
    if (v <= max * 0.649) return 'مقبول';
    if (v <= max * 0.749) return 'جيد';
    if (v <= max * 0.849) return 'جيد جدًا';
    return 'ممتاز';
  }

  function rowOf(student, term) {
    return Statement.rowOf(student, term);
  }

  function dateShort(v) {
    if (!v) return '—';
    const m = String(v).match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return esc(v);
    return ar(m[3] + '/' + m[2] + '/' + m[1]);
  }

  /* ---- صفحة التلميذ ---- */
  function studentPage(student, cls, term, opts) {
    const o = opts || {};
    const st = App.state.settings || {};
    const subs = o.subs || subjects();
    const row = rowOf(student, term);
    const ex = extrasOn();
    const gradeName = (cls && cls.grade) || ui().grade || '';
    const termName = term === 2 ? 'الفصل الدراسي الثاني' : 'الفصل الدراسي الأول';
    const year = U.ar(st.academicYear || '');

    const th = subs.map((s) => `<th>${esc(s.name)}</th>`).join('');
    const maxCells = subs.map((s) => `<td>${fmt(maxOf(s))}</td>`).join('');
    const minCells = subs.map((s) => `<td>${fmt(minOf(s))}</td>`).join('');
    const markCells = subs.map((s) => `<td>${fmt(row.cells[s.id])}</td>`).join('');
    const gradeCells = subs.map((s) => `<td>${esc(gradeText(row.cells[s.id], maxOf(s), minOf(s)))}</td>`).join('');

    const failed = subs
      .filter((s) => s.countsInTotal)
      .filter((s) => {
        const v = row.cells[s.id];
        if (v === 'غ') return true;
        if (v === '' || v === null) return false;
        return Number(v) < minOf(s);
      })
      .map((s) => s.name);

    const result = row.total === 'غ'
      ? 'غياب'
      : (failed.length ? 'دور ثانٍ في: ' + failed.map(esc).join('، ') : 'ناجح');
    const pct = (row.sumMax && row.total !== '' && row.total !== 'غ')
      ? fmt(Math.round((Number(row.total) / Number(row.sumMax)) * 1000) / 10) + '٪'
      : '—';

    return `<div class="page cert-page">
      <div class="cert-top">
        <div class="cert-loc">
          <div>محافظة ${esc(st.governorate || '')}</div>
          <div>إدارة ${esc(st.administration || '')}</div>
          <div>مدرسة ${esc(st.schoolName || '')}</div>
        </div>
        <div class="cert-logo"><img src="${(typeof Logo !== 'undefined' && Logo.img) ? Logo.img('./logo192.webp') : './logo192.webp'}" alt=""></div>
        <div class="cert-title">
          <div class="t1">بيان نجاح لصف العام</div>
          <div class="t2">${esc(gradeName)}</div>
          <div class="t3">العام الدراسي ${year ? esc(String(st.academicYear)) : '—'} م</div>
        </div>
      </div>

      <table class="cert-info">
        <tr>
          <th>اسم التلميذ</th><td class="wide">${esc(student.name || '')}${student.inclusion ? ' <span class="cert-inc">دمج</span>' : ''}</td>
          ${ex.birth ? `<th>تاريخ الميلاد</th><td>${dateShort(student.birthDate)}</td>` : ''}
          <th>رقم الجلوس</th><td>${student.seatNumber ? ar(student.seatNumber) : '—'}</td>
        </tr>
        ${(ex.class || ex.grade || ex.guardian || ex.phone || (ex.inclusion && student.inclusion)) ? `<tr>
          ${ex.class ? `<th>الفصل</th><td>${esc(cls ? cls.name : '')}</td>` : ''}
          ${ex.grade ? `<th>الصف</th><td colspan="${(ex.class ? 1 : 3)}">${esc(gradeName)}</td>` : ''}
          ${ex.guardian ? `<th>ولي الأمر</th><td>${esc(student.guardianName || '—')}</td>` : ''}
          ${ex.phone ? `<th>تليفون ولي الأمر</th><td>${esc(student.guardianPhone || '—')}</td>` : ''}
          ${(ex.inclusion && student.inclusion) ? `<th>الدمج</th><td>${esc((student.inclusionType || '') + (student.inclusionDegree ? ' — ' + student.inclusionDegree : ''))}</td>` : ''}
        </tr>` : ''}
      </table>

      <p class="cert-lead">بالكشف في سجلات المدرسة وجد أن التلميذ مقيد بالمدرسة بالصف <b>${esc(gradeName)}</b>
        وبيان نتيجته (<b>${esc(termName)}</b>) كالآتي:</p>

      <table class="cert-tbl">
        <thead><tr><th class="sub-h">المادة</th>${th}<th class="sum-h">المجموع</th></tr></thead>
        <tbody>
          <tr><th>النهاية العظمى</th>${maxCells}<td class="sum">${fmt(row.sumMax)}</td></tr>
          <tr><th>النهاية الصغرى</th>${minCells}<td class="sum">${fmt(row.sumMin)}</td></tr>
          <tr class="marks"><th>درجة التلميذ</th>${markCells}<td class="sum"><b>${fmt(row.total)}</b></td></tr>
          <tr><th>التقدير</th>${gradeCells}<td class="sum">${esc(row.verdict || '—')}</td></tr>
        </tbody>
      </table>

      <table class="cert-sum">
        <tr>
          <th>المجموع بالحروف</th><td class="wide">${esc(tafqeet(row.total))}</td>
          <th>النسبة المئوية</th><td>${pct}</td>
          <th>النتيجة</th><td class="res">${result}</td>
        </tr>
      </table>

      <p class="cert-note">وقد استخرج هذا البيان بناء على طلب ولي الأمر.</p>
      <div class="cert-notes"><span>ملاحظات:</span><div class="lines"></div></div>
      <div class="cert-issued">حُرِّر في ${ar(new Date().toLocaleDateString('ar-EG-u-nu-latn', { timeZone: 'Africa/Cairo' }).replace(/\//g, '/'))}</div>

      <div class="cert-sign">
        <div><span>مسئول الحاسب الآلي</span><b>${esc(st.computerOfficer || '')}</b></div>
        <div><span>رئيس الكنترول</span><b>${esc(st.controlHead || '')}</b></div>
        <div><span>مدير المدرسة</span><b>${esc(st.principal || '')}</b></div>
      </div>
    </div>`;
  }

  function css() {
    return `<style>
      .cert-page{background:#fff;color:#111;font-family:'Cairo',Arial,sans-serif;padding:10mm 10mm 8mm;box-sizing:border-box;display:flex;flex-direction:column;min-height:262mm;border:2px solid var(--maroon,#1b3a2b);border-radius:2px;box-shadow:inset 0 0 0 4px #fff,inset 0 0 0 5px var(--gold,#b08b3e)}
      .cert-page .cert-top{display:flex;align-items:center;justify-content:space-between;gap:12px;border-bottom:3px double var(--maroon,#1b3a2b);padding-bottom:10px;margin-bottom:14px}
      .cert-page .cert-loc{font-size:13px;line-height:1.8;text-align:right;min-width:30%;font-weight:600}
      .cert-page .cert-logo img{width:84px;height:84px;object-fit:contain}
      .cert-page .cert-title{text-align:center;flex:1}
      .cert-page .cert-title .t1{font-size:20px;font-weight:800;letter-spacing:.2px}
      .cert-page .cert-title .t2{font-size:17px;font-weight:700;margin-top:4px}
      .cert-page .cert-title .t3{font-size:13px;margin-top:4px}
      .cert-page table{width:100%;border-collapse:collapse}
      .cert-page .cert-info{margin:8px 0 12px}
      .cert-page .cert-info th,.cert-page .cert-info td{border:1px solid #333;padding:7px 8px;font-size:13px;text-align:center}
      .cert-page .cert-info th{background:#f1f1f1;width:90px;font-weight:700}
      .cert-page .cert-info td.wide{text-align:right;font-weight:700}
      .cert-page .cert-inc{font-size:9px;color:#7a1f2b;border:1px solid #7a1f2b;border-radius:3px;padding:0 4px;margin-inline-start:6px;font-weight:600}
      .cert-page .cert-lead{font-size:13.5px;line-height:2.1;margin:8px 0 12px;text-align:justify}
      .cert-page .cert-tbl th,.cert-page .cert-tbl td{border:1px solid #333;padding:6px 3px;font-size:11px;text-align:center}
      .cert-page .cert-tbl thead th{background:#e6efe9;font-weight:700;font-size:10.5px;line-height:1.35}
      .cert-page .cert-tbl tbody th{background:#f6f6f2;font-weight:700;font-size:10.5px;white-space:nowrap}
      .cert-page .cert-tbl tr.marks td{font-weight:700;background:#fcfcf5}
      .cert-page .cert-tbl .sum-h,.cert-page .cert-tbl .sum{background:#efe6cf;font-weight:700}
      .cert-page .cert-sum{margin-top:14px}
      .cert-page .cert-sum th,.cert-page .cert-sum td{border:1px solid #333;padding:8px 8px;font-size:13px;text-align:center}
      .cert-page .cert-sum th{background:#f1f1f1;width:110px;font-weight:700}
      .cert-page .cert-sum td.wide{text-align:right}
      .cert-page .cert-sum td.res{font-weight:700}
      .cert-page .cert-notes{margin-top:16px;border:1px solid #999;border-radius:4px;padding:10px 12px;font-size:12px;min-height:45mm;flex:1;display:flex;gap:10px}
      .cert-page .cert-notes span{font-weight:700;white-space:nowrap}
      .cert-page .cert-notes .lines{flex:1;background:repeating-linear-gradient(to bottom,transparent 0 22px,#ddd 22px 23px)}
      .cert-page .cert-issued{margin-top:10px;font-size:12px;text-align:left;color:#333}
      .cert-page .cert-note{font-size:13px;margin:18px 0 0;text-align:center;font-weight:700}
      .cert-page .cert-sign{display:flex;justify-content:space-between;margin-top:18px;padding-top:0;font-size:12.5px;text-align:center}
      .cert-page .cert-sign div{width:31%}
      .cert-page .cert-sign span{display:block;color:#444;margin-bottom:18px}
      .cert-page .cert-sign b{display:block;border-top:1px dotted #555;padding-top:4px}
      .cert-preview-wrap{overflow:auto;background:#e9e6df;padding:12px;border-radius:10px}
      .cert-preview{background:#fff;width:210mm;min-height:290mm;padding:12mm;margin:0 auto;box-shadow:0 4px 18px rgba(0,0,0,.18);transform-origin:top center}
      @media (max-width:1100px){.cert-preview{transform:scale(.72);margin-bottom:-80mm}}
      @media print{
        @page{size:A4 portrait;margin:12mm}
        .page.cert-page{width:186mm!important;min-height:264mm!important;max-height:264mm;overflow:hidden;box-shadow:none;margin:0;padding:8mm 8mm 6mm;page-break-after:always;break-after:page}
        .page.cert-page:last-child{page-break-after:auto;break-after:auto}
        .print-bar{display:none!important}
      }
    </style>`;
  }

  function pagesHTML(students, cls, term) {
    const subs = subjects();
    return css() + students.map((s) => studentPage(s, cls, term, { subs })).join('');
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
  Screens.passcert = function () {
    const u = ui();
    const cls = curClass();
    if (cls && u.classId !== cls.id) u.classId = cls.id;
    const list = studentsOf(cls);
    const chosen = selected();
    const preview = chosen.length
      ? `<div class="cert-preview">${studentPage(chosen[0], cls, u.term, {})}</div>`
      : `<div class="alert alert-warn">مفيش تلاميذ في الفصل ده.</div>`;

    return `${css()}
      <div class="card">
        <div class="card-head">
          <div><h3>بيان نجاح</h3><div class="sub">صفحة A4 لكل تلميذ بنفس هيكل النموذج الرسمي</div></div>
          <div class="row" style="gap:8px">
            ${(typeof Cols !== 'undefined' && Cols.buttonHTML) ? Cols.buttonHTML('passcert') : ''}
            <button class="btn btn-primary" data-action="cert-print" type="button">طباعة البيان</button>
          </div>
        </div>
        <div class="card-body">
          <div class="toolbar">
            <label class="inline-field"><span>الصف</span>
              <select class="inline" id="pcGrade">${UI.options(gradesList(), u.grade, 'كل الصفوف')}</select></label>
            <label class="inline-field"><span>الفصل</span>
              <select class="inline" id="pcClass">${UI.options(classes().map((c) => ({ value: c.id, label: c.name })), u.classId, 'كل الفصول')}</select></label>
            <label class="inline-field"><span>الترم</span>
              <select class="inline" id="pcTerm">
                <option value="1"${u.term === 1 ? ' selected' : ''}>الترم الأول</option>
                <option value="2"${u.term === 2 ? ' selected' : ''}>الترم الثاني</option>
              </select></label>
            <label class="inline-field"><span>التلميذ</span>
              <select class="inline" id="pcStudent">
                <option value="all"${u.studentId === 'all' ? ' selected' : ''}>الفصل كله (${U.ar(list.length)} تلميذ)</option>
                ${list.map((s) => `<option value="${esc(s.id)}"${u.studentId === s.id ? ' selected' : ''}>${esc(s.name)}</option>`).join('')}
              </select></label>
          </div>
          <div class="alert alert-info" style="margin:10px 0">
            هيتطبع ${U.ar(chosen.length)} بيان، صفحة A4 لكل تلميذ. المعاينة تحت لأول تلميذ في الاختيار.
          </div>
          <div class="cert-preview-wrap">${preview}</div>
        </div>
      </div>`;
  };

  App.bindPasscert = function () {
    if (typeof Cols !== 'undefined' && Cols.bindAll) Cols.bindAll({ passcert: { cols: EXTRA_COLS, onChange: () => App.render() } });
    const g = document.getElementById('pcGrade');
    const c = document.getElementById('pcClass');
    const t = document.getElementById('pcTerm');
    const s = document.getElementById('pcStudent');
    if (g) g.addEventListener('change', () => { ui().grade = g.value; ui().classId = ''; ui().studentId = 'all'; App.render(); });
    if (c) c.addEventListener('change', () => { ui().classId = c.value; ui().studentId = 'all'; App.render(); });
    if (t) t.addEventListener('change', () => { ui().term = Number(t.value) || 1; App.render(); });
    if (s) s.addEventListener('change', () => { ui().studentId = s.value; App.render(); });
  };

  function printSelected() {
    const cls = curClass();
    const list = selected();
    if (!cls || !list.length) return UI.toast('اختار فصل فيه تلاميذ الأول', 'bad');
    Print.open(pagesHTML(list, cls, ui().term));
  }

  Actions['cert-print'] = printSelected;

  return { studentPage, pagesHTML, printSelected, tafqeet, subjects, curClass, studentsOf, EXTRA_COLS };
})();
