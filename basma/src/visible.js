/* بصمة — الأنماط المرئية وشبه المرئية: كل نمط يُرسم على طبقة شفافة بحجم الصفحة.
   الأنماط «المميِّزة» تُولَّد بمولد عشوائي مبذور بمعرف المستلم، فيصير شكلها بصمة فريدة له. */
(function (B) {
  "use strict";
  const C = B.core;
  const FONT = '"Cairo", "Segoe UI", Tahoma, "Noto Naskh Arabic", Arial, sans-serif';
  const AR = /[؀-ۿ]/;

  function fill(tpl, v) {
    return String(tpl || "").replace(/\{(\w+)\}/g, (m, k) => (v[k] != null && v[k] !== "" ? v[k] : "")).replace(/\s*•\s*(?=•|$)/g, "").replace(/^\s*•\s*/, "").replace(/\s{2,}/g, " ").trim();
  }
  // نص للرسم: عزل المقاطع اللاتينية/الرقمية (مثل 0054-B195 والتواريخ) حتى لا تنقلب داخل النص العربي
  function label(tpl, v) {
    const s = fill(tpl, v);
    return AR.test(s) ? s.replace(/[A-Za-z0-9][A-Za-z0-9\-\/:.@_+]*[A-Za-z0-9]/g, m => "\u2066" + m + "\u2069") : s;
  }
  function setFont(ctx, px, weight, text) {
    ctx.font = `${weight || 700} ${Math.max(1, px).toFixed(1)}px ${FONT}`;
    ctx.direction = AR.test(text || "") ? "rtl" : "ltr";
  }
  function star(ctx, x, y, r, n, inner, rot) {
    ctx.beginPath();
    for (let i = 0; i < n * 2; i++) {
      const rr = i % 2 ? r * inner : r, a = rot + i * Math.PI / n - Math.PI / 2;
      i ? ctx.lineTo(x + rr * Math.cos(a), y + rr * Math.sin(a)) : ctx.moveTo(x + rr * Math.cos(a), y + rr * Math.sin(a));
    }
    ctx.closePath();
  }
  // نجمة إسلامية ثمانية: مربعان متداخلان
  function star8(ctx, x, y, r, rot) {
    ctx.beginPath();
    for (let k = 0; k < 2; k++) {
      for (let i = 0; i < 4; i++) {
        const a = rot + k * Math.PI / 4 + i * Math.PI / 2;
        i ? ctx.lineTo(x + r * Math.cos(a), y + r * Math.sin(a)) : ctx.moveTo(x + r * Math.cos(a), y + r * Math.sin(a));
      }
      ctx.closePath();
    }
  }

  /* ---------- تعريف الأنماط وخياراتها ---------- */
  const O = {
    opacity: (d) => ({ k: "opacity", label: "الوضوح", type: "range", min: 0.02, max: 1, step: 0.01, def: d }),
    color: (d) => ({ k: "color", label: "اللون", type: "color", def: d || "#1b1b1b" }),
    size: (d, min, max, label) => ({ k: "size", label: label || "الحجم", type: "range", min: min || 5, max: max || 200, step: 1, def: d }),
    density: (d) => ({ k: "density", label: "الكثافة", type: "range", min: 5, max: 400, step: 1, def: d }),
    angle: (d) => ({ k: "angle", label: "الزاوية", type: "range", min: -90, max: 90, step: 1, def: d }),
    text: (d, label) => ({ k: "text", label: label || "النص", type: "text", def: d, hint: "متغيرات: {name} {email} {phone} {id} {date} {owner} {title} {note}" }),
    blend: () => ({ k: "blend", label: "طريقة الدمج", type: "select", def: "source-over", options: [["source-over", "عادي"], ["multiply", "مضاعفة (تغميق)"], ["overlay", "تراكب"], ["difference", "فرق"], ["screen", "تفتيح"]] }),
  };

  const TYPES = {
    /* ===== خفية ===== */
    robust: {
      name: "بصمة خفية مقاومة", group: "hidden", icon: "🛡️",
      desc: "غير مرئية، تتحمل الضغط وتغيير الحجم والقص ولقطة الشاشة وتصوير الشاشة بالجوال. تكشف هوية المستلم.",
      opts: [
        { k: "strength", label: "القوة", type: "range", min: 1, max: 10, step: 0.5, def: 4, hint: "3 = خفية جدًا · 4 متوازنة · 6+ لتحمل التصوير بالجوال" },
        { k: "cell", label: "حجم الحبيبة", type: "select", def: "auto", options: [["auto", "تلقائي"], ["2", "2 بكسل"], ["3", "3"], ["4", "4"], ["6", "6"], ["8", "8"], ["12", "12"]] },
      ],
    },
    lsb: {
      name: "بصمة خفية دقيقة", group: "hidden", icon: "🔬",
      desc: "تخبئ بيانات كاملة (الاسم والبريد والتاريخ) داخل بكسلات الصورة. تبقى إذا أُرسل الملف كما هو (PNG أو «إرسال كملف»)، وتزول مع إعادة الضغط.",
      opts: [],
    },
    yellow: {
      name: "نقاط صفراء (طريقة الطابعات)", group: "hidden", icon: "🟡", seeded: true,
      desc: "شبكة نقاط صفراء دقيقة شبه مخفية — مثل نقاط التتبع في الطابعات — مرتبة بنمط فريد لكل مستلم.",
      opts: [O.size(14, 6, 40, "المسافة"), { k: "dot", label: "حجم النقطة", type: "range", min: 0.5, max: 4, step: 0.1, def: 1.3 }, O.opacity(0.55), O.color("#ffd400")],
    },
    /* ===== مرئية ===== */
    text: {
      name: "نص متكرر مائل", group: "visible", icon: "🔤",
      desc: "اسم المستلم ومعرفه يتكرر على كامل الصفحة مثل مواقع الصور الاحترافية.",
      opts: [O.text("{name} • {id}"), O.size(26, 6, 120), O.angle(-30), O.opacity(0.16), O.color("#202020"),
        { k: "gap", label: "التباعد", type: "range", min: 1, max: 8, step: 0.1, def: 2.6 },
        { k: "outline", label: "حدود بيضاء", type: "check", def: true }, O.blend()],
    },
    chess: {
      name: "شطرنج", group: "visible", icon: "♟️", seeded: true,
      desc: "مربعات شطرنج خفيفة، وفي بعضها علامات صغيرة مرتبة بنمط فريد لكل مستلم.",
      opts: [O.size(36, 8, 160, "حجم المربع"), O.opacity(0.07), O.color("#000000"),
        { k: "diamond", label: "معيّن (مائل 45°)", type: "check", def: false },
        { k: "coded", label: "علامات مميِّزة للمستلم", type: "check", def: true }, O.blend()],
    },
    numbers: {
      name: "أرقام عشوائية", group: "visible", icon: "🔢", seeded: true,
      desc: "أرقام متناثرة فريدة لكل مستلم. إذا تسرب ملف اكتب أي رقم تشوفه في «كشف» ويطلع لك صاحبه.",
      opts: [O.density(70), O.size(18, 6, 80), O.opacity(0.22), O.color("#303030"),
        { k: "digits", label: "عدد الخانات", type: "range", min: 3, max: 8, step: 1, def: 5 },
        { k: "rotate", label: "تدوير عشوائي", type: "check", def: true },
        { k: "withId", label: "إدراج المعرف بينها", type: "check", def: true }],
    },
    stars: {
      name: "نجوم", group: "visible", icon: "✦", seeded: true,
      desc: "نجوم متناثرة (خماسية، ثمانية إسلامية، لمعات) بتوزيع فريد لكل مستلم.",
      opts: [{ k: "shape", label: "الشكل", type: "select", def: "mix", options: [["mix", "منوّع"], ["5", "خماسية"], ["8", "ثمانية إسلامية"], ["4", "لمعة"], ["6", "سداسية"]] },
        O.density(45), O.size(16, 4, 80), O.opacity(0.18), O.color("#1d3d6b"),
        { k: "outline", label: "مفرّغة", type: "check", def: false }, O.blend()],
    },
    dots: {
      name: "نقاط", group: "visible", icon: "⠿", seeded: true,
      desc: "نقاط عشوائية أو شبكة نصف-ظل، مواضعها فريدة لكل مستلم.",
      opts: [{ k: "mode", label: "النوع", type: "select", def: "random", options: [["random", "عشوائية"], ["halftone", "شبكة نصف-ظل"], ["constellation", "كوكبة متصلة"]] },
        O.density(160), { k: "radius", label: "نصف القطر", type: "range", min: 0.5, max: 12, step: 0.5, def: 2.5 }, O.opacity(0.2), O.color("#000000"), O.blend()],
    },
    qr: {
      name: "رمز QR", group: "visible", icon: "▣",
      desc: "رمز QR يحمل رمز البصمة؛ يقرؤه البرنامج حتى من صورة مصورة بالجوال.",
      opts: [{ k: "place", label: "المكان", type: "select", def: "corners", options: [["corners", "الزوايا"], ["bcorners", "الزاويتان السفليتان"], ["tile", "متكرر"], ["center", "الوسط"], ["bottom", "أسفل الوسط"], ["br", "أسفل يمين"]] },
        O.size(4, 1, 20, "حجم الوحدة"), O.opacity(0.55),
        { k: "bg", label: "خلفية بيضاء", type: "check", def: true },
        { k: "payload", label: "المحتوى", type: "select", def: "token", options: [["token", "رمز البصمة"], ["url", "رابط تحقق + الرمز"], ["text", "النص أدناه"]] },
        { k: "url", label: "رابط التحقق", type: "text", def: "" }, O.text("{id} {name}", "نص QR (عند اختيار النص)")],
    },
    microtext: {
      name: "نص مجهري", group: "visible", icon: "〰️",
      desc: "خطوط تبدو عادية لكنها عند التكبير نص صغير جدًا يحمل الاسم والمعرف — مثل العملات الورقية.",
      opts: [O.text("{id} {name} {date} "), O.size(5, 2, 14, "حجم الخط"), { k: "gap", label: "المسافة بين الأسطر", type: "range", min: 10, max: 300, step: 1, def: 70 },
        { k: "wave", label: "متموّج", type: "check", def: true }, O.opacity(0.35), O.color("#3a2a10")],
    },
    guilloche: {
      name: "جيلوشي (زخرفة العملات)", group: "visible", icon: "🌀", seeded: true,
      desc: "خطوط متشابكة مثل العملات والشيكات، معاملاتها مشتقة من معرف المستلم.",
      opts: [{ k: "style", label: "الشكل", type: "select", def: "rosette", options: [["rosette", "وردة"], ["waves", "أمواج"], ["band", "شريط"]] },
        { k: "lines", label: "عدد الخطوط", type: "range", min: 6, max: 80, step: 1, def: 28 }, O.size(320, 60, 900), O.opacity(0.14), O.color("#14532d"),
        { k: "lw", label: "سماكة الخط", type: "range", min: 0.3, max: 4, step: 0.1, def: 0.9 }],
    },
    lines: {
      name: "خطوط وشبكة", group: "visible", icon: "▦", seeded: true,
      desc: "خطوط مائلة أو شبكة، مع انحرافات دقيقة فريدة لكل مستلم.",
      opts: [{ k: "style", label: "النوع", type: "select", def: "diagonal", options: [["diagonal", "مائلة"], ["grid", "شبكة"], ["cross", "متقاطعة"], ["wave", "متموجة"]] },
        O.size(40, 6, 200, "المسافة"), { k: "lw", label: "السماكة", type: "range", min: 0.3, max: 6, step: 0.1, def: 1 }, O.opacity(0.08), O.color("#000000")],
    },
    honeycomb: {
      name: "خلايا سداسية", group: "visible", icon: "⬡", seeded: true,
      desc: "شبكة خلايا نحل، وبعض الخلايا مظللة بنمط فريد للمستلم.",
      opts: [O.size(30, 8, 120), { k: "lw", label: "السماكة", type: "range", min: 0.3, max: 5, step: 0.1, def: 1 }, O.opacity(0.1), O.color("#5b3a00"),
        { k: "coded", label: "تظليل مميِّز", type: "check", def: true }],
    },
    geometric: {
      name: "زخرفة إسلامية هندسية", group: "visible", icon: "۞",
      desc: "نمط هندسي بنجوم ثمانية متشابكة.",
      opts: [O.size(70, 20, 300), { k: "lw", label: "السماكة", type: "range", min: 0.3, max: 5, step: 0.1, def: 1.2 }, O.opacity(0.1), O.color("#0f4c5c")],
    },
    fingerprint: {
      name: "بصمة إصبع", group: "visible", icon: "🫆", seeded: true,
      desc: "رسم بصمة إصبع فريدة لكل مستلم (خطوطها تتولد من معرفه).",
      opts: [{ k: "place", label: "المكان", type: "select", def: "br", options: [["br", "أسفل يمين"], ["bl", "أسفل يسار"], ["tr", "أعلى يمين"], ["center", "الوسط"], ["tile", "متكرر"]] },
        O.size(160, 40, 600), O.opacity(0.3), O.color("#5a1e1e")],
    },
    stamp: {
      name: "ختم ترخيص وإطار", group: "visible", icon: "🏷️",
      desc: "ختم واضح «مرخّص لـ…» في زاوية الصفحة مع إطار اختياري.",
      opts: [O.text("نسخة مرخّصة لـ {name} • {id} • {date}"), { k: "place", label: "المكان", type: "select", def: "bottom", options: [["bottom", "أسفل الوسط"], ["br", "أسفل يمين"], ["bl", "أسفل يسار"], ["top", "أعلى الوسط"], ["tr", "أعلى يمين"]] },
        O.size(20, 6, 60), O.opacity(0.75), O.color("#7a1010"), { k: "frame", label: "إطار حول الصفحة", type: "check", def: false }, { k: "bg", label: "خلفية", type: "check", def: true }],
    },
    logo: {
      name: "شعار / صورة", group: "visible", icon: "🖼️",
      desc: "ارفع شعارك ليظهر في الوسط أو متكررًا.",
      opts: [{ k: "image", label: "ملف الشعار", type: "image", def: "" }, { k: "place", label: "المكان", type: "select", def: "center", options: [["center", "الوسط"], ["tile", "متكرر"], ["br", "أسفل يمين"], ["tl", "أعلى يسار"]] },
        O.size(300, 30, 1000), O.opacity(0.15), O.angle(0), O.blend()],
    },
    floating: {
      name: "نص عائم متحرك (فيديو)", group: "visible", icon: "🎞️", video: true, seeded: true,
      desc: "للفيديو: الاسم والمعرف يظهر في مكان مختلف كل عدة ثوانٍ (مثل نسخ المراجعة في الأفلام). في الصور يظهر في مكان واحد.",
      opts: [O.text("{name} • {id}"), O.size(22, 6, 80), O.opacity(0.35), O.color("#ffffff"), { k: "interval", label: "كل (ثانية)", type: "range", min: 1, max: 20, step: 1, def: 5 },
        { k: "shadow", label: "ظل", type: "check", def: true }],
    },
  };

  function defaults(type) {
    const o = {};
    for (const d of TYPES[type].opts) o[d.k] = d.def;
    return o;
  }

  /* ---------- الرسامون ---------- */
  const R = {};

  R.text = (ctx, W, H, o, v, rng, u) => {
    const s = label(o.text, v) || v.id || "";
    const px = o.size * u;
    setFont(ctx, px, 700, s);
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    const tw = ctx.measureText(s).width + px * 2.2, th = px * o.gap;
    const Rr = Math.hypot(W, H) / 2 + tw;
    ctx.save(); ctx.translate(W / 2, H / 2); ctx.rotate(o.angle * Math.PI / 180);
    ctx.fillStyle = o.color;
    if (o.outline) { ctx.strokeStyle = "rgba(255,255,255,0.9)"; ctx.lineWidth = Math.max(1, px / 9); ctx.lineJoin = "round"; }
    let row = 0;
    for (let y = -Rr; y <= Rr; y += th, row++) {
      const off = (row % 2) * tw / 2;
      for (let x = -Rr - off; x <= Rr; x += tw) {
        if (o.outline) ctx.strokeText(s, x, y);
        ctx.fillText(s, x, y);
      }
    }
    ctx.restore();
  };

  R.chess = (ctx, W, H, o, v, rng, u) => {
    const sq = Math.max(3, o.size * u);
    ctx.save();
    let x0 = 0, y0 = 0, x1 = W, y1 = H;
    if (o.diamond) { ctx.translate(W / 2, H / 2); ctx.rotate(Math.PI / 4); const r = Math.hypot(W, H) / 2; x0 = y0 = -r; x1 = y1 = r; }
    ctx.fillStyle = o.color;
    const marks = [];
    for (let j = 0, y = y0; y < y1; y += sq, j++) for (let i = 0, x = x0; x < x1; x += sq, i++) {
      if ((i + j) % 2 === 0) ctx.fillRect(x, y, sq, sq);
      else if (o.coded && rng() < 0.22) marks.push([x, y]);
    }
    if (o.coded) {
      // علامات داخل المربعات الفاتحة (فريدة للمستلم)
      for (const [x, y] of marks) {
        const k = rng();
        if (k < 0.5) { ctx.beginPath(); ctx.arc(x + sq / 2, y + sq / 2, sq * 0.14, 0, 7); ctx.fill(); }
        else if (k < 0.8) ctx.fillRect(x + sq * 0.36, y + sq * 0.36, sq * 0.28, sq * 0.28);
        else { star(ctx, x + sq / 2, y + sq / 2, sq * 0.22, 4, 0.4, 0); ctx.fill(); }
      }
    }
    ctx.restore();
  };

  R.numbers = (ctx, W, H, o, v, rng, u, out) => {
    const area = (W * H) / (u * u * 1e6);
    const n = Math.round(o.density * area);
    ctx.fillStyle = o.color; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    const list = [];
    const idDigits = String(v.idNum != null ? v.idNum : "").replace(/\D/g, "");
    for (let i = 0; i < n; i++) {
      let s = "";
      if (o.withId && i % 9 === 4 && v.id) s = v.id;
      else for (let d = 0; d < o.digits; d++) s += Math.floor(rng() * 10);
      const px = o.size * u * (0.7 + rng() * 0.7);
      setFont(ctx, px, rng() < 0.5 ? 400 : 700, s);
      const x = rng() * W, y = rng() * H, a = o.rotate ? (rng() - 0.5) * 1.4 : 0;
      ctx.save(); ctx.translate(x, y); ctx.rotate(a); ctx.fillText(s, 0, 0); ctx.restore();
      list.push(s);
    }
    if (out) out.numbers = list.slice(0, 400);
    void idDigits;
  };

  R.stars = (ctx, W, H, o, v, rng, u) => {
    const area = (W * H) / (u * u * 1e6), n = Math.round(o.density * area);
    ctx.fillStyle = o.color; ctx.strokeStyle = o.color; ctx.lineWidth = Math.max(0.6, u * 1.2);
    for (let i = 0; i < n; i++) {
      const x = rng() * W, y = rng() * H, r = o.size * u * (0.45 + rng() * 0.9), rot = rng() * Math.PI;
      let sh = o.shape;
      if (sh === "mix") sh = ["5", "8", "4", "6"][Math.floor(rng() * 4)];
      if (sh === "8") star8(ctx, x, y, r, rot);
      else if (sh === "4") star(ctx, x, y, r, 4, 0.28, rot);
      else if (sh === "6") star(ctx, x, y, r, 6, 0.55, rot);
      else star(ctx, x, y, r, 5, 0.45, rot);
      o.outline ? ctx.stroke() : ctx.fill();
    }
  };

  R.dots = (ctx, W, H, o, v, rng, u) => {
    ctx.fillStyle = o.color; ctx.strokeStyle = o.color;
    const rad = Math.max(0.4, o.radius * u);
    if (o.mode === "halftone") {
      const step = Math.max(3, 1000 * u / Math.sqrt(o.density * 4));
      for (let j = 0, y = step / 2; y < H; y += step, j++) for (let x = step / 2 + (j % 2) * step / 2; x < W; x += step) {
        const k = 0.45 + rng() * 0.9;
        ctx.beginPath(); ctx.arc(x, y, rad * k, 0, 7); ctx.fill();
      }
      return;
    }
    const area = (W * H) / (u * u * 1e6), n = Math.round(o.density * area * 2);
    const pts = [];
    for (let i = 0; i < n; i++) {
      const x = rng() * W, y = rng() * H, r = rad * (0.5 + rng());
      pts.push([x, y]);
      ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
    }
    if (o.mode === "constellation") {
      ctx.lineWidth = Math.max(0.5, u * 0.7);
      const maxD = 1000 * u / Math.sqrt(o.density) * 1.1;
      for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < Math.min(pts.length, i + 40); j++) {
        const d = Math.hypot(pts[i][0] - pts[j][0], pts[i][1] - pts[j][1]);
        if (d < maxD && rng() < 0.6) { ctx.beginPath(); ctx.moveTo(pts[i][0], pts[i][1]); ctx.lineTo(pts[j][0], pts[j][1]); ctx.stroke(); }
      }
    }
  };

  // نقاط صفراء: مصفوفة 8×8 لكل كتلة؛ ثلاث نقاط توجيه ثابتة والبقية بتات المعرف + CRC
  R.yellow = (ctx, W, H, o, v, rng, u) => {
    const pitch = Math.max(3, o.size * u), dot = Math.max(0.5, o.dot * Math.max(1, u * 1.2));
    const id = v.idNum >>> 0, crc = C.crc16(C.idToBytes(id));
    const bits = [];
    for (let i = 0; i < 32; i++) bits.push((id >>> (31 - i)) & 1);
    for (let i = 0; i < 16; i++) bits.push((crc >>> (15 - i)) & 1);
    ctx.fillStyle = o.color;
    const block = pitch * 10;
    for (let by = 0; by < H; by += block) for (let bx = 0; bx < W; bx += block) {
      let k = 0;
      for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
        const marker = (r === 0 && c === 0) || (r === 0 && c === 7) || (r === 7 && c === 0);
        let on = marker;
        if (!marker) { on = k < bits.length ? bits[k] : (k & 1); k++; }
        if (on) ctx.fillRect(bx + c * pitch, by + r * pitch, dot, dot);
      }
    }
  };

  R.qr = (ctx, W, H, o, v, rng, u, out) => {
    if (typeof qrcode !== "function") return;
    let data = "BSM:" + (v.token || v.id);
    if (o.payload === "url" && o.url) data = o.url + (o.url.includes("?") ? "&" : "?") + "c=" + (v.token || v.id);
    else if (o.payload === "text") data = fill(o.text, v) || data;
    const q = qrcode(0, "M");
    q.stringToBytes = qrcode.stringToBytesFuncs["UTF-8"];
    q.addData(data, "Byte"); q.make();
    const n = q.getModuleCount(), m = Math.max(1.5, o.size * u), side = (n + 4) * m;
    const drawAt = (x, y) => {
      if (o.bg) { ctx.fillStyle = "#ffffff"; ctx.fillRect(x, y, side, side); }
      ctx.fillStyle = "#000000";
      for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) ctx.fillRect(x + (c + 2) * m, y + (r + 2) * m, Math.ceil(m), Math.ceil(m));
    };
    const pad = Math.max(4, 14 * u);
    if (o.place === "tile") {
      const step = side * 3.2;
      for (let j = 0, y = pad; y < H - side / 2; y += step, j++) for (let x = pad + (j % 2) * step / 2; x < W - side / 2; x += step) drawAt(x, y);
    } else if (o.place === "center") drawAt((W - side) / 2, (H - side) / 2);
    else if (o.place === "bottom") drawAt((W - side) / 2, H - side - pad);
    else if (o.place === "br") drawAt(W - side - pad, H - side - pad);
    else if (o.place === "bcorners") { drawAt(pad, H - side - pad); drawAt(W - side - pad, H - side - pad); }
    else { drawAt(pad, pad); drawAt(W - side - pad, pad); drawAt(pad, H - side - pad); drawAt(W - side - pad, H - side - pad); }
    if (out) out.qr = data;
  };

  R.microtext = (ctx, W, H, o, v, rng, u) => {
    const s = label(o.text, v) + "  ";
    const px = Math.max(2, o.size * u);
    setFont(ctx, px, 700, s);
    ctx.fillStyle = o.color; ctx.textBaseline = "middle"; ctx.textAlign = "left";
    const gap = Math.max(px * 2, o.gap * u);
    const unitW = ctx.measureText(s).width;
    if (!o.wave) {
      const line = s.repeat(Math.ceil(W / unitW) + 2);
      for (let y = gap / 2, i = 0; y < H; y += gap, i++) ctx.fillText(line, -((i * 37) % unitW), y);
      return;
    }
    // متموج: تجزئة السطر لمقاطع قصيرة تتبع منحنى جيبيًا
    const chars = Array.from(s);
    const widths = chars.map(c => ctx.measureText(c).width);
    const amp = gap * 0.22, wl = 260 * u;
    for (let y = gap / 2, i = 0; y < H + amp; y += gap, i++) {
      let x = -((i * 37) % unitW), k = 0;
      const ph = i * 0.9;
      while (x < W) {
        const c = chars[k % chars.length], cw = widths[k % chars.length];
        const yy = y + amp * Math.sin(x / wl * Math.PI * 2 + ph), slope = amp * Math.cos(x / wl * Math.PI * 2 + ph) * Math.PI * 2 / wl;
        ctx.save(); ctx.translate(x, yy); ctx.rotate(Math.atan(slope)); ctx.fillText(c, 0, 0); ctx.restore();
        x += cw; k++;
      }
    }
  };

  R.guilloche = (ctx, W, H, o, v, rng, u) => {
    ctx.strokeStyle = o.color; ctx.lineWidth = Math.max(0.4, o.lw * u);
    const p1 = 3 + Math.floor(rng() * 5), p2 = 7 + Math.floor(rng() * 9), ph = rng() * 6.28, k = 0.25 + rng() * 0.35;
    const Rr = o.size * u;
    if (o.style === "rosette") {
      const cx = W / 2, cy = H / 2;
      const reps = Math.max(1, Math.round(Math.max(W, H) / (Rr * 2.4)));
      const centers = reps <= 1 ? [[cx, cy]] : [];
      if (reps > 1) for (let j = 0; j < reps; j++) for (let i = 0; i < reps; i++) centers.push([(i + 0.5) * W / reps, (j + 0.5) * H / reps]);
      for (const [x0, y0] of centers) for (let l = 0; l < o.lines; l++) {
        const off = l * 2 * Math.PI / o.lines;
        ctx.beginPath();
        for (let t = 0; t <= 2 * Math.PI + 0.001; t += Math.PI / 360) {
          const r = Rr * (1 - k + k * Math.cos(p1 * t + ph)) * (0.85 + 0.15 * Math.sin(p2 * t + off));
          const x = x0 + r * Math.cos(t + off), y = y0 + r * Math.sin(t + off);
          t ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
        }
        ctx.stroke();
      }
    } else {
      // شريط واحد أسفل الصفحة أو أشرطة متكررة على كامل الارتفاع
      const bandH = Rr * 0.6;
      const bands = o.style === "band" ? [H - bandH - 20 * u] : Array.from({ length: Math.ceil(H / (bandH * 1.15)) }, (_, i) => i * bandH * 1.15);
      for (const y0 of bands) for (let l = 0; l < o.lines; l++) {
        const off = l * 2 * Math.PI / o.lines;
        ctx.beginPath();
        for (let x = 0; x <= W; x += 2) {
          const t = x / (Rr * 0.5);
          const y = y0 + bandH / 2 + (bandH * 0.42) * Math.sin(t + off) * Math.cos(t * p1 / p2 + ph + off * 0.5);
          x ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
        }
        ctx.stroke();
      }
    }
  };

  R.lines = (ctx, W, H, o, v, rng, u) => {
    const sp = Math.max(3, o.size * u);
    ctx.strokeStyle = o.color; ctx.lineWidth = Math.max(0.3, o.lw * u);
    const J = () => (rng() - 0.5) * sp * 0.18;
    const diag = (dir) => {
      for (let c = -H; c < W + H; c += sp) {
        const j = J();
        ctx.beginPath();
        if (dir > 0) { ctx.moveTo(c + j, 0); ctx.lineTo(c + H + j, H); } else { ctx.moveTo(c + j, H); ctx.lineTo(c + H + j, 0); }
        ctx.stroke();
      }
    };
    if (o.style === "diagonal") diag(1);
    else if (o.style === "cross") { diag(1); diag(-1); }
    else if (o.style === "grid") {
      for (let x = 0; x < W; x += sp) { const j = J(); ctx.beginPath(); ctx.moveTo(x + j, 0); ctx.lineTo(x + j, H); ctx.stroke(); }
      for (let y = 0; y < H; y += sp) { const j = J(); ctx.beginPath(); ctx.moveTo(0, y + j); ctx.lineTo(W, y + j); ctx.stroke(); }
    } else {
      const amp = sp * 0.3, wl = sp * 3, ph0 = rng() * 6;
      for (let y = 0; y < H + sp; y += sp) {
        ctx.beginPath();
        for (let x = 0; x <= W; x += 3) { const yy = y + amp * Math.sin(x / wl * 6.283 + ph0 + y / sp); x ? ctx.lineTo(x, yy) : ctx.moveTo(x, yy); }
        ctx.stroke();
      }
    }
  };

  R.honeycomb = (ctx, W, H, o, v, rng, u) => {
    const r = Math.max(4, o.size * u), hw = Math.sqrt(3) * r;
    ctx.strokeStyle = o.color; ctx.fillStyle = o.color; ctx.lineWidth = Math.max(0.3, o.lw * u);
    for (let j = 0, y = 0; y < H + r * 2; y += r * 1.5, j++) for (let x = (j % 2) * hw / 2; x < W + hw; x += hw) {
      ctx.beginPath();
      for (let k = 0; k < 6; k++) { const a = Math.PI / 6 + k * Math.PI / 3; k ? ctx.lineTo(x + r * Math.cos(a), y + r * Math.sin(a)) : ctx.moveTo(x + r * Math.cos(a), y + r * Math.sin(a)); }
      ctx.closePath(); ctx.stroke();
      if (o.coded && rng() < 0.08) { ctx.save(); ctx.globalAlpha = 0.45; ctx.fill(); ctx.restore(); }
    }
  };

  R.geometric = (ctx, W, H, o, v, rng, u) => {
    const s = Math.max(10, o.size * u);
    ctx.strokeStyle = o.color; ctx.lineWidth = Math.max(0.3, o.lw * u);
    for (let y = 0; y < H + s; y += s) for (let x = 0; x < W + s; x += s) {
      star8(ctx, x, y, s * 0.42, Math.PI / 8); ctx.stroke();
      // روابط بين النجوم
      ctx.beginPath(); star(ctx, x + s / 2, y + s / 2, s * 0.2, 4, 0.5, Math.PI / 4); ctx.stroke();
      ctx.beginPath(); ctx.arc(x, y, s * 0.16, 0, 7); ctx.stroke();
    }
  };

  R.fingerprint = (ctx, W, H, o, v, rng, u) => {
    const size = o.size * u;
    const draw = (cx, cy) => {
      const ax = 0.72 + rng() * 0.12, tilt = (rng() - 0.5) * 0.5, n = 22 + Math.floor(rng() * 6);
      const f1 = 2 + Math.floor(rng() * 3), f2 = 5 + Math.floor(rng() * 4), p1 = rng() * 6.28, p2 = rng() * 6.28;
      const loop = rng() < 0.5;
      ctx.strokeStyle = o.color; ctx.lineWidth = Math.max(0.8, size / 80); ctx.lineCap = "round";
      for (let i = 1; i <= n; i++) {
        const rr = (i / n) * size / 2;
        // فتحة (gap) في كل خط تجعل الشكل مثل البصمة الحقيقية
        const gapA = rng() * 6.28, gapW = rng() < 0.35 ? 0.25 + rng() * 0.5 : 0;
        ctx.beginPath();
        let started = false;
        for (let t = 0; t <= 6.29; t += 0.04) {
          const dt = ((t - gapA) % 6.283 + 6.283) % 6.283;
          if (gapW && dt < gapW) { started = false; continue; }
          let r = rr * (1 + 0.06 * Math.sin(f1 * t + p1 + i * 0.3) + 0.03 * Math.sin(f2 * t + p2));
          if (loop && t > 3.6 && t < 5.8) r *= 1 + 0.25 * Math.sin((t - 3.6) / 2.2 * Math.PI) * (1 - i / n);
          const x = r * Math.cos(t), y = r * Math.sin(t) / ax;
          const X = cx + x * Math.cos(tilt) - y * Math.sin(tilt), Y = cy + x * Math.sin(tilt) + y * Math.cos(tilt);
          started ? ctx.lineTo(X, Y) : (ctx.moveTo(X, Y), started = true);
        }
        ctx.stroke();
      }
    };
    const pad = size * 0.65;
    if (o.place === "tile") {
      for (let y = size; y < H; y += size * 1.8) for (let x = size; x < W; x += size * 1.8) draw(x, y);
    } else if (o.place === "center") draw(W / 2, H / 2);
    else if (o.place === "bl") draw(pad, H - pad);
    else if (o.place === "tr") draw(W - pad, pad);
    else draw(W - pad, H - pad);
  };

  R.stamp = (ctx, W, H, o, v, rng, u) => {
    const s = label(o.text, v), px = o.size * u;
    setFont(ctx, px, 700, s);
    ctx.textBaseline = "middle"; ctx.textAlign = "center";
    const tw = Math.min(ctx.measureText(s).width, W * 0.9), bw = tw + px * 1.6, bh = px * 2;
    const m = px * 0.9;
    let x = W / 2, y = H - m - bh / 2;
    if (o.place === "br") x = W - m - bw / 2; else if (o.place === "bl") x = m + bw / 2;
    if (o.place === "top" || o.place === "tr") y = m + bh / 2;
    if (o.place === "tr") x = W - m - bw / 2;
    ctx.save();
    if (o.bg) { ctx.fillStyle = "rgba(255,255,255,0.85)"; roundRect(ctx, x - bw / 2, y - bh / 2, bw, bh, px * 0.4); ctx.fill(); }
    ctx.strokeStyle = o.color; ctx.lineWidth = Math.max(1, px / 10);
    roundRect(ctx, x - bw / 2, y - bh / 2, bw, bh, px * 0.4); ctx.stroke();
    ctx.fillStyle = o.color; ctx.fillText(s, x, y, W * 0.9);
    if (o.frame) {
      const fpx = Math.max(2.5, px * 0.38);
      setFont(ctx, fpx, 700, s);
      const line = (s + "  •  ").repeat(60);
      const fm = fpx * 1.2;
      ctx.textAlign = "left";
      ctx.fillText(line, fm, fm);
      ctx.fillText(line, fm, H - fm);
      ctx.save(); ctx.translate(fm, H - fm); ctx.rotate(-Math.PI / 2); ctx.fillText(line, 0, 0); ctx.restore();
      ctx.save(); ctx.translate(W - fm, fm); ctx.rotate(Math.PI / 2); ctx.fillText(line, 0, 0); ctx.restore();
    }
    ctx.restore();
  };
  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }

  R.logo = (ctx, W, H, o, v, rng, u, out, assets) => {
    const img = assets && assets.logo;
    if (!img) return;
    const s = o.size * u, ar = img.height / img.width, lw = s, lh = s * ar;
    const put = (x, y) => { ctx.save(); ctx.translate(x, y); ctx.rotate((o.angle || 0) * Math.PI / 180); ctx.drawImage(img, -lw / 2, -lh / 2, lw, lh); ctx.restore(); };
    if (o.place === "tile") { for (let j = 0, y = lh; y < H + lh; y += lh * 2.2, j++) for (let x = lw * (0.8 + (j % 2) * 0.6); x < W + lw; x += lw * 1.9) put(x, y); }
    else if (o.place === "br") put(W - lw * 0.7, H - lh * 0.7);
    else if (o.place === "tl") put(lw * 0.7, lh * 0.7);
    else put(W / 2, H / 2);
  };

  R.floating = (ctx, W, H, o, v, rng, u, out, assets, t) => {
    const s = label(o.text, v), px = o.size * u;
    const slot = Math.floor((t || 0) / Math.max(1, o.interval));
    const r = C.rng((v.seed || "") + "|float|" + slot);
    setFont(ctx, px, 700, s);
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    const tw = ctx.measureText(s).width;
    const x = tw / 2 + px + r() * Math.max(1, W - tw - 2 * px), y = px * 1.5 + r() * Math.max(1, H - px * 3);
    if (o.shadow) { ctx.shadowColor = "rgba(0,0,0,0.6)"; ctx.shadowBlur = px / 4; }
    ctx.fillStyle = o.color; ctx.fillText(s, x, y);
    ctx.shadowBlur = 0;
  };

  /**
   * يرسم طبقة مرئية على سياق بحجم W×H
   * layer: {type, opts}, vars: متغيرات المستلم، key: المفتاح السري
   * يعيد معلومات (مثل الأرقام المولدة لحفظها في السجل)
   */
  function drawLayer(ctx, W, H, layer, vars, key, assets, t, index) {
    const T = TYPES[layer.type];
    if (!T || !R[layer.type]) return {};
    const o = Object.assign(defaults(layer.type), layer.opts || {});
    const u = Math.min(W, H) / 1000;
    const seed = (key || "") + "|" + layer.type + "|" + (vars.idNum >>> 0) + "|" + (index || 0);
    const rng = C.rng(seed);
    const info = {};
    const off = makeCanvas(W, H), octx = off.getContext("2d");
    R[layer.type](octx, W, H, o, Object.assign({ seed }, vars), rng, u, info, assets, t);
    ctx.save();
    ctx.globalAlpha = o.opacity != null ? +o.opacity : 1;
    ctx.globalCompositeOperation = o.blend || "source-over";
    ctx.drawImage(off, 0, 0);
    ctx.restore();
    return info;
  }

  function makeCanvas(w, h) {
    if (typeof OffscreenCanvas !== "undefined") { try { return new OffscreenCanvas(w, h); } catch (e) { /* fallthrough */ } }
    const c = document.createElement("canvas"); c.width = w; c.height = h; return c;
  }

  B.visible = { TYPES, defaults, drawLayer, fill, makeCanvas };
})(globalThis.Basma = globalThis.Basma || {});
