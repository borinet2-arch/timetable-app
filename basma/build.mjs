// بناء «بصمة» كملف HTML واحد يعمل بدون إنترنت: node basma/build.mjs
// يدمج: الخطوط (base64) + الأنماط + المكتبات + عامل pdf.js (base64) + ملفات المصدر → basma/index.html
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const DIR = path.dirname(fileURLToPath(import.meta.url));
const r = p => fs.readFileSync(path.join(DIR, p));
const t = p => r(p).toString("utf8");

const VERSION = JSON.parse(t("version.json")).version;

function jsTag(code, attrs = "") {
  // منع إغلاق الوسم أو تعليقات HTML داخل الكود
  const safe = code.replace(/<\/script/gi, "<\\/script").replace(/<!--/g, "<\\!--");
  return `<script${attrs}>${safe}\n</script>`;
}

const fonts = [
  ["cairo-arabic-400-normal.woff2", 400, "U+0600-06FF,U+0750-077F,U+0870-088E,U+0890-0891,U+0898-08E1,U+08E3-08FF,U+200C-200E,U+2010-2011,U+204F,U+2E41,U+FB50-FDFF,U+FE70-FE74,U+FE76-FEFC"],
  ["cairo-arabic-700-normal.woff2", 700, "U+0600-06FF,U+0750-077F,U+0870-088E,U+0890-0891,U+0898-08E1,U+08E3-08FF,U+200C-200E,U+2010-2011,U+204F,U+2E41,U+FB50-FDFF,U+FE70-FE74,U+FE76-FEFC"],
  ["cairo-latin-400-normal.woff2", 400, "U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD"],
  ["cairo-latin-700-normal.woff2", 700, "U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD"],
];
const fontCss = fonts.map(([f, w, range]) =>
  `@font-face{font-family:"Cairo";font-style:normal;font-weight:${w};font-display:swap;src:url(data:font/woff2;base64,${r("vendor/" + f).toString("base64")}) format("woff2");unicode-range:${range}}`).join("\n");

const css = `<style>\n${fontCss}\n${t("src/app.css")}\n</style>`;

const vendor = ["pdf-lib.min.js", "pdf.min.js", "jsQR.min.js", "qrcode.min.js", "jszip.min.js"]
  .map(f => jsTag(t("vendor/" + f), ` data-lib="${f}"`)).join("\n");
const worker = `<script type="text/plain" id="pdfjs-worker" data-b64>${r("vendor/pdf.worker.min.js").toString("base64")}</script>`;

// ملفات تعمل أيضًا داخل العامل الخلفي (data-w)
const workerSafe = ["core.js", "fft.js", "ecc.js", "imgutil.js", "robust.js", "lsb.js"];
const appFiles = [...workerSafe, "meta.js", "visible.js", "store.js", "engine.js", "detect.js", "web.js", "ui.js"];
const app = appFiles.map(f => jsTag(t("src/" + f), workerSafe.includes(f) ? ` data-w="${f}"` : "")).join("\n");

let html = t("src/index.src.html")
  .replace("<!--@CSS-->", () => css)
  .replace("<!--@VENDOR-->", () => vendor + "\n" + worker)
  .replace("<!--@APP-->", () => `<script>window.BASMA_VERSION=${JSON.stringify(VERSION)};</script>\n` + app);

fs.writeFileSync(path.join(DIR, "index.html"), html);
// عامل الخدمة يحمل رقم الإصدار حتى يتحدث الكاش
const sw = t("src/sw.src.js").replace("__VERSION__", VERSION);
fs.writeFileSync(path.join(DIR, "sw.js"), sw);
console.log(`basma/index.html ${(html.length / 1024 / 1024).toFixed(2)} MB — الإصدار ${VERSION}`);
