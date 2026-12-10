/* بصمة — الكشف: يفحص أي ملف (صورة، لقطة شاشة، صورة مصورة بالجوال، PDF، فيديو)
   بكل الطرق: بصمة الملف (Hash)، الرموز النصية، البيانات الوصفية، LSB، البصمة المقاومة، QR، مطابقة الأنماط المرئية. */
(function (B) {
  "use strict";
  const C = B.core, E = () => B.engine;

  /* ---------- عامل خلفي للبصمة المقاومة (حتى لا تتجمد الواجهة) ---------- */
  let worker = null, wseq = 0;
  const pending = new Map();
  function getWorker() {
    if (worker !== null) return worker;
    try {
      const parts = Array.from(document.querySelectorAll("script[data-w]")).map(s => s.textContent);
      if (parts.length < 5 || parts.some(p => !p.trim())) return (worker = false);
      const main = `\nself.onmessage=function(e){var d=e.data;try{var r=Basma.robust.detect(d.Y,d.w,d.h,{key:d.key,candidates:d.cands});self.postMessage({id:d.id,r:r});}catch(err){self.postMessage({id:d.id,err:String(err&&err.message||err)});}};`;
      worker = new Worker(URL.createObjectURL(new Blob([parts.join("\n;\n") + main], { type: "text/javascript" })));
      worker.onmessage = e => { const p = pending.get(e.data.id); if (!p) return; pending.delete(e.data.id); e.data.err ? p.rej(new Error(e.data.err)) : p.res(e.data.r); };
      worker.onerror = () => { for (const p of pending.values()) p.rej(new Error("worker")); pending.clear(); worker = false; };
    } catch (e) { worker = false; }
    return worker;
  }
  function robustDetect(Y, w, h, key, cands) {
    const wk = getWorker();
    if (!wk) return C.tick().then(() => B.robust.detect(Y, w, h, { key, candidates: cands }));
    return new Promise((res, rej) => {
      const id = ++wseq; pending.set(id, { res, rej });
      wk.postMessage({ id, Y, w, h, key, cands });
    }).catch(() => B.robust.detect(Y, w, h, { key, candidates: cands }));
  }

  /* ---------- أدوات ---------- */
  function imageDataOf(canvas) { return canvas.getContext("2d", { willReadFrequently: true }).getImageData(0, 0, canvas.width, canvas.height); }
  function scaled(canvas, maxSide) {
    const k = Math.min(1, maxSide / Math.max(canvas.width, canvas.height));
    if (k >= 1) return canvas;
    const c = E().makeCanvas(Math.round(canvas.width * k), Math.round(canvas.height * k));
    const x = c.getContext("2d"); x.imageSmoothingQuality = "high"; x.drawImage(canvas, 0, 0, c.width, c.height);
    return c;
  }
  function stretch(id) {
    // تمديد التباين لاكتشاف رموز QR الباهتة
    const d = id.data, hist = new Uint32Array(256);
    for (let i = 0; i < d.length; i += 4) hist[(d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) >> 8]++;
    const n = d.length / 4; let lo = 0, hi = 255, acc = 0;
    for (; lo < 255; lo++) { acc += hist[lo]; if (acc > n * 0.01) break; }
    acc = 0; for (; hi > 0; hi--) { acc += hist[hi]; if (acc > n * 0.01) break; }
    if (hi - lo < 8) return id;
    const out = new Uint8ClampedArray(d.length), k = 255 / (hi - lo);
    for (let i = 0; i < d.length; i += 4) for (let c = 0; c < 3; c++) out[i + c] = (d[i + c] - lo) * k;
    for (let i = 3; i < d.length; i += 4) out[i] = 255;
    return new ImageData(out, id.width, id.height);
  }
  function scanQR(canvas) {
    if (typeof jsQR !== "function") return [];
    const found = new Set();
    const tryC = (c) => {
      const id = imageDataOf(c);
      for (const im of [id, stretch(id)]) {
        const r = jsQR(im.data, im.width, im.height, { inversionAttempts: "attemptBoth" });
        if (r && r.data) { found.add(r.data); return; }
      }
    };
    tryC(scaled(canvas, 1400));
    // مناطق متداخلة لاكتشاف أكثر من رمز
    const W = canvas.width, H = canvas.height;
    for (const g of [2, 3]) for (let j = 0; j < g; j++) for (let i = 0; i < g; i++) {
      const w = W / g * 1.35, h = H / g * 1.35, x = Math.max(0, Math.min(W - w, i * W / g - w * 0.13)), y = Math.max(0, Math.min(H - h, j * H / g - h * 0.13));
      const c = E().makeCanvas(Math.round(Math.min(w, 1000)), Math.round(Math.min(w, 1000) * h / w));
      c.getContext("2d").drawImage(canvas, x, y, w, h, 0, 0, c.width, c.height);
      tryC(c);
      if (found.size >= 2) return Array.from(found);
    }
    return Array.from(found);
  }

  /* ---------- مطابقة الأنماط المرئية المبذورة ---------- */
  const SEEDED = new Set(["numbers", "stars", "dots", "chess", "yellow", "honeycomb", "fingerprint", "lines", "guilloche"]);
  function hp(Y, w, h, r) {
    const b = B.img.boxBlur(Y, w, h, r), o = new Float32Array(Y.length);
    for (let i = 0; i < Y.length; i++) o[i] = Y[i] - b[i];
    return o;
  }
  function renderSeeded(layers, vars, key, W, H) {
    const c = E().makeCanvas(W, H), x = c.getContext("2d", { willReadFrequently: true });
    (layers || []).forEach((l, i) => {
      if (!SEEDED.has(l.type)) return;
      const o = Object.assign({}, l.opts || {}, { opacity: 1, blend: "source-over", color: "#000000" });
      B.visible.drawLayer(x, W, H, { type: l.type, opts: o, slot: l.slot }, vars, key, {}, 0, l.slot != null ? l.slot : i);
    });
    const d = x.getImageData(0, 0, W, H).data, A = new Float32Array(W * H);
    for (let i = 0; i < A.length; i++) A[i] = d[i * 4 + 3] / 255;
    return A;
  }
  async function matchPatterns(canvas, issues, ctx) {
    const W = 420, H = Math.round(W * canvas.height / canvas.width);
    const c = E().makeCanvas(W, H); c.getContext("2d").drawImage(canvas, 0, 0, W, H);
    const Y = B.img.luma(imageDataOf(c));
    for (let i = 0; i < Y.length; i++) Y[i] = 255 - Y[i];
    const D = hp(Y, W, H, 5);
    const cands = issues.filter(is => (is.layers || []).some(l => SEEDED.has(l.type)));
    if (!cands.length) return null;
    const score = (A) => {
      const M = hp(A, W, H, 5);
      let s = 0, m2 = 0;
      for (let i = 0; i < M.length; i++) { s += D[i] * M[i]; m2 += M[i] * M[i]; }
      return m2 > 0 ? s / Math.sqrt(m2) : 0;
    };
    const res = [];
    for (const is of cands.slice(0, 250)) {
      const vars = E().varsFor(ctx.recs.get(is.rid), is, ctx.works.get(is.wid), ctx.st);
      res.push({ issue: is, s: score(renderSeeded(is.layers, vars, ctx.keyOf(is), W, H)) });
      if (res.length % 10 === 0) await C.tick();
    }
    // توزيع العدم: نفس الطبقات بمعرفات وهمية
    const ref = cands[0], nul = [];
    for (let k = 0; k < 14; k++) {
      const fid = (0x13579BDF ^ Math.imul(k + 1, 2654435761)) >>> 0;
      const vars = E().varsFor(null, { id: fid, code: C.idToCode(fid), token: "", date: ref.date }, null, ctx.st);
      nul.push(score(renderSeeded(ref.layers, vars, ctx.keyOf(ref), W, H)));
    }
    const mean = nul.reduce((a, b) => a + b, 0) / nul.length;
    const sd = Math.sqrt(nul.reduce((a, b) => a + (b - mean) * (b - mean), 0) / nul.length) || 1e-9;
    res.forEach(r => { r.z = (r.s - mean) / sd; });
    res.sort((a, b) => b.z - a.z);
    return res;
  }

  /* ---------- البحث بجزء ظاهر ---------- */
  function searchFragment(q, ctx) {
    q = String(q || "").trim();
    if (!q) return [];
    const digits = q.replace(/[^\d٠-٩]/g, "").replace(/[٠-٩]/g, d => "٠١٢٣٤٥٦٧٨٩".indexOf(d));
    const hex = q.replace(/[^0-9a-fA-F]/g, "").toUpperCase();
    const low = q.toLowerCase();
    const out = [];
    for (const is of ctx.issues) {
      const rec = ctx.recs.get(is.rid) || {};
      const where = [];
      if (hex.length >= 4 && is.code.replace("-", "").includes(hex)) where.push("المعرف " + is.code);
      if (q.length >= 6 && is.token.toLowerCase().includes(low)) where.push("رمز البحث");
      if (digits.length >= 3) for (const inf of is.info || []) if (inf.numbers && inf.numbers.some(n => n.includes(digits))) { where.push("الأرقام العشوائية"); break; }
      if (q.length >= 3 && ((rec.name || "").toLowerCase().includes(low) || (rec.email || "").toLowerCase().includes(low) || (rec.phone || "").includes(q))) where.push("بيانات المستلم");
      if (where.length) out.push({ issue: is, rec, where });
    }
    return out;
  }

  /* ---------- السياق: السجل والمفاتيح ---------- */
  async function context() {
    const st = await B.store.settings();
    const issues = await B.store.all("issues"), recs = await B.store.all("recipients"), works = await B.store.all("works");
    const keys = [st.key].concat(st.extraKeys || []);
    const ctx = {
      st, keys, issues, recs: new Map(recs.map(r => [r.rid, r])), works: new Map(works.map(w => [w.wid, w])),
      byId: new Map(issues.map(i => [i.id >>> 0, i])), byHash: new Map(issues.filter(i => i.outputSha256).map(i => [i.outputSha256, i])),
      cands: issues.map(i => i.id >>> 0),
    };
    ctx.keyOf = () => st.key;
    return ctx;
  }

  function addFinding(rep, f) {
    rep.findings.push(f);
  }
  function tokenFinding(rep, ctx, tok, method, where) {
    const ok = ctx.keys.some(k => C.searchToken(k, tok.id) === tok.token);
    addFinding(rep, { method, id: tok.id, conf: ok ? 99 : 70, detail: (where || "") + " " + tok.token + (ok ? "" : " (رمز غير موقّع بمفتاحك)"), verified: ok });
  }

  /* ---------- كشف بكسلات صورة ---------- */
  async function detectCanvas(canvas, rep, ctx, opt) {
    opt = opt || {};
    const say = opt.say || (() => {});
    const label = opt.label ? " — " + opt.label : "";
    const id = imageDataOf(canvas);
    // LSB
    if (!opt.noLsb) for (const k of ctx.keys) {
      const r = B.lsb.extract(id, k);
      if (r) { addFinding(rep, { method: "lsb", id: C.codeToId(r.data.id), conf: 99.9, detail: `بيانات كاملة مخفية: ${r.data.n || ""} ${r.data.e || ""} ${r.data.w || ""}${label}`, data: r.data }); break; }
    }
    // QR
    say("قراءة رموز QR" + label);
    await C.tick();
    for (const s of scanQR(canvas)) {
      const toks = B.meta.scanText(s);
      if (toks.length) toks.forEach(t => tokenFinding(rep, ctx, t, "qr", "رمز QR" + label + ":"));
      else rep.notes.push("رمز QR بمحتوى آخر: " + s.slice(0, 120));
    }
    // البصمة المقاومة
    say("تحليل البصمة الخفية المقاومة" + label);
    const Y = B.img.luma(id);
    for (const k of ctx.keys) {
      const r = await robustDetect(Y, id.width, id.height, k, ctx.cands);
      if (r.found) {
        addFinding(rep, { method: "robust", id: r.id, conf: r.confidence, detail: `البصمة الخفية المقاومة${label} (${r.method === "decode" ? "قراءة مباشرة" : "مطابقة مع السجل"}، حبيبة ${r.cellPx ? r.cellPx.toFixed(1) : "?"} بكسل، ميل ${r.angle != null ? (((r.angle % 90) + 135) % 90 - 45).toFixed(1) : "?"}°)` });
        break;
      } else if (r.weak) rep.notes.push("يوجد أثر للبصمة الخفية بمفتاحك" + label + " لكن الصورة ضعيفة لقراءته. جرّب «تصحيح المنظور» أو صورة أوضح.");
    }
    // مطابقة الأنماط المرئية
    if (!opt.noPattern) {
      const ar = canvas.width / canvas.height;
      const same = ctx.issues.filter(is => {
        const w = ctx.works.get(is.wid);
        return w && w.width && Math.abs(w.width / w.height - ar) / ar < 0.03;
      });
      if (same.length) {
        say("مطابقة الأنماط المرئية" + label);
        const m = await matchPatterns(canvas, same, ctx);
        if (m && m[0] && m[0].z > 6 && (!m[1] || m[0].z - m[1].z > 3)) {
          addFinding(rep, { method: "pattern", id: m[0].issue.id >>> 0, conf: C.clamp(Math.round(70 + m[0].z * 2), 70, 98), detail: `تطابق نمط الطبقات المرئية${label} (درجة ${m[0].z.toFixed(1)})` });
        }
      }
    }
  }

  /* ---------- كشف ملف ---------- */
  async function detectFile(file, opt) {
    opt = opt || {};
    const say = opt.onStatus || (() => {});
    const t0 = Date.now();
    const ctx = await context();
    const kind = E().kindOf(file);
    const rep = { file: { name: file.name, size: file.size, type: file.type, kind }, findings: [], notes: [], ms: 0 };
    say("حساب بصمة الملف");
    const isBig = file.size > 300e6;
    const bytes = isBig ? null : new Uint8Array(await file.arrayBuffer());
    if (bytes) {
      rep.file.sha256 = await C.sha256Hex(bytes);
      const ex = ctx.byHash.get(rep.file.sha256);
      if (ex) addFinding(rep, { method: "hash", id: ex.id >>> 0, conf: 100, detail: "الملف مطابق حرفيًا لنسخة صادرة (SHA-256)" });
      say("البحث عن رموز البصمة داخل الملف");
      B.meta.scanTokens(bytes).forEach(t => tokenFinding(rep, ctx, t, "token", "رمز داخل الملف:"));
    }
    if (kind === "image" || opt.canvas) {
      if (bytes) {
        const md = B.meta.read(bytes);
        rep.meta = md;
        for (const m of md) if (m.key === "basma") { try { const d = JSON.parse(m.value); addFinding(rep, { method: "meta", id: C.codeToId(d.id), conf: 95, detail: "البيانات الوصفية للملف: " + (d.n || "") }); } catch (e) { /* */ } }
      }
      const canvas = opt.canvas || (await E().imageToCanvas(file)).canvas;
      rep.preview = canvas;
      await detectCanvas(canvas, rep, ctx, { say, noLsb: !!opt.canvas });
    } else if (kind === "pdf") {
      await detectPdf(bytes, rep, ctx, say, opt);
    } else if (kind === "video") {
      await detectVideo(file, rep, ctx, say, opt);
    }
    rep.ms = Date.now() - t0;
    summarize(rep, ctx);
    return rep;
  }

  async function detectPdf(bytes, rep, ctx, say, opt) {
    // pdf-lib: القاموس المعلوماتي
    try {
      const doc = await PDFLib.PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false });
      const info = doc.getInfoDict();
      const get = n => { const v = info.lookup(PDFLib.PDFName.of(n)); return v && v.decodeText ? v.decodeText() : null; };
      const tok = get("BasmaToken");
      if (tok) B.meta.scanText(tok).forEach(t => tokenFinding(rep, ctx, t, "pdfmeta", "بيانات PDF:"));
      const kw = doc.getKeywords && doc.getKeywords();
      if (kw) B.meta.scanText(kw).forEach(t => tokenFinding(rep, ctx, t, "pdfmeta", "الكلمات المفتاحية:"));
      rep.pdfInfo = { title: doc.getTitle && doc.getTitle(), author: doc.getAuthor && doc.getAuthor(), subject: doc.getSubject && doc.getSubject(), creator: doc.getCreator && doc.getCreator(), producer: doc.getProducer && doc.getProducer() };
    } catch (e) { rep.notes.push("تعذر قراءة بنية PDF: " + e.message); }
    let js;
    try { js = await E().openPdfJs(bytes); } catch (e) { rep.notes.push("تعذر فتح PDF: " + e.message); return; }
    rep.file.pages = js.numPages;
    try {
      const att = await js.getAttachments();
      if (att) for (const k of Object.keys(att)) {
        const t = C.fromUtf8(att[k].content || new Uint8Array());
        B.meta.scanText(t).forEach(x => tokenFinding(rep, ctx, x, "pdfattach", "مرفق ترخيص:"));
      }
    } catch (e) { /* */ }
    // النص المخفي
    say("قراءة نص الصفحات");
    const maxText = Math.min(js.numPages, 40);
    for (let n = 1; n <= maxText; n++) {
      const p = await js.getPage(n), tc = await p.getTextContent();
      const s = tc.items.map(i => i.str).join(" ");
      const toks = B.meta.scanText(s);
      toks.forEach(t => tokenFinding(rep, ctx, t, "pdftext", `نص مخفي (صفحة ${n}):`));
      if (toks.length) break;
    }
    // تحليل صور الصفحات
    const maxPages = Math.min(js.numPages, opt.maxPages || 3);
    for (let n = 1; n <= maxPages; n++) {
      say(`تحليل صورة الصفحة ${n}/${maxPages}`);
      const c = await E().renderPage(js, n, 2, 9e6);
      if (n === 1) rep.preview = c;
      await detectCanvas(c, rep, ctx, { say, noLsb: true, label: "صفحة " + n });
      if (rep.findings.some(f => f.method === "robust" && f.conf > 90)) break;
    }
    js.destroy();
  }

  async function detectVideo(file, rep, ctx, say, opt) {
    const v = E().prepareVideo(file);
    v.muted = true;
    await E().waitEvent(v, "loadedmetadata");
    const dur = v.duration || 1, K = Math.max(4, Math.min(24, opt.frames || 16));
    let W = v.videoWidth, H = v.videoHeight;
    const k = Math.min(1, 1920 / Math.max(W, H)); W = Math.round(W * k); H = Math.round(H * k);
    rep.file.video = { w: v.videoWidth, h: v.videoHeight, duration: dur };
    const c = E().makeCanvas(W, H), x = c.getContext("2d", { willReadFrequently: true });
    const sum = new Float32Array(W * H);
    let n = 0;
    for (let i = 0; i < K; i++) {
      const t = dur * (0.03 + 0.94 * (i + 0.5) / K);
      say(`استخراج الإطار ${i + 1}/${K}`);
      v.currentTime = t;
      await Promise.race([E().waitEvent(v, "seeked"), C.sleep(3000)]);
      x.drawImage(v, 0, 0, W, H);
      const id = x.getImageData(0, 0, W, H), Y = B.img.luma(id);
      for (let j = 0; j < Y.length; j++) sum[j] += Y[j];
      n++;
      if (i === Math.floor(K / 2)) rep.preview = (() => { const pc = E().makeCanvas(W, H); pc.getContext("2d").drawImage(c, 0, 0); return pc; })();
      if (i % 4 === 1) {
        for (const s of scanQR(c)) B.meta.scanText(s).forEach(tk => tokenFinding(rep, ctx, tk, "qr", `QR في الإطار ${fmt(t)}:`));
      }
    }
    for (let j = 0; j < sum.length; j++) sum[j] /= n;
    say("تحليل البصمة الخفية على متوسط الإطارات");
    for (const key of ctx.keys) {
      const r = await robustDetect(sum, W, H, key, ctx.cands);
      if (r.found) { addFinding(rep, { method: "robust", id: r.id, conf: r.confidence, detail: `البصمة الخفية (متوسط ${n} إطارًا)` }); break; }
      if (r.weak) rep.notes.push("أثر بصمة خفية ضعيف في الفيديو.");
    }
    if (!rep.findings.some(f => f.method === "robust") && rep.preview) {
      say("تحليل إطار منفرد");
      const id = rep.preview.getContext("2d").getImageData(0, 0, W, H);
      for (const key of ctx.keys) {
        const r = await robustDetect(B.img.luma(id), W, H, key, ctx.cands);
        if (r.found) { addFinding(rep, { method: "robust", id: r.id, conf: r.confidence, detail: "البصمة الخفية (إطار منفرد)" }); break; }
      }
    }
    URL.revokeObjectURL(v.src);
  }
  function fmt(s) { return Math.floor(s / 60) + ":" + String(Math.floor(s % 60)).padStart(2, "0"); }

  const METHOD = {
    hash: "مطابقة الملف (SHA-256)", token: "رمز داخل الملف", meta: "البيانات الوصفية", lsb: "البصمة الدقيقة (LSB)", robust: "البصمة الخفية المقاومة",
    qr: "رمز QR", pattern: "النمط المرئي الفريد", pdftext: "النص المخفي في PDF", pdfmeta: "بيانات PDF", pdfattach: "مرفق داخل PDF",
  };
  function summarize(rep, ctx) {
    const by = new Map();
    for (const f of rep.findings) {
      if (f.id == null || isNaN(f.id)) continue;
      const k = f.id >>> 0;
      if (!by.has(k)) by.set(k, { id: k, code: C.idToCode(k), methods: [], conf: 0 });
      const m = by.get(k);
      m.methods.push(f);
      m.conf = Math.max(m.conf, f.conf || 0);
    }
    for (const m of by.values()) {
      // تعدد الطرق يرفع الثقة
      if (m.methods.length > 1) m.conf = Math.min(100, m.conf + 0.5 * (m.methods.length - 1));
      m.issue = ctx.byId.get(m.id) || null;
      m.rec = m.issue ? ctx.recs.get(m.issue.rid) || null : null;
      m.work = m.issue ? ctx.works.get(m.issue.wid) || null : null;
    }
    rep.matches = Array.from(by.values()).sort((a, b) => b.conf - a.conf);
    rep.METHOD = METHOD;
  }

  B.detect = { detectFile, detectCanvas, searchFragment, context, scanQR, matchPatterns, METHOD, robustDetect };
})(globalThis.Basma = globalThis.Basma || {});
