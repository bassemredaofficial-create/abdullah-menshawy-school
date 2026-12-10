/* عامل خدمة للإيقاف الذاتي: بيمسح أي كاش قديم وبيشيل نفسه.
   التطبيق مش محتاج كاش — أي نسخة قديمة محفوظة كانت بتخلي الموقع يبان مكسور. */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys()
            .then((keys) => Promise.all(keys.map((key) => caches.delete(key))))
            .then(() => self.registration.unregister())
            .then(() => self.clients.claim()),
    );
});
