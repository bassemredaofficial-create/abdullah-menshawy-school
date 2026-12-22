/* ================= كشف الرصد العام — كل المواد في كشف واحد لكل صف ================= */
/* الشاشة دي بتطلع كشف رصد واحد للصف كله (أولى / تانية) بكل المواد والترمين مع بعض،
   بنفس ترتيب كشف المدرسة الورقي. الأرقام كلها من الرصد اللي في البرنامج نفسه،
   ومفيش أي عمود أو نهاية عظمى مكتوبة بالإيد. */
window.Screens = window.Screens || {};
window.Actions = window.Actions || {};

const ReportSheet = (function () {
  /* ترتيب المواد زي الكشف الورقي — أي مادة مش موجودة في القائمة بتتحط في الآخر بترتيبها */
  const ORDER = [
    'اللغة العربية', 'اللغة الإنجليزية', 'اللغة الأجنبية', 'الدراسات الاجتماعية', 'الرياضيات',
    'العلوم', 'التربية الدينية', 'التربية الرياضية', 'التربية الفنية',
    'الكمبيوتر', 'الحاسب', 'الأنشطة', 'نشاط'
  ];

  App.reportSheetUI = App.reportSheetUI || { classFilter: '' };

  function ui() { return App.reportSheetUI; }

  function gradesList() { return ((App.state.settings || {}).grades || []); }

  /* أولى / تانية */
  function gradeOf(which) {
    const want = which === 2 ? '2' : '1';
    const list = gradesList().slice();
    /* لو إعدادات الصفوف فاضية، نستنبط أسماء الصفوف من الفصول نفسها */
    (App.state.classes || []).forEach(c => {
      if (c && c.grade && !list.some(g => sameGrade(g, c.grade))) list.push(c.grade);
    });
    if (!list.length) return '';
    const hit = list.find(g => ordinalOf(g) === want);
    if (hit) return hit;
    return list[which === 2 ? 1 : 0] || list[0];
  }

  function subjects() {
    const list = (App.state.subjects || []).filter(s => s.active !== false);
    const rank = (s) => {
      const n = String(s.name || '');
      for (let i = 0; i < ORDER.length; i++) if (n.indexOf(ORDER[i]) >= 0) return i;
      return 900 + (Number(s.order) || 0);
    };
    return list.slice().sort((a, b) => rank(a) - rank(b));
  }

  /* الصف مش متخزن على التلميذ — التلميذ مربوط بالفصل، والفصل هو اللي عليه الصف.
     فبنستنبط الصف من الفصل، والمقارنة بين أسماء الصفوف بتتسامح مع اختلاف الكتابة. */
  function normGrade(g) {
    return String(g || '')
      .replace(/[إأآا]/g, 'ا').replace(/ة/g, 'ه')
      .replace(/[\u064B-\u0652]/g, '')
      .replace(/\s+/g, ' ').trim();
  }
  function ordinalOf(g) {
    const n = normGrade(g);
    if (/الاول|اول/.test(n)) return '1';
    if (/الثاني|ثاني/.test(n)) return '2';
    if (/الثالث|ثالث/.test(n)) return '3';
    return '';
  }
  function sameGrade(a, b) {
    if (!a || !b) return false;
    if (normGrade(a) === normGrade(b)) return true;
    const oa = ordinalOf(a), ob = ordinalOf(b);
    return !!oa && oa === ob;
  }
  function classOf(id) {
    return (App.state.classes || []).find(c => c.id === id) || null;
  }
  function gradeOfStudent(st) {
    const c = classOf(st && st.classId);
    return (c && c.grade) || (st && st.grade) || '';
  }

  function classesOf(grade) {
    return (App.state.classes || [])
      .filter(c => !c.deleted && (!grade || sameGrade(c.grade, grade)))
      /* ترتيب الفصول أبجدياً (١-١، ١-٢، ١-٣...) — والكشف بيمشي فصلاً فصلاً */
      .sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'ar', { numeric: true }));
  }

  function studentsOf(grade) {
    const u = ui();
    const cls = classesOf(grade);
    const ids = {};
    cls.forEach(c => { ids[c.id] = true; });
    return (App.state.students || [])
      .filter(s => {
        if (!s || s.deleted) return false;
        if (u.classFilter) return s.classId === u.classFilter;          /* اختيار فصل صريح: نجيب تلاميذ الفصل ده */
        if (s.classId) return !!ids[s.classId];                          /* غير كده: تلاميذ فصول الصف */
        return sameGrade(gradeOfStudent(s), grade);                      /* تلميذ بدون فصل: نطابق على الصف المكتوب */
      })
      .slice()
      .sort((a, b) => {
        const ia = cls.findIndex(c => c.id === a.classId);
        const ib = cls.findIndex(c => c.id === b.classId);
        const ca = ia < 0 ? 99 : ia, cb = ib < 0 ? 99 : ib;
        if (ca !== cb) return ca - cb;
        /* نفس ترتيب كشوف الفصول المعتمد: البنين الأول ثم البنات، وكل مجموعة أبجدياً */
        return U.compareStudents(a, b);
      });
  }

  function className(id) {
    const c = (App.state.classes || []).find(x => x.id === id);
    return c ? c.name : '—';
  }

  function recOf(sid, subjectId, term) {
    return (App.state.grades || []).find(g => g.id === sid + '|' + subjectId + '|' + term) || null;
  }

  /* أعمال السنة للترم — نفس حساب شاشة الرصد */
  function ywOf(rec, s) {
    if (!rec) return null;
    try {
      const v = Grades.recYw(rec, s);
      return v == null || v === '' ? null : Number(v);
    } catch (e) { return null; }
  }

  function examOf(rec) {
    if (!rec) return null;
    if (rec.examAbsent) return 'غ';
    const v = Grades.num(rec.exam);
    return v == null ? null : v;
  }

  function fmt(v) { return (v == null || v === '') ? '' : (typeof v === 'number' ? U.ar(v) : U.esc(v)); }

  /* الأعمدة: لكل مادة ٤ خانات (ت١ أعمال، ت١ امتحان، ت٢ أعمال، ت٢ امتحان) */
  const SUBCLS = ['أعمال السنة', 'امتحان نصف العام', 'أعمال السنة', 'امتحان آخر العام'];

  function rowFor(st, subs) {
    const cells = {};
    subs.forEach(s => {
      const r1 = recOf(st.id, s.id, 1);
      const r2 = recOf(st.id, s.id, 2);
      cells[s.id] = [ywOf(r1, s), examOf(r1), ywOf(r2, s), examOf(r2)];
    });
    return cells;
  }

  /* ---------------- الشاشة ---------------- */
  function render(which) {
    const grade = gradeOf(which);
    const subs = subjects();
    const list = studentsOf(grade);
    const note = 'نموذج مبدئي — العناوين الفرعية والنهايات العظمى بتتطابق على الكشف الرسمي قبل الاعتماد.';

    if (!subs.length) return `<div class="card"><div class="card-body">${UI.emptyState('مفيش مواد متعرّفة', 'ضيف المواد من شاشة المواد والنهايات الأول.')}</div></div>`;

    const head1 = `<tr>
      <th rowspan="2" class="num rs-stick">م</th>
      <th rowspan="2" class="rs-stick rs-name">اسم التلميذ</th>
      <th rowspan="2" class="num">رقم الجلوس</th>
      <th rowspan="2">الفصل</th>
      ${subs.map(s => `<th colspan="4" class="rs-sub">${U.esc(s.name)}</th>`).join('')}
    </tr>`;
    const head2 = `<tr>${subs.map(() => SUBCLS.map((c, i) => `<th class="rs-sub2${i === 1 || i === 3 ? ' rs-exam' : ''}">${U.esc(c)}</th>`).join('')).join('')}</tr>`;

    const body = list.length ? list.map((st, i) => {
      const cells = rowFor(st, subs);
      return `<tr>
        <td class="num rs-stick">${U.ar(i + 1)}</td>
        <td class="rs-stick rs-name">${U.esc(st.name)}</td>
        <td class="num">${st.seatNumber ? U.ar(st.seatNumber) : ''}</td>
        <td class="rs-cls">${U.esc(className(st.classId))}</td>
        ${subs.map(s => cells[s.id].map((v, k) => `<td class="num${k === 1 || k === 3 ? ' rs-exam' : ''}${v === 'غ' ? ' rs-absent' : ''}">${fmt(v)}</td>`).join('')).join('')}
      </tr>`;
    }).join('') : `<tr><td colspan="${subs.length * 4 + 4}" class="muted" style="text-align:center;padding:18px">مفيش تلاميذ في الصف ده — اتأكد إن التلاميذ متسجلين على فصول من الصف ده.</td></tr>`;

    const maxRow = `<tr class="rs-limits">
      <td colspan="4" class="muted">النهاية العظمى (من إعدادات المواد)</td>
      ${subs.map(s => `<td colspan="4" class="num"><b>${U.ar(s.annualMax || 0)}</b></td>`).join('')}
    </tr>`;

    return `
    <div class="card">
      <div class="card-head"><div>
        <h3>${U.esc('كشف رصد درجات — ' + grade)}</h3>
        <div class="sub">كل المواد والترمين في كشف واحد — ${U.ar(list.length)} تلميذ</div>
      </div>
        <div class="row" style="gap:8px">
          <button class="btn" data-action="rs-print" data-which="${which}" type="button">طباعة الكشف</button>
          <button class="btn" data-action="rs-excel" data-which="${which}" type="button">تصدير Excel</button>
        </div>
      </div>
      <div class="card-body">
        <div class="alert alert-info" style="margin:0 0 10px">${U.esc(note)}</div>
        <div class="toolbar">
          <label class="inline-field"><span>الفصل</span>
            <select class="inline" id="rsClass">
              <option value="">كل فصول الصف</option>
              ${classesOf(grade).map(c => `<option value="${c.id}"${ui().classFilter === c.id ? ' selected' : ''}>${U.esc(c.name)}</option>`).join('')}
            </select></label>
          <span class="muted small">الخانات بتتقرأ من شاشة الرصد والدرجات (ترم أول وتاني) — الطباعة على ورق A3 أفقي.</span>
        </div>
      </div>
      <div class="card-body tight" style="overflow:auto">
        <table class="tbl rs-tbl"><thead>${head1}${head2}</thead><tbody>${body}</tbody><tfoot>${maxRow}</tfoot></table>
      </div>
    </div>`;
  }

  Screens.rs1 = function () { return render(1); };
  Screens.rs2 = function () { return render(2); };

  App.bindReportSheet = function () {
    const el = document.getElementById('rsClass');
    if (el) el.addEventListener('change', () => { ui().classFilter = el.value; App.render(); });
  };

  /* ---------------- الطباعة ---------------- */
  function printHTML(which) {
    const grade = gradeOf(which);
    const subs = subjects();
    const list = studentsOf(grade);
    const rows = list.map((st, i) => {
      const cells = rowFor(st, subs);
      return `<tr>
        <td class="c-num">${U.ar(i + 1)}</td>
        <td class="c-name">${U.esc(st.name)}</td>
        <td class="c-num">${st.seatNumber ? U.ar(st.seatNumber) : ''}</td>
        ${subs.map(s => cells[s.id].map((v, k) => `<td class="c-num${k === 1 || k === 3 ? ' c-exam' : ''}">${fmt(v)}</td>`).join('')).join('')}
      </tr>`;
    }).join('');

    const thead = `<tr>
      <th rowspan="2" class="c-num">م</th>
      <th rowspan="2" class="c-name">اسم التلميذ</th>
      <th rowspan="2" class="c-num">رقم الجلوس</th>
      ${subs.map(s => `<th colspan="4">${U.esc(s.name)}</th>`).join('')}
    </tr>
    <tr>${subs.map(() => SUBCLS.map((c, i) => `<th class="c-sub${i === 1 || i === 3 ? ' c-exam' : ''}">${U.esc(c)}</th>`).join('')).join('')}</tr>
    <tr class="c-limits"><td colspan="3">النهاية العظمى</td>
      ${subs.map(s => `<td colspan="4" class="c-num">${U.ar(s.annualMax || 0)}</td>`).join('')}</tr>`;

    return `<div class="page rs-page">
      <style>@page{size:A3 landscape;margin:8mm}
      .rs-page{font-size:9px}
      .rs-page table{width:100%;border-collapse:collapse;table-layout:fixed}
      .rs-page th,.rs-page td{border:1px solid #333;padding:1px 2px;text-align:center;font-size:8.5px;line-height:1.25}
      .rs-page th{background:#eee;font-weight:700}
      .rs-page .c-name{width:120px;text-align:right;font-size:9px}
      .rs-page .c-num{width:22px}
      .rs-page .c-sub{font-size:7.5px}
      .rs-page .c-exam{background:#f6f6f6}
      .rs-page .c-limits td{background:#f2f2f2;font-weight:700}
      </style>
      ${Print.head('كشف رصد درجات — ' + grade, 'العام الدراسي ' + U.ar((App.state.settings || {}).academicYear || '') + ' — عدد التلاميذ: ' + U.ar(list.length))}
      <table><thead>${thead}</thead><tbody>${rows || '<tr><td colspan="' + (subs.length * 4 + 3) + '">لا يوجد تلاميذ</td></tr>'}</tbody></table>
      <div class="p-gov" style="margin-top:6px;text-align:center">نموذج مبدئي — يُراجع على الكشف الرسمي قبل الاعتماد</div>
      ${Print.sign({ report: 'grades' })}
    </div>`;
  }

  Actions['rs-print'] = function (btn) {
    const which = Number(btn && btn.dataset ? btn.dataset.which : 1) || 1;
    if (!studentsOf(gradeOf(which)).length) return UI.toast('مفيش تلاميذ في الصف ده', 'warn');
    /* الكشف عريض (كل المواد × الترمين) فبيتطبع على A3 أفقي — بنغيّر مقاس الطباعة للكشف ده بس
       وبعد ما يتفتح بنرجّع إعدادات الطباعة زي ما كانت. */
    const st = App.state.settings || (App.state.settings = {});
    const prev = st.print ? JSON.parse(JSON.stringify(st.print)) : null;
    st.print = Object.assign({}, prev || {}, { paper: 'A3', orientation: 'landscape' });
    Print.open(printHTML(which));
    if (prev) st.print = prev; else delete st.print;
    UI.toast('اتفتح الكشف على ورق A3 أفقي', 'ok', 3500);
  };

  Actions['rs-excel'] = function (btn) {
    const which = Number(btn && btn.dataset ? btn.dataset.which : 1) || 1;
    const grade = gradeOf(which);
    const subs = subjects();
    const list = studentsOf(grade);
    const head = ['الصف', 'الفصل', 'م', 'اسم التلميذ', 'رقم الجلوس'];
    subs.forEach(s => SUBCLS.forEach(c => head.push(s.name + ' — ' + c)));
    const lines = [head.join(',')];
    const q = v => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
    list.forEach((st, i) => {
      const cells = rowFor(st, subs);
      const row = [grade, className(st.classId), i + 1, st.name, st.seatNumber || ''];
      subs.forEach(s => cells[s.id].forEach(v => row.push(v == null ? '' : v)));
      lines.push(row.map(q).join(','));
    });
    U.download('رصد-' + grade + '.csv', '\ufeff' + lines.join('\r\n'), 'text/csv;charset=utf-8');
    UI.toast('تم تصدير ملف CSV', 'ok');
  };

  App.bindRs1 = App.bindReportSheet;
  App.bindRs2 = App.bindReportSheet;

  return { gradeOf, subjects, studentsOf, printHTML };
})();
