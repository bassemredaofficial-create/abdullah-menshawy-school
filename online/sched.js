/* الجدول الامتحاني الرسمي — نموذج لكل صف (خانات الوزارة) */
(function () {
  const DAYS = ['السبت', 'الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة'];
  const PERIODS = ['صباحي', 'مسائي'];
  const TYPES = ['عام عربي', 'لغات'];
  const TERMS = ['الفصل الدراسي الأول', 'الفصل الدراسي الثاني'];

  const NOTE_DEFAULTS = [
    'يتم امتحان المواد التي لا تضاف للمجموع يوم الأحد الموافق ٢٠٢٧/١/٣ م لجميع المدارس عدا المدارس التي لا تعمل يوم الأحد فيكون الامتحان يوم السبت الموافق ٢٠٢٧/١/٢ م .',
    'يطبق القرار الوزاري ١٣٧ لسنة ٢٠٢٤ م ويعمل فيما لم يرد بشأنه نص في هذا القرار بمواد وأحكام القرار الوزاري رقم ٣١٣ لسنة ٢٠١١ والمعدل بالقرار الوزاري ٣٧٧ لسنة ٢٠١٧ م . والقرار الوزاري ٢٣١ لسنة ٢٠٢٥ م مع اعلان النتيجة لأولياء الأمور بالدرجات والتقديرات معا.',
    'يؤدى جميع الطلبة امتحان المستوى الرفيع لمدارس اللغات تحت اشراف المدرسة وقبل بدء الامتحان التحريري بوقت كافٍ ودون تعطيل لليوم الدراسي .',
    'يؤدى جميع الطلبة الامتحان العملي للمواد المختلفة كل فيما يخصه حسب التعليمات الواردة للمدارس من التوجيهات الفنية قبل الامتحان التحريري بوقت كافٍ ودون تعطيل اليوم الدراسي .',
    'تقويم مواد الأنشطة التربوية يكون عمليا قبل نهاية الفصل الدراسي بأسبوعين على الأقل .',
    'يعفى طلبة المنازل من أداء الامتحان العملي في مادتي العلوم والكمبيوتر وتكنولوجيا المعلومات والاتصال والأنشطة الصيفية وباقي الأنشطة التربوية الأخرى طبقا للقرار الوزاري ٣١٣ لسنه ٢٠١١ م .',
    'يخصص عشرون دقيقة من زمن إجابة اللغة العربية للإملاء .',
    'بالنسبة للطلاب ذوى الاحتياجات الخاصة (الدمج بأنواعه) تكون امتحاناتهم بنفس الجدول مع عدم مضاعفة الفترة الزمنية و يكون الامتحان متناسبا مع نوع الاعاقة حسب القرارات الوزارية والتعليمات المنظمة لذلك طبقا للقرار ٢٥٢ لسنة ٢٠١٧ م والقرار الوزاري ٢٧ لسنة ٢٠٢٣ م.'
  ];

  function st() { return App.state.settings || {}; }

  const STD_GRADES = ['الصف الأول الإعدادي', 'الصف الثاني الإعدادي', 'الصف الثالث الإعدادي'];

  function gradesList() {
    const out = [];
    const push = (v) => { const t = String(v == null ? '' : v).trim(); if (t && out.indexOf(t) < 0) out.push(t); };
    (st().grades || []).forEach(push);
    (App.state.classes || []).forEach((c) => push(c.grade));
    (App.state.students || []).forEach((s2) => { const c = (App.state.classes || []).find((x) => x.id === s2.classId); if (c) push(c.grade); });
    if (!out.length) STD_GRADES.forEach(push);
    return out;
  }

  const DEFAULT_SHEET_ID = 'sh-default';

  function newSheet(order, id) {
    return {
      id: id || U.uid('sh'),
      grade: gradesList()[0],
      type: TYPES[0],
      period: PERIODS[0],
      term: TERMS[0],
      year: st().academicYear || '٢٠٢٦/٢٠٢٧',
      notes: NOTE_DEFAULTS.slice(),
      order: order || 0
    };
  }

  /* الجدول الافتراضي ثابت الهوية — عشان صفوف الجدول القديمة تفضل ظاهرة */
  function defaultSheet() { return newSheet(0, DEFAULT_SHEET_ID); }

  function sheets() {
    const raw = st().scheduleSheets;
    const list = Array.isArray(raw) ? raw.filter((x) => x && typeof x === 'object').slice() : [];
    list.sort((a, b) => (a.order || 0) - (b.order || 0));
    if (!list.length) return [defaultSheet()];
    if (!list.some((x) => x.id === DEFAULT_SHEET_ID)) {
      const legacy = (App.state.schedule || []).filter((r) => !r.sheetId);
      if (legacy.length) list.push(defaultSheet());
    }
    return list;
  }

  async function saveSheets(list) {
    const s = st();
    s.scheduleSheets = list.map((x, i) => Object.assign({}, x, { order: i }));
    s.updatedAt = U.nowStamp();
    await DB.setMeta('settings', s);
  }

  function currentSheet() {
    const list = sheets();
    const id = st().scheduleSheetId;
    return list.find((x) => x.id === id) || list[0];
  }

  function rowsOf(sheet) {
    const all = App.state.schedule || [];
    const first = sheets()[0];
    const target = sheet && sheet.id ? sheet.id : (first && first.id);
    return all.filter((r) => (r.sheetId || (first && first.id) || DEFAULT_SHEET_ID) === target)
      .sort((a, b) => {
        const ao = (a.order == null ? null : a.order), bo = (b.order == null ? null : b.order);
        if (ao != null && bo != null && ao !== bo) return ao - bo;
        if (ao != null && bo == null) return -1;
        if (ao == null && bo != null) return 1;
        return (a.date || '').localeCompare(b.date || '') || (a.from || '').localeCompare(b.from || '');
      });
  }

  /* زمن الإجابة */
  function toMinutes(t) {
    const s = U.toLatin(String(t || '')).replace(/[^\d:]/g, '');
    const m = s.match(/^(\d{1,2}):(\d{2})$/);
    if (!m) return null;
    return Number(m[1]) * 60 + Number(m[2]);
  }

  function durationText(from, to) {
    const a = toMinutes(from), b = toMinutes(to);
    if (a == null || b == null || b <= a) return '';
    const m = b - a;
    const h = Math.floor(m / 60), mm = m % 60;
    let out = '';
    if (h === 1) out = 'ساعة';
    else if (h === 2) out = 'ساعتان';
    else if (h > 2) out = U.ar(h) + ' ساعات';
    if (mm) out += (out ? ' و' : '') + U.ar(mm) + ' دقيقة';
    return out;
  }

  function rowDuration(r) { return (r && r.duration) ? r.duration : durationText(r && r.from, r && r.to); }

  const COLS = [
    { key: 'day', label: 'اليوم والتاريخ', width: 24, align: 'center' },
    { key: 'subject', label: 'المادة', width: 28, align: 'right' },
    { key: 'from', label: 'من', width: 11, align: 'center' },
    { key: 'to', label: 'إلى', width: 11, align: 'center' },
    { key: 'duration', label: 'زمن الإجابة', width: 26, align: 'center' }
  ];

  function styleOf(sheet) {
    const base = {
      fontScale: 100, cols: COLS.map((c) => c.key), hidden: [],
      widths: {}, aligns: {}, borders: true, frame: true, signs: true,
      title: '', headerLines: [], timeSplit: true, logo: true, endorse: false
    };
    const stl = (sheet && sheet.style) ? sheet.style : {};
    return Object.assign(base, stl, {
      cols: (stl.cols && stl.cols.length) ? stl.cols : base.cols,
      hidden: stl.hidden || [],
      widths: stl.widths || {},
      aligns: stl.aligns || {},
      headerLines: stl.headerLines || []
    });
  }

  const EXTRA_DEFAULT_DATE = '2027-01-03';

  function extraRows(sheet) {
    const list = (sheet && Array.isArray(sheet.extra)) ? sheet.extra.slice() : [];
    return list.map((x, i) => Object.assign({ order: i }, x)).sort((a, b) => (a.order || 0) - (b.order || 0));
  }

  function visibleCols(style) {
    return style.cols.filter((k) => style.hidden.indexOf(k) < 0);
  }

  /* ---------------- الشاشة ---------------- */
  Screens.schedule = function () {
    const list = sheets();
    const sheet = currentSheet();
    const rows = rowsOf(sheet);
    const subjects = (App.state.subjects || []).filter((s) => s.active);
    const dayOf = (r) => r.day || (r.date ? DAYS[(new Date(r.date + 'T00:00:00').getDay() + 1) % 7] : '');

    const sheetTabs = list.map((s) => `<button class="btn btn-sm ${s.id === sheet.id ? 'btn-primary' : ''}" data-action="sch-pick" data-id="${s.id}">${U.esc(s.grade)} — ${U.esc(s.period)}</button>`).join(' ');

    const body = rows.map((r, i) => {
      const s = subjects.find((x) => x.id === r.subjectId) || (App.state.subjects || []).find((x) => x.id === r.subjectId);
      return `<tr>
        <td class="num">${U.esc(dayOf(r))} ${r.date ? ' — ' + U.fmtDateShort(r.date) : ''}</td>
        <td>${U.esc(s ? s.name : '—')}</td>
        <td class="num">${U.esc(r.from || '')} — ${U.esc(r.to || '')}</td>
        <td class="num">${U.esc(rowDuration(r)) || '—'}</td>
        <td class="num" style="white-space:nowrap">
          <button class="btn btn-sm" data-action="sch-row-up" data-id="${r.id}" title="لأعلى">↑</button>
          <button class="btn btn-sm" data-action="sch-row-down" data-id="${r.id}" title="لأسفل">↓</button>
          <button class="btn btn-sm" data-action="schedule-edit" data-id="${r.id}">تعديل</button>
          <button class="btn btn-sm btn-danger" data-action="schedule-del" data-id="${r.id}">حذف</button>
        </td>
      </tr>`;
    }).join('');

    return `
    <div class="card">
      <div class="card-head">
        <div><h3>الجدول الامتحاني</h3><div class="sub">نموذج رسمي لكل صف على حدة — يظهر في كروت الجلوس وفي الطباعة</div></div>
        <div class="row" style="gap:6px;flex-wrap:wrap">
          <button class="btn btn-sm" data-action="sch-add-sheet">+ جدول لصف تاني</button>
          <button class="btn btn-sm" data-action="sch-copy-sheet">انسخ من صف تاني</button>
          <button class="btn btn-sm btn-danger" data-action="sch-del-sheet">حذف الجدول</button>
          <button class="btn btn-sm" data-action="sch-style">تنسيق الجدول</button>
          <button class="btn btn-sm" data-action="sch-reset">إرجاع للنموذج الرسمي</button>
          <button class="btn btn-sm" data-action="sch-print">طباعة الجدول</button>
        </div>
      </div>
      <div class="card-body">
        <div class="row" style="gap:6px;flex-wrap:wrap;margin-bottom:10px">${sheetTabs}</div>
        <div class="grid-2">
          ${UI.field('الصف', `<select id="schGrade">${UI.options(gradesList().map((g) => ({ value: g, label: g })), sheet.grade)}</select>`)}
          ${UI.field('النوع', `<select id="schType">${UI.options(TYPES.map((g) => ({ value: g, label: g })), sheet.type)}</select>`)}
          ${UI.field('الفترة', `<select id="schPeriod">${UI.options(PERIODS.map((g) => ({ value: g, label: g })), sheet.period)}</select>`)}
          ${UI.field('الفصل الدراسي', `<select id="schTerm">${UI.options(TERMS.map((g) => ({ value: g, label: g })), sheet.term)}</select>`)}
          ${UI.field('العام الدراسي', `<input id="schYear" value="${U.esc(sheet.year || '')}">`)}
          <div style="display:flex;align-items:flex-end"><button class="btn btn-primary" data-action="sch-save-head">حفظ بيانات الجدول</button></div>
        </div>
      </div>
    </div>

    <div class="card">
      <div class="card-head">
        <div><h3>امتحان المواد التي لا تضاف للمجموع</h3><div class="sub">جدول منفصل فوق الجدول الأساسي — ما يطبعش لو فاضي</div></div>
        <button class="btn btn-primary" data-action="sch-extra-add">إضافة مادة</button>
      </div>
      <div class="card-body tight">
        ${(() => {
          const ex = extraRows(sheet);
          if (!ex.length) return UI.emptyState('مفيش مواد غير مضافة', 'ضيف المواد اللي امتحانها خارج المجموع (زي الدين والأنشطة)');
          const rowsHtml = ex.map((x) => `<tr>
            <td class="num">${U.esc(x.day || '')}${x.date ? ' — ' + U.fmtDateShort(x.date) : ''}</td>
            <td>${U.esc(x.subject || '—')}</td>
            <td class="num">${U.esc(x.from || '')} — ${U.esc(x.to || '')}</td>
            <td class="num" style="white-space:nowrap">
              <button class="btn btn-sm" data-action="sch-extra-up" data-id="${U.esc(x.id)}">↑</button>
              <button class="btn btn-sm" data-action="sch-extra-down" data-id="${U.esc(x.id)}">↓</button>
              <button class="btn btn-sm" data-action="sch-extra-edit" data-id="${U.esc(x.id)}">تعديل</button>
              <button class="btn btn-sm btn-danger" data-action="sch-extra-del" data-id="${U.esc(x.id)}">حذف</button>
            </td>
          </tr>`).join('');
          return `<table class="tbl"><thead><tr><th>اليوم والتاريخ</th><th>المادة</th><th class="num">الوقت (من / إلى)</th><th class="num">أدوات</th></tr></thead><tbody>${rowsHtml}</tbody></table>`;
        })()}
      </div>
    </div>

    <div class="card">
      <div class="card-head">
        <div><h3>مواد الجدول</h3><div class="sub">${U.esc(sheet.grade)} — ${U.esc(sheet.period)} — ${U.esc(sheet.term)}</div></div>
        <button class="btn btn-primary" data-action="schedule-add">إضافة مادة للجدول</button>
      </div>
      <div class="card-body tight">
        ${rows.length ? `<table class="tbl">
          <thead><tr><th>اليوم والتاريخ</th><th>المادة</th><th class="num">الوقت (من / إلى)</th><th class="num">زمن الإجابة</th><th class="num">أدوات</th></tr></thead>
          <tbody>${body}</tbody></table>` : UI.emptyState('الجدول فارغ', 'أضف مواعيد المواد لهذا الصف')}
      </div>
    </div>

    <div class="card">
      <div class="card-head"><div><h3>ملاحظات تحت الجدول</h3><div class="sub">تظهر في الطباعة بنفس مكانها في النموذج الرسمي</div></div>
        <button class="btn" data-action="sch-save-notes">حفظ الملاحظات</button>
      </div>
      <div class="card-body">
        <textarea id="schNotes" rows="10" style="width:100%">${U.esc((sheet.notes || []).join('\n'))}</textarea>
        <div class="small muted" style="margin-top:6px">كل سطر = ملاحظة مرقّمة في الطباعة. امسح أي ملاحظة عايز تشيلها.</div>
      </div>
    </div>`;
  };

  /* ---------------- النماذج ---------------- */
  function rowForm(r) {
    const subjects = (App.state.subjects || []).filter((s) => s.active);
    if (!subjects.length) return UI.toast('أضف المواد أولاً', 'warn');
    const v = r || { day: DAYS[0], date: '', subjectId: subjects[0].id, from: '٨:٠٠', to: '١٠:٠٠', duration: '' };
    const m = UI.modal({
      title: r ? 'تعديل موعد' : 'إضافة موعد',
      narrow: true,
      body: `
        <div class="grid-2">
          ${UI.field('اليوم', `<select id="scDay">${UI.options(DAYS, v.day)}</select>`)}
          ${UI.field('التاريخ', `<input id="scDate" type="date" value="${U.esc(v.date || '')}">`)}
        </div>
        ${UI.field('المادة', `<select id="scSub">${UI.options(subjects.map((s) => ({ value: s.id, label: s.name })), v.subjectId)}</select>`)}
        <div class="grid-2">
          ${UI.field('من', `<input id="scFrom" value="${U.esc(v.from || '')}">`)}
          ${UI.field('إلى', `<input id="scTo" value="${U.esc(v.to || '')}">`)}
        </div>
        ${UI.field('زمن الإجابة', `<input id="scDur" value="${U.esc(rowDuration(v))}" placeholder="يتحسب تلقائي من من/إلى">`)}
        <div class="small muted">لو سبت الخانة زي ما هي هيتحسب تلقائي. عدّلها لو عايز نص تاني.</div>`,
      footer: `<button class="btn btn-primary" data-save>حفظ</button><button class="btn" data-cancel>إلغاء</button>`
    });
    const fromEl = m.body.querySelector('#scFrom'), toEl = m.body.querySelector('#scTo'), durEl = m.body.querySelector('#scDur');
    const recalc = () => { const t = durationText(fromEl.value.trim(), toEl.value.trim()); if (t) durEl.value = t; };
    fromEl.addEventListener('blur', recalc);
    toEl.addEventListener('blur', recalc);
    m.foot.querySelector('[data-cancel]').addEventListener('click', () => m.close());
    m.foot.querySelector('[data-save]').addEventListener('click', async () => {
      const sheet = currentSheet();
      const auto = durationText(fromEl.value.trim(), toEl.value.trim());
      const typed = durEl.value.trim();
      const obj = {
        id: r ? r.id : U.uid('sch'),
        sheetId: sheet.id,
        day: m.body.querySelector('#scDay').value,
        date: m.body.querySelector('#scDate').value,
        subjectId: m.body.querySelector('#scSub').value,
        from: fromEl.value.trim(),
        to: toEl.value.trim(),
        duration: (typed && typed !== auto) ? typed : '',
        updatedAt: U.nowStamp()
      };
      await DB.put('schedule', obj);
      await App.reload();
      App.log(r ? 'تعديل الجدول' : 'إضافة موعد امتحان', 'schedule', obj.id, obj.day, '', '');
      m.close();
      App.render();
      UI.toast('اتحفظ الموعد', 'ok');
    });
  }

  Actions['schedule-add'] = () => { if (!App.can('edit')) return UI.toast('غير مسموح لك بالتعديل', 'bad'); rowForm(null); };
  Actions['schedule-edit'] = (el) => {
    if (!App.can('edit')) return UI.toast('غير مسموح لك بالتعديل', 'bad');
    const r = (App.state.schedule || []).find((x) => x.id === el.dataset.id);
    if (r) rowForm(r);
  };
  Actions['schedule-del'] = async (el) => {
    if (!App.can('edit')) return UI.toast('غير مسموح لك بالتعديل', 'bad');
    const r = (App.state.schedule || []).find((x) => x.id === el.dataset.id);
    if (!r) return;
    const ok = await UI.confirm({ title: 'حذف موعد', message: 'حذف هذا الموعد من الجدول؟', danger: true, okText: 'حذف' });
    if (!ok) return;
    await App.softDelete('schedule', r.id);
    await App.reload();
    App.render();
  };

  Actions['sch-pick'] = async (el) => {
    const s = st();
    s.scheduleSheetId = el.dataset.id;
    await DB.setMeta('settings', s);
    App.render();
  };

  Actions['sch-add-sheet'] = async () => {
    if (!App.can('edit')) return UI.toast('غير مسموح لك بالتعديل', 'bad');
    const list = sheets();
    const sh = newSheet(list.length);
    await saveSheets(list.concat([sh]));
    const s = st();
    s.scheduleSheetId = sh.id;
    await DB.setMeta('settings', s);
    await App.reload();
    App.render();
    UI.toast('اتضاف جدول جديد — عدّل بياناته', 'ok');
  };

  Actions['sch-save-head'] = async () => {
    if (!App.can('edit')) return UI.toast('غير مسموح لك بالتعديل', 'bad');
    const list = sheets();
    const cur = currentSheet();
    const next = list.map((x) => x.id === cur.id ? Object.assign({}, x, {
      grade: document.getElementById('schGrade').value,
      type: document.getElementById('schType').value,
      period: document.getElementById('schPeriod').value,
      term: document.getElementById('schTerm').value,
      year: document.getElementById('schYear').value.trim()
    }) : x);
    await saveSheets(next);
    await App.reload();
    App.render();
    UI.toast('اتحفظت بيانات الجدول', 'ok');
  };

  Actions['sch-save-notes'] = async () => {
    if (!App.can('edit')) return UI.toast('غير مسموح لك بالتعديل', 'bad');
    const text = document.getElementById('schNotes').value;
    const notes = text.split('\n').map((x) => x.trim()).filter(Boolean);
    const list = sheets();
    const cur = currentSheet();
    await saveSheets(list.map((x) => x.id === cur.id ? Object.assign({}, x, { notes }) : x));
    await App.reload();
    App.render();
    UI.toast('اتحفظت الملاحظات', 'ok');
  };

  Actions['sch-copy-sheet'] = async () => {
    if (!App.can('edit')) return UI.toast('غير مسموح لك بالتعديل', 'bad');
    const list = sheets();
    const cur = currentSheet();
    const others = list.filter((x) => x.id !== cur.id);
    if (!others.length) return UI.toast('مفيش جدول تاني تنسخ منه', 'warn');
    const m = UI.modal({
      title: 'انسخ من جدول صف تاني',
      narrow: true,
      body: `${UI.field('انسخ من', `<select id="cpFrom">${UI.options(others.map((x) => ({ value: x.id, label: x.grade + ' — ' + x.period })), others[0].id)}</select>`)}
        <div class="small muted">هيتم نسخ المواد والتواريخ والملاحظات إلى الجدول الحالي (${U.esc(cur.grade)} — ${U.esc(cur.period)}). المواد اللي موجودة عندك هتتستبدل.</div>`,
      footer: `<button class="btn btn-primary" data-ok>انسخ</button><button class="btn" data-cancel>إلغاء</button>`
    });
    m.foot.querySelector('[data-cancel]').addEventListener('click', () => m.close());
    m.foot.querySelector('[data-ok]').addEventListener('click', async () => {
      const srcId = m.body.querySelector('#cpFrom').value;
      const src = list.find((x) => x.id === srcId);
      const srcRows = rowsOf(src);
      for (const r of rowsOf(cur)) await App.softDelete('schedule', r.id);
      for (const r of srcRows) {
        await DB.put('schedule', Object.assign({}, r, { id: U.uid('sch'), sheetId: cur.id, updatedAt: U.nowStamp() }));
      }
      await saveSheets(list.map((x) => x.id === cur.id ? Object.assign({}, x, { notes: (src.notes || []).slice() }) : x));
      await App.reload();
      m.close();
      App.render();
      UI.toast('اتنسخ الجدول', 'ok');
    });
  };

  async function saveSheetPatch(patch) {
    const list = sheets();
    const cur = currentSheet();
    await saveSheets(list.map((x) => x.id === cur.id ? Object.assign({}, x, patch) : x));
    await App.reload();
    App.render();
  }

  Actions['sch-row-up'] = async (el) => {
    if (!App.can('edit')) return UI.toast('غير مسموح لك بالتعديل', 'bad');
    const rows = rowsOf(currentSheet());
    const i = rows.findIndex((r) => r.id === el.dataset.id);
    if (i <= 0) return;
    const list = rows.slice();
    const tmp = list[i - 1]; list[i - 1] = list[i]; list[i] = tmp;
    for (let k = 0; k < list.length; k += 1) { list[k].order = k; await DB.put('schedule', list[k]); }
    await App.reload();
    App.render();
  };

  Actions['sch-row-down'] = async (el) => {
    if (!App.can('edit')) return UI.toast('غير مسموح لك بالتعديل', 'bad');
    const rows = rowsOf(currentSheet());
    const i = rows.findIndex((r) => r.id === el.dataset.id);
    if (i < 0 || i >= rows.length - 1) return;
    const list = rows.slice();
    const tmp = list[i + 1]; list[i + 1] = list[i]; list[i] = tmp;
    for (let k = 0; k < list.length; k += 1) { list[k].order = k; await DB.put('schedule', list[k]); }
    await App.reload();
    App.render();
  };

  Actions['sch-style'] = () => {
    if (!App.can('edit')) return UI.toast('غير مسموح لك بالتعديل', 'bad');
    const sheet = currentSheet();
    const style = styleOf(sheet);
    const colRows = COLS.map((c, i) => `<tr>
      <td>${U.esc(c.label)}</td>
      <td style="text-align:center"><input type="checkbox" class="sty-show" data-k="${c.key}" ${style.hidden.indexOf(c.key) < 0 ? 'checked' : ''}></td>
      <td style="text-align:center"><input class="sty-w" data-k="${c.key}" type="number" min="5" max="60" value="${style.widths[c.key] || c.width}" style="width:64px"></td>
      <td style="text-align:center"><select class="sty-a" data-k="${c.key}">
        ${['right', 'center', 'left'].map((a) => `<option value="${a}" ${((style.aligns[c.key] || c.align) === a) ? 'selected' : ''}>${a === 'right' ? 'يمين' : (a === 'center' ? 'وسط' : 'شمال')}</option>`).join('')}
      </select></td>
      <td style="text-align:center;white-space:nowrap">
        <button class="btn btn-sm" type="button" data-mv="${c.key}:-1">↑</button>
        <button class="btn btn-sm" type="button" data-mv="${c.key}:1">↓</button>
      </td>
    </tr>`).join('');
    const tpls = (st().scheduleTemplates || []);
    const m = UI.modal({
      title: 'تنسيق الجدول — ' + sheet.grade + ' (' + sheet.period + ')',
      wide: true,
      body: `
        <div class="grid-2">
          ${UI.field('حجم الخط %', `<input id="styFont" type="number" min="60" max="160" step="5" value="${style.fontScale}">`)}
          ${UI.field('عنوان الجدول (اتركه فاضي للنص الرسمي)', `<input id="styTitle" value="${U.esc(style.title || '')}">`)}
        </div>
        <div class="row" style="gap:14px;margin:6px 0 10px;flex-wrap:wrap">
          <label class="row" style="gap:6px"><input type="checkbox" id="styBorders" ${style.borders ? 'checked' : ''}> خطوط الجدول</label>
          <label class="row" style="gap:6px"><input type="checkbox" id="styFrame" ${style.frame ? 'checked' : ''}> إطار الصفحة</label>
          <label class="row" style="gap:6px"><input type="checkbox" id="stySigns" ${style.signs ? 'checked' : ''}> التوقيعات</label>
          <label class="row" style="gap:6px"><input type="checkbox" id="styLogo" ${style.logo ? 'checked' : ''}> شعار المدرسة في الترويسة</label>
          <label class="row" style="gap:6px"><input type="checkbox" id="styEndorse" ${style.endorse ? 'checked' : ''}> سطر «يعتمد، مدير المديرية»</label>
          <label class="row" style="gap:6px"><input type="checkbox" id="stySplit" ${style.timeSplit !== false ? 'checked' : ''}> فصل عمود الوقت (من / إلى)</label>
        </div>
        ${UI.field('ترويسة الصفحة (كل سطر لوحده — اتركها فاضية للترويسة الافتراضية)', `<textarea id="styHead" rows="4" style="width:100%">${U.esc((style.headerLines || []).join('\n'))}</textarea>`)}
        <table class="tbl" style="margin-top:8px">
          <thead><tr><th>العمود</th><th>ظاهر</th><th>العرض %</th><th>المحاذاة</th><th>ترتيب</th></tr></thead>
          <tbody>${colRows}</tbody>
        </table>
        <div class="row" style="gap:8px;margin-top:10px;flex-wrap:wrap">
          <button class="btn" type="button" data-tpl-save>حفظ الشكل كقالب</button>
          ${tpls.length ? `<select id="styTpl" style="max-width:220px">${tpls.map((t, i) => `<option value="${i}">${U.esc(t.name)}</option>`).join('')}</select><button class="btn" type="button" data-tpl-apply>تطبيق قالب</button>` : ''}
        </div>`,
      footer: `<button class="btn btn-primary" data-save>حفظ التنسيق</button><button class="btn" data-cancel>إلغاء</button>`
    });
    const readStyle = () => {
      const hidden = [];
      [...m.body.querySelectorAll('.sty-show')].forEach((x) => { if (!x.checked) hidden.push(x.dataset.k); });
      const widths = {}, aligns = {};
      [...m.body.querySelectorAll('.sty-w')].forEach((x) => { widths[x.dataset.k] = Number(x.value) || 15; });
      [...m.body.querySelectorAll('.sty-a')].forEach((x) => { aligns[x.dataset.k] = x.value; });
      const headLines = m.body.querySelector('#styHead').value.split('\n').map((x) => x.trim()).filter(Boolean);
      return {
        fontScale: Number(m.body.querySelector('#styFont').value) || 100,
        title: m.body.querySelector('#styTitle').value.trim(),
        borders: m.body.querySelector('#styBorders').checked,
        frame: m.body.querySelector('#styFrame').checked,
        signs: m.body.querySelector('#stySigns').checked,
        logo: m.body.querySelector('#styLogo').checked,
        endorse: m.body.querySelector('#styEndorse').checked,
        timeSplit: m.body.querySelector('#stySplit').checked,
        headerLines: headLines, hidden, widths, aligns,
        cols: (style.cols || COLS.map((c) => c.key)).slice()
      };
    };
    [...m.body.querySelectorAll('[data-mv]')].forEach((btn) => btn.addEventListener('click', () => {
      const parts = btn.dataset.mv.split(':');
      const k = parts[0], dir = Number(parts[1]);
      const cur = style.cols.slice();
      const i = cur.indexOf(k), j = i + dir;
      if (i < 0 || j < 0 || j >= cur.length) return;
      const tmp = cur[i]; cur[i] = cur[j]; cur[j] = tmp;
      style.cols = cur;
      m.body.querySelectorAll('[data-mv]').forEach(() => {});
      UI.toast('اتغير ترتيب الأعمدة — احفظ', 'ok');
    }));
    m.foot.querySelector('[data-cancel]').addEventListener('click', () => m.close());
    m.foot.querySelector('[data-save]').addEventListener('click', async () => {
      const stl = readStyle();
      await saveSheetPatch({ style: stl });
      m.close();
      UI.toast('اتحفظ التنسيق', 'ok');
    });
    const tplSave = m.body.querySelector('[data-tpl-save]');
    if (tplSave) tplSave.addEventListener('click', async () => {
      const name = prompt('اسم القالب؟', 'قالبي');
      if (!name) return;
      const s2 = st();
      s2.scheduleTemplates = (s2.scheduleTemplates || []).concat([{ name, style: readStyle() }]);
      await DB.setMeta('settings', s2);
      await App.reload();
      UI.toast('اتحفظ القالب', 'ok');
    });
    const tplApply = m.body.querySelector('[data-tpl-apply]');
    if (tplApply) tplApply.addEventListener('click', async () => {
      const idx = Number(m.body.querySelector('#styTpl').value || 0);
      const tpl = (st().scheduleTemplates || [])[idx];
      if (!tpl) return;
      await saveSheetPatch({ style: tpl.style });
      m.close();
      UI.toast('اتطبق القالب', 'ok');
    });
  };

  async function saveExtra(list) {
    const sheet = currentSheet();
    const next = list.map((x, i) => Object.assign({}, x, { order: i }));
    await saveSheetPatch({ extra: next });
  }

  function extraForm(item) {
    const v = item || { day: 'الأحد', date: EXTRA_DEFAULT_DATE, subject: '', from: '٨:٠٠', to: '١٠:٠٠' };
    const subs = (App.state.subjects || []).map((x) => x.name);
    const m = UI.modal({
      title: item ? 'تعديل مادة غير مضافة' : 'إضافة مادة غير مضافة',
      narrow: true,
      body: `
        <div class="grid-2">
          ${UI.field('اليوم', `<select id="exDay">${UI.options(DAYS.map((d) => ({ value: d, label: d })), v.day)}</select>`)}
          ${UI.field('التاريخ', `<input id="exDate" type="date" value="${U.esc(v.date || '')}">`)}
        </div>
        ${UI.field('المادة', `<input id="exSub" value="${U.esc(v.subject || '')}" list="exSubs" placeholder="مثال: التربية الدينية">
          <datalist id="exSubs">${subs.map((n) => `<option value="${U.esc(n)}"></option>`).join('')}</datalist>`)}
        <div class="grid-2">
          ${UI.field('من', `<input id="exFrom" value="${U.esc(v.from || '')}">`)}
          ${UI.field('إلى', `<input id="exTo" value="${U.esc(v.to || '')}">`)}
        </div>`,
      footer: `<button class="btn btn-primary" data-save>حفظ</button><button class="btn" data-cancel>إلغاء</button>`
    });
    m.foot.querySelector('[data-cancel]').addEventListener('click', () => m.close());
    m.foot.querySelector('[data-save]').addEventListener('click', async () => {
      const subject = m.body.querySelector('#exSub').value.trim();
      if (!subject) return UI.toast('اكتب اسم المادة', 'warn');
      const rec = {
        id: (item && item.id) || U.uid('ex'),
        day: m.body.querySelector('#exDay').value,
        date: m.body.querySelector('#exDate').value,
        subject,
        from: m.body.querySelector('#exFrom').value.trim(),
        to: m.body.querySelector('#exTo').value.trim()
      };
      const list = extraRows(currentSheet()).filter((x) => x.id !== rec.id).concat([rec]);
      await saveExtra(list);
      m.close();
      UI.toast('اتحفظت المادة', 'ok');
    });
  }

  Actions['sch-extra-add'] = () => { if (!App.can('edit')) return UI.toast('غير مسموح لك بالتعديل', 'bad'); extraForm(null); };
  Actions['sch-extra-edit'] = (el) => {
    if (!App.can('edit')) return UI.toast('غير مسموح لك بالتعديل', 'bad');
    const it = extraRows(currentSheet()).find((x) => x.id === el.dataset.id);
    if (it) extraForm(it);
  };
  Actions['sch-extra-del'] = async (el) => {
    if (!App.can('edit')) return UI.toast('غير مسموح لك بالتعديل', 'bad');
    const it = extraRows(currentSheet()).find((x) => x.id === el.dataset.id);
    if (!it) return;
    const ok = await UI.confirm({ title: 'حذف مادة', message: 'حذف «' + (it.subject || 'المادة') + '» من قسم المواد غير المضافة؟', danger: true, okText: 'حذف' });
    if (!ok) return;
    await saveExtra(extraRows(currentSheet()).filter((x) => x.id !== it.id));
    UI.toast('اتحذفت', 'ok');
  };
  Actions['sch-extra-up'] = async (el) => {
    const list = extraRows(currentSheet());
    const i = list.findIndex((x) => x.id === el.dataset.id);
    if (i <= 0) return;
    const t = list[i - 1]; list[i - 1] = list[i]; list[i] = t;
    await saveExtra(list);
  };
  Actions['sch-extra-down'] = async (el) => {
    const list = extraRows(currentSheet());
    const i = list.findIndex((x) => x.id === el.dataset.id);
    if (i < 0 || i >= list.length - 1) return;
    const t = list[i + 1]; list[i + 1] = list[i]; list[i] = t;
    await saveExtra(list);
  };

  Actions['sch-del-sheet'] = async () => {
    if (!App.can('edit')) return UI.toast('غير مسموح لك بالتعديل', 'bad');
    const cur = currentSheet();
    const list = sheets();
    const rows = rowsOf(cur);
    const ok = await UI.confirm({
      title: 'حذف الجدول',
      message: 'هيتحذف جدول «' + cur.grade + ' — ' + cur.period + '» ومعاه ' + U.ar(rows.length) + ' مادة. مش هينفع نرجّعهم. تحب تكمل؟',
      danger: true, okText: 'احذف'
    });
    if (!ok) return;
    for (const r of rows) await App.softDelete('schedule', r.id);
    const rest = list.filter((x) => x.id !== cur.id);
    await saveSheets(rest);
    const s2 = st();
    s2.scheduleSheetId = rest.length ? rest[0].id : '';
    await DB.setMeta('settings', s2);
    await App.reload();
    App.render();
    UI.toast('اتحذف الجدول', 'ok');
  };

  Actions['sch-reset'] = async () => {
    if (!App.can('edit')) return UI.toast('غير مسموح لك بالتعديل', 'bad');
    const ok = await UI.confirm({ title: 'إرجاع للنموذج الرسمي', message: 'هيرجع شكل الجدول للقالب الرسمي (الخطوط والأعمدة والعنوان). البيانات والملاحظات مش هتتغير.', danger: false, okText: 'إرجاع' });
    if (!ok) return;
    await saveSheetPatch({ style: {} });
    UI.toast('رجع للنموذج الرسمي', 'ok');
  };

  Actions['sch-print'] = () => {
    const sheet = currentSheet();
    const rows = rowsOf(sheet);
    if (!rows.length) return UI.toast('الجدول فاضي — ضيف مادة واحدة على الأقل قبل الطباعة', 'warn', 5000);
    const pageFn = (typeof Print !== 'undefined' && typeof Print.scheduleSheetPage === 'function') ? Print.scheduleSheetPage : scheduleSheetHtml;
    if (typeof Print === 'undefined' || typeof Print.open !== 'function') {
      return UI.toast('تعذّر فتح الطباعة — اعمل تحديث للصفحة (F5) وجرب تاني', 'bad', 6000);
    }
    try {
      Print.open(pageFn(sheet, rows.map((r) => {
      const s = (App.state.subjects || []).find((x) => x.id === r.subjectId);
        return { day: r.day || '', date: r.date || '', subject: s ? s.name : '', from: r.from || '', to: r.to || '', duration: rowDuration(r) };
      })));
    } catch (e) {
      UI.toast('تعذّر تجهيز الطباعة: ' + (e && e.message ? e.message : 'خطأ غير معروف'), 'bad', 7000);
    }
  };

  App.scheduleSheets = { list: sheets, current: currentSheet, rowsOf, durationText, rowDuration, NOTE_DEFAULTS };

  /* ---------------- صفحة الطباعة الرسمية ---------------- */
  function scheduleSheetHtml(sheet, rows, opts) {
    const o = opts || {};
    const s = st();
    const style = styleOf(sheet);
    const gov = s.governorate || 'الغربية';
    const dir = s.directorate || 'مديرية التربية والتعليم';
    const admRaw = (s.administration || 'شرق المحلة الكبرى').trim();
    const adm = /^إدارة/.test(admRaw) ? admRaw : ('إدارة ' + admRaw);
    const schoolName = (s.schoolName || '').trim();
    const lines = (style.headerLines && style.headerLines.length) ? style.headerLines
      : ['محافظة ' + gov, dir, adm].concat(schoolName ? [schoolName] : []).concat(['إدارة شئون الطلبة والامتحانات']);
    const typePart = (sheet.type === 'لغات') ? ' ( لغات )' : ' ( عربي - لغات )';
    const title = style.title && style.title.trim() ? style.title.trim()
      : ('أولًا: - جدول امتحان ' + sheet.grade + ' العام' + typePart);
    const sub = '(' + sheet.period + ')';
    const line = sheet.term + ' للعام الدراسي ' + U.toLatin(sheet.year || '') + ' م.';
    const fs = Math.max(60, Math.min(160, Number(style.fontScale) || 100)) / 100;
    /* إعداد الطباعة: الأوقات بتظهر بس لو المستخدم فعّلها من إعدادات الطباعة */
    const wantTimes = !(typeof Print !== 'undefined' && typeof Print.showTimes === 'function' && !Print.showTimes());
    const cols = visibleCols(style).filter((k) => wantTimes || (k !== 'from' && k !== 'to' && k !== 'duration'));
    const labelOf = (k) => (COLS.find((c) => c.key === k) || {}).label || k;
    const widthOf = (k) => (style.widths && style.widths[k]) ? style.widths[k] : ((COLS.find((c) => c.key === k) || {}).width || 15);
    const alignOf = (k) => (style.aligns && style.aligns[k]) ? style.aligns[k] : ((COLS.find((c) => c.key === k) || {}).align || 'center');
    const cell = (k, r) => {
      if (k === 'day') return U.esc(r.day) + (r.date ? ' — ' + U.fmtDateShort(r.date) : '');
      if (k === 'subject') return U.esc(r.subject);
      if (k === 'from') return U.esc(r.from);
      if (k === 'to') return U.esc(r.to);
      if (k === 'duration') return U.esc(r.duration || '');
      return '';
    };
    const splitTime = style.timeSplit !== false && cols.indexOf('from') >= 0 && cols.indexOf('to') >= 0;
    const headTop = [];
    const headSecond = [];
    let i = 0;
    while (i < cols.length) {
      const k = cols[i];
      if (splitTime && k === 'from') {
        headTop.push(`<th colspan="2" style="width:${(Number(widthOf('from')) + Number(widthOf('to')))}%">الوقت</th>`);
        headSecond.push(`<th style="width:${widthOf('from')}%">من</th><th style="width:${widthOf('to')}%">إلى</th>`);
        i += 2;
        continue;
      }
      headTop.push(`<th rowspan="2" style="width:${widthOf(k)}%">${U.esc(labelOf(k))}</th>`);
      i += 1;
    }
    const body = rows.map((r) => '<tr>' + cols.map((k) => `<td style="text-align:${alignOf(k)};white-space:nowrap">${cell(k, r)}</td>`).join('') + '</tr>').join('');
    const noteList = (sheet.notes && sheet.notes.length) ? sheet.notes : NOTE_DEFAULTS;
    const notes = noteList.map((n, idx) => `<div class="sc-note"><b>${U.ar(idx + 1)})</b> ${U.esc(n)}</div>`).join('');
    const borderCss = style.borders ? 'border:1px solid #000;' : 'border:0;';
    const style2 = `<style>
.sched-frame{${style.frame ? 'border:2px dotted #333;' : ''}padding:10mm 8mm;font-family:'Cairo',Arial,sans-serif;color:#111;font-size:${(11 * fs).toFixed(1)}pt}
.sched-gov{text-align:right;line-height:1.6;margin-bottom:4mm}
.doc-title{text-align:center;font-size:${(14 * fs).toFixed(1)}pt;font-weight:700;margin:2mm 0}
.doc-sub{text-align:center;font-size:${(12 * fs).toFixed(1)}pt;font-weight:700}
.sched-term{text-align:center;margin:1mm 0 3mm}
.sched-tbl{width:100%;border-collapse:collapse}
.sched-tbl th,.sched-tbl td{${borderCss}padding:3px 6px;text-align:center}
.sched-tbl th{background:#f0f0f0;font-weight:700}
.sched-notes-title{font-weight:700;margin:3mm 0 1mm}
.sched-notes{font-size:${(9.5 * fs).toFixed(1)}pt;line-height:1.7}
.sc-note{margin-bottom:1.5mm}
.sched-sign{display:flex;justify-content:space-between;gap:6mm;margin-top:6mm;text-align:center}
.sched-sign>div{flex:1;font-size:${(9 * fs).toFixed(1)}pt;white-space:nowrap}
.sched-top{display:flex;align-items:flex-start;justify-content:space-between;gap:6mm}
.sched-logo{width:20mm;height:20mm;object-fit:contain;margin-left:2mm}
.sched-top .sched-gov{flex:1}
.sched-endorse{text-align:center;font-weight:700;margin-top:4mm;font-size:${(10.5 * fs).toFixed(1)}pt}
.sc-student{display:flex;flex-wrap:wrap;gap:4mm 8mm;justify-content:space-between;border:1px solid #000;padding:2mm 3mm;margin-bottom:3mm;font-size:${(10.5 * fs).toFixed(1)}pt}
</style>`;
    return style2 + `
<div class="doc sched-doc">
      <div class="sched-frame">
        <div class="sched-top">
          <div class="sched-gov">${lines.map((l) => U.esc(l)).join('<br>')}</div>
          ${(style.logo && typeof Logo !== 'undefined' && Logo.img && Logo.img('')) ? `<img class="sched-logo" src="${Logo.img('')}" alt="">` : ''}
        </div>
        <div class="doc-sub" style="margin-bottom:0">${U.esc(sub)}</div>
        <div class="doc-title">${U.esc(title)}</div>
        <div class="sched-term">${U.esc(line)}</div>
        ${o.student ? `<div class="sc-student">
          <span><b>اسم التلميذ:</b> ${U.esc(o.student.name || '')}</span>
          <span><b>رقم الجلوس:</b> ${o.student.seatNumber ? U.ar(o.student.seatNumber) : '—'}</span>
          <span><b>الصف:</b> ${U.esc(o.student.cls || sheet.grade || '')}</span>
          <span><b>اللجنة:</b> ${o.student.committee ? U.ar(o.student.committee) : '—'}</span>
          <span><b>فصل اللجنة:</b> ${U.esc(o.student.room || o.student.location || '—')}</span>
          <span><b>مقر اللجنة:</b> ${U.esc(o.student.schoolName || s.schoolName || '—')}</span>
        </div>` : ''}
        ${(() => {
          const ex = extraRows(sheet);
          if (!ex.length) return '';
          const exBody = ex.map((x) => `<tr>
            <td style="text-align:center;white-space:nowrap">${U.esc(x.day || '')}${x.date ? ' — ' + U.fmtDateShort(x.date) : ''}</td>
            <td style="text-align:right">${U.esc(x.subject || '')}</td>
            ${wantTimes ? `<td style="text-align:center;white-space:nowrap" colspan="2">${U.esc(x.from || '')} — ${U.esc(x.to || '')}</td>` : ''}
          </tr>`).join('');
          return `<div class="sched-notes-title" style="margin:3mm 0 1mm">امتحان المواد التي لا تضاف للمجموع :-</div>
          <table class="sched-tbl"><thead><tr><th style="width:34%">اليوم والتاريخ</th><th>المادة</th>${wantTimes ? '<th colspan="2" style="width:26%">الوقت</th>' : ''}</tr></thead><tbody>${exBody}</tbody></table>`;
        })()}
        <table class="sched-tbl">
          <thead><tr>${headTop.join('')}</tr><tr>${headSecond.join('')}</tr></thead>
          <tbody>${body}</tbody>
        </table>
        ${o.card ? '' : `<div class="sched-notes-title">ملاحظات هامة :-</div>
        <div class="sched-notes">${notes || '<div class="sc-note">لا توجد ملاحظات</div>'}</div>`}
        ${o.card ? `<div class="sched-sign sc-sign-card">
          <div>مسئول الحاسب والجدول<br><br><b>${U.esc(s.computerOfficer || '___________________')}</b></div>
          <div>مدير المدرسة<br><br><b>${U.esc(s.principal || '___________________')}</b></div>
        </div>` : (style.signs ? `${style.endorse ? '<div class="sched-endorse">يعتمد، مدير المديرية</div>' : ''}
        <div class="sched-sign">
          <div>مدير إدارة شئون الطلبة و الامتحانات<br><br>___________________</div>
          <div>مدير عام التعليم العام<br><br>___________________</div>
          <div>مدير عام الشئون التنفيذية<br><br>___________________</div>
        </div>` : '')}
      </div>
    </div>`;
  }

  /* ربط دالة الطباعة — محمي عشان ترتيب تحميل الملفات ما يكسرش الشاشة */
  try { if (typeof Print !== 'undefined') Print.scheduleSheetPage = scheduleSheetHtml; } catch (e) { /* ignore */ }
  App.schedulePrintHtml = scheduleSheetHtml;
})();
