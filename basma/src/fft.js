/* بصمة — تحويل فورييه السريع (أحادي وثنائي البعد) لأحجام هي قوى للعدد 2 */
(function (B) {
  "use strict";
  const cache = {};
  function tables(n) {
    if (cache[n]) return cache[n];
    const levels = Math.log2(n) | 0;
    if ((1 << levels) !== n) throw new Error("FFT size must be power of 2");
    const cos = new Float64Array(n / 2), sin = new Float64Array(n / 2);
    for (let i = 0; i < n / 2; i++) { cos[i] = Math.cos(2 * Math.PI * i / n); sin[i] = Math.sin(2 * Math.PI * i / n); }
    const rev = new Uint32Array(n);
    for (let i = 0; i < n; i++) {
      let x = i, r = 0;
      for (let b = 0; b < levels; b++) { r = (r << 1) | (x & 1); x >>>= 1; }
      rev[i] = r;
    }
    return (cache[n] = { cos, sin, rev });
  }

  // fft في المكان؛ inverse=true للعكسي (بدون القسمة على n)
  function fft(re, im, inverse) {
    const n = re.length, t = tables(n), rev = t.rev, cosT = t.cos, sinT = t.sin;
    for (let i = 0; i < n; i++) {
      const j = rev[i];
      if (j > i) {
        let tmp = re[i]; re[i] = re[j]; re[j] = tmp;
        tmp = im[i]; im[i] = im[j]; im[j] = tmp;
      }
    }
    const sgn = inverse ? 1 : -1;
    for (let size = 2; size <= n; size <<= 1) {
      const half = size >> 1, step = n / size;
      for (let i = 0; i < n; i += size) {
        for (let j = i, k = 0; j < i + half; j++, k += step) {
          const l = j + half;
          const c = cosT[k], s = sgn * sinT[k];
          const tre = re[l] * c - im[l] * s;
          const tim = re[l] * s + im[l] * c;
          re[l] = re[j] - tre; im[l] = im[j] - tim;
          re[j] += tre; im[j] += tim;
        }
      }
    }
  }

  // ثنائي البعد: مصفوفة w×h مخزنة صفًا بعد صف
  function fft2(re, im, w, h, inverse) {
    const rr = new Float64Array(w), ri = new Float64Array(w);
    for (let y = 0; y < h; y++) {
      const o = y * w;
      for (let x = 0; x < w; x++) { rr[x] = re[o + x]; ri[x] = im[o + x]; }
      fft(rr, ri, inverse);
      for (let x = 0; x < w; x++) { re[o + x] = rr[x]; im[o + x] = ri[x]; }
    }
    const cr = new Float64Array(h), ci = new Float64Array(h);
    for (let x = 0; x < w; x++) {
      for (let y = 0; y < h; y++) { cr[y] = re[y * w + x]; ci[y] = im[y * w + x]; }
      fft(cr, ci, inverse);
      for (let y = 0; y < h; y++) { re[y * w + x] = cr[y]; im[y * w + x] = ci[y]; }
    }
    if (inverse) {
      const s = 1 / (w * h);
      for (let i = 0; i < re.length; i++) { re[i] *= s; im[i] *= s; }
    }
  }

  // ارتباط دائري: corr[d] = Σ a[x+d]·b[x]
  function xcorr2(aRe, w, h, bFre, bFim) {
    const re = Float64Array.from(aRe), im = new Float64Array(w * h);
    fft2(re, im, w, h, false);
    for (let i = 0; i < re.length; i++) {
      const ar = re[i], ai = im[i], br = bFre[i], bi = -bFim[i];
      re[i] = ar * br - ai * bi; im[i] = ar * bi + ai * br;
    }
    fft2(re, im, w, h, true);
    return re;
  }

  B.fft = { fft, fft2, xcorr2 };
})(globalThis.Basma = globalThis.Basma || {});
