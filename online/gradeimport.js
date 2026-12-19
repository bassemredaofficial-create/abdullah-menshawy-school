/* ================= استيراد درجات من Excel ================= */
window.Actions = window.Actions || {};

(function () {
  const COLS = [
    { key: 'monthly', words: ['شهر', 'شهري', 'month'] },
    { key: 'behavior', words: ['سلوك', 'مواظبة', 'behavior'] },
    { key: 'homework', words: ['واجب', 'كراس', 'homework'] },
    { key: 'weekly', words: ['أسبوع', 'اسبوع', 'weekly'] },
    { key: 'yearWorkTotal', words: ['أعمال السنة', 'اعمال السنة', 'المجموع', 'مجمع', 'year'] },
    { key: 'practical', words: ['عملي', 'practical'] },
    { key: 'exam', words: ['امتحان', 'تحريري', 'exam'] },
    { key: 'absenceDays', words: ['غياب', 'abs'] }
  ];

  function norm(s) {
    return String(s == null ? '' : s)
      .replace(/[\u064B-\u0652\u0670\u0640]/g, '')
      .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
      .replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
      .replace(/\s+/g, ' ').trim().toLowerCase();
  }
  function detect(headers) {
    const map = {};
    headers.forEach((h, i) => {
      const n = norm(h);
      if (!n) return;
      if (map.key === undefined && /(اسم|رقم الجلوس|الجلوس|سري|كود|code|name|seat|secret)/.test(n)) map.key = i;
      COLS.forEach(c => {
        if (map[c.key] !== undefined) return;
        if (c.words.some(w => n.includes(norm(w)))) map[c.key] = i;
      });
    });
    return map;
  }
  function isAbsent(v) { return /^(غ|غائب|غياب|abs)$/i.test(String(v == null ? '' : v).trim()); }

  Actions['grades-import'] = function () {
    const u = App.gradeUI;
    const subject = Grades.subj(u.subjectId);
    if (!subject) return UI.toast('اختر مادة أولاً', 'warn');
    const rel = c => !((c.key === 'practical' && Grades.pracMax(subject) === 0) || (c.key === 'exam' && Grades.examMax(subject) === 0));
    const classes = Grades.scopeClasses();
    const pool = [];
    classes.forEach(c => Grades.classStudents(c.id).forEach(st => pool.push({ st, c })));

    const m = UI.modal({
      title: 'استيراد درجات — ' + subject.name,
      wide: true,
      body: `
        <div class="alert alert-info">الملف لازم يكون فيه عمود لتعريف التلميذ (الاسم أو رقم الجلوس أو الرقم السري) وأعمدة الدرجات. بتعمل معاينة وتقرير أخطاء قبل أي حفظ، والصالح بس هو اللي بيتحفظ.</div>
        <div class="dropzone" id="gdz">
          <strong>اختر ملف Excel أو CSV</strong>
          <div class="small muted">xlsx أو csv — النطاق: ${U.esc(Grades.label())} — ${U.ar(pool.length)} تلميذاً</div>
          <input type="file" id="gFile" accept=".xlsx,.xlsm,.csv" hidden>
          <div class="file-name" id="gFileName"></div>
        </div>
        <div id="gStep2" style="margin-top:14px"></div>`,
      footer: `<button class="btn" data-cancel>إغلاق</button>`
    });
    m.foot.querySelector('[data-cancel]').addEventListener('click', () => m.close());
    const dz = m.body.querySelector('#gdz');
    const input = m.body.querySelector('#gFile');
    dz.addEventListener('click', () => input.click());

    input.addEventListener('change', async () => {
      const file = input.files[0];
      if (!file) return;
      m.body.querySelector('#gFileName').textContent = file.name + ' — ' + U.ar(Math.round(file.size / 1024)) + ' كيلوبايت';
      const step2 = m.body.querySelector('#gStep2');
      step2.innerHTML = '<div class="alert alert-info">جارٍ قراءة الملف…</div>';
      let rows;
      try { rows = (await XLSXReader.readFile(file)).rows; }
      catch (err) { step2.innerHTML = `<div class="alert alert-bad">${U.esc(err.message)}</div>`; return; }
      if (rows.length < 2) { step2.innerHTML = '<div class="alert alert-bad">الملف لا يحتوي على صف عناوين وصف بيانات.</div>'; return; }
      const headers = rows[0].map(h => String(h == null ? '' : h).trim());
      const map = detect(headers);
      renderPreview(step2, headers, rows.slice(1), map, file.name);
    });

    function renderPreview(step2, headers, dataRows, map, fileName) {
      const opt = (sel) => `<option value="">— بدون —</option>` + headers.map((h, i) =>
        `<option value="${i}"${String(i) === String(sel) ? ' selected' : ''}>${U.esc(h || 'عمود ' + U.ar(i + 1))}</option>`).join('');
      const valCols = COLS.filter(c => map[c.key] !== undefined && rel(c));
      step2.innerHTML = `
        <div class="grid-3">
          ${UI.field('عمود تعريف التلميذ', `<select id="gKeyCol">${opt(map.key)}</select>`)}
          ${UI.field('طريقة المطابقة', `<select id="gMatch">
            <option value="auto">تلقائي (اسم / جلوس / سري)</option>
            <option value="name">بالاسم</option>
            <option value="seat">برقم الجلوس</option>
            <option value="secret">بالرقم السري</option></select>`)}
          <div class="muted small" style="align-self:end">الأعمدة المكتشفة: ${valCols.length ? valCols.map(c => U.esc(headers[map[c.key]] || c.key)).join('، ') : 'لا شيء'}</div>
        </div>
        <div class="row" style="margin:10px 0"><button class="btn btn-primary" id="gPrev">معاينة</button></div>
        <div id="gPrevOut"></div>`;
      step2.querySelector('#gPrev').addEventListener('click', () => {
        const keyCol = step2.querySelector('#gKeyCol').value;
        const how = step2.querySelector('#gMatch').value;
        if (keyCol === '') { UI.toast('اختر عمود تعريف التلميذ', 'warn'); return; }
        runPreview(step2.querySelector('#gPrevOut'), headers, dataRows, map, Number(keyCol), how, fileName);
      });
      step2.querySelector('#gPrev').click();
    }

    function matchStudent(raw, how) {
      const v = String(raw == null ? '' : raw).trim();
      if (!v) return null;
      const lv = U.toLatin(v);
      if (how === 'seat' || how === 'auto') {
        const bySeat = pool.filter(p => String(p.st.seatNumber || '') === lv);
        if (bySeat.length === 1) return bySeat[0];
      }
      if (how === 'secret' || how === 'auto') {
        const bySecret = pool.filter(p => [p.st.secretCode1, p.st.secretCode2, p.st.code].filter(Boolean).map(x => String(x).trim()).includes(v));
        if (bySecret.length === 1) return bySecret[0];
      }
      if (how === 'name' || how === 'auto') {
        const byName = pool.filter(p => norm(p.st.name) === norm(v));
        if (byName.length === 1) return byName[0];
      }
      return null;
    }

    function runPreview(out, headers, dataRows, map, keyCol, how, fileName) {
      const rows = [];
      const seen = new Set();
      dataRows.forEach((r, idx) => {
        const raw = r[keyCol];
        const hit = matchStudent(raw, how);
        const errs = [];
        if (!String(raw == null ? '' : raw).trim()) errs.push('خانة التعريف فاضية');
        else if (!hit) errs.push('التلميذ غير موجود في النطاق');
        else if (seen.has(hit.st.id)) errs.push('التلميذ مكرر في الملف');
        if (hit) seen.add(hit.st.id);
        const values = {};
        COLS.forEach(c => {
          if (map[c.key] === undefined || !rel(c)) return;
          const cellRaw = String(r[map[c.key]] == null ? '' : r[map[c.key]]).trim();
          if (cellRaw === '') { values[c.key] = null; return; }
          if (c.key === 'exam' && isAbsent(cellRaw)) { values[c.key] = 'غ'; return; }
          const v = Number(U.toLatin(cellRaw));
          if (!Number.isFinite(v)) { errs.push('قيمة غير رقمية في ' + (headers[map[c.key]] || c.key)); values[c.key] = null; return; }
          const max = c.key === 'exam' ? Grades.examMax(subject)
            : c.key === 'practical' ? Grades.pracMax(subject)
            : c.key === 'yearWorkTotal' ? Grades.ywMax(subject)
            : c.key === 'absenceDays' ? Grades.termDays(u.term)
            : Grades.compMax(subject, c.key);
          if (v < 0 || v > max) { errs.push(`${headers[map[c.key]] || c.key}: ${U.ar(v)} أكبر من ${U.ar(max)}`); values[c.key] = null; return; }
          values[c.key] = v;
        });
        rows.push({ idx: idx + 2, raw, hit, errs, values });
      });

      const good = rows.filter(r => !r.errs.length);
      const bad = rows.filter(r => r.errs.length);
      out.innerHTML = `
        <div class="stats">
          ${UI.stat('صفوف الملف', U.ar(rows.length))}
          ${UI.stat('صالح للحفظ', U.ar(good.length), 'يتحفظ بعد موافقتك', 'ok')}
          ${UI.stat('فيه أخطاء', U.ar(bad.length), 'لن يُحفظ', bad.length ? 'warn' : 'ok')}
        </div>
        <div class="table-wrap" style="max-height:320px;overflow:auto"><table class="tbl compact">
          <thead><tr><th class="num">صف</th><th>التعريف</th><th>التلميذ المطابق</th><th>الفصل</th>
            ${COLS.filter(c => map[c.key] !== undefined && rel(c)).map(c => `<th class="num">${U.esc(headers[map[c.key]] || c.key)}</th>`).join('')}
            <th>الحالة</th></tr></thead>
          <tbody>${rows.map(r => `<tr class="${r.errs.length ? 'muted' : ''}">
            <td class="num">${U.ar(r.idx)}</td>
            <td>${U.esc(r.raw)}</td>
            <td>${r.hit ? U.esc(r.hit.st.name) : '—'}</td>
            <td>${r.hit ? U.esc(r.hit.c.name) : '—'}</td>
            ${COLS.filter(c => map[c.key] !== undefined && rel(c)).map(c => `<td class="num">${r.values[c.key] === 'غ' ? 'غ' : (r.values[c.key] === null ? '' : U.ar(r.values[c.key]))}</td>`).join('')}
            <td>${r.errs.length ? UI.badge('خطأ', 'bad') + ' <span class="tiny">' + U.esc(r.errs.join(' · ')) + '</span>' : UI.badge('صالح', 'ok')}</td>
          </tr>`).join('')}</tbody></table></div>
        <div class="row" style="margin-top:12px">
          <button class="btn btn-primary" id="gSave" ${good.length ? '' : 'disabled'}>حفظ ${U.ar(good.length)} صفاً صالحاً</button>
          <button class="btn" id="gDlErr" ${bad.length ? '' : 'disabled'}>تنزيل تقرير الأخطاء CSV</button>
        </div>`;

      out.querySelector('#gDlErr').addEventListener('click', () => {
        const head = ['صف', 'التعريف', 'الخطأ'];
        const lines = [head.join(',')].concat(bad.map(r => [r.idx, '"' + String(r.raw).replace(/"/g, '""') + '"', '"' + r.errs.join(' · ').replace(/"/g, '""') + '"'].join(',')));
        U.download('تقرير-أخطاء-الاستيراد.csv', '\ufeff' + lines.join('\r\n'), 'text/csv;charset=utf-8');
      });

      out.querySelector('#gSave').addEventListener('click', async () => {
        const now = new Date().toISOString();
        const who = App.state.user ? (App.state.user.displayName || App.state.user.username) : '';
        let n = 0;
        for (const r of good) {
          const st = r.hit.st, c = r.hit.c;
          const id = Grades.recId(st.id, subject.id, u.term);
          let rec = Grades.gradesOf().find(g => g.id === id);
          if (!rec) rec = { id, studentId: st.id, classId: c.id, subjectId: subject.id, grade: c.grade || '', term: u.term,
            mode: u.mode, comp: { monthly: null, behavior: null, homework: null, weekly: null }, yearWorkTotal: null, practical: null, exam: null, examAbsent: false, absenceDays: null };
          const v = r.values;
          if (v.monthly !== undefined || v.behavior !== undefined || v.homework !== undefined || v.weekly !== undefined) {
            rec.comp = rec.comp || {};
            ['monthly', 'behavior', 'homework', 'weekly'].forEach(k => { if (v[k] !== undefined && v[k] !== null) rec.comp[k] = v[k]; });
            rec.mode = 'detailed';
          }
          if (v.yearWorkTotal !== undefined && v.yearWorkTotal !== null) { rec.yearWorkTotal = v.yearWorkTotal; rec.mode = 'combined'; }
          if (v.practical !== undefined && v.practical !== null) rec.practical = v.practical;
          if (v.exam !== undefined && v.exam !== null) { rec.exam = v.exam === 'غ' ? null : v.exam; rec.examAbsent = v.exam === 'غ'; }
          if (v.absenceDays !== undefined && v.absenceDays !== null) rec.absenceDays = v.absenceDays;
          if (rec.mode === 'detailed' && ['monthly', 'behavior', 'homework', 'weekly'].every(k => Grades.num((rec.comp || {})[k]) !== null)) {
            rec.yearWorkTotal = Grades.COMPS.reduce((a, c2) => a + (Grades.num(rec.comp[c2.key]) || 0), 0);
          }
          rec.updatedAt = now; rec.updatedBy = who;
          await DB.put('grades', rec);
          const i = Grades.gradesOf().findIndex(g => g.id === rec.id);
          if (i >= 0) App.state.grades[i] = rec; else App.state.grades.push(rec);
          n++;
        }
        await App.log('استيراد درجات من ملف', 'grades', subject.id,
          `${subject.name} — ${Grades.label()} — الملف: ${fileName}`, '', `${n} صفاً، ${bad.length} صف مرفوض`);
        m.close();
        UI.toast(`تم حفظ ${U.ar(n)} صفاً` + (bad.length ? ` — ${U.ar(bad.length)} صف مرفوض` : ''), 'ok', 4500);
        App.render();
      });
    }
  };
})();
