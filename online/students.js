/* ================= شاشة التلاميذ ================= */
window.Screens = window.Screens || {};
window.Actions = window.Actions || {};

(function () {
  const RELIGIONS = ['مسلم', 'مسيحي'];
  const STATUSES = ['مستجد', 'منقول', 'معيد', 'منازل'];
  const STUDENT_STATUS = ['مقيد', 'محوَّل خارجاً', 'موقوف'];

  App.studentFilters = { q: '', grade: '', classId: '', status: '', religion: '', inclusion: '', enroll: '', committeeId: '', gender: '' };

  function classOf(s) { return App.state.classes.find(c => c.id === s.classId); }

  /* ترتيب القائمة: الصف أولاً (الأول ثم الثاني…)، ثم الفصل،
     وجوه الفصل البنين أبجدياً ورا بعض، وبعدهم البنات أبجدياً ورا بعض. */
  function listOrder() {
    const grades = (App.state.settings && App.state.settings.grades) || [];
    const byId = {};
    (App.state.classes || []).forEach(c => { byId[c.id] = c; });
    const gRank = g => { const i = grades.indexOf(g); return i < 0 ? 99 : i; };
    return function (a, b) {
      const ca = byId[a.classId] || null, cb = byId[b.classId] || null;
      if (!ca !== !cb) return ca ? -1 : 1;
      if (ca && cb) {
        const d = gRank(ca.grade) - gRank(cb.grade);
        if (d) return d;
        const n = U.compareNames(ca.name || '', cb.name || '');
        if (n) return n;
      }
      return U.compareStudents(a, b);
    };
  }
  function committeeOf(s) { return App.state.committees.find(c => c.id === s.committeeId); }

  /* قائمة اللجان من نفس جدول اللجان اللي في تاب الجلوس واللجان */
  function committeeOptions() {
    const coms = (App.state.committees || []).slice().sort((a, b) => Number(a.number) - Number(b.number));
    /* القائمة بتعرض رقم اللجنة بس */
    return coms.map((c) => ({ value: c.id, label: 'لجنة ' + U.ar(c.number) }));
  }

  function filtered() {
    const f = App.studentFilters;
    let list = App.state.students.slice();
    if (f.status) list = list.filter(s => (s.status || 'مقيد') === f.status);
    else list = list.filter(s => (s.status || 'مقيد') !== 'محوَّل خارجاً' || f.status === 'محوَّل خارجاً');
    if (f.classId) list = list.filter(s => s.classId === f.classId);
    if (f.grade) {
      const ids = App.state.classes.filter(c => c.grade === f.grade).map(c => c.id);
      list = list.filter(s => ids.includes(s.classId));
    }
    if (f.religion) {
      if (f.religion === 'بدون') list = list.filter(s => !s.religion);
      else list = list.filter(s => (s.religion || '') === f.religion);
    }
    if (f.committeeId) {
      if (f.committeeId === '__none') list = list.filter(s => !s.committeeId || !App.state.committees.some(c => c.id === s.committeeId));
      else list = list.filter(s => s.committeeId === f.committeeId);
    }
    if (f.gender) list = list.filter(s => (s.gender || '') === f.gender);
    if (f.inclusion === 'only') list = list.filter(s => !!s.inclusion);
    if (f.inclusion === 'no') list = list.filter(s => !s.inclusion);
    if (f.enroll) list = list.filter(s => U.enrollNorm(s.enrollmentStatus) === f.enroll);
    if (f.q) {
      const q = f.q.trim();
      list = list.filter(s => (s.name || '').includes(q) || String(s.nationalId || '').includes(U.toLatin(q)) || String(s.seatNumber || '') === U.toLatin(q));
    }
    return list.sort(listOrder());
  }
  App.studentsFiltered = filtered;

  Screens.students = function () {
    const st = App.state.settings;
    const grades = st.grades || [];
    const list = filtered();
    const total = App.state.students.filter(s => (s.status || 'مقيد') !== 'محوَّل خارجاً').length;

    const incMode = App.studentFilters.inclusion === 'only';
    const rows = list.map((s, i) => {
      const cls = classOf(s), com = committeeOf(s);
      const archived = (s.status || 'مقيد') !== 'مقيد';
      return `<tr class="${archived ? 'muted' : ''}">
        <td class="num">${U.ar(i + 1)}</td>
        <td><b>${U.esc(s.name)}</b>${s.inclusion ? ' ' + UI.badge('دمج', 'info') : ''}${s.isTransferred ? ' ' + UI.badge('محوَّل', 'gold') : ''}</td>
        <td class="num">${s.nationalId ? U.ar(s.nationalId) : UI.badge('ناقص', 'warn')}</td>
        <td>${U.esc(s.gender || '—')}</td>
        <td>${U.esc(cls ? cls.name : '—')}</td>
        ${incMode ? `<td>${U.esc(s.inclusionType || '—')}</td><td>${U.esc(s.inclusionDegree || '—')}</td>` : ''}
        <td><select class="inline mini" data-religion-for="${s.id}" title="تعديل الديانة">${UI.options(RELIGIONS, s.religion || '', '—')}</select></td>
        <td><select class="inline mini" data-enroll-for="${s.id}" title="تعديل حالة القيد">${UI.options(STATUSES, U.enrollNorm(s.enrollmentStatus), '—')}</select></td>
        <td class="num"><input class="inline mini seat-edit" data-seat-for="${s.id}" inputmode="numeric" value="${s.seatNumber ? U.ar(s.seatNumber) : ''}" placeholder="—" title="اكتب رقم الجلوس ثم Enter"></td>
        <td class="num"><input class="inline mini seat-edit" data-secret-for="${s.id}" inputmode="numeric" value="${U.esc(U.ar(App.secretOf ? App.secretOf(s) : (s.secretCode1 || '')))}" placeholder="—" title="اكتب الرقم السري ثم Enter"></td>
        <td class="num"><select class="inline mini" data-committee-sel="${s.id}" title="لجنة التلميذ">
          <option value=""${!com ? ' selected' : ''}>— بدون</option>
          ${committeeOptions().map((o) => `<option value="${o.value}"${com && com.id === o.value ? ' selected' : ''}>${U.esc(o.label)}</option>`).join('')}
          <option value="__new">➕ لجنة جديدة…</option>
        </select></td>
        <td>${archived ? UI.badge(s.status, 'mute') : UI.badge('مقيد', 'ok')}</td>
        <td class="num">
          <button class="btn btn-sm" data-action="student-edit" data-id="${s.id}">تعديل</button>
          <button class="btn btn-sm btn-ghost" data-action="student-transfer" data-id="${s.id}" title="تحويل خارج المدرسة">تحويل</button>
        </td>
      </tr>`;
    }).join('');

    const orphans = App.state.students.filter(s => s.committeeId && !App.state.committees.some(c => c.id === s.committeeId));
    return `
    ${orphans.length ? `<div class="alert alert-warn">تنبيه: ${U.ar(orphans.length)} تلميذ كانوا في لجنة اتشالت (بقوا «بدون لجنة»). <button class="btn btn-sm" data-action="students-clear-orphan-com" type="button">افصل الطلبة دول</button></div>` : ''}
    <div class="stats">
      ${UI.stat('إجمالي التلاميذ', U.ar(total), `${U.ar(App.state.students.filter(s => s.gender === 'ذكر' && (s.status || 'مقيد') === 'مقيد').length)} بنين · ${U.ar(App.state.students.filter(s => s.gender === 'أنثى' && (s.status || 'مقيد') === 'مقيد').length)} بنات`)}
      ${UI.stat('عدد الفصول', U.ar(App.state.classes.length), `${U.ar(grades.length)} صفوف`)}
      ${UI.stat('بدون رقم قومي', U.ar(App.state.students.filter(s => !s.nationalId).length), 'تحتاج استكمال', 'warn')}
      ${UI.stat('بدون رقم جلوس', U.ar(App.state.students.filter(s => !s.seatNumber && (s.status || 'مقيد') === 'مقيد').length), 'من شاشة الجلوس', 'warn')}
      ${UI.stat('طلاب الدمج', U.ar(App.state.students.filter(s => s.inclusion && (s.status || 'مقيد') !== 'محوَّل خارجاً' && !(() => { const c = classOf(s); return c && /ثالث|تالت/.test(String(c.grade || '')); })()).length), 'معلَّمون بشارة «دمج»', 'info')}
    </div>

    <div class="card">
      <div class="card-head">
        <div><h3>قائمة التلاميذ</h3><div class="sub">${U.ar(list.length)} تلميذاً معروضاً من ${U.ar(App.state.students.length)}</div></div>
        <div class="row">
          <button class="btn btn-primary" data-action="student-add">إضافة تلميذ</button>
          <button class="btn" data-action="students-import">استيراد من Excel</button>
          <button class="btn" data-action="students-sort">ترتيب بنين ثم بنات</button>
          <button class="btn" data-action="students-bulk-religion">تعديل الديانة جماعياً</button>
          <button class="btn" data-action="students-quality">تقرير جودة البيانات</button>
          <button class="btn" data-action="students-export">تصدير CSV</button>
          <button class="btn" data-action="students-print-list">طباعة القائمة</button>
          <button class="btn" data-action="students-inclusion-print">كشف طلاب الدمج</button>
          <button class="btn btn-ghost" data-action="students-inclusion-excel">كشف الدمج Excel</button>
          ${Cols.buttonHTML('inclusion')}
        </div>
      </div>
      <div class="card-body">
        <div class="toolbar">
          <div class="search-box"><input id="stSearch" placeholder="بحث بالاسم أو الرقم القومي أو رقم الجلوس" value="${U.esc(App.studentFilters.q)}"></div>
          <select class="inline" id="stGrade">
            ${UI.options(grades, App.studentFilters.grade, 'كل الصفوف')}
          </select>
          <select class="inline" id="stClass">
            ${UI.options(App.state.classes.filter(c => !App.studentFilters.grade || c.grade === App.studentFilters.grade).map(c => ({ value: c.id, label: c.name })), App.studentFilters.classId, 'كل الفصول')}
          </select>
          <select class="inline" id="stCommittee">
            <option value=""${App.studentFilters.committeeId === '' ? ' selected' : ''}>كل اللجان</option>
            <option value="__none"${App.studentFilters.committeeId === '__none' ? ' selected' : ''}>بدون لجنة</option>
            ${committeeOptions().map((o) => `<option value="${o.value}"${App.studentFilters.committeeId === o.value ? ' selected' : ''}>${U.esc(o.label)}</option>`).join('')}
          </select>
          <select class="inline" id="stStatus">
            ${UI.options(STUDENT_STATUS, App.studentFilters.status, 'المقيدون')}
          </select>
          <select class="inline" id="stGender" title="فلتر النوع">
            <option value=""${App.studentFilters.gender === '' ? ' selected' : ''}>الكل (بنين وبنات)</option>
            <option value="ذكر"${App.studentFilters.gender === 'ذكر' ? ' selected' : ''}>بنين فقط</option>
            <option value="أنثى"${App.studentFilters.gender === 'أنثى' ? ' selected' : ''}>بنات فقط</option>
          </select>
          <select class="inline" id="stReligion">
            ${UI.options(['مسلم', 'مسيحي', 'بدون'], App.studentFilters.religion, 'كل الديانات')}
          </select>
          <select class="inline" id="stEnroll">
            <option value=""${App.studentFilters.enroll === '' ? ' selected' : ''}>كل حالات القيد</option>
            <option value="مستجد"${App.studentFilters.enroll === 'مستجد' ? ' selected' : ''}>مستجد</option>
            <option value="معيد"${App.studentFilters.enroll === 'معيد' ? ' selected' : ''}>معيد</option>
            <option value="منقول"${App.studentFilters.enroll === 'منقول' ? ' selected' : ''}>منقول</option>
            <option value="منازل"${App.studentFilters.enroll === 'منازل' ? ' selected' : ''}>منازل</option>
          </select>
          <select class="inline" id="stInclusion">
            <option value=""${App.studentFilters.inclusion === '' ? ' selected' : ''}>الكل (دمج وغير دمج)</option>
            <option value="only"${App.studentFilters.inclusion === 'only' ? ' selected' : ''}>دمج فقط</option>
            <option value="no"${App.studentFilters.inclusion === 'no' ? ' selected' : ''}>غير دمج فقط</option>
          </select>
          <span class="spacer"></span>
          <span class="pill-count">الترتيب: فصل فصل، وجوه الفصل البنين أبجدياً ثم البنات أبجدياً</span>
        </div>
        ${list.length ? `<div class="table-wrap"><table class="tbl">
          <thead><tr><th class="num">م</th><th>اسم التلميذ</th><th class="num">الرقم القومي</th><th>النوع</th><th>الفصل</th>
          ${incMode ? '<th>نوع الإعاقة</th><th>درجة الإعاقة</th>' : ''}
          <th>الديانة</th><th>حالة القيد</th><th class="num">رقم الجلوس</th><th class="num">الرقم السري</th><th class="num">اللجنة</th><th>الحالة</th><th class="num">أدوات</th></tr></thead>
          <tbody>${rows}</tbody></table>
        <datalist id="cmNums">${(App.state.committees || []).slice().sort((a, b) => Number(a.number) - Number(b.number)).map((c) => `<option value="${U.ar(c.number)}">`).join('')}</datalist></div>` : UI.emptyState('لا يوجد تلاميذ', 'أضف تلميذاً يدوياً أو استورد ملف Excel')}
      </div>
    </div>`;
  };

  App.bindStudents = function () {
    const q = document.getElementById('stSearch');
    const grade = document.getElementById('stGrade');
    const cls = document.getElementById('stClass');
    const status = document.getElementById('stStatus');
    const redraw = () => { App.render(); };
    if (q) q.addEventListener('input', U.debounce(e => { App.studentFilters.q = e.target.value; redraw(); }, 180));
    if (grade) grade.addEventListener('change', e => {
      App.studentFilters.grade = e.target.value;
      App.studentFilters.classId = '';
      redraw();
    });
    if (cls) cls.addEventListener('change', e => { App.studentFilters.classId = e.target.value; redraw(); });
    if (status) status.addEventListener('change', e => { App.studentFilters.status = e.target.value; redraw(); });
    const gen = document.getElementById('stGender');
    if (gen) gen.addEventListener('change', e => { App.studentFilters.gender = e.target.value; redraw(); });
    const rel = document.getElementById('stReligion');
    if (rel) rel.addEventListener('change', e => { App.studentFilters.religion = e.target.value; redraw(); });
    const inc = document.getElementById('stInclusion');
    if (inc) inc.addEventListener('change', e => { App.studentFilters.inclusion = e.target.value; redraw(); });
    const comSel = document.getElementById('stCommittee');
    if (comSel) comSel.addEventListener('change', (e) => { App.studentFilters.committeeId = e.target.value; redraw(); });

    document.querySelectorAll('[data-committee-sel]').forEach((sel) => {
      if (sel.dataset.boundComSel === '1') return;
      sel.dataset.boundComSel = '1';
      sel.addEventListener('change', async () => {
        if (!App.can('edit')) { UI.toast('غير مسموح لك بتعديل البيانات', 'bad'); App.render(); return; }
        const sid = sel.dataset.committeeSel;
        const val = sel.value;
        if (val === '__new') { App.newCommitteeFor(sid); return; }
        await App.setCommitteeById(sid, val);
      });
    });

    const enr = document.getElementById('stEnroll');
    if (enr) enr.addEventListener('change', e => { App.studentFilters.enroll = e.target.value; redraw(); });

    // تعديل سريع لحالة القيد من الجدول
    document.querySelectorAll('[data-enroll-for]').forEach(sel => {
      sel.addEventListener('change', async e => {
        if (!App.can('edit')) { UI.toast('غير مسموح لك بتعديل البيانات', 'bad'); App.render(); return; }
        const obj = App.state.students.find(x => x.id === e.target.dataset.enrollFor);
        if (!obj) return;
        const before = obj.enrollmentStatus || '';
        const after = e.target.value;
        if (U.enrollNorm(before) === after) { App.render(); return; }
        await DB.put('students', Object.assign({}, obj, { enrollmentStatus: after, updatedAt: U.nowStamp() }));
        await App.reload();
        App.log('تعديل حالة قيد تلميذ', 'students', obj.id, obj.name, before, after);
        UI.toast('تم حفظ حالة القيد: ' + after, 'ok', 2200);
        App.render();
      });
    });

    // تعديل رقم الجلوس من الجدول (Enter أو الخروج من الخانة)
    App.bindSeatInputs();

    // تعديل سريع للديانة من الجدول
    document.querySelectorAll('[data-religion-for]').forEach(sel => {
      sel.addEventListener('change', async e => {
        if (!App.can('edit')) { UI.toast('غير مسموح لك بتعديل البيانات', 'bad'); App.render(); return; }
        const obj = App.state.students.find(x => x.id === e.target.dataset.religionFor);
        if (!obj) return;
        const before = obj.religion || '';
        const after = e.target.value;
        if (before === after) return;
        await DB.put('students', Object.assign({}, obj, { religion: after, updatedAt: U.nowStamp() }));
        await App.reload();
        App.log('تعديل ديانة تلميذ', 'students', obj.id, obj.name, before, after);
        UI.toast('تم حفظ ديانة ' + obj.name, 'ok', 2200);
      });
    });
  };

  /* ربط أزرار «أعمدة الطباعة» في شاشة التلاميذ */
  const _bindStudentsOld = App.bindStudents;
  App.bindStudents = function () {
    _bindStudentsOld.apply(null, arguments);
    Cols.bindAll({ inclusion: { cols: Print.INCLUSION_COLS, onChange: () => App.render() } });
  };

  /* ---------------- تعديل الديانة جماعياً حسب الفلتر ---------------- */
  Actions['students-clear-orphan-com'] = async function () {
    if (!App.can('edit')) return UI.toast('غير مسموح لك بتعديل البيانات', 'bad');
    const orphans = (App.state.students || []).filter(s => s.committeeId && !(App.state.committees || []).some(c => c.id === s.committeeId));
    if (!orphans.length) return UI.toast('مفيش طلبة بلجان محذوفة', 'ok');
    const changed = orphans.map(s => Object.assign({}, s, { committeeId: '', updatedAt: U.nowStamp() }));
    await DB.bulkPut('students', changed);
    await App.reload();
    App.log('فصل طلبة عن لجان محذوفة', 'students', '', '', U.ar(changed.length) + ' تلميذ', 'بدون لجنة');
    UI.toast('اتفصل ' + U.ar(changed.length) + ' تلميذ عن لجان محذوفة', 'ok', 3000);
    App.render();
  };

  Actions['students-bulk-religion'] = function () {
    const f = App.studentFilters;
    const list = filtered();
    if (!list.length) return UI.toast('لا يوجد تلاميذ مطابقون للفلتر الحالي', 'warn');
    const parts = [];
    if (f.grade) parts.push('الصف: ' + f.grade);
    if (f.classId) { const c = App.state.classes.find(x => x.id === f.classId); if (c) parts.push('الفصل: ' + c.name); }
    if (f.religion) parts.push('الديانة: ' + f.religion);
    if (f.status) parts.push('الحالة: ' + f.status);
    if (f.q) parts.push('بحث: «' + f.q + '»');
    const m = UI.modal({
      title: 'تعديل الديانة جماعياً',
      narrow: true,
      body: `
        <div class="alert alert-warn">سيتم تطبيق التغيير على كل التلاميذ المطابقين للفلتر الحالي (${U.ar(list.length)} تلميذاً). الفلتر: ${parts.length ? U.esc(parts.join(' · ')) : 'كل التلاميذ المقيدين'}.</div>
        <label class="field"><span>الديانة الجديدة</span>
          <select id="bulkRel">${UI.options(RELIGIONS, 'مسيحي')}</select>
        </label>
        <div class="small muted">لو عايز تغيّر حالات فردية فقط، اضبط الفلتر الأول (الفصل أو البحث) لغاية ما العدد يبقى هو المطلوب.</div>`,
      footer: `<button class="btn" data-cancel>إلغاء</button><button class="btn btn-primary" data-ok>تطبيق على ${U.ar(list.length)}</button>`
    });
    m.foot.querySelector('[data-cancel]').addEventListener('click', () => m.close());
    m.foot.querySelector('[data-ok]').addEventListener('click', async () => {
      const after = m.body.querySelector('#bulkRel').value;
      const changed = list.filter(s => (s.religion || '') !== after);
      if (!changed.length) { UI.toast('كل التلاميذ المحددين عندهم نفس الديانة بالفعل', 'warn'); return; }
      m.close();
      const ok = await UI.confirm({
        title: 'تأكيد التعديل الجماعي',
        message: `سيتم تحويل ديانة ${U.ar(changed.length)} تلميذاً إلى «${after}».`,
        detail: 'سيتم أخذ نسخة احتياطية تلقائية قبل التعديل.'
      });
      if (!ok) return;
      await App.snapshot('قبل تعديل الديانة جماعياً');
      const now = new Date().toISOString();
      await DB.bulkPut('students', changed.map(s => Object.assign({}, s, { religion: after, updatedAt: now })));
      await App.reload();
      App.log('تعديل ديانة جماعي', 'students', '', parts.join(' · '), U.ar(changed.length) + ' تلميذاً', after);
      UI.toast(`تم تعديل ديانة ${U.ar(changed.length)} تلميذاً`, 'ok', 3500);
      App.render();
    });
  };

  /* ---------------- نموذج التلميذ ---------------- */
  function studentForm(s) {
    const isNew = !s;
    const st = App.state.settings;
    const v = s || {
      name: '', nationalId: '', gender: 'ذكر', birthDate: '', religion: 'مسلم', enrollmentStatus: 'مستجد',
      classId: '', seatNumber: '', secretNo: '', committeeId: '', secretCode1: '', secretCode2: '', code: '',
      inclusion: false, inclusionType: '', inclusionDegree: '', guardianName: '', guardianPhone: '', transferredFrom: '', isTransferred: false, status: 'مقيد', notes: ''
    };
    const grades = st.grades || [];
    const m = UI.modal({
      title: isNew ? 'إضافة تلميذ' : 'تعديل بيانات التلميذ',
      wide: true,
      body: `
        <h4 style="color:var(--maroon);margin-bottom:10px">البيانات الأساسية</h4>
        <div class="grid-3">
          ${UI.field('اسم التلميذ (رباعي)', `<input id="sfName" value="${U.esc(v.name)}" required>`)}
          ${UI.field('الرقم القومي', `<input id="sfNid" inputmode="numeric" data-latin="1" maxlength="14" value="${U.esc(v.nationalId || '')}" placeholder="١٤ رقماً">`, '<span id="nidMsg">يُستخرج منه النوع وتاريخ الميلاد والسن</span>')}
          ${UI.field('النوع', `<select id="sfGender">${UI.options(['ذكر', 'أنثى'], v.gender)}</select>`)}
          ${UI.field('تاريخ الميلاد', `<input id="sfBirth" type="date" data-no-future value="${U.esc(v.birthDate || '')}">`)}
          ${UI.field('السن في ' + (st.ageDate ? U.fmtDateShort(st.ageDate) : ''), `<input id="sfAge" value="" disabled>`)}
          ${UI.field('الديانة', `<select id="sfRel">${UI.options(RELIGIONS, v.religion)}</select>`)}
          ${UI.field('ولي الأمر', `<input id="sfGuardian" value="${U.esc(v.guardianName || '')}">`)}
          ${UI.field('تليفون ولي الأمر', `<input id="sfGuardianPhone" class="keep-latin" inputmode="tel" value="${U.esc(v.guardianPhone || '')}">`)}
        </div>
        <hr>
        <h4 style="color:var(--maroon);margin-bottom:10px">بيانات القيد</h4>
        <div class="grid-3">
          ${UI.field('الصف', `<select id="sfGrade">${UI.options(grades, (App.state.classes.find(c => c.id === v.classId) || {}).grade || '', 'اختر الصف')}</select>`)}
          ${UI.field('الفصل', `<select id="sfClass"></select>`)}
          ${UI.field('حالة القيد', `<select id="sfEnroll">${UI.options(STATUSES, U.enrollNorm(v.enrollmentStatus) || v.enrollmentStatus)}</select>`)}
          ${UI.field('محوَّل من مدرسة (اسم المدرسة)', `<input id="sfFrom" value="${U.esc(v.transferredFrom || '')}">`)}
          <label class="check" style="margin-top:22px"><input type="checkbox" id="sfTransferred" ${v.isTransferred ? 'checked' : ''}> محوَّل من مدرسة أخرى</label>
          ${UI.field('حالة التلميذ', `<select id="sfStatus">${UI.options(STUDENT_STATUS, v.status || 'مقيد')}</select>`)}
          ${UI.field('الكود', `<input id="sfCode" class="keep-latin" value="${U.esc(v.code || '')}">`)}
        </div>
        <hr>
        <h4 style="color:var(--maroon);margin-bottom:10px">الجلوس والدمج</h4>
        <div class="grid-3">
          ${UI.field('رقم الجلوس', `<input id="sfSeat" inputmode="numeric" value="${U.ar(v.seatNumber || '')}">`)}
          ${UI.field('رقم السر', `<input id="sfSecretNo" class="keep-latin" value="${U.esc(U.ar(v.secretNo || ''))}">`, 'رقم السر الخاص بالتلميذ (اختياري)')}
          ${UI.field('اللجنة', `<select id="sfCom">${UI.options(App.state.committees.slice().sort((a, b) => a.number - b.number).map(c => ({ value: c.id, label: 'لجنة ' + U.ar(c.number) })), v.committeeId, 'بدون لجنة')}</select>`)}
          ${UI.field('الرقم السري نصف العام', `<input id="sfS1" class="keep-latin" value="${U.esc(U.ar(v.secretCode1 || ''))}">`)}
          ${UI.field('الرقم السري آخر العام', `<input id="sfS2" class="keep-latin" value="${U.esc(U.ar(v.secretCode2 || ''))}">`)}
          <label class="check" style="margin-top:22px"><input type="checkbox" id="sfInc" ${v.inclusion ? 'checked' : ''}> تلميذ دمج</label>
        </div>
        <div class="grid-3" id="incBox" style="display:${v.inclusion ? 'grid' : 'none'}">
          ${UI.field('نوع الإعاقة', `<select id="sfIncType">${UI.options(['بطء تعلم', 'ذهنية بسيطة', 'أخرى'], v.inclusionType, 'اختر')}</select>`)}
          ${UI.field('درجة الإعاقة', `<input id="sfIncDegree" value="${U.esc(v.inclusionDegree || '')}">`)}
        </div>
        <hr>
        ${UI.field('ملاحظات', `<textarea id="sfNotes" rows="2">${U.esc(v.notes || '')}</textarea>`)}`,
      footer: `<button class="btn btn-primary" data-save>حفظ</button>
               ${isNew ? '' : '<button class="btn btn-danger" data-del>حذف نهائي</button>'}
               <button class="btn" data-cancel>إلغاء</button>`
    });

    const body = m.body;
    const gSel = body.querySelector('#sfGrade');
    const cSel = body.querySelector('#sfClass');
    const nidInput = body.querySelector('#sfNid');
    const genderSel = body.querySelector('#sfGender');
    const birthInput = body.querySelector('#sfBirth');
    const ageInput = body.querySelector('#sfAge');
    const nidMsg = body.querySelector('#nidMsg');

    function fillClasses() {
      const g = gSel.value;
      const list = App.state.classes.filter(c => !g || c.grade === g);
      cSel.innerHTML = UI.options(list.map(c => ({ value: c.id, label: c.name })), v.classId, 'بدون فصل');
    }
    gSel.addEventListener('change', () => { v.classId = ''; fillClasses(); });
    fillClasses();
    cSel.value = v.classId || '';

    function updateAge() {
      const a = U.ageAt(birthInput.value, App.state.settings.ageDate);
      ageInput.value = a ? `${U.ar(a.years)} سنة و${U.ar(a.months)} شهر` : '';
    }
    birthInput.addEventListener('change', updateAge);
    updateAge();

    function checkNid(showError) {
      const raw = nidInput.value.trim();
      if (!raw) {
        nidMsg.innerHTML = '<span style="color:var(--warn)">بدون رقم قومي — سيظهر في تقرير النواقص</span>';
        return { ok: true, empty: true };
      }
      const r = U.parseNID(raw);
      if (!r.ok) {
        nidMsg.innerHTML = `<span style="color:var(--bad)">${U.esc(r.error)}</span>`;
        if (showError) UI.toast(r.error, 'bad');
        return r;
      }
      nidMsg.innerHTML = `<span style="color:var(--ok)">${U.esc(r.gender)} · مولود ${U.fmtDateShort(r.birthDate)} · ${U.esc(r.governorate)}</span>`;
      genderSel.value = r.gender;
      birthInput.value = r.birthDate;
      updateAge();
      return r;
    }
    nidInput.addEventListener('input', () => {
      nidInput.value = U.toLatin(nidInput.value).replace(/[^\d]/g, '').slice(0, 14);
      checkNid(false);
    });
    body.querySelector('#sfInc').addEventListener('change', e => {
      body.querySelector('#incBox').style.display = e.target.checked ? 'grid' : 'none';
    });

    m.foot.querySelector('[data-cancel]').addEventListener('click', () => m.close());
    const delBtn = m.foot.querySelector('[data-del]');
    if (delBtn) delBtn.addEventListener('click', async () => {
      const ok = await UI.confirm({
        title: 'حذف تلميذ',
        message: `حذف ${U.esc(v.name)} نهائياً من القاعدة؟`,
        detail: 'الحذف النهائي لا يمكن التراجع عنه. للتحويل خارج المدرسة استخدم زر «تحويل» من القائمة.',
        danger: true, okText: 'حذف نهائي'
      });
      if (!ok) return;
      await App.snapshot('قبل حذف تلميذ');
      await App.softDelete('students', v.id);
      App.log('حذف تلميذ', 'students', v.id, v.name, JSON.stringify({ name: v.name, nid: v.nationalId }), '');
      await App.reload();
      m.close();
      UI.toast('تم الحذف', 'ok');
      App.render();
    });

    m.foot.querySelector('[data-save]').addEventListener('click', async () => {
      const name = body.querySelector('#sfName').value.trim().replace(/\s+/g, ' ');
      if (name.length < 6) return UI.toast('أدخل اسم التلميذ كاملاً (ثلاثي على الأقل)', 'bad');
      const nidCheck = checkNid(true);
      if (!nidCheck.ok) return;
      const nid = nidInput.value.trim();
      if (nid) {
        const dup = App.state.students.find(x => x.nationalId === nid && x.id !== v.id);
        if (dup) return UI.toast(`الرقم القومي مسجل بالفعل للتلميذ: ${dup.name}`, 'bad', 5000);
      }
      const seat = U.num(body.querySelector('#sfSeat').value);
      if (seat != null) {
        const dupSeat = App.state.students.find(x => Number(x.seatNumber) === Number(seat) && x.id !== v.id && (x.status || 'مقيد') === 'مقيد');
        if (dupSeat) return UI.toast(`رقم الجلوس ${U.ar(seat)} مستخدم للتلميذ: ${dupSeat.name}`, 'bad', 5000);
      }
      const obj = {
        id: v.id || U.uid('std'),
        name,
        nationalId: nid,
        gender: genderSel.value,
        birthDate: birthInput.value,
        religion: body.querySelector('#sfRel').value,
        enrollmentStatus: body.querySelector('#sfEnroll').value,
        classId: cSel.value,
        seatNumber: seat,
        committeeId: body.querySelector('#sfCom').value,
        secretNo: U.toLatin(body.querySelector('#sfSecretNo').value).trim(),
        secretCode1: U.toLatin(body.querySelector('#sfS1').value).trim(),
        secretCode2: U.toLatin(body.querySelector('#sfS2').value).trim(),
        code: body.querySelector('#sfCode').value.trim(),
        guardianName: (body.querySelector('#sfGuardian') || {}).value ? body.querySelector('#sfGuardian').value.trim() : '',
        guardianPhone: (body.querySelector('#sfGuardianPhone') || {}).value ? body.querySelector('#sfGuardianPhone').value.trim() : '',
        inclusion: body.querySelector('#sfInc').checked,
        inclusionType: body.querySelector('#sfIncType').value,
        inclusionDegree: body.querySelector('#sfIncDegree').value.trim(),
        transferredFrom: body.querySelector('#sfFrom').value.trim(),
        isTransferred: body.querySelector('#sfTransferred').checked,
        status: body.querySelector('#sfStatus').value,
        notes: body.querySelector('#sfNotes').value.trim(),
        sequence: v.sequence || (App.state.students.length + 1),
        createdAt: v.createdAt || new Date().toISOString(),
        updatedAt: U.nowStamp()
      };
      await DB.put('students', obj);
      await App.reload();
      if (isNew) App.log('إضافة تلميذ', 'students', obj.id, obj.name, '', JSON.stringify({ name: obj.name, nid: obj.nationalId, class: obj.classId }));
      else App.log('تعديل تلميذ', 'students', obj.id, obj.name, JSON.stringify({ name: v.name, nid: v.nationalId, class: v.classId, religion: v.religion, status: v.status }).slice(0, 300), JSON.stringify({ name: obj.name, nid: obj.nationalId, class: obj.classId, religion: obj.religion, status: obj.status }).slice(0, 300));
      m.close();
      UI.toast(isNew ? 'تم إضافة التلميذ' : 'تم حفظ التعديلات', 'ok');
      App.render();
    });
  }

  Actions['student-add'] = () => {
    if (!App.state.classes.length) return UI.toast('أضف الفصول أولاً من شاشة «الصفوف والفصول»', 'warn', 4000);
    studentForm(null);
  };
  Actions['student-edit'] = el => {
    const s = App.state.students.find(x => x.id === el.dataset.id);
    if (s) studentForm(s);
  };
  Actions['student-transfer'] = async el => {
    const s = App.state.students.find(x => x.id === el.dataset.id);
    if (!s) return;
    const ok = await UI.confirm({
      title: 'تحويل خارج المدرسة',
      message: `تحويل ${U.esc(s.name)} خارج المدرسة؟`,
      detail: 'سيتم أرشفة التلميذ وإلغاء رقم جلوسه ولجنته، ويظل محفوظاً في الأرشيف.'
    });
    if (!ok) return;
    await App.snapshot('قبل تحويل تلميذ');
    s.status = 'محوَّل خارجاً';
    s.seatNumber = null;
    s.committeeId = '';
    s.updatedAt = U.nowStamp();
    await DB.put('students', s);
    await App.reload();
    App.log('تحويل تلميذ خارج المدرسة', 'students', s.id, s.name, 'مقيد', 'محوَّل خارجاً');
    UI.toast('تم أرشفة التلميذ', 'ok');
    App.render();
  };

  Actions['students-sort'] = async function () {
    const list = App.state.students.slice();
    if (!list.length) return UI.toast('لا يوجد تلاميذ', 'warn');
    const ok = await UI.confirm({
      title: 'ترتيب التلاميذ',
      message: 'سيتم ترتيب التلاميذ: بنين أولاً ثم بنات، وكلاهما أبجدياً. هذا يغيّر ترتيب أرقام الجلوس إن أعدت توزيعها.',
      detail: 'سيتم أخذ نسخة احتياطية قبل الترتيب.'
    });
    if (!ok) return;
    await App.snapshot('قبل ترتيب التلاميذ');
    list.sort(U.compareStudents);
    list.forEach((s, i) => { s.sequence = i + 1; });
    await DB.bulkPut('students', list);
    await App.reload();
    App.log('ترتيب التلاميذ', 'students', '', '', '', 'بنين ثم بنات أبجدياً');
    UI.toast('تم الترتيب', 'ok');
    App.render();
  };

  /* ---------------- كشف طلاب الدمج ---------------- */
  function inclusionList() {
    return App.state.students
      .filter(s => s.inclusion && (s.status || 'مقيد') !== 'محوَّل خارجاً')
      .filter(s => { const c = classOf(s); return !(c && /ثالث|تالت/.test(String(c.grade || ''))); })
      .sort((a, b) => {
        const ca = classOf(a), cb = classOf(b);
        const ga = String(ca ? ca.grade : ''), gb = String(cb ? cb.grade : '');
        if (ga !== gb) return ga.localeCompare(gb, 'ar');
        const na = String(ca ? ca.name : ''), nb = String(cb ? cb.name : '');
        if (na !== nb) return na.localeCompare(nb, 'ar', { numeric: true });
        return U.compareStudents(a, b);
      });
  }
  App.inclusionList = inclusionList;

  /* طباعة قائمة التلاميذ زي ما هي معروضة بالفلتر الحالي */
  Actions['students-print-list'] = function () {
    const list = filtered();
    if (!list.length) return UI.toast('مفيش تلاميذ مطابقين للفلتر الحالي', 'warn', 3500);
    const f = App.studentFilters || {};
    const parts = [];
    if (f.grade) parts.push('الصف: ' + f.grade);
    if (f.classId) { const c = (App.state.classes || []).find(x => x.id === f.classId); if (c) parts.push('الفصل: ' + c.name); }
    if (f.gender) parts.push(f.gender === 'ذكر' ? 'بنين فقط' : 'بنات فقط');
    if (f.committeeId) {
      if (f.committeeId === '__none') parts.push('بدون لجنة');
      else { const c = (App.state.committees || []).find(x => x.id === f.committeeId); if (c) parts.push('لجنة ' + U.ar(c.number)); }
    }
    if (f.status) parts.push('الحالة: ' + f.status);
    if (f.religion) parts.push('الديانة: ' + f.religion);
    if (f.enroll) parts.push('القيد: ' + f.enroll);
    if (f.inclusion === 'only') parts.push('طلاب الدمج');
    if (f.q) parts.push('بحث: ' + f.q);
    Print.open(Print.studentsListPage({ list: list, sub: parts.join(' · ') }));
    UI.toast('كشف التلاميذ للطباعة — ' + U.ar(list.length) + ' تلميذ', 'ok', 3000);
  };

  Actions['students-inclusion-print'] = function () {
    const list = inclusionList();
    if (!list.length) return UI.toast('مفيش تلاميذ معلَّمين كدمج', 'warn');
    Print.open(Print.inclusionPages(list, classOf, Cols.enabled('inclusion', Print.INCLUSION_COLS)));
  };

  Actions['students-inclusion-excel'] = function () {
    const list = inclusionList();
    if (!list.length) return UI.toast('مفيش تلاميذ معلَّمين كدمج', 'warn');
    const st = App.state.settings || {};
    const esc = (v) => String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;');
    const cols = Cols.active('inclusion', Print.INCLUSION_COLS);
    const val = (s2, c, i) => {
      const cl = classOf(s2), com = committeeOf(s2);
      switch (c.key) {
        case 'no': return i + 1;
        case 'grade': return cl ? cl.grade : '';
        case 'class': return cl ? cl.name : '';
        case 'name': return s2.name || '';
        case 'seat': return s2.seatNumber || '';
        case 'gender': return s2.gender || '';
        case 'type': return s2.inclusionType || '';
        case 'degree': return s2.inclusionDegree || '';
        case 'guardian': return s2.guardianName || '';
        case 'phone': return s2.guardianPhone || '';
        case 'committee': return com ? com.number : '';
        default: return '';
      }
    };
    const th = cols.map((c) => `<th style="border:1px solid #000;background:#e8e8e8">${esc(c.label)}</th>`).join('');
    const tr = list.map((s2, i) => `<tr>${cols.map((c) => `<td style="border:1px solid #000;text-align:center">${esc(val(s2, c, i))}</td>`).join('')}</tr>`).join('');
    const html = `<html dir="rtl"><head><meta charset="utf-8"></head><body>
      <table cellspacing="0" cellpadding="4" style="font-family:Arial;font-size:10pt">
        <tr><td colspan="${cols.length}" style="text-align:center;font-size:13pt;font-weight:bold">كشف طلاب الدمج</td></tr>
        <tr><td colspan="${cols.length}" style="text-align:center">${esc(st.administration || '')} — ${esc(st.schoolName || '')} — العام الدراسي ${esc(U.ar(st.academicYear || ''))}م</td></tr>
        <tr><td colspan="${cols.length}" style="text-align:center">العدد: ${U.ar(list.length)}</td></tr>
        <tr>${th}</tr>${tr}
      </table></body></html>`;
    const blob = new Blob(['\ufeff' + html], { type: 'application/vnd.ms-excel;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'كشف طلاب الدمج.xls';
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
    UI.toast('تم تصدير الكشف', 'ok');
  };

  Actions['students-export'] = function () {
    const list = App.state.students.slice().sort((a, b) => (a.sequence || 0) - (b.sequence || 0));
    const head = ['م', 'اسم التلميذ', 'الرقم القومي', 'النوع', 'تاريخ الميلاد', 'الديانة', 'حالة القيد', 'الفصل', 'رقم الجلوس', 'رقم السر', 'الرقم السري نصف العام', 'الرقم السري آخر العام', 'الكود', 'اللجنة', 'الحالة', 'دمج', 'محول من المدرسة'];
    const lines = [head.join(',')];
    list.forEach((s, i) => {
      const cls = classOf(s), com = committeeOf(s);
      const row = [i + 1, s.name, s.nationalId || '', s.gender || '', s.birthDate || '', s.religion || '',
        s.enrollmentStatus || '', cls ? cls.name : '', s.seatNumber || '', s.secretNo || '', s.secretCode1 || '', s.secretCode2 || '',
        s.code || '', com ? com.number : '', s.status || 'مقيد', s.inclusion ? 'نعم' : 'لا', s.transferredFrom || ''];
      lines.push(row.map(v => `"${String(v).replace(/"/g, '""')}"`).join(','));
    });
    U.download(`تلاميذ-${App.state.settings.academicYear.replace('/', '-')}.csv`, '\uFEFF' + lines.join('\r\n'), 'text/csv;charset=utf-8');
    UI.toast('تم تصدير الملف', 'ok');
  };

  Actions['students-quality'] = function () {
    const list = App.state.students.filter(s => (s.status || 'مقيد') !== 'محوَّل خارجاً');
    const noNid = list.filter(s => !s.nationalId);
    const noClass = list.filter(s => !s.classId);
    const noRel = list.filter(s => !s.religion);
    const noEnroll = list.filter(s => !U.enrollNorm(s.enrollmentStatus));
    const noSeat = list.filter(s => !s.seatNumber);
    const names = {};
    list.forEach(s => { names[s.name] = (names[s.name] || 0) + 1; });
    const dupNames = Object.keys(names).filter(n => names[n] > 1);

    const section = (title, arr, kind) => `
      <div class="alert alert-${kind}"><b>${title}: ${U.ar(arr.length)}</b>
      ${arr.length ? `<div class="small" style="margin-top:6px">${arr.slice(0, 15).map(s => U.esc(s.name)).join(' · ')}${arr.length > 15 ? ' …' : ''}</div>` : ''}</div>`;

    UI.modal({
      title: 'تقرير جودة البيانات',
      wide: true,
      body: `
        <p class="muted">فحص ${U.ar(list.length)} تلميذاً مقيداً. الأعداد التالية تحتاج استكمالاً قبل الرصد والنتائج.</p>
        ${section('بدون رقم قومي', noNid, noNid.length ? 'warn' : 'ok')}
        ${section('بدون فصل', noClass, noClass.length ? 'warn' : 'ok')}
        ${section('بدون ديانة', noRel, noRel.length ? 'warn' : 'ok')}
        ${section('بدون حالة قيد', noEnroll, noEnroll.length ? 'warn' : 'ok')}
        ${section('بدون رقم جلوس', noSeat, noSeat.length ? 'warn' : 'ok')}
        ${section('أسماء مكررة', dupNames.map(n => ({ name: n })), dupNames.length ? 'warn' : 'ok')}
        <div class="small muted">الأسماء المكررة ليست خطأ بالضرورة (قد يكون توأماً أو تشابهاً)، لكنها تحتاج مراجعة.</div>`,
      footer: `<button class="btn" data-close>إغلاق</button>`
    }).foot.querySelector('[data-close]').addEventListener('click', e => e.target.closest('.modal-back').remove());
  };
})();
