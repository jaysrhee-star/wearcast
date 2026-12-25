const CACHE = 'wearcast-v2';
const ASSETS = ['./', 'index.html', 'style.css', 'logic.js', 'closet.js', 'ocr.js', 'app.js', 'manifest.webmanifest', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('wearcast-') && x !== CACHE).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const q = e.request;
  if (q.method !== 'GET' || new URL(q.url).origin !== location.origin) return; // 날씨 요청은 그대로
  e.respondWith(fetch(q).then(r => { if (r.ok) { const c = r.clone(); caches.open(CACHE).then(x => x.put(q, c)); } return r; }).catch(() => caches.match(q, { ignoreSearch: true }).then(r => r || caches.match('index.html'))));
});
