/* ================= استيراد التلاميذ من Excel / CSV ================= */
window.Actions = window.Actions || {};

(function () {
  const SYNONYMS = {
    name: ['الاسم', 'اسم التلميذ', 'اسم الطالب', 'اسم التلميذ رباعي', 'الاسم رباعي', 'اسم'],
    nationalId: ['الرقم القومي', 'رقم قومي', 'الرقم القومى', 'القومي'],
    gender: ['النوع', 'الجنس'],
    birthDate: ['تاريخ الميلاد', 'الميلاد', 'تاريخ الميلاد'],
    religion: ['الديانة', 'الديانه', 'الديانة'],
    enrollmentStatus: ['حالة القيد', 'القيد', 'حالةالقيد'],
    className: ['الفصل', 'الصف والفصل', 'اسم الفصل', 'فصل'],
    grade: ['الصف', 'الصف الدراسي', 'المرحلة'],
    seatNumber: ['رقم الجلوس', 'الجلوس', 'رقمالجلوس'],
    inclusion: ['دمج', 'الدمج'],
    transferredFrom: ['محول من', 'المدرسة المحول منها', 'محولمن'],
    code: ['الكود', 'كود', 'كود الطالب'],
    secretNo: ['رقم السر', 'السر', 'رقمالسر'],
    secretCode1: ['الرقم السري نصف العام', 'نصف العام', 'الرقم السرى نصف العام'],
    secretCode2: ['الرقم السري آخر العام', 'الرقم السري اخر العام', 'الرقم السرى اخر العام']
  };

  const FIELD_LABELS = {
    name: 'اسم التلميذ *',
    nationalId: 'الرقم القومي',
    gender: 'النوع',
    birthDate: 'تاريخ الميلاد',
    religion: 'الديانة',
    enrollmentStatus: 'حالة القيد',
    className: 'الفصل',
    grade: 'الصف',
    seatNumber: 'رقم الجلوس',
    inclusion: 'دمج',
    transferredFrom: 'محول من مدرسة',
    code: 'الكود',
    secretNo: 'رقم السر',
    secretCode1: 'الرقم السري نصف العام',
    secretCode2: 'الرقم السري آخر العام'
  };

  function norm(s) {
    return String(s == null ? '' : s).replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
      .replace(/[ًٌٍَُِّْ]/g, '').replace(/\s+/g, '').toLowerCase();
  }

  function detect(headers) {
    const map = {};
    const normed = headers.map(norm);
    Object.keys(SYNONYMS).forEach(field => {
      for (const syn of SYNONYMS[field]) {
        const idx = normed.findIndex(h => h === norm(syn));
        if (idx >= 0) { map[field] = idx; return; }
      }
      for (const syn of SYNONYMS[field]) {
        const idx = normed.findIndex(h => h.includes(norm(syn)));
        if (idx >= 0) { map[field] = idx; return; }
      }
    });
    return map;
  }

  function normGender(v) {
    const s = norm(v);
    if (!s) return '';
    if (s.includes('ذكر') || s === 'm' || s === '1' || (s.includes('male') && !s.includes('female'))) return 'ذكر';
    if (s.includes('انث') || s.includes('أنث') || s === 'f' || s === '2' || s.includes('female')) return 'أنثى';
    return '';
  }

  function normReligion(v) {
    const s = norm(v);
    if (!s) return '';
    if (s.includes('مسلم')) return 'مسلم';
    if (s.includes('مسيح')) return 'مسيحي';
    return '';
  }

  function normEnroll(v) {
    const s = norm(v);
    if (!s) return '';
    if (s.includes('مستجد')) return 'مستجد';
    if (s.includes('منقول') || s.includes('ناجح')) return 'منقول';
    if (s.includes('معيد')) return 'معيد';
    if (s.includes('منازل')) return 'منازل';
    if (s.includes('منقطع')) return 'منقطع';
    return '';
  }

  /** يبحث عن صف العناوين في أول ١٥ صفاً (بعض الملفات فيها عناوين مدرسة فوق الجدول) */
  function findHeaderRow(rows) {
    let best = -1, bestScore = 0;
    const lim = Math.min(rows.length, 15);
    for (let i = 0; i < lim; i++) {
      const cells = rows[i].map(c => norm(c));
      let score = 0;
      if (cells.some(c => c.includes('الرقم القومي') || c.includes('رقم قومي'))) score += 3;
      if (cells.some(c => c.includes('اسم'))) score += 2;
      if (cells.some(c => c.includes('الفصل'))) score += 2;
      if (cells.some(c => c.includes('النوع') || c.includes('الجنس'))) score += 1;
      if (cells.some(c => c.includes('الكود') || c.includes('القيد'))) score += 1;
      if (score > bestScore) { bestScore = score; best = i; }
    }
    return bestScore >= 3 ? best : -1;
  }

  /** يستنتج الصف الدراسي من نص العنوان أو من اسم الورقة */
  function guessGrade(text, grades) {
    const t = norm(text);
    if (!t) return '';
    for (const g of grades) if (t.includes(norm(g))) return g;
    for (const g of grades) {
      const words = String(g).trim().split(/\s+/);
      const prefix = norm(words.slice(0, 2).join(''));
      if (prefix && t.includes(prefix)) return g;
    }
    return '';
  }

  /** يفك «1-1» أو «1/1» إلى فصل وصف */
  function parseClassLabel(v) {
    const s = U.toLatin(String(v == null ? '' : v)).trim().replace(/\s+/g, '');
    const m = /^(\d+)[-\/\\](\d+)$/.exec(s);
    if (m) return { cls: +m[1], gradeNo: +m[2], ok: true };
    const m2 = /^(\d+)$/.exec(s);
    if (m2) return { cls: +m2[1], gradeNo: null, ok: true };
    return { cls: null, gradeNo: null, ok: false };
  }

  function classKey(v) {
    return U.toLatin(norm(v)).replace(/[\/\\]/g, '-');
  }

  function isJunkRow(nameRaw) {
    const n = norm(nameRaw);
    if (!n) return false;
    return n === 'يوم' || n === norm('اسم الطالب') || n === norm('اسم التلميذ') || n === norm('الاسم');
  }

  Actions['students-import'] = function () {
    const st = App.state.settings;
    const grades = st.grades || [];
    const m = UI.modal({
      title: 'استيراد التلاميذ من Excel أو CSV',
      wide: true,
      body: `
        <div class="alert alert-info">يقرأ البرنامج كل أوراق الملف ويحدد صف العناوين تلقائياً (حتى لو كانت عناوين المدرسة فوق الجدول). تتم المعاينة والفحص قبل الحفظ، ولن يُحفظ أي شيء قبل موافقتك.</div>
        <div class="dropzone" id="dz">
          <strong>اختر ملف Excel أو CSV</strong>
          <div class="small muted">xlsx أو csv</div>
          <input type="file" id="impFile" accept=".xlsx,.xlsm,.csv" hidden>
          <div class="file-name" id="impFile2"></div>
        </div>
        <div id="impStep2" style="margin-top:16px"></div>`,
      footer: `<button class="btn" data-cancel>إلغاء</button>`
    });
    const body = m.body;
    m.foot.querySelector('[data-cancel]').addEventListener('click', () => m.close());
    const dz = body.querySelector('#dz');
    const input = body.querySelector('#impFile');
    const step2 = body.querySelector('#impStep2');
    dz.addEventListener('click', () => input.click());

    let sheetsInfo = [];
    let fileName = '';

    input.addEventListener('change', async () => {
      const file = input.files[0];
      if (!file) return;
      fileName = file.name;
      body.querySelector('#impFile2').textContent = file.name + ' — ' + U.ar(Math.round(file.size / 1024)) + ' كيلوبايت';
      step2.innerHTML = '<div class="alert alert-info">جارٍ قراءة الملف…</div>';
      let wb;
      try {
        wb = await XLSXReader.readWorkbook(file);
      } catch (err) {
        step2.innerHTML = `<div class="alert alert-bad">${U.esc(err.message)}</div>`;
        return;
      }
      sheetsInfo = wb.sheets.map(sh => {
        const headerIdx = findHeaderRow(sh.rows);
        const headers = headerIdx >= 0 ? sh.rows[headerIdx].map(h => String(h == null ? '' : h).trim()) : [];
        const dataRows = headerIdx >= 0 ? sh.rows.slice(headerIdx + 1) : [];
        const titleText = (headerIdx > 0 ? sh.rows.slice(0, headerIdx) : []).map(r => r.join(' ')).join(' ') + ' ' + sh.name;
        const grade = guessGrade(titleText, grades);
        const info = { name: sh.name, headerIdx, headers, dataRows, grade, checked: headerIdx >= 0 };
        info.count = countData(info);
        return info;
      });
      if (!sheetsInfo.some(s => s.headerIdx >= 0)) {
        step2.innerHTML = '<div class="alert alert-bad">لم أجد صف عناوين واضحاً في الملف. لازم يكون فيه صف فيه «اسم الطالب» و«الرقم القومي» و«الفصل».</div>';
        return;
      }
      renderSheets();
    });

    function countData(s) {
      if (s.headerIdx < 0) return 0;
      let n = 0;
      s.dataRows.forEach(r => {
        const cells = r.map(c => String(c == null ? '' : c).trim());
        const any = cells.some(c => c !== '');
        if (!any) return;
        const firstText = cells.find(c => c !== '') || '';
        if (norm(firstText) === 'يوم') return;
        if (isJunkRow(cells[0] || '')) return;
        const nonEmpty = cells.filter(c => c !== '').length;
        if (nonEmpty >= 3) n++;
      });
      return n;
    }

    function renderSheets() {
      step2.innerHTML = `
        <h4 style="margin-bottom:8px">أوراق الملف</h4>
        <div class="small muted" style="margin-bottom:8px">اختر الورقة أو الأوراق المطلوبة، وحدد الصف الدراسي لكل ورقة. البرنامج يستنتجه من عنوان الورقة وتقدر تعدّله.</div>
        <div class="table-wrap"><table class="tbl compact">
          <thead><tr><th></th><th>الورقة</th><th class="num">عدد التلاميذ</th><th>الصف الدراسي</th><th>صف العناوين</th></tr></thead>
          <tbody>
            ${sheetsInfo.map((s, i) => `<tr>
              <td><input type="checkbox" data-sheet="${i}" ${s.checked ? 'checked' : ''} ${s.headerIdx < 0 ? 'disabled' : ''}></td>
              <td>${U.esc(s.name)}</td>
              <td class="num">${U.ar(s.count)}</td>
              <td>${s.headerIdx < 0 ? '<span class="muted small">لا يوجد جدول</span>' : `<select class="inline" data-sheetgrade="${i}">${UI.options(grades, s.grade, '— بدون —')}</select>`}</td>
              <td class="small muted">${s.headerIdx < 0 ? '—' : 'صف ' + U.ar(s.headerIdx + 1)}</td>
            </tr>`).join('')}
          </tbody>
        </table></div>
        <div id="impMap" style="margin-top:16px"></div>`;

      step2.querySelectorAll('[data-sheet]').forEach(cb => cb.addEventListener('change', e => {
        sheetsInfo[+e.target.dataset.sheet].checked = e.target.checked;
        renderMapping();
      }));
      step2.querySelectorAll('[data-sheetgrade]').forEach(sel => sel.addEventListener('change', e => {
        sheetsInfo[+e.target.dataset.sheetgrade].grade = e.target.value;
      }));
      renderMapping();
    }

    function selected() {
      return sheetsInfo.filter(s => s.checked && s.headerIdx >= 0);
    }

    function renderMapping() {
      const box = step2.querySelector('#impMap');
      if (!box) return;
      const sel = selected();
      if (!sel.length) {
        box.innerHTML = '<div class="alert alert-warn">اختر ورقة واحدة على الأقل.</div>';
        return;
      }
      const headers = sel[0].headers;
      const map = detect(headers);
      const total = sel.reduce((a, s) => a + s.count, 0);
      const opts = (v) => `<option value="">— بدون —</option>` + headers.map((h, i) =>
        `<option value="${i}"${String(i) === String(v) ? ' selected' : ''}>${U.esc(h || ('عمود ' + U.ar(i + 1)))}</option>`).join('');

      box.innerHTML = `
        <h4 style="margin-bottom:8px">مطابقة الأعمدة</h4>
        <div class="small muted" style="margin-bottom:10px">تم التعرف على ${U.ar(Object.keys(map).length)} عموداً تلقائياً من ورقة «${U.esc(sel[0].name)}». عدّل ما تحتاجه ثم اعرض المعاينة.</div>
        <div class="grid-3">
          ${Object.keys(FIELD_LABELS).map(f => `
            <label class="field"><span>${FIELD_LABELS[f]}</span>
              <select data-map="${f}">${opts(map[f])}</select>
            </label>`).join('')}
        </div>
        <div class="row" style="margin-top:10px">
          <label class="field" style="max-width:260px"><span>الديانة الافتراضية للصفوف بدون ديانة</span>
            <select id="impRel">${UI.options(['مسلم', 'مسيحي'], 'مسلم')}</select>
          </label>
          <label class="field" style="max-width:260px"><span>الصف الدراسي للفصول الجديدة (لو مش باين من الفصل)</span>
            <select id="impGrade">${UI.options(grades, grades[0], '— بدون —')}</select>
          </label>
          <label class="check"><input type="checkbox" id="impCreate" checked> إنشاء الفصول غير الموجودة تلقائياً</label>
        </div>
        <div class="row" style="margin-top:12px">
          <button class="btn btn-primary" id="impPreview">معاينة وفحص</button>
          <span class="small muted">${U.ar(sel.length)} ورقة · ${U.ar(total)} صفاً في الملف</span>
        </div>
        <div id="impPreviewBox" style="margin-top:14px"></div>`;

      box.querySelector('#impPreview').addEventListener('click', () => {
        const current = {};
        box.querySelectorAll('[data-map]').forEach(s => { if (s.value !== '') current[s.dataset.map] = +s.value; });
        if (current.name == null) return UI.toast('اختر عمود اسم التلميذ', 'bad');
        runPreview(box, current, {
          createClasses: box.querySelector('#impCreate').checked,
          gradeForNew: box.querySelector('#impGrade').value,
          religionDefault: box.querySelector('#impRel').value
        });
      });
    }

    function runPreview(box, map, opts) {
      const existingNids = new Set(App.state.students.map(s => s.nationalId).filter(Boolean));
      const existingCodes = new Set(App.state.students.map(s => String(s.code || '').trim()).filter(Boolean));
      const classByKey = {};
      App.state.classes.forEach(c => { classByKey[classKey(c.name)] = c; });
      const seenNids = new Set(), seenCodes = new Set();
      const parsed = [], newClasses = [];
      const today = U.todayISO();

      selected().forEach(sh => {
        sh.dataRows.forEach((r, i) => {
          const rowNo = sh.headerIdx + 2 + i;
          const get = f => (map[f] != null ? r[map[f]] : '');
          const nameRaw = String(get('name') == null ? '' : get('name'));
          const nid = U.toLatin(String(get('nationalId') == null ? '' : get('nationalId'))).replace(/\D/g, '');
          const codeRaw = String(get('code') == null ? '' : get('code')).trim();
          const anyCell = r.some(c => String(c == null ? '' : c).trim() !== '');
          if (!anyCell) return;
          if (isJunkRow(nameRaw)) return;
          if (!nameRaw.trim() && !nid && !codeRaw) return;

          const errs = [], warns = [];
          const name = nameRaw.trim().replace(/\s+/g, ' ');
          if (!name) errs.push('الاسم فارغ');
          else {
            if (name.length < 6) errs.push('الاسم غير مكتمل');
            else if (name.split(' ').length < 3) warns.push('الاسم أقل من ثلاثة مقاطع');
          }

          let gender = normGender(get('gender'));
          let birthDate = U.parseAnyDate(get('birthDate'));
          const dateFromFile = birthDate;
          if (nid) {
            const p = U.parseNID(nid);
            if (!p.ok) errs.push('رقم قومي غير صحيح: ' + p.error);
            else {
              if (gender && gender !== p.gender) errs.push('النوع لا يطابق الرقم القومي');
              gender = p.gender;
              if (dateFromFile && dateFromFile !== p.birthDate) warns.push('تاريخ الميلاد في الملف (' + U.ar(dateFromFile) + ') يخالف الرقم القومي');
              birthDate = p.birthDate;
            }
            if (existingNids.has(nid)) errs.push('الرقم القومي موجود بالفعل في القاعدة');
            if (seenNids.has(nid)) errs.push('الرقم القومي مكرر داخل الملف');
            seenNids.add(nid);
          } else errs.push('الرقم القومي فارغ');
          if (!gender) errs.push('النوع غير محدد');
          if (!birthDate) errs.push('تاريخ الميلاد غير محدد');
          else if (birthDate > today) errs.push('تاريخ الميلاد في المستقبل');

          const religion = normReligion(get('religion')) || opts.religionDefault;
          const enroll = normEnroll(get('enrollmentStatus'));
          const isTransferred = norm(get('enrollmentStatus')).includes('محول') || norm(get('transferredFrom')).length > 0;

          const classRaw = String(get('className') == null ? '' : get('className')).trim();
          const pl = parseClassLabel(classRaw);
          let grade = '';
          if (pl.ok && pl.gradeNo && grades[pl.gradeNo - 1]) grade = grades[pl.gradeNo - 1];
          if (!grade) grade = sh.grade || '';
          if (!grade) grade = opts.gradeForNew || grades[0] || '';
          const className = (pl.ok && pl.gradeNo) ? U.ar(pl.cls + '-' + pl.gradeNo) : classRaw;
          let classId = '';
          if (className) {
            const key = classKey(className);
            const found = classByKey[key];
            if (found) classId = found.id;
            else if (opts.createClasses) {
              if (!newClasses.find(c => c.key === key)) newClasses.push({ key, name: className, grade });
            } else errs.push('الفصل غير موجود: ' + className);
          } else warns.push('بدون فصل');

          if (codeRaw) {
            if (seenCodes.has(codeRaw)) warns.push('كود مكرر داخل الملف');
            else if (existingCodes.has(codeRaw)) warns.push('كود موجود بالفعل في القاعدة');
            seenCodes.add(codeRaw);
          }

          parsed.push({
            sheet: sh.name, rowNo, name, nid, gender, birthDate, religion, enroll, className, classId, grade,
            seat: U.num(get('seatNumber')),
            inc: norm(get('inclusion')).includes('نعم') || norm(get('inclusion')) === '1',
            isTransferred,
            transferredFrom: String(get('transferredFrom') == null ? '' : get('transferredFrom')).trim(),
            code: codeRaw,
            secretNo: String(get('secretNo') == null ? '' : get('secretNo')).trim(),
            secretCode1: String(get('secretCode1') == null ? '' : get('secretCode1')).trim(),
            secretCode2: String(get('secretCode2') == null ? '' : get('secretCode2')).trim(),
            errs, warns
          });
        });
      });

      const valid = parsed.filter(p => !p.errs.length);
      const invalid = parsed.filter(p => p.errs.length);
      const warned = parsed.filter(p => !p.errs.length && p.warns.length);

      const previewRows = parsed.slice(0, 120).map(p => `
        <tr class="${p.errs.length ? 'row-err' : ''}">
          <td class="num">${U.ar(p.rowNo)}</td>
          <td class="small muted">${U.esc(p.sheet)}</td>
          <td>${U.esc(p.name || '—')}</td>
          <td class="num">${p.nid ? U.ar(p.nid) : '—'}</td>
          <td>${U.esc(p.gender || '—')}</td>
          <td>${U.esc(p.className || '—')}</td>
          <td>${U.esc(p.religion || '—')}</td>
          <td class="small">${p.errs.length ? U.esc(p.errs.join(' · ')) : (p.warns.length ? U.esc(p.warns.join(' · ')) : '<span style="color:var(--ok)">جاهز</span>')}</td>
        </tr>`).join('');

      const pv = box.querySelector('#impPreviewBox');
      pv.innerHTML = `
        <div class="stats" style="margin-bottom:12px">
          ${UI.stat('إجمالي الصفوف', U.ar(parsed.length))}
          ${UI.stat('جاهز للحفظ', U.ar(valid.length), '', 'ok')}
          ${UI.stat('به أخطاء', U.ar(invalid.length), '', invalid.length ? 'bad' : 'ok')}
          ${UI.stat('ملاحظات', U.ar(warned.length), 'تُحفظ مع تنبيه', warned.length ? 'warn' : '')}
          ${UI.stat('فصول جديدة', U.ar(newClasses.length), opts.createClasses ? 'ستُنشأ تلقائياً' : 'غير مسموح', newClasses.length ? 'warn' : '')}
        </div>
        <div class="imp-preview"><table class="tbl compact">
          <thead><tr><th class="num">الصف</th><th>الورقة</th><th>الاسم</th><th class="num">الرقم القومي</th><th>النوع</th><th>الفصل</th><th>الديانة</th><th>الحالة</th></tr></thead>
          <tbody>${previewRows}</tbody>
        </table></div>
        ${parsed.length > 120 ? `<div class="small muted">تُعرض أول ١٢٠ صفاً فقط من ${U.ar(parsed.length)}</div>` : ''}
        <div class="row" style="margin-top:12px">
          <button class="btn btn-primary" id="impSave" ${valid.length ? '' : 'disabled'}>حفظ ${U.ar(valid.length)} تلميذاً صحيحاً</button>
          ${(invalid.length || warned.length) ? '<button class="btn" id="impReport">تنزيل تقرير الفحص</button>' : ''}
        </div>`;

      const reportBtn = pv.querySelector('#impReport');
      if (reportBtn) reportBtn.addEventListener('click', () => {
        const lines = ['الورقة,الصف,الاسم,الرقم القومي,الفصل,أخطاء (لم تُحفظ),ملاحظات (حُفظت مع تنبيه)'];
        parsed.filter(p => p.errs.length || p.warns.length).forEach(p => {
          lines.push([p.sheet, p.rowNo, p.name, p.nid, p.className, p.errs.join(' | '), p.warns.join(' | ')]
            .map(v => `"${String(v).replace(/"/g, '""')}"`).join(','));
        });
        U.download('تقرير-فحص-الاستيراد.csv', '\uFEFF' + lines.join('\r\n'), 'text/csv;charset=utf-8');
      });

      pv.querySelector('#impSave').addEventListener('click', async () => {
        const ok = await UI.confirm({
          title: 'تأكيد الاستيراد',
          message: `سيتم حفظ ${U.ar(valid.length)} تلميذاً${newClasses.length ? ` وإنشاء ${U.ar(newClasses.length)} فصلاً جديداً` : ''}.`,
          detail: 'سيتم أخذ نسخة احتياطية تلقائية قبل الحفظ.'
        });
        if (!ok) return;
        await App.snapshot('قبل استيراد تلاميذ');
        const createdClasses = [];
        for (const nc of newClasses) {
          const obj = { id: U.uid('cls'), name: nc.name, grade: nc.grade, capacity: 30, room: '', updatedAt: new Date().toISOString() };
          await DB.put('classes', obj);
          createdClasses.push(obj);
        }
        const allClasses = App.state.classes.concat(createdClasses);
        let seq = App.state.students.length;
        const toSave = valid.map(p => {
          const cls = p.classId ? allClasses.find(c => c.id === p.classId) : allClasses.find(c => classKey(c.name) === classKey(p.className));
          seq += 1;
          return {
            id: U.uid('std'),
            name: p.name,
            nationalId: p.nid,
            gender: p.gender,
            birthDate: p.birthDate,
            religion: p.religion,
            enrollmentStatus: p.enroll || 'مستجد',
            classId: cls ? cls.id : '',
            seatNumber: p.seat,
            committeeId: '',
            secretNo: p.secretNo || '',
            secretCode1: p.secretCode1 || '',
            secretCode2: p.secretCode2 || '',
            code: p.code,
            inclusion: p.inc,
            inclusionType: '', inclusionDegree: '',
            transferredFrom: p.transferredFrom,
            isTransferred: p.isTransferred,
            status: 'مقيد',
            notes: 'مستورد من ' + fileName + ' — ورقة ' + p.sheet,
            sequence: seq,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString()
          };
        });
        await DB.bulkPut('students', toSave);
        await App.reload();
        App.log('استيراد تلاميذ', 'students', '', fileName, '', `${toSave.length} تلميذاً${createdClasses.length ? ' + ' + createdClasses.length + ' فصل' : ''}`);
        m.close();
        UI.toast(`تم حفظ ${U.ar(toSave.length)} تلميذاً`, 'ok', 4200);
        App.render();
      });
    }
  };
})();
