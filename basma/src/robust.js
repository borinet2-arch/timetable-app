/* بصمة — البصمة الخفية المقاومة
   طيف منتشر مبلّط: بلاطة 64×64 خلية تتكرر على الصورة كلها. ربع الخلايا «دليل» ثابت للمزامنة،
   والباقي يحمل 108 بت مرمّزة (معرف 32 بت + CRC16، بترميز التفافي).
   الكشف: الارتباط الذاتي يكشف الشبكة الدورية (الحجم والدوران) ← طيّ البلاطات فوق بعض ← مطابقة الدليل
   (الإزاحة والاتجاه) ← فك فيتربي ← تحقق CRC ومطابقة السجل. */
(function (B) {
  "use strict";
  const C = B.core, F = B.fft, E = B.ecc, I = B.img;
  const N = 64, CS = 2, T = N * CS, NB = 48, NC = 108, PILOT_FRAC = 0.25;
  let WCLIP = 3;

  const layouts = {};
  function layout(key) {
    if (layouts[key]) return layouts[key];
    const r = C.rng(key + "|bsm-layout-v1");
    const cells = C.shuffle(Array.from({ length: N * N }, (_, i) => i), r);
    const nPilot = Math.round(N * N * PILOT_FRAC);
    const bitOf = new Int16Array(N * N).fill(-1);
    const chip = new Int8Array(N * N);
    for (let i = 0; i < N * N; i++) chip[i] = r() < 0.5 ? -1 : 1;
    const cellsOfBit = Array.from({ length: NC }, () => []);
    for (let k = nPilot; k < cells.length; k++) {
      const b = (k - nPilot) % NC;
      bitOf[cells[k]] = b;
      cellsOfBit[b].push(cells[k]);
    }
    // قالب الدليل بدقة نصف خلية 128×128 وتحويله
    const re = new Float64Array(T * T), im = new Float64Array(T * T);
    for (let Y = 0; Y < T; Y++) for (let X = 0; X < T; X++) {
      const c = (Y >> 1) * N + (X >> 1);
      re[Y * T + X] = bitOf[c] < 0 ? chip[c] : 0;
    }
    F.fft2(re, im, T, T, false);
    return (layouts[key] = { bitOf, chip, cellsOfBit, tplRe: re, tplIm: im });
  }

  function payloadBits(id) {
    const bytes = C.idToBytes(id >>> 0), crc = C.crc16(bytes), bits = new Uint8Array(NB);
    for (let i = 0; i < 32; i++) bits[i] = (id >>> (31 - i)) & 1;
    for (let i = 0; i < 16; i++) bits[32 + i] = (crc >>> (15 - i)) & 1;
    return bits;
  }
  function codeword(id) { return E.encode(payloadBits(id)); }

  // قيم البلاطة ±1 لكل خلية
  function tile(key, id) {
    const L = layout(key), cw = codeword(id), t = new Float32Array(N * N);
    for (let c = 0; c < N * N; c++) {
      const b = L.bitOf[c];
      t[c] = b < 0 ? L.chip[c] : L.chip[c] * (cw[b] ? 1 : -1);
    }
    return t;
  }

  function autoCell(w, h) { return C.clamp(Math.round(Math.min(w, h) / 400), 2, 24); }

  // حقل العلامة بدقة البكسل (±1 مع تنعيم الحواف للخلايا الكبيرة)
  function field(key, id, w, h, s, ox, oy) {
    const t = tile(key, id), f = new Float32Array(w * h);
    ox = ox || 0; oy = oy || 0;
    for (let y = 0; y < h; y++) {
      const row = (Math.floor((y + oy) / s) % N) * N, o = y * w;
      for (let x = 0; x < w; x++) f[o + x] = t[row + (Math.floor((x + ox) / s) % N)];
    }
    if (s >= 3) {
      const r = Math.max(1, Math.floor(s / 3));
      const g = I.boxBlur(f, w, h, r);
      // استعادة السعة بعد التنعيم
      let a = 0, b = 0;
      for (let i = 0; i < f.length; i += 7) { a += Math.abs(f[i]); b += Math.abs(g[i]); }
      const k = b > 0 ? a / b * 0.85 : 1;
      for (let i = 0; i < f.length; i++) f[i] = C.clamp(g[i] * k, -1.3, 1.3);
    }
    return f;
  }

  // دمج البصمة في صورة RGBA (تعديل في المكان)
  function embed(img, opt) {
    const w = img.width, h = img.height, d = img.data;
    const s = opt.cell && opt.cell !== "auto" ? +opt.cell : autoCell(w, h);
    const alpha = opt.strength || 3;
    const fld = field(opt.key, opt.id, w, h, s);
    let mask = null;
    if (opt.adaptive !== false) {
      const Y = I.luma(img), bl = I.boxBlur(Y, w, h, 1);
      for (let i = 0; i < Y.length; i++) bl[i] = Math.abs(Y[i] - bl[i]);
      mask = I.boxBlur(bl, w, h, 3);
    }
    for (let i = 0, j = 0; i < w * h; i++, j += 4) {
      if (d[j + 3] === 0) continue;
      const m = mask ? C.clamp(0.6 + mask[i] / 6, 0.6, 1.8) : 1;
      const dv = alpha * m * fld[i];
      d[j] = d[j] + dv; d[j + 1] = d[j + 1] + dv; d[j + 2] = d[j + 2] + dv; // Uint8ClampedArray يقرّب ويقص
    }
    return { cell: s, strength: alpha };
  }

  // طبقة شفافة (للفيديو و PDF): أبيض/أسود بشفافية صغيرة
  function overlay(key, id, w, h, s, alpha255) {
    const fld = field(key, id, w, h, s), out = new Uint8ClampedArray(w * h * 4);
    for (let i = 0, j = 0; i < w * h; i++, j += 4) {
      const v = fld[i], c = v > 0 ? 255 : 0;
      out[j] = c; out[j + 1] = c; out[j + 2] = c; out[j + 3] = Math.min(255, Math.abs(v) * alpha255);
    }
    return { width: w, height: h, data: out };
  }

  /* ======================= الكشف ======================= */

  function residual(Y, w, h) {
    const bl = I.boxBlur(Y, w, h, 2), r = new Float32Array(w * h);
    for (let i = 0; i < r.length; i++) r[i] = Y[i] - bl[i];
    const sq = new Float32Array(w * h);
    for (let i = 0; i < r.length; i++) sq[i] = r[i] * r[i];
    const e = I.boxBlur(sq, w, h, 4);
    for (let i = 0; i < r.length; i++) {
      let v = r[i] / (Math.sqrt(e[i]) + 0.8);
      r[i] = v > 2.5 ? 2.5 : v < -2.5 ? -2.5 : v;
    }
    return r;
  }

  function Pyramid(Y, w, h) {
    this.Y = Y; this.w = w; this.h = h; this.levels = {};
  }
  Pyramid.prototype.level = function (f) {
    f = Math.max(1, f | 0);
    if (this.levels[f]) return this.levels[f];
    const ds = I.downsample(this.Y, this.w, this.h, f);
    return (this.levels[f] = { f, w: ds.width, h: ds.height, R: residual(ds.data, ds.width, ds.height) });
  };

  // طيّ البقايا على بلاطة 128×128 حسب تحويل خطي (خلايا لكل بكسل)
  function fold(lv, Ji, reg) {
    const acc = new Float64Array(T * T), cnt = new Uint32Array(T * T);
    const w = lv.w, h = lv.h, R = lv.R;
    const a = Ji[0] * CS, b = Ji[1] * CS, c = Ji[2] * CS, d = Ji[3] * CS;
    // حد أعلى للمساحة: منطقة مركزية
    const maxPix = 6e6;
    let x0 = 0, y0 = 0, x1 = w, y1 = h;
    if (reg) {
      x0 = Math.max(0, Math.floor(reg[0] / lv.f)); y0 = Math.max(0, Math.floor(reg[1] / lv.f));
      x1 = Math.min(w, Math.ceil(reg[2] / lv.f)); y1 = Math.min(h, Math.ceil(reg[3] / lv.f));
    }
    if ((x1 - x0) * (y1 - y0) > maxPix) {
      const k = Math.sqrt(maxPix / ((x1 - x0) * (y1 - y0)));
      const cw = Math.floor((x1 - x0) * k), ch = Math.floor((y1 - y0) * k);
      x0 = (x0 + x1 - cw) >> 1; y0 = (y0 + y1 - ch) >> 1; x1 = x0 + cw; y1 = y0 + ch;
    }
    for (let y = y0; y < y1; y++) {
      let u = a * x0 + b * y, v = c * x0 + d * y;
      const o = y * w;
      for (let x = x0; x < x1; x++) {
        const X = Math.floor(u) & (T - 1), Yv = Math.floor(v) & (T - 1), k = Yv * T + X;
        acc[k] += R[o + x]; cnt[k]++;
        u += a; v += c;
      }
    }
    let filled = 0;
    for (let i = 0; i < acc.length; i++) if (cnt[i]) { acc[i] /= cnt[i]; filled++; }
    return { F: acc, coverage: filled / acc.length };
  }

  const DIH = [[1, 0, 0, 1], [0, -1, 1, 0], [-1, 0, 0, -1], [0, 1, -1, 0], [-1, 0, 0, 1], [1, 0, 0, -1], [0, 1, 1, 0], [0, -1, -1, 0]];
  function dihedral(Fd, k) {
    if (k === 0) return Fd;
    const m = DIH[k], out = new Float64Array(T * T);
    for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
      const sx = (m[0] * x + m[1] * y) & (T - 1), sy = (m[2] * x + m[3] * y) & (T - 1);
      out[y * T + x] = Fd[sy * T + sx];
    }
    return out;
  }

  function pilotSearch(L, Fd, variants) {
    let best = { z: -1 };
    for (const k of variants) {
      const V = dihedral(Fd, k);
      const corr = F.xcorr2(V, T, T, L.tplRe, L.tplIm);
      let mx = -Infinity, mi = 0, s = 0, s2 = 0;
      for (let i = 0; i < corr.length; i++) {
        const v = corr[i]; s += v; s2 += v * v;
        if (v > mx) { mx = v; mi = i; }
      }
      const n = corr.length, mean = s / n, sd = Math.sqrt(Math.max(1e-12, s2 / n - mean * mean));
      const z = (mx - mean) / sd;
      if (z > best.z) best = { z, k, sx: mi % T, sy: (mi / T) | 0, V };
    }
    return best;
  }

  // استخراج البتات الناعمة (إحصاء t) بعد معرفة الإزاحة
  function softBits(L, V, sx, sy) {
    const vals = new Float64Array(N * N);
    for (let row = 0; row < N; row++) for (let col = 0; col < N; col++) {
      let s = 0;
      for (let b = 0; b < CS; b++) for (let a = 0; a < CS; a++)
        s += V[((CS * row + b + sy) & (T - 1)) * T + ((CS * col + a + sx) & (T - 1))];
      vals[row * N + col] = s;
    }
    const mu = new Float64Array(NC), n = new Float64Array(NC);
    for (let b = 0; b < NC; b++) {
      const cs = L.cellsOfBit[b];
      let s = 0;
      for (const c of cs) s += L.chip[c] * vals[c];
      mu[b] = s / cs.length; n[b] = cs.length;
    }
    let ss = 0, cntAll = 0;
    for (let b = 0; b < NC; b++) for (const c of L.cellsOfBit[b]) {
      const e = L.chip[c] * vals[c] - mu[b]; ss += e * e; cntAll++;
    }
    const sw = Math.sqrt(ss / Math.max(1, cntAll - NC)) || 1e-9;
    const z = new Float64Array(NC);
    for (let b = 0; b < NC; b++) z[b] = mu[b] * Math.sqrt(n[b]) / sw;
    return z;
  }

  function scoreCodeword(z, cw) {
    let s = 0;
    for (let b = 0; b < NC; b++) s += cw[b] ? z[b] : -z[b];
    return s / Math.sqrt(NC);
  }

  function decodeSoft(z) {
    const bits = E.decode(z, NB);
    let id = 0;
    for (let i = 0; i < 32; i++) id = (id << 1) | bits[i];
    id >>>= 0;
    let crc = 0;
    for (let i = 0; i < 16; i++) crc = (crc << 1) | bits[32 + i];
    const ok = C.crc16(C.idToBytes(id)) === crc;
    return { id, crcOk: ok, score: scoreCodeword(z, codeword(id)) };
  }

  /* --- الارتباط الذاتي لاكتشاف الشبكة --- */
  function acfPeaks(lv, L, cx, cy) {
    if (!L) { L = 1; while (L * 2 <= Math.min(lv.w, lv.h) && L * 2 <= 1024) L *= 2; }
    if (L < 256) return { L, peaks: [] };
    if (cx == null) { cx = lv.w / 2; cy = lv.h / 2; }
    const x0 = Math.max(0, Math.min(lv.w - L, Math.round(cx - L / 2))), y0 = Math.max(0, Math.min(lv.h - L, Math.round(cy - L / 2)));
    const re = new Float64Array(L * L), im = new Float64Array(L * L);
    for (let y = 0; y < L; y++) for (let x = 0; x < L; x++) re[y * L + x] = lv.R[(y0 + y) * lv.w + x0 + x];
    F.fft2(re, im, L, L, false);
    // تبييض الطيف: قسمة المقدار على متوسطه المحلي وقصّ القمم الحادة (تموّج الشاشة وأسطر النص)
    const mag = new Float32Array(L * L);
    for (let i = 0; i < re.length; i++) mag[i] = Math.sqrt(re[i] * re[i] + im[i] * im[i]);
    mag[0] = 0;
    const loc = I.boxBlur(mag, L, L, 6);
    for (let i = 0; i < re.length; i++) { const v = mag[i] / (loc[i] + 1e-9); re[i] = v > WCLIP ? WCLIP : v; im[i] = 0; }
    re[0] = 0;
    F.fft2(re, im, L, L, true);
    const A = re, at = (x, y) => A[(((y % L) + L) % L) * L + (((x % L) + L) % L)];
    const rmin = 72, rmax = L / 2 - 3;
    // إحصاءات الحلقة
    let s = 0, s2 = 0, n = 0;
    for (let y = 0; y <= rmax; y += 2) for (let x = -rmax; x <= rmax; x += 2) {
      const r = Math.hypot(x, y); if (r < rmin || r > rmax) continue;
      const v = at(x, y); s += v; s2 += v * v; n++;
    }
    const mean = s / n, sd = Math.sqrt(Math.max(1e-12, s2 / n - mean * mean));
    const peaks = [];
    for (let y = 0; y <= rmax; y++) for (let x = -rmax; x <= rmax; x++) {
      if (y === 0 && x < 0) continue;
      const r = Math.hypot(x, y); if (r < rmin || r > rmax) continue;
      const v = at(x, y), z = (v - mean) / sd;
      if (z < 4) continue;
      let isMax = true;
      for (let dy = -2; dy <= 2 && isMax; dy++) for (let dx = -2; dx <= 2; dx++) {
        if ((dx || dy) && at(x + dx, y + dy) > v) { isMax = false; break; }
      }
      if (!isMax) continue;
      const l = at(x - 1, y), rr = at(x + 1, y), u = at(x, y - 1), dd = at(x, y + 1);
      const px = x + 0.5 * (l - rr) / (l - 2 * v + rr || -1e-9), py = y + 0.5 * (u - dd) / (u - 2 * v + dd || -1e-9);
      peaks.push({ x: px, y: py, z });
    }
    peaks.sort((a, b) => b.z - a.z);
    return { L, peaks: peaks.slice(0, 24), at, mean, sd };
  }

  function refineLattice(ac, v1, v2) {
    // مربعات صغرى على توافقيات الشبكة
    const L = ac.L, eq = [];
    for (let k1 = -4; k1 <= 4; k1++) for (let k2 = -4; k2 <= 4; k2++) {
      if (!k1 && !k2) continue;
      const px = k1 * v1[0] + k2 * v2[0], py = k1 * v1[1] + k2 * v2[1];
      if (Math.hypot(px, py) > L / 2 - 4) continue;
      let bx = Math.round(px), by = Math.round(py), bv = -Infinity;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
        const v = ac.at(Math.round(px) + dx, Math.round(py) + dy);
        if (v > bv) { bv = v; bx = Math.round(px) + dx; by = Math.round(py) + dy; }
      }
      const z = (bv - ac.mean) / ac.sd;
      if (z < 3) continue;
      const l = ac.at(bx - 1, by), r = ac.at(bx + 1, by), u = ac.at(bx, by - 1), d = ac.at(bx, by + 1);
      const sx = bx + 0.5 * (l - r) / (l - 2 * bv + r || -1e-9), sy = by + 0.5 * (u - d) / (u - 2 * bv + d || -1e-9);
      eq.push({ k1, k2, x: sx, y: sy, w: Math.min(z, 20) });
    }
    if (eq.length < 3) return null;
    // حل [k1 k2]·[v1;v2] = p
    let a11 = 0, a12 = 0, a22 = 0, bx1 = 0, bx2 = 0, by1 = 0, by2 = 0;
    for (const e of eq) {
      a11 += e.w * e.k1 * e.k1; a12 += e.w * e.k1 * e.k2; a22 += e.w * e.k2 * e.k2;
      bx1 += e.w * e.k1 * e.x; bx2 += e.w * e.k2 * e.x; by1 += e.w * e.k1 * e.y; by2 += e.w * e.k2 * e.y;
    }
    const det = a11 * a22 - a12 * a12;
    if (Math.abs(det) < 1e-9) return null;
    const nv1 = [(a22 * bx1 - a12 * bx2) / det, (a22 * by1 - a12 * by2) / det];
    const nv2 = [(a11 * bx2 - a12 * bx1) / det, (a11 * by2 - a12 * by1) / det];
    return { v1: nv1, v2: nv2, support: eq.length };
  }

  function latticeHyps(ac) {
    const P = ac.peaks, out = [];
    const n = Math.min(P.length, 12);
    for (let i = 0; i < n; i++) {
      const p = P[i], lp = Math.hypot(p.x, p.y);
      let bestJ = -1, bestS = 0;
      for (let j = 0; j < n; j++) {
        if (j === i) continue;
        for (const sg of [1, -1]) {
          const q = { x: sg * P[j].x, y: sg * P[j].y }, lq = Math.hypot(q.x, q.y);
          const ratio = lq / lp, cos = (p.x * q.x + p.y * q.y) / (lp * lq);
          if (ratio < 0.85 || ratio > 1.18 || Math.abs(cos) > 0.3) continue;
          // q يجب أن يكون دورانًا موجبًا لـ p
          if (p.x * q.y - p.y * q.x <= 0) continue;
          const sc = p.z + P[j].z;
          if (sc > bestS) { bestS = sc; bestJ = j * 2 + (sg < 0 ? 1 : 0); }
        }
      }
      if (bestJ >= 0) {
        const j = bestJ >> 1, sg = bestJ & 1 ? -1 : 1;
        out.push({ v1: [p.x, p.y], v2: [sg * P[j].x, sg * P[j].y], score: bestS });
      }
      out.push({ v1: [p.x, p.y], v2: [-p.y, p.x], score: p.z * 0.6 });
    }
    // إزالة المكرر
    out.sort((a, b) => b.score - a.score);
    const uniq = [];
    for (const h of out) {
      if (uniq.some(u => Math.hypot(u.v1[0] - h.v1[0], u.v1[1] - h.v1[1]) < 3 && Math.hypot(u.v2[0] - h.v2[0], u.v2[1] - h.v2[1]) < 3)) continue;
      uniq.push(h);
      if (uniq.length >= 5) break;
    }
    return uniq.map(h => Object.assign(h, refineLattice(ac, h.v1, h.v2) || {}));
  }

  function inv2(J) {
    const det = J[0] * J[3] - J[1] * J[2];
    return [J[3] / det, -J[1] / det, -J[2] / det, J[0] / det];
  }

  // تقييم فرضية: J (بكسل كامل الدقة لكل خلية، أعمدة: اتجاه u واتجاه v)
  function evalHyp(pyr, L, J, variants, reg) {
    const cell = Math.sqrt(Math.abs(J[0] * J[3] - J[1] * J[2]));
    const f = Math.max(1, Math.floor(cell / 2.0));
    const lv = pyr.level(f);
    const Jl = [J[0] / f, J[1] / f, J[2] / f, J[3] / f];
    const fd = fold(lv, inv2(Jl), reg);
    if (fd.coverage < 0.3) return { z: 0 };
    const ps = pilotSearch(L, fd.F, variants || [0, 1, 2, 3, 4, 5, 6, 7]);
    ps.J = J; ps.f = f; ps.coverage = fd.coverage; ps.reg = reg;
    return ps;
  }

  function refineHyp(pyr, L, h0) {
    let best = h0;
    const steps = [0.004, 0.002, 0.001, 0.0005];
    for (const st of steps) {
      let improved = true, guard = 0;
      while (improved && guard++ < 6) {
        improved = false;
        for (const p of ["s", "r", "a", "h"]) for (const sg of [1, -1]) {
          const J = best.J.slice(), e = sg * st;
          let M;
          if (p === "s") M = [1 + e, 0, 0, 1 + e];
          else if (p === "r") M = [Math.cos(e), -Math.sin(e), Math.sin(e), Math.cos(e)];
          else if (p === "a") M = [1 + e, 0, 0, 1 - e];
          else M = [1, e, e, 1];
          const NJ = [M[0] * J[0] + M[1] * J[2], M[0] * J[1] + M[1] * J[3], M[2] * J[0] + M[3] * J[2], M[2] * J[1] + M[3] * J[3]];
          const r = evalHyp(pyr, L, NJ, [best.k], best.reg);
          if (r.z > best.z * 1.002) { best = r; improved = true; }
        }
      }
    }
    return best;
  }

  /**
   * كشف البصمة في صورة إضاءة
   * opt: { key, candidates:[ids], onProgress }
   */
  function detect(Y, w, h, opt) {
    const t0 = Date.now();
    const L = layout(opt.key);
    // تصغير مبدئي للصور الضخمة
    let f0 = 1;
    while (Math.max(w, h) / f0 > 4096) f0++;
    if (f0 > 1) { const ds = I.downsample(Y, w, h, f0); Y = ds.data; w = ds.width; h = ds.height; }
    const pyr = new Pyramid(Y, w, h);
    const hyps = [];
    // 1) فرضيات بدون تغيير حجم (الصورة الأصلية أو مقصوصة أو مضغوطة)
    for (let s = 2; s <= 24; s++) {
      if (N * s > 1.6 * Math.min(w, h)) break;
      hyps.push({ J: [s, 0, 0, s], src: "id" + s });
    }
    // 2) فرضيات من الارتباط الذاتي على عدة مستويات ومناطق (المناطق الصغيرة تتحمل ميلان التصوير)
    for (const f of [1, 2, 4, 8]) {
      if (Math.min(w, h) / f < 256) break;
      const lv = pyr.level(f);
      let Lm = 1; while (Lm * 2 <= Math.min(lv.w, lv.h) && Lm * 2 <= 1024) Lm *= 2;
      const crops = [{ L: Lm, cx: lv.w / 2, cy: lv.h / 2, global: true }];
      if (Lm >= 512) {
        const l2 = Lm / 2;
        crops.push({ L: l2, cx: lv.w / 2, cy: lv.h / 2 });
        if (lv.w >= 1.5 * l2 && lv.h >= 1.5 * l2)
          for (const [qx, qy] of [[0.3, 0.3], [0.7, 0.3], [0.3, 0.7], [0.7, 0.7]]) crops.push({ L: l2, cx: lv.w * qx, cy: lv.h * qy });
      }
      for (const cr of crops) {
        const ac = acfPeaks(lv, cr.L, cr.cx, cr.cy);
        let reg = null;
        if (!cr.global) {
          const half = cr.L * 0.75 * f;
          reg = [cr.cx * f - half, cr.cy * f - half, cr.cx * f + half, cr.cy * f + half];
        }
        for (const hp of latticeHyps(ac).slice(0, cr.global ? 5 : 3)) {
          const J = [hp.v1[0] * f / N, hp.v2[0] * f / N, hp.v1[1] * f / N, hp.v2[1] * f / N];
          if (hyps.some(o => o.reg === reg && Math.abs(o.J[0] - J[0]) + Math.abs(o.J[1] - J[1]) + Math.abs(o.J[2] - J[2]) + Math.abs(o.J[3] - J[3]) < 0.02 * (Math.abs(J[0]) + Math.abs(J[1])))) continue;
          hyps.push({ J, reg, src: "acf" + f + (cr.global ? "" : "r") });
        }
      }
    }
    // تقييم
    const evals = [];
    for (const hp of hyps) {
      const r = evalHyp(pyr, L, hp.J, null, hp.reg);
      r.src = hp.src;
      evals.push(r);
    }
    evals.sort((a, b) => b.z - a.z);
    const results = [];
    const cand = (opt.candidates || []).map(id => ({ id: id >>> 0, cw: codeword(id >>> 0) }));
    for (const ev of evals.slice(0, 5)) {
      if (ev.z < 4.5) continue;
      const rf = refineHyp(pyr, L, ev);
      const z = softBits(L, rf.V, rf.sx, rf.sy);
      const dec = decodeSoft(z);
      const matches = cand.map(c => ({ id: c.id, score: scoreCodeword(z, c.cw) })).sort((a, b) => b.score - a.score);
      results.push({ pilotZ: rf.z, J: rf.J, k: rf.k, src: ev.src, coverage: rf.coverage, dec, matches: matches.slice(0, 5) });
      if (dec.crcOk && dec.score > 6 && rf.z > 8) break;
    }
    results.sort((a, b) => rank(b) - rank(a));
    const best = results[0] || null;
    const out = { ms: Date.now() - t0, tried: hyps.length, bestPilot: evals[0] ? evals[0].z : 0, best };
    if (best) {
      const cellPx = Math.sqrt(Math.abs(best.J[0] * best.J[3] - best.J[1] * best.J[2])) * f0;
      out.cellPx = cellPx;
      out.angle = Math.atan2(best.J[2], best.J[0]) * 180 / Math.PI;
      const m = best.matches[0];
      // العتبات مُعايرة على صور بلا بصمة وبمفتاح آخر (أعلى قيم كاذبة: الدليل 6.0، الدرجة 6.3، السجل 4.1)
      if (best.dec.crcOk && best.dec.score >= 7 && best.pilotZ >= 6.5) {
        out.found = true; out.id = best.dec.id; out.confidence = conf(best.dec.score); out.method = "decode";
      } else if (m && m.score >= 5.5 && (!best.matches[1] || m.score - best.matches[1].score > 2)) {
        out.found = true; out.id = m.id; out.confidence = conf(m.score - 1); out.method = "registry";
      } else {
        out.found = false;
        out.weak = best.pilotZ >= 7.5; // يوجد أثر بصمة بهذا المفتاح لكن لم تُقرأ كاملة
      }
    }
    return out;
  }
  function rank(r) { return (r.dec.crcOk ? 100 : 0) + r.dec.score + (r.matches[0] ? r.matches[0].score : 0) * 0.5; }
  function conf(score) { return C.clamp(Math.round(1000 * (1 - Math.exp(-(score - 4) / 2.5))) / 10, 60, 99.9); }

  B.robust = { N, layout, tile, codeword, field, embed, overlay, detect, autoCell, residual, _evalHyp: evalHyp, _Pyramid: Pyramid, _acfPeaks: acfPeaks, _latticeHyps: latticeHyps, _refineHyp: refineHyp, _set: (k, v) => { if (k === 'wclip') WCLIP = v; } };
})(globalThis.Basma = globalThis.Basma || {});
