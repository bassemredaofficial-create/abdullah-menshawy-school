/* ================= مركز الطباعة ================= */
window.Screens = window.Screens || {};
window.Actions = window.Actions || {};

const Print = (function () {
  const st = () => App.state.settings;

  function head(title, extra) {
    const s = st();
    return `<div class="p-head">
      <div class="p-gov">مديرية التربية والتعليم بمحافظة ${U.esc(s.governorate)} — إدارة ${U.esc(s.administration)} التعليمية</div>
      <div class="p-school">${U.esc(s.schoolName)}</div>
      <div class="p-gov">العام الدراسي ${U.esc(U.ar(s.academicYear))}</div>
      <div class="p-title">${U.esc(title)}</div>
      ${extra ? `<div class="p-gov">${extra}</div>` : ''}
    </div>`;
  }

  function sign() {
    const s = st();
    return `<div class="p-sign">
      <div>مسئول الحاسب: ${U.esc(s.computerOfficer || '................')}</div>
      <div>رئيس الكنترول: ${U.esc(s.controlHead || '................')}</div>
      <div>مدير المدرسة: ${U.esc(s.principal || '................')}</div>
    </div>`;
  }

  function studentsOfCommittee(c) {
    return App.state.students
      .filter(s => s.committeeId === c.id && (s.status || 'مقيد') !== 'محوَّل خارجاً')
      .sort((a, b) => (a.seatNumber || 0) - (b.seatNumber || 0));
  }

  function attendancePages(committees) {
    return committees.map(c => {
      const list = studentsOfCommittee(c);
      const half = Math.ceil(list.length / 2);
      const col = (arr, start) => `<table class="p-tbl">
        <thead><tr><th style="width:8%">م</th><th>اسم التلميذ</th><th style="width:14%">رقم الجلوس</th><th style="width:12%">الديانة</th><th style="width:14%">حالة القيد</th><th style="width:8%">دمج</th><th style="width:14%">توقيع</th></tr></thead>
        <tbody>${arr.map((s, i) => `<tr>
          <td>${U.ar(start + i)}</td>
          <td class="name">${U.esc(s.name)}</td>
          <td>${s.seatNumber ? U.ar(s.seatNumber) : ''}</td>
          <td>${U.esc(s.religion || '')}</td>
          <td>${U.esc(s.enrollmentStatus || '')}</td>
          <td>${s.inclusion ? '✓' : ''}</td>
          <td></td>
        </tr>`).join('')}</tbody>
      </table>`;
      return `<div class="page att-sheet">
        ${head('كشف مناداة لجنة رقم ' + U.ar(c.number), `المقر: ${U.esc(c.location || '................')} — من رقم ${c.fromSeat ? U.ar(c.fromSeat) : '....'} إلى رقم ${c.toSeat ? U.ar(c.toSeat) : '....'} — العدد: ${U.ar(list.length)}`)}
        <div class="p-cols">
          <div>${col(list.slice(0, half), 1)}</div>
          <div>${col(list.slice(half), half + 1)}</div>
        </div>
        ${sign()}
      </div>`;
    }).join('');
  }

  function seatCard(s) {
    const c = App.state.committees.find(x => x.id === s.committeeId);
    const cls = App.state.classes.find(x => x.id === s.classId);
    return `<div class="seat-card">
      <div class="sc-school">${U.esc(st().schoolName)}<br>العام الدراسي ${U.esc(U.ar(st().academicYear))}</div>
      <div class="sc-name">${U.esc(s.name)}</div>
      <div class="sc-row"><span>الفصل: ${U.esc(cls ? cls.name : '—')}</span><span>اللجنة: ${c ? U.ar(c.number) : '—'}</span></div>
      <div class="sc-big">${s.seatNumber ? U.ar(s.seatNumber) : '—'}</div>
      <div class="sc-note">رقم الجلوس</div>
    </div>`;
  }

  function seatCardPages(students) {
    const perPage = 6;
    const pages = [];
    for (let i = 0; i < students.length; i += perPage) {
      const chunk = students.slice(i, i + perPage);
      pages.push(`<div class="page">
        ${head('كروت أرقام الجلوس')}
        <div class="card-grid">${chunk.map(seatCard).join('')}</div>
      </div>`);
    }
    return pages.join('');
  }

  function examCard(s) {
    const c = App.state.committees.find(x => x.id === s.committeeId);
    const cls = App.state.classes.find(x => x.id === s.classId);
    const sch = App.state.schedule.slice().sort((a, b) => (a.date || '').localeCompare(b.date || ''));
    const rows = sch.map(r => {
      const sub = App.state.subjects.find(x => x.id === r.subjectId);
      return `<tr><td>${U.esc(r.day || '')}</td><td>${r.date ? U.fmtDateShort(r.date) : ''}</td><td>${U.esc(sub ? sub.name : '')}</td><td>${U.esc(r.from || '')}</td><td>${U.esc(r.to || '')}</td></tr>`;
    }).join('') || '<tr><td colspan="5">لم يُدخل الجدول بعد</td></tr>';
    return `<div class="exam-card">
      <div class="ec-head">${U.esc(st().schoolName)} — ${U.esc(U.ar(st().academicYear))}<br><b>كارت الجلوس والجدول</b></div>
      <div class="ec-name">${U.esc(s.name)}</div>
      <div class="sc-row" style="display:flex;justify-content:space-between;font-size:9px;margin-bottom:2mm">
        <span>الفصل: ${U.esc(cls ? cls.name : '—')}</span>
        <span>اللجنة: ${c ? U.ar(c.number) : '—'}${c && c.location ? ' — ' + U.esc(c.location) : ''}</span>
        <span>رقم الجلوس: <b>${s.seatNumber ? U.ar(s.seatNumber) : '—'}</b></span>
      </div>
      <table><thead><tr><th>اليوم</th><th>التاريخ</th><th>المادة</th><th>من</th><th>إلى</th></tr></thead><tbody>${rows}</tbody></table>
      <div style="display:flex;justify-content:space-between;font-size:8px;margin-top:2mm">
        <span>مسئول الحاسب</span><span>مدير المدرسة</span>
      </div>
    </div>`;
  }

  function examCardPages(students) {
    const perPage = 4;
    const pages = [];
    for (let i = 0; i < students.length; i += perPage) {
      const chunk = students.slice(i, i + perPage);
      pages.push(`<div class="page">
        ${head('كارت الجلوس والجدول')}
        <div class="card-grid two">${chunk.map(examCard).join('')}</div>
      </div>`);
    }
    return pages.join('');
  }

  function classListPage(cls, students) {
    const half = Math.ceil(students.length / 2);
    const col = (arr, start) => `<table class="p-tbl">
      <thead><tr><th style="width:8%">م</th><th>اسم التلميذ</th><th style="width:14%">رقم الجلوس</th><th style="width:10%">النوع</th><th style="width:12%">الديانة</th></tr></thead>
      <tbody>${arr.map((s, i) => `<tr><td>${U.ar(start + i)}</td><td class="name">${U.esc(s.name)}</td><td>${s.seatNumber ? U.ar(s.seatNumber) : ''}</td><td>${U.esc(s.gender || '')}</td><td>${U.esc(s.religion || '')}</td></tr>`).join('')}</tbody></table>`;
    return `<div class="page">
      ${head('كشف تلاميذ الفصل ' + cls.name, `عدد التلاميذ: ${U.ar(students.length)}`)}
      <div class="p-cols"><div>${col(students.slice(0, half), 1)}</div><div>${col(students.slice(half), half + 1)}</div></div>
      ${sign()}
    </div>`;
  }

  function open(html) {
    const root = document.getElementById('printRoot');
    root.innerHTML = `<div class="print-bar">
      <button class="btn btn-primary" onclick="window.print()">طباعة</button>
      <button class="btn" onclick="Print.close()">إغلاق</button>
      <span class="badge badge-gold" style="align-self:center">معاينة قبل الطباعة — A4</span>
    </div>` + html;
    root.classList.add('on');
    root.scrollTop = 0;
  }

  function close() {
    const root = document.getElementById('printRoot');
    root.classList.remove('on');
    root.innerHTML = '';
  }

  return { open, close, head, sign, attendancePages, seatCardPages, examCardPages, classListPage, studentsOfCommittee };
})();

