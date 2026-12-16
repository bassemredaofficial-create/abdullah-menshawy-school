/* ================= واجهة التحديث التلقائي =================
   السكريبت ده بيتحقن جوه الشاشة من نسخة الكمبيوتر بس (مش بيوصل للنسخة الويب).
   بيعرض شارة صغيرة برقم نسخة البرنامج، ورسالة «تحديث متاح» مع التنزيل والتثبيت.
*/
(function () {
  var api = window.menshawyDesktop;
  if (!api || !api.onEvent) return;
  if (window.__menshawyUpdateUI) return;
  window.__menshawyUpdateUI = true;

  var AR = '٠١٢٣٤٥٦٧٨٩';
  function ar(v) {
    return String(v == null ? '' : v).replace(/[0-9]/g, function (d) { return AR[+d]; });
  }

  var C = {
    maroon: '#6d0f2b',
    gold: '#c9a227',
    ink: '#241a1d',
    line: '#e2d8d2',
    ok: '#1f7a4d',
    cream: '#f6f1e9',
    muted: '#7a6a6e'
  };

  var state = { status: 'idle', version: '', percent: 0, message: '' };
  var appVersion = '';
  var dismissed = false;
  var card = null;
  var badge = null;
  var bar = null;
  var titleEl = null;
  var textEl = null;
  var btnRow = null;

  function el(tag, style, text) {
    var n = document.createElement(tag);
    if (style) n.style.cssText = style;
    if (text != null) n.textContent = text;
    return n;
  }

  function mkButton(label, primary, onClick) {
    var b = el('button', [
      'font:inherit',
      'font-size:13px',
      'padding:7px 14px',
      'border-radius:9px',
      'cursor:pointer',
      'border:1px solid ' + (primary ? C.maroon : C.line),
      'background:' + (primary ? C.maroon : '#fff'),
      'color:' + (primary ? '#fff' : C.ink),
      'font-weight:700'
    ].join(';'), label);
    b.type = 'button';
    b.addEventListener('click', function (e) {
      e.preventDefault();
      e.stopPropagation();
      onClick();
    });
    return b;
  }

  function ensureBadge() {
    if (badge) return;
    badge = el('div', [
      'position:fixed',
      'right:10px',
      'bottom:8px',
      'z-index:2147483000',
      'font:600 11px/1.6 "Calibri","Carlito",system-ui,sans-serif',
      'color:' + C.muted,
      'background:rgba(255,255,255,.82)',
      'border:1px solid ' + C.line,
      'border-radius:8px',
      'padding:1px 8px',
      'cursor:pointer',
      'user-select:none',
      'direction:rtl'
    ].join(';'), 'نسخة الكمبيوتر ' + ar(appVersion));
    badge.title = 'اضغط للتحقق من وجود تحديث';
    badge.addEventListener('click', function () { manualCheck(); });
    document.body.appendChild(badge);
  }

  function ensureCard() {
    if (card) return;
    card = el('div', [
      'position:fixed',
      'left:18px',
      'bottom:18px',
      'width:330px',
      'z-index:2147483001',
      'background:#fff',
      'color:' + C.ink,
      'border:1px solid ' + C.line,
      'border-top:4px solid ' + C.gold,
      'border-radius:14px',
      'box-shadow:0 12px 30px rgba(36,26,29,.18)',
      'padding:14px 16px',
      'direction:rtl',
      'text-align:right',
      'font:14px/1.7 "Calibri","Carlito",system-ui,sans-serif'
    ].join(';'));
    card.dir = 'rtl';

    titleEl = el('div', 'font-size:15px;font-weight:700;color:' + C.maroon + ';margin-bottom:4px', 'تحديث متاح');
    textEl = el('div', 'font-size:13px;color:' + C.ink + ';margin-bottom:10px', '');
    bar = el('div', 'height:6px;background:' + C.cream + ';border-radius:99px;overflow:hidden;margin-bottom:10px;display:none');
    var fill = el('div', 'height:100%;width:0%;background:' + C.ok + ';transition:width .3s ease');
    fill.className = '__mc_fill';
    bar.appendChild(fill);
    btnRow = el('div', 'display:flex;gap:8px;justify-content:flex-start;flex-wrap:wrap');

    card.appendChild(titleEl);
    card.appendChild(textEl);
    card.appendChild(bar);
    card.appendChild(btnRow);
    document.body.appendChild(card);
  }

  function hideCard() {
    if (card) card.style.display = 'none';
  }

  function showCard() {
    ensureCard();
    card.style.display = 'block';
  }

  function setButtons(buttons) {
    ensureCard();
    btnRow.textContent = '';
    buttons.forEach(function (b) { btnRow.appendChild(mkButton(b.label, b.primary, b.onClick)); });
  }

  function paint() {
    var st = state.status;
    ensureCard();
    if (st === 'idle' || st === 'none' || st === 'checking') {
      if (st === 'none') {
        titleEl.textContent = 'البرنامج محدّث';
        var when = '';
        if (state.lastCheck) {
          try {
            when = ' — آخر فحص ' + new Date(state.lastCheck).toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' });
          } catch (e) { when = ''; }
        }
        textEl.textContent = 'مفيش نسخة أحدث من ' + ar(appVersion) + ' دلوقتي' + when + '.';
        bar.style.display = 'none';
        setButtons([
          { label: 'تحقق تاني', primary: false, onClick: function () { manualCheck(); } },
          { label: 'تمام', primary: true, onClick: function () { dismissed = true; hideCard(); } }
        ]);
        showCard();
      }
      return;
    }
    if (st === 'available' || st === 'downloading') {
      titleEl.textContent = 'تحديث متاح — نسخة ' + ar(state.version);
      var pct = Math.max(0, Math.min(100, Math.round(state.percent || 0)));
      textEl.textContent = pct > 0
        ? 'جاري تنزيل التحديث في الخلفية… ' + ar(pct) + '٪'
        : 'بيتم تجهيز التنزيل في الخلفية. تقدر تكمّل شغلك عادي.';
      bar.style.display = 'block';
      var fill = bar.querySelector('.__mc_fill');
      if (fill) fill.style.width = pct + '%';
      setButtons([{ label: 'إخفاء', primary: false, onClick: function () { dismissed = true; hideCard(); } }]);
      showCard();
      return;
    }
    if (st === 'downloaded') {
      titleEl.textContent = 'التحديث جاهز — نسخة ' + ar(state.version);
      textEl.textContent = 'التحديث اتنزّل خلاص. اضغط «إعادة التشغيل الآن» لتشغيل النسخة الجديدة، أو سيبها وهتتطبق لما تقفل البرنامج وتفتحه تاني. بياناتك مش هتتأثر.';
      bar.style.display = 'none';
      setButtons([
        { label: 'إعادة التشغيل الآن', primary: true, onClick: function () { api.installNow(); } },
        { label: 'لاحقًا', primary: false, onClick: function () { dismissed = true; hideCard(); } }
      ]);
      showCard();
      return;
    }
    if (st === 'error') {
      titleEl.textContent = 'تعذر التحديث';
      textEl.textContent = 'حصلت مشكلة أثناء البحث عن تحديث أو تنزيله. البرنامج شغال عادي.';
      bar.style.display = 'none';
      setButtons([
        { label: 'حاول تاني', primary: true, onClick: function () { manualCheck(); } },
        { label: 'إخفاء', primary: false, onClick: function () { dismissed = true; hideCard(); } }
      ]);
      showCard();
    }
  }

  function apply(payload) {
    if (!payload) return;
    state = payload;
    if (state.status === 'available' || state.status === 'downloading' || state.status === 'downloaded') dismissed = false;
    if (dismissed) { hideCard(); return; }
    paint();
  }

  function manualCheck() {
    dismissed = false;
    ensureCard();
    titleEl.textContent = 'بنبحث عن تحديث…';
    textEl.textContent = 'لحظة واحدة.';
    bar.style.display = 'none';
    setButtons([{ label: 'إلغاء', primary: false, onClick: function () { hideCard(); } }]);
    showCard();
    api.checkNow().then(function (res) {
      if (res && res.ok === false) {
        titleEl.textContent = 'تعذر البحث عن تحديث';
        textEl.textContent = res.error || 'حاول تاني بعد شوية.';
        setButtons([{ label: 'تمام', primary: true, onClick: function () { hideCard(); } }]);
      }
    }).catch(function () { hideCard(); });
  }

  api.onEvent(apply);

  function boot() {
    api.version().then(function (info) {
      appVersion = (info && info.version) || '';
      ensureBadge();
      return api.state();
    }).then(function (st) {
      if (st && st.status && st.status !== 'idle') apply(st);
    }).catch(function () {});
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }

  window.menshawyUpdate = {
    check: manualCheck,
    state: function () { return state; }
  };
})();
