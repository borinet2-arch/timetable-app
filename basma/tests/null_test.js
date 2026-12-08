// اختبار الإنذار الكاذب: صور بلا بصمة أو بمفتاح مختلف يجب ألا تُكشف
const { B, readRaw } = require("./load");
const { execFileSync } = require("child_process");
const path = require("path");
const W = process.argv[2], PY = path.join(__dirname, "attacks.py");
const py = (...a) => execFileSync("python3", [PY, ...a.map(String)]);
const KEY = "BSK-TEST-KEY1-2345-6789";
const cands = Array.from({ length: 200 }, (_, i) => (0x5000 + i * 104729) >>> 0);
let fp = 0, n = 0, maxPilot = 0, maxReg = 0, maxSc = 0;
const srcs = [["astro", () => py("sample", `${W}/n_astro.raw`, "astronaut", 2)], ["coffee", () => py("sample", `${W}/n_coffee.raw`, "coffee", 1.6)],
  ["doc", () => py("docpage", `${W}/n_doc.raw`, 1240, 1754)], ["phone", () => py("toraw", path.join(__dirname, "../../assets/install-android.jpg"), `${W}/n_phone.raw`)],
  ["rocket", () => py("sample", `${W}/n_rocket.raw`, "rocket", 2)]];
for (const [name, mk] of srcs) {
  mk();
  // نسخة ببصمة من مفتاح آخر
  const other = readRaw(`${W}/n_${name}.raw`);
  B.robust.embed(other, { key: "BSK-OTHER-KEY", id: cands[7], strength: 5 });
  require("./load").writeRaw(`${W}/n_${name}_ok.raw`, other);
  for (const base of [`n_${name}`, `n_${name}_ok`]) for (const at of [["none"], ["jpeg", 70], ["scale", 0.73, 85], ["camera", 4, 2, 0.04, 2]]) {
    py("attack", `${W}/${base}.raw`, `${W}/n_att.raw`, ...at);
    const a = readRaw(`${W}/n_att.raw`);
    const r = B.robust.detect(B.img.luma(a), a.width, a.height, { key: KEY, candidates: cands });
    n++; if (r.found) fp++;
    const b = r.best;
    maxPilot = Math.max(maxPilot, r.bestPilot);
    if (b) { maxReg = Math.max(maxReg, b.matches[0] ? b.matches[0].score : 0); maxSc = Math.max(maxSc, b.dec.score); }
    console.log(base.padEnd(14), at.join(" ").padEnd(18), r.found ? "FALSE-POSITIVE" : "ok", "pilot", r.bestPilot.toFixed(1), b ? `crc=${b.dec.crcOk} sc=${b.dec.score.toFixed(1)} reg=${b.matches[0].score.toFixed(1)}` : "");
  }
}
console.log(`false positives ${fp}/${n}  maxPilot=${maxPilot.toFixed(1)} maxDecScore=${maxSc.toFixed(1)} maxReg=${maxReg.toFixed(1)}`);
