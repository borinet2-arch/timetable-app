// توليد أيقونات التطبيق من شعار SVG: node tests/icons.js
const { chromium } = require("playwright");
const path = require("path");
const OUT = path.join(__dirname, "..", "icons");
const svg = (pad) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#0b4f47"/><stop offset="1" stop-color="#13897a"/></linearGradient></defs>
<rect width="512" height="512" rx="${pad ? 0 : 112}" fill="url(#g)"/>
<g transform="translate(${pad ? 76 : 40} ${pad ? 76 : 40}) scale(${pad ? 0.703 : 0.844})">
<g fill="none" stroke="#fff" stroke-width="20" stroke-linecap="round">
<path d="M150 360c-26-34-34-68-34-102 0-78 62-140 140-140s140 62 140 140"/>
<path d="M196 392c-16-34-24-78-24-120 0-50 36-86 84-86s84 36 84 86c0 26 0 42-8 66"/>
<path d="M248 410c-16-42-24-86-24-136 0-26 16-42 32-42s32 16 32 42c0 52-8 96-32 136"/>
<path d="M330 392c8-24 16-50 16-76"/></g>
<circle cx="382" cy="366" r="66" fill="#d7ae55" stroke="#0b4f47" stroke-width="10"/>
<path d="M352 366l20 20 38-38" stroke="#fff" stroke-width="18" fill="none" stroke-linecap="round" stroke-linejoin="round"/></g></svg>`;
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 512, height: 512 } });
  for (const [name, size, pad] of [["icon-512.png", 512, false], ["icon-192.png", 192, false], ["apple-180.png", 180, true], ["maskable-512.png", 512, true]]) {
    await p.setViewportSize({ width: size, height: size });
    await p.setContent(`<html><body style="margin:0;background:transparent">${svg(pad).replace('width="512" height="512"', `width="${size}" height="${size}"`)}</body></html>`);
    await p.screenshot({ path: path.join(OUT, name), omitBackground: true, clip: { x: 0, y: 0, width: size, height: size } });
  }
  await b.close();
  console.log("icons done");
})();
