/* ================= شاشة الجلوس واللجان ================= */
window.Screens = window.Screens || {};
window.Actions = window.Actions || {};

(function () {
  function studentsWithSeat() {
    return App.state.students.filter(s => s.status !== 'محوَّل خارجاً');
  }

  function committeeCount(c) {
    return App.state.students.filter(s => s.committeeId === c.id && s.status !== 'محوَّل خارجاً').length;
  }

  /* ---------------- خطة اللجان من الكنترول ---------------- */
  const DEFAULT_PLAN = [
    { number: 1, gender: 'بنين', g1: 20, g2: 17 },
    { number: 2, gender: 'بنين', g1: 21, g2: 16 },
    { number: 3, gender: 'بنين', g1: 21, g2: 15 },
    { number: 4, gender: 'بنين', g1: 20, g2: 16 },
    { number: 5, gender: 'بنات', g1: 22, g2: 17 },
    { number: 6, gender: 'بنات', g1: 23, g2: 16 },
    { number: 7, gender: 'بنات', g1: 23, g2: 17 },
    { number: 8, gender: 'بنات', g1: 23, g2: 17 }
  ];

  function committeePlan() {
    const st = App.state.settings || {};
    const saved = Array.isArray(st.committeePlan) ? st.committeePlan : null;
    if (!saved || !saved.length) return DEFAULT_PLAN.map((p) => Object.assign({}, p));
    return DEFAULT_PLAN.map((d) => {
      const f = saved.find((x) => Number(x.number) === d.number);
      return f ? { number: d.number, gender: f.gender || d.gender, g1: Number(f.g1) || 0, g2: Number(f.g2) || 0 } : Object.assign({}, d);
    });
  }

  function gradeOfStudent(s) {
    const cls = (App.state.classes || []).find((c) => c.id === s.classId);
    return { grade: cls ? cls.grade : '', className: cls ? cls.name : '' };
  }

  function committeeStudents(number) {
    const com = (App.state.committees || []).find((c) => Number(c.number) === Number(number));
    if (!com) return [];
    return (App.state.students || [])
      .filter((s) => s.committeeId === com.id && (s.status || 'مقيد') !== 'محوَّل خارجاً')
      .map((s) => Object.assign({}, s, gradeOfStudent(s)));
  }

  function planCard() {
    const plan = committeePlan();
    const st = App.state.settings || {};
    const order = (App.seatingUI && App.seatingUI.order) || 'seat';
    const t1 = plan.reduce((a, p) => a + p.g1, 0);
    const t2 = plan.reduce((a, p) => a + p.g2, 0);
    const boys = plan.filter((p) => p.gender === 'بنين').reduce((a, p) => a + p.g1 + p.g2, 0);
    const girls = plan.filter((p) => p.gender === 'بنات').reduce((a, p) => a + p.g1 + p.g2, 0);
    const active = (App.state.students || []).filter((s) => (s.status || 'مقيد') !== 'محوَّل خارجاً');
    const actG1 = active.filter((s) => /أول/.test(String(gradeOfStudent(s).grade))).length;
    const actG2 = active.filter((s) => /ثاني|ثان/.test(String(gradeOfStudent(s).grade))).length;

    const rows = plan.map((p) => {
      const actual = committeeStudents(p.number).length;
      return `<tr>
        <td class="num">${U.ar(p.number)}</td>
        <td>${U.esc(p.gender)}</td>
        <td class="num"><input class="inline mini" style="width:70px" inputmode="numeric" data-plan-n="${p.number}" data-plan-g="g1" value="${U.ar(p.g1)}"></td>
        <td class="num"><input class="inline mini" style="width:70px" inputmode="numeric" data-plan-n="${p.number}" data-plan-g="g2" value="${U.ar(p.g2)}"></td>
        <td class="num"><b data-plan-total="${p.number}">${U.ar(p.g1 + p.g2)}</b></td>
        <td class="num">${actual ? U.ar(actual) : '—'}</td>
        <td class="num">
          <button class="btn btn-sm" data-action="plan-print" data-n="${p.number}">كشف اللجنة</button>
          <button class="btn btn-sm btn-ghost" data-action="plan-excel" data-n="${p.number}">Excel</button>
        </td>
      </tr>`;
    }).join('');

    return `<div class="card">
      <div class="card-head">
        <div><h3>خطة اللجان (من الكنترول)</h3><div class="sub">أعداد أولى وتانية في كل لجنة — اللجان ١–٤ بنين و٥–٨ بنات، وكل تلميذ من أولى جنبه تلميذ من تانية</div></div>
        <div class="row" style="gap:8px">
          <button class="btn btn-primary" data-action="plan-save" type="button">حفظ الخطة</button>
        </div>
      </div>
      <div class="card-body">
        <div class="toolbar" style="margin-bottom:10px">
          <label class="inline-field"><span>ترتيب كشف اللجنة</span>
            <select class="inline" id="planOrder">
              <option value="seat"${order === 'seat' ? ' selected' : ''}>أرقام الجلوس</option>
              <option value="mix"${order === 'mix' ? ' selected' : ''}>تناوب أولى وتانية</option>
            </select></label>
          <span class="spacer"></span>
          <span class="pill-count">المقيدون فعليًا: أولى ${U.ar(actG1)} · تانية ${U.ar(actG2)}</span>
        </div>
        <div class="table-wrap"><table class="tbl">
          <thead><tr><th class="num">اللجنة</th><th>الجنس</th><th class="num">أولى إعدادي</th><th class="num">تانية إعدادي</th><th class="num">المجموع</th><th class="num">المثبت فعليًا</th><th class="num">أدوات</th></tr></thead>
          <tbody>${rows}</tbody>
          <tfoot><tr class="total-row">
            <th colspan="2">الإجمالي</th>
            <th class="num" id="planT1">${U.ar(t1)}</th>
            <th class="num" id="planT2">${U.ar(t2)}</th>
            <th class="num" id="planTAll">${U.ar(t1 + t2)}</th>
            <th class="num" colspan="2">بنين ${U.ar(boys)} · بنات ${U.ar(girls)}</th>
          </tr></tfoot>
        </table></div>
        <div class="small muted" style="margin-top:8px">الأرقام من كشف الكنترول: أولى ${U.ar(173)} وتانية ${U.ar(131)} بإجمالي ${U.ar(304)} (لجنة ٤ أولى = ٢٠ حسب مجموع الكشف). مفيش توزيع تلقائي — التوزيع يدوي أو من شاشة اللجان.</div>
      </div>
    </div>`;
  }

  Screens.seating = function () {
    const st = App.state.settings;
    const students = studentsWithSeat();
    const seated = students.filter(s => s.seatNumber != null && s.seatNumber !== '');
    const withCommittee = students.filter(s => s.committeeId);
    const committees = App.state.committees.slice().sort((a, b) => (+a.number || 0) - (+b.number || 0));
    const totalAssigned = committees.reduce((sum, c) => sum + committeeCount(c), 0);
    const complete = students.length > 0 && totalAssigned === students.length && committees.length > 0;

    const rows = committees.map(c => {
      const n = committeeCount(c);
      const cap = c.capacity || (c.toSeat && c.fromSeat ? (c.toSeat - c.fromSeat + 1) : 0);
      const ok = cap ? n === cap : n > 0;
      return `<tr>
        <td class="num">${U.ar(c.number)}</td>
        <td>${U.esc(c.location || '—')}</td>
        <td class="num">${c.fromSeat ? U.ar(c.fromSeat) : '—'}</td>
        <td class="num">${c.toSeat ? U.ar(c.toSeat) : '—'}</td>
        <td class="num">${U.ar(n)}</td>
        <td class="num">${cap ? U.ar(cap) : '—'}</td>
        <td>${ok ? UI.badge('مكتمل', 'ok') : UI.badge('ناقص', 'warn')}</td>
        <td class="num">
          <button class="btn btn-sm" data-action="committee-edit" data-id="${c.id}">تعديل</button>
          <button class="btn btn-sm btn-danger" data-action="committee-del" data-id="${c.id}">حذف</button>
        </td>
      </tr>`;
    }).join('');

    const missingSeat = students.filter(s => s.seatNumber == null || s.seatNumber === '').length;
    const missingCommittee = students.filter(s => !s.committeeId).length;
    const incCount = App.state.students.filter(x => x.inclusion && (x.status || 'مقيد') !== 'محوَّل خارجاً').length;

    return `
    <div class="stats">
      ${UI.stat('بداية أرقام الجلوس', U.ar(st.seatStart), 'من إعداد المدرسة')}
      ${UI.stat('التلاميذ المقيدون', U.ar(students.length), `${U.ar(students.filter(s => s.gender === 'ذكر').length)} بنين · ${U.ar(students.filter(s => s.gender === 'أنثى').length)} بنات`)}
      ${UI.stat('لهم أرقام جلوس', U.ar(seated.length), missingSeat ? `ناقص ${U.ar(missingSeat)}` : 'الكل له رقم جلوس', missingSeat ? 'warn' : 'ok')}
      ${UI.stat('اللجان', U.ar(committees.length), complete ? 'العدد مكتمل' : 'العدد غير مكتمل', complete ? 'ok' : 'warn')}
    </div>

    ${students.length === 0 ? `<div class="alert alert-info">أضف التلاميذ أولاً من شاشة «التلاميذ»، ثم وزّع أرقام الجلوس واللجان.</div>` : ''}

    ${planCard()}

    <div class="card">
      <div class="card-head">
        <div><h3>اللجان</h3><div class="sub">توزيع التلاميذ على لجان الامتحان وربط كل تلميذ بلجنة</div></div>
        <div class="row">
          <button class="btn" data-action="seating-auto-seats">توزيع أرقام الجلوس تلقائياً</button>
          <button class="btn btn-primary" data-action="seating-auto-committees">توزيع اللجان تلقائياً</button>
          <button class="btn" data-action="committee-add">إضافة لجنة</button>
        </div>
      </div>
      <div class="card-body tight">
        ${committees.length ? `
        <div class="table-wrap">
          <table class="tbl">
            <thead><tr>
              <th class="num">رقم اللجنة</th><th>المقر</th><th class="num">من رقم جلوس</th><th class="num">إلى رقم جلوس</th>
              <th class="num">العدد</th><th class="num">السعة</th><th>الحالة</th><th class="num">أدوات</th>
            </tr></thead>
            <tbody>${rows}</tbody>
            <tfoot><tr><td colspan="4">الإجمالي</td><td class="num">${U.ar(totalAssigned)}</td><td colspan="3">${complete ? UI.badge('العدد مكتمل ✓', 'ok') : UI.badge('العدد غير مكتمل', 'warn')}</td></tr></tfoot>
          </table>
        </div>` : UI.emptyState('لا توجد لجان بعد', 'اضغط «توزيع اللجان تلقائياً» أو أضف لجنة يدوياً')}
      </div>
    </div>

    ${(missingSeat || missingCommittee) ? `<div class="card"><div class="card-head"><h3>نواقص التوزيع</h3></div><div class="card-body">
      ${missingSeat ? `<div class="alert alert-warn">${U.ar(missingSeat)} تلميذاً بدون رقم جلوس. <button class="btn btn-sm" data-action="seating-auto-seats">توزيع تلقائي</button></div>` : ''}
      ${missingCommittee ? `<div class="alert alert-warn">${U.ar(missingCommittee)} تلميذاً بدون لجنة. <button class="btn btn-sm" data-action="seating-auto-committees">توزيع اللجان</button></div>` : ''}
      ${incCount ? `<div class="alert alert-info">${U.ar(incCount)} تلميذاً من طلاب الدمج. يُفضَّل وضعهم في لجان الدور الأرضي (معلَّمون بشارة «دمج» في الجدول).</div>` : ''}
    </div></div>` : ''}

    <div class="card">
      <div class="card-head"><div><h3>التلاميذ واللجان</h3><div class="sub">يمكن تغيير لجنة أي تلميذ من شاشة التلاميذ أو من هنا</div></div>
        <div class="search-box"><input id="seatSearch" placeholder="بحث بالاسم أو رقم الجلوس" oninput="App.filterSeatTable(this.value)"></div>
      </div>
      <div class="card-body tight">
        <div class="table-wrap">
          <table class="tbl compact" id="seatTable">
            <thead><tr><th class="num">م</th><th>اسم التلميذ</th><th>الفصل</th><th class="num">رقم الجلوس</th><th>اللجنة</th><th>المقر</th></tr></thead>
            <tbody>${seatRows()}</tbody>
          </table>
        </div>
      </div>
    </div>`;
  };

  function seatRows(filter) {
    const q = (filter || '').trim();
    const list = studentsWithSeat().slice().sort((a, b) => (a.seatNumber || 999999) - (b.seatNumber || 999999));
    const filtered = q ? list.filter(s => s.name.includes(q) || String(s.seatNumber || '').includes(U.toLatin(q))) : list;
    if (!filtered.length) return `<tr><td colspan="6">${UI.emptyState('لا يوجد تلاميذ مطابقون')}</td></tr>`;
    return filtered.map((s, i) => {
      const c = App.state.committees.find(c => c.id === s.committeeId);
      const cls = App.state.classes.find(c => c.id === s.classId);
      return `<tr>
        <td class="num">${U.ar(i + 1)}</td>
        <td>${U.esc(s.name)}${s.inclusion ? ' ' + '<span style="font-size:9px;color:#7a1f2b;border:1px solid #7a1f2b;border-radius:3px;padding:0 3px;margin-inline-start:4px;white-space:nowrap">دمج</span>' : ''}</td>
        <td>${U.esc(cls ? cls.name : '—')}</td>
        <td class="num">${s.seatNumber ? U.ar(s.seatNumber) : UI.badge('بدون', 'warn')}</td>
        <td>${c ? U.ar(c.number) : '—'}</td>
        <td>${U.esc(c ? (c.location || '—') : '—')}</td>
      </tr>`;
    }).join('');
  }

  App.filterSeatTable = function (q) {
    const tb = document.querySelector('#seatTable tbody');
    if (tb) tb.innerHTML = seatRows(q);
  };

  /* ------------ إجراءات ------------ */

  Actions['seating-auto-seats'] = async function () {
    const students = studentsWithSeat();
    if (!students.length) return UI.toast('لا يوجد تلاميذ', 'warn');
    const ok = await UI.confirm({
      title: 'توزيع أرقام الجلوس',
      message: `سيتم ترقيم ${U.ar(students.length)} تلميذاً بالتسلسل من ${U.ar(App.state.settings.seatStart)} حسب الترتيب الحالي (بنين أولاً ثم بنات أبجدياً).`,
      detail: 'سيتم أخذ نسخة احتياطية تلقائية قبل التوزيع.'
    });
    if (!ok) return;
    await App.snapshot('قبل توزيع أرقام الجلوس');
    const list = students.slice().sort((a, b) => (a.sequence || 0) - (b.sequence || 0) || U.compareStudents(a, b));
    let seat = Number(App.state.settings.seatStart) || 1;
    const changed = [];
    for (const s of list) {
      s.seatNumber = seat++;
      s.updatedAt = new Date().toISOString();
      changed.push(s);
    }
    await DB.bulkPut('students', changed);
    await App.reload();
    App.log('توزيع أرقام الجلوس', 'students', '', '', `${changed.length} تلميذاً`, '');
    UI.toast('تم توزيع أرقام الجلوس', 'ok');
    App.render();
  };

  Actions['seating-auto-committees'] = async function () {
    const students = studentsWithSeat().filter(s => s.seatNumber != null && s.seatNumber !== '');
    if (!students.length) return UI.toast('وزّع أرقام الجلوس أولاً', 'warn');
    const cap = Number(App.state.settings.studentsPerCommittee) || 20;
    const count = Math.ceil(students.length / cap);
    const ok = await UI.confirm({
      title: 'توزيع اللجان',
      message: `سيتم إنشاء ${U.ar(count)} لجنة بسعة ${U.ar(cap)} تلميذاً لكل لجنة، وإلغاء اللجان الحالية.`,
      detail: 'سيتم أخذ نسخة احتياطية تلقائية قبل التوزيع.'
    });
    if (!ok) return;
    await App.snapshot('قبل توزيع اللجان');
    await DB.clear('committees');
    const sorted = students.slice().sort((a, b) => a.seatNumber - b.seatNumber);
    const committees = [];
    for (let i = 0; i < count; i++) {
      const slice = sorted.slice(i * cap, (i + 1) * cap);
      const c = {
        id: U.uid('com'),
        number: i + 1,
        location: 'لجنة ' + U.ar(i + 1),
        fromSeat: slice[0].seatNumber,
        toSeat: slice[slice.length - 1].seatNumber,
        capacity: cap,
        createdAt: new Date().toISOString()
      };
      committees.push(c);
      slice.forEach(s => { s.committeeId = c.id; });
    }
    await DB.bulkPut('committees', committees);
    await DB.bulkPut('students', students);
    await App.reload();
    App.log('توزيع اللجان', 'committees', '', '', `${committees.length} لجنة`, '');
    UI.toast('تم توزيع اللجان', 'ok');
    App.render();
  };

  Actions['committee-add'] = function () {
    committeeForm(null);
  };
  Actions['committee-edit'] = function (el) {
    const c = App.state.committees.find(x => x.id === el.dataset.id);
    if (c) committeeForm(c);
  };
  Actions['committee-del'] = async function (el) {
    const c = App.state.committees.find(x => x.id === el.dataset.id);
    if (!c) return;
    const n = committeeCount(c);
    const ok = await UI.confirm({
      title: 'حذف لجنة',
      message: `حذف اللجنة رقم ${U.ar(c.number)}؟${n ? ` سيصبح ${U.ar(n)} تلميذاً بدون لجنة.` : ''}`,
      danger: true, okText: 'حذف'
    });
    if (!ok) return;
    await App.snapshot('قبل حذف لجنة');
    await DB.del('committees', c.id);
    const affected = App.state.students.filter(s => s.committeeId === c.id);
    affected.forEach(s => { s.committeeId = ''; });
    if (affected.length) await DB.bulkPut('students', affected);
    await App.reload();
    App.log('حذف لجنة', 'committees', c.id, String(c.number), '', '');
    UI.toast('تم حذف اللجنة', 'ok');
    App.render();
  };

  function committeeForm(c) {
    const isNew = !c;
    const v = c || { number: App.state.committees.length + 1, location: '', fromSeat: '', toSeat: '', capacity: App.state.settings.studentsPerCommittee || 20 };
    const m = UI.modal({
      title: isNew ? 'إضافة لجنة' : 'تعديل لجنة',
      narrow: true,
      body: `
        ${UI.field('رقم اللجنة', `<input id="cmNum" inputmode="numeric" value="${U.ar(v.number)}">`)}
        ${UI.field('مقر اللجنة', `<input id="cmLoc" value="${U.esc(v.location || '')}" placeholder="مثال: الدور الأول - حجرة ٣">`)}
        <div class="grid-2">
          ${UI.field('من رقم جلوس', `<input id="cmFrom" inputmode="numeric" value="${U.ar(v.fromSeat || '')}">`)}
          ${UI.field('إلى رقم جلوس', `<input id="cmTo" inputmode="numeric" value="${U.ar(v.toSeat || '')}">`)}
        </div>
        ${UI.field('السعة', `<input id="cmCap" inputmode="numeric" value="${U.ar(v.capacity || '')}">`)}
        <div class="small muted">بعد الحفظ يمكن توزيع التلاميذ على النطاقات من زر «تطبيق النطاقات على التلاميذ».</div>`,
      footer: `<button class="btn btn-primary" data-save>حفظ</button><button class="btn" data-cancel>إلغاء</button>`
    });
    m.foot.querySelector('[data-cancel]').addEventListener('click', () => m.close());
    m.foot.querySelector('[data-save]').addEventListener('click', async () => {
      const number = U.num(m.body.querySelector('#cmNum').value);
      if (!number) return UI.toast('أدخل رقم اللجنة', 'bad');
      const dup = App.state.committees.find(x => +x.number === +number && x.id !== (c && c.id));
      if (dup) return UI.toast('رقم اللجنة مستخدم بالفعل', 'bad');
      const obj = {
        id: c ? c.id : U.uid('com'),
        number,
        location: m.body.querySelector('#cmLoc').value.trim(),
        fromSeat: U.num(m.body.querySelector('#cmFrom').value),
        toSeat: U.num(m.body.querySelector('#cmTo').value),
        capacity: U.num(m.body.querySelector('#cmCap').value),
        updatedAt: new Date().toISOString()
      };
      if (obj.fromSeat && obj.toSeat && obj.toSeat < obj.fromSeat) return UI.toast('نهاية النطاق أصغر من بدايته', 'bad');
      await DB.put('committees', obj);
      await App.reload();
      App.log(isNew ? 'إضافة لجنة' : 'تعديل لجنة', 'committees', obj.id, String(obj.number), '', '');
      m.close();
      UI.toast('تم الحفظ', 'ok');
      App.render();
    });
  }

  Actions['seating-apply-ranges'] = async function () {
    const committees = App.state.committees.slice();
    if (!committees.length) return UI.toast('لا توجد لجان', 'warn');
    const students = studentsWithSeat().filter(s => s.seatNumber != null);
    let n = 0;
    students.forEach(s => {
      const c = committees.find(c => c.fromSeat && c.toSeat && s.seatNumber >= c.fromSeat && s.seatNumber <= c.toSeat);
      if (c) { s.committeeId = c.id; n++; }
    });
    await DB.bulkPut('students', students);
    await App.reload();
    UI.toast(`تم ربط ${U.ar(n)} تلميذاً باللجان`, 'ok');
    App.render();
  };

  /* ------------ خطة اللجان: حفظ + كشف + Excel ------------ */

  Actions['plan-save'] = async function () {
    if (!App.can('edit')) return UI.toast('غير مسموح لك بالتعديل', 'bad');
    const st = App.state.settings;
    const plan = committeePlan();
    document.querySelectorAll('[data-plan-n]').forEach((inp) => {
      const n = Number(inp.dataset.planN);
      const g = inp.dataset.planG;
      const row = plan.find((p) => p.number === n);
      if (row) row[g] = U.num(inp.value) || 0;
    });
    st.committeePlan = plan;
    st.updatedAt = new Date().toISOString();
    await DB.setMeta('settings', st);
    App.log('تعديل خطة اللجان', 'settings', 'committeePlan', '', '', JSON.stringify(plan));
    UI.toast('اتحفظت خطة اللجان', 'ok', 2400);
    await App.render();
  };

  Actions['plan-print'] = function (el) {
    const n = Number(el.dataset.n);
    const plan = committeePlan().find((p) => p.number === n) || { number: n, g1: 0, g2: 0, gender: '' };
    const list = committeeStudents(n);
    const order = (App.seatingUI && App.seatingUI.order) || 'seat';
    Print.open(Print.committeeSheetPage(plan, list, { order }));
  };

  Actions['plan-excel'] = function (el) {
    const n = Number(el.dataset.n);
    const plan = committeePlan().find((p) => p.number === n) || { number: n, g1: 0, g2: 0, gender: '' };
    const list = committeeStudents(n).slice().sort((a, b) => (Number(a.seatNumber) || 0) - (Number(b.seatNumber) || 0));
    const st = App.state.settings || {};
    const esc = (v) => String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;');
    const head = ['م', 'رقم الجلوس', 'اسم التلميذ', 'الصف', 'الفصل', 'النوع'];
    const th = head.map((h) => `<th style="border:1px solid #000;background:#e8e8e8">${esc(h)}</th>`).join('');
    const tr = list.map((s, i) => `<tr><td style="border:1px solid #000;text-align:center">${i + 1}</td><td style="border:1px solid #000;text-align:center">${esc(s.seatNumber || '')}</td><td style="border:1px solid #000">${esc(s.name)}</td><td style="border:1px solid #000;text-align:center">${esc(s.grade)}</td><td style="border:1px solid #000;text-align:center">${esc(s.className)}</td><td style="border:1px solid #000;text-align:center">${esc(s.gender || '')}</td></tr>`).join('');
    const html = `<html dir="rtl"><head><meta charset="utf-8"></head><body>
      <table cellspacing="0" cellpadding="4" style="font-family:Arial;font-size:10pt">
        <tr><td colspan="6" style="text-align:center;font-size:13pt;font-weight:bold">كشف لجنة ${esc(n)} — ${esc(plan.gender || '')}</td></tr>
        <tr><td colspan="6" style="text-align:center">${esc(st.schoolName || '')} — المخطط: أولى ${esc(plan.g1)} · ثانية ${esc(plan.g2)} · الإجمالي ${esc(plan.g1 + plan.g2)}</td></tr>
        <tr>${th}</tr>${tr}
      </table></body></html>`;
    const blob = new Blob(['\ufeff' + html], { type: 'application/vnd.ms-excel;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'كشف لجنة ' + n + '.xls';
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
    UI.toast('تم تصدير كشف اللجنة', 'ok');
  };

  /* ربط شاشة اللجان: ترتيب الكشف + تحديث الإجماليات لحظيًا */
  App.bindSeating = function () {
    const po = document.getElementById('planOrder');
    if (po) {
      po.addEventListener('change', () => {
        App.seatingUI = App.seatingUI || {};
        App.seatingUI.order = po.value;
        UI.toast('ترتيب كشف اللجنة: ' + (po.value === 'mix' ? 'تناوب أولى وتانية' : 'أرقام الجلوس'), 'ok', 2000);
      });
    }
    const val = (n, g) => {
      const el = document.querySelector('[data-plan-n="' + n + '"][data-plan-g="' + g + '"]');
      return el ? (U.num(el.value) || 0) : 0;
    };
    const recompute = () => {
      let t1 = 0, t2 = 0;
      document.querySelectorAll('[data-plan-n]').forEach((inp) => {
        const v = U.num(inp.value) || 0;
        if (inp.dataset.planG === 'g1') t1 += v; else t2 += v;
      });
      document.querySelectorAll('[data-plan-total]').forEach((cell) => {
        const n = cell.dataset.planTotal;
        cell.textContent = U.ar(val(n, 'g1') + val(n, 'g2'));
      });
      const e1 = document.getElementById('planT1'); if (e1) e1.textContent = U.ar(t1);
      const e2 = document.getElementById('planT2'); if (e2) e2.textContent = U.ar(t2);
      const ea = document.getElementById('planTAll'); if (ea) ea.textContent = U.ar(t1 + t2);
    };
    document.querySelectorAll('[data-plan-n]').forEach((inp) => {
      inp.addEventListener('input', U.debounce(recompute, 150));
    });
  };

})();
