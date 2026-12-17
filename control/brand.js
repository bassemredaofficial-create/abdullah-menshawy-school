/* ================= اللوجو وألوان الثيم =================
   مكان واحد بيرسم لوجو المدرسة (الهيدر + القائمة الجانبية + كل الكشوف المطبوعة)
   وألوان الواجهة من متغيّرات CSS على :root.
   اللوجو بيتخزن على الجهاز (IndexedDB → meta/logo) ومش بيتزامن مع Supabase.
   الألوان بتتحفظ في إعدادات المدرسة (settings.themePrimary / themeSecondary).
*/
window.Logo = (function () {
  const KEY = 'logo';
  const original = new WeakMap();

  function url() {
    return (App.state && App.state.logo) || '';
  }

  function apply() {
    const u = url();
    document.querySelectorAll('img.auth-logo, [data-logo]').forEach((img) => {
      if (!original.has(img)) original.set(img, img.getAttribute('src') || '');
      img.src = u || original.get(img);
    });
  }

  async function load() {
    try {
      const rec = await DB.get('meta', KEY);
      App.state.logo = (rec && rec.value) || '';
    } catch (e) {
      App.state.logo = '';
    }
    apply();
  }

  async function save(dataUrl) {
    await DB.put('meta', { key: KEY, value: dataUrl, updatedAt: new Date().toISOString() });
    App.state.logo = dataUrl;
    apply();
  }

  async function reset() {
    try { await DB.del('meta', KEY); } catch (e) { /* لا شيء */ }
    App.state.logo = '';
    apply();
  }

  /* تصغير الصورة قبل الحفظ: أقصى بعد 512px، JPEG بجودة 0.9 (أو PNG لو فيها شفافية) */
  function fromFile(file, maxSide) {
    return new Promise((resolve, reject) => {
      const lim = maxSide || 512;
      if (!file || !/^image\/(png|jpe?g|webp)$/i.test(file.type)) {
        reject(new Error('الملف لازم يكون صورة PNG أو JPG'));
        return;
      }
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('تعذّر قراءة الملف'));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('الملف مش صورة صحيحة'));
        img.onload = () => {
          const scale = Math.min(1, lim / Math.max(img.width, img.height));
          const w = Math.max(1, Math.round(img.width * scale));
          const h = Math.max(1, Math.round(img.height * scale));
          const cv = document.createElement('canvas');
          cv.width = w; cv.height = h;
          const ctx = cv.getContext('2d');
          ctx.drawImage(img, 0, 0, w, h);
          const isPng = /png/i.test(file.type);
          resolve(cv.toDataURL(isPng ? 'image/png' : 'image/jpeg', 0.9));
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  /* src جاهز للاستخدام في الكشوف */
  function img(fallback) {
    return url() || fallback || './logo192.webp';
  }

  return { url, apply, load, save, reset, fromFile, img };
})();

window.Theme = (function () {
  const PRESETS = [
    { name: 'الافتراضي', primary: '#6d0f2b', secondary: '#c9a227' },
    { name: 'أخضر', primary: '#1b5e3a', secondary: '#c9a227' },
    { name: 'أزرق', primary: '#123a63', secondary: '#c9a227' },
    { name: 'بنفسجي', primary: '#4a1d63', secondary: '#c9a227' },
    { name: 'نحاسي', primary: '#7a3b10', secondary: '#c9a227' },
    { name: 'رمادي', primary: '#3b3b3f', secondary: '#a98b2e' }
  ];
  const DEFAULTS = PRESETS[0];

  function hexOk(v) {
    return /^#([0-9a-f]{6})$/i.test(String(v || '').trim());
  }

  function mix(hex, withHex, amount) {
    const a = parse(hex), b = parse(withHex);
    const r = Math.round(a.r + (b.r - a.r) * amount);
    const g = Math.round(a.g + (b.g - a.g) * amount);
    const bl = Math.round(a.b + (b.b - a.b) * amount);
    return '#' + [r, g, bl].map((x) => x.toString(16).padStart(2, '0')).join('');
  }

  function parse(hex) {
    const h = String(hex || '').replace('#', '');
    return { r: parseInt(h.slice(0, 2), 16) || 0, g: parseInt(h.slice(2, 4), 16) || 0, b: parseInt(h.slice(4, 6), 16) || 0 };
  }

  function apply(settings) {
    const st = settings || (App.state && App.state.settings) || {};
    const primary = hexOk(st.themePrimary) ? st.themePrimary : DEFAULTS.primary;
    const secondary = hexOk(st.themeSecondary) ? st.themeSecondary : DEFAULTS.secondary;
    const root = document.documentElement.style;
    root.setProperty('--maroon', primary);
    root.setProperty('--maroon-2', mix(primary, '#ffffff', 0.18));
    root.setProperty('--maroon-soft', mix(primary, '#ffffff', 0.9));
    root.setProperty('--gold', secondary);
    root.setProperty('--gold-soft', mix(secondary, '#ffffff', 0.85));
    root.setProperty('--line', mix(primary, '#ffffff', 0.86));
    return { primary, secondary };
  }

  function current() {
    const st = (App.state && App.state.settings) || {};
    return {
      primary: hexOk(st.themePrimary) ? st.themePrimary : DEFAULTS.primary,
      secondary: hexOk(st.themeSecondary) ? st.themeSecondary : DEFAULTS.secondary
    };
  }

  return { PRESETS, DEFAULTS, apply, current, hexOk };
})();