(function () {
  Screens.print = function () {
    const committees = App.state.committees.slice().sort((a, b) => a.number - b.number);
    const active = App.state.students.filter(s => (s.status || 'مقيد') !== 'محوَّل خارجاً');
    const seated = active.filter(s => s.seatNumber != null);
    const classes = App.state.classes.slice();

    return `
    <div class="alert alert-info">كل صفحة بمقاس A4 جاهزة للطباعة. تظهر معاينة قبل الطباعة، ويمكن الطباعة لكل اللجان أو لجنة واحدة.</div>

    <div class="stats">
      ${UI.stat('لجان جاهزة للطباعة', U.ar(committees.length), committees.length ? 'كشف مناداة لكل لجنة' : 'لا توجد لجان', committees.length ? 'ok' : 'warn')}
      ${UI.stat('كروت أرقام الجلوس', U.ar(seated.length), '٦ كروت في الصفحة')}
      ${UI.stat('كروت الجلوس والجدول', U.ar(seated.length), App.state.schedule.length ? 'الجدول مُدخل' : 'أدخل الجدول الامتحاني', App.state.schedule.length ? 'ok' : 'warn')}
      ${UI.stat('كشوف الفصول', U.ar(classes.length), 'كشف تلاميذ لكل فصل')}
    </div>

    <div class="card">
      <div class="card-head"><div><h3>كشوف المناداة</h3><div class="sub">كشف لكل لجنة بعمودين في الصفحة</div></div></div>
      <div class="card-body">
        <div class="row">
          <select class="inline" id="prCommittee">
            <option value="all">كل اللجان (${U.ar(committees.length)})</option>
            ${committees.map(c => `<option value="${c.id}">لجنة ${U.ar(c.number)} — ${U.esc(c.location || '')}</option>`).join('')}
          </select>
          <button class="btn btn-primary" data-action="print-attendance">معاينة وطباعة</button>
        </div>
      </div>
    </div>

    <div class="card">
      <div class="card-head"><div><h3>كروت أرقام الجلوس</h3><div class="sub">٦ كروت في الصفحة الواحدة</div></div></div>
      <div class="card-body">
        <div class="row">
          <select class="inline" id="prSeatScope">
            <option value="all">كل التلاميذ (${U.ar(seated.length)})</option>
            ${classes.map(c => `<option value="${c.id}">فصل ${U.esc(c.name)}</option>`).join('')}
          </select>
          <button class="btn btn-primary" data-action="print-seatcards">معاينة وطباعة</button>
        </div>
      </div>
    </div>

    <div class="card">
      <div class="card-head"><div><h3>كارت الجلوس والجدول</h3><div class="sub">٤ كروت في الصفحة، ويظهر فيها الجدول الامتحاني</div></div></div>
      <div class="card-body">
        <div class="row">
          <select class="inline" id="prExamScope">
            <option value="all">كل التلاميذ (${U.ar(seated.length)})</option>
            ${classes.map(c => `<option value="${c.id}">فصل ${U.esc(c.name)}</option>`).join('')}
          </select>
          <button class="btn btn-primary" data-action="print-examcards">معاينة وطباعة</button>
        </div>
      </div>
    </div>

    <div class="card">
      <div class="card-head"><div><h3>كشوف تلاميذ الفصول</h3><div class="sub">كشف أسماء كل فصل بعمودين</div></div></div>
      <div class="card-body">
        <div class="row">
          <select class="inline" id="prClassScope">
            ${classes.map(c => `<option value="${c.id}">فصل ${U.esc(c.name)}</option>`).join('')}
          </select>
          <button class="btn btn-primary" data-action="print-classlist">معاينة وطباعة</button>
        </div>
      </div>
    </div>`;
  };

  Actions['print-attendance'] = function () {
    const sel = document.getElementById('prCommittee').value;
    const committees = App.state.committees.slice().sort((a, b) => a.number - b.number)
      .filter(c => sel === 'all' || c.id === sel);
    if (!committees.length) return UI.toast('لا توجد لجان', 'warn');
    const empty = committees.filter(c => !Print.studentsOfCommittee(c).length);
    if (empty.length) UI.toast(`تنبيه: ${U.ar(empty.length)} لجنة بدون تلاميذ`, 'warn', 4200);
    Print.open(Print.attendancePages(committees));
  };

  function scopeStudents(sel) {
    return App.state.students
      .filter(s => (s.status || 'مقيد') !== 'محوَّل خارجاً' && s.seatNumber != null)
      .filter(s => sel === 'all' || s.classId === sel)
      .sort((a, b) => (a.seatNumber || 0) - (b.seatNumber || 0));
  }

  Actions['print-seatcards'] = function () {
    const list = scopeStudents(document.getElementById('prSeatScope').value);
    if (!list.length) return UI.toast('لا يوجد تلاميذ بأرقام جلوس. وزّع أرقام الجلوس أولاً.', 'warn', 4000);
    Print.open(Print.seatCardPages(list));
  };

  Actions['print-examcards'] = function () {
    const list = scopeStudents(document.getElementById('prExamScope').value);
    if (!list.length) return UI.toast('لا يوجد تلاميذ بأرقام جلوس. وزّع أرقام الجلوس أولاً.', 'warn', 4000);
    if (!App.state.schedule.length) UI.toast('الجدول الامتحاني فارغ، سيظهر خالياً', 'warn', 4000);
    Print.open(Print.examCardPages(list));
  };

  Actions['print-classlist'] = function () {
    const id = document.getElementById('prClassScope').value;
    const cls = App.state.classes.find(c => c.id === id);
    if (!cls) return UI.toast('اختر فصلاً', 'warn');
    const list = App.state.students.filter(s => s.classId === id && (s.status || 'مقيد') !== 'محوَّل خارجاً')
      .sort((a, b) => (a.sequence || 0) - (b.sequence || 0));
    if (!list.length) return UI.toast('هذا الفصل ليس به تلاميذ', 'warn');
    Print.open(Print.classListPage(cls, list));
  };
})();
