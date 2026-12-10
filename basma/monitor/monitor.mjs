// مراقِب بصمة: يبحث في الإنترنت عن نسخك المسرّبة ويفحصها بمحرك الكشف نفسه.
// التشغيل: node basma/monitor/monitor.mjs  [--scan <رابط أو ملف>...]
// المتغيرات:
//   BASMA_MONITOR   محتوى «ملف المراقب» المصدَّر من التطبيق (السجل ← 🛰️ ملف المراقب). سري: فيه مفتاحك.
//   BRAVE_API_KEY   (اختياري) مفتاح Brave Search API للبحث في الويب.
//   GOOGLE_VISION_KEY (اختياري) مفتاح Google Cloud Vision للبحث العكسي بالصور (صور في monitor/refs).
// الإخراج: report.json و report.md (معرّفات النسخ والروابط فقط، بدون أسماء المستلمين).
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const DIR = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const jpeg = require("jpeg-js");
const { PNG } = require("pngjs");

for (const f of ["core.js", "fft.js", "ecc.js", "imgutil.js", "robust.js", "meta.js"])
  vm.runInThisContext(fs.readFileSync(path.join(DIR, "..", "src", f), "utf8"), { filename: f });
const B = globalThis.Basma;

/* ---------- الإعداد ---------- */
const args = process.argv.slice(2);
const scanOnly = [];
for (let i = 0; i < args.length; i++) if (args[i] === "--scan") while (args[i + 1] && !args[i + 1].startsWith("--")) scanOnly.push(args[++i]);
const cfgText = process.env.BASMA_MONITOR || (fs.existsSync(path.join(DIR, "monitor-config.json")) ? fs.readFileSync(path.join(DIR, "monitor-config.json"), "utf8") : "");
if (!cfgText) {
  const msg = "⚙️ المراقب غير مفعّل: صدّر «ملف المراقب» من التطبيق (السجل ← 🛰️ ملف المراقب) وضعه في أسرار GitHub باسم BASMA_MONITOR.";
  console.log(msg); fs.writeFileSync("report.json", JSON.stringify({ findings: [] })); fs.writeFileSync("report.md", msg + "\n"); process.exit(0);
}
const CFG = JSON.parse(cfgText);
const WATCH = JSON.parse(fs.readFileSync(path.join(DIR, "watch.json"), "utf8"));
const KEYS = CFG.keys.filter(Boolean);
const byId = new Map(CFG.issues.map(i => [i.id >>> 0, i]));
const bySha = new Map(CFG.issues.filter(i => i.sha).map(i => [i.sha, i]));
const CANDS = CFG.issues.map(i => i.id >>> 0);
const MAX_DL = WATCH.maxDownloads || 80, MAX_BYTES = 40 << 20;
const UA = "Mozilla/5.0 (compatible; BasmaMonitor/1.0)";

/* ---------- أدوات ---------- */
const log = (...a) => console.log(...a);
async function getBytes(u) {
  if (!/^https?:/i.test(u)) return { bytes: new Uint8Array(fs.readFileSync(u)), type: "" };
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 30000);
  try {
    const r = await fetch(u, { headers: { "user-agent": UA }, signal: ctl.signal, redirect: "follow" });
    if (!r.ok) throw new Error("HTTP " + r.status);
    const len = +r.headers.get("content-length") || 0;
    if (len > MAX_BYTES) throw new Error("كبير جدًا");
    const buf = new Uint8Array(await r.arrayBuffer());
    return { bytes: buf.length > MAX_BYTES ? buf.subarray(0, MAX_BYTES) : buf, type: r.headers.get("content-type") || "", url: r.url };
  } finally { clearTimeout(t); }
}
const sniff = b => b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46 ? "pdf" : b[0] === 0xff && b[1] === 0xd8 ? "jpeg"
  : b[0] === 0x89 && b[1] === 0x50 ? "png" : b[0] === 0x52 && b[8] === 0x57 && b[9] === 0x45 ? "webp" : "other";
