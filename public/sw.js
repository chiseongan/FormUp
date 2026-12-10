// 앱 화면 파일만 캐시한다. /api 응답(개인정보)은 캐시하지 않는다.
const CACHE = 'formup-v71';
const SHELL = ['./', './app.js', './theme.js', './ui.js', './clip.js', './records.js', './fonts/fonts.css', './style.css', './manifest.webmanifest', './icon-192.png'];
const PATHS = SHELL.map((p) => new URL(p, self.location).pathname);

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// 네트워크 우선, 연결이 끊기면 캐시를 쓴다.
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || !PATHS.includes(url.pathname)) return;
  e.respondWith(fetch(e.request)
    .then((res) => {
      if (res.ok) {
        const copy = res.clone();
        e.waitUntil(caches.open(CACHE).then((c) => c.put(e.request, copy)));
      }
      return res;
    })
    .catch(() => caches.match(e.request)));
});
