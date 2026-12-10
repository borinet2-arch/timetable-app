/* بصمة — تصحيح الأخطاء: ترميز التفافي (K=7، معدل 1/2) وفك بخوارزمية فيتربي الناعمة */
(function (B) {
  "use strict";
  const K = 7, NS = 1 << (K - 1), G1 = 0o133, G2 = 0o171;
  function parity(x) { x ^= x >>> 4; x ^= x >>> 2; x ^= x >>> 1; return x & 1; }
  // جدول المخرجات لكل حالة وبت داخل
  const OUT = new Uint8Array(NS * 2 * 2);
  for (let s = 0; s < NS; s++) for (let b = 0; b < 2; b++) {
    const reg = (b << (K - 1)) | s; // البت الجديد في الأعلى
    OUT[(s * 2 + b) * 2] = parity(reg & G1);
    OUT[(s * 2 + b) * 2 + 1] = parity(reg & G2);
  }
  function nextState(s, b) { return ((b << (K - 1)) | s) >>> 1; }

  // bits: مصفوفة 0/1 → مخرج بطول 2·(n+6)
  function encode(bits) {
    const n = bits.length, out = new Uint8Array(2 * (n + K - 1));
    let s = 0;
    for (let i = 0; i < n + K - 1; i++) {
      const b = i < n ? bits[i] : 0;
      out[2 * i] = OUT[(s * 2 + b) * 2];
      out[2 * i + 1] = OUT[(s * 2 + b) * 2 + 1];
      s = nextState(s, b);
    }
    return out;
  }

  // soft: قيم موجبة تعني 1 وسالبة تعني 0 → يعيد n بت
  function decode(soft, n) {
    const steps = n + K - 1;
    let metric = new Float64Array(NS).fill(-1e18), nm = new Float64Array(NS);
    metric[0] = 0;
    const prev = new Uint8Array(steps * NS), inBit = new Uint8Array(steps * NS);
    for (let t = 0; t < steps; t++) {
      nm.fill(-1e18);
      const s0 = soft[2 * t], s1 = soft[2 * t + 1];
      const maxB = t < n ? 2 : 1;
      for (let s = 0; s < NS; s++) {
        const m = metric[s];
        if (m <= -1e17) continue;
        for (let b = 0; b < maxB; b++) {
          const o = (s * 2 + b) * 2;
          const bm = (OUT[o] ? s0 : -s0) + (OUT[o + 1] ? s1 : -s1);
          const ns = nextState(s, b), v = m + bm;
          if (v > nm[ns]) { nm[ns] = v; prev[t * NS + ns] = s; inBit[t * NS + ns] = b; }
        }
      }
      const tmp = metric; metric = nm; nm = tmp;
    }
    const bits = new Uint8Array(n);
    let s = 0;
    for (let t = steps - 1; t >= 0; t--) {
      const b = inBit[t * NS + s];
      if (t < n) bits[t] = b;
      s = prev[t * NS + s];
    }
    return bits;
  }

  B.ecc = { encode, decode, codedLength: n => 2 * (n + K - 1) };
})(globalThis.Basma = globalThis.Basma || {});
