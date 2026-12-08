// اختبار البصمة المقاومة ضد الهجمات: node robust_test.js <workdir> [strength]
const { B, readRaw, writeRaw } = require("./load");
const { execFileSync } = require("child_process");
const path = require("path");
const W = process.argv[2], STR = +(process.argv[3] || 3), ONLY = process.argv[4];
const PY = path.join(__dirname, "attacks.py");
const py = (...a) => execFileSync("python3", [PY, ...a.map(String)]);
const KEY = "BSK-TEST-KEY1-2345-6789", ID = 0xA3F912C7;
const others = Array.from({ length: 30 }, (_, i) => (0x1000 + i * 7919) >>> 0);
const imgs = {
  astro: () => py("sample", `${W}/astro.raw`, "astronaut", 2),
  coffee: () => py("sample", `${W}/coffee.raw`, "coffee", 1.6),
  doc: () => py("docpage", `${W}/doc.raw`, 1240, 1754),
  phone: () => py("toraw", path.join(__dirname, "../../assets/install-android.jpg"), `${W}/phone.raw`),
};
const attacks = [
  ["none"], ["jpeg", 75], ["jpeg", 50], ["scale", 0.5, 85], ["scale", 0.7, 80], ["scale", 1.37, 85], ["crop", 0.45],
  ["rotate", 2, 1.0], ["rotate", 7, 0.9], ["screenshot", 0.8], ["blur", 1.0], ["bright", 0.8, 20], ["gray"],
  ["camera", 1, 3, 0.04, 2.2], ["camera", 2, -6, 0.06, 1.6], ["camera", 3, 1, 0.03, 3.0],
];
const summary = [];
for (const [name, mk] of Object.entries(imgs)) {
  if (ONLY && !ONLY.split(",").includes(name)) continue;
  mk();
  const img = readRaw(`${W}/${name}.raw`);
  const orig = Float32Array.from(img.data);
  const info = B.robust.embed(img, { key: KEY, id: ID, strength: STR });
  let mse = 0; for (let i = 0; i < img.data.length; i += 4) { const d = img.data[i] - orig[i]; mse += d * d; }
  const psnr = 10 * Math.log10(255 * 255 / (mse / (img.data.length / 4)));
  writeRaw(`${W}/${name}.wm.raw`, img);
  py("topng", `${W}/${name}.wm.raw`, `${W}/${name}.wm.png`);
  console.log(`\n== ${name} ${img.width}x${img.height} cell=${info.cell} strength=${STR} PSNR=${psnr.toFixed(1)}dB`);
  for (const at of attacks) {
    py("attack", `${W}/${name}.wm.raw`, `${W}/${name}.att.raw`, ...at);
    const a = readRaw(`${W}/${name}.att.raw`);
    const t = Date.now();
    const r = B.robust.detect(B.img.luma(a), a.width, a.height, { key: KEY, candidates: [ID, ...others] });
    const ok = r.found && r.id === ID;
    const b = r.best;
    console.log(`${at.join(" ").padEnd(26)} ${ok ? "OK " : r.found ? "BAD" : "-- "} ${a.width}x${a.height} pilot=${b ? b.pilotZ.toFixed(1) : "-"} crc=${b ? b.dec.crcOk : "-"} sc=${b ? b.dec.score.toFixed(1) : "-"} reg=${b && b.matches[0] ? b.matches[0].score.toFixed(1) : "-"} via=${b ? b.src : "-"} cell=${r.cellPx ? r.cellPx.toFixed(2) : "-"} ang=${r.angle != null ? r.angle.toFixed(1) : "-"} ${Date.now() - t}ms`);
    summary.push(ok);
  }
}
console.log(`\nTOTAL ${summary.filter(Boolean).length}/${summary.length}`);
