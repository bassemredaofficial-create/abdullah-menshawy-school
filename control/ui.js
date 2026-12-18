/* ================= واجهة: نوافذ، تنبيهات، مساعدات ================= */
const UI = (function () {
  const root = () => document.getElementById('modalRoot');
  const stack = [];

  function toast(message, kind, ms) {
    const box = document.getElementById('toastRoot');
    if (!box) return;
    const last = box.lastElementChild;
    if (last && last.dataset.text === String(message)) return;
    const el = document.createElement('div');
    el.className = 'toast ' + (kind || '');
    el.textContent = message;
    el.dataset.text = String(message);
    box.appendChild(el);
    while (box.children.length > 2) box.removeChild(box.firstElementChild);
    const life = ms || 3000;
    setTimeout(() => { el.style.opacity = '0'; el.style.transition = 'opacity .25s'; }, life - 260);
    setTimeout(() => el.remove(), life);
  }

  function modal(opts) {
    const back = document.createElement('div');
    back.className = 'modal-back';
    const box = document.createElement('div');
    box.className = 'modal' + (opts.wide ? ' wide' : '') + (opts.narrow ? ' narrow' : '');
    box.innerHTML = `
      <div class="modal-head">
        <h3>${U.esc(opts.title || '')}</h3>
        <button class="modal-x" type="button" aria-label="إغلاق">×</button>
      </div>
      <div class="modal-body">${opts.body || ''}</div>
      ${opts.footer ? `<div class="modal-foot">${opts.footer}</div>` : ''}`;
    back.appendChild(box);
    root().appendChild(back);
    const api = {
      el: box,
      back,
      body: box.querySelector('.modal-body'),
      foot: box.querySelector('.modal-foot'),
      close(result) {
        back.remove();
        const i = stack.indexOf(api);
        if (i >= 0) stack.splice(i, 1);
        if (opts.onClose) opts.onClose(result);
      }
    };
    box.querySelector('.modal-x').addEventListener('click', () => api.close());
    back.addEventListener('mousedown', e => {
      if (e.target === back && opts.dismissable !== false) api.close();
    });
    stack.push(api);
    if (opts.onMount) opts.onMount(api);
    if (U.arabizeInputs) U.arabizeInputs(box);
    const focusable = box.querySelector('input,select,textarea,button.btn-primary');
    if (focusable && opts.autofocus !== false) focusable.focus({ preventScroll: true });
    return api;
  }

  function closeAll() { stack.slice().forEach(m => m.close()); }

  function confirm(opts) {
    return new Promise(resolve => {
      const m = modal({
        title: opts.title || 'تأكيد',
        narrow: true,
        body: `<p>${opts.message || 'هل تريد المتابعة؟'}</p>${opts.detail ? `<div class="alert alert-warn">${opts.detail}</div>` : ''}`,
        footer: `<button class="btn ${opts.danger ? 'btn-danger' : 'btn-primary'}" data-ok>${U.esc(opts.okText || 'تأكيد')}</button>
                 <button class="btn" data-cancel>إلغاء</button>`,
        onClose: () => resolve(false)
      });
      m.foot.querySelector('[data-ok]').addEventListener('click', () => { resolve(true); m.close(true); });
      m.foot.querySelector('[data-cancel]').addEventListener('click', () => { resolve(false); m.close(false); });
    });
  }

  function emptyState(text, sub) {
    return `<div class="empty"><span class="big">▤</span><div>${U.esc(text)}</div>${sub ? `<div class="small muted">${U.esc(sub)}</div>` : ''}</div>`;
  }

  function badge(text, kind) {
    return `<span class="badge badge-${kind || 'mute'}">${U.esc(text)}</span>`;
  }

  function field(label, inner, hint) {
    return `<label class="field"><span>${U.esc(label)}</span>${inner}${hint ? `<em class="hint">${hint}</em>` : ''}</label>`;
  }

  function options(list, value, placeholder) {
    let out = placeholder ? `<option value="">${U.esc(placeholder)}</option>` : '';
    list.forEach(o => {
      const v = typeof o === 'string' ? o : o.value;
      const l = typeof o === 'string' ? o : o.label;
      out += `<option value="${U.esc(v)}"${String(v) === String(value) ? ' selected' : ''}>${U.esc(l)}</option>`;
    });
    return out;
  }

  function stat(k, v, x, kind) {
    return `<div class="stat ${kind || ''}"><div class="k">${U.esc(k)}</div><div class="v">${v}</div>${x ? `<div class="x">${x}</div>` : ''}</div>`;
  }

  /* Esc يقفل أعلى نافذة مفتوحة */
  document.addEventListener('keydown', function (ev) {
    if (ev.key !== 'Escape' && ev.key !== 'Esc') return;
    if (!stack.length) return;
    const top = stack[stack.length - 1];
    if (top && typeof top.close === 'function') { ev.preventDefault(); top.close(); }
  });

  return { toast, modal, closeAll, confirm, emptyState, badge, field, options, stat };
})();
