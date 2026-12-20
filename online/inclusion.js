/* ================= تدقيق الدمج والمعيدين =================
   قسم ١: تدقيق الدمج — يستورد ملف «دمج» الرسمي، يطابق بالرقم القومي
   (وبعده الكود)، ويطلع ٣ حالات: مطابق ومعلَّم، مطابق ومش معلَّم، مش موجود.
   قبل التطبيق يعرض ملخص (كام هيتعلّم، كام هيتحدّث، كام مش موجود).
   قسم ٢: تدقيق المعيدين — تقرير من بيانات البرنامج + مقارنة اختيارية
   بملف بيانات الطلاب (عمود القيد) + تصدير Excel.
*/
window.Screens = window.Screens || {};
window.Actions = window.Actions || {};

window.Inclusion = (function () {
  const ui = () => (App.inclusionUI = App.inclusionUI || {
    rows: null, fileName: '', applied: false,
    studentsRows: null, studentsFileName: ''
  });

  /* النطاق: الصف الأول والثاني الإعدادي فقط — تالتة إعدادي خارج البرنامج */
  const outOfScopeText = (t) => /ثالث|تالت/.test(txt(t));
  const clsOutOfScope = (cls) => !!(cls && outOfScopeText(cls.grade));

  const digits = (v) => String(v == null ? '' : v).replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/\D/g, '');
  const txt = (v) => String(v == null ? '' : v).trim();
  /* إزالة التطويل والتشكيل قبل مطابقة العناوين (عناوين الملفات الرسمية فيها ــــ) */
  const clean = (v) => txt(v).replace(/\u0640/g, '').replace(/[\u064B-\u0652]/g, '');

  function normType(t) {
    const s = txt(t).replace(/ئ/g, 'ء').replace(/ى/g, 'ي');
    if (/بط/.test(s)) return 'بطء تعلم';
    if (/ذهن/.test(s)) return 'ذهنية بسيطة';
    if (!s) return '';
    return 'أخرى';
  }

  /* ---- قراءة ملف الدمج ---- */
  async function readInclusionFile(file) {
    const wb = await XLSXReader.readWorkbook(file);
    const out = [];
    (wb.sheets || []).forEach((sh) => {
      const rows = sh.rows || [];
      let hi = -1;
      for (let i = 0; i < Math.min(rows.length, 20); i++) {
        const line = rows[i].map(clean).join(' ');
        if (/الرقم القومي/.test(line) && /اسم/.test(line)) { hi = i; break; }
      }
      if (hi < 0) return;
      rows.slice(hi + 1).forEach((r) => {
        const cells = (r || []).map(txt);
        const cl = (r || []).map(clean);
        const joined = cl.join(' ');
        if (!joined.trim()) return;
        let nid = '', phone = '', code = '', name = '', grade = '', type = '', degree = '', religion = '';
        cells.forEach((v, i) => {
          const d = digits(v);
          if (d.length === 14) { if (!nid) nid = d; return; }
          if (/^01\d{9}$/.test(d)) { if (!phone) phone = d; return; }
          if (d && d.length >= 6 && d.length <= 10) { if (!code) code = d; return; }
          if (/مسلم|مسيح/.test(cl[i])) { if (!religion) religion = cl[i]; return; }
          if (/^(الاول|الأول|اول|أول|الاولى|الأولى|اولى)/.test(cl[i])) { grade = 'الأول'; return; }
          if (/^(الثاني|الثانى|ثاني|ثانى|تانية|الثانية)/.test(cl[i])) { grade = 'الثاني'; return; }
          if (/^(الثالث|ثالث|تالتة|الثالثة)/.test(cl[i])) { grade = 'الثالث'; return; }
          if (/بط|ذهن|إعاق|اعاق|توحد|سمع|بصر|حرك|صعوب|اضطراب/.test(cl[i])) { if (!type) type = cl[i]; return; }
          if (/^\d{1,3}$/.test(d) && d.length <= 3 && Number(d) >= 20) { if (!degree) degree = d; return; }
          const arabic = (cl[i].match(/[\u0621-\u064A ]/g) || []).length;
          if (arabic >= 8 && !/\d/.test(v)) { if (!name || cl[i].length > name.length) name = cl[i]; }
        });
        if (!degree) {
          const tIdx = cl.findIndex((v) => /بط|ذهن|إعاق|اعاق|توحد|سمع|بصر|حرك|صعوب|اضطراب/.test(v));
          if (tIdx > 0) {
            for (let k = tIdx - 1; k >= 0; k--) {
              const d = digits(cells[k]);
              if (d && d.length <= 3 && Number(d) >= 1 && Number(d) <= 100) { degree = d; break; }
            }
          }
        }
        if (!name || /^(م|الإجمالي|الاجمالي|المجموع|عدد)$/.test(name)) return;
        if (!nid && !code) return;
        out.push({
          name, nid, code, grade, religion, phone, degree,
          type: normType(type), rawType: type
        });
      });
    });
    return out;
  }

  function matchAll(rows) {
    const students = (App.state.students || []).filter((s) => (s.status || 'مقيد') !== 'محوَّل خارجاً');
    const byNid = new Map();
    const byCode = new Map();
    students.forEach((s) => {
      const n = digits(s.nationalId);
      if (n) byNid.set(n, s);
      const c = digits(s.code);
      if (c) byCode.set(c, s);
    });
    return rows.map((r) => {
      const s = (r.nid && byNid.get(r.nid)) || (r.code && byCode.get(digits(r.code))) || null;
      const how = s ? (r.nid && byNid.get(r.nid) ? 'الرقم القومي' : 'الكود') : '';
      const cls = s ? (App.state.classes || []).find((c) => c.id === s.classId) : null;
      const already = !!(s && s.inclusion);
      const same = s && already
        && (txt(s.inclusionType) === txt(r.type))
        && (txt(s.inclusionDegree) === txt(r.degree));
      const out = outOfScopeText(r.grade) || clsOutOfScope(cls);
      const state = out ? 'out' : (!s ? 'missing' : (already ? (same ? 'same' : 'update') : 'mark'));
      return { row: r, student: s, how, cls, state };
    });
  }

  function summary(matched) {
    const c = { mark: 0, update: 0, same: 0, missing: 0, out: 0 };
    matched.forEach((m) => { c[m.state] += 1; });
    return c;
  }

  /* ---- تطبيق الدمج ---- */
  async function applyInclusion() {
    const st = ui();
    if (!st.rows) return UI.toast('استورد ملف الدمج الأول', 'warn');
    const matched = matchAll(st.rows).filter((m) => m.state === 'mark' || m.state === 'update');
    if (!matched.length) return UI.toast('مفيش صفوف محتاجة تطبيق', 'warn');
    if (!App.can('edit')) return UI.toast('غير مسموح لك بالتعديل', 'bad');
    let n = 0;
    for (const m of matched) {
      const s = m.student;
      const obj = Object.assign({}, s, {
        inclusion: true,
        inclusionType: m.row.type || s.inclusionType || '',
        inclusionDegree: m.row.degree || s.inclusionDegree || '',
        guardianPhone: s.guardianPhone || m.row.phone || '',
        updatedAt: U.nowStamp()
      });
      await DB.put('students', obj);
      n++;
    }
    await App.reload();
    App.log('تدقيق الدمج', 'students', '', '', '', `${n} تلميذاً اتعلَّموا كدمج من ملف ${st.fileName}`);
    st.applied = true;
    UI.toast(`تم تعليم ${U.ar(n)} تلميذاً كدمج`, 'ok', 3500);
    App.render();
  }

  /* ---- قسم الدمج ---- */
  function inclusionSection() {
    const st = ui();
    if (!st.rows) {
      return `<div class="card">
        <div class="card-head"><div><h3>تدقيق الدمج</h3><div class="sub">استورد ملف «دمج» الرسمي، والبرنامج يطابق بالرقم القومي (وبعده الكود)</div></div></div>
        <div class="card-body">
          <div class="alert alert-info">الملف المتوقع: صف عناوين فيه «اسم التلميذ» و«الرقم القومي» و«نوع الإعاقة» و«درجة الإعاقة» (والكود ورقم الهاتف إن وُجدا).</div>
          <input type="file" id="incFile" accept=".xlsx,.xls,.csv">
          <div id="incFileMsg" class="small muted" style="margin-top:6px"></div>
        </div>
      </div>`;
    }
    const matched = matchAll(st.rows);
    const c = summary(matched);
    const markRows = matched.filter((m) => m.state === 'mark' || m.state === 'update');
    const missRows = matched.filter((m) => m.state === 'missing');
    const sameRows = matched.filter((m) => m.state === 'same');
    const outRows = matched.filter((m) => m.state === 'out');

    const line = (m) => `<tr>
      <td>${U.esc(m.row.name)}</td>
      <td>${U.esc(m.row.grade || '')}</td>
      <td class="num">${m.row.nid ? U.ar(m.row.nid) : '—'}</td>
      <td class="num">${m.row.code ? U.ar(m.row.code) : '—'}</td>
      <td>${U.esc(m.row.type || '—')}</td>
      <td class="num">${U.esc(m.row.degree || '—')}</td>
      <td>${m.student ? U.esc(m.student.name) : '<span class="badge badge-warn">مش موجود</span>'}</td>
      <td>${m.cls ? U.esc(m.cls.name) : '—'}</td>
      <td>${m.how ? UI.badge(m.how, 'ok') : '—'}</td>
    </tr>`;

    const table = (rows, title, kind) => rows.length ? `<h4 style="margin:14px 0 8px">${title} (${U.ar(rows.length)})</h4>
      <div class="table-wrap"><table class="tbl">
        <thead><tr><th>الاسم في الملف</th><th>الصف في الملف</th><th class="num">الرقم القومي</th><th class="num">الكود</th><th>نوع الإعاقة</th><th class="num">الدرجة</th><th>التلميذ في البرنامج</th><th>الفصل</th><th>طابق بـ</th></tr></thead>
        <tbody>${rows.map(line).join('')}</tbody></table></div>` : '';

    return `<div class="card">
      <div class="card-head"><div><h3>تدقيق الدمج</h3><div class="sub">ملف: ${U.esc(st.fileName)} — ${U.ar(st.rows.length)} صفاً</div></div>
        <div class="row" style="gap:8px">
          <button class="btn btn-ghost" data-action="inc-reset" type="button">ملف تاني</button>
          <button class="btn btn-primary" data-action="inc-apply" type="button"${markRows.length ? '' : ' disabled'}>تطبيق الدمج (${U.ar(markRows.length)})</button>
        </div>
      </div>
      <div class="card-body">
        <div class="stats" style="margin-bottom:12px">
          ${UI.stat('هيتعلَّم دمج', U.ar(c.mark), 'موجود في البرنامج ومش معلَّم')}
          ${UI.stat('هيتحدّث', U.ar(c.update), 'معلَّم بنوع/درجة مختلفة', 'warn')}
          ${UI.stat('مطابق بالفعل', U.ar(c.same), 'نفس النوع والدرجة')}
          ${UI.stat('مش موجود', U.ar(c.missing), 'مش في بيانات البرنامج', c.missing ? 'bad' : 'ok')}
          ${UI.stat('خارج النطاق', U.ar(c.out), 'تالتة إعدادي — خارج البرنامج', 'mute')}
        </div>
        ${st.applied ? '<div class="alert alert-ok">تم تطبيق الدمج على الملف ده.</div>' : ''}
        ${table(markRows, 'مطابق ويحتاج تعليم/تحديث', 'mark')}
        ${table(missRows, 'مش موجود في البرنامج', 'missing')}
        ${table(sameRows, 'مطابق ومعلَّم بالفعل', 'same')}
        ${table(outRows, 'خارج النطاق (تالتة إعدادي) — مستثنى', 'out')}
      </div>
    </div>`;
  }

  /* ---- قسم المعيدين ---- */
  const REP_COLS = [
    { key: 'no', label: 'م' },
    { key: 'grade', label: 'الصف' },
    { key: 'class', label: 'الفصل' },
    { key: 'name', label: 'اسم التلميذ', required: true },
    { key: 'seat', label: 'رقم الجلوس' },
    { key: 'nid', label: 'الرقم القومي' },
    { key: 'enroll', label: 'حالة القيد' }
  ];

  function repVal(x, c, i) {
    const st = x.student, cl = x.cls;
    switch (c.key) {
      case 'no': return U.ar(i + 1);
      case 'grade': return U.esc(cl ? cl.grade : '');
      case 'class': return U.esc(cl ? cl.name : '');
      case 'name': return U.esc(st.name || '');
      case 'seat': return st.seatNumber ? U.ar(st.seatNumber) : '—';
      case 'nid': return st.nationalId ? U.ar(st.nationalId) : '—';
      case 'enroll': return U.esc(st.enrollmentStatus || '');
      default: return '';
    }
  }

  function repeatersList() {
    const all = (App.state.students || []).filter((s) => (s.status || 'مقيد') !== 'محوَّل خارجاً')
      .filter((s) => !clsOutOfScope((App.state.classes || []).find((c) => c.id === s.classId)));
    return all.filter((s) => U.enrollNorm(s.enrollmentStatus) === 'معيد')
      .map((s) => {
        const cls = (App.state.classes || []).find((c) => c.id === s.classId);
        return { student: s, cls };
      })
      .sort((a, b) => {
        const ga = String(a.cls ? a.cls.grade : ''), gb = String(b.cls ? b.cls.grade : '');
        if (ga !== gb) return ga.localeCompare(gb, 'ar');
        const na = String(a.cls ? a.cls.name : ''), nb = String(b.cls ? b.cls.name : '');
        if (na !== nb) return na.localeCompare(nb, 'ar', { numeric: true });
        return U.compareNames(a.student.name, b.student.name);
      });
  }

  function fileRepeaters() {
    const st = ui();
    if (!st.studentsRows) return null;
    return st.studentsRows.filter((r) => U.enrollNorm(r.enrollment) === 'معيد');
  }

  function compareRepeaters() {
    const appList = repeatersList();
    const fileList = fileRepeaters();
    if (!fileList) return null;
    const byNid = new Map();
    appList.forEach((x) => { const n = digits(x.student.nationalId); if (n) byNid.set(n, x); });
    const fileNids = new Set(fileList.map((r) => digits(r.nid)).filter(Boolean));
    const onlyInFile = fileList.filter((r) => { const n = digits(r.nid); return n && !byNid.has(n); });
    const onlyInApp = appList.filter((x) => { const n = digits(x.student.nationalId); return n && !fileNids.has(n); });
    return { fileList, onlyInFile, onlyInApp };
  }

  async function readStudentsFile(file) {
    const wb = await XLSXReader.readWorkbook(file);
    const out = [];
    (wb.sheets || []).forEach((sh) => {
      const rows = sh.rows || [];
      let hi = -1;
      for (let i = 0; i < Math.min(rows.length, 20); i++) {
        const line = rows[i].map(clean).join(' ');
        if (/الرقم القومي/.test(line) && /القيد/.test(line)) { hi = i; break; }
      }
      if (hi < 0) return;
      const head = rows[hi].map(clean);
      const col = (re) => head.findIndex((h) => re.test(h));
      const cName = col(/اسم/), cNid = col(/قومي/), cEnroll = col(/القيد/), cCode = col(/كود/), cClass = col(/فصل/);
      rows.slice(hi + 1).forEach((r) => {
        const name = txt(r[cName]);
        const nid = digits(r[cNid]);
        if (!name || !nid) return;
        out.push({ name, nid, enrollment: txt(r[cEnroll]), code: txt(r[cCode]), className: txt(r[cClass]), sheet: sh.name });
      });
    });
    return out;
  }

  function repeatersSection() {
    const st = ui();
    const list = repeatersList();
    const cmp = compareRepeaters();
    const rows = list.map((x, i) => `<tr>
      <td class="num">${U.ar(i + 1)}</td>
      <td>${U.esc(x.cls ? x.cls.grade : '')}</td>
      <td>${U.esc(x.cls ? x.cls.name : '')}</td>
      <td><b>${U.esc(x.student.name)}</b></td>
      <td class="num">${x.student.seatNumber ? U.ar(x.student.seatNumber) : '—'}</td>
      <td class="num">${x.student.nationalId ? U.ar(x.student.nationalId) : '—'}</td>
      <td>${U.esc(x.student.enrollmentStatus || '')}</td>
    </tr>`).join('');

    return `<div class="card">
      <div class="card-head"><div><h3>تدقيق المعيدين</h3><div class="sub">كل تلميذ حالة قيده «معيد» في بيانات البرنامج</div></div>
        <div class="row" style="gap:8px">
          <button class="btn" data-action="rep-print" type="button">طباعة الكشف</button>
          <button class="btn btn-ghost" data-action="rep-excel" type="button">تصدير Excel</button>
          ${Cols.buttonHTML('repeaters')}
        </div>
      </div>
      <div class="card-body">
        <div class="stats" style="margin-bottom:12px">
          ${UI.stat('عدد المعيدين', U.ar(list.length), 'من بيانات البرنامج')}
          ${cmp ? UI.stat('في الملف مش في البرنامج', U.ar(cmp.onlyInFile.length), 'راجعهم', cmp.onlyInFile.length ? 'warn' : 'ok') : ''}
          ${cmp ? UI.stat('في البرنامج مش في الملف', U.ar(cmp.onlyInApp.length), 'راجعهم', cmp.onlyInApp.length ? 'warn' : 'ok') : ''}
        </div>
        <div class="alert alert-info">تقدر تستورد ملف «بيانات الطلاب» (فيه عمود «القيد») عشان البرنامج يقارن المعيدين بين الملف والبرنامج.</div>
        <input type="file" id="repFile" accept=".xlsx,.xls,.csv">
        <div class="small muted" style="margin:6px 0 10px">${st.studentsFileName ? 'الملف: ' + U.esc(st.studentsFileName) : ''}</div>
        ${list.length ? `<div class="table-wrap"><table class="tbl">
          <thead><tr><th class="num">م</th><th>الصف</th><th>الفصل</th><th>اسم التلميذ</th><th class="num">رقم الجلوس</th><th class="num">الرقم القومي</th><th>القيد</th></tr></thead>
          <tbody>${rows}</tbody></table></div>` : UI.emptyState('مفيش معيدين', 'مفيش تلميذ حالة قيده «معيد» في البيانات')}
        ${cmp && cmp.onlyInFile.length ? `<h4 style="margin:14px 0 8px">في الملف ومش معلَّم «معيد» في البرنامج (${U.ar(cmp.onlyInFile.length)})</h4>
          <div class="table-wrap"><table class="tbl"><thead><tr><th>اسم التلميذ</th><th class="num">الرقم القومي</th><th>الفصل في الملف</th><th>القيد في الملف</th></tr></thead>
          <tbody>${cmp.onlyInFile.map((r) => `<tr><td>${U.esc(r.name)}</td><td class="num">${U.ar(r.nid)}</td><td>${U.esc(r.className)}</td><td>${U.esc(r.enrollment)}</td></tr>`).join('')}</tbody></table></div>` : ''}
        ${cmp && cmp.onlyInApp.length ? `<h4 style="margin:14px 0 8px">معيد في البرنامج ومش في الملف (${U.ar(cmp.onlyInApp.length)})</h4>
          <div class="table-wrap"><table class="tbl"><thead><tr><th>اسم التلميذ</th><th class="num">الرقم القومي</th><th>الفصل</th></tr></thead>
          <tbody>${cmp.onlyInApp.map((x) => `<tr><td>${U.esc(x.student.name)}</td><td class="num">${x.student.nationalId ? U.ar(x.student.nationalId) : '—'}</td><td>${U.esc(x.cls ? x.cls.name : '')}</td></tr>`).join('')}</tbody></table></div>` : ''}
      </div>
    </div>`;
  }

  Screens.inclusion = function () {
    return `<div class="alert alert-info">الصفحة دي للتدقيق قبل الرصد: تطابق ملف الدمج الرسمي مع بيانات البرنامج، وتراجع المعيدين.</div>
      ${inclusionSection()}
      ${repeatersSection()}`;
  };

  App.bindInclusion = function () {
    Cols.bindAll({ repeaters: { cols: REP_COLS, onChange: () => App.render() } });
    const f = document.getElementById('incFile');
    if (f) f.addEventListener('change', async () => {
      const file = f.files[0];
      if (!file) return;
      const msg = document.getElementById('incFileMsg');
      if (msg) msg.textContent = 'جارٍ قراءة الملف…';
      try {
        const rows = await readInclusionFile(file);
        if (!rows.length) { UI.toast('مفيش صفوف دمج واضحة في الملف', 'bad', 4000); if (msg) msg.textContent = ''; return; }
        const st = ui();
        st.rows = rows; st.fileName = file.name; st.applied = false;
        App.render();
      } catch (err) {
        if (msg) msg.textContent = 'تعذّر قراءة الملف: ' + err.message;
      }
    });
    const rf = document.getElementById('repFile');
    if (rf) rf.addEventListener('change', async () => {
      const file = rf.files[0];
      if (!file) return;
      try {
        const rows = await readStudentsFile(file);
        if (!rows.length) { UI.toast('مفيش عمود «القيد» في الملف', 'bad', 4000); return; }
        const st = ui();
        st.studentsRows = rows; st.studentsFileName = file.name;
        App.render();
      } catch (err) {
        UI.toast('تعذّر قراءة الملف: ' + err.message, 'bad', 4000);
      }
    });
  };

  Actions['inc-reset'] = function () {
    const st = ui();
    st.rows = null; st.fileName = ''; st.applied = false;
    App.render();
  };
  Actions['inc-apply'] = applyInclusion;

  /* ---- طباعة/تصدير المعيدين ---- */
  function repeatersRows() {
    return repeatersList().map((x, i) => [i + 1, x.cls ? x.cls.grade : '', x.cls ? x.cls.name : '', x.student.name || '',
      x.student.seatNumber || '', x.student.nationalId || '', x.student.enrollmentStatus || 'معيد']);
  }

  Actions['rep-print'] = function () {
    const list = repeatersList();
    if (!list.length) return UI.toast('مفيش معيدين', 'warn');
    const cols = Cols.active('repeaters', REP_COLS);
    const head = cols.map((c) => `<th>${U.esc(c.label)}</th>`).join('');
    const body = list.map((x, i) => `<tr>${cols.map((c) => `<td${c.key === 'name' ? ' class="name"' : ''}>${repVal(x, c, i)}</td>`).join('')}</tr>`).join('');
    Print.open(`<div class="page">
      ${Print.head('كشف المعيدين', `العدد: ${U.ar(list.length)} تلميذاً`)}
      <table class="p-tbl"><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>
      ${Print.sign({ report: 'inclusion' })}</div>`);
  };

  Actions['rep-excel'] = function () {
    const list = repeatersList();
    if (!list.length) return UI.toast('مفيش معيدين', 'warn');
    const s2 = App.state.settings || {};
    const esc = (v) => String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;');
    const cols = Cols.active('repeaters', REP_COLS);
    const th = cols.map((c) => `<th style="border:1px solid #000;background:#e8e8e8">${esc(c.label)}</th>`).join('');
    const tr = list.map((x, i) => `<tr>${cols.map((c) => `<td style="border:1px solid #000;text-align:center">${repVal(x, c, i)}</td>`).join('')}</tr>`).join('');
    const html = `<html dir="rtl"><head><meta charset="utf-8"></head><body>
      <table cellspacing="0" cellpadding="4" style="font-family:Arial;font-size:10pt">
        <tr><td colspan="${cols.length}" style="text-align:center;font-size:13pt;font-weight:bold">كشف المعيدين</td></tr>
        <tr><td colspan="${cols.length}" style="text-align:center">${esc(s2.administration || '')} — ${esc(s2.schoolName || '')} — العام الدراسي ${esc(U.ar(s2.academicYear || ''))}م</td></tr>
        <tr>${th}</tr>${tr}
      </table></body></html>`;
    const blob = new Blob(['\ufeff' + html], { type: 'application/vnd.ms-excel;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'كشف المعيدين.xls';
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
    UI.toast('تم تصدير الكشف', 'ok');
  };

  return { readInclusionFile, matchAll, summary, repeatersList, readStudentsFile };
})();
