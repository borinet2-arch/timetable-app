// يحمّل ملفات المصدر (سكربتات عادية) داخل Node للاختبار
const fs = require("fs"), path = require("path"), vm = require("vm");
const SRC = path.join(__dirname, "..", "src");
for (const f of ["core.js", "fft.js", "ecc.js", "imgutil.js", "robust.js", "lsb.js"]) {
  const p = path.join(SRC, f);
  if (fs.existsSync(p)) vm.runInThisContext(fs.readFileSync(p, "utf8"), { filename: p });
}
function readRaw(p) {
  const b = fs.readFileSync(p), w = b.readUInt32LE(0), h = b.readUInt32LE(4);
  return { width: w, height: h, data: new Uint8ClampedArray(b.buffer.slice(b.byteOffset + 8, b.byteOffset + 8 + w * h * 4)) };
}
function writeRaw(p, img) {
  const hdr = Buffer.alloc(8); hdr.writeUInt32LE(img.width, 0); hdr.writeUInt32LE(img.height, 4);
  fs.writeFileSync(p, Buffer.concat([hdr, Buffer.from(img.data.buffer, img.data.byteOffset, img.data.byteLength)]));
}
module.exports = { B: globalThis.Basma, readRaw, writeRaw };
