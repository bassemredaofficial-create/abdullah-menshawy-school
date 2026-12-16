/* ================= المواد والنهايات + الجدول الامتحاني ================= */
window.Screens = window.Screens || {};
window.Actions = window.Actions || {};

(function () {
  const DAYS = ['السبت', 'الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة'];

  Screens.subjects = function () {
    const subjects = App.state.subjects.slice().sort((a, b) => (a.order || 0) - (b.order || 0));
    const totals = subjects.filter(s => s.active && s.countsInTotal).reduce((acc, s) => {
      acc.term += Number(s.termActual) || 0;
      acc.annual += Number(s.annualMax) || 0;
      return acc;
    }, { term: 0, annual: 0 });

    const rows = subjects.map((s, i) => {
      const comp = s.components || {};
      const compSum = (Number(comp.monthly) || 0) + (Number(comp.behavior) || 0) + (Number(comp.homework) || 0) + (Number(comp.weekly) || 0);
      const total = (Number(s.yearWork) || 0) + (Number(s.exam) || 0) + (Number(s.practical) || 0);
      const badComp = compSum !== (Number(s.yearWork) || 0);
      return `<tr class="${s.active ? '' : 'muted'}">
        <td class="num"><div class="subj-order">
          <button class="btn btn-sm btn-icon" data-action="subject-up" data-id="${s.id}" ${i === 0 ? 'disabled' : ''}>↑</button>
          <button class="btn btn-sm btn-icon" data-action="subject-down" data-id="${s.id}" ${i === subjects.length - 1 ? 'disabled' : ''}>↓</button>
        </div></td>
        <td><b>${U.esc(s.name)}</b>${s.active ? '' : ' ' + UI.badge('معطّلة', 'mute')}</td>
        <td class="num">${U.ar(s.yearWork)}</td>
        <td class="num">${U.ar(s.exam)}</td>
        <td class="num">${U.ar(s.practical || 0)}</td>
        <td class="num">${U.ar(total)}</td>
        <td class="num">${U.ar(s.termActual)}</td>
        <td class="num">${U.ar(s.annualMax)}</td>
        <td class="num">${U.ar(s.annualMin)}</td>
        <td class="num">${U.ar(s.passMark || 0)}</td>
        <td class="num">${U.ar(s.passPct)}٪</td>
        <td class="num">${s.countsInTotal ? UI.badge('نعم', 'ok') : UI.badge('لا', 'mute')}</td>
        <td class="num">${badComp ? UI.badge('توزيع غير مكتمل', 'warn') : UI.badge('مضبوط', 'ok')}</td>
        <td class="num">
          <button class="btn btn-sm" data-action="subject-edit" data-id="${s.id}">تعديل</button>
          <button class="btn btn-sm" data-action="subject-toggle" data-id="${s.id}">${s.active ? 'تعطيل' : 'تفعيل'}</button>
        </td>
      </tr>`;
    }).join('');

    return `
    <div class="stats">
      ${UI.stat('المواد المفعّلة', U.ar(subjects.filter(s => s.active).length), `${U.ar(subjects.filter(s => !s.active).length)} موقوفة`)}
      ${UI.stat('تضاف للمجموع', U.ar(subjects.filter(s => s.active && s.countsInTotal).length), `${U.ar(subjects.filter(s => s.active && !s.countsInTotal).length)} لا تضاف`)}
      ${UI.stat('مجموع الترم الفعلي', U.ar(totals.term), 'من ١٤٠ للخمس مواد الأساسية', totals.term === 140 ? 'ok' : 'warn')}
      ${UI.stat('النهاية العظمى آخر العام', U.ar(totals.annual), 'من ٢٨٠', totals.annual === 280 ? 'ok' : 'warn')}
      ${UI.stat('توزيع أعمال السنة', '٧٠', 'شهري ٣٠ + سلوك ١٠ + واجب ١٠ + أسبوعي ٢٠')}
    </div>

    <div class="alert alert-info">النهايات وتوزيع أعمال السنة هنا هي التي ستُستخدم في الرصد والنتائج في المراحل القادمة. أي مادة معطّلة لا تظهر في الكشوف.</div>

    <div class="card">
      <div class="card-head"><div><h3>قواعد الحساب المعتمدة</h3><div class="sub">مستخرجة من معادلات شيت الكنترول الأصلي — تُطبَّق في مرحلة الرصد والنتائج</div></div></div>
      <div class="card-body">
        <ul class="list-plain">
          <li><span>الدرجة الفعلية للمادة = مجموع المادة ÷ ١٠٠ × الدرجة الكلية للمادة في الترم</span><span class="muted small">بدون تقريب (ما عدا المنازل)</span></li>
          <li><span>التقدير: مقبول حتى ٦٤٫٩٪ · جيد حتى ٧٤٫٩٪ · جيد جداً حتى ٨٤٫٩٪ · ممتاز فوق ذلك</span><span class="muted small">٦٥٪ بالظبط = جيد</span></li>
          <li><span>التربية الدينية: النهاية الصغرى ٢٠ من ٤٠ (٥٠٪) وشرط نجاح فعلي، ولا تدخل المجموع</span><span class="muted small">قابلة للتعديل من جدول المواد</span></li>
          <li><span>الترتيب والأوائل على مستوى المدرسة، ومقياس الأوائل ١٤٠</span><span class="muted small">لا ٥٠٠</span></li>
          <li><span>نسبة ٦٥٪ تُحسب من الحاضرين وعلى درجة الامتحان فقط</span><span class="muted small">إحصاء الجودة</span></li>
          <li><span>الدور الثاني: أي مادة راسبة = دور ثان، بلا حد أقصى للمواد</span><span class="muted small">حسب الشيت</span></li>
          <li><span>حالة القيد: مستجد / منقول / معيد / منازل، و«محوَّل» علم منفصل</span><span class="muted small">قائمة التحقق الرسمية</span></li>
          <li><span>الحد الأدنى لامتحان الترم الثاني ٩ من ٣٠</span><span class="muted small">قابل للضبط لاحقاً</span></li>
        </ul>
      </div>
    </div>

    <div class="card">
      <div class="card-head">
        <div><h3>المواد والنهايات</h3><div class="sub">مجموع المادة = أعمال السنة + التحريري + العملي</div></div>
        <button class="btn btn-primary" data-action="subject-add">إضافة مادة</button>
      </div>
      <div class="card-body tight">
        <div class="table-wrap"><table class="tbl compact">
          <thead><tr>
            <th class="num">الترتيب</th><th>المادة</th><th class="num">أعمال السنة</th><th class="num">تحريري</th><th class="num">عملي</th>
            <th class="num">المجموع</th><th class="num">الدرجة الفعلية للترم</th><th class="num">ن.عظمى آخر العام</th><th class="num">ن.صغرى</th>
            <th class="num">نجاح الترم ٢</th><th class="num">نسبة النجاح</th><th class="num">تضاف للمجموع</th><th class="num">توزيع الأعمال</th><th class="num">أدوات</th>
          </tr></thead>
          <tbody>${rows || `<tr><td colspan="13">${UI.emptyState('لا توجد مواد')}</td></tr>`}</tbody>
        </table></div>
      </div>
    </div>`;
  };

  function subjectForm(s) {
    const isNew = !s;
    const v = s || {
      name: '', yearWork: 70, exam: 30, practical: 0, termActual: 20, annualMax: 40, annualMin: 20,
      passPct: 50, countsInTotal: false, active: true,
      components: { monthly: 30, behavior: 10, homework: 10, weekly: 20 }
    };
    const comp = v.components || { monthly: 0, behavior: 0, homework: 0, weekly: 0 };
    const m = UI.modal({
      title: isNew ? 'إضافة مادة' : 'تعديل مادة',
      body: `
        <div class="grid-2">
          ${UI.field('اسم المادة', `<input id="sjName" value="${U.esc(v.name)}" required>`)}
          ${UI.field('الدرجة الفعلية للترم', `<input id="sjTerm" inputmode="numeric" value="${U.ar(v.termActual)}">`, 'مثال: العربي ٤٠، الإنجليزي ٣٠')}
        </div>
        <div class="grid-3">
          ${UI.field('أعمال السنة', `<input id="sjYW" inputmode="numeric" value="${U.ar(v.yearWork)}">`)}
          ${UI.field('التحريري', `<input id="sjExam" inputmode="numeric" value="${U.ar(v.exam)}">`)}
          ${UI.field('العملي', `<input id="sjPrac" inputmode="numeric" value="${U.ar(v.practical || 0)}">`)}
        </div>
        <div class="grid-3">
          ${UI.field('النهاية العظمى آخر العام', `<input id="sjMax" inputmode="numeric" value="${U.ar(v.annualMax)}">`)}
          ${UI.field('النهاية الصغرى', `<input id="sjMin" inputmode="numeric" value="${U.ar(v.annualMin)}">`)}
          ${UI.field('نسبة النجاح ٪', `<input id="sjPass" inputmode="numeric" value="${U.ar(v.passPct)}">`)}
          ${UI.field('درجة النجاح في الترم الثاني', `<input id="sjPassMark" inputmode="numeric" value="${U.ar(v.passMark || 0)}">`, 'مثال: ٩ لكل المواد، والتربية الدينية ٤٨')}
        </div>
        <hr>
        <h4 style="margin-bottom:8px">توزيع أعمال السنة</h4>
        <div class="grid-4">
          ${UI.field('الاختبارات الشهرية', `<input id="sjM1" inputmode="numeric" value="${U.ar(comp.monthly)}">`)}
          ${UI.field('السلوك والمواظبة', `<input id="sjM2" inputmode="numeric" value="${U.ar(comp.behavior)}">`)}
          ${UI.field('الواجب', `<input id="sjM3" inputmode="numeric" value="${U.ar(comp.homework)}">`)}
          ${UI.field('التقييم الأسبوعي', `<input id="sjM4" inputmode="numeric" value="${U.ar(comp.weekly)}">`)}
        </div>
        <div id="sjCompSum" class="small muted"></div>
        <hr>
        <div class="row">
          <label class="check"><input type="checkbox" id="sjCounts" ${v.countsInTotal ? 'checked' : ''}> تضاف للمجموع</label>
          <label class="check"><input type="checkbox" id="sjActive" ${v.active ? 'checked' : ''}> مادة مفعّلة</label>
        </div>`,
      footer: `<button class="btn btn-primary" data-save>حفظ</button><button class="btn" data-cancel>إلغاء</button>`
    });
    const body = m.body;
    function refreshSum() {
      const sum = ['sjM1', 'sjM2', 'sjM3', 'sjM4'].reduce((a, id) => a + (U.num(body.querySelector('#' + id).value) || 0), 0);
      const yw = U.num(body.querySelector('#sjYW').value) || 0;
      const el = body.querySelector('#sjCompSum');
      el.innerHTML = sum === yw
        ? `<span style="color:var(--ok)">مجموع المكونات ${U.ar(sum)} = أعمال السنة ✓</span>`
        : `<span style="color:var(--bad)">مجموع المكونات ${U.ar(sum)} لا يساوي أعمال السنة ${U.ar(yw)}</span>`;
    }
    ['sjM1', 'sjM2', 'sjM3', 'sjM4', 'sjYW'].forEach(id => body.querySelector('#' + id).addEventListener('input', refreshSum));
    refreshSum();

    m.foot.querySelector('[data-cancel]').addEventListener('click', () => m.close());
    m.foot.querySelector('[data-save]').addEventListener('click', async () => {
      const name = body.querySelector('#sjName').value.trim();
      if (!name) return UI.toast('أدخل اسم المادة', 'bad');
      const components = {
        monthly: U.num(body.querySelector('#sjM1').value) || 0,
        behavior: U.num(body.querySelector('#sjM2').value) || 0,
        homework: U.num(body.querySelector('#sjM3').value) || 0,
        weekly: U.num(body.querySelector('#sjM4').value) || 0
      };
      const yw = U.num(body.querySelector('#sjYW').value) || 0;
      const sum = components.monthly + components.behavior + components.homework + components.weekly;
      if (sum !== yw) return UI.toast('مجموع مكونات أعمال السنة يجب أن يساوي درجة أعمال السنة', 'bad', 4500);
      const obj = {
        id: s ? s.id : U.uid('sub'),
        name,
        order: s ? s.order : (App.state.subjects.length + 1),
        yearWork: yw,
        exam: U.num(body.querySelector('#sjExam').value) || 0,
        practical: U.num(body.querySelector('#sjPrac').value) || 0,
        termActual: U.num(body.querySelector('#sjTerm').value) || 0,
        annualMax: U.num(body.querySelector('#sjMax').value) || 0,
        annualMin: U.num(body.querySelector('#sjMin').value) || 0,
        passPct: U.num(body.querySelector('#sjPass').value) || 50,
        passMark: U.num(body.querySelector('#sjPassMark').value) || 0,
        countsInTotal: body.querySelector('#sjCounts').checked,
        active: body.querySelector('#sjActive').checked,
        components,
        updatedAt: new Date().toISOString()
      };
      await DB.put('subjects', obj);
      await App.reload();
      App.log(isNew ? 'إضافة مادة' : 'تعديل مادة', 'subjects', obj.id, obj.name, s ? JSON.stringify(s).slice(0, 250) : '', JSON.stringify(obj).slice(0, 250));
      m.close();
      UI.toast('تم الحفظ', 'ok');
      App.render();
    });
  }

  Actions['subject-add'] = () => subjectForm(null);
  Actions['subject-edit'] = el => {
    const s = App.state.subjects.find(x => x.id === el.dataset.id);
    if (s) subjectForm(s);
  };
  Actions['subject-toggle'] = async el => {
    const s = App.state.subjects.find(x => x.id === el.dataset.id);
    if (!s) return;
    s.active = !s.active;
    await DB.put('subjects', s);
    await App.reload();
    App.log(s.active ? 'تفعيل مادة' : 'تعطيل مادة', 'subjects', s.id, s.name, '', '');
    App.render();
  };
  async function move(el, dir) {
    const list = App.state.subjects.slice().sort((a, b) => (a.order || 0) - (b.order || 0));
    const i = list.findIndex(x => x.id === el.dataset.id);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= list.length) return;
    const a = list[i], b = list[j];
    const tmp = a.order; a.order = b.order; b.order = tmp;
    await DB.bulkPut('subjects', [a, b]);
    await App.reload();
    App.render();
  }
  Actions['subject-up'] = el => move(el, -1);
  Actions['subject-down'] = el => move(el, 1);

  /* ---------------- الجدول الامتحاني ---------------- */
  Screens.schedule = function () {
    const rows = App.state.schedule.slice().sort((a, b) => (a.date || '').localeCompare(b.date || '') || (a.from || '').localeCompare(b.from || ''));
    const subjects = App.state.subjects.filter(s => s.active);
    const body = rows.map(r => {
      const s = subjects.find(x => x.id === r.subjectId) || App.state.subjects.find(x => x.id === r.subjectId);
      return `<tr>
        <td>${U.esc(r.day || '')}</td>
        <td class="num">${r.date ? U.fmtDateShort(r.date) : '—'}</td>
        <td>${U.esc(s ? s.name : '—')}</td>
        <td class="num">${U.esc(r.from || '')}</td>
        <td class="num">${U.esc(r.to || '')}</td>
        <td class="num">
          <button class="btn btn-sm" data-action="schedule-edit" data-id="${r.id}">تعديل</button>
          <button class="btn btn-sm btn-danger" data-action="schedule-del" data-id="${r.id}">حذف</button>
        </td>
      </tr>`;
    }).join('');

    return `
    <div class="card">
      <div class="card-head">
        <div><h3>الجدول الامتحاني</h3><div class="sub">يُكتب مرة واحدة ويظهر في كل كروت الجلوس</div></div>
        <button class="btn btn-primary" data-action="schedule-add">إضافة مادة للجدول</button>
      </div>
      <div class="card-body tight">
        ${rows.length ? `<table class="tbl">
          <thead><tr><th>اليوم</th><th class="num">التاريخ</th><th>المادة</th><th class="num">من</th><th class="num">إلى</th><th class="num">أدوات</th></tr></thead>
          <tbody>${body}</tbody></table>` : UI.emptyState('الجدول فارغ', 'أضف مواعيد المواد لتظهر في كارت الجلوس والجدول')}
      </div>
    </div>`;
  };

  function scheduleForm(r) {
    const subjects = App.state.subjects.filter(s => s.active);
    if (!subjects.length) return UI.toast('أضف المواد أولاً', 'warn');
    const v = r || { day: DAYS[0], date: '', subjectId: subjects[0].id, from: '٩:٠٠', to: '١١:٠٠' };
    const m = UI.modal({
      title: r ? 'تعديل موعد' : 'إضافة موعد',
      narrow: true,
      body: `
        <div class="grid-2">
          ${UI.field('اليوم', `<select id="scDay">${UI.options(DAYS, v.day)}</select>`)}
          ${UI.field('التاريخ', `<input id="scDate" type="date" value="${U.esc(v.date || '')}">`)}
        </div>
        ${UI.field('المادة', `<select id="scSub">${UI.options(subjects.map(s => ({ value: s.id, label: s.name })), v.subjectId)}</select>`)}
        <div class="grid-2">
          ${UI.field('من', `<input id="scFrom" value="${U.esc(v.from || '')}">`)}
          ${UI.field('إلى', `<input id="scTo" value="${U.esc(v.to || '')}">`)}
        </div>`,
      footer: `<button class="btn btn-primary" data-save>حفظ</button><button class="btn" data-cancel>إلغاء</button>`
    });
    m.foot.querySelector('[data-cancel]').addEventListener('click', () => m.close());
    m.foot.querySelector('[data-save]').addEventListener('click', async () => {
      const obj = {
        id: r ? r.id : U.uid('sch'),
        day: m.body.querySelector('#scDay').value,
        date: m.body.querySelector('#scDate').value,
        subjectId: m.body.querySelector('#scSub').value,
        from: m.body.querySelector('#scFrom').value.trim(),
        to: m.body.querySelector('#scTo').value.trim(),
        updatedAt: new Date().toISOString()
      };
      await DB.put('schedule', obj);
      await App.reload();
      App.log(r ? 'تعديل الجدول' : 'إضافة موعد امتحان', 'schedule', obj.id, obj.day, '', '');
      m.close();
      App.render();
    });
  }

  Actions['schedule-add'] = () => scheduleForm(null);
  Actions['schedule-edit'] = el => {
    const r = App.state.schedule.find(x => x.id === el.dataset.id);
    if (r) scheduleForm(r);
  };
  Actions['schedule-del'] = async el => {
    const r = App.state.schedule.find(x => x.id === el.dataset.id);
    if (!r) return;
    const ok = await UI.confirm({ title: 'حذف موعد', message: 'حذف هذا الموعد من الجدول؟', danger: true, okText: 'حذف' });
    if (!ok) return;
    await DB.del('schedule', r.id);
    await App.reload();
    App.render();
  };
})();
