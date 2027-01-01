/* ================= الشيت اليدوي — سجل رصد الدرجات بنفس شكل الورقة الرسمية ================= */
/* الشاشة دي بتطلع سجل رصد واحد للصف كله (أولى / تانية) بنفس تقسيمة الورقة الرسمية:
   أعمال السنة (الواجب / السلوك / التقييم / الاختبارين) + نصف العام + المجموع،
   والمواد العملية فيها عمود العملي، والأنشطة عمود واحد لكل نشاط.
   القيم بتتقرأ من شاشة الرصد والدرجات — والخانة الفاضية تفضل فاضية عشان تتكتب بالإيد. */
window.Screens = window.Screens || {};
window.Actions = window.Actions || {};

const ReportSheet = (function () {
  const ORDER = [
    'اللغة العربية', 'اللغة الإنجليزية', 'اللغة الأجنبية', 'الدراسات الاجتماعية', 'الرياضيات',
    'العلوم', 'التربية الدينية', 'الكمبيوتر', 'الحاسب', 'التربية الفنية', 'التربية الرياضية',
    'التربية الموسيقية', 'نشاط'
  ];

  App.reportSheetUI = App.reportSheetUI || { classFilter: '', term: 1, gender: '' };

  function ui() { return App.reportSheetUI; }
  function gradesList() { return ((App.state.settings || {}).grades || []); }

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
  function classOf(id) { return (App.state.classes || []).find(c => c.id === id) || null; }
  function gradeOfStudent(st) {
    const c = classOf(st && st.classId);
    return (c && c.grade) || (st && st.grade) || '';
  }

  function gradeOf(which) {
    const want = which === 2 ? '2' : '1';
    const list = gradesList().slice();
    (App.state.classes || []).forEach(c => {
      if (c && c.grade && !list.some(g => sameGrade(g, c.grade))) list.push(c.grade);
    });
    if (!list.length) return '';
    const hit = list.find(g => ordinalOf(g) === want);
    if (hit) return hit;
    return list[which === 2 ? 1 : 0] || list[0];
  }

  function classesOf(grade) {
    return (App.state.classes || [])
      .filter(c => !c.deleted && (!grade || sameGrade(c.grade, grade)))
      .sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'ar', { numeric: true }));
  }

  function studentsOf(grade) {
    const u = ui();
    const g = u.gender || '';
    const cls = classesOf(grade);
    const ids = {};
    cls.forEach(c => { ids[c.id] = true; });
    return (App.state.students || [])
      .filter(s => {
        if (!s || s.deleted) return false;
        if (u.classFilter) return s.classId === u.classFilter;
        if (s.classId) return !!ids[s.classId];
        return sameGrade(gradeOfStudent(s), grade);
      })
      .slice()
      .sort((a, b) => {
        const ia = cls.findIndex(c => c.id === a.classId);
        const ib = cls.findIndex(c => c.id === b.classId);
        const ca = ia < 0 ? 99 : ia, cb = ib < 0 ? 99 : ib;
        if (ca !== cb) return ca - cb;
        return U.compareStudents(a, b);
      })
      .filter(s => !g || (s.gender || '') === g);
  }

  function className(id) { const c = classOf(id); return c ? c.name : '—'; }

  /* ---------- تصنيف المواد ---------- */
  function subjects() {
    const list = (App.state.subjects || []).filter(s => s.active !== false);
    const rank = (s) => {
      const n = String(s.name || '');
      for (let i = 0; i < ORDER.length; i++) if (n.indexOf(ORDER[i]) >= 0) return i;
      return 900 + (Number(s.order) || 0);
    };
    const key = (s) => {
      const o = actOrder(s);
      if (o) return 1000 + o;          /* الأنشطة الأربعة في الآخر: نشاط ١، نشاط ٢، الرياضية، الموسيقية */
      return rank(s);
    };
    return list.slice().sort((a, b) => key(a) - key(b));
  }
  /* الأنشطة الأربعة الثابتة زي الورقة الرسمية — كل واحدة من ١٠ */
  const ACT_MAX = 10;
  function actOrder(s) {
    const n = String(s.name || '');
    if (/رياضيات/.test(n)) return 0;      /* «الرياضيات» مادة عادية مش نشاط رياضي */
    if (/رياض/.test(n)) return 3;
    if (/موسيق/.test(n)) return 4;
    if (/نشاط/.test(n)) {
      const num = (U.toLatin(n).match(/\d+/) || [])[0];
      return num && Number(num) >= 2 ? 2 : 1;
    }
    return 0;
  }
  function actLabel(s) {
    const o = actOrder(s);
    if (o === 1) return 'نشاط ١';
    if (o === 2) return 'نشاط ٢';
    if (o === 3) return 'التربية الرياضية';
    if (o === 4) return 'التربية الموسيقية';
    return String(s.name || '');
  }
  /* اسم المادة زي ما يظهر في الشيت (الأنشطة الأربعة بأسمائها الرسمية) */
  function subName(s) { return actOrder(s) ? actLabel(s) : String(s.name || ''); }

  function isActivity(s) {
    /* الأنشطة الأربعة الثابتة بس (بالاسم المضبوط) — «الرياضيات» و«التربية الفنية»
       مواد عادية بأعمدتها الكاملة، ومش بتتعامل كأنشطة لمجرد إن الاسم فيه «رياضي»/«فني» */
    if (actOrder(s) > 0) return true;
    /* مادة مالهاش امتحان ولا أعمال سنة = عمود درجة واحدة */
    return !(Number(s.exam) > 0) && !(Number(s.yearWork) > 0);
  }
  function hasPractical(s) { return Number(s.practical) > 0; }

  /* ---------- الأعمدة ---------- */
  function columnsFor(s, term) {
    if (isActivity(s)) {
      const fixed = actOrder(s) ? ACT_MAX : (Number(s.annualMax) || 0);
      return [{ key: 'act', label: 'الدرجة', max: fixed, cls: 'act', col: 'yearWorkTotal' }];
    }
    const cols = [
      { key: 'hw', label: 'الواجب', max: Grades.compMax(s, 'homework'), col: 'homework' },
      { key: 'bh', label: 'السلوك', max: Grades.compMax(s, 'behavior'), col: 'behavior' },
      { key: 'ev', label: 'التقييم', max: Grades.compMax(s, 'weekly'), col: 'weekly' },
      { key: 'ts', label: 'الاختبارين', max: Grades.compMax(s, 'monthly'), col: 'monthly' },
      { key: 'yw', label: 'أعمال السنة', max: Grades.ywMax(s), cls: 'yw' }
    ];
    if (hasPractical(s)) cols.push({ key: 'pr', label: 'العملي', max: Grades.pracMax(s), col: 'practical' });
    cols.push({ key: 'ex', label: term === 2 ? 'آخر العام' : 'نصف العام', max: Grades.examMax(s), cls: 'ex', col: 'exam' });
    cols.push({ key: 'tot', label: 'المجموع', max: (Grades.ywMax(s) || 0) + (Grades.pracMax(s) || 0) + (Grades.examMax(s) || 0), cls: 'tot' });
    return cols;
  }

  function recOf(sid, subjectId, term) {
    return (App.state.grades || []).find(g => g.id === sid + '|' + subjectId + '|' + term) || null;
  }

  function cellsFor(st, s, term) {
    const rec = recOf(st.id, s.id, term);
    const comp = (rec && rec.comp) || {};
    const num = (v) => (v == null || v === '' ? null : (Number.isNaN(Number(v)) ? null : Number(v)));
    const out = {};
    if (isActivity(s)) {
      out.act = rec ? (num(rec.yearWorkTotal) != null ? num(rec.yearWorkTotal) : num(Grades.recYw(rec, s))) : null;
      return out;
    }
    out.hw = num(comp.homework);
    out.bh = num(comp.behavior);
    out.ev = num(comp.weekly);
    out.ts = num(comp.monthly);
    const yw = rec ? Grades.recYw(rec, s) : null;
    out.yw = yw == null ? null : num(yw);
    if (hasPractical(s)) out.pr = rec ? num(rec.practical) : null;
    out.ex = rec ? (rec.examAbsent ? 'غ' : num(rec.exam)) : null;
    const total = (num(out.yw) || 0) + (num(out.pr) || 0) + (num(out.ex) || 0);
    out.tot = (out.yw == null && out.ex == null) ? null : total;
    return out;
  }

  function fmt(v) { return (v == null || v === '') ? '' : (typeof v === 'number' ? U.ar(v) : U.esc(v)); }

  /* ---------- الشاشة ---------- */
  function render(which) {
    const grade = gradeOf(which);
    const subs = subjects();
    const list = studentsOf(grade);
    const term = ui().term === 2 ? 2 : 1;
    const note = 'الشيت ده بنفس تقسيمة الورقة الرسمية. القيم بتتقرأ من الرصد والدرجات، والخانة الفاضية تتكتب بالإيد.';

    if (!subs.length) return `<div class="card"><div class="card-body">${UI.emptyState('مفيش مواد متعرّفة', 'ضيف المواد من شاشة المواد والنهايات الأول.')}</div></div>`;

    const head1 = `<tr>
      <th rowspan="2" class="num rs-stick">م</th>
      <th rowspan="2" class="rs-stick rs-name">اسم الطالب</th>
      <th rowspan="2">الفصل</th>
      <th rowspan="2" class="num">السري</th>
      <th rowspan="2" class="num">الجلوس</th>
      ${subs.map(s => `<th colspan="${columnsFor(s, term).length}" class="rs-sub">${U.esc(subName(s))}</th>`).join('')}
    </tr>`;
    const head2 = `<tr>${subs.map(s => columnsFor(s, term).map(c => `<th class="rs-sub2 rs-c-${c.cls || 'n'}">${U.esc(c.label)}</th>`).join('')).join('')}</tr>`;
    const maxRow = `<tr class="rs-limits">
      <td colspan="5" class="muted">النهاية العظمى</td>
      ${subs.map(s => columnsFor(s, term).map(c => `<td class="num rs-c-${c.cls || 'n'}">${c.max ? U.ar(c.max) : ''}</td>`).join('')).join('')}
    </tr>`;

    const body = list.length ? list.map((st, i) => {
      return `<tr>
        <td class="num rs-stick">${U.ar(i + 1)}</td>
        <td class="rs-stick rs-name">${U.esc(st.name)}</td>
        <td class="rs-cls">${U.esc(className(st.classId))}</td>
        <td class="num">${U.ar(U.esc(st.secretCode1 || st.secretCode2 || st.secretNo || ''))}</td>
        <td class="num">${st.seatNumber ? U.ar(st.seatNumber) : ''}</td>
        ${subs.map(s => {
          const cells = cellsFor(st, s, term);
          const locked = Grades.isLocked(s.id, st.classId, term);
          return columnsFor(s, term).map(c => {
            if (!c.col) return `<td class="num rs-c-${c.cls || 'n'} rs-calc" data-cell="${c.key}-${st.id}-${s.id}">${fmt(cells[c.key])}</td>`;
            const v = cells[c.key];
            const shown = v === 'غ' ? 'غ' : (v == null ? '' : U.ar(v));
            return `<td class="num rs-c-${c.cls || 'n'}${v === 'غ' ? ' rs-absent' : ''}"><input class="rs-inp" inputmode="text" data-sid="${st.id}" data-cid="${st.classId || ''}" data-col="${c.col}" data-max="${c.max || 0}" data-subject="${s.id}" value="${shown}" ${locked ? 'disabled title="المادة مقفولة"' : ''}></td>`;
          }).join('');
        }).join('')}
      </tr>`;
    }).join('') : `<tr><td colspan="${5 + subs.reduce((a, s) => a + columnsFor(s, term).length, 0)}" class="muted" style="text-align:center;padding:18px">مفيش تلاميذ في الصف ده — اتأكد إن التلاميذ متسجلين على فصول من الصف ده.</td></tr>`;

    return `
    <div class="card">
      <div class="card-head"><div>
        <h3>${U.esc('سجل رصد درجات — ' + grade)}</h3>
        <div class="sub">${U.esc('الفصل الدراسي ' + (term === 1 ? 'الأول' : 'الثاني') + ' — ' + U.ar(list.length) + ' تلميذ' + (ui().gender ? (ui().gender === 'ذكر' ? ' — بنين فقط' : ' — بنات فقط') : ''))}</div>
      </div>
        <div class="row" style="gap:8px">
          <button class="btn" data-action="rs-print" data-which="${which}" type="button">طباعة الشيت</button>
          <button class="btn" data-action="rs-print-blank" data-which="${which}" type="button">طباعة فاضية</button>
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
          <label class="inline-field"><span>النوع</span>
            <select class="inline" id="rsGender" title="فلتر النوع">
              <option value=""${!ui().gender ? ' selected' : ''}>الكل (بنين وبنات)</option>
              <option value="ذكر"${ui().gender === 'ذكر' ? ' selected' : ''}>بنين فقط</option>
              <option value="أنثى"${ui().gender === 'أنثى' ? ' selected' : ''}>بنات فقط</option>
            </select></label>
          <label class="inline-field"><span>الترم</span>
            <select class="inline" id="rsTerm">
              <option value="1"${term === 1 ? ' selected' : ''}>الفصل الدراسي الأول</option>
              <option value="2"${term === 2 ? ' selected' : ''}>الفصل الدراسي الثاني</option>
            </select></label>
          <span class="muted small">الطباعة على ورق A3 أفقي.</span>
        </div>
      </div>
      <div class="card-body tight" id="rsGridWrap" style="overflow:auto;max-height:calc(100vh - 290px)">
        <table class="tbl rs-tbl"><thead>${head1}${head2}${maxRow}</thead><tbody>${body}</tbody></table>
      </div>
    </div>`;
  }

  Screens.rs1 = function () { return render(1); };
  Screens.rs2 = function () { return render(2); };

  function recalcTotals() {
    const term = ui().term === 2 ? 2 : 1;
    document.querySelectorAll('.rs-inp').forEach(inp => {
      const st = (App.state.students || []).find(x => x.id === inp.dataset.sid);
      const s = (App.state.subjects || []).find(x => x.id === inp.dataset.subject);
      if (!st || !s) return;
      const cells = cellsFor(st, s, term);
      const ywEl = document.querySelector(`[data-cell="yw-${st.id}-${s.id}"]`);
      if (ywEl) ywEl.textContent = fmt(cells.yw);
      const totEl = document.querySelector(`[data-cell="tot-${st.id}-${s.id}"]`);
      if (totEl) totEl.textContent = fmt(cells.tot);
    });
  }

  /* ---------- التنقل بين الخانات بالكيبورد ----------
     الشبكة بتتقري من الجدول نفسه: كل صف = تلميذ، وكل خانة إدخال جوه الصف = عمود.
     الترتيب في الـDOM من اليمين للشمال (الجدول RTL)، فالحركة لليمين = العمود السابق. */
  function rsGrid() {
    const rows = Array.from(document.querySelectorAll('.rs-tbl tbody tr'));
    return rows.map(tr => Array.from(tr.querySelectorAll('.rs-inp'))).filter(cells => cells.length);
  }

  /* التركيز من غير ما الصفحة تنط: preventScroll + block:nearest (بيحرّك الجدول بس لو الخانة مش باينة) */
  function rsFocus(el) {
    if (!el) return;
    try { el.focus({ preventScroll: true }); } catch (e) { el.focus(); }
    if (el.select) el.select();
    try { el.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } catch (e) {}
  }

  function rsMove(inp, dr, dc) {
    const grid = rsGrid();
    let r = -1, c = -1;
    for (let i = 0; i < grid.length && r < 0; i++) {
      const j = grid[i].indexOf(inp);
      if (j >= 0) { r = i; c = j; }
    }
    if (r < 0) return;
    let nr = r, nc = c;
    for (let guard = 0; guard < 2000; guard++) {
      nr += dr; nc += dc;
      if (nr < 0 || nr >= grid.length) return;
      const row = grid[nr];
      if (nc < 0 || nc >= row.length) return;
      const t = row[nc];
      if (t && !t.disabled) { rsFocus(t); return; }
    }
  }

  /* رأس الجدول يفضل باين وأنت بتنزل في الصفوف: كل صف رأس بيلزق تحت اللي قبله بمقدار ارتفاعه */
  function rsStickyHead() {
    const tbl = document.querySelector('.rs-tbl');
    if (!tbl) return;
    const rows = Array.from(tbl.querySelectorAll('thead tr'));
    const heights = rows.map(tr => tr.getBoundingClientRect().height);
    let acc = 0;
    rows.forEach((tr, idx) => {
      const top = acc;
      tr.querySelectorAll('th,td').forEach(cell => {
        cell.style.position = 'sticky';
        cell.style.top = top + 'px';
        cell.style.zIndex = String(6 - idx);
      });
      acc += heights[idx];
    });
  }

  function bindInputs() {
    document.querySelectorAll('.rs-inp').forEach(inp => {
      if (inp._rsBound) return;
      inp._rsBound = true;
      inp.addEventListener('input', () => {
        inp._typed = true;
        /* الأرقام بتتحول عربي وانت بتكتب (التخزين بيفضل لاتيني جوه Grades.saveCellFor) */
        const before = inp.value;
        const conv = before.replace(/[0-9]/g, (d) => '٠١٢٣٤٥٦٧٨٩'[+d]);
        if (conv !== before) {
          const pos = inp.selectionStart;
          inp.value = conv;
          try { inp.setSelectionRange(pos, pos); } catch (e) { /* لا شيء */ }
        }
      });
      inp.addEventListener('change', async () => {
        if (!inp._typed) return;
        const s = (App.state.subjects || []).find(x => x.id === inp.dataset.subject);
        await Grades.saveCellFor(inp, ui().term, s);
        inp._typed = false;
        recalcTotals();
      });
      inp.addEventListener('keydown', (e) => {
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        let dr = 0, dc = 0;
        if (e.key === 'Enter') { dr = 1; }
        else if (e.key === 'ArrowDown') { dr = 1; }
        else if (e.key === 'ArrowUp') { dr = -1; }
        else if (e.key === 'ArrowRight') { dc = -1; }   /* RTL: يمين = العمود اللي قبله */
        else if (e.key === 'ArrowLeft') { dc = 1; }
        else return;
        e.preventDefault();
        rsMove(inp, dr, dc);
      });
    });
  }

  App.bindReportSheet = function () {
    const el = document.getElementById('rsClass');
    if (el) el.addEventListener('change', () => { ui().classFilter = el.value; App.render(); });
    const gs = document.getElementById('rsGender');
    if (gs) gs.addEventListener('change', () => { ui().gender = gs.value; App.render(); });
    const t = document.getElementById('rsTerm');
    if (t) t.addEventListener('change', () => { ui().term = Number(t.value) === 2 ? 2 : 1; App.render(); });
    bindInputs();
    rsStickyHead();
    if (!App._rsStickyResize) {
      App._rsStickyResize = true;
      window.addEventListener('resize', () => { try { rsStickyHead(); } catch (e) {} });
    }
  };
  App.bindRs1 = App.bindReportSheet;
  App.bindRs2 = App.bindReportSheet;

  /* ---------- الطباعة ---------- */
  function printHTML(which, opts) {
    const blank = !!(opts && opts.blank);
    const grade = gradeOf(which);
    const subs = subjects();
    const list = studentsOf(grade);
    const term = ui().term === 2 ? 2 : 1;
    const st = App.state.settings || {};

    const thead = `<tr>
      <th rowspan="2" class="c-num">م</th>
      <th rowspan="2" class="c-name">اسم الطالب</th>
      <th rowspan="2" class="c-cls">الفصل</th>
      <th rowspan="2" class="c-num">السري</th>
      <th rowspan="2" class="c-num">الجلوس</th>
      ${subs.map(s => `<th colspan="${columnsFor(s, term).length}">${U.esc(subName(s))}</th>`).join('')}
    </tr>
    <tr>${subs.map(s => columnsFor(s, term).map(c => `<th class="c-sub c-${c.cls || 'n'}">${U.esc(c.label)}</th>`).join('')).join('')}</tr>
    <tr class="c-limits"><td colspan="5">النهاية العظمى</td>
      ${subs.map(s => columnsFor(s, term).map(c => `<td class="c-num c-${c.cls || 'n'}">${c.max ? U.ar(c.max) : ''}</td>`).join('')).join('')}</tr>`;

    const rows = list.map((st, i) => `<tr>
      <td class="c-num">${U.ar(i + 1)}</td>
      <td class="c-name">${U.esc(st.name)}</td>
      <td class="c-cls">${U.esc(className(st.classId))}</td>
      <td class="c-num">${U.ar(U.esc(st.secretCode1 || st.secretCode2 || st.secretNo || ''))}</td>
      <td class="c-num">${st.seatNumber ? U.ar(st.seatNumber) : ''}</td>
      ${subs.map(s => {
        const cells = cellsFor(st, s, term);
        return columnsFor(s, term).map(c => `<td class="c-num c-${c.cls || 'n'}">${blank ? '' : fmt(cells[c.key])}</td>`).join('');
      }).join('')}
    </tr>`).join('');

    const totalCols = 5 + subs.reduce((a, s) => a + columnsFor(s, term).length, 0);

    return `<div class="page rs-page">
      <style>
      /* مقاس الورق والهوامش بتيجي من إعدادات الطباعة المركزية (A3 أفقي) — مش من هنا */
      .rs-page{font-size:8px;padding:0;max-width:100%}
      .rs-page .p-head{margin-bottom:1.5mm}
      /* الجدول بيتقفل على عرض الورقة: عمود الاسم له عرضه، والباقي بيتقسم بالتساوي ويلف جوه الخانة */
      .rs-page table{width:100%;max-width:100%;border-collapse:collapse;table-layout:fixed}
      .rs-page thead{display:table-header-group}
      .rs-page tr{page-break-inside:avoid;break-inside:avoid}
      .rs-page th,.rs-page td{border:1px solid #000;padding:0 .2mm;text-align:center;font-size:5.4px;line-height:1.05;height:3.8mm;overflow:hidden;white-space:normal;word-break:break-word}
      .rs-page th{background:#eee;font-weight:700;font-size:4.9px;height:auto}
      .rs-page .c-name{width:32mm;text-align:right;font-size:6.2px;white-space:nowrap}
      .rs-page .c-cls{width:7mm;font-size:5.6px}
      .rs-page .c-num{width:auto}
      .rs-page .c-sub{font-size:4.6px;background:#f4f4f4}
      .rs-page .c-yw{background:#f7f7f7;font-weight:700}
      .rs-page .c-ex{background:#f7f7f7}
      .rs-page .c-tot{background:#efefef;font-weight:700}
      .rs-page .c-act{background:#fafafa}
      .rs-page .c-limits td{background:#e8e8e8;font-weight:700}
      .rs-page .rs-boxes{display:flex;justify-content:space-between;margin:0 0 1mm;font-size:8px}
      .rs-page .rs-boxes span{border:1px solid #000;padding:1mm 4mm}
      </style>
      ${Print.head('سجل رصد درجات — ' + grade, '')}
      <div class="rs-boxes">
        <span>الفصل الدراسي ${term === 1 ? 'الأول' : 'الثاني'}</span>
        <span>${U.esc(U.ar(st.academicYear || ''))} م</span>
        <span>عدد التلاميذ: ${U.ar(list.length)}</span>
      </div>
      <table><thead>${thead}</thead><tbody>${rows || `<tr><td colspan="${totalCols}">لا يوجد تلاميذ</td></tr>`}</tbody></table>
      ${Print.sign({ report: 'grades' })}
    </div>`;
  }

  function openSheet(btn, blank) {
    const which = Number(btn && btn.dataset ? btn.dataset.which : 1) || 1;
    if (!studentsOf(gradeOf(which)).length) return UI.toast('مفيش تلاميذ في الصف ده', 'warn');
    const st = App.state.settings || (App.state.settings = {});
    const prev = st.print ? JSON.parse(JSON.stringify(st.print)) : null;
    st.print = Object.assign({}, prev || {}, { paper: 'A3', orientation: 'landscape' });
    Print.open(printHTML(which, { blank: blank }));
    if (prev) st.print = prev; else delete st.print;
    UI.toast(blank ? 'اتفتح الشيت فاضي للكتابة بالإيد — A3 أفقي' : 'اتفتح الشيت على ورق A3 أفقي', 'ok', 3500);
  }

  Actions['rs-print'] = function (btn) { return openSheet(btn, false); };
  Actions['rs-print-blank'] = function (btn) { return openSheet(btn, true); };

  Actions['rs-excel'] = function (btn) {
    const which = Number(btn && btn.dataset ? btn.dataset.which : 1) || 1;
    const grade = gradeOf(which);
    const subs = subjects();
    const list = studentsOf(grade);
    const term = ui().term === 2 ? 2 : 1;
    const head = ['الصف', 'الفصل', 'م', 'اسم الطالب', 'السري', 'الجلوس'];
    subs.forEach(s => columnsFor(s, term).forEach(c => head.push(subName(s) + ' — ' + c.label)));
    const lines = [head.join(',')];
    const q = v => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
    list.forEach((st, i) => {
      const row = [grade, className(st.classId), i + 1, st.name, st.secretCode1 || st.secretCode2 || st.secretNo || '', st.seatNumber || ''];
      subs.forEach(s => {
        const cells = cellsFor(st, s, term);
        columnsFor(s, term).forEach(c => row.push(cells[c.key] == null ? '' : cells[c.key]));
      });
      lines.push(row.map(q).join(','));
    });
    U.download('رصد-' + grade + '-ترم' + term + '.csv', '\ufeff' + lines.join('\r\n'), 'text/csv;charset=utf-8');
    UI.toast('تم تصدير ملف CSV', 'ok');
  };

  return { gradeOf, subjects, studentsOf, columnsFor, printHTML };
})();
