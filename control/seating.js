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

  /* سعة اللجنة: اللي اتكتب لها، وإلا الإعداد العام، وإلا ٤٠ */
  function capOf(c) {
    const n = Number((c && c.capacity) || (App.state.settings && App.state.settings.studentsPerCommittee) || 40);
    return n > 0 ? n : 40;
  }

  /* ---------------- خطة اللجان من الكنترول ---------------- */
  /* أرقام الخطة الرسمية اللي أ. باسم أكدها ١٧ ديسمبر ١٢:١٩:
     أولى ١٧٤ (٢٠، ٢١، ٢١، ٢١ | ٢٢، ٢٣، ٢٣، ٢٣) وتانية ١٣٠ (١٧، ١٦، ١٥، ١٥ | ١٧، ١٦، ١٧، ١٧) */
  const PLAN_VERSION = 2;
  const DEFAULT_PLAN = [
    { number: 1, gender: 'بنين', g1: 20, g2: 17 },
    { number: 2, gender: 'بنين', g1: 21, g2: 16 },
    { number: 3, gender: 'بنين', g1: 21, g2: 15 },
    { number: 4, gender: 'بنين', g1: 21, g2: 15 },
    { number: 5, gender: 'بنات', g1: 22, g2: 17 },
    { number: 6, gender: 'بنات', g1: 23, g2: 16 },
    { number: 7, gender: 'بنات', g1: 23, g2: 17 },
    { number: 8, gender: 'بنات', g1: 23, g2: 17 }
  ];

  function committeePlan() {
    const st = App.state.settings || {};
    const saved = Array.isArray(st.committeePlan) ? st.committeePlan : null;
    /* خطة محفوظة بنسخة قديمة (قبل تصحيح الأرقام) بتتستبدل بالخطة الرسمية */
    const v = Number(st.committeePlanVersion || 0);
    if (!saved || !saved.length || v < PLAN_VERSION) return DEFAULT_PLAN.map((p) => Object.assign({}, p));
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

  /* نوع اللجنة: بنين / بنات / مشترك — لو مش محدد بيتستنتج من الطلبة الحاليين */
  function committeeKindOf(c) {
    if (!c) return '';
    if (c.kind === 'بنين' || c.kind === 'بنات' || c.kind === 'مشترك') return c.kind;
    const list = (App.state.students || []).filter((s) => s.committeeId === c.id && (s.status || 'مقيد') === 'مقيد');
    if (!list.length) return '';
    const b = list.filter((s) => genderKeyOf(s) === 'boy').length;
    const g = list.filter((s) => genderKeyOf(s) === 'girl').length;
    if (b && !g) return 'بنين';
    if (g && !b) return 'بنات';
    if (b && g) return 'مشترك';
    return '';
  }

  /* طالب نوعه مخالف لنوع لجنته؟ (المشترك مفيش تحذير) */
  function kindMismatch(s, c) {
    const k = committeeKindOf(c);
    if (!k || k === 'مشترك') return false;
    const gk = genderKeyOf(s);
    if (gk === 'boy') return k === 'بنات';
    if (gk === 'girl') return k === 'بنين';
    return false;
  }

  function planCard() {
    const plan = committeePlan();
    const st = App.state.settings || {};
    const order = (App.seatingUI && App.seatingUI.order) || 'class';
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
          <button class="btn btn-sm" data-action="plan-renumber" data-n="${p.number}" title="ترقيم جلوس اللجنة بالتسلسل">ترقيم بالتسلسل</button>
          <button class="btn btn-sm" data-action="plan-secrets" data-n="${p.number}" title="توليد أرقام سرية فريدة للجنة">أرقام سرية</button>
          <button class="btn btn-sm btn-ghost" data-action="plan-excel" data-n="${p.number}">Excel</button>
        </td>
      </tr>`;
    }).join('');

    return `<div class="card">
      <div class="card-head">
        <div><h3>خطة اللجان (من الكنترول)</h3><div class="sub">أعداد أولى وتانية في كل لجنة — اللجان ١–٤ بنين و٥–٨ بنات، وكل تلميذ من أولى جنبه تلميذ من تانية</div></div>
        <div class="row" style="gap:8px">
          <button class="btn btn-primary" data-action="plan-distribute" type="button">توزيع على اللجان</button>
          <button class="btn" data-action="plan-save" type="button">حفظ الخطة</button>
        </div>
      </div>
      <div class="card-body">
        <div class="toolbar" style="margin-bottom:10px">
          <label class="inline-field"><span>ترتيب كشف اللجنة</span>
            <select class="inline" id="planOrder">
              <option value="class"${order === 'class' ? ' selected' : ''}>بالفصول: أولى ثم تانية</option>
              <option value="mix"${order === 'mix' ? ' selected' : ''}>تناوب أولى وتانية</option>
              <option value="seat"${order === 'seat' ? ' selected' : ''}>أرقام الجلوس</option>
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
        <div class="small muted" style="margin-top:8px">الأرقام الرسمية من كشف الكنترول: أولى ${U.ar(174)} وتانية ${U.ar(130)} بإجمالي ${U.ar(304)} — بنين ${U.ar(146)} وبنات ${U.ar(158)}. اضغط «توزيع على اللجان» وانت تشوف المعاينة قبل أي تطبيق.</div>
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

    const genderOf = (c) => {
      const list = students.filter(s => s.committeeId === c.id);
      const boys = list.filter(s => genderKeyOf(s) === 'boy').length;
      const girls = list.filter(s => genderKeyOf(s) === 'girl').length;
      const unknown = list.length - boys - girls;
      return { boys, girls, unknown, mixed: boys > 0 && girls > 0 };
    };
    const mixedCommittees = committees.filter(c => genderOf(c).mixed);
    const fullList = committees.filter(c => capOf(c) > 0 && committeeCount(c) >= capOf(c));
    const partList = committees.filter(c => !(capOf(c) > 0 && committeeCount(c) >= capOf(c)));
    const totalCap = committees.reduce((sum, c) => sum + capOf(c), 0);
    const rows = committees.map(c => {
      const n = committeeCount(c);
      const cap = capOf(c);
      const left = Math.max(0, cap - n);
      const ok = cap > 0 && n >= cap;
      const g = genderOf(c);
      const gTxt = g.mixed
        ? UI.badge(`مختلطة: ${U.ar(g.boys)} بنين + ${U.ar(g.girls)} بنات`, 'bad')
        : (g.boys ? UI.badge(`${U.ar(g.boys)} بنين`, 'ok') : (g.girls ? UI.badge(`${U.ar(g.girls)} بنات`, 'ok') : UI.badge('فاضية', 'warn')));
      return `<tr class="${ok ? 'row-full' : ''}">
        <td class="num">${U.ar(c.number)}</td>
        <td>${U.esc(c.location || '—')}${(c.building || c.floor || c.room) ? `<div class="small muted">${[c.building, c.floor, c.room].filter(Boolean).map(U.esc).join(' · ')}</div>` : ''}</td>
        <td class="num">${c.fromSeat ? U.ar(c.fromSeat) : '—'}</td>
        <td class="num">${c.toSeat ? U.ar(c.toSeat) : '—'}</td>
        <td class="num"><b>${U.ar(n)}</b> / ${U.ar(cap)}</td>
        <td class="num">${U.ar(left)}</td>
        <td><select class="inline mini" data-kind-for="${c.id}" title="نوع اللجنة">
          <option value=""${committeeKindOf(c) === '' ? ' selected' : ''}>—</option>
          <option value="بنين"${committeeKindOf(c) === 'بنين' ? ' selected' : ''}>بنين</option>
          <option value="بنات"${committeeKindOf(c) === 'بنات' ? ' selected' : ''}>بنات</option>
          <option value="مشترك"${committeeKindOf(c) === 'مشترك' ? ' selected' : ''}>مشترك</option>
        </select></td>
        <td>${gTxt}</td>
        <td>${ok ? UI.badge('مكتملة', 'ok') : UI.badge('ناقصة', 'warn')}</td>
        <td class="num">
          <button class="btn btn-sm" data-action="committee-edit" data-id="${c.id}">تعديل</button>
          ${(App.can && App.can('edit')) ? `<button class="btn btn-sm btn-danger" data-action="committee-del" data-id="${c.id}">حذف</button>` : ''}
        </td>
      </tr>`;
    }).join('');

    const missingSeat = students.filter(s => s.seatNumber == null || s.seatNumber === '').length;
    const missingCommittee = students.filter(s => !s.committeeId).length;
    const incCount = App.state.students.filter(x => x.inclusion && (x.status || 'مقيد') !== 'محوَّل خارجاً').length;

    return `
    <div class="stats">
      ${UI.stat('التلاميذ المقيدون', U.ar(students.length), `${U.ar(students.filter(s => s.gender === 'ذكر').length)} بنين · ${U.ar(students.filter(s => s.gender === 'أنثى').length)} بنات`)}
      ${UI.stat('لهم أرقام جلوس', U.ar(seated.length), missingSeat ? `ناقص ${U.ar(missingSeat)}` : 'الكل له رقم جلوس', missingSeat ? 'warn' : 'ok')}
      ${UI.stat('اللجان', U.ar(committees.length), `مكتملة ${U.ar(fullList.length)} · ناقصة ${U.ar(partList.length)}`, partList.length ? 'warn' : 'ok')}
    </div>

    ${committees.length ? `<div class="alert ${partList.length ? 'alert-warn' : 'alert-ok'}" style="font-weight:700">
      اللجان: ${U.ar(committees.length)} — مكتملة: ${U.ar(fullList.length)} — ناقصة: ${U.ar(partList.length)}
      <span class="muted" style="font-weight:400"> · إجمالي السعة ${U.ar(totalCap)} مقعد، الباقي ${U.ar(Math.max(0, totalCap - totalAssigned))}</span>
    </div>` : ''}

    ${students.length === 0 ? `<div class="alert alert-info">أضف التلاميذ أولاً من شاشة «التلاميذ»، ثم وزّع أرقام الجلوس واللجان.</div>` : ''}


    ${(() => {
      const bad = (App.state.students || []).filter((s) => {
        const c = committees.find((x) => x.id === s.committeeId);
        return c && (s.status || 'مقيد') === 'مقيد' && kindMismatch(s, c);
      });
      if (!bad.length) return '';
      return `<div class="alert alert-warn" style="font-weight:700">تنبيه: ${U.ar(bad.length)} تلميذ نوعه مخالف لنوع لجنته. <button class="btn btn-sm" data-action="seating-show-mismatch" type="button">اعرض المخالفين</button> ${App.seatingUI && App.seatingUI.onlyMismatch ? '<button class="btn btn-sm btn-ghost" data-action="seating-show-mismatch" type="button">رجّع الكل</button>' : ''}</div>`;
    })()}

    ${mixedCommittees.length ? `<div class="alert alert-warn" style="font-weight:700">تنبيه: ${U.ar(mixedCommittees.length)} لجنة فيها بنين وبنات مع بعض: ${mixedCommittees.map(c => 'لجنة ' + U.ar(c.number)).join('، ')} — استخدم «توزيع اللجان تلقائياً»، أو عدّل لجنة التلميذ يدويًا من الجدول تحت.</div>` : (committees.length ? `<div class="alert alert-ok">مفيش لجنة مختلطة: كل لجنة بنين لوحدها أو بنات لوحدها.</div>` : '')}

    <div class="card">
      <div class="card-head">
        <div><h3>اللجان</h3><div class="sub">توزيع التلاميذ على لجان الامتحان وربط كل تلميذ بلجنة</div></div>
        <div class="row">
          <button class="btn" data-action="seating-auto-seats">توزيع أرقام الجلوس تلقائياً</button>
          <button class="btn btn-primary" data-action="seating-auto-committees">توزيع اللجان تلقائياً</button>
          <button class="btn" data-action="committee-add">إضافة لجنة</button>
          <button class="btn btn-ghost" data-action="seating-clear-seats" type="button" title="تفريغ أرقام الجلوس مع نسخة احتياطية">تفريغ أرقام الجلوس</button>
        </div>
      </div>
      <div class="card-body tight">
        ${committees.length ? `
        <div class="table-wrap">
          <table class="tbl">
            <thead><tr>
              <th class="num">رقم اللجنة</th><th>المقر</th><th class="num">من رقم جلوس</th><th class="num">إلى رقم جلوس</th>
              <th class="num">العدد / السعة</th><th class="num">الباقي</th><th>النوع</th><th>التركيب الفعلي</th><th>الحالة</th><th class="num">أدوات</th>
            </tr></thead>
            <tbody>${rows}</tbody>
            <tfoot><tr><td colspan="4">الإجمالي</td><td class="num"><b>${U.ar(totalAssigned)}</b> / ${U.ar(totalCap)}</td><td class="num">${U.ar(Math.max(0, totalCap - totalAssigned))}</td><td colspan="4">${fullList.length === committees.length && committees.length ? UI.badge('كل اللجان مكتملة ✓', 'ok') : UI.badge('مكتملة: ' + U.ar(fullList.length) + ' · ناقصة: ' + U.ar(partList.length), partList.length ? 'warn' : 'ok')}</td></tr></tfoot>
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
        <div class="row" style="gap:8px;flex-wrap:wrap">
          <label class="inline-field"><span>اللجنة</span>
            <select class="inline" id="cmPick">${(App.state.committees || []).slice().sort((a, b) => Number(a.number) - Number(b.number)).map((c) => `<option value="${c.number}">لجنة ${U.ar(c.number)} — ${U.ar(committeeCount(c))}/${U.ar(capOf(c))}</option>`).join('') || '<option value="">—</option>'}</select>
          </label>
          <span class="badge ${(() => { const f = committees[0]; if (!f) return 'badge-mute'; return (capOf(f) > 0 && committeeCount(f) >= capOf(f)) ? 'badge-ok' : 'badge-warn'; })()}" id="cmPickInfo" title="عدد تلاميذ اللجنة المختارة من السعة">${(() => { const f = committees[0]; if (!f) return '—'; const n = committeeCount(f); const cp = capOf(f); return 'العدد ' + U.ar(n) + ' / ' + U.ar(cp) + (cp > 0 && n >= cp ? ' — مكتملة' : ' — باقي ' + U.ar(Math.max(0, cp - n))); })()}</span>
          <button class="btn" data-action="plan-print" data-pick="1" type="button">كشف اللجنة</button>
          <button class="btn" data-action="plan-renumber" data-pick="1" type="button">ترقيم بالتسلسل</button>
          <button class="btn" data-action="plan-secrets" data-pick="1" type="button">أرقام سرية</button>
          <button class="btn" data-action="plan-excel" data-pick="1" type="button">Excel</button>
          <button class="btn" data-action="seating-secret-link" type="button">كشف الجلوس والرقم السري</button>
          <div class="search-box"><input id="seatSearch" placeholder="بحث بالاسم أو رقم الجلوس" oninput="App.filterSeatTable(this.value)"></div>
        </div>
      </div>
      <div class="card-body tight">
        <div class="table-wrap">
          <table class="tbl compact" id="seatTable">
            <thead><tr><th class="num">م</th><th>اسم التلميذ</th><th>الفصل</th><th class="num">رقم الجلوس</th><th class="num">الرقم السري</th><th>اللجنة</th><th>المقر</th></tr></thead>
            <tbody>${seatRows()}</tbody>
          </table>
          <datalist id="cmNums">${(App.state.committees || []).slice().sort((a, b) => Number(a.number) - Number(b.number)).map((c) => `<option value="${U.ar(c.number)}">`).join('')}</datalist>
        </div>
      </div>
    </div>`;
  };

  function seatRows(filter) {
    const q = (filter || '').trim();
    const mode = (App.seatingUI && App.seatingUI.order) || 'class';
    const list = mode === 'class'
      ? Print.classSort(studentsWithSeat())
      : studentsWithSeat().slice().sort((a, b) => (a.seatNumber || 999999) - (b.seatNumber || 999999));
    let filtered = q ? list.filter(s => s.name.includes(q) || String(s.seatNumber || '').includes(U.toLatin(q))) : list;
    if (App.seatingUI && App.seatingUI.onlyMismatch) {
      filtered = filtered.filter((s) => {
        const c = (App.state.committees || []).find((x) => x.id === s.committeeId);
        return c && kindMismatch(s, c);
      });
    }
    if (!filtered.length) return `<tr><td colspan="7">${UI.emptyState('لا يوجد تلاميذ مطابقون')}</td></tr>`;
    return filtered.map((s, i) => {
      const c = App.state.committees.find(c => c.id === s.committeeId);
      const cls = App.state.classes.find(c => c.id === s.classId);
      return `<tr>
        <td class="num">${U.ar(i + 1)}</td>
        <td>${U.esc(s.name)}${s.inclusion ? ' ' + '<span style="font-size:9px;color:#7a1f2b;border:1px solid #7a1f2b;border-radius:3px;padding:0 3px;margin-inline-start:4px;white-space:nowrap">دمج</span>' : ''}</td>
        <td>${U.esc(cls ? cls.name : '—')}</td>
        <td class="num"><input class="inline mini seat-edit" data-seat-for="${s.id}" inputmode="numeric" value="${s.seatNumber ? U.ar(s.seatNumber) : ''}" placeholder="بدون" title="اكتب رقم الجلوس ثم Enter"></td>
        <td class="num"><input class="inline mini seat-edit" data-secret-for="${s.id}" inputmode="numeric" value="${U.esc(App.secretOf ? App.secretOf(s) : (s.secretCode1 || ''))}" placeholder="—" title="اكتب الرقم السري ثم Enter"></td>
        <td class="num"><input class="inline mini seat-edit" list="cmNums" data-committee-for="${s.id}" value="${c ? U.ar(c.number) : ''}" placeholder="—" title="رقم اللجنة — اكتب أو اختار ثم Enter"></td>
        <td>${U.esc(c ? (c.location || '—') : '—')}</td>
      </tr>`;
    }).join('');
  }

  App.filterSeatTable = function (q) {
    const tb = document.querySelector('#seatTable tbody');
    if (tb) tb.innerHTML = seatRows(q);
  };

  /* ------------ إجراءات ------------ */

  /* تفريغ أرقام الجلوس لكل التلاميذ — بنسخة احتياطية قبلها (الرقم السري واللجنة مايتلمسوش) */
  Actions['seating-clear-seats'] = async function () {
    if (!App.can('settings')) return UI.toast('التفريغ لمدير المدرسة أو مسئول الحاسب فقط', 'bad', 4000);
    const list = (App.state.students || []).filter((s) => s.seatNumber != null && s.seatNumber !== '');
    if (!list.length) return UI.toast('مفيش أرقام جلوس مكتوبة أصلاً', 'ok', 3000);
    const ok = await UI.confirm({
      title: 'تفريغ أرقام الجلوس',
      message: 'هيتم تفريغ رقم الجلوس لـ' + U.ar(list.length) + ' تلميذ. الرقم السري واللجنة وكل بيانات تانية مش هتتلمس.',
      detail: 'هيتم أخذ نسخة احتياطية تلقائية قبل التفريغ. ترجع الأرقام باسترجاع النسخة أو بزرار «ترقيم بالتسلسل».',
      danger: true, okText: 'فضّي الأرقام'
    });
    if (!ok) return;
    const snap = await App.snapshot('قبل تفريغ أرقام الجلوس');
    const changed = list.map((s) => Object.assign({}, s, { seatNumber: null, updatedAt: U.nowStamp() }));
    await DB.bulkPut('students', changed);
    await App.reload();
    App.log('تفريغ أرقام الجلوس', 'students', '', '', U.ar(changed.length) + ' تلميذ', 'اتفرغوا');
    UI.toast('اتفرّغت أرقام الجلوس لـ' + U.ar(changed.length) + ' تلميذ — النسخة الاحتياطية: ' + (snap && snap.label ? snap.label : 'تلقائية'), 'ok', 6000);
    App.render();
  };

  Actions['seating-show-mismatch'] = function () {
    App.seatingUI = App.seatingUI || {};
    App.seatingUI.onlyMismatch = !App.seatingUI.onlyMismatch;
    App.render();
  };

  Actions['seating-auto-seats'] = async function () {
    const students = studentsWithSeat();
    if (!students.length) return UI.toast('لا يوجد تلاميذ', 'warn');
    const list = students.slice().sort((a, b) => (a.sequence || 0) - (b.sequence || 0) || U.compareStudents(a, b));
    const start0 = Number(App.state.settings.seatStart) || 1;
    const previewRows = (start) => list.slice(0, 12).map((s, i) =>
      `<tr><td class="num">${U.ar(start + i)}</td><td>${U.esc(s.name)}</td><td class="num">${s.seatNumber ? U.ar(s.seatNumber) : '—'}</td></tr>`).join('');
    const m = UI.modal({
      title: 'إعادة ترقيم أرقام الجلوس',
      body: `${UI.field('رقم البداية', `<input id="rsStart" inputmode="numeric" value="${U.ar(start0)}">`)}
        <div class="small muted" style="margin-bottom:6px">عدد التلاميذ: ${U.ar(list.length)} — الترتيب زي ما هو (بنين أولاً ثم بنات أبجدياً).</div>
        <div class="table-wrap" style="max-height:320px;overflow:auto"><table class="tbl">
          <thead><tr><th class="num">الرقم الجديد</th><th>التلميذ</th><th class="num">الرقم الحالي</th></tr></thead>
          <tbody id="rsPrev">${previewRows(start0)}</tbody>
        </table></div>
        <div class="small muted" style="margin-top:6px">دي معاينة لأول ${U.ar(12)} تلميذ. التطبيق بياخد نسخة احتياطية تلقائية قبل التغيير.</div>`,
      footer: `<button class="btn btn-primary" data-apply>تطبيق الترقيم</button><button class="btn" data-cancel>إلغاء</button>`
    });
    const inp = m.body.querySelector('#rsStart');
    const prev = m.body.querySelector('#rsPrev');
    const redraw = () => { prev.innerHTML = previewRows(Math.max(1, U.num(inp.value) || 1)); };
    inp.addEventListener('input', redraw);
    m.foot.querySelector('[data-cancel]').addEventListener('click', () => m.close());
    m.foot.querySelector('[data-apply]').addEventListener('click', async () => {
      const start = Math.max(1, U.num(inp.value) || 1);
      m.close();
      await App.snapshot('قبل توزيع أرقام الجلوس');
      try {
        const s0 = App.state.settings || {};
        s0.seatStart = start;
        s0.updatedAt = U.nowStamp();
        App.state.settings = s0;
        await DB.setMeta('settings', s0);
      } catch (e) { /* لا شيء */ }
      let seat = start;
      const changed = [];
      for (const s of list) {
        const next = Object.assign({}, s, { seatNumber: seat++, updatedAt: U.nowStamp() });
        changed.push(next);
      }
      await DB.bulkPut('students', changed);
      await App.reload();
      App.log('إعادة ترقيم أرقام الجلوس', 'students', '', '', `من ${U.ar(start)} — ${changed.length} تلميذاً`, '');
      UI.toast('تم ترقيم ' + U.ar(changed.length) + ' تلميذاً من ' + U.ar(start), 'ok', 3000);
      App.render();
    });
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
    /* بنمسح اللجان القديمة صف-صف عشان الحذف يتسجل في المزامنة (clear مابيبلغش) */
    const oldComs = await DB.getAll('committees');
    for (const oc of oldComs) { await App.softDelete('committees', oc.id); }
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
  /* حذف لجنة: بيتسجل soft delete عشان يوصل السيرفر ويختفي من الأجهزة التانية */
  async function deleteCommittee(c) {
    if (!c) return;
    /* الحذف للمدير بس — مش إخفاء زر، ده رفض فعلي */
    if (App.can && !App.can('edit')) { UI.toast('حذف اللجان للمدير بس', 'bad', 5000); return false; }
    /* العدّ من كل التلاميذ (مش من المعروض على الشاشة)، ونفس القائمة بتتنفذ بعد الحذف */
    const members = (App.state.students || []).filter(s => s.committeeId === c.id);
    const n = members.length;
    const detail = n
      ? `اللجنة فيها ${U.ar(n)} عضو — هيتم حذفها بكل أعضائها، و${U.ar(n)} تلميذاً هيبقوا بدون لجنة.`
      : 'اللجنة فاضية من الأعضاء.';
    const ok = await UI.confirm({
      title: 'حذف اللجنة رقم ' + U.ar(c.number),
      message: 'حذف اللجنة نهائيًا من كل الأجهزة؟',
      detail: detail + '\nمش بيتمسح أي تلميذ — بس بيتشال من اللجنة.',
      danger: true, okText: 'حذف اللجنة'
    });
    if (!ok) return false;
    await App.snapshot('قبل حذف لجنة');
    await App.softDelete('committees', c.id);
    const affected = members;
    affected.forEach(s => { s.committeeId = ''; });
    if (affected.length) await DB.bulkPut('students', affected);
    await App.reload();
    App.log('حذف لجنة', 'committees', c.id, String(c.number), '', '');
    UI.toast('تم حذف اللجنة (' + U.ar(n) + ' عضو اتشالوا)', 'ok', 5000);
    App.render();
    return true;
  }
  App.deleteCommittee = deleteCommittee;

  Actions['committee-del'] = async function (el) {
    if (App.can && !App.can('edit')) return UI.toast('حذف اللجان للمدير بس', 'bad', 5000);
    const c = App.state.committees.find(x => x.id === el.dataset.id);
    await deleteCommittee(c);
  };

  function committeeForm(c) {
    const isNew = !c;
    const maxNo = (App.state.committees || []).reduce((m, x) => Math.max(m, +x.number || 0), 0);
    const v = c || { number: maxNo + 1, location: '', fromSeat: '', toSeat: '', capacity: App.state.settings.studentsPerCommittee || 40 };
    const m = UI.modal({
      title: isNew ? 'إضافة لجنة' : 'تعديل لجنة',
      narrow: true,
      body: `
        ${UI.field('رقم اللجنة', `<input id="cmNum" inputmode="numeric" value="${U.ar(v.number)}">`)}
        ${UI.field('المبنى', `<input id="cmBuilding" value="${U.esc(v.building || '')}" placeholder="مثال: المبنى الرئيسي">`)}
        <div class="grid-2">
          ${UI.field('الدور', `<input id="cmFloor" value="${U.esc(v.floor || '')}" placeholder="مثال: الدور الأول">`)}
          ${UI.field('الفصل / القاعة', `<input id="cmRoom" value="${U.esc(v.room || '')}" placeholder="مثال: ٢/١ أو حجرة ٣">`)}
        </div>
        ${UI.field('مقر اللجنة (يظهر في الكشوف وكارت الجلوس)', `<input id="cmLoc" value="${U.esc(v.location || '')}" placeholder="مثال: الدور الأول - حجرة ٣">`)}
        <div class="grid-2">
          ${UI.field('من رقم جلوس', `<input id="cmFrom" inputmode="numeric" value="${U.ar(v.fromSeat || '')}">`)}
          ${UI.field('إلى رقم جلوس', `<input id="cmTo" inputmode="numeric" value="${U.ar(v.toSeat || '')}">`)}
        </div>
        ${UI.field('السعة (عدد التلاميذ)', `<input id="cmCap" inputmode="numeric" value="${U.ar(v.capacity || 40)}">`, 'الافتراضي ٤٠ — لما اللجنة توصل للسعة تتحول «مكتملة»')}
        <div class="small muted">بعد الحفظ يمكن توزيع التلاميذ على النطاقات من زر «تطبيق النطاقات على التلاميذ».</div>`,
      footer: `${(isNew || !(App.can && App.can('edit'))) ? '' : '<button type="button" class="btn btn-danger" data-del>حذف اللجنة</button>'}<button type="button" class="btn btn-primary" data-save>حفظ</button><button type="button" class="btn" data-cancel>إلغاء</button>`
    });
    /* ربط واحد على فوتر النافذة (delegation): لو الزرار اتعاد بناؤه أو اتبدّل، الضغط لسه بيوصل */
    m.foot.addEventListener('click', async (ev) => {
      const t = ev.target && ev.target.closest ? ev.target.closest('[data-save],[data-cancel],[data-del]') : null;
      if (!t) return;
      if (t.hasAttribute('data-cancel')) { m.close(); return; }
      if (t.hasAttribute('data-del')) { m.close(); await deleteCommittee(c); return; }
      try {
        const numEl = m.body.querySelector('#cmNum');
        const number = U.num(numEl.value);
        if (!number) { UI.toast('أدخل رقم اللجنة', 'bad'); numEl.focus(); return; }
        const dup = App.state.committees.find(x => +x.number === +number && x.id !== (c && c.id));
        if (dup) { UI.toast('رقم اللجنة ' + U.ar(number) + ' مستخدم بالفعل — اختر رقم تاني', 'bad', 5000); numEl.focus(); numEl.select && numEl.select(); return; }
        const obj = {
          id: c ? c.id : U.uid('com'),
          number,
          location: m.body.querySelector('#cmLoc').value.trim(),
          building: m.body.querySelector('#cmBuilding').value.trim(),
          floor: m.body.querySelector('#cmFloor').value.trim(),
          room: m.body.querySelector('#cmRoom').value.trim(),
          fromSeat: U.num(m.body.querySelector('#cmFrom').value),
          toSeat: U.num(m.body.querySelector('#cmTo').value),
          capacity: U.num(m.body.querySelector('#cmCap').value),
          updatedAt: U.nowStamp()
        };
        if (!obj.location) {
          const parts = [obj.building, obj.floor, obj.room].filter(Boolean);
          if (parts.length) obj.location = parts.join(' — ');
        }
        if (obj.fromSeat && obj.toSeat && obj.toSeat < obj.fromSeat) { UI.toast('نهاية النطاق أصغر من بدايته', 'bad'); return; }
        await DB.put('committees', obj);
        await App.reload();
        App.log(isNew ? 'إضافة لجنة' : 'تعديل لجنة', 'committees', obj.id, String(obj.number), '', '');
        m.close();
        UI.toast(isNew ? 'تمت إضافة اللجنة رقم ' + U.ar(obj.number) : 'تم حفظ تعديل اللجنة رقم ' + U.ar(obj.number), 'ok', 5000);
        App.render();
      } catch (e) {
        /* أي خطأ في الحفظ لازم يبان للمستخدم، مش يفضل النافذة ساكتة */
        console.warn('committee save', e);
        UI.toast('تعذر حفظ اللجنة: ' + (e && e.message ? e.message : e), 'bad', 7000);
      }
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
    st.committeePlanVersion = PLAN_VERSION;
    st.updatedAt = U.nowStamp();
    await DB.setMeta('settings', st);
    App.log('تعديل خطة اللجان', 'settings', 'committeePlan', '', '', JSON.stringify(plan));
    UI.toast('اتحفظت خطة اللجان', 'ok', 2400);
    await App.render();
  };

  Actions['plan-print'] = function (el) {
    const n = Number(el.dataset.n || (document.getElementById('cmPick') || {}).value || 0);
    if (!n) return UI.toast('اختار لجنة من القائمة الأول', 'warn', 3000);
    const plan = committeePlan().find((p) => p.number === n) || { number: n, g1: 0, g2: 0, gender: '' };
    const comRec = (App.state.committees || []).find((c) => Number(c.number) === n);
    const list = committeeStudents(n);
    const order = (App.seatingUI && App.seatingUI.order) || 'class';
    Print.open(Print.committeeSheetPage(Object.assign({}, plan, { kind: committeeKindOf(comRec) }), list, { order }));
  };

  /* ترقيم جلوس لجنة بالتسلسل حسب الترتيب المعروض — بمعاينة ومن غير تكرار */
  Actions['plan-renumber'] = async function (el) {
    const n = Number(el.dataset.n || (document.getElementById('cmPick') || {}).value || 0);
    if (!n) return UI.toast('اختار لجنة من القائمة الأول', 'warn', 3000);
    const ord = (App.seatingUI && App.seatingUI.order) || 'class';
    const base = committeeStudents(n);
    if (!base.length) return UI.toast('اللجنة فاضية', 'warn');
    const list = ord === 'class' ? Print.classSort(base) : base.slice().sort((a, b) => (Number(a.seatNumber) || 0) - (Number(b.seatNumber) || 0));
    const ids = new Set(list.map((s) => s.id));
    const used = new Set((App.state.students || [])
      .filter((s) => !ids.has(s.id) && (s.status || 'مقيد') === 'مقيد' && s.seatNumber != null && s.seatNumber !== '')
      .map((s) => Number(s.seatNumber)));
    let start = Math.max(1, Number(App.state.settings.seatStart) || 1);
    while (used.has(start)) start++;
    const plan = (from) => {
      const out = [];
      let cur = Math.max(1, Number(from) || 1);
      for (const s of list) {
        while (used.has(cur)) cur++;
        out.push({ s, seat: cur });
        cur++;
      }
      return out;
    };
    const previewRows = (from) => plan(from).slice(0, 12).map((x, i) =>
      `<tr><td class="num">${U.ar(x.seat)}</td><td>${U.esc(x.s.name)}</td><td class="num">${x.s.seatNumber ? U.ar(x.s.seatNumber) : '—'}</td></tr>`).join('');
    const m = UI.modal({
      title: 'ترقيم جلوس لجنة ' + U.ar(n) + ' بالتسلسل',
      body: `${UI.field('الرقم يبدأ من', `<input id="prStart" inputmode="numeric" value="${U.ar(start)}">`)}
        <div class="small muted" style="margin-bottom:6px">الترتيب: ${ord === 'class' ? 'بالفصول (أولى ثم تانية، وأبجديًا جوه الفصل)' : ord === 'mix' ? 'تناوب أولى وتانية' : 'أرقام الجلوس'} — ${U.ar(list.length)} تلميذ. الأرقام المستخدمة في لجان تانية بتتخطى تلقائيًا.</div>
        <div class="table-wrap" style="max-height:320px;overflow:auto"><table class="tbl">
          <thead><tr><th class="num">الرقم الجديد</th><th>التلميذ</th><th class="num">الحالي</th></tr></thead>
          <tbody id="prPrev">${previewRows(start)}</tbody></table></div>`,
      footer: `<button class="btn btn-primary" data-apply>تطبيق</button><button class="btn" data-cancel>إلغاء</button>`
    });
    const inp = m.body.querySelector('#prStart');
    const prev = m.body.querySelector('#prPrev');
    inp.addEventListener('input', () => { prev.innerHTML = previewRows(U.num(inp.value) || 1); });
    m.foot.querySelector('[data-cancel]').addEventListener('click', () => m.close());
    m.foot.querySelector('[data-apply]').addEventListener('click', async () => {
      const from = Math.max(1, U.num(inp.value) || 1);
      m.close();
      const rows = plan(from);
      const changed = rows.filter((x) => Number(x.s.seatNumber) !== x.seat).map((x) => Object.assign({}, x.s, { seatNumber: x.seat, updatedAt: U.nowStamp() }));
      if (!changed.length) return UI.toast('الأرقام زي ما هي — مفيش تغيير', 'ok');
      await DB.bulkPut('students', changed);
      await App.reload();
      App.log('ترقيم جلوس لجنة', 'students', '', 'لجنة ' + n, 'من ' + from, changed.length + ' تلميذ');
      UI.toast('تم ترقيم ' + U.ar(changed.length) + ' تلميذاً في لجنة ' + U.ar(n), 'ok', 3000);
      App.render();
    });
  };

  /* توليد أرقام سرية فريدة للجنة — بمعاينة ونسخة احتياطية */
  Actions['plan-secrets'] = async function (el) {
    const n = Number(el.dataset.n || (document.getElementById('cmPick') || {}).value || 0);
    if (!n) return UI.toast('اختار لجنة من القائمة الأول', 'warn', 3000);
    const ord = (App.seatingUI && App.seatingUI.order) || 'class';
    const base = committeeStudents(n);
    if (!base.length) return UI.toast('اللجنة فاضية', 'warn');
    const list = ord === 'class' ? Print.classSort(base) : base.slice().sort((a, b) => (Number(a.seatNumber) || 0) - (Number(b.seatNumber) || 0));
    const used = new Set((App.state.students || [])
      .filter((s) => !list.some((x) => x.id === s.id))
      .map((s) => String(s.secretCode1 || s.secretCode2 || '')).filter(Boolean));
    const gen = () => {
      const out = [];
      const seen = new Set(used);
      for (const s of list) {
        let v = '';
        for (let k = 0; k < 50; k++) {
          v = String(Math.floor(100000 + Math.random() * 900000));
          if (!seen.has(v)) break;
        }
        seen.add(v);
        out.push({ s, secret: v });
      }
      return out;
    };
    let draft = gen();
    const previewRows = () => draft.slice(0, 12).map((x, i) =>
      `<tr><td class="num">${U.ar(i + 1)}</td><td>${U.esc(x.s.name)}</td><td class="num">${x.s.seatNumber ? U.ar(x.s.seatNumber) : '—'}</td><td class="num"><b>${U.esc(x.secret)}</b></td></tr>`).join('');
    const m = UI.modal({
      title: 'توليد أرقام سرية — لجنة ' + U.ar(n),
      body: `<div class="small muted" style="margin-bottom:6px">${U.ar(list.length)} تلميذ. الأرقام عشوائية ٦ خانات وفريدة (مش متكررة مع أي تلميذ في المدرسة).</div>
        <div class="table-wrap" style="max-height:320px;overflow:auto"><table class="tbl">
          <thead><tr><th class="num">م</th><th>التلميذ</th><th class="num">رقم الجلوس</th><th class="num">الرقم السري</th></tr></thead>
          <tbody id="psPrev">${previewRows()}</tbody></table></div>
        <div class="small muted" style="margin-top:6px">دي معاينة لأول ${U.ar(12)}. التطبيق بياخد نسخة احتياطية تلقائية قبل الحفظ.</div>`,
      footer: `<button class="btn" data-again>توليد تاني</button><button class="btn btn-primary" data-apply>تطبيق</button><button class="btn" data-cancel>إلغاء</button>`
    });
    const prev = m.body.querySelector('#psPrev');
    m.foot.querySelector('[data-again]').addEventListener('click', () => { draft = gen(); prev.innerHTML = previewRows(); });
    m.foot.querySelector('[data-cancel]').addEventListener('click', () => m.close());
    m.foot.querySelector('[data-apply]').addEventListener('click', async () => {
      m.close();
      await App.snapshot('قبل توليد أرقام سرية');
      const changed = draft.map((x) => Object.assign({}, x.s, { secretCode1: x.secret, updatedAt: U.nowStamp() }));
      await DB.bulkPut('students', changed);
      await App.reload();
      App.log('توليد أرقام سرية', 'students', '', 'لجنة ' + n, '', changed.length + ' تلميذ');
      UI.toast('اتولدت أرقام سرية لـ' + U.ar(changed.length) + ' تلميذ في لجنة ' + U.ar(n), 'ok', 3000);
      App.render();
    });
  };

  /* كشف ربط رقم الجلوس بالرقم السري (للجنة النظام والمراقبة) */
  Actions['seating-secret-link'] = async function () {
    const st = App.state.students || [];
    const list = st.filter((s) => (s.status || 'مقيد') === 'مقيد')
      .map((s) => {
        const c = (App.state.committees || []).find((x) => x.id === s.committeeId);
        return { committee: c ? Number(c.number) : 0, seat: Number(s.seatNumber) || 0, secret: String(s.secretCode1 || s.secretCode2 || ''), name: s.name, kind: c ? committeeKindOf(c) : '' };
      })
      .filter((r) => r.seat || r.secret);
    if (!list.length) return UI.toast('لا يوجد بيانات كافية', 'warn');
    const m = UI.modal({
      title: 'كشف ربط رقم الجلوس بالرقم السري',
      body: `<div class="small muted">عدد الصفوف: ${U.ar(list.length)} — مرتب باللجنة ثم رقم الجلوس.</div>
        ${UI.field('شكل الكشف', `<label style="display:inline-flex;gap:6px;align-items:center"><input type="checkbox" id="slNoNames"> من غير أسماء (النسخة اللي تتعلق على اللجنة)</label>`)}`,
      footer: `<button class="btn btn-primary" data-print>طباعة</button><button class="btn" data-cancel>إلغاء</button>`
    });
    m.foot.querySelector('[data-cancel]').addEventListener('click', () => m.close());
    m.foot.querySelector('[data-print]').addEventListener('click', () => {
      const hideNames = !!m.body.querySelector('#slNoNames').checked;
      m.close();
      Print.open(Print.secretLinkPage(list, { hideNames }));
    });
  };

  Actions['plan-excel'] = function (el) {
    const n = Number(el.dataset.n || (document.getElementById('cmPick') || {}).value || 0);
    if (!n) return UI.toast('اختار لجنة من القائمة الأول', 'warn', 3000);
    const plan = committeePlan().find((p) => p.number === n) || { number: n, g1: 0, g2: 0, gender: '' };
    const ord = (App.seatingUI && App.seatingUI.order) || 'class';
    const base = committeeStudents(n);
    const list = ord === 'class' ? Print.classSort(base) : base.slice().sort((a, b) => (Number(a.seatNumber) || 0) - (Number(b.seatNumber) || 0));
    const st = App.state.settings || {};
    const esc = (v) => String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;');
    const head = ['م', 'رقم الجلوس', 'الرقم السري', 'اسم التلميذ', 'الصف', 'الفصل', 'النوع', 'نوع اللجنة'];
    const th = head.map((h) => `<th style="border:1px solid #000;background:#e8e8e8">${esc(h)}</th>`).join('');
    const tr = list.map((s, i) => `<tr><td style="border:1px solid #000;text-align:center">${i + 1}</td><td style="border:1px solid #000;text-align:center">${esc(s.seatNumber || '')}</td><td style="border:1px solid #000;text-align:center">${esc(s.secretCode1 || s.secretCode2 || '')}</td><td style="border:1px solid #000">${esc(s.name)}</td><td style="border:1px solid #000;text-align:center">${esc(s.grade)}</td><td style="border:1px solid #000;text-align:center">${esc(s.className)}</td><td style="border:1px solid #000;text-align:center">${esc(s.gender || '')}</td><td style="border:1px solid #000;text-align:center">${esc((App.state.committees || []).reduce((acc, c) => acc || (c.id === s.committeeId ? committeeKindOf(c) : ''), ''))}</td></tr>`).join('');
    const html = `<html dir="rtl"><head><meta charset="utf-8"></head><body>
      <table cellspacing="0" cellpadding="4" style="font-family:Arial;font-size:10pt">
        <tr><td colspan="8" style="text-align:center;font-size:13pt;font-weight:bold">كشف لجنة ${esc(n)} — ${esc(plan.gender || '')}</td></tr>
        <tr><td colspan="8" style="text-align:center">${esc(st.schoolName || '')} — المخطط: أولى ${esc(plan.g1)} · ثانية ${esc(plan.g2)} · الإجمالي ${esc(plan.g1 + plan.g2)}</td></tr>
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
    App.bindSeatInputs();
    document.querySelectorAll('[data-kind-for]').forEach((sel) => {
      if (sel.dataset.boundKind === '1') return;
      sel.dataset.boundKind = '1';
      sel.addEventListener('change', async () => {
        if (!App.can('edit')) { UI.toast('غير مسموح لك بتعديل البيانات', 'bad'); App.render(); return; }
        const c = (App.state.committees || []).find((x) => x.id === sel.dataset.kindFor);
        if (!c) return;
        const before = committeeKindOf(c);
        const after = sel.value;
        if (before === after) return;
        await DB.put('committees', Object.assign({}, c, { kind: after, updatedAt: U.nowStamp() }));
        await App.reload();
        App.log('تعديل نوع لجنة', 'committees', c.id, 'لجنة ' + c.number, before || '—', after || '—');
        UI.toast('نوع لجنة ' + U.ar(c.number) + ': ' + (after || '—'), 'ok', 2400);
        App.render();
      });
    });
    const pick = document.getElementById('cmPick');
    if (pick && pick.dataset.boundPick !== '1') {
      pick.dataset.boundPick = '1';
      const paint = () => {
        const info = document.getElementById('cmPickInfo');
        if (!info) return;
        const c = (App.state.committees || []).find((x) => String(x.number) === String(pick.value));
        if (!c) { info.textContent = '—'; info.className = 'badge badge-mute'; return; }
        const n = committeeCount(c); const cap = capOf(c);
        const full = cap > 0 && n >= cap;
        info.textContent = 'العدد ' + U.ar(n) + ' / ' + U.ar(cap) + (full ? ' — مكتملة' : ' — باقي ' + U.ar(Math.max(0, cap - n)));
        info.className = 'badge ' + (full ? 'badge-ok' : 'badge-warn');
      };
      pick.addEventListener('change', paint);
      paint();
    }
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


  /* ------------ توزيع الطلاب على خطة اللجان (بمعاينة قبل التطبيق) ------------ */

  function gradeKeyOf(s) {
    const cls = (App.state.classes || []).find((c) => c.id === s.classId);
    const g = String(cls ? cls.grade : '');
    if (/أول/.test(g)) return 'g1';
    if (/ثاني|ثان/.test(g)) return 'g2';
    return '';
  }

  function genderKeyOf(s) {
    const g = String(s.gender || '');
    if (/ذكر|بنين|male/i.test(g)) return 'boy';
    if (/أنثى|انثى|بنات|female/i.test(g)) return 'girl';
    return '';
  }

  /* تبادل الفصول: ناخد واحد من كل فصل بالدور عشان مفيش فصل يتكدس في لجنة */
  function interleaveByClass(list) {
    const byClass = {};
    list.forEach((s) => {
      const k = s.classId || '?';
      (byClass[k] = byClass[k] || []).push(s);
    });
    Object.keys(byClass).forEach((k) => byClass[k].sort((a, b) => U.compareStudents ? U.compareStudents(a, b) : String(a.name).localeCompare(String(b.name), 'ar')));
    const keys = Object.keys(byClass);
    const out = [];
    let more = true;
    while (more) {
      more = false;
      keys.forEach((k) => {
        if (byClass[k].length) { out.push(byClass[k].shift()); more = true; }
      });
    }
    return out;
  }

  function computeDistribution() {
    const plan = committeePlan();
    const committees = (App.state.committees || []).slice();
    const byNumber = {};
    committees.forEach((c) => { byNumber[Number(c.number)] = c; });
    const students = (App.state.students || []).filter((s) => (s.status || 'مقيد') !== 'محوَّل خارجاً');
    const issues = [];
    const pool = { boy: { g1: [], g2: [] }, girl: { g1: [], g2: [] } };
    students.forEach((s) => {
      const gk = genderKeyOf(s);
      const pk = gradeKeyOf(s);
      if (!gk || !pk) { issues.push(s); return; }
      pool[gk][pk].push(s);
    });

    const result = {};
    plan.forEach((p) => { result[p.number] = { g1: [], g2: [] }; });
    let overflow = 0;

    ['boy', 'girl'].forEach((gk) => {
      const group = plan.filter((p) => (gk === 'boy' ? p.gender === 'بنين' : p.gender === 'بنات'));
      if (!group.length) return;
      const nums = group.map((p) => p.number);
      ['g1', 'g2'].forEach((pk) => {
        const left = {};
        group.forEach((p) => { left[p.number] = Math.max(0, Number(pk === 'g1' ? p.g1 : p.g2) || 0); });
        const list = interleaveByClass(pool[gk][pk].slice());
        let k = 0;
        list.forEach((st) => {
          let placed = null;
          for (let t = 0; t < nums.length; t++) {
            const n = nums[(k + t) % nums.length];
            if (left[n] > 0) { placed = n; k = (k + t + 1) % nums.length; break; }
          }
          if (placed == null) {
            placed = nums.slice().sort((a, b) => (result[a].g1.length + result[a].g2.length) - (result[b].g1.length + result[b].g2.length))[0];
            overflow++;
          } else {
            left[placed]--;
          }
          result[placed][pk].push(st);
        });
      });
    });

    /* ترتيب الجلوس: تناوب أولى/تانية جوه كل لجنة ثم أرقام الجلوس بالتسلسل */
    const start = Number((App.state.settings || {}).seatStart) || 1001;
    let seat = start;
    const assignments = [];
    const rows = plan.slice().sort((a, b) => a.number - b.number).map((p) => {
      const g1 = result[p.number].g1.slice();
      const g2 = result[p.number].g2.slice();
      const ordered = [];
      const n = Math.max(g1.length, g2.length);
      for (let i = 0; i < n; i++) {
        if (g1[i]) ordered.push(g1[i]);
        if (g2[i]) ordered.push(g2[i]);
      }
      ordered.forEach((st) => {
        assignments.push({ student: st, committeeNumber: p.number, seat: seat++ });
      });
      const classes = {};
      ordered.forEach((st) => {
        const cls = (App.state.classes || []).find((c) => c.id === st.classId);
        const key = cls ? cls.name : '—';
        classes[key] = (classes[key] || 0) + 1;
      });
      return {
        number: p.number,
        gender: p.gender,
        planG1: p.g1,
        planG2: p.g2,
        g1: g1.length,
        g2: g2.length,
        exists: !!byNumber[p.number],
        classes
      };
    });

    return {
      rows,
      assignments,
      issues,
      overflow,
      total: students.length,
      assigned: assignments.length,
      planTotal: plan.reduce((a, p) => a + p.g1 + p.g2, 0),
      startSeat: start,
      endSeat: seat - 1
    };
  }

  function planPreviewHtml(preview) {
    const rows = preview.rows.map((r) => {
      const planTotal = r.planG1 + r.planG2;
      const actual = r.g1 + r.g2;
      const d1 = r.g1 - r.planG1;
      const d2 = r.g2 - r.planG2;
      const part = (label, d) => (d === 0 ? '' : `${label} ${d > 0 ? '+' : '−'}${U.ar(Math.abs(d))}`);
      const parts = [part('أولى', d1), part('تانية', d2)].filter(Boolean).join(' · ');
      const state = !parts ? UI.badge('مطابق للخطة', 'ok') : UI.badge('فرق: ' + parts, 'warn');
      const clsList = Object.keys(r.classes).map((k) => `${U.esc(k)} (${U.ar(r.classes[k])})`).join(' · ');
      return `<tr>
        <td class="num">${U.ar(r.number)}</td>
        <td>${U.esc(r.gender)}</td>
        <td class="num">${U.ar(r.planG1)} → <b>${U.ar(r.g1)}</b></td>
        <td class="num">${U.ar(r.planG2)} → <b>${U.ar(r.g2)}</b></td>
        <td class="num"><b>${U.ar(actual)}</b> / ${U.ar(planTotal)}</td>
        <td>${state}</td>
        <td class="small muted">${clsList || '—'}</td>
      </tr>`;
    }).join('');

    const sumG1 = preview.rows.reduce((a, r) => a + r.g1, 0);
    const sumG2 = preview.rows.reduce((a, r) => a + r.g2, 0);
    const planG1Total = preview.rows.reduce((a, r) => a + r.planG1, 0);
    const planG2Total = preview.rows.reduce((a, r) => a + r.planG2, 0);
    const missing = preview.rows.filter((r) => !r.exists).map((r) => U.ar(r.number));
    const notes = [];
    if (preview.overflow) notes.push(`<div class="alert alert-warn">${U.ar(preview.overflow)} تلميذاً زيادة عن أعداد الخطة — اتوزعوا على اللجان اللي فيها مساحة.</div>`);
    if (preview.issues.length) notes.push(`<div class="alert alert-warn">${U.ar(preview.issues.length)} تلميذاً بدون جنس أو صف واضح ومش هيتوزعوا: ${preview.issues.slice(0, 6).map((s) => U.esc(s.name)).join('، ')}${preview.issues.length > 6 ? '…' : ''}</div>`);
    if (missing.length) notes.push(`<div class="alert alert-info">لجان مش موجودة في الشاشة وهتتعمل تلقائيًا عند التطبيق: ${missing.join('، ')}</div>`);

    return `
      <div class="table-wrap">
        <table class="tbl">
          <thead><tr>
            <th class="num">اللجنة</th><th>الجنس</th><th class="num">أولى (خطة → فعلي)</th>
            <th class="num">تانية (خطة → فعلي)</th><th class="num">المجموع</th><th>الحالة</th><th>الفصول</th>
          </tr></thead>
          <tbody>${rows}</tbody>
          <tfoot>
            <tr>
              <td colspan="2">الإجمالي الفعلي</td>
              <td class="num">${U.ar(sumG1)}</td>
              <td class="num">${U.ar(sumG2)}</td>
              <td class="num"><b>${U.ar(sumG1 + sumG2)}</b></td>
              <td colspan="2" class="small muted">أرقام الجلوس: من ${U.ar(preview.startSeat)} إلى ${U.ar(preview.endSeat)} — الترتيب تناوب أولى/تانية</td>
            </tr>
            <tr>
              <td colspan="2">حسب الخطة</td>
              <td class="num">${U.ar(planG1Total)}</td>
              <td class="num">${U.ar(planG2Total)}</td>
              <td class="num">${U.ar(planG1Total + planG2Total)}</td>
              <td colspan="2" class="small muted">${preview.total} تلميذاً مقيداً في البرنامج</td>
            </tr>
          </tfoot>
        </table>
      </div>
      ${notes.join('')}`;
  }

  Actions['plan-distribute'] = function () {
    if (!App.can('edit')) return UI.toast('غير مسموح لك بالتعديل', 'bad');
    const preview = computeDistribution();
    if (!preview.total) return UI.toast('مفيش تلاميذ مقيدين', 'warn');
    const m = UI.modal({
      title: 'معاينة توزيع اللجان',
      wide: true,
      body: `<div class="small muted" style="margin-bottom:8px">دي معاينة بس — مفيش أي حاجة بتتحفظ لحد ما تدوس «تطبيق التوزيع».</div>
        ${planPreviewHtml(preview)}`,
      footer: `<button class="btn btn-primary" data-apply type="button">تطبيق التوزيع</button>
               <button class="btn" data-cancel type="button">إلغاء</button>`
    });
    m.foot.querySelector('[data-cancel]').addEventListener('click', () => m.close());
    m.foot.querySelector('[data-apply]').addEventListener('click', async () => {
      m.close();
      await applyDistribution(preview);
    });
  };

  async function applyDistribution(preview) {
    await App.snapshot('قبل توزيع الطلاب على اللجان');
    const committees = (App.state.committees || []).slice();
    const byNumber = {};
    committees.forEach((c) => { byNumber[Number(c.number)] = c; });
    const created = [];
    preview.rows.forEach((r) => {
      if (!byNumber[r.number]) {
        const c = {
          id: U.uid('com'),
          number: r.number,
          location: 'لجنة ' + U.ar(r.number),
          capacity: r.g1 + r.g2,
          createdAt: new Date().toISOString()
        };
        committees.push(c);
        byNumber[r.number] = c;
        created.push(c);
      }
    });
    const changed = [];
    preview.assignments.forEach((a) => {
      const st = App.state.students.find((x) => x.id === a.student.id);
      const c = byNumber[a.committeeNumber];
      if (!st || !c) return;
      st.committeeId = c.id;
      st.seatNumber = a.seat;
      st.updatedAt = U.nowStamp();
      changed.push(st);
    });
    /* تحديث نطاق أرقام الجلوس لكل لجنة */
    preview.rows.forEach((r) => {
      const c = byNumber[r.number];
      const seats = preview.assignments.filter((a) => a.committeeNumber === r.number).map((a) => a.seat);
      if (c && seats.length) {
        c.fromSeat = Math.min.apply(null, seats);
        c.toSeat = Math.max.apply(null, seats);
        c.capacity = r.g1 + r.g2;
      }
    });
    await DB.bulkPut('committees', committees);
    await DB.bulkPut('students', changed);
    await App.reload();
    App.log('توزيع الطلاب على اللجان', 'committees', '', '', `${changed.length} تلميذاً على ${preview.rows.length} لجنة`, '');
    UI.toast(`اتوزّع ${U.ar(changed.length)} تلميذاً على ${U.ar(preview.rows.length)} لجنة`, 'ok', 4000);
    App.render();
  }

  App.committeePreviewHtml = planPreviewHtml;
  App.computeDistribution = computeDistribution;
})();
