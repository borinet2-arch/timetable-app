/* يعمل البرنامج بدون إنترنت، ويُنزّل كل إصدار جديد في الخلفية.
   الإصدار الجديد لا يعمل حتى يضغط المستخدم «حدّث الآن» داخل البرنامج. */
const VERSION = "25.2";
const CACHE = "timetable-v" + VERSION;
const FILES = [
  "./", "index.html", "app.js", "manifest.webmanifest",
  "vendor/html2canvas.min.js", "vendor/jspdf.umd.min.js",
  "icons/icon-192.png", "icons/icon-512.png", "icons/maskable-512.png", "icons/apple-180.png"
];

self.addEventListener("install", e => {
  // نحمّل الملفات من الشبكة مباشرة، لا من ذاكرة المتصفح، حتى لا يخلط إصداران
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: "reload" })))));
});

self.addEventListener("activate", e => {
  e.waitUntil(caches.keys()
    .then(ks => Promise.all(ks.filter(k => k.startsWith("timetable-") && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// زر «حدّث الآن» في البرنامج يرسل هذه الرسالة
self.addEventListener("message", e => { if (e.data === "SKIP_WAITING") self.skipWaiting(); });

self.addEventListener("fetch", e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== location.origin) return;
  // ملف الإصدارات وقائمة الرموز الملغاة يُقرآن من الشبكة دائمًا
  if (/\/(version|revoked)\.json$/.test(url.pathname)) return;
  if (req.mode === "navigate") {
    e.respondWith(caches.open(CACHE).then(c => c.match("./").then(h => h || fetch(req))));
    return;
  }
  e.respondWith(caches.open(CACHE).then(c => c.match(req, { ignoreSearch: true }).then(h => h || fetch(req).then(r => {
    if (r.ok) c.put(req, r.clone());
    return r;
  }))));
});
