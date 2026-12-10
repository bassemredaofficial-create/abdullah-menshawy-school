/* إصلاح رفع الصور: تصغير الصورة قبل الرفع + مهلة للرفع
   بيشتغل على كل حقول الصور في الموقع (بطاقة المعلم، صورة الطالب، الشعار). */
(function () {
  var MAX_SIDE = 1600;
  var QUALITY = 0.82;
  var SKIP_UNDER = 600 * 1024;

  function loadImage(file) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () { URL.revokeObjectURL(url); resolve(img); };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error('decode failed')); };
      img.src = url;
    });
  }

  function shrink(file) {
    if (!file || !/^image\//.test(file.type)) return Promise.resolve(file);
    if (file.type === 'image/jpeg' && file.size <= SKIP_UNDER) return Promise.resolve(file);
    return loadImage(file).then(function (img) {
      var w = img.naturalWidth || img.width;
      var h = img.naturalHeight || img.height;
      if (!w || !h) return file;
      var scale = Math.min(1, MAX_SIDE / Math.max(w, h));
      var cw = Math.max(1, Math.round(w * scale));
      var ch = Math.max(1, Math.round(h * scale));
      var canvas = document.createElement('canvas');
      canvas.width = cw;
      canvas.height = ch;
      var ctx = canvas.getContext('2d');
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, cw, ch);
      ctx.drawImage(img, 0, 0, cw, ch);
      return new Promise(function (resolve) {
        canvas.toBlob(function (blob) {
          if (!blob || blob.size >= file.size) { resolve(file); return; }
          var name = (file.name || 'photo').replace(/\.[^.\\/]+$/, '') + '.jpg';
          try {
            resolve(new File([blob], name, { type: 'image/jpeg' }));
          } catch (e) {
            resolve(file);
          }
        }, 'image/jpeg', QUALITY);
      });
    }).catch(function () { return file; });
  }

  document.addEventListener('change', function (ev) {
    var el = ev.target;
    if (!el || el.tagName !== 'INPUT' || el.type !== 'file') return;
    if (el.getAttribute('data-sdb-shrunk') === '1') {
      el.removeAttribute('data-sdb-shrunk');
      return;
    }
    var file = el.files && el.files[0];
    if (!file || !/^image\//.test(file.type)) return;
    ev.stopImmediatePropagation();
    ev.preventDefault();
    shrink(file).then(function (out) {
      try {
        var dt = new DataTransfer();
        dt.items.add(out);
        el.files = dt.files;
      } catch (e) { /* نسيب الملف الأصلي */ }
      el.setAttribute('data-sdb-shrunk', '1');
      el.dispatchEvent(new Event('change', { bubbles: true }));
    });
  }, true);

  var nativeFetch = window.fetch;
  if (nativeFetch) {
    window.fetch = function (input, init) {
      var url = '';
      try {
        url = typeof input === 'string' ? input : (input && input.url) || '';
      } catch (e) { url = ''; }
      if (url.indexOf('/storage/v1/object/') > -1 && !(init && init.signal)) {
        init = Object.assign({}, init || {});
        if (typeof AbortSignal !== 'undefined' && AbortSignal.timeout) {
          init.signal = AbortSignal.timeout(60000);
        }
      }
      return nativeFetch.call(this, input, init);
    };
  }
})();

/* الوسائط الخاصة: روابط school-media العامة بقت مقفولة.
   بدل ما المتصفح يطلب الرابط العام، بنجيب الصورة بالجلسة الحالية ونعرضها من blob محلي.
   مفيش رابط قابل للنقل، والقراءة بتتحقق من صلاحية الحساب على السيرفر. */
(function () {
  var MARK = '/storage/v1/object/public/school-media/';
  var AUTH = '/storage/v1/object/authenticated/school-media/';
  var cache = {};
  var pending = {};

  function token() {
    var stores = [];
    try { if (window.localStorage) stores.push(localStorage); } catch (e) {}
    try { if (window.sessionStorage) stores.push(sessionStorage); } catch (e) {}
    for (var s = 0; s < stores.length; s += 1) {
      var st = stores[s];
      for (var i = 0; i < st.length; i += 1) {
        var k = st.key(i);
        if (!k || k.indexOf('-auth-token') < 0) continue;
        try {
          var v = JSON.parse(st.getItem(k));
          if (v && v.access_token) return v.access_token;
        } catch (e) { /* مفتاح مش جلسة */ }
      }
    }
    return null;
  }

  function pathOf(url) {
    var i = url.indexOf(MARK);
    if (i < 0) return null;
    return decodeURIComponent(url.slice(i + MARK.length).split('?')[0]);
  }

  function swap(path, url) {
    var list = document.querySelectorAll('img');
    for (var i = 0; i < list.length; i += 1) {
      if (pathOf(list[i].getAttribute('src') || '') === path) list[i].src = url;
    }
  }

  function fix(img) {
    var src = img.getAttribute('src') || '';
    var path = pathOf(src);
    if (!path) return;
    if (cache[path]) { img.src = cache[path]; return; }
    if (pending[path]) return;
    var t = token();
    if (!t) return;
    pending[path] = true;
    var base = src.slice(0, src.indexOf(MARK));
    var target = base + AUTH + encodeURIComponent(path).replace(/%2F/g, '/');
    fetch(target, { headers: { Authorization: 'Bearer ' + t } })
      .then(function (r) { if (!r.ok) throw new Error(String(r.status)); return r.blob(); })
      .then(function (b) {
        var u = URL.createObjectURL(b);
        cache[path] = u;
        swap(path, u);
      })
      .catch(function () { /* مش مسموح أو الجلسة انتهت: نسيب الصورة زي ما هي */ })
      .then(function () { delete pending[path]; });
  }

  function scan(root) {
    if (!root || !root.querySelectorAll) return;
    var list = root.querySelectorAll('img');
    for (var i = 0; i < list.length; i += 1) fix(list[i]);
  }

  scan(document);
  if (window.MutationObserver) {
    new MutationObserver(function (muts) {
      for (var i = 0; i < muts.length; i += 1) {
        var m = muts[i];
        if (m.type === 'attributes') {
          if (m.target && m.target.tagName === 'IMG') fix(m.target);
          continue;
        }
        var nodes = m.addedNodes || [];
        for (var j = 0; j < nodes.length; j += 1) {
          var n = nodes[j];
          if (!n || n.nodeType !== 1) continue;
          if (n.tagName === 'IMG') fix(n);
          else scan(n);
        }
      }
    }).observe(document.documentElement, {
      subtree: true, childList: true, attributes: true, attributeFilter: ['src'],
    });
  }
})();
