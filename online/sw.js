/* عامل الخدمة — تحديث تلقائي + عمل بدون إنترنت */
const VERSION = '2026.12.141';
const CACHE = 'menshawy-control-' + VERSION;
const ASSETS = [
  './', './index.html', './app.css', './manifest.webmanifest', './icon.svg', './icon-192.png', './icon-512.png',
  './util.js', './db.js', './sync.js', './xlsx.js', './ui.js', './cols.js', './brand.js', './app.js',
  './students.js', './inclusion.js', './import.js', './seating.js', './settings.js',
  './subjects.js',
  './sched.js', './print.js', './printcalc.js', './system.js', './committee.js',
  './grades.js', './gradeprint.js', './reportsheet.js', './gradeimport.js', './users.js',
  './statement.js', './passcert.js', './certpct.js', './invigilators.js', './correctors.js', './conflicts.js'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE).then(cache => cache.addAll(ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // صفحات التنقل: من الشبكة أولاً (عشان أي تحديث يوصل)، والكاش احتياطي بدون إنترنت
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req, { cache: 'no-store' })
        .then(res => {
          const copy = res.clone();
          caches.open(CACHE).then(c => c.put('./index.html', copy));
          return res;
        })
        .catch(() => caches.match('./index.html'))
    );
    return;
  }

  // ملفات الكود (js/css): من الشبكة أولاً عشان أي جهاز ياخد النسخة الجديدة فوراً، والكاش احتياطي
  const isCode = /\.(js|css)$/i.test(url.pathname);
  if (isCode) {
    event.respondWith(
      fetch(req, { cache: 'no-store' })
        .then(res => {
          if (res && res.status === 200) {
            const copy = res.clone();
            caches.open(CACHE).then(c => c.put(req, copy));
          }
          return res;
        })
        .catch(() => caches.match(req, { ignoreSearch: true }))
    );
    return;
  }

  // باقي الملفات الثابتة (صور/خطوط): من الكاش أولاً
  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then(hit => {
      if (hit) return hit;
      return fetch(req).then(res => {
        if (res && res.status === 200) {
          const copy = res.clone();
          caches.open(CACHE).then(c => c.put(req, copy));
        }
        return res;
      }).catch(() => caches.match('./index.html'));
    })
  );
});

self.addEventListener('message', event => {
  if (event.data === 'skipWaiting' || event.data === 'SKIP_WAITING') self.skipWaiting();
});
