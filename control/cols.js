/* ================= اختيار أعمدة الطباعة =================
   كل كشف بيعرّف أعمدته، والمستخدم يقدر يقفل/يفتح أي عمود.
   الاختيار بيتحفظ لكل شاشة على حدة في المتصفح (localStorage) وبيرجع بعد إعادة التحميل.
   العمود الإجباري (زي اسم التلميذ) مينفعش يتشال، وترتيب الأعمدة بيفضل زي تعريفه.
*/
window.Cols = (function () {
  const KEY = (id) => 'menshawy:cols:' + id;

  /* التخزين: { keys: الأعمدة الظاهرة, known: كل الأعمدة اللي كانت موجودة وقت الحفظ }
     عشان أي عمود جديد يتضاف للكشف يظهر لوحده، من غير ما نرجّع الأعمدة اللي المستخدم قفلها بنفسه.
     أي اختيار محفوظ بالصيغة القديمة (مصفوفة) بيتجاهل مرة واحدة ويرجع للأعمدة الافتراضية. */
  function load(id) {
    try {
      const raw = localStorage.getItem(KEY(id));
      if (!raw) return null;
      const o = JSON.parse(raw);
      if (!o || Array.isArray(o) || !Array.isArray(o.keys)) return null;
      return { keys: o.keys, known: Array.isArray(o.known) ? o.known : [] };
    } catch (e) { return null; }
  }

  function save(id, keys, cols) {
    try {
      localStorage.setItem(KEY(id), JSON.stringify({
        keys: keys || [],
        known: (cols || []).map((c) => c.key)
      }));
    } catch (e) { /* لا شيء */ }
  }

  /* الأعمدة المفعّلة بترتيب التعريف، مع ضمان الأعمدة الإجبارية */
  function enabled(id, cols) {
    const all = cols || [];
    const saved = load(id);
    if (!saved) return all.filter((c) => !c.defaultOff).map((c) => c.key);
    const out = all.filter((c) => saved.keys.includes(c.key) || !saved.known.includes(c.key)).map((c) => c.key);
    all.forEach((c) => { if (c.required && !out.includes(c.key)) out.unshift(c.key); });
    return out;
  }

  function active(id, cols) {
    const keys = enabled(id, cols);
    return (cols || []).filter((c) => keys.includes(c.key));
  }

  /* زرار «أعمدة الطباعة» */
  function buttonHTML(id, extraClass) {
    return `<button class="btn ${extraClass || ''}" type="button" data-cols-btn="${id}">أعمدة الطباعة</button>`;
  }

  /* نافذة الاختيار */
  function open(id, cols, onChange) {
    const keys = enabled(id, cols);
    const body = `<div class="alert alert-info">اختار الأعمدة اللي تظهر في الطباعة والتصدير. الاختيار بيتحفظ للكشف ده لوحده، وأي عمود جديد يتضاف للكشف بيظهر لوحده.</div>
      <div class="cols-list">
        ${cols.map((c) => `<label class="check cols-row">
          <input type="checkbox" data-col-key="${c.key}" ${keys.includes(c.key) ? 'checked' : ''} ${c.required ? 'disabled' : ''}>
          <span>${U.esc(c.label)}${c.required ? ' <span class="badge badge-mute">إجباري</span>' : ''}</span>
        </label>`).join('')}
      </div>`;
    const m = UI.modal({
      title: 'أعمدة الطباعة',
      narrow: true,
      body,
      footer: `<button class="btn" data-cancel>إلغاء</button>
        <button class="btn btn-ghost" data-reset>إرجاع كل الأعمدة</button>
        <button class="btn btn-primary" data-ok>حفظ</button>`
    });
    m.foot.querySelector('[data-cancel]').addEventListener('click', () => m.close());
    m.foot.querySelector('[data-reset]').addEventListener('click', () => {
      save(id, cols.map((c) => c.key), cols);
      m.close();
      if (onChange) onChange();
      UI.toast('تم إرجاع كل الأعمدة', 'ok', 2000);
    });
    m.foot.querySelector('[data-ok]').addEventListener('click', () => {
      const picked = [];
      m.body.querySelectorAll('[data-col-key]').forEach((cb) => {
        if (cb.checked) picked.push(cb.dataset.colKey);
      });
      // الترتيب زي تعريف الكشف
      const ordered = cols.map((c) => c.key).filter((k) => picked.includes(k));
      cols.forEach((c) => { if (c.required && !ordered.includes(c.key)) ordered.unshift(c.key); });
      save(id, ordered, cols);
      m.close();
      if (onChange) onChange();
      UI.toast(`اتحفظ اختيار ${U.ar(ordered.length)} عمود`, 'ok', 2200);
    });
  }

  /* ربط كل أزرار الأعمدة الظاهرة في الشاشة الحالية */
  function bindAll(registry) {
    document.querySelectorAll('[data-cols-btn]').forEach((btn) => {
      const id = btn.dataset.colsBtn;
      const def = registry[id];
      if (!def) return;
      btn.addEventListener('click', () => open(id, def.cols, def.onChange));
    });
  }

  function reset(id) {
    try { localStorage.removeItem(KEY(id)); } catch (e) { /* لا شيء */ }
  }

  return { enabled, active, load, save, open, buttonHTML, bindAll, reset };
})();
