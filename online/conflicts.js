/* ================= الموانع =================
   معلم عنده قريب من طلبة المدرسة، فمينفعش يراقب اللجنة اللي فيها قريبه
   أو يصحح مادة/صف فيه قريبه.

   التخزين: settings.conflicts = [{
     id, name,                    // اسم المعلم كما اتكتب
     invigilatorId, correctorId,  // لو مربوط بجدول المراقبين أو المصححين
     studentIds: [],              // الطلبة الأقارب (اختياري)
     type: 'monitor' | 'correct' | 'both',
     note,                        // نوع القرابة
     order
   }]
   كل قراءة للموانع بتعدّي على list() عشان تبقى من مكان واحد.
*/
window.Screens = window.Screens || {};
window.Actions = window.Actions || {};

(function () {
  const TYPES = { monitor: 'مراقبة', correct: 'تصحيح', both: 'مراقبة وتصحيح' };

  function list() {
    const st = App.state.settings || {};
    const arr = Array.isArray(st.conflicts) ? st.conflicts : [];
    return arr.slice().sort((a, b) => (a.order || 0) - (b.order || 0) || String(a.name).localeCompare(String(b.name), 'ar'));
  }

  function studentById(id) {
    return (App.state.students || []).find((s) => s.id === id);
  }

  function classOf(s) { return (App.state.classes || []).find((c) => c.id === s.classId); }

  function gradeOfStudent(s) {
    const c = classOf(s);
    return c ? c.grade : '';
  }

  function committeeOfStudent(s) {
    return (App.state.committees || []).find((c) => c.id === s.committeeId);
  }

  function studentsOf(cor) {
    return (cor.studentIds || []).map(studentById).filter(Boolean);
  }

  /* الموانع الخاصة بمعلم معيّن (بالمراقب أو المصحح أو الاسم) */
  function forPerson(opts) {
    const o = opts || {};
    return list().filter((c) => {
      if (o.invigilatorId && c.invigilatorId === o.invigilatorId) return true;
      if (o.correctorId && c.correctorId === o.correctorId) return true;
      if (o.name && c.name && String(c.name).trim() === String(o.name).trim()) return true;
      return false;
    });
  }

  /* هل فيه مانع من نوع معيّن بين معلم ومجموعة طلبة؟ بيرجّع قائمة الطلبة المتعارضين */
  function clashes(opts) {
    const o = opts || {};
    const kind = o.kind;                       // 'monitor' | 'correct'
    const ids = new Set((o.studentIds || []));
    const out = [];
    forPerson(o).forEach((c) => {
      const t = c.type || 'both';
      const applies = t === 'both' || (kind === 'monitor' && t === 'monitor') || (kind === 'correct' && t === 'correct');
      if (!applies) return;
      const sids = c.studentIds || [];
      if (!sids.length) { out.push({ conflict: c, student: null, general: true }); return; }
      sids.forEach((sid) => {
        if (ids.has(sid)) {
          const st = studentById(sid);
          if (st) out.push({ conflict: c, student: st });
        }
      });
    });
    return out;
  }

  function describeClash(hit) {
    const s = hit.student;
    const cls = classOf(s);
    return `${s.name}${s.seatNumber ? ' (جلوس ' + U.ar(s.seatNumber) + ')' : ''}${cls ? ' — ' + cls.name : ''}`;
  }

  /* ملخص: كام معلم عنده مانع، وكام وضع متعارض فعليًا في التوزيع الحالي */
  function audit() {
    const all = list();
    const badInvig = [];
    all.forEach((c) => {
      if (!(c.type === 'monitor' || c.type === 'both')) return;
      const inv = (App.state.settings.invigilators || []).find((x) => x.id === c.invigilatorId)
        || (App.state.settings.invigilators || []).find((x) => String(x.name).trim() === String(c.name).trim());
      if (!inv) return;
      const duty = (App.state.settings.invDuty || {});
      Object.keys(duty).forEach((examId) => {
        Object.keys(duty[examId] || {}).forEach((n) => {
          if (!(duty[examId][n] || []).includes(inv.id)) return;
          const committee = (App.state.committees || []).find((cm) => Number(cm.number) === Number(n));
          if (!committee) return;
          const inCommittee = (App.state.students || []).filter((s) => s.committeeId === committee.id);
          const hits = (c.studentIds || []).filter((sid) => inCommittee.some((s) => s.id === sid));
          if (hits.length) badInvig.push({ conflict: c, inv, examId, committee, hits });
          else if (!(c.studentIds || []).length) badInvig.push({ conflict: c, inv, examId, committee, hits: [], general: true });
        });
      });
    });
    const badCorr = [];
    all.forEach((c) => {
      if (!(c.type === 'correct' || c.type === 'both')) return;
      const cor = (App.state.settings.correctors || []).find((x) => x.id === c.correctorId)
        || (App.state.settings.correctors || []).find((x) => String(x.name).trim() === String(c.name).trim());
      if (!cor) return;
      (cor.assignments || []).forEach((a) => {
        const hits = (c.studentIds || []).filter((sid) => {
          const s = studentById(sid);
          return s && gradeOfStudent(s) === a.grade;
        });
        if (hits.length) badCorr.push({ conflict: c, cor, assignment: a, hits });
        else if (!(c.studentIds || []).length) badCorr.push({ conflict: c, cor, assignment: a, hits: [], general: true });
      });
    });
    return { total: all.length, students: new Set(all.reduce((acc, c) => acc.concat(c.studentIds || []), [])).size, badInvig, badCorr };
  }

  /* ------------ الشاشة ------------ */
  Screens.conflicts = function () {
    const all = list();
    const a = audit();
    const noStudents = all.filter((c) => !(c.studentIds || []).length).length;

    const rows = all.map((c, i) => {
      const sts = studentsOf(c);
      const chips = sts.length
        ? sts.slice(0, 4).map((s) => `<span class="badge" style="margin:1px">${U.esc(s.name)}${s.seatNumber ? ' · ' + U.ar(s.seatNumber) : ''}</span>`).join(' ')
        : UI.badge('بدون طالب محدد — مانع عام', 'warn');
      const more = sts.length > 4 ? ` <span class="small muted">+${U.ar(sts.length - 4)}</span>` : '';
      return `<tr>
        <td class="num">${U.ar(i + 1)}</td>
        <td><b>${U.esc(c.name)}</b>${c.note ? `<div class="small muted">${U.esc(c.note)}</div>` : ''}</td>
        <td class="small">${U.esc(c.job || '—')}</td>
        <td>${U.esc(TYPES[c.type] || 'مراقبة وتصحيح')}</td>
        <td>${chips}${more}</td>
        <td class="num">${U.ar(sts.length)}</td>
        <td class="num">
          ${App.can('edit') ? `
          <button class="btn btn-sm" data-action="cf-edit" data-id="${U.esc(c.id)}">تعديل</button>
          <button class="btn btn-sm btn-danger" data-action="cf-del" data-id="${U.esc(c.id)}">حذف</button>` : ''}
        </td>
      </tr>`;
    }).join('');

    const badInvigRows = a.badInvig.map((b) => {
      const exam = (App.state.schedule || []).find((e) => e.id === b.examId);
      const sub = exam ? ((App.state.subjects || []).find((s) => s.id === exam.subjectId) || {}).name : '';
      return `<tr>
        <td>${U.esc(b.inv.name)}</td>
        <td>لجنة ${U.ar(b.committee.number)}</td>
        <td>${U.esc(sub || '—')}${exam && exam.date ? ' — ' + U.fmtDateShort(exam.date) : ''}</td>
        <td>${b.general ? 'مانع عام — بدون طالب محدد (يحتاج مراجعة)' : b.hits.map((sid) => { const s = studentById(sid); return U.esc(s ? s.name : ''); }).join('، ')}</td>
      </tr>`;
    }).join('');

    const badCorrRows = a.badCorr.map((b) => {
      const sub = (App.state.subjects || []).find((s) => s.id === b.assignment.subjectId) || {};
      return `<tr>
        <td>${U.esc(b.cor.name)}</td>
        <td>${U.esc(sub.name || '—')} — ${U.esc(b.assignment.grade || '')}</td>
        <td>${U.esc(b.assignment.type || '')}</td>
        <td>${b.general ? 'مانع عام — بدون طالب محدد (يحتاج مراجعة)' : b.hits.map((sid) => { const s = studentById(sid); return U.esc(s ? s.name : ''); }).join('، ')}</td>
      </tr>`;
    }).join('');

    return `
    <div class="stats">
      ${UI.stat('معلمين عندهم موانع', U.ar(all.length), 'مينفعش يراقبوا أو يصححوا لأقاربهم')}
      ${UI.stat('طلبة مرتبطين', U.ar(a.students), 'أقارب المعلمين')}
      ${UI.stat('تعارض في المراقبة', U.ar(a.badInvig.length), a.badInvig.length ? 'محتاج تعديل' : 'مفيش تعارض', a.badInvig.length ? 'bad' : 'ok')}
      ${UI.stat('تعارض في التصحيح', U.ar(a.badCorr.length), a.badCorr.length ? 'محتاج تعديل' : 'مفيش تعارض', a.badCorr.length ? 'bad' : 'ok')}
    </div>

    ${(a.badInvig.length || a.badCorr.length) ? `<div class="alert alert-warn" style="font-weight:700">فيه ${U.ar(a.badInvig.length + a.badCorr.length)} وضع متعارض في التوزيع الحالي — شوف الجدولين تحت.</div>` : (all.length ? `<div class="alert alert-ok">مفيش أي تعارض في التوزيع الحالي.</div>` : '')}

    <div class="card">
      <div class="card-head">
        <div><h3>الموانع</h3><div class="sub">المعلمين اللي ليهم أقارب من طلبة المدرسة — مينعوا من المراقبة أو التصحيح</div></div>
        <div class="row" style="gap:8px">
          ${App.can('edit') ? `<button class="btn btn-primary" data-action="cf-add" type="button">+ إضافة مانع</button>` : UI.badge('للعرض فقط', 'mute')}
          <button class="btn" data-action="cf-print" type="button">كشف الموانع</button>
          <button class="btn btn-ghost" data-action="cf-excel" type="button">Excel</button>
        </div>
      </div>
      <div class="card-body tight">
        <div class="table-wrap">
          <table class="tbl">
            <thead><tr><th class="num">م</th><th>المعلم</th><th>الوظيفة</th><th>نوع المنع</th><th>الطلبة الأقارب</th><th class="num">العدد</th><th class="num">أدوات</th></tr></thead>
            <tbody>${rows || `<tr><td colspan="7" class="muted" style="text-align:center;padding:18px">مفيش موانع مسجلة.</td></tr>`}</tbody>
            <tfoot><tr><td colspan="4">الإجمالي</td><td>${U.ar(all.length)} معلم · ${U.ar(a.students)} طالب</td><td colspan="2"></td></tr></tfoot>
          </table>
        </div>
      </div>
    </div>

    ${a.badInvig.length ? `<div class="card">
      <div class="card-head"><div><h3>تعارض في توزيع المراقبين</h3><div class="sub">مراقب متوزّع على لجنة فيها قريبه</div></div></div>
      <div class="card-body tight"><div class="table-wrap"><table class="tbl">
        <thead><tr><th>المراقب</th><th>اللجنة</th><th>الامتحان</th><th>الطالب القريب</th></tr></thead>
        <tbody>${badInvigRows}</tbody></table></div></div></div>` : ''}

    ${a.badCorr.length ? `<div class="card">
      <div class="card-head"><div><h3>تعارض في توزيع المصححين</h3><div class="sub">مصحح مسنَد لمادة/صف فيه قريبه</div></div></div>
      <div class="card-body tight"><div class="table-wrap"><table class="tbl">
        <thead><tr><th>المصحح</th><th>المادة والصف</th><th>نوع العمل</th><th>الطالب القريب</th></tr></thead>
        <tbody>${badCorrRows}</tbody></table></div></div></div>` : ''}`;
  };

  /* ------------ إضافة / تعديل ------------ */
  function personOptions() {
    const invs = (App.state.settings.invigilators || []).map((i) => ({ value: 'inv:' + i.id, label: i.name + ' — مراقب' }));
    const cors = (App.state.settings.correctors || []).map((c) => ({ value: 'cor:' + c.id, label: c.name + ' — مصحح' }));
    const merged = invs.concat(cors);
    const seen = {};
    return merged.filter((o) => { const k = o.label.split(' — ')[0]; if (seen[k]) return false; seen[k] = 1; return true; });
  }

  function form(item) {
    const isNew = !item;
    const working = (item ? (item.studentIds || []) : []).map(studentById).filter(Boolean);
    const jobOf = (val) => {
      const inv = (App.state.settings.invigilators || []);
      const cor = (App.state.settings.correctors || []);
      if (val && val.indexOf('inv:') === 0) { const x = inv.find((i) => i.id === val.slice(4)); return x ? (x.job || x.role || 'مراقب') : ''; }
      if (val && val.indexOf('cor:') === 0) { const x = cor.find((c) => c.id === val.slice(4)); return x ? (x.job || 'مصحح') : ''; }
      return '';
    };
    const m = UI.modal({
      title: isNew ? 'إضافة مانع' : 'تعديل مانع',
      body: `
        ${UI.field('المعلم *', `<select id="cfPerson">${UI.options(personOptions(), item && item.invigilatorId ? 'inv:' + item.invigilatorId : (item && item.correctorId ? 'cor:' + item.correctorId : ''), 'اختر المعلم')}</select>`)}
        <div class="small muted" style="margin:-4px 0 8px">مش موجود في القايمة؟ اكتب اسمه تحت.</div>
        ${UI.field('أو اكتب اسم المعلم', `<input id="cfName" value="${U.esc(item ? item.name : '')}" placeholder="اسم المعلم">`)}
        <div class="grid-2">
          ${UI.field('الوظيفة', `<input id="cfJob" value="${U.esc(item ? (item.job || '') : '')}" placeholder="مدرّس لغة عربية / أخصائي / وكيل …">`)}
        ${UI.field('نوع المنع', `<select id="cfType">
            <option value="both" ${!item || item.type === 'both' ? 'selected' : ''}>مراقبة وتصحيح</option>
            <option value="monitor" ${item && item.type === 'monitor' ? 'selected' : ''}>مراقبة</option>
            <option value="correct" ${item && item.type === 'correct' ? 'selected' : ''}>تصحيح</option>
          </select>`)}
          ${UI.field('نوع القرابة (اختياري)', `<input id="cfNote" value="${U.esc(item ? (item.note || '') : '')}" placeholder="مثال: ابنه / ابن أخته">`)}
        </div>
        <div style="margin-top:6px">
          <div class="small muted" style="margin-bottom:6px">الطلبة الأقارب — ابحث بالاسم أو رقم الجلوس</div>
          <div class="row" style="gap:6px;align-items:flex-end">
            <input id="cfSearch" placeholder="اسم الطالب أو رقم الجلوس" style="min-width:240px">
            <button class="btn btn-sm" data-search type="button">بحث</button>
          </div>
          <div id="cfResults" style="max-height:160px;overflow:auto;margin-top:6px"></div>
          <div id="cfPicked" style="margin-top:8px"></div>
        </div>`,
      footer: `<button class="btn btn-primary" data-save type="button">حفظ</button><button class="btn" data-cancel type="button">إلغاء</button>`
    });

    const results = m.body.querySelector('#cfResults');
    const picked = m.body.querySelector('#cfPicked');

    function paintPicked() {
      picked.innerHTML = working.length
        ? `<div class="small muted" style="margin-bottom:4px">المختارين (${U.ar(working.length)}):</div>` +
          working.map((s, i) => `<span class="badge badge-ok" style="margin:2px;display:inline-block">${U.esc(s.name)}${s.seatNumber ? ' · ' + U.ar(s.seatNumber) : ''}
            <a href="#" data-rm="${i}" style="text-decoration:none;color:inherit"> ✕</a></span>`).join(' ')
        : `<span class="small muted">مفيش طلبة مختارين.</span>`;
      picked.querySelectorAll('[data-rm]').forEach((el) => {
        el.addEventListener('click', (e) => { e.preventDefault(); working.splice(Number(el.dataset.rm), 1); paintPicked(); });
      });
    }

    function search() {
      const q = String(m.body.querySelector('#cfSearch').value || '').trim();
      if (!q) { results.innerHTML = ''; return; }
      const lq = U.toLatin(q);
      const hits = (App.state.students || []).filter((s) => {
        const cls = classOf(s);
        const hay = [s.name, s.seatNumber, cls ? cls.name : '', cls ? cls.grade : ''].join(' ');
        return U.toLatin(hay).indexOf(lq) >= 0;
      }).slice(0, 20);
      results.innerHTML = hits.length
        ? hits.map((s) => {
            const on = working.some((w) => w.id === s.id);
            const cls = classOf(s);
            return `<div class="row" style="gap:8px;align-items:center;padding:2px 0">
              <button class="btn btn-sm" data-add="${U.esc(s.id)}" ${on ? 'disabled' : ''}>${on ? 'مضاف' : '+ إضافة'}</button>
              <span>${U.esc(s.name)}</span>
              <span class="small muted">${s.seatNumber ? 'جلوس ' + U.ar(s.seatNumber) : ''}${cls ? ' · ' + U.esc(cls.name) : ''}</span>
            </div>`;
          }).join('')
        : `<span class="small muted">مفيش نتايج.</span>`;
      results.querySelectorAll('[data-add]').forEach((el) => {
        el.addEventListener('click', () => {
          const s = studentById(el.dataset.add);
          if (s && !working.some((w) => w.id === s.id)) working.push(s);
          paintPicked();
          search();
        });
      });
    }

    m.body.querySelector('[data-search]').addEventListener('click', search);
    m.body.querySelector('#cfSearch').addEventListener('input', U.debounce(search, 250));
    paintPicked();

    const personSel = m.body.querySelector('#cfPerson');
    const jobInput = m.body.querySelector('#cfJob');
    if (personSel && jobInput) personSel.addEventListener('change', () => {
      const j = jobOf(personSel.value);
      if (j) jobInput.value = j;
    });
    m.foot.querySelector('[data-cancel]').addEventListener('click', () => m.close());
    m.foot.querySelector('[data-save]').addEventListener('click', async () => {
      const pick = m.body.querySelector('#cfPerson').value;
      const typed = m.body.querySelector('#cfName').value.trim();
      let name = typed;
      let invigilatorId = '';
      let correctorId = '';
      if (pick && pick.indexOf('inv:') === 0) {
        invigilatorId = pick.slice(4);
        const inv = (App.state.settings.invigilators || []).find((x) => x.id === invigilatorId);
        name = inv ? inv.name : typed;
      } else if (pick && pick.indexOf('cor:') === 0) {
        correctorId = pick.slice(4);
        const cor = (App.state.settings.correctors || []).find((x) => x.id === correctorId);
        name = cor ? cor.name : typed;
      }
      if (!name) return UI.toast('اختار المعلم أو اكتب اسمه', 'bad');
      const rec = {
        id: (item && item.id) || ('cf' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6)),
        name, invigilatorId, correctorId,
        type: m.body.querySelector('#cfType').value,
        job: m.body.querySelector('#cfJob').value.trim(),
        note: m.body.querySelector('#cfNote').value.trim(),
        studentIds: working.map((s) => s.id)
      };
      const next = list().filter((x) => x.id !== rec.id).concat([rec]);
      await persist(next, item ? 'تعديل مانع' : 'إضافة مانع', name);
      m.close();
      UI.toast(item ? 'تم تعديل المانع' : 'تمت إضافة المانع', 'ok');
    });
  }

  async function persist(next, action, itemName) {
    const st = App.state.settings;
    st.conflicts = next.map((x, i) => Object.assign({}, x, { order: i }));
    st.updatedAt = new Date().toISOString();
    await DB.setMeta('settings', st);
    App.log(action, 'settings', 'conflicts', itemName || '', '', '');
    App.render();
  }

  Actions['cf-add'] = function () { if (!App.can('edit')) return UI.toast('غير مسموح لك بالتعديل', 'bad'); form(null); };
  Actions['cf-edit'] = function (el) {
    if (!App.can('edit')) return UI.toast('غير مسموح لك بالتعديل', 'bad');
    const c = list().find((x) => x.id === el.dataset.id);
    if (c) form(c);
  };
  Actions['cf-del'] = async function (el) {
    if (!App.can('edit')) return UI.toast('غير مسموح لك بالتعديل', 'bad');
    const c = list().find((x) => x.id === el.dataset.id);
    if (!c) return;
    const ok = await UI.confirm({ title: 'حذف مانع', message: 'حذف مانع «' + c.name + '»؟', danger: true });
    if (!ok) return;
    await persist(list().filter((x) => x.id !== c.id), 'حذف مانع', c.name);
    UI.toast('تم حذف المانع', 'ok');
  };

  /* ------------ كشف + Excel ------------ */
  function printRows() {
    return list().map((c) => ({
      name: c.name,
      job: c.job || '',
      type: TYPES[c.type] || 'مراقبة وتصحيح',
      note: c.note || '',
      students: studentsOf(c).length
        ? studentsOf(c).map((s) => s.name + (s.seatNumber ? ' (' + U.ar(s.seatNumber) + ')' : '')).join('، ')
        : 'بدون طالب محدد (مانع عام)'
    }));
  }

  Actions['cf-print'] = function () {
    if (!list().length) return UI.toast('مفيش موانع مسجلة', 'warn');
    Print.open(Print.conflictsPage(printRows()));
  };

  Actions['cf-excel'] = function () {
    const rows = printRows();
    const st = App.state.settings || {};
    const esc = (v) => String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;');
    const th = ['م', 'المعلم', 'الوظيفة', 'نوع المنع', 'الطلبة الأقارب', 'نوع القرابة'].map((h) => `<th style="border:1px solid #000;background:#e8e8e8">${esc(h)}</th>`).join('');
    const tr = rows.map((r, i) => `<tr>
      <td style="border:1px solid #000;text-align:center">${i + 1}</td>
      <td style="border:1px solid #000">${esc(r.name)}</td>
      <td style="border:1px solid #000;text-align:center">${esc(r.job)}</td>
      <td style="border:1px solid #000;text-align:center">${esc(r.type)}</td>
      <td style="border:1px solid #000">${esc(r.students)}</td>
      <td style="border:1px solid #000;text-align:center">${esc(r.note)}</td>
    </tr>`).join('');
    const html = `<html dir="rtl"><head><meta charset="utf-8"></head><body>
      <table cellspacing="0" cellpadding="4" style="font-family:Arial;font-size:10pt">
        <tr><td colspan="6" style="text-align:center;font-size:13pt;font-weight:bold">كشف الموانع</td></tr>
        <tr><td colspan="6" style="text-align:center">${esc(st.schoolName || '')} — العام الدراسي ${esc(U.toLatin(st.academicYear || ''))}</td></tr>
        <tr>${th}</tr>${tr}
      </table></body></html>`;
    const blob = new Blob(['\ufeff' + html], { type: 'application/vnd.ms-excel;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'كشف الموانع.xls';
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
    UI.toast('تم تصدير كشف الموانع', 'ok');
  };

  /* واجهة برمجية للتحقق من الموانع أثناء التوزيع */
  App.conflicts = { list, forPerson, clashes, describeClash, audit };
})();
