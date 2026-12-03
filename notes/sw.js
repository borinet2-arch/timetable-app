/* سجل الملاحظات: يعمل بدون إنترنت. الصفحة تُقرأ من الشبكة أولًا (لتصل التحديثات)، ومن الذاكرة عند انقطاع الإنترنت. */
const CACHE = "notes-v3";
const FILES = ["./", "index.html", "manifest.webmanifest", "names-template.xlsx", "../icons/icon-192.png", "../icons/icon-512.png", "../icons/apple-180.png"];
self.addEventListener("install", e => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES))) });
self.addEventListener("activate", e => e.waitUntil(caches.keys()
  .then(ks => Promise.all(ks.filter(k => k.startsWith("notes-") && k !== CACHE).map(k => caches.delete(k))))
  .then(() => self.clients.claim())));
self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET" || new URL(req.url).origin !== location.origin) return;
  e.respondWith(fetch(req).then(r => {
    if (r.ok) { const cp = r.clone(); caches.open(CACHE).then(c => c.put(req.mode === "navigate" ? "./" : req, cp)) }
    return r;
  }).catch(() => caches.match(req.mode === "navigate" ? "./" : req, { ignoreSearch: true })));
});
