/* بصمة — البصمة الخفية الدقيقة (البت الأقل أهمية LSB)
   تحمل بيانات كاملة (الاسم، البريد، التاريخ، المعرف…) وتبقى سليمة ما دام الملف لم يُعد ضغطه (PNG، أو أُرسل كملف).
   الإطار ثابت 512 بايت ويُكرر حتى 9 مرات في مواضع مبعثرة بالمفتاح؛ الاستخراج بالتصويت. */
(function (B) {
  "use strict";
  const C = B.core;
  const FRAME = 512, FBITS = FRAME * 8, MAGIC = [0x42, 0x53, 0x4C, 0x31]; // "BSL1"

  function gcd(a, b) { while (b) { const t = a % b; a = b; b = t; } return a; }
  function plan(key, w, h) {
    const M = w * h * 3, r = C.rng(key + "|lsb|" + w + "x" + h);
    let step = Math.floor(M * (0.31 + 0.37 * r())) | 1;
    while (gcd(step, M) !== 1) step += 2;
    const start = Math.floor(r() * M);
    const copies = Math.min(9, Math.floor((M * 0.9) / FBITS));
    return { M, step, start, copies };
  }
  // مكرر المواضع: يتخطى البكسلات غير المعتمة
  function* slots(p, d) {
    let pos = p.start;
    for (let k = 0; k < p.M; k++) {
      const px = (pos / 3) | 0, ch = pos - px * 3;
      if (d[px * 4 + 3] === 255) yield px * 4 + ch;
      pos += p.step; if (pos >= p.M) pos -= p.M;
    }
  }

  function buildFrame(obj) {
    let bytes = C.utf8(JSON.stringify(obj));
    if (bytes.length > FRAME - 10) bytes = bytes.slice(0, FRAME - 10);
    const f = new Uint8Array(FRAME);
    f.set(MAGIC, 0); f[4] = bytes.length >> 8; f[5] = bytes.length & 255; f.set(bytes, 6);
    const crc = C.crc32(f, 0, 6 + bytes.length);
    f[6 + bytes.length] = crc >>> 24; f[7 + bytes.length] = (crc >>> 16) & 255; f[8 + bytes.length] = (crc >>> 8) & 255; f[9 + bytes.length] = crc & 255;
    // بقية الإطار عشوائية حتى لا يظهر نمط
    const r = C.rng("pad" + crc);
    for (let i = 10 + bytes.length; i < FRAME; i++) f[i] = (r() * 256) | 0;
    return f;
  }
  function parseFrame(f) {
    for (let i = 0; i < 4; i++) if (f[i] !== MAGIC[i]) return null;
    const len = (f[4] << 8) | f[5];
    if (len > FRAME - 10) return null;
    const crc = ((f[6 + len] << 24) | (f[7 + len] << 16) | (f[8 + len] << 8) | f[9 + len]) >>> 0;
    if (C.crc32(f, 0, 6 + len) !== crc) return null;
    try { return JSON.parse(C.fromUtf8(f.slice(6, 6 + len))); } catch (e) { return null; }
  }

  function embed(img, key, obj) {
    const p = plan(key, img.width, img.height);
    if (p.copies < 1) return { ok: false, reason: "small" };
    const f = buildFrame(obj), d = img.data, it = slots(p, d);
    for (let c = 0; c < p.copies; c++) for (let b = 0; b < FBITS; b++) {
      const n = it.next(); if (n.done) return { ok: true, copies: c };
      const bit = (f[b >> 3] >> (7 - (b & 7))) & 1;
      d[n.value] = (d[n.value] & 0xFE) | bit;
    }
    return { ok: true, copies: p.copies };
  }

  function extract(img, key) {
    const p = plan(key, img.width, img.height);
    if (p.copies < 1) return null;
    const d = img.data, it = slots(p, d), votes = new Int16Array(FBITS), frames = [];
    for (let c = 0; c < p.copies; c++) {
      const f = new Uint8Array(FRAME);
      for (let b = 0; b < FBITS; b++) {
        const n = it.next(); if (n.done) break;
        const bit = d[n.value] & 1;
        if (bit) f[b >> 3] |= 1 << (7 - (b & 7));
        votes[b] += bit ? 1 : -1;
      }
      const obj = parseFrame(f);
      if (obj) return { data: obj, copy: c, copies: p.copies, method: "direct" };
      frames.push(f);
    }
    const m = new Uint8Array(FRAME);
    for (let b = 0; b < FBITS; b++) if (votes[b] > 0) m[b >> 3] |= 1 << (7 - (b & 7));
    const obj = parseFrame(m);
    return obj ? { data: obj, copies: p.copies, method: "vote" } : null;
  }

  B.lsb = { embed, extract };
})(globalThis.Basma = globalThis.Basma || {});
