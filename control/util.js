/* ================= أدوات عامة ================= */
const U = (function () {
  const AR = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];

  /** يحوّل الأرقام في نص إلى أرقام عربية-هندية */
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

  function fmtDateShort(iso) {
    const d = parseISO(iso);
    if (!d) return '';
    return ar(String(d.getDate()).padStart(2, '0')) + '/' + ar(String(d.getMonth() + 1).padStart(2, '0')) + '/' + ar(d.getFullYear());
  }

  function fmtDateTime(ts) {
    const d = ts ? new Date(ts) : new Date();
    const p = n => String(n).padStart(2, '0');
    return `${ar(p(d.getDate()))}/${ar(p(d.getMonth() + 1))}/${ar(d.getFullYear())} - ${ar(p(d.getHours()))}:${ar(p(d.getMinutes()))}`;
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
    ageAt, parseNID, compareNames, compareStudents, collator, pct, pctAr, download,
    readFileText, readFileBuffer, sha256Hex, hashPassword, debounce, plural, parseAnyDate, GOVS, arabizeInputs
  };
})();
