/* ================= الرصد والدرجات ================= */
window.Screens = window.Screens || {};
window.Actions = window.Actions || {};

const Grades = (function () {
  const COMPS = [
    { key: 'monthly', label: 'اختبارات شهرية' },
    { key: 'behavior', label: 'سلوك ومواظبة' },
    { key: 'homework', label: 'كراس الواجب' },
    { key: 'weekly', label: 'التقييمات الأسبوعية' }
  ];
  const STAGES = { yearwork: 'أعمال السنة', exam: 'الامتحان' };

  App.gradeUI = App.gradeUI || {
    tab: 'entry', grade: '', classId: '', subjectId: '', term: 1,
    mode: 'detailed', stage: 'yearwork', examMode: 'seat', showAbsence: true, gender: ''
  };
  /* نحفظ اختيار الشاشة (المادة/الفصل/الترم...) عشان مايرجعش لأول قيمة لوحده بعد إعادة التحميل
     — رجوع الترم للأول كان بيخلي المادة المقفولة تبان مفتوحة. */
  const GUI_KEY = 'mc_grade_ui';
  try {
    const savedUI = JSON.parse(localStorage.getItem(GUI_KEY) || 'null');
    if (savedUI && typeof savedUI === 'object') {
      ['tab', 'grade', 'classId', 'subjectId', 'mode', 'stage', 'examMode', 'gender'].forEach((k) => {
        if (savedUI[k] != null) App.gradeUI[k] = savedUI[k];
      });
      if (Number(savedUI.term) === 1 || Number(savedUI.term) === 2) App.gradeUI.term = Number(savedUI.term);
      if (typeof savedUI.showAbsence === 'boolean') App.gradeUI.showAbsence = savedUI.showAbsence;
    }
  } catch (e) { /* لا شيء */ }
  function saveGradeUI() {
    try { localStorage.setItem(GUI_KEY, JSON.stringify(App.gradeUI)); } catch (e) { /* لا شيء */ }
  }

  const ui = () => App.gradeUI;

  /* ---------- مساعدات ---------- */
  function canSubject(id) {
    const u = App.state.user;
    if (!u || u.role !== 'teacher') return true;
    const a = u.allowedSubjects || [];
    return !a.length || a.includes(id);
  }
  function subj(id) { return App.state.subjects.find(s => s.id === id); }
  function cls(id) { return App.state.classes.find(c => c.id === id); }
  function termDays(term) {
    const s = App.state.settings || {};
    return term === 2 ? (Number(s.term2Days) || 90) : (Number(s.term1Days) || 93);
  }
  function activeStudents() {
    return App.state.students.filter(s => (s.status || 'مقيد') !== 'محوَّل خارجاً');
  }
  function classStudents(classId) {
    const g = (App.gradeUI && App.gradeUI.gender) || '';
    let list = activeStudents().filter(s => s.classId === classId);
    if (g) list = list.filter(s => (s.gender || '') === g);
    return list.sort(U.compareStudents);
  }
  function gradesOf() { return App.state.grades || []; }
  function scopeClasses() {
    const u = ui();
    if (u.classId && u.classId !== 'all') { const c = cls(u.classId); return c ? [c] : []; }
    return App.state.classes.filter(c => !u.grade || c.grade === u.grade)
      .sort((a, b) => String(a.name).localeCompare(String(b.name), 'ar', { numeric: true }));
  }
  function recId(studentId, subjectId, term) { return studentId + '|' + subjectId + '|' + term; }
  function recOf(studentId) {
    const u = ui();
    return gradesOf().find(g => g.id === recId(studentId, u.subjectId, u.term)) || null;
  }
  function num(v) { return (v === null || v === undefined || v === '') ? null : (Number.isFinite(Number(v)) ? Number(v) : null); }
  function compMax(s, key) { return Number((s.components || {})[key]) || 0; }
  /* الأنشطة الأربعة الثابتة (نشاط ١، نشاط ٢، التربية الرياضية، التربية الموسيقية)
     درجتها في الترم من ١٠ بالورقة الرسمية — «الرياضيات» مادة عادية مش نشاط رياضي */
  const ACT_TERM_MAX = 10;
  function isFixedActivity(s) {
    const n = String((s && s.name) || '').trim();
    if (/رياضيات/.test(n)) return false;
    return /^نشاط/.test(n) || /التربية الرياضية/.test(n) || /التربية الموسيقية/.test(n);
  }
  function ywMax(s) { return isFixedActivity(s) ? ACT_TERM_MAX : (Number(s.yearWork) || 0); }
  function examMax(s) { return Number(s.exam) || 0; }
  function pracMax(s) { return Number(s.practical) || 0; }
  function ywSum(comp) { return COMPS.reduce((a, c) => a + (num((comp || {})[c.key]) || 0), 0); }
  /* المكوّنات اللي المادة بتاعتها فعلًا (لها نهاية عظمى) — الباقي مش بيتطلب */
  function appComps(s) {
    const on = COMPS.filter(c => compMax(s || {}, c.key) > 0);
    return on.length ? on : COMPS;
  }
  /* جمع أعمال السنة بالكامل — بيستخدم للاكتمال (شارات «ناقص») */
  function recYw(rec, s) {
    if (!rec) return null;
    if (rec.mode === 'combined') return num(rec.yearWorkTotal);
    const comp = rec.comp || {};
    return appComps(s).every(c => num(comp[c.key]) !== null) ? ywSum(comp) : null;
  }
  /* جمع أعمال السنة المسجّل فعلًا (حتى لو فيه مكوّن لسه فاضي) — بيستخدم في المجاميع */
  function recYwPartial(rec, s) {
    if (!rec) return 0;
    if (rec.mode === 'combined') return num(rec.yearWorkTotal) || 0;
    return ywSum(rec.comp);
  }
  function ywDone(rec, s) { return rec ? recYw(rec, s) !== null : false; }
  function examDone(rec, s) {
    if (!rec) return false;
    if (examMax(s) === 0) return true;
    return rec.examAbsent ? true : num(rec.exam) !== null;
  }
  function lockOf(subjectId, classId, term) {
    return (App.state.locks || []).find(l => l.id === subjectId + '|' + classId + '|' + term) || null;
  }
  function isLocked(subjectId, classId, term) {
    const l = lockOf(subjectId, classId, term);
    return !!(l && l.locked);
  }
  function label() {
    const u = ui(), s = subj(u.subjectId);
    const c = u.classId && u.classId !== 'all' ? cls(u.classId) : null;
    return (s ? s.name : '—') + ' — ' + (c ? c.name : (u.grade || 'كل الصفوف')) + ' — الترم ' + U.ar(u.term)
      + (u.gender ? (u.gender === 'ذكر' ? ' — بنين فقط' : ' — بنات فقط') : '');
  }

  /* ---------- شاشة الرصد ---------- */
  Screens.grades = function () {
  saveGradeUI();
    const u = ui();
    const grades = (App.state.settings.grades || []);
    if (!u.grade && grades.length) u.grade = grades[0];
    const subjects = App.state.subjects.filter(s => s.active && canSubject(s.id)).sort((a, b) => (a.order || 0) - (b.order || 0));
    if (!u.subjectId && subjects.length) u.subjectId = subjects[0].id;
    if (u.subjectId && !subjects.some(x => x.id === u.subjectId) && subjects.length) u.subjectId = subjects[0].id;
    const s = subj(u.subjectId);
    const classes = App.state.classes.filter(c => !u.grade || c.grade === u.grade);

    const sel = `
    <div class="card">
      <div class="card-head"><div><h3>اختيار الرصد</h3><div class="sub">الصف والفصل والمادة والترم ونوع الرصد</div></div>
        <div class="seg" id="gTab">
          <button data-gtab="entry" class="${u.tab === 'entry' ? 'on' : ''}">الرصد</button>
          <button data-gtab="matrix" class="${u.tab === 'matrix' ? 'on' : ''}">ما تم رصده</button>
          <button data-gtab="review" class="${u.tab === 'review' ? 'on' : ''}">المراجعة والقفل</button>
          <button data-gtab="print" class="${u.tab === 'print' ? 'on' : ''}">كشوف الرصد</button>
        </div>
      </div>
      <div class="card-body">
        <div class="toolbar">
          <label class="inline-field"><span>الصف</span>
            <select class="inline" id="gGrade">${UI.options(grades, u.grade, 'كل الصفوف')}</select></label>
          <label class="inline-field"><span>الفصل</span>
            <select class="inline" id="gClass">
              <option value="all">كل الفصول (${U.ar(classes.length)})</option>
              ${classes.map(c => `<option value="${c.id}"${c.id === u.classId ? ' selected' : ''}>${U.esc(c.name)}</option>`).join('')}
            </select></label>
          <label class="inline-field"><span>النوع</span>
            <select class="inline" id="gGender" title="فلتر النوع">
              <option value=""${!u.gender ? ' selected' : ''}>الكل (بنين وبنات)</option>
              <option value="ذكر"${u.gender === 'ذكر' ? ' selected' : ''}>بنين فقط</option>
              <option value="أنثى"${u.gender === 'أنثى' ? ' selected' : ''}>بنات فقط</option>
            </select></label>
          <label class="inline-field"><span>المادة</span>
            <select class="inline" id="gSubject">${subjects.map(x => `<option value="${x.id}"${x.id === u.subjectId ? ' selected' : ''}>${U.esc(x.name)}</option>`).join('')}</select></label>
          <label class="inline-field"><span>الترم</span>
            <select class="inline" id="gTerm">
              <option value="1"${u.term === 1 ? ' selected' : ''}>الترم الأول</option>
              <option value="2"${u.term === 2 ? ' selected' : ''}>الترم الثاني</option>
            </select></label>
          <label class="inline-field"><span>المرحلة</span>
            <select class="inline" id="gStage">
              <option value="yearwork"${u.stage === 'yearwork' ? ' selected' : ''}>أعمال السنة والعملي</option>
              <option value="exam"${u.stage === 'exam' ? ' selected' : ''}>الامتحان</option>
            </select></label>
          <label class="inline-field"><span>نوع الرصد</span>
            <select class="inline" id="gMode">
              <option value="detailed"${u.mode === 'detailed' ? ' selected' : ''}>تفصيلي (المكوّنات)</option>
              <option value="combined"${u.mode === 'combined' ? ' selected' : ''}>مجمع (المجموع فقط)</option>
            </select></label>
          <span class="spacer"></span>
          <span class="pill-count">${U.esc(label())}</span>
        </div>
      </div>
    </div>`;

    const body = u.tab === 'entry' ? entryView(s)
      : u.tab === 'matrix' ? matrixView()
      : u.tab === 'review' ? reviewView(s)
      : printView(s);
    return sel + body;
  };

  /* ---------- شاشة الإدخال ---------- */
  function entryView(s) {
    const u = ui();
    if (!s) return `<div class="alert alert-warn">اختر مادة أولاً.</div>`;
    const classes = scopeClasses();
    if (!classes.length) return `<div class="alert alert-warn">لا توجد فصول لهذا الصف. أضف الفصول من شاشة الصفوف والفصول.</div>`;
    const isExam = u.stage === 'exam';
    const detailed = (u.mode === 'detailed' || isExam) && !isFixedActivity(s);
    const headCells = isExam
      ? (u.examMode === 'secret'
        ? `<th class="num">م</th><th>الرقم السري</th><th class="num">الامتحان من ${U.ar(examMax(s))}</th><th class="num">المجموع</th>`
        : `<th class="num">م</th><th>اسم التلميذ</th><th class="num">رقم الجلوس</th><th class="num">الامتحان من ${U.ar(examMax(s))}</th><th class="num">المجموع</th>`)
      : `<th class="num">م</th><th>اسم التلميذ</th><th class="num">رقم الجلوس</th>` +
        (detailed
          ? COMPS.map(c => `<th class="num">${U.esc(c.label)}<div class="th-max">من ${U.ar(compMax(s, c.key))}</div></th>`).join('')
          : `<th class="num">أعمال السنة<div class="th-max">من ${U.ar(ywMax(s))}</div></th>`) +
        (pracMax(s) > 0 ? `<th class="num">العملي<div class="th-max">من ${U.ar(pracMax(s))}</div></th>` : '') +
        (detailed
          ? `<th class="num">المجموع المحسوب<div class="th-max">من ${U.ar(ywMax(s))}</div></th>`
          : `<th class="num">المجموع</th>`) +
        `<th class="num">أيام الغياب<div class="th-max">من ${U.ar(termDays(u.term))}</div></th>`;

    const blocks = classes.map(c => {
      const list = classStudents(c.id);
      const locked = isLocked(s.id, c.id, u.term);
      if (!list.length) {
        return `<div class="card"><div class="card-head"><div><h3>${U.esc(c.name)}</h3><div class="sub">لا يوجد تلاميذ في هذا الفصل</div></div></div></div>`;
      }
      const rows = list.map((st, i) => {
        const rec = recOf(st.id);
        const nameCell = isExam && u.examMode === 'secret'
          ? `<td class="num"><b>${U.esc(st.secretCode1 || st.secretCode2 || st.code || '—')}</b></td>`
          : `<td class="g-name">${U.esc(st.name)}</td><td class="num">${st.seatNumber ? U.ar(st.seatNumber) : '—'}</td>`;
        let cells = '';
        if (isExam) {
          const absent = rec && rec.examAbsent;
          cells = `<td class="num"><input class="g-inp exam" inputmode="text" data-col="exam" data-sid="${st.id}" data-cid="${c.id}" data-max="${examMax(s)}" value="${absent ? 'غ' : (rec && num(rec.exam) !== null ? U.ar(rec.exam) : '')}" ${locked ? 'disabled' : ''}></td>
            <td class="num g-total" data-total="${st.id}">${totalText(rec, s)}</td>`;
        } else {
          if (detailed) {
            cells = COMPS.map(cm => `<td class="num"><input class="g-inp" inputmode="decimal" data-col="${cm.key}" data-sid="${st.id}" data-cid="${c.id}" data-max="${compMax(s, cm.key)}" value="${rec && num((rec.comp || {})[cm.key]) !== null ? U.ar((rec.comp || {})[cm.key]) : ''}" ${locked ? 'disabled' : ''}></td>`).join('');
          } else {
            cells = `<td class="num"><input class="g-inp" inputmode="decimal" data-col="yearWorkTotal" data-sid="${st.id}" data-cid="${c.id}" data-max="${ywMax(s)}" value="${rec && num(rec.yearWorkTotal) !== null ? U.ar(rec.yearWorkTotal) : ''}" ${locked ? 'disabled' : ''}></td>`;
          }
          if (pracMax(s) > 0) {
            cells += `<td class="num"><input class="g-inp" inputmode="decimal" data-col="practical" data-sid="${st.id}" data-cid="${c.id}" data-max="${pracMax(s)}" value="${rec && num(rec.practical) !== null ? U.ar(rec.practical) : ''}" ${locked ? 'disabled' : ''}></td>`;
          }
          cells += `<td class="num g-total" data-total="${st.id}">${totalText(rec, s)}</td>
            <td class="num"><input class="g-inp abs" inputmode="numeric" data-col="absenceDays" data-sid="${st.id}" data-cid="${c.id}" data-max="${termDays(u.term)}" value="${rec && num(rec.absenceDays) !== null ? U.ar(rec.absenceDays) : ''}" ${locked ? 'disabled' : ''}></td>`;
        }
        return `<tr data-row="${st.id}">
          <td class="num">${U.ar(i + 1)}</td>${nameCell}${cells}
        </tr>`;
      }).join('');
      return `<div class="card">
        <div class="card-head"><div><h3>${U.esc(c.name)}</h3>
          <div class="sub">${U.ar(list.length)} تلميذاً · ${U.esc(s.name)} · الترم ${U.ar(u.term)} · ${STAGES[u.stage]}</div></div>
          <div class="row">
            ${locked ? UI.badge('مقفول', 'bad') : UI.badge('مفتوح للرصد', 'ok')}
            <button class="btn btn-sm" data-action="grade-lock" data-sid="${s.id}" data-cid="${c.id}">${locked ? 'فتح للتعديل' : 'قفل المادة'}</button>
          </div>
        </div>
        <div class="card-body tight">
          ${locked ? `<div class="alert alert-warn">المادة مقفولة لهذا الفصل. أي تعديل يحتاج صلاحية رئيس الكنترول وسبباً مكتوباً.</div>` : ''}
          <div class="table-wrap grade-wrap"><table class="tbl compact grade-tbl">
            <thead><tr>${headCells}</tr></thead>
            <tbody>${rows}</tbody>
            <tfoot><tr data-foot="${c.id}">${footCells(s, list, c.id)}</tr></tfoot>
          </table></div>
        </div>
      </div>`;
    }).join('');

    return `
      <div class="toolbar grade-toolbar">
        <span class="save-flag" id="gSaveFlag">الحفظ تلقائي بعد كل خانة</span>
        <span class="spacer"></span>
        ${isExam ? `<div class="seg" id="gExamMode">
            <button data-gmode="seat" class="${u.examMode === 'seat' ? 'on' : ''}">برقم الجلوس</button>
            <button data-gmode="secret" class="${u.examMode === 'secret' ? 'on' : ''}">بالرقم السري</button>
          </div>` : ''}
        <button class="btn btn-sm" data-action="grades-import">استيراد درجات من Excel</button>
        <button class="btn btn-sm" data-action="grade-export">تصدير الدرجات CSV</button>
      </div>
      <div class="alert alert-info">Enter ينزل للصف التالي في نفس العمود، وTab يروح للعمود اللي بعده. القيمة الأكبر من النهاية العظمى بتترفض فوراً. «غ» في الامتحان معناها غياب، و«٠» صفر محسوب.</div>
      ${blocks}`;
  }

  function refreshFoot(classId) {
    const u = ui();
    const s = subj(u.subjectId);
    const row = document.querySelector(`[data-foot="${classId}"]`);
    if (!row || !s) return;
    const list = classStudents(classId);
    row.innerHTML = footCells(s, list, classId);
  }

  function totalText(rec, s) {
    if (!rec) return '';
    const yw = recYwPartial(rec, s);
    const prac = pracMax(s) > 0 ? (num(rec.practical) || 0) : 0;
    const exam = rec.examAbsent ? 0 : (num(rec.exam) || 0);
    if (!yw && !prac && num(rec.exam) === null && !rec.examAbsent) return '';
    const total = yw + prac + exam;
    return U.ar(total) + (rec.examAbsent ? ' <span class="tiny muted">(غياب)</span>' : '');
  }

  function footCells(s, list, classId) {
    const u = ui();
    const recs = list.map(st => recOf(st.id));
    const isExam = u.stage === 'exam';
    const detailed = (u.mode === 'detailed' || isExam) && !isFixedActivity(s);
    const count = list.length;
    const cell = (vals, max) => {
      const filled = vals.filter(v => v !== null);
      const sum = filled.reduce((a, b) => a + b, 0);
      const avg = filled.length ? Math.round((sum / filled.length) * 10) / 10 : 0;
      return `<td class="num"><div class="foot-sum">${U.ar(sum)}</div><div class="tiny muted">المتوسط ${U.ar(avg)} — مكتمل ${U.ar(filled.length)} من ${U.ar(count)}</div></td>`;
    };
    let cells = `<td class="num tiny muted">إجمالي الفصل</td>${isExam && u.examMode === 'secret' ? '<td></td>' : '<td></td><td></td>'}`;
    if (isExam) {
      cells += cell(recs.map(r => (r && !r.examAbsent ? num(r.exam) : null)), examMax(s));
      cells += `<td class="num"><div class="foot-sum">غياب: ${U.ar(recs.filter(r => r && r.examAbsent).length)}</div></td>`;
    } else {
      if (detailed) cells += COMPS.map(cm => cell(recs.map(r => num((r && r.comp || {})[cm.key])), compMax(s, cm.key))).join('');
      else cells += cell(recs.map(r => num(r && r.yearWorkTotal)), ywMax(s));
      if (pracMax(s) > 0) cells += cell(recs.map(r => num(r && r.practical)), pracMax(s));
      cells += (() => {
        const vals = recs.map(r => recYwPartial(r, s));
        const sum = vals.reduce((a, b) => a + b, 0);
        const done = recs.filter(r => ywDone(r, s)).length;
        return `<td class="num"><div class="foot-sum">${U.ar(sum)}</div><div class="tiny muted">مكتمل ${U.ar(done)} من ${U.ar(count)}</div></td>`;
      })();
      cells += cell(recs.map(r => num(r && r.absenceDays)), termDays(u.term));
    }
    return cells;
  }

  /* ---------- مصفوفة ما تم رصده ---------- */
  function cellState(subject, classId) {
    const u = ui();
    const list = classStudents(classId);
    if (!list.length) return { kind: 'none', done: 0, total: 0, label: 'لا تلاميذ' };
    const recs = list.map(st => gradesOf().find(g => g.id === recId(st.id, subject.id, u.term)) || null);
    const yw = recs.filter(r => ywDone(r)).length;
    const ex = recs.filter(r => examDone(r, subject)).length;
    return { yw, ex, total: list.length };
  }

  function matrixView() {
    const u = ui();
    const subjects = App.state.subjects.filter(s => s.active && canSubject(s.id)).sort((a, b) => (a.order || 0) - (b.order || 0));
    const classes = scopeClasses();
    if (!classes.length) return `<div class="alert alert-warn">لا توجد فصول لهذا الصف.</div>`;
    const head = classes.map(c => `<th class="num" colspan="2">${U.esc(c.name)}</th>`).join('');
    const sub = classes.map(() => `<th class="num mini">أعمال السنة</th><th class="num mini">الامتحان</th>`).join('');
    const rows = subjects.map(s => {
      const cells = classes.map(c => {
        const st = cellState(s, c.id);
        const mk = (done) => {
          const kind = st.total === 0 ? 'none' : (done === st.total ? 'full' : (done === 0 ? 'empty' : 'part'));
          const txt = st.total === 0 ? '—' : `${U.ar(done)}/${U.ar(st.total)}`;
          return `<td class="num mcell ${kind}" data-matrix="1" data-sid="${s.id}" data-cid="${c.id}" data-stage="${done === st.yw && st.yw === st.total ? 'yearwork' : 'exam'}" title="اضغط للانتقال إلى الرصد">
            <span>${txt}</span><div class="tiny">${kind === 'full' ? 'مكتمل' : kind === 'empty' ? 'فارغ' : kind === 'none' ? '' : 'ناقص'}</div></td>`;
        };
        return mk(st.yw) + mk(st.ex);
      }).join('');
      return `<tr><td><b>${U.esc(s.name)}</b>${s.countsInTotal ? '' : ' <span class="tiny muted">لا تضاف للمجموع</span>'}</td>${cells}</tr>`;
    }).join('');
    const legend = `<div class="legend">
      <span><i class="dot full"></i> مكتمل</span><span><i class="dot part"></i> ناقص</span>
      <span><i class="dot empty"></i> فارغ</span><span><i class="dot none"></i> لا تلاميذ</span></div>`;
    return `<div class="card">
      <div class="card-head"><div><h3>ما تم رصده</h3><div class="sub">مادة × نوع رصد × فصل — الترم ${U.ar(u.term)}. اضغط أي خانة تفتح الرصد الناقص.</div></div>${legend}</div>
      <div class="card-body tight">
        <div class="table-wrap"><table class="tbl compact matrix-tbl">
          <thead><tr><th rowspan="2">المادة</th>${head}</tr><tr>${sub}</tr></thead>
          <tbody>${rows}</tbody>
        </table></div>
      </div>
    </div>`;
  }

  /* ---------- المراجعة والتحقق ---------- */
  function reviewView(s) {
    const u = ui();
    if (!s) return `<div class="alert alert-warn">اختر مادة أولاً.</div>`;
    const classes = scopeClasses();
    const issues = [];
    let checked = 0, students = 0;
    classes.forEach(c => {
      const list = classStudents(c.id);
      students += list.length;
      list.forEach(st => {
        const rec = gradesOf().find(g => g.id === recId(st.id, s.id, u.term));
        if (!rec) return;
        checked++;
        const name = st.name;
        const add = (kind, msg, col) => issues.push({ kind, msg, name, sid: st.id, cid: c.id, col: col || '' });
        if (u.mode === 'detailed' || rec.mode === 'detailed') {
          const vals = COMPS.map(cm => ({ cm, v: num((rec.comp || {})[cm.key]), max: compMax(s, cm.key) }));
          const filled = vals.filter(x => x.v !== null);
          vals.forEach(x => {
            if (x.v !== null && (x.v < 0 || x.v > x.max)) add('bad', `درجة ${x.cm.label} = ${U.ar(x.v)} أكبر من النهاية العظمى ${U.ar(x.max)}`, x.cm.key);
          });
          if (filled.length && filled.length < vals.length) {
            add('warn', 'صف فيه بيانات وناقصه مكوّنات: ' + vals.filter(x => x.v === null).map(x => x.cm.label).join('، '));
          }
        } else if (num(rec.yearWorkTotal) !== null && (num(rec.yearWorkTotal) < 0 || num(rec.yearWorkTotal) > ywMax(s))) {
          add('bad', `المجموع ${U.ar(rec.yearWorkTotal)} أكبر من ${U.ar(ywMax(s))}`);
        }
        if (pracMax(s) > 0) {
          const p = num(rec.practical);
          if (p !== null && (p < 0 || p > pracMax(s))) add('bad', `العملي ${U.ar(p)} أكبر من ${U.ar(pracMax(s))}`, 'practical');
        }
        if (examMax(s) > 0) {
          const ex = num(rec.exam);
          if (rec.examAbsent && ex !== null) add('bad', '«غ» مسجلة ومعاها درجة امتحان — لازم واحدة بس');
          if (ex !== null && (ex < 0 || ex > examMax(s))) add('bad', `الامتحان ${U.ar(ex)} أكبر من ${U.ar(examMax(s))}`, 'exam');
          if (!rec.examAbsent && ex === null) add('warn', 'الامتحان فاضي (لا درجة ولا «غ»)', 'exam');
        }
        const abs = num(rec.absenceDays);
        if (abs !== null && (abs < 0 || abs > termDays(u.term))) add('bad', `أيام الغياب ${U.ar(abs)} أكبر من أيام الترم ${U.ar(termDays(u.term))}`, 'absenceDays');
        const yw = recYw(rec, s);
        const allZero = (u.mode === 'detailed' || rec.mode === 'detailed')
          ? COMPS.every(cm => num((rec.comp || {})[cm.key]) === 0)
          : num(rec.yearWorkTotal) === 0;
        if (allZero && yw === 0) add('info', 'أعمال السنة كلها أصفار — تأكد إنها مش خانات فاضية');
        if (yw === null && num(rec.exam) !== null) add('info', 'فيه درجة امتحان وأعمال السنة ناقصة');
      });
    });

    const counts = { bad: issues.filter(i => i.kind === 'bad').length, warn: issues.filter(i => i.kind === 'warn').length, info: issues.filter(i => i.kind === 'info').length };
    const rows = issues.map(i => `<tr>
      <td>${i.kind === 'bad' ? UI.badge('خطأ', 'bad') : i.kind === 'warn' ? UI.badge('ناقص', 'warn') : UI.badge('تنبيه', 'info')}</td>
      <td>${U.esc(i.name)}</td>
      <td>${U.esc(i.msg)}</td>
      <td class="num"><button class="btn btn-sm" data-action="grade-jump" data-sid="${i.sid}" data-cid="${i.cid}" data-col="${U.esc(i.col)}">افتح الخانة</button></td>
    </tr>`).join('');

    const classTotals = classes.map(c => {
      const list = classStudents(c.id);
      const recs = list.map(st => gradesOf().find(g => g.id === recId(st.id, s.id, u.term)) || null);
      const yw = recs.map(r => recYw(r, s)).filter(v => v !== null);
      const ex = recs.filter(r => r && !r.examAbsent).map(r => num(r.exam)).filter(v => v !== null);
      const sum = a => a.reduce((x, y) => x + y, 0);
      return `<tr><td>${U.esc(c.name)}</td><td class="num">${U.ar(list.length)}</td>
        <td class="num">${U.ar(recs.filter(r => ywDone(r)).length)}</td>
        <td class="num">${yw.length ? U.ar(sum(yw)) : '—'}</td>
        <td class="num">${yw.length ? U.ar(Math.round((sum(yw) / yw.length) * 10) / 10) : '—'}</td>
        <td class="num">${ex.length ? U.ar(sum(ex)) : '—'}</td>
        <td class="num">${U.ar(recs.filter(r => r && r.examAbsent).length)}</td></tr>`;
    }).join('');

    const locks = classes.map(c => {
      const l = lockOf(s.id, c.id, u.term);
      return `<tr><td>${U.esc(c.name)}</td>
        <td>${l && l.locked ? UI.badge('مقفول', 'bad') : UI.badge('مفتوح', 'ok')}</td>
        <td>${l && l.lockedAt ? U.fmtDateTime(l.lockedAt) + ' — ' + U.esc(l.lockedByName || '') : '—'}</td>
        <td>${l && l.unlockReason ? U.esc(l.unlockReason) : '—'}</td>
        <td class="num"><button class="btn btn-sm" data-action="grade-lock" data-sid="${s.id}" data-cid="${c.id}">${l && l.locked ? 'فتح للتعديل' : 'قفل المادة'}</button></td>
      </tr>`;
    }).join('');

    return `
    <div class="stats">
      ${UI.stat('تلاميذ في النطاق', U.ar(students), `${U.ar(checked)} لهم بيانات رصد`)}
      ${UI.stat('أخطاء', U.ar(counts.bad), 'لازم تتصحح قبل القفل', counts.bad ? 'warn' : 'ok')}
      ${UI.stat('نواقص', U.ar(counts.warn), 'خلايا فاضية أو غير مكتملة')}
      ${UI.stat('تنبيهات', U.ar(counts.info), 'صفر مقابل فراغ')}
    </div>

    <div class="card">
      <div class="card-head"><div><h3>المراجعة والتحقق قبل القفل</h3><div class="sub">${U.esc(label())}</div></div>
        <button class="btn btn-sm" data-action="grades-import">استيراد درجات من Excel</button></div>
      <div class="card-body tight">
        ${issues.length ? `<div class="table-wrap"><table class="tbl compact">
          <thead><tr><th>النوع</th><th>التلميذ</th><th>الملاحظة</th><th class="num">إجراء</th></tr></thead>
          <tbody>${rows}</tbody></table></div>`
        : `<div class="alert alert-ok">لا توجد ملاحظات في النطاق المحدد. الرصد سليم من ناحية الحدود والتكامل.</div>`}
      </div>
    </div>

    <div class="card">
      <div class="card-head"><div><h3>مجاميع الأعمدة</h3><div class="sub">لكل فصل على حدة</div></div></div>
      <div class="card-body tight">
        <div class="table-wrap"><table class="tbl compact">
          <thead><tr><th>الفصل</th><th class="num">العدد</th><th class="num">أعمال السنة مكتملة</th><th class="num">مجموع الأعمال</th><th class="num">المتوسط</th><th class="num">مجموع الامتحان</th><th class="num">غياب الامتحان</th></tr></thead>
          <tbody>${classTotals || '<tr><td colspan="7">لا فصول</td></tr>'}</tbody></table></div>
      </div>
    </div>

    <div class="card">
      <div class="card-head"><div><h3>قفل المادة</h3><div class="sub">القفل يمنع التعديل إلا بصلاحية رئيس الكنترول وسبب مكتوب</div></div></div>
      <div class="card-body tight">
        <div class="table-wrap"><table class="tbl compact">
          <thead><tr><th>الفصل</th><th>الحالة</th><th>وقت القفل</th><th>سبب آخر فتح</th><th class="num">إجراء</th></tr></thead>
          <tbody>${locks || '<tr><td colspan="5">لا فصول</td></tr>'}</tbody></table></div>
      </div>
    </div>`;
  }

  /* ---------- كشوف الرصد ---------- */
  function printView(s) {
    const u = ui();
    if (!s) return `<div class="alert alert-warn">اختر مادة أولاً.</div>`;
    const classes = scopeClasses();
    const optClass = classes.map(c => `<option value="${c.id}">${U.esc(c.name)}</option>`).join('');
    return `
    <div class="card">
      <div class="card-head"><div><h3>كشف رصد فاضي للمدرسين</h3><div class="sub">يُطبع بالقلم قبل الإدخال — أعمدة أعمال السنة والعملي والامتحان</div></div></div>
      <div class="card-body">
        <div class="toolbar">
          <select class="inline" id="gpClass">${optClass}<option value="all">كل الفصول</option></select>
          <select class="inline" id="gpId">
            <option value="name">بالأسماء</option>
            <option value="seat">برقم الجلوس</option>
            <option value="secret">بالرقم السري (بدون أسماء)</option>
          </select>
          <button class="btn btn-primary" data-action="grade-print" data-filled="0">معاينة وطباعة</button>
        </div>
      </div>
    </div>
    <div class="card">
      <div class="card-head"><div><h3>كشف رصد بالدرجات</h3><div class="sub">بعد الإدخال — فيه المجاميع والمتوسطات وخانات التوقيع</div></div></div>
      <div class="card-body">
        <div class="toolbar">
          <select class="inline" id="gpClass2">${optClass}<option value="all">كل الفصول</option></select>
          <select class="inline" id="gpId2">
            <option value="name">بالأسماء</option>
            <option value="seat">برقم الجلوس</option>
            <option value="secret">بالرقم السري (بدون أسماء)</option>
          </select>
          <button class="btn btn-primary" data-action="grade-print" data-filled="1">معاينة وطباعة</button>
        </div>
      </div>
    </div>`;
  }

  /* ---------- الحفظ التلقائي ---------- */
  let saveTimer = null;
  function flag(text, kind) {
    const el = document.getElementById('gSaveFlag');
    if (el) { el.textContent = text; el.className = 'save-flag ' + (kind || ''); }
  }

  async function recordFor(sid, cid, create) {
    const u = ui();
    const id = recId(sid, u.subjectId, u.term);
    let rec = gradesOf().find(g => g.id === id);
    if (!rec && create) {
      const st = App.state.students.find(x => x.id === sid) || {};
      rec = { id, studentId: sid, classId: cid, subjectId: u.subjectId, grade: st.grade || '', term: u.term,
        mode: u.mode, comp: { monthly: null, behavior: null, homework: null, weekly: null },
        yearWorkTotal: null, practical: null, exam: null, examAbsent: false, absenceDays: null };
    }
    return rec || null;
  }

  async function saveCell(inp) {
    const u = ui();
    const s = subj(u.subjectId);
    if (!s) return;
    if (!App.can('grades')) { UI.toast('غير مسموح لك برصد الدرجات', 'bad'); return; }
    App.bumpPending(1);
    try { await saveCellInner(inp, u, s); } finally { App.bumpPending(-1); }
  }

  /* اسم العمود على السيرفر — بيتبعت مع المسح المقصود عشان الحارس هناك يسمح بيه بس */
  const SERVER_COL = { monthly: 'monthly', behavior: 'behaviour', homework: 'homework', weekly: 'weekly',
    yearWorkTotal: 'year_total', practical: 'practical', exam: 'exam', absenceDays: 'absence_days', activity: 'activity' };
  function serverCol(col) { return SERVER_COL[col] || null; }

  /* شريط «رجّع» بعد أي مسح — بيفضل ظاهر دقيقة، وبضغطة واحدة بيرجّع القيمة القديمة */
  let undoState = null;
  function hideUndo() {
    const bar = document.getElementById('gradeUndoBar');
    if (bar) bar.remove();
    undoState = null;
  }
  function showUndo(sid, col, oldVal, s) {
    hideUndo();
    undoState = { sid: sid, col: col, oldVal: oldVal, subjectId: s ? s.id : '' };
    const bar = document.createElement('div');
    bar.id = 'gradeUndoBar';
    bar.setAttribute('style', 'position:fixed;bottom:16px;left:50%;transform:translateX(-50%);z-index:9999;' +
      'background:#2b1a1a;color:#fff;border:1px solid #7a3b3b;border-radius:12px;padding:10px 14px;' +
      'display:flex;gap:12px;align-items:center;box-shadow:0 8px 24px rgba(0,0,0,.35);font-size:14px;max-width:92vw');
    bar.innerHTML = '<span>اتشالت درجة ' + U.esc(colLabel(col)) + ' — ' + U.esc(studentName(sid)) + '</span>' +
      '<button class="btn btn-sm btn-primary" data-undo>رجّع</button>' +
      '<button class="btn btn-sm btn-ghost" data-dismiss>إغلاق</button>';
    document.body.appendChild(bar);
    bar.querySelector('[data-undo]').addEventListener('click', async () => {
      const st = undoState;
      hideUndo();
      if (!st) return;
      const ok = await restoreValue(st.sid, st.col, st.oldVal);
      UI.toast(ok ? 'تم الرجوع للقيمة القديمة' : 'تعذر الرجوع — القيمة مش موجودة', ok ? 'ok' : 'bad');
      App.render();
    });
    bar.querySelector('[data-dismiss]').addEventListener('click', hideUndo);
    setTimeout(() => { if (undoState && undoState.sid === sid && undoState.col === col) hideUndo(); }, 60000);
  }

  /* إرجاع قيمة قديمة بعد مسح — بنفس مسار الحفظ (سجل تعديلات + مزامنة) */
  async function restoreValue(sid, col, val) {
    const u = ui();
    const rec = await recordFor(sid, null, true);
    if (!rec) return false;
    setValue(rec, col, val);
    if (rec.cleared) { delete rec.cleared[col]; if (!Object.keys(rec.cleared).length) delete rec.cleared; }
    if (Array.isArray(rec.clearOk)) {
      rec.clearOk = rec.clearOk.filter(c => c !== serverCol(col));
      if (!rec.clearOk.length) delete rec.clearOk;
    }
    rec.updatedAt = (window.Sync && Sync.nowIso) ? Sync.nowIso() : new Date().toISOString();
    rec.updatedBy = App.state.user ? (App.state.user.displayName || App.state.user.username) : '';
    await DB.put('grades', rec);
    const i = gradesOf().findIndex(g => g.id === rec.id);
    if (i >= 0) App.state.grades[i] = rec; else App.state.grades.push(rec);
    const s2 = subj(rec.subjectId);
    await App.log('تعديل درجة', 'grades', rec.id,
      `${studentName(sid)} — ${s2 ? s2.name : ''} — ${colLabel(col)}`, 'فاضي', String(val) + ' (تراجع عن مسح)');
    return true;
  }

  async function saveCellInner(inp, u, s) {
    const sid = inp.dataset.sid, cid = inp.dataset.cid, col = inp.dataset.col;
    const max = Number(inp.dataset.max) || 0;
    /* مفيش كتابة إلا لو المستخدم كتب في الخانة بنفسه.
       ده بيمنع إن مجرد إعادة رسم الشاشة (فتح قفل/تحديث) يبعت قيمة فاضية تمسح الدرجة. */
    if (!inp._typed) return;
    const lock = lockOf(s.id, cid, u.term);
    if (lock && lock.locked) { UI.toast('المادة مقفولة — افتحها بصلاحية رئيس الكنترول وسبب مكتوب', 'warn'); return; }
    const raw = U.toLatin(inp.value).trim();
    const rec = await recordFor(sid, cid, true);
    if (!rec) return;
    const before = snapshotValue(rec, col);
    rec.cleared = rec.cleared || {};
    if (col === 'exam' && raw === 'غ') {
      rec.examAbsent = true; rec.exam = null;
      rec.cleared[col] = 1;
    } else if (raw === '') {
      /* الخانة كان فيها قيمة؟ نطلب تأكيد قبل ما تتشال — عشان المسح بالغلط بالكيبورد */
      const hadValue = before !== null && before !== undefined && String(before).trim() !== '';
      if (hadValue) {
        const okDel = await UI.confirm({
          title: 'مسح درجة',
          message: 'هتشيل درجة ' + colLabel(col) + ' للتلميذ ' + studentName(sid) + '؟',
          detail: 'القيمة الحالية ' + U.ar(before) + ' — لو مسحت هتتشال من الشيت ومن السيرفر.',
          okText: 'امسح الدرجة',
          danger: true
        });
        if (!okDel) { inp.value = U.ar(before); clearBad(inp); return; }
      }
      if (col === 'exam') rec.examAbsent = false;
      setValue(rec, col, null);
      rec.cleared[col] = 1;             /* مسح واضح من المستخدم — ده اللي بس مسموح يمسح على السيرفر */
      const sc = serverCol(col);
      if (sc) rec.clearOk = [sc];       /* علامة «مسح مقصود» — الحارس على السيرفر بيمررها بس */
    } else {
      const v = Number(raw);
      if (!Number.isFinite(v)) { markBad(inp, 'قيمة غير رقمية'); return; }
      if (v < 0 || v > max) { markBad(inp, `النهاية العظمى ${U.ar(max)}`); return; }
      if (col === 'exam') rec.examAbsent = false;
      setValue(rec, col, v);
      delete rec.cleared[col];
    }
    clearBad(inp);
    if (col !== 'yearWorkTotal' && col !== 'practical' && col !== 'exam' && col !== 'absenceDays') {
      rec.mode = 'detailed';
    }
    if (col === 'yearWorkTotal') rec.mode = 'combined';
    rec.yearWorkTotal = rec.mode === 'combined' ? num(rec.yearWorkTotal) : (appComps(s).every(c => num((rec.comp || {})[c.key]) !== null) ? ywSum(rec.comp) : null);
    rec.updatedAt = (window.Sync && Sync.nowIso) ? Sync.nowIso() : new Date().toISOString();
    rec.updatedBy = App.state.user ? (App.state.user.displayName || App.state.user.username) : '';
    await DB.put('grades', rec);
    const i = gradesOf().findIndex(g => g.id === rec.id);
    if (i >= 0) App.state.grades[i] = rec; else App.state.grades.push(rec);
    const after = snapshotValue(rec, col);
    if (raw === '' && before !== null && before !== undefined && String(before).trim() !== '') showUndo(sid, col, before, s);
    if (String(before) !== String(after) && before !== '' && before !== null) {
      await App.log('تعديل درجة', 'grades', rec.id,
        `${studentName(sid)} — ${s.name} — ${colLabel(col)}`,
        String(before), String(after) + (lock && lock.unlockReason ? ` (سبب الفتح: ${lock.unlockReason})` : ''));
    }
    refreshFoot(cid);
    const totalEl = document.querySelector(`[data-total="${sid}"]`);
    if (totalEl) totalEl.innerHTML = totalText(rec, s);
    if (col === 'exam') inp.value = rec.examAbsent ? 'غ' : (num(rec.exam) !== null ? U.ar(rec.exam) : '');
    else if (raw !== '') inp.value = U.ar(U.toLatin(inp.value).trim());
    flag('اتحفظ ' + new Date().toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' }), 'ok');
  }

  function setValue(rec, col, v) {
    if (col === 'absenceDays') { rec.absenceDays = v; return; }
    if (col === 'yearWorkTotal') { rec.yearWorkTotal = v; return; }
    if (col === 'practical') { rec.practical = v; return; }
    if (col === 'exam') { rec.exam = v; return; }
    rec.comp = rec.comp || {};
    rec.comp[col] = v;
  }
  function snapshotValue(rec, col) {
    if (col === 'exam') return rec.examAbsent ? 'غ' : num(rec.exam);
    if (col === 'absenceDays') return num(rec.absenceDays);
    if (col === 'yearWorkTotal') return num(rec.yearWorkTotal);
    if (col === 'practical') return num(rec.practical);
    return num((rec.comp || {})[col]);
  }
  /* استرجاع قيم الدرجات من سجل التعديلات — خريطة صريحة، ورفض أي حاجة مش مطابقة */
  const COL_WHITELIST = {
    'اختبارات شهرية': 'monthly',
    'سلوك ومواظبة': 'behavior',
    'كراس الواجب': 'homework',
    'التقييمات الأسبوعية': 'weekly',
    'الامتحان': 'exam',
    'العملي': 'practical',
    'أعمال السنة (مجمع)': 'yearWorkTotal',
    'أيام الغياب': 'absenceDays'
  };
  function colFromLabel(lbl) {
    const t = String(lbl || '').trim();
    return Object.prototype.hasOwnProperty.call(COL_WHITELIST, t) ? COL_WHITELIST[t] : null;
  }
  function maxForCol(s, col, term) {
    if (!s) return null;
    if (col === 'exam') return examMax(s);
    if (col === 'practical') return pracMax(s);
    if (col === 'yearWorkTotal') return ywMax(s);
    if (col === 'absenceDays') return termDays(term);
    if (COMPS.some(c => c.key === col)) return compMax(s, col);
    return null;
  }
  function recIdParts(id) {
    const p = String(id || '').split('|');
    return { sid: p[0] || '', subj: p[1] || '', term: Number(p[2]) || 0 };
  }
  /* الخطة + المرفوض مع السبب */
  App.gradesRecoveryCheck = async function () {
    let all = [];
    try { all = await DB.getAll('audit'); } catch (e) { all = App.state.audit || []; }
    const logs = (all || [])
      .filter(a => a.action === 'تعديل درجة' && a.entity === 'grades' && a.entityId)
      .slice().sort((a, b) => String(a.ts).localeCompare(String(b.ts)));
    const plan = [], rejects = [];
    for (const l of logs) {
      const parts = String(l.item || '').split('—').map(x => x.trim());
      const lbl = parts[parts.length - 1] || '';
      const col = colFromLabel(lbl);
      if (!col) { rejects.push({ id: l.entityId, col: lbl, why: 'اسم عمود غير معروف' }); continue; }
      const raw = String(l.newValue == null ? '' : l.newValue).replace(/\s*\(سبب.*$/, '').trim();
      if (raw === '') continue;
      if (raw === 'غ') { rejects.push({ id: l.entityId, col: col, why: 'غياب امتحان — بيتسجل من شاشة الامتحان' }); continue; }
      const val = num(U.toLatin(raw));
      if (val === null || !isFinite(val)) { rejects.push({ id: l.entityId, col: col, why: 'قيمة مش رقم' }); continue; }
      if (val < 0) { rejects.push({ id: l.entityId, col: col, why: 'قيمة سالبة' }); continue; }
      const rp = recIdParts(l.entityId);
      const s = subj(rp.subj);
      if (!s) { rejects.push({ id: l.entityId, col: col, why: 'المادة مش موجودة' }); continue; }
      const mx = maxForCol(s, col, rp.term);
      if (mx === null) { rejects.push({ id: l.entityId, col: col, why: 'العمود مش تابع للمادة' }); continue; }
      if (mx > 0 && val > mx) { rejects.push({ id: l.entityId, col: col, why: 'أكبر من النهاية العظمى ' + U.ar(mx) }); continue; }
      plan.push({ id: l.entityId, col: col, val: val, ts: l.ts, item: l.item });
    }
    return { plan: plan, rejects: rejects };
  };
  App.gradesRecoveryPlan = async function () { return (await App.gradesRecoveryCheck()).plan; };
  /* تقرير قبل التطبيق: لكل عمود كام قيمة في السجل، كام فاضي على الجهاز، وكام اترفض وليه */
  App.gradesRecoveryReport = async function () {
    const chk = await App.gradesRecoveryCheck();
    const plan = chk.plan;
    const planBy = {}, rejBy = {};
    plan.forEach(p => { planBy[p.col] = (planBy[p.col] || 0) + 1; });
    chk.rejects.forEach(r => { const k = r.col || '؟'; rejBy[k] = (rejBy[k] || 0) + 1; });
    const rows = await DB.getAll('grades');
    const emptyBy = {};
    const cols = ['monthly', 'behavior', 'homework', 'weekly', 'exam', 'practical', 'absenceDays', 'yearWorkTotal'];
    cols.forEach(c => { emptyBy[c] = 0; });
    rows.forEach(r => {
      const comp = r.comp || {};
      const val = (c) => (c === 'exam' ? r.exam : c === 'practical' ? r.practical
        : c === 'absenceDays' ? r.absenceDays : c === 'yearWorkTotal' ? r.yearWorkTotal : comp[c]);
      cols.forEach(c => { if (val(c) == null) emptyBy[c]++; });
    });
    return { rows: rows.length, planTotal: plan.length, planBy: planBy, rejects: chk.rejects.length, rejBy: rejBy,
      rejSample: chk.rejects.slice(0, 5), emptyBy: emptyBy, cols: cols };
  };

  App.recoverGradesFromAudit = async function (apply) {
    const chk = await App.gradesRecoveryCheck();
    const plan = chk.plan;
    if (!apply) return { count: plan.length, rejects: chk.rejects.length, sample: plan.slice(-5) };
    let n = 0, missing = 0, kept = 0, bad = 0, mismatch = 0;
    const badList = [];
    for (const p of plan) {
      const rec = await DB.get('grades', p.id);
      if (!rec) { missing++; continue; }
      const cur = snapshotValue(rec, p.col);
      if (cur !== null && cur !== '') { kept++; continue; }
      const rp = recIdParts(p.id);
      const s = subj(rp.subj);
      const mx = maxForCol(s, p.col, rp.term);
      setValue(rec, p.col, p.val);
      const wrote = snapshotValue(rec, p.col);
      if (wrote === null || wrote !== p.val || (mx !== null && mx > 0 && wrote > mx)) {
        bad++; if (badList.length < 5) badList.push({ id: p.id, col: p.col, val: p.val, max: mx });
        continue;
      }
      rec.updatedAt = (window.Sync && Sync.nowIso) ? Sync.nowIso() : new Date().toISOString();
      await DB.put('grades', rec);
      const back = await DB.get('grades', p.id);
      if (!back || snapshotValue(back, p.col) !== p.val) mismatch++;
      n++;
    }
    await App.reload();
    App.render();
    return { applied: n, missing: missing, kept: kept, rejected: chk.rejects.length, bad: bad, badList: badList, mismatch: mismatch };
  };

  function colLabel(col) {
    const c = COMPS.find(x => x.key === col);
    return c ? c.label : ({ exam: 'الامتحان', practical: 'العملي', yearWorkTotal: 'أعمال السنة (مجمع)', absenceDays: 'أيام الغياب' }[col] || col);
  }
  function studentName(sid) {
    const st = App.state.students.find(x => x.id === sid);
    return st ? st.name : sid;
  }
  function markBad(inp, msg) {
    inp.classList.add('bad');
    UI.toast('مرفوض: ' + msg, 'bad', 3200);
  }
  function clearBad(inp) { inp.classList.remove('bad'); }

  function moveFocus(inp, dir) {
    const col = inp.dataset.col;
    const all = Array.from(document.querySelectorAll(`.g-inp[data-col="${col}"]:not([disabled])`));
    const i = all.indexOf(inp);
    const next = all[i + dir];
    if (next) { next.focus(); next.select && next.select(); }
  }

  /* ---------- الربط ---------- */
  App.bindGrades = function () {
    const u = ui();
    document.querySelectorAll('#gTab [data-gtab]').forEach(b => b.addEventListener('click', () => { u.tab = b.dataset.gtab; App.render(); }));
    document.querySelectorAll('#gExamMode [data-gmode]').forEach(b => b.addEventListener('click', () => { u.examMode = b.dataset.gmode; App.render(); }));
    const bind = (id, key, cast) => {
      const el = document.getElementById(id);
      if (el) el.addEventListener('change', () => { u[key] = cast ? cast(el.value) : el.value; if (key === 'grade') { u.classId = ''; } App.render(); });
    };
    bind('gGrade', 'grade'); bind('gClass', 'classId'); bind('gSubject', 'subjectId');
    bind('gGender', 'gender');
    bind('gTerm', 'term', Number); bind('gStage', 'stage'); bind('gMode', 'mode');

    const views = document.getElementById('views');
    if (!views) return;
    views.addEventListener('input', e => {
      const inp = e.target.closest('.g-inp');
      if (!inp) return;
      inp._typed = true;
      clearTimeout(inp._t);
      inp._t = setTimeout(() => { saveCell(inp).catch(err => UI.toast('تعذر الحفظ: ' + err.message, 'bad')); }, 450);
    });
    views.addEventListener('focusout', e => {
      const inp = e.target.closest('.g-inp');
      if (!inp) return;
      clearTimeout(inp._t);
      saveCell(inp).catch(err => UI.toast('تعذر الحفظ: ' + err.message, 'bad'));
    });
    views.addEventListener('keydown', e => {
      const inp = e.target.closest('.g-inp');
      if (!inp) return;
      if (e.key === 'Enter') { e.preventDefault(); clearTimeout(inp._t); saveCell(inp).then(() => moveFocus(inp, e.shiftKey ? -1 : 1)); }
      else if (e.key === 'ArrowDown') { e.preventDefault(); moveFocus(inp, 1); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); moveFocus(inp, -1); }
      else if (e.key === 'ArrowLeft') { const n = nextCol(inp, 1); if (n) { e.preventDefault(); n.focus(); } }
      else if (e.key === 'ArrowRight') { const n = nextCol(inp, -1); if (n) { e.preventDefault(); n.focus(); } }
    });
    views.addEventListener('click', e => {
      const cell = e.target.closest('[data-matrix]');
      if (cell) {
        u.subjectId = cell.dataset.sid; u.classId = cell.dataset.cid;
        u.stage = cell.dataset.stage === 'exam' ? 'exam' : 'yearwork';
        u.tab = 'entry'; App.render(); return;
      }
    });
  };

  function nextCol(inp, dir) {
    const row = inp.closest('tr');
    if (!row) return null;
    const ins = Array.from(row.querySelectorAll('.g-inp:not([disabled])'));
    const i = ins.indexOf(inp);
    return ins[i + dir] || null;
  }

  /* ---------- إجراءات ---------- */
  Actions['grade-lock'] = async function (el) {
    const sid = el.dataset.sid, cid = el.dataset.cid;
    const u = ui();
    const s = subj(sid), c = cls(cid);
    if (!s || !c) return;
    const id = sid + '|' + cid + '|' + u.term;
    const lock = lockOf(sid, cid, u.term);
    const isLockedNow = !!(lock && lock.locked);
    if (!isLockedNow) {
      if (!App.can('lock')) return UI.toast('قفل المادة لرئيس الكنترول أو مسئول الحاسب', 'bad');
      const ok = await UI.confirm({ title: 'قفل المادة', message: `قفل رصد ${s.name} لفصل ${c.name} — الترم ${U.ar(u.term)}؟`, detail: 'بعد القفل لا يمكن التعديل إلا بصلاحية رئيس الكنترول وسبب مكتوب.' });
      if (!ok) return;
      const rec = { id, subjectId: sid, classId: cid, term: u.term, locked: true, lockedAt: new Date().toISOString(),
        lockedBy: App.state.user ? App.state.user.id : '', lockedByName: App.state.user ? (App.state.user.displayName || App.state.user.username) : '',
        unlockReason: '', unlockedAt: '', unlockedBy: '' };
      await DB.put('locks', rec);
      App.state.locks = (App.state.locks || []).filter(l => l.id !== id).concat([rec]);
      await App.log('قفل مادة', 'locks', id, `${s.name} — ${c.name} — الترم ${u.term}`, 'مفتوح', 'مقفول');
      UI.toast('تم قفل المادة', 'ok');
      App.render();
      return;
    }
    if (!App.can('unlock')) return UI.toast('فتح المادة المقفولة لرئيس الكنترول أو مسئول الحاسب فقط', 'bad', 4000);
    const m = UI.modal({
      title: 'فتح المادة للتعديل',
      narrow: true,
      body: `<p>فتح ${U.esc(s.name)} — ${U.esc(c.name)} للتعديل. السبب إلزامي وبيتسجل في سجل التعديلات مع كل تعديل.</p>
        <textarea id="unlockReason" rows="3" placeholder="سبب فتح المادة بعد قفلها"></textarea>`,
      footer: `<button class="btn btn-danger" data-ok>فتح للتعديل</button><button class="btn" data-cancel>إلغاء</button>`
    });
    m.foot.querySelector('[data-cancel]').addEventListener('click', () => m.close());
    m.foot.querySelector('[data-ok]').addEventListener('click', async () => {
      const reason = (m.body.querySelector('#unlockReason').value || '').trim();
      if (reason.length < 5) return UI.toast('اكتب سبباً واضحاً (٥ أحرف على الأقل)', 'warn');
      const rec = { ...(lock || { id, subjectId: sid, classId: cid, term: u.term }), locked: false,
        unlockReason: reason, unlockedAt: new Date().toISOString(),
        unlockedBy: App.state.user.id, unlockedByName: App.state.user.displayName || App.state.user.username };
      await DB.put('locks', rec);
      App.state.locks = (App.state.locks || []).filter(l => l.id !== id).concat([rec]);
      await App.log('فتح مادة مقفولة', 'locks', id, `${s.name} — ${c.name} — الترم ${u.term}`, 'مقفول', 'مفتوح — ' + reason);
      m.close();
      UI.toast('المادة مفتوحة للتعديل — السبب متسجل', 'ok', 4000);
      App.render();
    });
  };

  Actions['grade-jump'] = function (el) {
    const u = ui();
    u.classId = el.dataset.cid; u.tab = 'entry';
    u.stage = el.dataset.col === 'exam' ? 'exam' : 'yearwork';
    App.render();
    setTimeout(() => {
      const sel = el.dataset.col ? `.g-inp[data-sid="${el.dataset.sid}"][data-col="${el.dataset.col}"]` : `.g-inp[data-sid="${el.dataset.sid}"]`;
      const inp = document.querySelector(sel);
      if (inp) { inp.focus(); inp.select && inp.select(); }
    }, 250);
  };

  Actions['grade-print'] = function (el) {
    const u = ui();
    const filled = el.dataset.filled === '1';
    const cSel = document.getElementById(filled ? 'gpClass2' : 'gpClass');
    const idSel = document.getElementById(filled ? 'gpId2' : 'gpId');
    const scope = cSel ? cSel.value : (u.classId || 'all');
    const idCol = idSel ? idSel.value : 'name';
    const classes = App.state.classes.filter(c => scope === 'all' ? (!u.grade || c.grade === u.grade) : c.id === scope);
    if (!classes.length) return UI.toast('لا فصول للطباعة', 'warn');
    GradePrint.open(subj(u.subjectId), classes, u.term, { filled, idCol });
  };

  Actions['grade-export'] = function () {
    const u = ui();
    const s = subj(u.subjectId);
    if (!s) return UI.toast('اختر مادة', 'warn');
    const classes = scopeClasses();
    const head = ['الفصل', 'م', 'اسم التلميذ', 'رقم الجلوس', 'الرقم السري', 'شهري', 'سلوك', 'واجب', 'أسبوعي', 'أعمال السنة', 'العملي', 'الامتحان', 'غياب الامتحان', 'المجموع', 'أيام الغياب'];
    const lines = [head.join(',')];
    classes.forEach(c => {
      classStudents(c.id).forEach((st, i) => {
        const rec = gradesOf().find(g => g.id === recId(st.id, s.id, u.term)) || {};
        const comp = rec.comp || {};
        const yw = recYw(rec, s);
        const total = (yw || 0) + (num(rec.practical) || 0) + (rec.examAbsent ? 0 : (num(rec.exam) || 0));
        const q = v => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
        lines.push([c.name, i + 1, st.name, st.seatNumber || '', st.secretCode1 || st.secretCode2 || '', comp.monthly, comp.behavior, comp.homework, comp.weekly, yw, rec.practical, rec.exam, rec.examAbsent ? 'غ' : '', total, rec.absenceDays].map(q).join(','));
      });
    });
    U.download(`رصد-${s.name}-الترم${u.term}.csv`, '\ufeff' + lines.join('\r\n'), 'text/csv;charset=utf-8');
    UI.toast('تم تصدير ملف CSV', 'ok');
  };

  /* حفظ خانة من شاشة تانية (الشيت اليدوي) بنفس مسار الحفظ بتاع شاشة الرصد:
     نفس التحقق من النهاية العظمى، ونفس القفل، ونفس الـcleared، ونفس سجل التعديلات. */
  async function saveCellFor(inp, term, s) {
    if (!s) return;
    if (!App.can('grades')) { UI.toast('غير مسموح لك برصد الدرجات', 'bad'); return; }
    const u = ui();
    const prev = { subjectId: u.subjectId, term: u.term, mode: u.mode };
    u.subjectId = s.id;
    u.term = Number(term) === 2 ? 2 : 1;
    u.mode = 'detailed';
    App.bumpPending(1);
    try { await saveCellInner(inp, u, s); } finally {
      u.subjectId = prev.subjectId; u.term = prev.term; u.mode = prev.mode;
      App.bumpPending(-1);
    }
  }

  return { COMPS, STAGES, subj, canSubject, cls, classStudents, scopeClasses, recId, recOf, recYw, recYwPartial, appComps, ywDone, examDone, compMax, ywMax, examMax, pracMax, isFixedActivity, ACT_TERM_MAX, termDays, lockOf, isLocked, gradesOf, label, num, totalText, saveCellFor };
})();
