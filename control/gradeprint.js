/* ================= كشوف الرصد للطباعة ================= */
window.Screens = window.Screens || {};

const GradePrint = (function () {
  function idCell(st, idCol) {
    if (idCol === 'secret') return `<td class="c-secret">${U.esc(st.secretCode1 || st.secretCode2 || st.code || '—')}</td>`;
    if (idCol === 'seat') return `<td class="c-seat">${st.seatNumber ? U.ar(st.seatNumber) : '—'}</td>`;
    return `<td class="c-name">${U.esc(st.name)}</td>`;
  }
  function idHead(idCol) {
    return idCol === 'secret' ? 'الرقم السري' : idCol === 'seat' ? 'رقم الجلوس' : 'اسم التلميذ';
  }

  function page(subject, classObj, term, opts) {
    const list = Grades.classStudents(classObj.id);
    const comps = Grades.COMPS;
    const filled = opts.filled;
    const recs = list.map(st => Grades.gradesOf().find(g => g.id === Grades.recId(st.id, subject.id, term)) || null);
    const hasPrac = Grades.pracMax(subject) > 0;
    const hasExam = Grades.examMax(subject) > 0;

    const head = `<tr>
      <th style="width:5%">م</th>
      <th style="width:${opts.idCol === 'name' ? '24' : '11'}%">${idHead(opts.idCol)}</th>
      ${comps.map(c => `<th style="width:8%">${U.esc(c.label)}<span class="p-max">من ${U.ar(Grades.compMax(subject, c.key))}</span></th>`).join('')}
      <th style="width:8%">أعمال السنة<span class="p-max">من ${U.ar(Grades.ywMax(subject))}</span></th>
      ${hasPrac ? `<th style="width:7%">العملي<span class="p-max">من ${U.ar(Grades.pracMax(subject))}</span></th>` : ''}
      ${hasExam ? `<th style="width:8%">الامتحان<span class="p-max">من ${U.ar(Grades.examMax(subject))}</span></th>` : ''}
      <th style="width:7%">المجموع</th>
      <th style="width:7%">أيام الغياب</th>
      ${filled ? '' : '<th style="width:9%">توقيع المدرس</th>'}
    </tr>`;

    const rows = list.map((st, i) => {
      const rec = recs[i];
      const v = (x) => (rec && x !== null && x !== undefined) ? U.ar(x) : '';
      const comp = (rec && rec.comp) || {};
      const yw = rec ? Grades.recYwPartial(rec, subject) : null;
      const total = rec ? ((yw || 0) + (Grades.num(rec.practical) || 0) + (rec.examAbsent ? 0 : (Grades.num(rec.exam) || 0))) : null;
      return `<tr>
        <td class="c-num">${U.ar(i + 1)}</td>
        ${idCell(st, opts.idCol)}
        ${comps.map(c => `<td class="c-num">${filled ? v(Grades.num(comp[c.key])) : ''}</td>`).join('')}
        <td class="c-num b">${filled ? v(yw) : ''}</td>
        ${hasPrac ? `<td class="c-num">${filled ? v(Grades.num(rec && rec.practical)) : ''}</td>` : ''}
        ${hasExam ? `<td class="c-num">${filled ? (rec && rec.examAbsent ? 'غ' : v(Grades.num(rec && rec.exam))) : ''}</td>` : ''}
        <td class="c-num b">${filled ? v(total) : ''}</td>
        <td class="c-num">${filled ? v(Grades.num(rec && rec.absenceDays)) : ''}</td>
        ${filled ? '' : '<td></td>'}
      </tr>`;
    }).join('');

    const sums = comps.map(c => {
      const vals = recs.map(r => Grades.num(r && (r.comp || {})[c.key])).filter(x => x !== null);
      return { sum: vals.reduce((a, b) => a + b, 0), n: vals.length };
    });
    const ywVals = recs.map(r => (r ? Grades.recYwPartial(r, subject) : null)).filter(x => x !== null);
    const exVals = recs.filter(r => r && !r.examAbsent).map(r => Grades.num(r.exam)).filter(x => x !== null);
    const foot = filled ? `<tfoot><tr>
      <td colspan="2" class="c-foot">المجموع</td>
      ${sums.map(s => `<td class="c-num b">${U.ar(s.sum)}</td>`).join('')}
      <td class="c-num b">${U.ar(ywVals.reduce((a, b) => a + b, 0))}</td>
      ${hasPrac ? `<td class="c-num b">${U.ar(recs.reduce((a, r) => a + (Grades.num(r && r.practical) || 0), 0))}</td>` : ''}
      ${hasExam ? `<td class="c-num b">${U.ar(exVals.reduce((a, b) => a + b, 0))}</td>` : ''}
      <td class="c-num b">${U.ar(recs.reduce((a, r) => a + (r ? ((Grades.recYwPartial(r, subject) || 0) + (Grades.num(r.practical) || 0) + (r.examAbsent ? 0 : (Grades.num(r.exam) || 0))) : 0), 0))}</td>
      <td class="c-num b">${U.ar(recs.reduce((a, r) => a + (Grades.num(r && r.absenceDays) || 0), 0))}</td>
    </tr>
    <tr><td colspan="2" class="c-foot">المتوسط</td>
      ${sums.map(s => `<td class="c-num">${s.n ? U.ar(Math.round((s.sum / s.n) * 10) / 10) : '—'}</td>`).join('')}
      <td class="c-num">${ywVals.length ? U.ar(Math.round((ywVals.reduce((a, b) => a + b, 0) / ywVals.length) * 10) / 10) : '—'}</td>
      ${hasPrac ? '<td></td>' : ''}
      ${hasExam ? `<td class="c-num">${exVals.length ? U.ar(Math.round((exVals.reduce((a, b) => a + b, 0) / exVals.length) * 10) / 10) : '—'}</td>` : ''}
      <td colspan="${hasExam ? 2 : 1}"></td>
    </tr></tfoot>` : '';

    return `<div class="page gp-page${filled ? '' : ' gp-blank'}">
      ${Print.head((filled ? 'كشف رصد درجات — ' : 'كشف رصد فاضي — ') + subject.name,
        `الفصل: ${U.esc(classObj.name)} — الترم ${U.ar(term)} — عدد التلاميذ: ${U.ar(list.length)} — ${opts.idCol === 'secret' ? 'بالرقم السري' : opts.idCol === 'seat' ? 'برقم الجلوس' : 'بالأسماء'}`)}
      <table class="p-tbl gp-tbl"><thead>${head}</thead><tbody>${rows || '<tr><td colspan="12">لا يوجد تلاميذ</td></tr>'}</tbody>${foot}</table>
      <div class="p-sign gp-sign">
        <div>مدرس المادة: ................</div>
        <div>رئيس الكنترول: ${U.esc((App.state.settings || {}).controlHead || '................')}</div>
        <div>مدير المدرسة: ${U.esc((App.state.settings || {}).principal || '................')}</div>
      </div>
    </div>`;
  }

  function open(subject, classes, term, opts) {
    if (!subject) return UI.toast('اختر مادة', 'warn');
    const html = classes.map(c => page(subject, c, term, opts || {})).join('');
    Print.open(html);
  }

  return { open, page };
})();
