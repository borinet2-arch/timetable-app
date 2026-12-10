/* بصمة — محرك الحماية: يطبّق الطبقات الثلاث على الصور وملفات PDF والفيديو ويصدر نسخة لكل مستلم */
(function (B) {
  "use strict";
  const C = B.core, V = B.visible;
  const MAX_PIX = 16.7e6; // حد آمن لمساحة اللوحة في متصفحات الجوال

  function kindOf(file) {
    const t = (file.type || "").toLowerCase(), n = (file.name || "").toLowerCase();
    if (t === "application/pdf" || n.endsWith(".pdf")) return "pdf";
    if (t.startsWith("video/") || /\.(mp4|mov|webm|mkv|m4v|avi|3gp)$/.test(n)) return "video";
    if (t.startsWith("image/") || /\.(png|jpe?g|webp|gif|bmp|heic|heif|avif)$/.test(n)) return "image";
    return "other";
  }
  function makeCanvas(w, h) { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; }
  function ctx2d(c, opts) { return c.getContext("2d", Object.assign({ willReadFrequently: true }, opts || {})); }

  async function loadBitmap(blob) {
    try { return await createImageBitmap(blob, { imageOrientation: "from-image", premultiplyAlpha: "none", colorSpaceConversion: "none" }); }
    catch (e) {
      const url = URL.createObjectURL(blob);
      try {
        const img = new Image(); img.decoding = "async"; img.src = url;
        await img.decode();
        return img;
      } finally { setTimeout(() => URL.revokeObjectURL(url), 1000); }
    }
  }
  // يرسم الصورة على لوحة (مع تصغير إن تجاوزت الحد)
  async function imageToCanvas(file) {
    const bm = await loadBitmap(file);
    let w = bm.width || bm.naturalWidth, h = bm.height || bm.naturalHeight, scaled = false;
    if (w * h > MAX_PIX) { const k = Math.sqrt(MAX_PIX / (w * h)); w = Math.floor(w * k); h = Math.floor(h * k); scaled = true; }
    const c = makeCanvas(w, h), x = ctx2d(c);
    x.drawImage(bm, 0, 0, w, h);
    if (bm.close) bm.close();
    return { canvas: c, width: w, height: h, scaled };
  }

  async function loadAssets(layers) {
    const assets = {};
    for (const l of layers) if (l && l.type === "logo" && l.opts && l.opts.image) {
      try { const r = await fetch(l.opts.image); assets.logo = await loadBitmap(await r.blob()); } catch (e) { /* تجاهل */ }
    }
    return assets;
  }

  function varsFor(rec, issue, work, st) {
    const d = new Date(issue.date || Date.now());
    return {
      name: (rec && rec.name) || (st.owner ? "© " + st.owner : ""), email: (rec && rec.email) || "", phone: (rec && rec.phone) || "", note: (rec && rec.note) || "",
      id: issue.code, idNum: issue.id >>> 0, token: issue.token,
      date: d.toISOString().slice(0, 10), owner: st.owner || "", title: (work && work.title) || "",
    };
  }
  function lsbPayload(rec, issue, work, st) {
    return { app: "basma", v: 1, id: issue.code, tok: issue.token, n: rec ? rec.name : "", e: rec ? rec.email : "", p: rec ? rec.phone : "", w: work ? work.title : "", o: st.owner || "", d: issue.date };
  }
  function metaInfo(rec, issue, work, st) {
    const who = rec && rec.name ? rec.name : "";
    return {
      copyright: (st.copyright || ("© " + (st.owner || "جميع الحقوق محفوظة"))) + (who ? " — نسخة مرخّصة لـ " + who : "") + " — " + issue.code,
      owner: st.owner || "", description: (work && work.title ? work.title + " — " : "") + "محمي ببصمة رقمية " + issue.token,
      token: issue.token, data: { id: issue.code, tok: issue.token, n: who, w: work ? work.title : "", d: issue.date },
    };
  }

  const active = layers => (layers || []).filter(l => l && l.type && l.type !== "none" && l.enabled !== false);

  /**
   * يطبق الطبقات على لوحة. ctx: سياق ثنائي الأبعاد. يعيد معلومات الطبقات.
   * opt.skipLsb: لا تطبق LSB (مثل الفيديو و PDF)
   */
  function applyLayers(ctx, W, H, layers, vars, key, assets, opt) {
    opt = opt || {};
    const infos = [];
    let lsb = false;
    active(layers).forEach((l, i) => {
      const T = V.TYPES[l.type];
      if (!T) return;
      if (l.type === "robust") {
        const o = Object.assign(V.defaults("robust"), l.opts || {});
        const img = ctx.getImageData(0, 0, W, H);
        const r = B.robust.embed(img, { key, id: vars.idNum, strength: +o.strength, cell: o.cell === "auto" ? null : +o.cell });
        ctx.putImageData(img, 0, 0);
        infos.push({ type: "robust", cell: r.cell, strength: r.strength });
      } else if (l.type === "lsb") {
        lsb = !opt.skipLsb;
        infos.push({ type: "lsb", applied: lsb });
      } else {
        const info = V.drawLayer(ctx, W, H, l, vars, key, assets, opt.t || 0, l.slot != null ? l.slot : i);
        infos.push(Object.assign({ type: l.type }, info));
      }
    });
    if (lsb && opt.lsbPayload) {
      const img = ctx.getImageData(0, 0, W, H);
      const r = B.lsb.embed(img, key, opt.lsbPayload);
      ctx.putImageData(img, 0, 0);
      const li = infos.find(x => x.type === "lsb"); if (li) li.copies = r.copies;
    }
    return infos;
  }

  function canvasBlob(c, type, q) {
    return new Promise((res, rej) => c.toBlob(b => b ? res(b) : rej(new Error("فشل التصدير")), type, q));
  }

  async function newIssue(st, rec, work, layers) {
    const id = await B.store.newIssueId();
    return {
      id, code: C.idToCode(id), token: C.searchToken(st.key, id), rid: rec ? rec.rid : null, wid: work.wid,
      date: new Date().toISOString(), layers: JSON.parse(JSON.stringify(active(layers).map((l, i) => ({ type: l.type, opts: l.opts, slot: l.slot != null ? l.slot : i })))),
    };
  }

  function safeName(s) { return String(s || "").replace(/[\\/:*?"<>|]+/g, "").replace(/\s+/g, "_").slice(0, 40); }
  function outName(file, rec, issue, ext) {
    const base = (file.name || "file").replace(/\.[^.]+$/, "");
    return `${base}__${safeName(rec && rec.name ? rec.name : "نسخة")}__${issue.code}.${ext}`;
  }

  /* =================== الصور =================== */
  async function protectImage(file, recs, layers, opts, onProgress) {
    const st = await B.store.settings();
    const src = await imageToCanvas(file);
    const bytes = new Uint8Array(await file.arrayBuffer());
    const work = await B.store.upsertWork({ title: opts.title || file.name.replace(/\.[^.]+$/, ""), kind: "image", fileName: file.name, size: file.size,
      sha256: await C.sha256Hex(bytes), width: src.width, height: src.height });
    const assets = await loadAssets(layers);
    const hasLsb = active(layers).some(l => l.type === "lsb");
    const fmt = hasLsb ? "png" : (opts.format || "png");
    const out = [];
    for (let i = 0; i < recs.length; i++) {
      const rec = recs[i];
      onProgress && onProgress(i / recs.length, `نسخة ${i + 1} من ${recs.length}: ${rec ? rec.name : ""}`);
      await C.tick();
      const issue = await newIssue(st, rec, work, layers);
      const c = makeCanvas(src.width, src.height), x = ctx2d(c);
      x.drawImage(src.canvas, 0, 0);
      const vars = varsFor(rec, issue, work, st);
      issue.info = applyLayers(x, src.width, src.height, layers, vars, st.key, assets, { lsbPayload: lsbPayload(rec, issue, work, st) });
      let blob = await canvasBlob(c, fmt === "jpeg" ? "image/jpeg" : "image/png", fmt === "jpeg" ? (opts.quality || 0.92) : undefined);
      let ob = new Uint8Array(await blob.arrayBuffer());
      if (opts.metadata !== false) ob = B.meta.add(ob, metaInfo(rec, issue, work, st));
      blob = new Blob([ob], { type: fmt === "jpeg" ? "image/jpeg" : "image/png" });
      issue.outputSha256 = await C.sha256Hex(ob);
      issue.outputName = outName(file, rec, issue, fmt === "jpeg" ? "jpg" : "png");
      issue.kind = "image";
      await B.store.addIssue(issue);
      out.push({ issue, rec, blob, name: issue.outputName });
    }
    onProgress && onProgress(1, "تم");
    return { work, items: out, scaled: src.scaled };
  }

  /* =================== PDF =================== */
  let pdfjsReady = false;
  function pdfjs() {
    const lib = globalThis.pdfjsLib;
    if (!lib) throw new Error("مكتبة PDF غير محملة");
    if (!pdfjsReady) {
      const src = document.getElementById("pdfjs-worker");
      if (src && !lib.GlobalWorkerOptions.workerSrc) {
        let code = src.textContent;
        if (src.hasAttribute("data-b64")) { const bin = atob(code.trim()); code = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) code[i] = bin.charCodeAt(i); }
        lib.GlobalWorkerOptions.workerSrc = URL.createObjectURL(new Blob([code], { type: "text/javascript" }));
      } else if (!lib.GlobalWorkerOptions.workerSrc) lib.GlobalWorkerOptions.workerSrc = "vendor/pdf.worker.min.js";
      pdfjsReady = true;
    }
    return lib;
  }
  async function openPdfJs(bytes) {
    return pdfjs().getDocument({ data: bytes.slice(), isEvalSupported: false, disableFontFace: false, useSystemFonts: true }).promise;
  }
  async function renderPage(doc, n, scale, maxPix) {
    const page = await doc.getPage(n);
    let vp = page.getViewport({ scale });
    if (maxPix && vp.width * vp.height > maxPix) vp = page.getViewport({ scale: scale * Math.sqrt(maxPix / (vp.width * vp.height)) });
    const c = makeCanvas(Math.round(vp.width), Math.round(vp.height)), x = ctx2d(c, { alpha: false });
    x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height);
    await page.render({ canvasContext: x, viewport: vp }).promise;
    page.cleanup();
    return c;
  }

  // يرسم الطبقات المرئية لصفحة بأبعاد العرض (وحدة: نقطة) ويعيد PNG
  async function pageOverlayPng(Wd, Hd, layers, vars, key, assets) {
    const k = Math.min(2.5, 2600 / Math.max(Wd, Hd));
    const W = Math.round(Wd * k), H = Math.round(Hd * k);
    const vis = active(layers).filter(l => l.type !== "robust" && l.type !== "lsb");
    if (!vis.length) return null;
    const c = makeCanvas(W, H), x = ctx2d(c);
    const infos = applyLayers(x, W, H, vis, vars, key, assets, { skipLsb: true });
    return { png: new Uint8Array(await (await canvasBlob(c, "image/png")).arrayBuffer()), infos };
  }
  async function robustOverlayPng(Wd, Hd, cellPt, key, id, strength) {
    const wc = Math.ceil(Wd / cellPt), hc = Math.ceil(Hd / cellPt);
    const ov = B.robust.overlay(key, id, wc, hc, 1, Math.round(strength * 2.2));
    const c = makeCanvas(wc, hc);
    c.getContext("2d").putImageData(new ImageData(ov.data, wc, hc), 0, 0);
    return { png: new Uint8Array(await (await canvasBlob(c, "image/png")).arrayBuffer()), w: wc * cellPt, h: hc * cellPt };
  }

  function drawUpright(page, img, box, rot, Wd, Hd) {
    const { degrees } = PDFLib;
    const x0 = box.x, y0 = box.y, w = box.width, h = box.height;
    if (rot === 90) page.drawImage(img, { x: x0 + w, y: y0, width: Wd, height: Hd, rotate: degrees(90) });
    else if (rot === 180) page.drawImage(img, { x: x0 + w, y: y0 + h, width: Wd, height: Hd, rotate: degrees(180) });
    else if (rot === 270) page.drawImage(img, { x: x0, y: y0 + h, width: Wd, height: Hd, rotate: degrees(270) });
    else page.drawImage(img, { x: x0, y: y0, width: Wd, height: Hd });
  }

  async function setPdfMeta(doc, rec, issue, work, st) {
    const { PDFName, PDFHexString } = PDFLib;
    const mi = metaInfo(rec, issue, work, st);
    try {
      if (st.owner) doc.setAuthor(st.owner);
      doc.setSubject(mi.copyright);
      doc.setKeywords([issue.token, issue.code, "basma"]);
      doc.setCreator("بصمة Basma — حماية الحقوق");
      const info = doc.getInfoDict();
      info.set(PDFName.of("BasmaToken"), PDFHexString.fromText(issue.token));
      info.set(PDFName.of("BasmaData"), PDFHexString.fromText(JSON.stringify(mi.data)));
      info.set(PDFName.of("Rights"), PDFHexString.fromText(mi.copyright));
    } catch (e) { console.warn("meta", e); }
  }

  async function protectPdf(file, recs, layers, opts, onProgress) {
    const { PDFDocument, StandardFonts } = PDFLib;
    const st = await B.store.settings();
    const bytes = new Uint8Array(await file.arrayBuffer());
    const jsdoc = await openPdfJs(bytes);
    const nPages = jsdoc.numPages;
    const p1 = await jsdoc.getPage(1), vp1 = p1.getViewport({ scale: 1 });
    const work = await B.store.upsertWork({ title: opts.title || file.name.replace(/\.pdf$/i, ""), kind: "pdf", fileName: file.name, size: file.size,
      sha256: await C.sha256Hex(bytes), pages: nPages, width: vp1.width, height: vp1.height });
    const assets = await loadAssets(layers);
    const robustL = active(layers).find(l => l.type === "robust");
    const rOpts = robustL ? Object.assign(V.defaults("robust"), robustL.opts || {}) : null;
    const flatten = opts.pdfMode === "flatten";
    const out = [];
    for (let i = 0; i < recs.length; i++) {
      const rec = recs[i];
      const issue = await newIssue(st, rec, work, layers);
      const vars = varsFor(rec, issue, work, st);
      const note = (p, t) => onProgress && onProgress((i + p) / recs.length, `نسخة ${i + 1} من ${recs.length}: ${rec ? rec.name : ""} — ${t}`);
      let doc;
      issue.info = [];
      if (flatten) {
        // تسطيح: كل صفحة تتحول لصورة فيها كل الطبقات (لا يمكن حذف العلامة بمحرر PDF)
        doc = await PDFDocument.create();
        const dpi = +(opts.dpi || 150);
        for (let n = 1; n <= nPages; n++) {
          note((n - 1) / nPages, `صفحة ${n}/${nPages}`);
          const pg = await jsdoc.getPage(n), vp = pg.getViewport({ scale: 1 });
          const c = await renderPage(jsdoc, n, dpi / 72, 14e6);
          const x = ctx2d(c);
          const inf = applyLayers(x, c.width, c.height, layers, vars, st.key, assets, { skipLsb: true });
          if (n === 1) issue.info = inf;
          const jpg = new Uint8Array(await (await canvasBlob(c, "image/jpeg", opts.quality || 0.9)).arrayBuffer());
          const im = await doc.embedJpg(jpg);
          const page = doc.addPage([vp.width, vp.height]);
          page.drawImage(im, { x: 0, y: 0, width: vp.width, height: vp.height });
          await C.tick();
        }
      } else {
        doc = await PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false });
        const pages = doc.getPages();
        const cache = new Map();
        for (let n = 0; n < pages.length; n++) {
          const page = pages[n];
          if (n % 5 === 0) { note(n / pages.length, `صفحة ${n + 1}/${pages.length}`); await C.tick(); }
          const box = page.getCropBox ? page.getCropBox() : Object.assign({ x: 0, y: 0 }, page.getSize());
          const rot = ((page.getRotation().angle % 360) + 360) % 360;
          const Wd = rot === 90 || rot === 270 ? box.height : box.width, Hd = rot === 90 || rot === 270 ? box.width : box.height;
          const keyS = Math.round(Wd) + "x" + Math.round(Hd);
          let ent = cache.get(keyS);
          if (!ent) {
            ent = {};
            if (rOpts) {
              const ro = await robustOverlayPng(Wd, Hd, +(opts.cellPt || 1.5), st.key, issue.id, +rOpts.strength);
              ent.robust = { img: await doc.embedPng(ro.png), w: ro.w, h: ro.h };
            }
            const vo = await pageOverlayPng(Wd, Hd, layers, vars, st.key, assets);
            if (vo) { ent.vis = await doc.embedPng(vo.png); if (!issue.info.length) issue.info = vo.infos; }
            cache.set(keyS, ent);
          }
          // البصمة المقاومة تحت الطبقات المرئية؛ تغطي الصفحة كاملة (قد تتجاوز قليلًا)
          if (ent.robust) drawUpright(page, ent.robust.img, box, rot, ent.robust.w, ent.robust.h);
          if (ent.vis) drawUpright(page, ent.vis, box, rot, Wd, Hd);
        }
        if (rOpts) issue.info.unshift({ type: "robust", cellPt: +(opts.cellPt || 1.5), strength: +rOpts.strength });
      }
      // نص مخفي قابل للبحث في الإنترنت (يفهرسه قوقل)
      if (opts.pdfToken !== false) {
        const font = await doc.embedFont(StandardFonts.Helvetica);
        const pages = doc.getPages();
        const line = `Licensed copy ${issue.token} ${issue.code} protected by Basma`;
        pages.forEach((page, n) => {
          const box = page.getCropBox ? page.getCropBox() : Object.assign({ x: 0, y: 0 }, page.getSize());
          page.drawText(line, { x: box.x + 6, y: box.y + 3, size: 2.5, font, opacity: 0 });
          if (n % 3 === 0) page.drawText(issue.token, { x: box.x + box.width / 3, y: box.y + box.height / 2, size: 2.5, font, opacity: 0 });
        });
      }
      if (opts.metadata !== false) {
        await setPdfMeta(doc, rec, issue, work, st);
        try {
          const lic = C.utf8(JSON.stringify(Object.assign({ license: "هذه النسخة مرخّصة شخصيًا ولا يجوز نشرها" }, metaInfo(rec, issue, work, st).data), null, 2));
          await doc.attach(lic, "license-" + issue.code + ".json", { mimeType: "application/json", description: "Basma license " + issue.token });
        } catch (e) { /* بعض الملفات لا تقبل المرفقات */ }
      }
      if (opts.verifyUrl) {
        const font = await doc.embedFont(StandardFonts.Helvetica);
        const p0 = doc.getPage(0), box = p0.getCropBox ? p0.getCropBox() : Object.assign({ x: 0, y: 0 }, p0.getSize());
        p0.drawText("Verify: " + opts.verifyUrl, { x: box.x + 8, y: box.y + 8, size: 6, font, opacity: 0.6 });
      }
      note(0.95, "حفظ");
      const ob = await doc.save({ useObjectStreams: true });
      const blob = new Blob([ob], { type: "application/pdf" });
      issue.outputSha256 = await C.sha256Hex(ob);
      issue.outputName = outName(file, rec, issue, "pdf");
      issue.kind = "pdf"; issue.pdfMode = flatten ? "flatten" : "overlay";
      await B.store.addIssue(issue);
      out.push({ issue, rec, blob, name: issue.outputName });
    }
    jsdoc.destroy();
    onProgress && onProgress(1, "تم");
    return { work, items: out };
  }

  /* =================== الفيديو =================== */
  function pickMime() {
    const list = ["video/mp4;codecs=avc1.640028,mp4a.40.2", "video/mp4;codecs=avc1,mp4a", "video/mp4", "video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"];
    if (typeof MediaRecorder === "undefined") return null;
    return list.find(m => MediaRecorder.isTypeSupported(m)) || "";
  }

  function prepareVideo(file) {
    const v = document.createElement("video");
    v.preload = "auto"; v.playsInline = true; v.crossOrigin = "anonymous";
    v.src = URL.createObjectURL(file);
    return v;
  }
  function waitEvent(el, ev) { return new Promise((res, rej) => { el.addEventListener(ev, res, { once: true }); el.addEventListener("error", () => rej(el.error || new Error("خطأ في الفيديو")), { once: true }); }); }

  // يجب استدعاؤها داخل نقرة المستخدم لفتح الصوت والتشغيل
  function unlockMedia(video) {
    const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
    const ac = AC ? new AC() : null;
    if (ac && ac.state === "suspended") ac.resume();
    if (video) { const p = video.play(); if (p && p.catch) p.catch(() => {}); video.pause(); }
    return ac;
  }

  async function protectVideoOne(video, ac, rec, issue, work, layers, opts, st, onProgress) {
    if (video.readyState < 1) await waitEvent(video, "loadedmetadata");
    let W = video.videoWidth, H = video.videoHeight;
    const maxSide = +(opts.maxSide || 1920);
    if (Math.max(W, H) > maxSide) { const k = maxSide / Math.max(W, H); W = Math.round(W * k / 2) * 2; H = Math.round(H * k / 2) * 2; }
    const vars = varsFor(rec, issue, work, st);
    const assets = await loadAssets(layers);
    const L = active(layers);
    // طبقة ثابتة (الأنماط المرئية غير المتحركة)
    const stat = makeCanvas(W, H), sx = ctx2d(stat);
    const staticL = L.filter(l => l.type !== "robust" && l.type !== "lsb" && l.type !== "floating");
    const infos = staticL.length ? applyLayers(sx, W, H, staticL, vars, st.key, assets, { skipLsb: true }) : [];
    // البصمة المقاومة كطبقة شفافة
    const rl = L.find(l => l.type === "robust");
    let rob = null;
    if (rl) {
      const o = Object.assign(V.defaults("robust"), rl.opts || {});
      const cell = o.cell === "auto" ? C.clamp(Math.round(Math.min(W, H) / 180), 3, 24) : +o.cell; // الفيديو يُعاد ضغطه وتصغيره كثيرًا: حبيبة أكبر
      const ov = B.robust.overlay(st.key, issue.id, W, H, cell, Math.round(+o.strength * 2.4));
      rob = makeCanvas(W, H); rob.getContext("2d").putImageData(new ImageData(ov.data, W, H), 0, 0);
      infos.unshift({ type: "robust", cell, strength: +o.strength });
    }
    const floatL = L.filter(l => l.type === "floating");
    const c = makeCanvas(W, H), x = c.getContext("2d");
    const fps = +(opts.fps || 30);
    const stream = c.captureStream(fps);
    let audioNode = null;
    if (ac) {
      try {
        if (!video._srcNode) video._srcNode = ac.createMediaElementSource(video);
        const dest = ac.createMediaStreamDestination();
        video._srcNode.connect(dest); audioNode = dest;
        dest.stream.getAudioTracks().forEach(t => stream.addTrack(t));
      } catch (e) { console.warn("audio", e); }
    }
    const mime = pickMime();
    if (mime == null) throw new Error("هذا المتصفح لا يدعم تسجيل الفيديو. جرّب Chrome أو Safari الحديث.");
    const rec2 = new MediaRecorder(stream, { mimeType: mime || undefined, videoBitsPerSecond: +(opts.bitrate || 8e6), audioBitsPerSecond: 160000 });
    const chunks = [];
    rec2.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };
    const done = new Promise(res => { rec2.onstop = res; });
    const draw = () => {
      x.drawImage(video, 0, 0, W, H);
      if (rob) x.drawImage(rob, 0, 0);
      if (staticL.length) x.drawImage(stat, 0, 0);
      floatL.forEach((l, i) => V.drawLayer(x, W, H, l, vars, st.key, assets, video.currentTime, l.slot != null ? l.slot : 100 + i));
    };
    video.currentTime = 0;
    await new Promise(r => { video.onseeked = r; setTimeout(r, 1500); });
    draw();
    rec2.start(1000);
    let stopped = false;
    const loop = () => {
      if (stopped) return;
      draw();
      onProgress && onProgress(video.duration ? video.currentTime / video.duration : 0, `${fmtTime(video.currentTime)} / ${fmtTime(video.duration)}`);
      if (video.requestVideoFrameCallback) video.requestVideoFrameCallback(loop); else requestAnimationFrame(loop);
    };
    video.muted = !ac; // بدون سياق صوت نكتم حتى لا يُسمع
    try { await video.play(); } catch (e) { video.muted = true; await video.play(); }
    loop();
    await waitEvent(video, "ended");
    stopped = true;
    draw();
    await C.sleep(250);
    rec2.stop();
    await done;
    if (audioNode) try { video._srcNode.disconnect(audioNode); } catch (e) { /* */ }
    const type = (mime || "video/webm").split(";")[0];
    return { blob: new Blob(chunks, { type }), ext: type.includes("mp4") ? "mp4" : "webm", infos, W, H };
  }
  function fmtTime(s) { s = Math.max(0, s || 0); return Math.floor(s / 60) + ":" + String(Math.floor(s % 60)).padStart(2, "0"); }

  async function protectVideo(file, recs, layers, opts, onProgress, media) {
    const st = await B.store.settings();
    const video = media.video, ac = media.ac;
    if (video.readyState < 1) await waitEvent(video, "loadedmetadata");
    const head = new Uint8Array(await file.slice(0, 4 << 20).arrayBuffer());
    const work = await B.store.upsertWork({ title: opts.title || file.name.replace(/\.[^.]+$/, ""), kind: "video", fileName: file.name, size: file.size,
      sha256: await C.sha256Hex(head) + "-" + file.size, width: video.videoWidth, height: video.videoHeight, duration: video.duration });
    const out = [];
    for (let i = 0; i < recs.length; i++) {
      const rec = recs[i];
      const issue = await newIssue(st, rec, work, layers);
      const r = await protectVideoOne(video, ac, rec, issue, work, layers, opts, st,
        (p, t) => onProgress && onProgress((i + p) / recs.length, `نسخة ${i + 1} من ${recs.length}: ${rec ? rec.name : ""} — ${t}`));
      issue.info = r.infos;
      issue.outputSha256 = await C.sha256Hex(new Uint8Array(await r.blob.arrayBuffer()));
      issue.outputName = outName(file, rec, issue, r.ext);
      issue.kind = "video"; issue.videoSize = [r.W, r.H];
      await B.store.addIssue(issue);
      out.push({ issue, rec, blob: r.blob, name: issue.outputName });
    }
    onProgress && onProgress(1, "تم");
    return { work, items: out };
  }

  /* ========== معاينة سريعة ========== */
  async function previewCanvas(source, layers, rec, opts) {
    const st = await B.store.settings();
    const W = source.width, H = source.height;
    const c = makeCanvas(W, H), x = ctx2d(c);
    x.drawImage(source, 0, 0, W, H);
    const fake = { id: 0x5A5A1234, code: "5A5A-1234", token: C.searchToken(st.key, 0x5A5A1234), date: new Date().toISOString() };
    const vars = varsFor(rec || { name: "اسم المستلم", email: "name@example.com" }, fake, { title: opts && opts.title }, st);
    const assets = await loadAssets(layers);
    const L = active(layers).map(l => {
      // في المعاينة المصغرة نعرض البصمة المقاومة بقوتها الحقيقية مقاسة للحجم
      if (l.type === "robust" && opts && opts.scaleRobust) return Object.assign({}, l, { opts: Object.assign({}, l.opts, { cell: String(Math.max(2, Math.round(opts.scaleRobust))) }) });
      return l;
    });
    applyLayers(x, W, H, L, vars, st.key, assets, { skipLsb: true, t: opts && opts.t });
    return c;
  }

  B.engine = { kindOf, imageToCanvas, loadBitmap, protectImage, protectPdf, protectVideo, prepareVideo, unlockMedia, openPdfJs, renderPage, previewCanvas, makeCanvas, canvasBlob, applyLayers, varsFor, pickMime, waitEvent };
})(globalThis.Basma = globalThis.Basma || {});
