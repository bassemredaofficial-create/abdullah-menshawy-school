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
    code: ['الكود', 'كود']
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
    code: 'الكود'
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
    if (s.includes('ذكر') || s === 'm' || s === '1' || s.includes('male') && !s.includes('female')) return 'ذكر';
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
    if (s.includes('منقول')) return 'منقول';
    if (s.includes('معيد')) return 'معيد';
    if (s.includes('منازل')) return 'منازل';
    if (s.includes('منقطع')) return 'منقطع';
    return '';
  }

  Actions['students-import'] = function () {
    const m = UI.modal({
      title: 'استيراد التلاميذ من Excel أو CSV',
      wide: true,
      body: `
        <div class="alert alert-info">الملف يجب أن يحتوي على صف عناوين في الأعلى (اسم التلميذ، الرقم القومي، الفصل …). الصف الأول يُقرأ كعناوين أعمدة.</div>
        <div class="dropzone" id="dz">
          <strong>اختر ملف Excel أو CSV</strong>
          <div class="small muted">xlsx أو csv — تتم المعاينة قبل الحفظ، ولن يُحفظ أي شيء قبل موافقتك</div>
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
    dz.addEventListener('click', () => input.click());

    input.addEventListener('change', async () => {
      const file = input.files[0];
      if (!file) return;
      body.querySelector('#impFile2').textContent = file.name + ' — ' + U.ar(Math.round(file.size / 1024)) + ' كيلوبايت';
      const step2 = body.querySelector('#impStep2');
      step2.innerHTML = '<div class="alert alert-info">جارٍ قراءة الملف…</div>';
      let rows;
      try {
        const res = await XLSXReader.readFile(file);
        rows = res.rows;
      } catch (err) {
        step2.innerHTML = `<div class="alert alert-bad">${U.esc(err.message)}</div>`;
        return;
      }
      if (!rows.length || rows.length < 2) {
        step2.innerHTML = '<div class="alert alert-bad">الملف لا يحتوي على بيانات كافية (صف عناوين + صف بيانات على الأقل)</div>';
        return;
      }
      const headers = rows[0].map(h => String(h == null ? '' : h).trim());
      const dataRows = rows.slice(1);
      const map = detect(headers);
      renderMapping(step2, headers, dataRows, map, file.name);
    });

    function renderMapping(step2, headers, dataRows, map, fileName) {
      const opts = (sel) => `<option value="">— بدون —</option>` + headers.map((h, i) =>
        `<option value="${i}"${String(i) === String(sel) ? ' selected' : ''}>${U.esc(h || ('عمود ' + U.ar(i + 1)))}</option>`).join('');

      step2.innerHTML = `
        <h4 style="margin-bottom:8px">مطابقة الأعمدة</h4>
        <div class="small muted" style="margin-bottom:10px">تم التعرف على ${U.ar(Object.keys(map).length)} عموداً تلقائياً. عدّل ما تحتاجه ثم اعرض المعاينة.</div>
        <div class="grid-3">
          ${Object.keys(FIELD_LABELS).map(f => `
            <label class="field"><span>${FIELD_LABELS[f]}</span>
              <select data-map="${f}">${opts(map[f])}</select>
            </label>`).join('')}
        </div>
        <div class="row" style="margin-top:8px">
          <label class="check"><input type="checkbox" id="impCreate" checked> إنشاء الفصول غير الموجودة تلقائياً</label>
          <select class="inline" id="impGrade">${UI.options(App.state.settings.grades || [], (App.state.settings.grades || [])[0], 'اختر صفاً للفصول الجديدة')}</select>
        </div>
        <div class="row" style="margin-top:12px">
          <button class="btn btn-primary" id="impPreview">معاينة وفحص</button>
          <span class="small muted">${U.ar(dataRows.length)} صفاً في الملف</span>
        </div>
        <div id="impPreviewBox" style="margin-top:14px"></div>`;

      step2.querySelector('#impPreview').addEventListener('click', () => {
        const current = {};
        step2.querySelectorAll('[data-map]').forEach(sel => {
          if (sel.value !== '') current[sel.dataset.map] = +sel.value;
        });
        if (current.name == null) return UI.toast('اختر عمود اسم التلميذ', 'bad');
        runPreview(step2, dataRows, current, fileName,
          step2.querySelector('#impCreate').checked,
          step2.querySelector('#impGrade').value);
      });
    }

    function runPreview(step2, dataRows, map, fileName, createClasses, gradeForNew) {
      const existingNids = new Set(App.state.students.map(s => s.nationalId).filter(Boolean));
      const classByName = {};
      App.state.classes.forEach(c => { classByName[norm(c.name)] = c; });
      const seenNids = new Set();
      const parsed = [];
      let newClasses = [];

      dataRows.forEach((r, i) => {
        const rowNo = i + 2;
        const get = f => (map[f] != null ? r[map[f]] : '');
        const errs = [];
        const name = String(get('name') == null ? '' : get('name')).trim().replace(/\s+/g, ' ');
        if (!name) errs.push('الاسم فارغ');
        else if (name.length < 6) errs.push('الاسم غير مكتمل');

        let nid = U.toLatin(String(get('nationalId') == null ? '' : get('nationalId'))).replace(/\D/g, '');
        let gender = normGender(get('gender'));
        let birthDate = U.parseAnyDate(get('birthDate'));
        if (nid) {
          const p = U.parseNID(nid);
          if (!p.ok) errs.push('رقم قومي غير صحيح: ' + p.error);
          else {
            if (gender && gender !== p.gender) errs.push('النوع لا يطابق الرقم القومي');
            gender = p.gender;
            birthDate = p.birthDate;
          }
          if (existingNids.has(nid)) errs.push('الرقم القومي موجود بالفعل في القاعدة');
          if (seenNids.has(nid)) errs.push('الرقم القومي مكرر داخل الملف');
          seenNids.add(nid);
        }
        if (!gender) errs.push('النوع غير محدد');
        if (!birthDate) errs.push('تاريخ الميلاد غير محدد');

        const religion = normReligion(get('religion'));
        const enroll = normEnroll(get('enrollmentStatus'));
        const isTransferred = norm(get('enrollmentStatus')).includes('محول') || norm(get('transferredFrom')).length > 0;
        const className = String(get('className') == null ? '' : get('className')).trim();
        const grade = String(get('grade') == null ? '' : get('grade')).trim();
        const seat = U.num(get('seatNumber'));
        const inc = norm(get('inclusion')).includes('نعم') || norm(get('inclusion')) === '1';
        let classId = '';
        if (className) {
          const found = classByName[norm(className)];
          if (found) classId = found.id;
          else if (createClasses) {
            if (!newClasses.find(c => norm(c.name) === norm(className))) {
              newClasses.push({ name: className, grade: grade || gradeForNew || (App.state.settings.grades || [])[0] || '' });
            }
          } else errs.push('الفصل غير موجود: ' + className);
        }

        parsed.push({
          rowNo, name, nid, gender, birthDate, religion, enroll, className, classId, grade, seat, inc, isTransferred,
          transferredFrom: String(get('transferredFrom') == null ? '' : get('transferredFrom')).trim(),
          code: String(get('code') == null ? '' : get('code')).trim(),
          errs
        });
      });

      const valid = parsed.filter(p => !p.errs.length);
      const invalid = parsed.filter(p => p.errs.length);

      const previewRows = parsed.slice(0, 100).map(p => `
        <tr class="${p.errs.length ? 'row-err' : ''}">
          <td class="num">${U.ar(p.rowNo)}</td>
          <td>${U.esc(p.name || '—')}</td>
          <td class="num">${p.nid ? U.ar(p.nid) : '—'}</td>
          <td>${U.esc(p.gender || '—')}</td>
          <td>${U.esc(p.className || '—')}</td>
          <td class="num">${p.seat ? U.ar(p.seat) : '—'}</td>
          <td class="small">${p.errs.length ? U.esc(p.errs.join(' · ')) : '<span style="color:var(--ok)">جاهز</span>'}</td>
        </tr>`).join('');

      const box = step2.querySelector('#impPreviewBox');
      box.innerHTML = `
        <div class="stats" style="margin-bottom:12px">
          ${UI.stat('إجمالي الصفوف', U.ar(parsed.length))}
          ${UI.stat('جاهز للحفظ', U.ar(valid.length), '', 'ok')}
          ${UI.stat('به أخطاء', U.ar(invalid.length), '', invalid.length ? 'bad' : 'ok')}
          ${UI.stat('فصول جديدة', U.ar(newClasses.length), createClasses ? 'ستُنشأ تلقائياً' : 'غير مسموح', newClasses.length ? 'warn' : '')}
        </div>
        <div class="imp-preview"><table class="tbl compact">
          <thead><tr><th class="num">الصف</th><th>الاسم</th><th class="num">الرقم القومي</th><th>النوع</th><th>الفصل</th><th class="num">الجلوس</th><th>الحالة</th></tr></thead>
          <tbody>${previewRows}</tbody>
        </table></div>
        ${parsed.length > 100 ? `<div class="small muted">تُعرض أول ١٠٠ صف فقط من ${U.ar(parsed.length)}</div>` : ''}
        <div class="row" style="margin-top:12px">
          <button class="btn btn-primary" id="impSave" ${valid.length ? '' : 'disabled'}>حفظ ${U.ar(valid.length)} تلميذاً صحيحاً</button>
          ${invalid.length ? '<button class="btn" id="impReport">تنزيل تقرير الأخطاء</button>' : ''}
        </div>`;

      const reportBtn = box.querySelector('#impReport');
      if (reportBtn) reportBtn.addEventListener('click', () => {
        const lines = ['الصف,الاسم,الرقم القومي,الأخطاء'];
        invalid.forEach(p => lines.push([p.rowNo, p.name, p.nid, p.errs.join(' | ')].map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')));
        U.download('تقرير-أخطاء-الاستيراد.csv', '\uFEFF' + lines.join('\r\n'), 'text/csv;charset=utf-8');
      });

      box.querySelector('#impSave').addEventListener('click', async () => {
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
          const cls = p.classId ? allClasses.find(c => c.id === p.classId) : allClasses.find(c => norm(c.name) === norm(p.className));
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
            secretCode1: '', secretCode2: '',
            code: p.code,
            inclusion: p.inc,
            inclusionType: '', inclusionDegree: '',
            transferredFrom: p.transferredFrom,
            isTransferred: p.isTransferred,
            status: 'مقيد',
            notes: 'مستورد من ' + fileName,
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
