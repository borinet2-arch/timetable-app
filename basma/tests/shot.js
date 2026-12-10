// لقطة لصفحة اختبار: node shot.js <url> <out.png> [width] [fn]
const { chromium } = require("playwright");
(async () => {
  const [url, out, w, fn] = process.argv.slice(2);
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: +(w || 1300), height: 900 }, deviceScaleFactor: 1 });
  p.on("console", m => console.log("console:", m.text()));
  p.on("pageerror", e => console.log("pageerror:", e.message));
  await p.goto(url);
  if (fn) await p.evaluate(fn + "()");
  await p.waitForTimeout(500);
  await p.screenshot({ path: out, fullPage: true });
  await b.close();
})();
