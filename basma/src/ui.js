/* بصمة — الواجهة */
(function (B) {
  "use strict";
  const C = B.core, V = B.visible, E = B.engine, D = B.detect, W = B.web, ST = B.store;
  const $ = (s, r) => (r || document).querySelector(s), $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  function h(tag, attrs, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k === "class") el.className = v; else if (k === "html") el.innerHTML = v;
      else if (k.startsWith("on")) el.addEventListener(k.slice(2), v); else el.setAttribute(k, v === true ? "" : v);
    }
    for (const c of kids.flat()) if (c != null && c !== false) el.appendChild(typeof c === "string" || typeof c === "number" ? document.createTextNode(String(c)) : c);
    return el;
  }
  const esc = s => String(s == null ? "" : s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  function toast(msg, ms) { const t = $("#toast"); t.textContent = msg; t.classList.add("on"); clearTimeout(t._t); t._t = setTimeout(() => t.classList.remove("on"), ms || 2600); }
  function openM(id) { $(id).classList.add("on"); }
  function closeM(id) { $(id).classList.remove("on"); }
  function fmtSize(n) { return n > 1 << 30 ? (n / (1 << 30)).toFixed(2) + " غ.ب" : n > 1 << 20 ? (n / (1 << 20)).toFixed(1) + " م.ب" : Math.max(1, Math.round(n / 1024)) + " ك.ب"; }
  function fmtDate(s) { try { return new Date(s).toLocaleDateString("ar", { year: "numeric", month: "short", day: "numeric" }); } catch (e) { return s; } }
  function download(blob, name) {
    const a = h("a", { href: URL.createObjectURL(blob), download: name });
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  }
  async function share(blob, name) {
    const f = new File([blob], name, { type: blob.type });
    if (navigator.canShare && navigator.canShare({ files: [f] })) { try { await navigator.share({ files: [f], title: name }); return; } catch (e) { if (e.name === "AbortError") return; } }
    download(blob, name);
  }
  function copy(text) { (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject()).then(() => toast("تم النسخ ✓"), () => { prompt("انسخ:", text); }); }
  const KIND_IC = { image: "🖼️", pdf: "📄", video: "🎬", other: "📁" };

  /* ===================== الحالة ===================== */
  const S = {
    file: null, kind: null, src: null, srcFull: null, video: null, recips: [], public: false, zoom: false, compare: false,
    layers: [], out: {}, results: [], detFile: null,
  };
  const PRESETS = [
    { name: "⭐ متوازن (موصى به)", layers: [["robust", { strength: 4 }], ["numbers", {}], ["stamp", {}]] },
    { name: "📚 كتاب PDF", layers: [["robust", { strength: 4 }], ["text", { opacity: 0.12 }], ["qr", { place: "bcorners", size: 3, opacity: 0.5 }]] },
    { name: "📷 صور فوتوغرافية", layers: [["robust", { strength: 4 }], ["lsb", {}], ["text", { opacity: 0.18 }]] },
    { name: "🫥 خفي تمامًا", layers: [["robust", { strength: 5 }], ["lsb", {}], ["yellow", {}]] },
    { name: "♟️ شطرنج وأرقام", layers: [["chess", {}], ["numbers", {}], ["robust", { strength: 4 }]] },
    { name: "✦ نجوم ونقاط", layers: [["stars", {}], ["dots", {}], ["robust", { strength: 4 }]] },
    { name: "💵 طابع العملات", layers: [["guilloche", {}], ["microtext", {}], ["robust", { strength: 4 }]] },
    { name: "🎬 فيديو", layers: [["robust", { strength: 3 }], ["floating", {}], ["stamp", { place: "br", size: 14, opacity: 0.6 }]] },
    { name: "🫆 بصمة إصبع", layers: [["fingerprint", { place: "br" }], ["geometric", {}], ["robust", { strength: 4 }]] },
  ];
  function setPreset(p) {
    S.layers = p.layers.map(([type, opts], i) => ({ slot: i, enabled: true, type, opts: Object.assign(V.defaults(type), opts) }));
    while (S.layers.length < 3) S.layers.push({ slot: S.layers.length, enabled: false, type: "none", opts: {} });
    renderLayers(); persistLayers(); schedulePreview();
  }
  function persistLayers() { ST.saveSettings({ layers: S.layers.map(l => ({ slot: l.slot, enabled: l.enabled, type: l.type, opts: l.type === "logo" ? Object.assign({}, l.opts, { image: "" }) : l.opts })) }); }

  /* ===================== التبويبات ===================== */
  function go(tab) {
    $$("nav.tabs button").forEach(b => b.classList.toggle("on", b.dataset.tab === tab));
    $$("section.page").forEach(s => s.classList.toggle("on", s.id === "p-" + tab));
    if (location.hash !== "#" + tab) history.replaceState(null, "", "#" + tab);
    if (tab === "registry") renderRegistry();
    if (tab === "web") renderWeb();
    if (tab === "settings") renderSettings();
    window.scrollTo({ top: 0 });
  }

  /* ===================== حماية: الملف ===================== */
  function bindDrop(zone, input, cb) {
    zone.addEventListener("click", () => input.click());
    input.addEventListener("change", () => { if (input.files[0]) cb(input.files[0]); input.value = ""; });
    zone.addEventListener("dragover", e => { e.preventDefault(); zone.classList.add("over"); });
    zone.addEventListener("dragleave", () => zone.classList.remove("over"));
    zone.addEventListener("drop", e => { e.preventDefault(); zone.classList.remove("over"); const f = e.dataTransfer.files[0]; if (f) cb(f); });
  }

  async function setProtectFile(file) {
    const kind = E.kindOf(file);
    if (kind === "other") { toast("نوع الملف غير مدعوم"); return; }
    S.file = file; S.kind = kind; S.src = null; S.srcFull = null; S.results = []; $("#results").innerHTML = "";
    if (S.video) { URL.revokeObjectURL(S.video.src); S.video = null; }
    $("#dropP").hidden = true; $("#fileInfoP").hidden = false;
    $("#fnameP").textContent = file.name;
    $("#workTitle").value = file.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ");
    const th = $("#thumbP"); th.style.backgroundImage = ""; th.textContent = KIND_IC[kind];
    let meta = fmtSize(file.size) + " • ";
    try {
      if (kind === "image") {
        const r = await E.imageToCanvas(file);
        S.srcFull = r.canvas;
        meta += `صورة ${r.width}×${r.height}` + (r.scaled ? " (صُغّرت لحدود المتصفح)" : "");
        S.src = shrink(r.canvas, 1100);
        th.textContent = ""; th.style.backgroundImage = `url(${S.src.toDataURL("image/jpeg", 0.6)})`;
      } else if (kind === "pdf") {
        const bytes = new Uint8Array(await file.arrayBuffer());
        const doc = await E.openPdfJs(bytes);
        const p = await doc.getPage(1), vp = p.getViewport({ scale: 1 });
        meta += `PDF • ${doc.numPages} صفحة • ${Math.round(vp.width)}×${Math.round(vp.height)} نقطة`;
        S.src = await E.renderPage(doc, 1, 1100 / Math.max(vp.width, vp.height), 2e6);
        S.pdfDoc = doc; S.pdfVp = vp;
        th.textContent = ""; th.style.backgroundImage = `url(${S.src.toDataURL("image/jpeg", 0.6)})`;
      } else if (kind === "video") {
        const v = E.prepareVideo(file); v.muted = true; S.video = v;
        await E.waitEvent(v, "loadedmetadata");
        meta += `فيديو ${v.videoWidth}×${v.videoHeight} • ${Math.floor(v.duration / 60)}:${String(Math.floor(v.duration % 60)).padStart(2, "0")}`;
        v.currentTime = Math.min(1.5, v.duration / 3);
        await Promise.race([E.waitEvent(v, "seeked"), C.sleep(3000)]);
        const k = Math.min(1, 1100 / Math.max(v.videoWidth, v.videoHeight));
        const c = E.makeCanvas(Math.round(v.videoWidth * k), Math.round(v.videoHeight * k));
        c.getContext("2d").drawImage(v, 0, 0, c.width, c.height);
        S.src = c; v.muted = false;
        th.textContent = ""; th.style.backgroundImage = `url(${c.toDataURL("image/jpeg", 0.6)})`;
        if (!E.pickMime()) toast("تنبيه: متصفحك لا يدعم تسجيل الفيديو. استخدم Chrome أو Safari حديث.", 5000);
      }
    } catch (e) { console.error(e); toast("تعذر فتح الملف: " + e.message, 5000); }
    $("#fmetaP").textContent = meta;
    renderLayers(); renderOut(); updateGo(); schedulePreview(0);
  }
  function shrink(canvas, max) {
    const k = Math.min(1, max / Math.max(canvas.width, canvas.height));
    if (k >= 1) return canvas;
    const c = E.makeCanvas(Math.round(canvas.width * k), Math.round(canvas.height * k));
    const x = c.getContext("2d"); x.imageSmoothingQuality = "high"; x.drawImage(canvas, 0, 0, c.width, c.height);
    return c;
  }

  /* ===================== حماية: المستلمون ===================== */
  function renderChips() {
    const box = $("#recipChips"); box.innerHTML = "";
    if (!S.recips.length) box.appendChild(h("small", { class: "muted" }, "لم تختر مستلمين بعد."));
    S.recips.forEach(r => box.appendChild(h("span", { class: "chip" }, r.name + (r.email ? " • " + r.email : ""),
      h("button", { title: "إزالة", onclick: () => { S.recips = S.recips.filter(x => x.rid !== r.rid); renderChips(); updateGo(); } }, "×"))));
    if (S.recips.length > 1) box.appendChild(h("span", { class: "pill gold" }, `${S.recips.length} نسخ`));
    updateGo();
  }
  async function openPicker() {
    const all = (await ST.all("recipients")).sort((a, b) => (b.created || "").localeCompare(a.created || ""));
    const sel = new Set(S.recips.map(r => r.rid));
    const draw = () => {
      const q = $("#mRecipQ").value.trim().toLowerCase();
      const list = $("#mRecipList"); list.innerHTML = "";
      const f = all.filter(r => !q || (r.name + " " + r.email + " " + r.phone).toLowerCase().includes(q));
      if (!f.length) list.appendChild(h("div", { class: "empty" }, all.length ? "لا نتائج" : "السجل فارغ — أضف مستلمًا جديدًا"));
      f.forEach(r => {
        const cb = h("input", { type: "checkbox", class: "auto" }); cb.checked = sel.has(r.rid);
        cb.onchange = () => cb.checked ? sel.add(r.rid) : sel.delete(r.rid);
        list.appendChild(h("label", { class: "item" }, cb, h("div", { class: "tx" }, h("b", {}, r.name), h("small", {}, [r.email, r.phone, r.note].filter(Boolean).join(" • ")))));
      });
    };
    $("#mRecipQ").value = ""; $("#mRecipQ").oninput = draw; draw();
    $("#mRecipAll").onclick = () => { all.forEach(r => sel.add(r.rid)); draw(); };
    $("#mRecipOk").onclick = () => { S.recips = all.filter(r => sel.has(r.rid)); renderChips(); closeM("#mRecip"); };
    openM("#mRecip");
  }
  async function addOne() {
    const name = $("#aName").value.trim();
    if (!name) { toast("اكتب الاسم"); return; }
    const r = await ST.addRecipient({ name, email: $("#aEmail").value.trim(), phone: $("#aPhone").value.trim(), note: $("#aNote").value.trim() });
    S.recips.push(r); renderChips(); closeM("#mAdd");
    ["#aName", "#aEmail", "#aPhone", "#aNote"].forEach(s => { $(s).value = ""; });
    toast("أُضيف " + name);
  }
  async function addList() {
    const lines = $("#lText").value.split(/\n+/).map(s => s.trim()).filter(Boolean);
    let n = 0;
    for (const line of lines) {
      const parts = line.split(/[,،\t;؛]+/).map(s => s.trim());
      const name = parts[0]; if (!name) continue;
      const email = parts.find(p => /@/.test(p)) || "", phone = parts.find(p => /^[+\d\s()-]{6,}$/.test(p)) || "";
      S.recips.push(await ST.addRecipient({ name, email, phone })); n++;
    }
    renderChips(); closeM("#mList"); $("#lText").value = "";
    toast(`أُضيف ${n} مستلم`);
  }

  /* ===================== حماية: الطبقات ===================== */
  function typeOptions(sel) {
    const s = h("select", {});
    s.appendChild(h("option", { value: "none" }, "— بدون —"));
    const g1 = h("optgroup", { label: "🫥 خفية / شبه مخفية" }), g2 = h("optgroup", { label: "👁️ مرئية" });
    for (const [k, T] of Object.entries(V.TYPES)) (T.group === "hidden" ? g1 : g2).appendChild(h("option", { value: k }, T.icon + " " + T.name));
    s.append(g1, g2); s.value = sel || "none";
    return s;
  }
  function renderLayers() {
    const box = $("#layers"); box.innerHTML = "";
    S.layers.forEach((L, i) => {
      const T = V.TYPES[L.type];
      const sw = h("label", { class: "switch", title: "تفعيل" }, h("input", { type: "checkbox" }), h("span"));
      sw.firstChild.checked = L.enabled && L.type !== "none";
      const sel = typeOptions(L.type);
      const card = h("div", { class: "layer" + (L.enabled && L.type !== "none" ? "" : " off") },
        h("div", { class: "lh" }, h("span", { class: "num" }, "طبقة " + (i + 1)), sel, sw));
      sel.onchange = () => { L.type = sel.value; L.opts = L.type === "none" ? {} : V.defaults(L.type); L.enabled = L.type !== "none"; renderLayers(); persistLayers(); schedulePreview(); };
      sw.firstChild.onchange = () => { L.enabled = sw.firstChild.checked && L.type !== "none"; card.classList.toggle("off", !L.enabled); persistLayers(); schedulePreview(); };
      if (T) {
        const body = h("div", { class: "lb" }, h("div", { class: "desc" }, T.desc));
        const warn = layerWarning(L);
        if (warn) body.appendChild(h("div", { class: "note" }, warn));
        body.appendChild(optsForm(T.opts, L.opts, () => { persistLayers(); schedulePreview(); }));
        card.appendChild(body);
      }
      box.appendChild(card);
    });
    const types = S.layers.filter(l => l.enabled).map(l => l.type);
    if (types.filter(t => t === "robust").length > 1) box.appendChild(h("div", { class: "note" }, "طبقة «بصمة خفية مقاومة» واحدة تكفي؛ الثانية لا تضيف حماية."));
  }
  function layerWarning(L) {
    if (L.type === "lsb" && S.kind === "pdf") return "البصمة الدقيقة للصور فقط. في PDF نستخدم بدلها النص المخفي والبيانات الوصفية والمرفق (مفعّلة تلقائيًا).";
    if (L.type === "lsb" && S.kind === "video") return "البصمة الدقيقة لا تتحمل ضغط الفيديو — استخدم «بصمة خفية مقاومة».";
    if (L.type === "lsb" && S.out.format === "jpeg") return "تحتاج حفظًا بصيغة PNG؛ سيُحفظ الملف PNG تلقائيًا.";
    if (L.type === "floating" && S.kind !== "video") return "يتحرك في الفيديو فقط؛ في الصور وPDF يظهر في مكان واحد.";
    if (L.type === "robust" && S.kind === "video") return "للفيديو ننصح بقوة 5 أو أكثر: ضغط الفيديو يضعف البصمة، والكشف يجمع عدة إطارات لتعويض ذلك.";
    return "";
  }
  function optsForm(defs, o, onchange) {
    const box = h("div", { class: "opts" });
    for (const d of defs) {
      if (o[d.k] === undefined) o[d.k] = d.def;
      let input, valEl = null;
      const full = d.type === "text" || d.type === "image";
      if (d.type === "range") {
        input = h("input", { type: "range", min: d.min, max: d.max, step: d.step });
        input.value = o[d.k];
        valEl = h("em", {}, fmtVal(d, o[d.k]));
        input.oninput = () => { o[d.k] = +input.value; valEl.textContent = fmtVal(d, o[d.k]); onchange(); };
      } else if (d.type === "color") {
        input = h("input", { type: "color" }); input.value = o[d.k];
        input.oninput = () => { o[d.k] = input.value; onchange(); };
      } else if (d.type === "check") {
        input = h("input", { type: "checkbox" }); input.checked = !!o[d.k];
        input.onchange = () => { o[d.k] = input.checked; onchange(); };
        box.appendChild(h("label", { class: "f row", style: "gap:8px;flex-wrap:nowrap;align-items:center" }, input, h("span", { style: "flex:1;margin:0" }, d.label)));
        continue;
      } else if (d.type === "select") {
        input = h("select", {}); for (const [v, t] of d.options) input.appendChild(h("option", { value: v }, t));
        input.value = String(o[d.k]);
        input.onchange = () => { o[d.k] = input.value; onchange(); };
      } else if (d.type === "image") {
        input = h("input", { type: "file", accept: "image/*" });
        input.onchange = () => {
          const f = input.files[0]; if (!f) return;
          const rd = new FileReader(); rd.onload = () => { o[d.k] = rd.result; onchange(); }; rd.readAsDataURL(f);
        };
      } else {
        input = h("input", { type: "text" }); input.value = o[d.k] || "";
        let t; input.oninput = () => { o[d.k] = input.value; clearTimeout(t); t = setTimeout(onchange, 350); };
      }
      box.appendChild(h("label", { class: "f" + (full ? " full" : "") }, h("span", {}, d.label, valEl), input, d.hint ? h("small", { class: "muted" }, d.hint) : null));
    }
    return box;
  }
  function fmtVal(d, v) { return d.k === "opacity" ? Math.round(v * 100) + "%" : d.k === "angle" ? v + "°" : String(v); }

  /* ===================== حماية: الإخراج ===================== */
  function renderOut() {
    const box = $("#outOpts"); box.innerHTML = "";
    const o = S.out;
    const defs = [];
    if (!S.kind) { box.appendChild(h("small", { class: "muted" }, "تظهر الخيارات بعد اختيار الملف.")); return; }
    if (S.kind === "image") {
      defs.push({ k: "format", label: "الصيغة", type: "select", def: "png", options: [["png", "PNG (بدون فقد — يحفظ كل البصمات)"], ["jpeg", "JPEG (حجم أصغر)"]] });
      defs.push({ k: "quality", label: "جودة JPEG", type: "range", min: 0.6, max: 1, step: 0.01, def: 0.92 });
    } else if (S.kind === "pdf") {
      defs.push({ k: "pdfMode", label: "طريقة الحماية", type: "select", def: "overlay", options: [["overlay", "طبقات فوق الصفحات (النص يبقى قابلًا للنسخ والبحث)"], ["flatten", "تسطيح الصفحات كصور (أقوى: يستحيل حذف العلامة)"]] });
      defs.push({ k: "dpi", label: "دقة التسطيح (DPI)", type: "select", def: "150", options: [["110", "110 (حجم صغير)"], ["150", "150 (متوازن)"], ["200", "200 (عالية)"], ["300", "300 (للطباعة)"]] });
      defs.push({ k: "cellPt", label: "حبيبة البصمة الخفية في PDF", type: "select", def: "1.5", options: [["1", "دقيقة"], ["1.5", "متوازنة"], ["2", "خشنة (أقوى للتصوير)"], ["3", "خشنة جدًا"]] });
      defs.push({ k: "pdfToken", label: "رمز بحث مخفي في النص (يكشف النسخ المرفوعة على الإنترنت)", type: "check", def: true });
      defs.push({ k: "verifyUrl", label: "رابط تحقق يظهر صغيرًا أسفل الصفحة الأولى (اختياري)", type: "text", def: "" });
    } else if (S.kind === "video") {
      defs.push({ k: "maxSide", label: "الدقة القصوى", type: "select", def: "1920", options: [["1280", "720p"], ["1920", "1080p"], ["2560", "1440p"], ["3840", "4K"]] });
      defs.push({ k: "bitrate", label: "معدل البت", type: "select", def: "8000000", options: [["4000000", "4 م.ب/ث"], ["8000000", "8 م.ب/ث"], ["12000000", "12 م.ب/ث"], ["20000000", "20 م.ب/ث"]] });
      defs.push({ k: "fps", label: "الإطارات بالثانية", type: "select", def: "30", options: [["24", "24"], ["30", "30"], ["60", "60"]] });
    }
    defs.push({ k: "metadata", label: "كتابة الحقوق ورمز البصمة في بيانات الملف (Metadata)", type: "check", def: true });
    box.appendChild(optsForm(defs, o, () => { renderLayers(); schedulePreview(); }));
    if (S.kind === "video") box.appendChild(h("div", { class: "note info" }, "⏱️ الفيديو يُعالج بسرعته الطبيعية (فيديو 5 دقائق ≈ 5 دقائق لكل نسخة). خل الصفحة مفتوحة وفي المقدمة حتى ينتهي."));
    if (S.kind === "pdf") box.appendChild(h("div", { class: "note info" }, "📌 في كل نسخة PDF تلقائيًا: رمز بحث مخفي + بيانات وصفية + ملف ترخيص مرفق. وتطبَّق طبقاتك الثلاث على كل الصفحات."));
  }

  /* ===================== المعاينة ===================== */
  let pvTimer = null, pvSeq = 0;
  function schedulePreview(ms) { clearTimeout(pvTimer); pvTimer = setTimeout(renderPreview, ms == null ? 250 : ms); }
  async function renderPreview() {
    const pv = $("#pv");
    if (!S.src) return;
    const seq = ++pvSeq;
    pv.classList.add("busy");
    await C.tick();
    try {
      let src = S.src;
      if (S.zoom && S.kind === "image" && S.srcFull) src = shrink(S.srcFull, 2600);
      if (S.zoom && S.kind === "pdf" && S.pdfDoc) src = await E.renderPage(S.pdfDoc, 1, 2200 / Math.max(S.pdfVp.width, S.pdfVp.height), 6e6);
      let out = src;
      if (!S.compare) {
        const fullW = S.kind === "image" && S.srcFull ? S.srcFull.width : S.kind === "pdf" ? S.pdfVp.width * 2 : src.width;
        const k = src.width / fullW;
        const cellAuto = S.kind === "pdf" ? (+(S.out.cellPt || 1.5)) * src.width / S.pdfVp.width : B.robust.autoCell(fullW, fullW * src.height / src.width) * k;
        out = await E.previewCanvas(src, S.layers.map(l => Object.assign({}, l, { enabled: l.enabled })), S.recips[0] || null, { title: $("#workTitle").value, scaleRobust: Math.max(2, cellAuto), t: 3 });
      }
      if (seq !== pvSeq) return;
      pv.innerHTML = ""; pv.appendChild(out); pv.appendChild(h("div", { class: "pvbusy" }, "⏳ جاري التحديث…"));
      pv.classList.toggle("zoom", S.zoom);
      $("#pvNote").textContent = S.compare ? "الأصل (قبل)" : (S.recips[0] ? "معاينة لنسخة " + S.recips[0].name : "معاينة");
    } catch (e) { console.error(e); toast("خطأ في المعاينة: " + e.message); }
    pv.classList.remove("busy");
  }

  function updateGo() {
    const ok = S.file && (S.recips.length || S.public);
    $("#goBtn").disabled = !ok;
    $("#goBtn").textContent = !S.file ? "🛡️ اختر ملفًا أولًا" : !(S.recips.length || S.public) ? "👤 اختر مستلمًا أو «نسخة عامة»" :
      `🛡️ إنشاء ${S.public ? 1 : S.recips.length} نسخة محمية`;
  }

  /* ===================== الإنشاء ===================== */
  async function generate() {
    if (!S.file) return;
    const recs = S.public ? [null] : S.recips.slice();
    if (!recs.length) return;
    let media = null;
    if (S.kind === "video") media = { video: S.video, ac: E.unlockMedia(S.video) }; // داخل النقرة
    const btn = $("#goBtn"); btn.disabled = true;
    $("#progWrap").hidden = false; $("#results").innerHTML = "";
    const prog = (p, t) => { $("#progBar").style.width = Math.round(p * 100) + "%"; $("#progText").textContent = t || ""; };
    const opts = Object.assign({}, S.out, { title: $("#workTitle").value.trim() || S.file.name });
    const layers = S.layers.filter(l => l.enabled && l.type !== "none");
    let wake = null;
    try { if (navigator.wakeLock) wake = await navigator.wakeLock.request("screen"); } catch (e) { /* */ }
    const t0 = Date.now();
    try {
      let r;
      if (S.kind === "image") r = await E.protectImage(S.file, recs, layers, opts, prog);
      else if (S.kind === "pdf") r = await E.protectPdf(S.file, recs, layers, opts, prog);
      else r = await E.protectVideo(S.file, recs, layers, opts, prog, media);
      S.results = r.items;
      renderResults(r, Date.now() - t0);
      toast("✓ تم إنشاء " + r.items.length + " نسخة");
    } catch (e) {
      console.error(e);
      $("#results").innerHTML = "";
      $("#results").appendChild(h("div", { class: "note" }, "حدث خطأ: " + e.message));
    } finally {
      btn.disabled = false; updateGo();
      if (wake) try { wake.release(); } catch (e) { /* */ }
      if (media && media.ac) try { media.ac.close(); } catch (e) { /* */ }
      if (S.video) S.video._srcNode = null;
    }
  }
  function renderResults(r, ms) {
    const box = $("#results"); box.innerHTML = "";
    box.appendChild(h("div", { class: "note info" }, `✅ ${r.items.length} نسخة جاهزة خلال ${(ms / 1000).toFixed(1)} ث — محفوظة في «السجل». `,
      h("a", { href: "#", onclick: e => { e.preventDefault(); exportBackup(); } }, "خذ نسخة احتياطية الآن")));
    const list = h("div", { class: "list" });
    for (const it of r.items) {
      list.appendChild(h("div", { class: "item" }, h("span", { class: "ic" }, KIND_IC[it.issue.kind] || "📁"),
        h("div", { class: "tx" }, h("b", {}, it.rec ? it.rec.name : "نسخة عامة"), h("small", { class: "mono ltr" }, it.issue.code + " • " + fmtSize(it.blob.size)), h("small", { dir: "auto", style: "word-break:break-all" }, it.name)),
        h("button", { class: "btn sm", onclick: () => download(it.blob, it.name) }, "⬇️"),
        h("button", { class: "btn sm", onclick: () => share(it.blob, it.name) }, "📤")));
    }
    box.appendChild(list);
    if (r.items.length > 1 && typeof JSZip !== "undefined") {
      box.appendChild(h("button", { class: "btn pri", style: "margin-top:10px;width:100%", onclick: async e => {
        const b = e.currentTarget; b.disabled = true; b.textContent = "⏳ تجهيز الملف…";
        const z = new JSZip();
        r.items.forEach(it => z.file(it.name, it.blob));
        z.file("قائمة-النسخ.csv", "﻿الاسم,البريد,الجوال,المعرف,رمز البحث,الملف\n" + r.items.map(it => [it.rec ? it.rec.name : "عام", it.rec ? it.rec.email : "", it.rec ? it.rec.phone : "", it.issue.code, it.issue.token, it.name].map(v => `"${String(v || "").replace(/"/g, '""')}"`).join(",")).join("\n"));
        const blob = await z.generateAsync({ type: "blob", compression: "STORE" });
        download(blob, ($("#workTitle").value || "نسخ") + "-محمية.zip");
        b.disabled = false; b.textContent = "⬇️ تحميل الكل (ZIP)";
      } }, "⬇️ تحميل الكل (ZIP)"));
    }
  }

  /* ===================== كشف ===================== */
  function log(msg) { const l = $("#detLog"); l.hidden = false; l.appendChild(h("div", {}, "• " + msg)); l.scrollTop = l.scrollHeight; }
  async function startDetect(file, fromCam) {
    S.detFile = file;
    const kind = E.kindOf(file);
    if (kind === "other") { toast("نوع الملف غير مدعوم"); return; }
    if (kind === "image" && ($("#useCorners").checked || fromCam)) { openCorners(file); return; }
    await runDetect(file, null);
  }
  async function runDetect(file, canvas) {
    $("#detLog").innerHTML = ""; log("بدء فحص: " + file.name);
    const res = $("#detRes"); res.innerHTML = ""; res.appendChild(h("div", { class: "card empty" }, "⏳ جاري الفحص…"));
    try {
      const rep = await D.detectFile(file, { canvas, maxPages: +$("#detPages").value, frames: +$("#detFrames").value, onStatus: log });
      log(`انتهى خلال ${(rep.ms / 1000).toFixed(1)} ث`);
      renderDetect(rep);
      const m = rep.matches[0];
      await ST.put("detections", { did: ST.uid(), date: new Date().toISOString(), file: file.name, size: file.size, code: m ? m.code : null, name: m && m.rec ? m.rec.name : null, conf: m ? m.conf : 0, methods: m ? m.methods.map(x => x.method) : [] });
    } catch (e) { console.error(e); res.innerHTML = ""; res.appendChild(h("div", { class: "card note" }, "تعذر الفحص: " + e.message)); }
  }
  function renderDetect(rep) {
    const res = $("#detRes"); res.innerHTML = "";
    const st = ctxSt;
    if (rep.matches.length) {
      rep.matches.forEach((m, idx) => {
        const known = !!m.issue;
        const card = h("div", { class: "card" });
        const v = h("div", { class: "verdict " + (known ? "ok" : "warn") }, h("div", { class: "ic" }, known ? "✅" : "⚠️"),
          h("div", { style: "flex:1;min-width:0" },
            h("h2", {}, known ? (m.rec ? "النسخة تخص: " + m.rec.name : "نسخة عامة صادرة منك") : "وُجدت بصمة بمفتاحك لكنها ليست في سجل هذا الجهاز"),
            h("dl", { class: "kv" },
              h("dt", {}, "المعرف"), h("dd", { class: "mono ltr", style: "text-align:right" }, m.code),
              m.work ? [h("dt", {}, "العمل"), h("dd", {}, m.work.title)] : null,
              m.issue ? [h("dt", {}, "تاريخ الإصدار"), h("dd", {}, new Date(m.issue.date).toLocaleString("ar"))] : null,
              m.rec && m.rec.email ? [h("dt", {}, "البريد"), h("dd", { class: "ltr", style: "text-align:right" }, m.rec.email)] : null,
              m.rec && m.rec.phone ? [h("dt", {}, "الجوال"), h("dd", { class: "ltr", style: "text-align:right" }, m.rec.phone)] : null,
              m.rec && m.rec.note ? [h("dt", {}, "ملاحظة"), h("dd", {}, m.rec.note)] : null,
              h("dt", {}, "الثقة"), h("dd", {}, m.conf + "%")),
            known ? null : h("small", {}, "استعد النسخة الاحتياطية للسجل من الجهاز الذي أصدرت منه النسخ لتعرف صاحبها.")));
        card.appendChild(v);
        card.appendChild(h("h3", {}, "طرق الكشف (" + m.methods.length + ")"));
        m.methods.forEach(f => card.appendChild(h("div", { class: "meth" }, h("span", { class: "pill ok" }, f.conf + "%"), h("div", {}, h("b", {}, rep.METHOD[f.method] || f.method), h("div", { class: "muted" }, f.detail)))));
        card.appendChild(h("div", { class: "row", style: "margin-top:10px" },
          h("button", { class: "btn auto", onclick: () => evidence(rep, m) }, "📄 تقرير إثبات"),
          h("button", { class: "btn auto", onclick: () => toTakedown(m) }, "📨 بلاغ حذف"),
          h("button", { class: "btn auto", onclick: () => copy(m.code) }, "📋 نسخ المعرف")));
        if (idx === 0 || known) res.appendChild(card);
      });
    } else {
      res.appendChild(h("div", { class: "card" }, h("div", { class: "verdict no" }, h("div", { class: "ic" }, "❔"),
        h("div", {}, h("h2", {}, "لم نجد بصمة معروفة"),
          h("div", { class: "muted" }, "إما أن الملف غير محمي ببصمتك، أو أن الصورة ضعيفة جدًا. جرّب: صورة أوضح وأقرب، أو تفعيل «تصحيح المنظور» وتحديد زوايا الصفحة، أو لقطة شاشة بدل التصوير، أو البحث بجزء ظاهر من الأرقام/الاسم.")))));
    }
    if (rep.notes.length) res.appendChild(h("div", { class: "card" }, h("h3", {}, "ملاحظات"), ...rep.notes.map(n => h("div", { class: "muted" }, "• " + n))));
    const info = h("div", { class: "card" }, h("h3", {}, "معلومات الملف"),
      h("dl", { class: "kv" }, h("dt", {}, "الاسم"), h("dd", {}, rep.file.name), h("dt", {}, "الحجم"), h("dd", {}, fmtSize(rep.file.size)),
        rep.file.pages ? [h("dt", {}, "الصفحات"), h("dd", {}, rep.file.pages)] : null,
        rep.file.sha256 ? [h("dt", {}, "SHA-256"), h("dd", { class: "mono ltr", style: "font-size:11px;text-align:right" }, rep.file.sha256)] : null,
        rep.pdfInfo && rep.pdfInfo.producer ? [h("dt", {}, "أُنتج بواسطة"), h("dd", {}, rep.pdfInfo.producer)] : null));
    if (rep.meta && rep.meta.length) info.appendChild(h("details", {}, h("summary", {}, "البيانات الوصفية (" + rep.meta.length + ")"), ...rep.meta.map(m => h("div", { class: "muted", style: "font-size:13px" }, m.key + ": " + String(m.value).slice(0, 300)))));
    if (rep.preview) { const p = shrink(rep.preview, 900); p.style.cssText = "max-width:100%;border-radius:10px;margin-top:8px"; info.appendChild(p); }
    res.appendChild(info);
    S.lastRep = rep; void st;
  }
  let ctxSt = null;
  async function evidence(rep, m) {
    const st = await ST.settings();
    const img = rep.preview ? shrink(rep.preview, 900).toDataURL("image/jpeg", 0.8) : null;
    const html = W.evidenceHtml(rep, m, st, img);
    const blob = new Blob([html], { type: "text/html" });
    const w = window.open(URL.createObjectURL(blob), "_blank");
    if (!w) download(blob, "تقرير-إثبات-" + m.code + ".html");
  }
  function toTakedown(m) {
    go("web");
    $("#tdTitle").value = m.work ? m.work.title : "";
    $("#tdCode").value = m.code;
    $("#tdUrls").focus();
  }

  /* ---------- أداة الزوايا ---------- */
  const CR = { pts: null, img: null, scale: 1, file: null };
  async function openCorners(file) {
    CR.file = file;
    const r = await E.imageToCanvas(file);
    CR.img = r.canvas;
    const cv = $("#cCanvas"), disp = shrink(r.canvas, 1400);
    cv.width = disp.width; cv.height = disp.height; cv.getContext("2d").drawImage(disp, 0, 0);
    CR.scale = r.canvas.width / disp.width;
    // الصورة كاملة داخل الشاشة حتى تصل لكل الزوايا بدون تمرير
    $("#cWrap").style.width = `min(100%, ${(60 * cv.width / cv.height).toFixed(2)}vh)`;
    resetCorners();
    // خيارات المقاس من السجل
    const works = await ST.all("works"), sel = $("#cSize"); sel.innerHTML = "";
    sel.appendChild(h("option", { value: "auto" }, "تلقائي (حسب التحديد)"));
    for (const w of works) {
      if (!w.width) continue;
      const k = w.kind === "pdf" ? 2 : 1, ww = Math.round(w.width * k), hh = Math.round(w.height * k);
      sel.appendChild(h("option", { value: ww + "x" + hh }, `${w.title} — ${ww}×${hh}`));
      sel.appendChild(h("option", { value: hh + "x" + ww }, `${w.title} — ${hh}×${ww} (أفقي)`));
    }
    openM("#mCorner");
    setTimeout(drawCorners, 50);
    window.addEventListener("resize", () => { if ($("#mCorner").classList.contains("on")) drawCorners(); });
  }
  function resetCorners() {
    const cv = $("#cCanvas"), w = cv.width, hh = cv.height, m = 0.08;
    CR.pts = [[w * m, hh * m], [w * (1 - m), hh * m], [w * (1 - m), hh * (1 - m)], [w * m, hh * (1 - m)]];
    drawCorners();
  }
  function drawCorners() {
    const wrap = $("#cWrap"), cv = $("#cCanvas");
    $$(".handle", wrap).forEach(e => e.remove());
    const k = cv.clientWidth / cv.width || 1;
    $("#cSvg").setAttribute("viewBox", `0 0 ${cv.width} ${cv.height}`);
    $("#cPoly").setAttribute("points", CR.pts.map(p => p.join(",")).join(" "));
    const labels = ["↖", "↗", "↘", "↙"];
    CR.pts.forEach((p, i) => {
      const el = h("div", { class: "handle", title: labels[i] });
      el.style.left = p[0] * k + "px"; el.style.top = p[1] * k + "px";
      el.addEventListener("pointerdown", e => {
        e.preventDefault(); el.setPointerCapture(e.pointerId);
        const loupe = $("#cLoupe"); loupe.style.display = "block";
        const move = ev => {
          const r = cv.getBoundingClientRect(), kk = cv.width / r.width;
          const x = C.clamp((ev.clientX - r.left) * kk, 0, cv.width), y = C.clamp((ev.clientY - r.top) * kk, 0, cv.height);
          CR.pts[i] = [x, y];
          el.style.left = x / kk + "px"; el.style.top = y / kk + "px";
          $("#cPoly").setAttribute("points", CR.pts.map(p => p.join(",")).join(" "));
          const lc = loupe.firstChild.getContext("2d"); lc.imageSmoothingEnabled = false;
          lc.clearRect(0, 0, 110, 110); lc.drawImage(cv, x - 18, y - 18, 36, 36, 0, 0, 110, 110);
          lc.strokeStyle = "#ff3b30"; lc.beginPath(); lc.moveTo(55, 0); lc.lineTo(55, 110); lc.moveTo(0, 55); lc.lineTo(110, 55); lc.stroke();
          loupe.style.left = (x / kk - 55) + "px"; loupe.style.top = (y / kk - 140) + "px";
        };
        const up = () => { el.removeEventListener("pointermove", move); loupe.style.display = "none"; };
        el.addEventListener("pointermove", move);
        el.addEventListener("pointerup", up, { once: true });
        el.addEventListener("pointercancel", up, { once: true });
      });
      wrap.appendChild(el);
    });
  }
  async function applyCorners() {
    const pts = CR.pts.map(p => [p[0] * CR.scale, p[1] * CR.scale]);
    let ow, oh;
    const v = $("#cSize").value;
    if (v === "auto") {
      const d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
      ow = (d(pts[0], pts[1]) + d(pts[3], pts[2])) / 2; oh = (d(pts[0], pts[3]) + d(pts[1], pts[2])) / 2;
      const k = Math.min(1, 2400 / Math.max(ow, oh)); ow = Math.round(ow * k); oh = Math.round(oh * k);
    } else [ow, oh] = v.split("x").map(Number);
    closeM("#mCorner");
    log && $("#detLog") && (($("#detLog").innerHTML = ""));
    const src = CR.img.getContext("2d").getImageData(0, 0, CR.img.width, CR.img.height);
    toast("⏳ تصحيح المنظور…");
    await C.tick();
    const out = B.img.warpQuad(src, pts, ow, oh);
    const c = E.makeCanvas(ow, oh); c.getContext("2d").putImageData(new ImageData(out.data, ow, oh), 0, 0);
    await runDetect(CR.file, c);
  }

  /* ---------- البحث بجزء ---------- */
  async function fragSearch() {
    const ctx = await D.context();
    const res = D.searchFragment($("#fragQ").value, ctx);
    const box = $("#fragRes"); box.innerHTML = "";
    if (!res.length) { box.appendChild(h("div", { class: "muted" }, "لا توجد نتائج في السجل.")); return; }
    const list = h("div", { class: "list" });
    res.slice(0, 30).forEach(r => {
      const w = ctx.works.get(r.issue.wid);
      list.appendChild(h("div", { class: "item" }, h("span", { class: "ic" }, "🎯"), h("div", { class: "tx" }, h("b", {}, r.rec.name || "نسخة عامة"),
        h("small", {}, (w ? w.title + " • " : "") + r.issue.code + " • " + fmtDate(r.issue.date)), h("small", { class: "muted" }, "وُجد في: " + r.where.join("، ")))));
    });
    box.appendChild(list);
  }

  /* ===================== الإنترنت ===================== */
  async function renderWeb() {
    const works = await ST.all("works"), issues = await ST.all("issues");
    const sel = $("#webWork"), cur = sel.value;
    sel.innerHTML = "";
    sel.appendChild(h("option", { value: "" }, "— كل الأعمال —"));
    works.forEach(w => sel.appendChild(h("option", { value: w.wid }, `${KIND_IC[w.kind] || ""} ${w.title} (${issues.filter(i => i.wid === w.wid).length} نسخة)`)));
    if (cur) sel.value = cur;
    const draw = () => {
      const w = works.find(x => x.wid === sel.value) || null;
      const iss = issues.filter(i => (!w || i.wid === w.wid) && i.kind !== "video");
      const box = $("#webPlan"); box.innerHTML = "";
      if (!works.length) box.appendChild(h("div", { class: "note" }, "ما أصدرت نسخًا بعد. احمِ ملفًا أولًا من تبويب «حماية»."));
      for (const g of W.plan(w, w ? iss : iss.slice(-60))) {
        box.appendChild(h("div", { class: "card tight", style: "margin:10px 0 0" }, h("h3", {}, g.title), h("div", { class: "muted", style: "font-size:13.5px" }, g.desc),
          h("div", { class: "linkgrid" }, ...g.links.map(l => h("a", { href: l.url, target: "_blank", rel: "noopener noreferrer" }, l.label)))));
      }
      if (!$("#tdTitle").value && w) $("#tdTitle").value = w.title;
    };
    sel.onchange = draw; draw();
    const tl = $("#tdLinks"); tl.innerHTML = "";
    W.REPORT_LINKS.forEach(([n, u]) => tl.appendChild(h("a", { href: u, target: "_blank", rel: "noopener noreferrer" }, n)));
  }
  async function makeTakedown() {
    const st = await ST.settings();
    const code = $("#tdCode").value.trim();
    let token = "";
    const id = C.codeToId(code);
    if (id != null) { const is = await ST.get("issues", id); if (is) token = is.token; }
    const txt = W.takedown({ title: $("#tdTitle").value.trim() || "—", urls: $("#tdUrls").value.trim(), code: code || "—", token, owner: st.owner, email: st.email, origUrl: st.site }, $("#tdLang").value);
    $("#tdOut").value = txt; $("#tdOut").hidden = false; $("#tdActs").hidden = false;
    $("#tdMail").href = "mailto:?subject=" + encodeURIComponent(txt.split("\n")[0].replace(/^.*?:\s*/, "")) + "&body=" + encodeURIComponent(txt);
  }
  async function fetchCheck() {
    const u = $("#fetchUrl").value.trim();
    if (!u) return;
    $("#fetchMsg").textContent = "⏳ محاولة التحميل…";
    try {
      const r = await fetch(u, { mode: "cors" });
      if (!r.ok) throw new Error("HTTP " + r.status);
      const b = await r.blob();
      const name = decodeURIComponent(u.split("/").pop().split("?")[0] || "file");
      const f = new File([b], name, { type: b.type });
      $("#fetchMsg").textContent = "✓ تم التحميل، جاري الفحص في تبويب «كشف»";
      go("detect"); startDetect(f);
    } catch (e) {
      $("#fetchMsg").textContent = "الموقع لا يسمح بالتحميل المباشر من المتصفح (حماية CORS). افتح الرابط وحمّل الملف بنفسك، ثم ارفعه في «كشف».";
    }
  }

  /* ===================== السجل ===================== */
  let regTab = "issues";
  async function renderRegistry() {
    const q = ($("#regQ").value || "").trim().toLowerCase();
    const [issues, recs, works, dets] = await Promise.all(["issues", "recipients", "works", "detections"].map(s => ST.all(s)));
    const rm = new Map(recs.map(r => [r.rid, r])), wm = new Map(works.map(w => [w.wid, w]));
    const body = $("#regBody"); body.innerHTML = "";
    const match = s => !q || s.toLowerCase().includes(q);
    const table = (head, rows) => {
      if (!rows.length) return h("div", { class: "empty" }, "لا يوجد شيء بعد");
      const t = h("table", { class: "t" }, h("tr", {}, ...head.map(x => h("th", {}, x))));
      rows.forEach(r => t.appendChild(h("tr", {}, ...r.map(c => h("td", {}, c)))));
      return h("div", { style: "overflow-x:auto" }, t);
    };
    const delBtn = (store, key, label) => h("button", { class: "btn sm danger", onclick: async () => { if (confirm("حذف " + label + "؟")) { await ST.del(store, key); renderRegistry(); } } }, "🗑️");
    if (regTab === "issues") {
      const rows = issues.sort((a, b) => b.date.localeCompare(a.date)).filter(i => {
        const r = rm.get(i.rid) || {}, w = wm.get(i.wid) || {};
        return match([i.code, i.token, r.name, r.email, w.title].join(" "));
      }).map(i => {
        const r = rm.get(i.rid), w = wm.get(i.wid);
        return [fmtDate(i.date), (KIND_IC[i.kind] || "") + " " + (w ? w.title : "—"), r ? r.name : "عام", h("span", { class: "mono ltr" }, i.code),
          h("button", { class: "btn sm", title: i.token, onclick: () => copy(i.token) }, "📋 الرمز"), delBtn("issues", i.id, "النسخة " + i.code)];
      });
      body.appendChild(h("small", { class: "muted" }, issues.length + " نسخة"));
      body.appendChild(table(["التاريخ", "العمل", "المستلم", "المعرف", "رمز البحث", ""], rows));
    } else if (regTab === "recipients") {
      body.appendChild(h("button", { class: "btn sm", style: "margin-bottom:8px", onclick: () => openM("#mAdd") }, "➕ مستلم"));
      const rows = recs.filter(r => match([r.name, r.email, r.phone, r.note].join(" "))).map(r => [r.name, h("span", { class: "ltr" }, r.email || ""), h("span", { class: "ltr" }, r.phone || ""),
        String(issues.filter(i => i.rid === r.rid).length), delBtn("recipients", r.rid, r.name)]);
      body.appendChild(table(["الاسم", "البريد", "الجوال", "النسخ", ""], rows));
    } else if (regTab === "works") {
      const rows = works.filter(w => match(w.title + " " + w.fileName)).map(w => [(KIND_IC[w.kind] || "") + " " + w.title, w.fileName, fmtSize(w.size || 0), String(issues.filter(i => i.wid === w.wid).length), fmtDate(w.created), delBtn("works", w.wid, w.title)]);
      body.appendChild(table(["العمل", "الملف", "الحجم", "النسخ", "أُضيف", ""], rows));
    } else {
      const rows = dets.sort((a, b) => b.date.localeCompare(a.date)).filter(d => match([d.file, d.name, d.code].join(" "))).map(d => [new Date(d.date).toLocaleString("ar"), d.file, d.code ? (d.name || "؟") + " — " + d.code : "لا بصمة", d.conf ? d.conf + "%" : "", delBtn("detections", d.did, "السجل")]);
      body.appendChild(table(["الوقت", "الملف", "النتيجة", "الثقة", ""], rows));
    }
  }
  async function exportBackup() {
    const data = await ST.exportAll();
    download(new Blob([JSON.stringify(data, null, 1)], { type: "application/json" }), "basma-backup-" + new Date().toISOString().slice(0, 10) + ".json");
    toast("💾 احفظ الملف في مكان آمن (فيه مفتاحك السري)", 4000);
  }
  // ملف «مراقِب بصمة»: المفاتيح ومعرفات النسخ ورموزها فقط (بدون بيانات المستلمين)
  async function exportMonitor() {
    const st = await ST.settings(), issues = await ST.all("issues"), works = await ST.all("works");
    const data = { app: "basma-monitor", v: 1, keys: [st.key].concat(st.extraKeys || []),
      issues: issues.map(i => ({ id: i.id >>> 0, code: i.code, token: i.token, kind: i.kind, sha: i.outputSha256 || undefined })),
      works: works.map(w => ({ wid: w.wid, title: w.title })) };
    download(new Blob([JSON.stringify(data)], { type: "application/json" }), "basma-monitor.json");
    toast("🛰️ ضع محتوى الملف في أسرار GitHub باسم BASMA_MONITOR (فيه مفتاحك السري)", 6000);
  }
  async function importBackup(file) {
    try {
      const data = JSON.parse(await file.text());
      const cur = await ST.settings(), n = (await ST.all("issues")).length;
      const mode = n && confirm("دمج مع السجل الحالي؟\nموافق = دمج، إلغاء = استبدال كامل") ? "merge" : (n ? "replace" : "replace");
      if (mode === "replace" && n && !confirm("سيتم استبدال كل بيانات هذا الجهاز بالنسخة الاحتياطية. متأكد؟")) return;
      await ST.importAll(data, mode);
      location.reload();
      void cur;
    } catch (e) { toast("ملف غير صالح: " + e.message, 4000); }
  }

  /* ===================== الإعدادات ===================== */
  async function renderSettings() {
    const st = await ST.settings();
    $("#stOwner").value = st.owner || ""; $("#stEmail").value = st.email || ""; $("#stSite").value = st.site || ""; $("#stCopy").value = st.copyright || "";
    $("#keyBox").textContent = "BSK-••••-••••-••••-••••";
    $("#extraKeys").textContent = (st.extraKeys || []).length ? `+ ${(st.extraKeys || []).length} مفتاح مستورد يُستخدم في الكشف` : "";
    const how = $("#howList"); how.innerHTML = "";
    const items = [
      ["🛡️ البصمة الخفية المقاومة", "نمط غير مرئي منتشر في كل الصورة يحمل معرف النسخة. تتحمل ضغط JPEG وتغيير الحجم والقص والتدوير ولقطات الشاشة وتصوير الشاشة بالجوال، وتنكشف بالمفتاح السري فقط."],
      ["🔬 البصمة الدقيقة", "تخبئ الاسم والبريد والتاريخ كاملة داخل بكسلات الصورة. تكشف التسريب إذا أُرسل الملف نفسه (مثل «إرسال كملف» في واتساب/تيليجرام)."],
      ["👁️ العلامات المرئية", "نص مائل، شطرنج، أرقام، نجوم، نقاط، QR، نص مجهري، جيلوشي، بصمة إصبع… تردع التسريب، والمبذورة منها فريدة لكل مستلم ويمكن مطابقتها."],
      ["📄 PDF", "رمز بحث مخفي يفهرسه قوقل + بيانات وصفية + ملف ترخيص مرفق + طبقاتك على كل صفحة. خيار «التسطيح» يمنع حذف العلامات ببرامج تحرير PDF."],
      ["🎬 الفيديو", "بصمة خفية في كل إطار + نص عائم يتنقل في الشاشة. الكشف يجمع عدة إطارات ليقوي الإشارة."],
      ["🔍 الكشف", "ارفع النسخة المسربة بأي شكل؛ البرنامج يجرب كل الطرق ويعطيك اسم صاحب النسخة ونسبة الثقة وتقرير إثبات وبلاغ حذف."],
      ["🔒 الخصوصية", "كل المعالجة داخل جهازك. لا يُرفع أي ملف. السجل والمفتاح في جهازك فقط — خذ نسخة احتياطية."],
      ["⚖️ حدود واقعية", "لا توجد بصمة مستحيلة الإزالة؛ الهدف أن تجعل الإزالة صعبة ومشوهة للعمل، وأن تعرف المصدر. التصوير البعيد جدًا أو المشوش قد يضعف الكشف — استخدم الطبقات الثلاث معًا."],
    ];
    items.forEach(([t, d]) => how.appendChild(h("div", { class: "item" }, h("div", { class: "tx", style: "white-space:normal" }, h("b", {}, t), h("div", { class: "muted", style: "font-size:14px" }, d)))));
  }

  /* ===================== التشغيل ===================== */
  async function init() {
    const st = await ST.settings();
    ctxSt = st;
    // الطبقات المحفوظة أو الافتراضية
    if (st.layers && st.layers.length === 3) S.layers = st.layers.map((l, i) => ({ slot: i, enabled: l.enabled, type: l.type, opts: Object.assign(l.type !== "none" && V.TYPES[l.type] ? V.defaults(l.type) : {}, l.opts) }));
    else setPreset(PRESETS[0]);
    S.out = {};
    // التبويبات
    $$("nav.tabs button").forEach(b => b.onclick = () => go(b.dataset.tab));
    $$("[data-go]").forEach(b => b.onclick = () => go(b.dataset.go));
    $$(".modal").forEach(m => m.addEventListener("click", e => { if (e.target === m || e.target.hasAttribute("data-close")) m.classList.remove("on"); }));
    // حماية
    bindDrop($("#dropP"), $("#fileP"), setProtectFile);
    $("#changeFileP").onclick = () => $("#fileP").click();
    $("#pickRecip").onclick = openPicker;
    $("#addRecip").onclick = () => { openM("#mAdd"); setTimeout(() => $("#aName").focus(), 50); };
    $("#aOk").onclick = addOne;
    $("#addList").onclick = () => openM("#mList");
    $("#lOk").onclick = addList;
    $("#publicCopy").onchange = e => { S.public = e.target.checked; updateGo(); };
    const pr = $("#presets");
    PRESETS.forEach(p => pr.appendChild(h("button", { onclick: () => setPreset(p) }, p.name)));
    $("#pvZoom").onclick = () => { S.zoom = !S.zoom; $("#pvZoom").textContent = S.zoom ? "🔍 ملاءمة" : "🔍 تكبير 100%"; schedulePreview(0); };
    $("#pvCompare").onclick = () => { S.compare = !S.compare; $("#pvCompare").classList.toggle("pri", S.compare); schedulePreview(0); };
    $("#pvRefresh").onclick = () => schedulePreview(0);
    $("#workTitle").oninput = () => schedulePreview(600);
    $("#goBtn").onclick = generate;
    renderChips(); renderLayers(); renderOut(); updateGo();
    // كشف
    bindDrop($("#dropD"), $("#fileD"), f => startDetect(f));
    $("#camBtn").onclick = () => $("#camD").click();
    $("#camD").onchange = () => { const f = $("#camD").files[0]; if (f) startDetect(f, true); $("#camD").value = ""; };
    $("#cReset").onclick = resetCorners;
    $("#cOk").onclick = applyCorners;
    window.addEventListener("resize", () => { if ($("#mCorner").classList.contains("on")) drawCorners(); });
    $("#fragBtn").onclick = fragSearch;
    $("#fragQ").onkeydown = e => { if (e.key === "Enter") fragSearch(); };
    // الإنترنت
    $("#imgUrlBtn").onclick = () => { const u = $("#imgUrl").value.trim(); const b = $("#imgUrlLinks"); b.innerHTML = ""; if (u) W.imageUrlLinks(u).forEach(l => b.appendChild(h("a", { href: l.url, target: "_blank", rel: "noopener noreferrer" }, l.label))); };
    $("#fetchBtn").onclick = fetchCheck;
    $("#tdBtn").onclick = makeTakedown;
    $("#tdCopy").onclick = () => copy($("#tdOut").value);
    // السجل
    $$("#regTabs button").forEach(b => b.onclick = () => { regTab = b.dataset.r; $$("#regTabs button").forEach(x => x.classList.toggle("on", x === b)); renderRegistry(); });
    let rq; $("#regQ").oninput = () => { clearTimeout(rq); rq = setTimeout(renderRegistry, 200); };
    $("#exportBtn").onclick = exportBackup;
    $("#monBtn").onclick = exportMonitor;
    $("#importBtn").onclick = () => $("#importFile").click();
    $("#importFile").onchange = () => { const f = $("#importFile").files[0]; if (f) importBackup(f); $("#importFile").value = ""; };
    // الإعدادات
    $("#stSave").onclick = async () => { await ST.saveSettings({ owner: $("#stOwner").value.trim(), email: $("#stEmail").value.trim(), site: $("#stSite").value.trim(), copyright: $("#stCopy").value.trim() }); toast("تم الحفظ ✓"); };
    $("#keyShow").onclick = async () => { $("#keyBox").textContent = (await ST.settings()).key; };
    $("#keyCopy").onclick = async () => copy((await ST.settings()).key);
    $("#keySet").onclick = async () => {
      const k = prompt("الصق المفتاح السري (مثل BSK-XXXX-…). المفتاح الحالي سيبقى للكشف فقط:");
      if (!k || !/^BSK-[A-Z0-9-]{8,}$/.test(k.trim())) { if (k) toast("صيغة المفتاح غير صحيحة"); return; }
      const cur = await ST.settings();
      const extra = new Set(cur.extraKeys || []); extra.add(cur.key); extra.delete(k.trim());
      await ST.saveSettings({ key: k.trim(), extraKeys: Array.from(extra) });
      toast("تم تغيير المفتاح ✓"); renderSettings();
    };
    $("#dlHtml").onclick = async () => {
      try { const r = await fetch(location.href.split("#")[0], { cache: "reload" }); download(await r.blob(), "basma.html"); }
      catch (e) { toast("افتح البرنامج من الرابط لتحميله، أو استخدم «حفظ الصفحة» في المتصفح"); }
    };
    $("#wipeBtn").onclick = () => {
      if (!confirm("سيُحذف السجل والمفتاح السري من هذا الجهاز نهائيًا. خذ نسخة احتياطية أولًا! متأكد؟")) return;
      indexedDB.deleteDatabase("basma"); setTimeout(() => location.reload(), 400);
    };
    // أول تشغيل
    if (!st.owner && !st.welcomed) {
      openM("#mWelcome");
      $("#wOk").onclick = async () => { await ST.saveSettings({ owner: $("#wOwner").value.trim(), welcomed: true }); closeM("#mWelcome"); toast("أهلًا " + ($("#wOwner").value.trim() || "") + " 👋"); };
    }
    // التثبيت كتطبيق
    let deferred = null;
    window.addEventListener("beforeinstallprompt", e => { e.preventDefault(); deferred = e; $("#installBtn").hidden = false; });
    $("#installBtn").onclick = async () => { if (!deferred) return; deferred.prompt(); await deferred.userChoice; deferred = null; $("#installBtn").hidden = true; };
    if ("serviceWorker" in navigator && /^https?:$/.test(location.protocol)) navigator.serviceWorker.register("sw.js").catch(() => {});
    const tab = (location.hash || "").slice(1);
    if (["protect", "detect", "web", "registry", "settings"].includes(tab)) go(tab);
    // مشاركة ملف للتطبيق (Web Share Target) مستقبلًا
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  }

  B.ui = { init, S, go, startDetect, setProtectFile };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})(globalThis.Basma = globalThis.Basma || {});
