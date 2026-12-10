/* بصمة — أدوات معالجة الصور الخام (بدون DOM): الإضاءة، التنعيم، التصغير، تصحيح المنظور */
(function (B) {
  "use strict";

  // {width,height,data:RGBA} → Float32Array إضاءة
  function luma(img) {
    const n = img.width * img.height, d = img.data, Y = new Float32Array(n);
    for (let i = 0, j = 0; i < n; i++, j += 4) Y[i] = 0.299 * d[j] + 0.587 * d[j + 1] + 0.114 * d[j + 2];
    return Y;
  }

  // تنعيم صندوقي منفصل بنصف قطر r (حواف ممتدة)
  function boxBlur(src, w, h, r, out) {
    out = out || new Float32Array(w * h);
    if (r < 1) { out.set(src); return out; }
    const tmp = new Float32Array(w * h), inv = 1 / (2 * r + 1);
    for (let y = 0; y < h; y++) {
      const o = y * w;
      let acc = 0;
      for (let k = -r; k <= r; k++) acc += src[o + Math.min(w - 1, Math.max(0, k))];
      for (let x = 0; x < w; x++) {
        tmp[o + x] = acc * inv;
        const add = Math.min(w - 1, x + r + 1), sub = Math.max(0, x - r);
        acc += src[o + add] - src[o + sub];
      }
    }
    for (let x = 0; x < w; x++) {
      let acc = 0;
      for (let k = -r; k <= r; k++) acc += tmp[Math.min(h - 1, Math.max(0, k)) * w + x];
      for (let y = 0; y < h; y++) {
        out[y * w + x] = acc * inv;
        const add = Math.min(h - 1, y + r + 1), sub = Math.max(0, y - r);
        acc += tmp[add * w + x] - tmp[sub * w + x];
      }
    }
    return out;
  }

  // تصغير بعامل صحيح f بمتوسط الكتلة
  function downsample(src, w, h, f) {
    if (f <= 1) return { data: src, width: w, height: h };
    const W = Math.floor(w / f), H = Math.floor(h / f), out = new Float32Array(W * H), inv = 1 / (f * f);
    for (let Y = 0; Y < H; Y++) for (let X = 0; X < W; X++) {
      let s = 0;
      for (let dy = 0; dy < f; dy++) { const o = (Y * f + dy) * w + X * f; for (let dx = 0; dx < f; dx++) s += src[o + dx]; }
      out[Y * W + X] = s * inv;
    }
    return { data: out, width: W, height: H };
  }

  // تصغير/تكبير بعامل غير صحيح (ثنائي خطي مع تنعيم مسبق عند التصغير)
  function resize(src, w, h, W, H) {
    const sx = w / W, sy = h / H;
    let s = src;
    const r = Math.floor(Math.min(sx, sy) / 2);
    if (r >= 1) s = boxBlur(src, w, h, r);
    const out = new Float32Array(W * H);
    for (let y = 0; y < H; y++) {
      const fy = (y + 0.5) * sy - 0.5;
      for (let x = 0; x < W; x++) out[y * W + x] = bilinear(s, w, h, (x + 0.5) * sx - 0.5, fy);
    }
    return out;
  }

  function bilinear(src, w, h, x, y) {
    if (x < 0) x = 0; else if (x > w - 1.001) x = w - 1.001;
    if (y < 0) y = 0; else if (y > h - 1.001) y = h - 1.001;
    const x0 = x | 0, y0 = y | 0, fx = x - x0, fy = y - y0, o = y0 * w + x0;
    return (src[o] * (1 - fx) + src[o + 1] * fx) * (1 - fy) + (src[o + w] * (1 - fx) + src[o + w + 1] * fx) * fy;
  }

  // مصفوفة تحويل منظوري من 4 نقاط مصدر إلى 4 نقاط هدف
  function homography(src, dst) {
    const A = [], b = [];
    for (let i = 0; i < 4; i++) {
      const [x, y] = src[i], [u, v] = dst[i];
      A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]); b.push(u);
      A.push([0, 0, 0, x, y, 1, -v * x, -v * y]); b.push(v);
    }
    const h = solve(A, b);
    return [h[0], h[1], h[2], h[3], h[4], h[5], h[6], h[7], 1];
  }
  function solve(A, b) {
    const n = b.length, M = A.map((r, i) => r.concat([b[i]]));
    for (let c = 0; c < n; c++) {
      let p = c;
      for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
      const t = M[c]; M[c] = M[p]; M[p] = t;
      const d = M[c][c] || 1e-12;
      for (let r = 0; r < n; r++) if (r !== c) {
        const f = M[r][c] / d;
        for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k];
      }
    }
    return M.map((r, i) => r[n] / (r[i] || 1e-12));
  }
  function applyH(H, x, y) {
    const d = H[6] * x + H[7] * y + H[8];
    return [(H[0] * x + H[1] * y + H[2]) / d, (H[3] * x + H[4] * y + H[5]) / d];
  }

  // تصحيح منظور صورة RGBA: corners = 4 نقاط (أعلى يمين، أعلى يسار… بأي ترتيب متسق: TL,TR,BR,BL)
  function warpQuad(img, corners, W, H) {
    const Hm = homography([[0, 0], [W, 0], [W, H], [0, H]], corners);
    const out = new Uint8ClampedArray(W * H * 4), d = img.data, w = img.width, h = img.height;
    // معامل التصغير التقريبي لاختيار عدد العينات
    const sideTop = Math.hypot(corners[1][0] - corners[0][0], corners[1][1] - corners[0][1]);
    const ss = Math.max(1, Math.min(4, Math.round(sideTop / W)));
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      let r = 0, g = 0, bb = 0;
      for (let sy = 0; sy < ss; sy++) for (let sx = 0; sx < ss; sx++) {
        const p = applyH(Hm, x + (sx + 0.5) / ss, y + (sy + 0.5) / ss);
        let px = p[0] - 0.5, py = p[1] - 0.5;
        if (px < 0) px = 0; else if (px > w - 1.001) px = w - 1.001;
        if (py < 0) py = 0; else if (py > h - 1.001) py = h - 1.001;
        const x0 = px | 0, y0 = py | 0, fx = px - x0, fy = py - y0, o = (y0 * w + x0) * 4, o2 = o + w * 4;
        const w00 = (1 - fx) * (1 - fy), w10 = fx * (1 - fy), w01 = (1 - fx) * fy, w11 = fx * fy;
        r += d[o] * w00 + d[o + 4] * w10 + d[o2] * w01 + d[o2 + 4] * w11;
        g += d[o + 1] * w00 + d[o + 5] * w10 + d[o2 + 1] * w01 + d[o2 + 5] * w11;
        bb += d[o + 2] * w00 + d[o + 6] * w10 + d[o2 + 2] * w01 + d[o2 + 6] * w11;
      }
      const q = (y * W + x) * 4, n = ss * ss;
      out[q] = r / n; out[q + 1] = g / n; out[q + 2] = bb / n; out[q + 3] = 255;
    }
    return { width: W, height: H, data: out };
  }

  B.img = { luma, boxBlur, downsample, resize, bilinear, homography, applyH, warpQuad };
})(globalThis.Basma = globalThis.Basma || {});
