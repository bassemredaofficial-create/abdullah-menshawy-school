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
