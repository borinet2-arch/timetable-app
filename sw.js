/* يعمل التطبيق بدون إنترنت: يحفظ كل ملفاته عند أول فتح */
const CACHE = "timetable-v1";
const FILES = [
  "./", "index.html", "app-shim.js", "fonts.css", "manifest.webmanifest",
  "vendor/html2canvas.min.js", "vendor/jspdf.umd.min.js",
  "icons/icon-192.png", "icons/icon-512.png", "icons/maskable-512.png", "icons/apple-180.png",
  "fonts/00b30da7980e.woff2",
  "fonts/0b17f11da943.woff2",
  "fonts/1bb63954e01c.woff2",
  "fonts/20f3cd789211.woff2",
  "fonts/2130cd5d215c.woff2",
  "fonts/26f53bdf585c.woff2",
  "fonts/2829ae4dcbe4.woff2",
  "fonts/32d758561b22.woff2",
  "fonts/37b92091d9f8.woff2",
  "fonts/39475a8bf2c3.woff2",
  "fonts/3a07650c46ab.woff2",
  "fonts/3a7b8d1a2f45.woff2",
  "fonts/530915311f54.woff2",
  "fonts/5ab42dd5a7c4.woff2",
  "fonts/5c784647e467.woff2",
  "fonts/66c87469b06f.woff2",
  "fonts/67f373742d30.woff2",
  "fonts/6bda0a5ca05d.woff2",
  "fonts/6eb131501a6f.woff2",
  "fonts/768460f2cf08.woff2",
  "fonts/81dd27da70d8.woff2",
  "fonts/85a64a11ad0c.woff2",
  "fonts/8f575f28f7d2.woff2",
  "fonts/93eb798906f2.woff2",
  "fonts/96bd6487ed74.woff2",
  "fonts/978becf94569.woff2",
  "fonts/a39bac68c30c.woff2",
  "fonts/a7fcd2e5b107.woff2",
  "fonts/b2c3044b791d.woff2",
  "fonts/b7efdc84b7df.woff2",
  "fonts/b8c580985a35.woff2",
  "fonts/b9affe67b7eb.woff2",
  "fonts/b9f68601ff99.woff2",
  "fonts/cd801fd7fba4.woff2",
  "fonts/cf8040b85b69.woff2",
  "fonts/d1c56a6060b1.woff2",
  "fonts/da4431f226e0.woff2",
  "fonts/e063772311b9.woff2",
  "fonts/f405c70ce64d.woff2",
  "fonts/f953ba2d6f83.woff2",
];
self.addEventListener("install", e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener("activate", e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener("fetch", e => {
  const req = e.request; if (req.method !== "GET" || new URL(req.url).origin !== location.origin) return;
  // الصفحة: من الشبكة أولاً لتصل التحديثات، ومن الذاكرة عند انقطاع الإنترنت
  if (req.mode === "navigate") {
    e.respondWith(fetch(req).then(r => { const c = r.clone(); caches.open(CACHE).then(x => x.put("index.html", c)); return r; }).catch(() => caches.match("index.html")));
    return;
  }
  e.respondWith(caches.match(req).then(h => h || fetch(req).then(r => { const c = r.clone(); caches.open(CACHE).then(x => x.put(req, c)); return r; })));
});
