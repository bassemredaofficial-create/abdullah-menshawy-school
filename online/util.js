/* ================= أدوات عامة ================= */
const U = (function () {
  const AR = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];

  /** يحوّل الأرقام في نص إلى أرقام عربية-هندية */
  /* توحيد حالة القيد: «مُعيد» أو «معيدين» تُقارن كـ«معيد» من غير تغيير المخزّن */
  const ENROLL_VALUES = ['مستجد', 'منقول', 'معيد', 'منازل'];
  function enrollNorm(v) {
    const s = String(v == null ? '' : v).replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
      .replace(/[\u064B-\u0652\u0640]/g, '').replace(/\s+/g, '').trim();
    if (!s) return '';
    if (s.includes('مستجد') || s.includes('جديد')) return 'مستجد';
    if (s.includes('منقول') || s.includes('ناجح')) return 'منقول';
    if (s.includes('معيد')) return 'معيد';
    if (s.includes('منازل')) return 'منازل';
    return '';
  }

  function ar(v) {
    if (v === null || v === undefined || v === '') return '';
    return String(v).replace(/[0-9]/g, d => AR[+d]);
  }

  /** يحوّل أي أرقام عربية/فارسية إلى لاتينية */
  function toLatin(s) {
    return String(s == null ? '' : s)
      .replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
      .replace(/[۰-۹]/g, d => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)));
  }

  /** رقم من نص قد يحتوي أرقاماً عربية، أو null */
  function num(s) {
    if (s === null || s === undefined) return null;
    const t = toLatin(String(s)).trim();
    if (t === '') return null;
    const v = Number(t.replace(/[^\d.\-]/g, ''));
    return Number.isFinite(v) ? v : null;
  }

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function uid(prefix) {
    const rnd = (typeof crypto !== 'undefined' && crypto.getRandomValues)
      ? Array.from(crypto.getRandomValues(new Uint8Array(6))).map(b => b.toString(16).padStart(2, '0')).join('')
      : Math.random().toString(16).slice(2, 14);
    return (prefix || 'id') + '-' + Date.now().toString(36) + '-' + rnd;
  }

  /** تاريخ اليوم بصيغة YYYY-MM-DD بالتوقيت المحلي */
  function todayISO(d) {
    const x = d ? new Date(d) : new Date();
    const p = n => String(n).padStart(2, '0');
    return `${x.getFullYear()}-${p(x.getMonth() + 1)}-${p(x.getDate())}`;
  }

  function parseISO(iso) {
    if (!iso) return null;
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso));
    if (!m) return null;
    const d = new Date(+m[1], +m[2] - 1, +m[3]);
    return isNaN(d) ? null : d;
  }

  const AR_MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];

  function fmtDate(iso) {
    const d = parseISO(iso);
    if (!d) return '';
    return ar(d.getDate()) + ' ' + AR_MONTHS[d.getMonth()] + ' ' + ar(d.getFullYear());
  }

  /* التاريخ في سياق عربي: RLM بين الأجزاء عشان اليوم يطلع على اليمين
     ثم الشهر ثم السنة (بدل ما الأرقام تترتب LTR والسنة تبان على الشمال) */
  const RLM = '\u200F';
  function fmtDateShort(iso) {
    const d = parseISO(iso);
    if (!d) return '';
    return RLM + ar(String(d.getDate()).padStart(2, '0')) + RLM + '/' + RLM
      + ar(String(d.getMonth() + 1).padStart(2, '0')) + RLM + '/' + RLM + ar(d.getFullYear()) + RLM;
  }

  function fmtDateTime(ts) {
    const d = ts ? new Date(ts) : new Date();
    const p = n => String(n).padStart(2, '0');
    return RLM + ar(p(d.getDate())) + RLM + '/' + RLM + ar(p(d.getMonth() + 1)) + RLM + '/' + RLM + ar(d.getFullYear()) + RLM
      + ' - ' + RLM + ar(p(d.getHours())) + RLM + ':' + RLM + ar(p(d.getMinutes())) + RLM;
  }

  /** عمر بالسنوات والأشهر عند تاريخ معيّن */
  function ageAt(birthISO, atISO) {
    const b = parseISO(birthISO), a = parseISO(atISO);
    if (!b || !a || b > a) return null;
    let years = a.getFullYear() - b.getFullYear();
    let months = a.getMonth() - b.getMonth();
    if (a.getDate() < b.getDate()) months -= 1;
    if (months < 0) { years -= 1; months += 12; }
    return { years, months };
  }

  const GOVS = {
    '01': 'القاهرة', '02': 'الإسكندرية', '03': 'بورسعيد', '04': 'السويس', '05': 'دمياط',
    '06': 'الدقهلية', '07': 'الشرقية', '08': 'القليوبية', '09': 'كفر الشيخ', '10': 'الغربية',
    '11': 'المنوفية', '12': 'البحيرة', '13': 'الإسماعيلية', '14': 'الجيزة', '15': 'بني سويف',
    '16': 'الفيوم', '17': 'المنيا', '18': 'أسيوط', '19': 'سوهاج', '20': 'قنا',
    '21': 'أسوان', '22': 'الأقصر', '23': 'البحر الأحمر', '24': 'الوادي الجديد', '25': 'مطروح',
    '26': 'شمال سيناء', '27': 'جنوب سيناء', '28': 'حلوان', '29': '6 أكتوبر', '31': 'الإسماعيلية',
    '32': 'الشرقية', '33': 'السويس', '34': 'شمال سيناء', '35': 'جنوب سيناء', '88': 'خارج مصر'
  };

  /**
   * تحليل الرقم القومي المصري (14 رقماً).
   * يرجع { ok, error, gender, birthDate, governorate }
   */
  function parseNID(raw) {
    const nid = toLatin(String(raw == null ? '' : raw)).replace(/\s|-/g, '');
    if (!nid) return { ok: false, error: 'الرقم القومي مطلوب', empty: true };
    if (!/^\d+$/.test(nid)) return { ok: false, error: 'الرقم القومي يجب أن يكون أرقاماً فقط' };
    if (nid.length !== 14) return { ok: false, error: 'الرقم القومي يجب أن يكون ١٤ رقماً (المكتوب ' + ar(nid.length) + ')' };
    const c = nid[0];
    if (c !== '2' && c !== '3') return { ok: false, error: 'خانة القرن في الرقم القومي غير صحيحة' };
    const y = +nid.slice(1, 3), m = +nid.slice(3, 5), d = +nid.slice(5, 7);
    const year = (c === '2' ? 1900 : 2000) + y;
    if (m < 1 || m > 12) return { ok: false, error: 'شهر الميلاد في الرقم القومي غير صحيح' };
    const dt = new Date(year, m - 1, d);
    if (dt.getFullYear() !== year || dt.getMonth() !== m - 1 || dt.getDate() !== d) {
      return { ok: false, error: 'تاريخ الميلاد في الرقم القومي غير صحيح' };
    }
    if (dt > new Date()) return { ok: false, error: 'تاريخ الميلاد في الرقم القومي في المستقبل' };
    const gov = nid.slice(7, 9);
    if (!GOVS[gov]) return { ok: false, error: 'كود المحافظة في الرقم القومي غير صحيح (' + ar(gov) + ')' };
    const genderDigit = +nid[12];
    return {
      ok: true,
      gender: genderDigit % 2 === 1 ? 'ذكر' : 'أنثى',
      birthDate: `${year}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`,
      governorate: GOVS[gov]
    };
  }

  const collator = new Intl.Collator('ar', { sensitivity: 'base', numeric: true });

  /** ترتيب أبجدي عربي مع تجاهل «ال» التعريف في البداية */
  function sortKey(name) {
    let s = String(name || '').trim().replace(/\s+/g, ' ');
    return s;
  }
  function compareNames(a, b) {
    return collator.compare(sortKey(a), sortKey(b));
  }

  /** بنين أولاً ثم بنات، وكلاهما أبجدياً */
  function compareStudents(a, b) {
    const ga = a.gender === 'ذكر' ? 0 : 1;
    const gb = b.gender === 'ذكر' ? 0 : 1;
    if (ga !== gb) return ga - gb;
    const c = compareNames(a.name, b.name);
    if (c !== 0) return c;
    return compareNames(a.nationalId || '', b.nationalId || '');
  }

  function pct(part, total) {
    if (!total) return 0;
    return Math.round((part / total) * 1000) / 10;
  }

  /** نسبة مئوية بصيغة عربية */
  function pctAr(part, total) {
    const v = pct(part, total);
    return ar(String(v).replace('.', '٫')) + '٪';
  }

  function download(filename, content, type) {
    const blob = content instanceof Blob ? content : new Blob([content], { type: type || 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = filename;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }

  function readFileText(file) {
    return new Promise((res, rej) => {
      const r = new FileReader();
      r.onload = () => res(r.result);
      r.onerror = () => rej(r.error);
      r.readAsText(file, 'utf-8');
    });
  }

  function readFileBuffer(file) {
    return new Promise((res, rej) => {
      const r = new FileReader();
      r.onload = () => res(r.result);
      r.onerror = () => rej(r.error);
      r.readAsArrayBuffer(file);
    });
  }

  async function sha256Hex(text) {
    const buf = new TextEncoder().encode(text);
    const h = await crypto.subtle.digest('SHA-256', buf);
    return Array.from(new Uint8Array(h)).map(b => b.toString(16).padStart(2, '0')).join('');
  }

  /** PBKDF2 لكلمة المرور */
  /* ختم الوقت: من ساعة السيرفر (مع تصحيح فرق الساعة) مش من ساعة الجهاز */
  function nowStamp() {
    try { if (window.Sync && Sync.nowIso) return Sync.nowIso(); } catch (e) {}
    return new Date().toISOString();
  }

  async function hashPassword(password, saltHex) {
    const enc = new TextEncoder();
    let salt;
    if (saltHex) {
      salt = new Uint8Array(saltHex.match(/.{1,2}/g).map(h => parseInt(h, 16)));
    } else {
      salt = crypto.getRandomValues(new Uint8Array(16));
    }
    const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
    const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations: 120000, hash: 'SHA-256' }, key, 256);
    const hash = Array.from(new Uint8Array(bits)).map(b => b.toString(16).padStart(2, '0')).join('');
    const saltOut = Array.from(salt).map(b => b.toString(16).padStart(2, '0')).join('');
    return { hash, salt: saltOut };
  }


  /** يحوّل قيم خانات الإدخال الرقمية المعروضة إلى أرقام عربية-هندية (العرض فقط) */
  function arabizeInputs(root) {
    const scope = root || document;
    enhanceDates(scope);
    scope.querySelectorAll('input').forEach(el => {
      if (['date', 'time', 'file', 'number', 'password', 'checkbox', 'radio'].includes(el.type)) return;
      if (el.dataset.latin === '1' || el.classList.contains('keep-latin')) return;
      if (el === document.activeElement) return;
      const v = el.value;
      if (!v) return;
      const conv = v.replace(/[0-9]/g, d => '٠١٢٣٤٥٦٧٨٩'[+d]);
      if (conv !== v) el.value = conv;
    });
  }

  /* ================= خانة تاريخ عربية (يوم/شهر/سنة) =================
     تُستبدل خانات <input type="date"> الأصلية بواجهة عربية بأرقام هندية،
     مع الاحتفاظ بنفس عنصر الإدخال الأصلي وقيمته ISO حتى لا تتأثر بقية الشاشات. */
  function arDigits(s) {
    return String(s == null ? '' : s).replace(/[0-9]/g, d => '٠١٢٣٤٥٦٧٨٩'[+d]);
  }
  function pad2(n) { return String(n).padStart(2, '0'); }

  function enhanceDates(root) {
    const scope = root || document;
    const nativeDesc = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
    scope.querySelectorAll('input[type="date"]').forEach(inp => {
      if (inp.dataset.arDate === '1') return;
      inp.dataset.arDate = '1';
      const wasRequired = inp.required;
      inp.required = false;
      const noFuture = inp.hasAttribute('data-no-future');
      const maxAttr = inp.getAttribute('max') || '';
      const minAttr = inp.getAttribute('min') || '';

      const wrap = document.createElement('div');
      wrap.className = 'ardate';
      wrap.__native = inp;
      if (wasRequired) wrap.dataset.required = '1';
      wrap.innerHTML = `<input class="ardate-p" data-p="d" type="text" inputmode="numeric" autocomplete="off" maxlength="2" placeholder="يوم" aria-label="يوم">
        <span class="ardate-sep">/</span>
        <input class="ardate-p" data-p="m" type="text" inputmode="numeric" autocomplete="off" maxlength="2" placeholder="شهر" aria-label="شهر">
        <span class="ardate-sep">/</span>
        <input class="ardate-p" data-p="y" type="text" inputmode="numeric" autocomplete="off" maxlength="4" placeholder="سنة" aria-label="سنة">
        <span class="ardate-err"></span>`;
      inp.parentNode.insertBefore(wrap, inp.nextSibling);
      inp.classList.add('ardate-native');

      const parts = { d: wrap.querySelector('[data-p="d"]'), m: wrap.querySelector('[data-p="m"]'), y: wrap.querySelector('[data-p="y"]') };
      const errEl = wrap.querySelector('.ardate-err');
      const setDisabled = () => {
        Object.keys(parts).forEach(k => { parts[k].disabled = !!inp.disabled; });
        wrap.classList.toggle('is-disabled', !!inp.disabled);
      };
      setDisabled();

      function render() {
        const v = nativeDesc.get.call(inp);
        const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v || '');
        parts.d.value = m ? arDigits(m[3]) : '';
        parts.m.value = m ? arDigits(m[2]) : '';
        parts.y.value = m ? arDigits(m[1]) : '';
        wrap.classList.remove('bad');
        errEl.textContent = '';
      }

      function compute() {
        const d = toLatin(parts.d.value).trim(), mo = toLatin(parts.m.value).trim(), y = toLatin(parts.y.value).trim();
        if (!d && !mo && !y) return { iso: '', err: '' };
        if (!d || !mo || !y) return { iso: '', err: '', partial: true };
        if (y.length !== 4) return { iso: '', err: '', partial: true };
        const dn = +d, mn = +mo, yn = +y;
        if (!(dn >= 1 && dn <= 31)) return { iso: '', err: 'اليوم غير صحيح' };
        if (!(mn >= 1 && mn <= 12)) return { iso: '', err: 'الشهر غير صحيح' };
        if (!(yn >= 1900 && yn <= 2100)) return { iso: '', err: 'السنة غير معقولة' };
        const dt = new Date(yn, mn - 1, dn);
        if (dt.getFullYear() !== yn || dt.getMonth() !== mn - 1 || dt.getDate() !== dn) return { iso: '', err: 'التاريخ غير موجود' };
        const iso = `${yn}-${pad2(mn)}-${pad2(dn)}`;
        if (noFuture && iso > todayISO()) return { iso: '', err: 'التاريخ في المستقبل' };
        if (maxAttr && iso > maxAttr) return { iso: '', err: 'بعد أقصى تاريخ مسموح' };
        if (minAttr && iso < minAttr) return { iso: '', err: 'قبل أقل تاريخ مسموح' };
        return { iso, err: '' };
      }

      function commit(force) {
        const r = compute();
        const before = nativeDesc.get.call(inp);
        if (r.iso !== before) {
          nativeDesc.set.call(inp, r.iso);
          inp.dispatchEvent(new Event('input', { bubbles: true }));
          inp.dispatchEvent(new Event('change', { bubbles: true }));
        }
        if (r.err) { wrap.classList.add('bad'); errEl.textContent = r.err; }
        else if (force && !r.partial && !r.iso) { wrap.classList.remove('bad'); errEl.textContent = ''; }
        else { wrap.classList.remove('bad'); errEl.textContent = ''; }
      }

      function fillFromString(str) {
        const t = toLatin(String(str || '')).trim();
        let m = /^(\d{4})[\-\/.](\d{1,2})[\-\/.](\d{1,2})$/.exec(t);
        if (m) { parts.y.value = arDigits(m[1]); parts.m.value = arDigits(pad2(+m[2])); parts.d.value = arDigits(pad2(+m[3])); return true; }
        m = /^(\d{1,2})[\-\/.](\d{1,2})[\-\/.](\d{4})$/.exec(t);
        if (m) { parts.d.value = arDigits(pad2(+m[1])); parts.m.value = arDigits(pad2(+m[2])); parts.y.value = arDigits(m[3]); return true; }
        m = /^(\d{2})(\d{2})(\d{4})$/.exec(t);
        if (m) { parts.d.value = arDigits(m[1]); parts.m.value = arDigits(m[2]); parts.y.value = arDigits(m[3]); return true; }
        return false;
      }

      Object.keys(parts).forEach(key => {
        const el = parts[key];
        el.addEventListener('input', () => {
          const latin = toLatin(el.value).replace(/[^0-9]/g, '');
          const lim = key === 'y' ? 4 : 2;
          const cut = latin.slice(0, lim);
          el.value = arDigits(cut);
          if (cut.length >= lim) {
            if (key === 'd') { parts.m.focus(); try { parts.m.select(); } catch (e) {} }
            else if (key === 'm') { parts.y.focus(); try { parts.y.select(); } catch (e) {} }
          }
          commit();
        });
        el.addEventListener('keydown', ev => {
          if (ev.key === 'Backspace' && !el.value) {
            if (key === 'm') parts.d.focus();
            else if (key === 'y') parts.m.focus();
          }
          if (ev.key === 'ArrowRight' || ev.key === 'ArrowLeft') return;
        });
        el.addEventListener('focus', () => { try { el.select(); } catch (e) {} });
        el.addEventListener('mouseup', ev => { if (el.selectionStart === el.selectionEnd) { /* اترك المؤشر للمستخدم */ } });
        el.addEventListener('blur', () => commit(true));
        el.addEventListener('paste', ev => {
          const txt = (ev.clipboardData || window.clipboardData).getData('text');
          if (txt && fillFromString(txt)) { ev.preventDefault(); commit(true); }
        });
      });

      wrap.addEventListener('mousedown', ev => {
        if (ev.target === wrap || ev.target.classList.contains('ardate-sep')) {
          ev.preventDefault();
          parts.d.focus();
        }
      });

      Object.defineProperty(inp, 'value', {
        configurable: true,
        get() { return nativeDesc.get.call(inp); },
        set(v) {
          nativeDesc.set.call(inp, v == null ? '' : v);
          if (!wrap.contains(document.activeElement)) render();
        }
      });
      inp.addEventListener('change', () => { if (!wrap.contains(document.activeElement)) render(); });
      inp.addEventListener('ardate-refresh', render);

      const obs = new MutationObserver(() => setDisabled());
      obs.observe(inp, { attributes: true, attributeFilter: ['disabled'] });

      render();
    });
  }

  // حماية الحقول المطلوبة: التاريخ لازم يكون مكتملاً قبل إرسال أي نموذج
  if (typeof document !== 'undefined' && !window.__ardateSubmitBound) {
    window.__ardateSubmitBound = true;
    document.addEventListener('submit', ev => {
      const form = ev.target;
      if (!form || !form.querySelectorAll) return;
      const wraps = Array.from(form.querySelectorAll('.ardate[data-required]'));
      for (const w of wraps) {
        const inp = w.__native;
        if (!inp || inp.disabled) continue;
        if (!String(inp.value || '').trim()) {
          ev.preventDefault();
          ev.stopPropagation();
          w.classList.add('bad');
          const err = w.querySelector('.ardate-err');
          if (err && !err.textContent) err.textContent = 'التاريخ مطلوب';
          const first = w.querySelector('[data-p="d"]');
          if (first) first.focus();
          if (window.UI && UI.toast) UI.toast('أكمل التاريخ المطلوب أولاً', 'bad');
          return;
        }
      }
    }, true);
  }

  function debounce(fn, ms) {
    let t;
    return function (...args) { clearTimeout(t); t = setTimeout(() => fn.apply(this, args), ms || 250); };
  }

  function plural(n, one, two, many) {
    return n === 1 ? one : (n === 2 ? two : many);
  }

  /** تحويل تاريخ نصي وارد من Excel/CSV إلى ISO */
  function parseAnyDate(v) {
    if (v === null || v === undefined || v === '') return null;
    if (typeof v === 'number' || /^\d+(\.\d+)?$/.test(String(v).trim())) {
      const serial = Number(toLatin(String(v)).trim());
      if (serial > 20000 && serial < 80000) {
        const ms = Math.round((serial - 25569) * 86400 * 1000);
        const d = new Date(ms);
        return todayISO(d);
      }
    }
    const t = toLatin(String(v)).trim().replace(/\s+\d{1,2}:\d{2}(:\d{2})?.*$/, '').replace(/[.\-]/g, '/');
    let m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(t);
    if (m) {
      let d = +m[1], mo = +m[2];
      if (d > 12 && mo <= 12) { /* ok */ } else if (mo > 12 && d <= 12) { const tmp = d; d = mo; mo = tmp; }
      const dt = new Date(+m[3], mo - 1, d);
      if (dt.getFullYear() === +m[3] && dt.getMonth() === mo - 1 && dt.getDate() === d) return todayISO(dt);
    }
    m = /^(\d{4})\/(\d{1,2})\/(\d{1,2})$/.exec(t);
    if (m) {
      const dt = new Date(+m[1], +m[2] - 1, +m[3]);
      if (!isNaN(dt)) return todayISO(dt);
    }
    return null;
  }

  return {
    ar, toLatin, num, esc, uid, todayISO, parseISO, fmtDate, fmtDateShort, fmtDateTime,
    ageAt, parseNID, compareNames, compareStudents, collator, pct, pctAr, download, enrollNorm, ENROLL_VALUES,
    readFileText, readFileBuffer, sha256Hex, nowStamp, hashPassword, debounce, plural, parseAnyDate, GOVS, arabizeInputs, enhanceDates, arDigits
  };
})();