function decodeImage(b, kind) {
  if (kind === "jpeg") { const r = jpeg.decode(b, { useTArray: true, maxMemoryUsageInMB: 1024, maxResolutionInMP: 200 }); return { width: r.width, height: r.height, data: r.data }; }
  if (kind === "png") { const r = PNG.sync.read(Buffer.from(b)); return { width: r.width, height: r.height, data: r.data }; }
  return null;
}
function robust(img) {
  const Y = B.img.luma(img);
  for (const key of KEYS) {
    const r = B.robust.detect(Y, img.width, img.height, { key, candidates: CANDS });
    if (r.found && byId.has(r.id >>> 0)) return { id: r.id >>> 0, conf: r.confidence };
  }
  return null;
}
// صور JPEG المضمّنة في PDF (مثل الكتب المعاد طباعتها أو المسطّحة)
function pdfJpegs(b) {
  const out = [], s = Buffer.from(b);
  let i = 0;
  while ((i = s.indexOf("/DCTDecode", i)) >= 0) {
    const st = s.indexOf("stream", i); if (st < 0) break;
    let p = st + 6; if (s[p] === 0x0d) p++; if (s[p] === 0x0a) p++;
    const en = s.indexOf("endstream", p); if (en < 0) break;
    if (s[p] === 0xff && s[p + 1] === 0xd8 && en - p > 20000) out.push(s.subarray(p, en));
    i = en;
  }
  return out.sort((a, b2) => b2.length - a.length).slice(0, 6);
}

