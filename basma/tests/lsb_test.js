const { B, readRaw } = require("./load");
const W = process.argv[2];
const img = readRaw(`${W}/coffee.raw`);
// اجعل بعض البكسلات شفافة
for (let i = 3; i < 4000 * 4; i += 4) img.data[i] = 128;
const obj = { v: 1, id: "A3F9-12C7", n: "محمد العتيبي", e: "m@x.com", t: "2026-12-08", w: "كتابي الأول" };
const r = B.lsb.embed(img, "K1", obj);
const x = B.lsb.extract(img, "K1");
console.log("embed", r, "extract", JSON.stringify(x));
console.log("wrong key", B.lsb.extract(img, "K2"));
// إفساد 3% من البتات
let flips = 0; for (let i = 0; i < img.data.length; i += 4 * 7) { if (Math.random() < 0.06) { img.data[i] ^= 1; flips++; } }
console.log("after noise", JSON.stringify(B.lsb.extract(img, "K1")), flips);