/* ---------- فحص ملف ---------- */
const findings = [], seen = new Set(), queue = [];
function add(url, issue, method, conf, from) {
  if (findings.some(f => f.url === url && f.code === issue.code)) return;
  findings.push({ url, code: issue.code, method, conf, from });
  log(`  🎯 ${issue.code}  ${method}  ${conf}%  ← ${url}`);
}
async function inspect(url, from, depth) {
  if (seen.has(url) || seen.size >= MAX_DL) return;
  seen.add(url);
  let res;
  try { res = await getBytes(url); } catch (e) { log("  ✗", url, e.message); return; }
  const b = res.bytes, kind = sniff(b);
  const sha = crypto.createHash("sha256").update(b).digest("hex");
  if (bySha.has(sha)) add(url, bySha.get(sha), "نسخة مطابقة حرفيًا (SHA-256)", 100, from);
  if (kind !== "other") {
    for (const t of B.meta.scanTokens(b)) { const is = byId.get(t.id); if (is && is.token === t.token) add(url, is, "رمز البصمة داخل الملف", 99, from); }
  }
  try {
    if (kind === "jpeg" || kind === "png") {
      const img = decodeImage(b, kind), r = img && robust(img);
      if (r) add(url, byId.get(r.id), "البصمة الخفية المقاومة", r.conf, from);
    } else if (kind === "pdf") {
      for (const j of pdfJpegs(b)) { const r = robust(decodeImage(j, "jpeg")); if (r) { add(url, byId.get(r.id), "البصمة الخفية في صفحة PDF", r.conf, from); break; } }
    } else if (depth < 1 && /html|text/i.test(res.type || "")) {
      const html = new TextDecoder().decode(b), base = res.url || url, links = new Set();
      const re = /(?:src|href|data-src|content)=["']([^"']+)["']|background-image:url\(['"]?([^'")]+)/gi; let m;
      while ((m = re.exec(html))) {
        const u = m[1] || m[2];
        if (!/\.(pdf|jpe?g|png)(\?|$)/i.test(u) && !/cdn.*telesco|\/file\//i.test(u)) continue;
        try { links.add(new URL(u.replace(/&amp;/g, "&"), base).href); } catch (e) { /* */ }
      }
      for (const l of Array.from(links).slice(0, 40)) queue.push([l, url, depth + 1]);
    }
  } catch (e) { log("  ✗ فحص", url, e.message); }
}

/* ---------- مصادر البحث ---------- */
async function brave(q) {
  if (!process.env.BRAVE_API_KEY) return [];
  const r = await fetch("https://api.search.brave.com/res/v1/web/search?count=20&q=" + encodeURIComponent(q), { headers: { "X-Subscription-Token": process.env.BRAVE_API_KEY, accept: "application/json" } });
  if (!r.ok) { log("  ✗ Brave", r.status); return []; }
  const j = await r.json();
  return (j.web && j.web.results || []).map(x => x.url);
}
async function vision(file) {
  if (!process.env.GOOGLE_VISION_KEY) return [];
  const body = { requests: [{ image: { content: fs.readFileSync(file).toString("base64") }, features: [{ type: "WEB_DETECTION", maxResults: 50 }] }] };
  const r = await fetch("https://vision.googleapis.com/v1/images:annotate?key=" + process.env.GOOGLE_VISION_KEY, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  if (!r.ok) { log("  ✗ Vision", r.status); return []; }
  const w = ((await r.json()).responses || [])[0]?.webDetection || {};
  return [...(w.fullMatchingImages || []), ...(w.partialMatchingImages || []), ...(w.pagesWithMatchingImages || [])].map(x => x.url);
}

/* ---------- التشغيل ---------- */
const t0 = Date.now();
if (scanOnly.length) scanOnly.forEach(u => queue.push([u, "يدوي", 0]));
else {
  const titles = [...new Set([...(WATCH.titles || []), ...CFG.works.map(w => w.title)])].filter(t => t && t.length > 2);
  const queries = [...(WATCH.queries || [])];
  titles.forEach(t => queries.push(`"${t}" filetype:pdf`, `"${t}" pdf تحميل`));
  const toks = CFG.issues.filter(i => i.kind !== "video").map(i => i.token).slice(-60);
  for (let i = 0; i < toks.length; i += 5) queries.push(toks.slice(i, i + 5).map(t => `"${t}"`).join(" OR "));
  log(`🔎 ${queries.length} استعلام بحث` + (process.env.BRAVE_API_KEY ? "" : " (تخطّي: لا يوجد BRAVE_API_KEY)"));
  for (const q of queries) for (const u of await brave(q)) queue.push([u, "بحث: " + q, 0]);
  const refDir = path.join(DIR, "refs");
  const refs = fs.existsSync(refDir) ? fs.readdirSync(refDir).filter(f => /\.(jpe?g|png)$/i.test(f)) : [];
  log(`🖼️ ${refs.length} صورة للبحث العكسي` + (process.env.GOOGLE_VISION_KEY ? "" : " (تخطّي: لا يوجد GOOGLE_VISION_KEY)"));
  for (const f of refs) for (const u of await vision(path.join(refDir, f))) queue.push([u, "بحث بالصورة: " + f, 0]);
  for (const ch of WATCH.telegram || []) queue.push(["https://t.me/s/" + ch.replace(/^@|https?:\/\/t\.me\/(s\/)?/g, ""), "تيليجرام", 0]);
  for (const u of WATCH.urls || []) queue.push([u, "قائمة المراقبة", 0]);
}
log(`📥 فحص ${queue.length} رابط…`);
while (queue.length && seen.size < MAX_DL) { const [u, from, d] = queue.shift(); await inspect(u, from, d); }

const rep = { date: new Date().toISOString(), scanned: seen.size, seconds: Math.round((Date.now() - t0) / 1000), findings };
fs.writeFileSync("report.json", JSON.stringify(rep, null, 1));
const md = [`# تقرير مراقِب بصمة — ${rep.date.slice(0, 10)}`, "", `فُحص ${rep.scanned} رابط خلال ${rep.seconds} ث.`, ""];
if (findings.length) {
  md.push(`## ⚠️ وُجدت ${findings.length} نسخة مسرّبة`, "", "| المعرف | الرابط | طريقة الكشف | الثقة |", "|---|---|---|---|");
  findings.forEach(f => md.push(`| \`${f.code}\` | ${f.url} | ${f.method} | ${f.conf}% |`));
  md.push("", "اكتب المعرف في «كشف ← البحث بجزء» داخل التطبيق ليظهر لك اسم المستلم. ثم استخدم «بلاغ حذف».");
} else md.push("✅ لم تُوجد نسخ مسرّبة في المصادر المفحوصة.");
fs.writeFileSync("report.md", md.join("\n") + "\n");
log("\n" + md.join("\n"));
