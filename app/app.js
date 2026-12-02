/* طبقة تطبيق الجوال: حفظ الملفات ومشاركتها، والعمل بدون إنترنت، وأيقونة التحديثات */
(function () {
  /* ---------- حفظ الملفات ومشاركتها ---------- */
  function isIOS() { return /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1); }
  function anchorSave(blob, name) {
    var url = URL.createObjectURL(blob), a = document.createElement("a");
    a.href = url; a.download = name; a.rel = "noopener"; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 60000);
  }
  async function save(opts) {
    var name = opts.filename || "file", data = opts.data;
    var blob = data instanceof Blob ? data : new Blob([data], { type: "application/octet-stream" });
    var mobile = isIOS() || /Android/i.test(navigator.userAgent);
    if (mobile && navigator.canShare) {
      try {
        var file = new File([blob], name, { type: blob.type || "application/octet-stream" });
        if (navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: name }); return { status: "saved" }; }
      } catch (e) { if (e && e.name === "AbortError") return { status: "cancelled" }; }
    }
    anchorSave(blob, name); return { status: "saved" };
  }
  window.claude = window.claude || {
    use: async function (name) { return name === "downloads" ? { save: save } : null; }
  };

  /* ---------- الرموز الملغاة: يرجع البرنامج تجريبيًا إذا ألغى البائع رمز التفعيل ----------
     القائمة في revoked.json: بصمة SHA-256 لكل رمز ملغى (لا الرمز نفسه).
     تُحفظ آخر قائمة في الجهاز حتى يعمل الإلغاء بدون إنترنت بعد أول قراءة. */
  var LIC_KEY = "school-timetable-product-lic", RV_KEY = "rafeeq-revoked", RV_MSG = "rafeeq-revoked-msg";
  function sha256(str) {
    var K = [0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,
      0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,
      0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,
      0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2];
    var b = unescape(encodeURIComponent(str)), n = b.length, words = [], i;
    for (i = 0; i < n; i++) words[i >> 2] |= (b.charCodeAt(i) & 255) << (24 - (i % 4) * 8);
    words[n >> 2] |= 0x80 << (24 - (n % 4) * 8);
    var len = (((n + 8) >> 6) + 1) * 16; while (words.length < len) words.push(0);
    words[len - 1] = n * 8;
    var H = [0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19], W = new Array(64);
    function r(x, c) { return (x >>> c) | (x << (32 - c)); }
    for (var j = 0; j < len; j += 16) {
      var a = H[0], bb = H[1], c = H[2], d = H[3], e = H[4], f = H[5], g = H[6], h = H[7];
      for (i = 0; i < 64; i++) {
        if (i < 16) W[i] = words[j + i] | 0;
        else W[i] = (r(W[i - 2], 17) ^ r(W[i - 2], 19) ^ (W[i - 2] >>> 10)) + W[i - 7] + (r(W[i - 15], 7) ^ r(W[i - 15], 18) ^ (W[i - 15] >>> 3)) + W[i - 16] | 0;
        var t1 = h + (r(e, 6) ^ r(e, 11) ^ r(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + W[i] | 0;
        var t2 = (r(a, 2) ^ r(a, 13) ^ r(a, 22)) + ((a & bb) ^ (a & c) ^ (bb & c)) | 0;
        h = g; g = f; f = e; e = d + t1 | 0; d = c; c = bb; bb = a; a = t1 + t2 | 0;
      }
      H[0] = H[0] + a | 0; H[1] = H[1] + bb | 0; H[2] = H[2] + c | 0; H[3] = H[3] + d | 0; H[4] = H[4] + e | 0; H[5] = H[5] + f | 0; H[6] = H[6] + g | 0; H[7] = H[7] + h | 0;
    }
    return H.map(function (x) { return ("00000000" + (x >>> 0).toString(16)).slice(-8); }).join("");
  }
  function codeOf(v) { var m = /SCH1\.[A-Za-z0-9+\/]+\.[A-Za-z0-9+\/]+/.exec(String(v || "").replace(/[^A-Za-z0-9+\/.]/g, "")); return m ? m[0] : ""; }
  function rvList() { try { return JSON.parse(localStorage.getItem(RV_KEY)) || []; } catch (e) { return []; } }
  function isRevoked(v, list) { var c = codeOf(v); return !!c && (list || rvList()).indexOf(sha256(c)) !== -1; }
  var lsGet = Storage.prototype.getItem, lsSet = Storage.prototype.setItem, lsDel = Storage.prototype.removeItem;
  function curCode() { try { return lsGet.call(localStorage, LIC_KEY) || ""; } catch (e) { return ""; } }
  function dropLicense() {
    try { lsDel.call(localStorage, LIC_KEY); sessionStorage.setItem(RV_MSG, "1"); } catch (e) {}
  }
  // 1) قبل أن يقرأ البرنامج الرمز: إن كان ملغى في آخر قائمة محفوظة، يُحذف فيفتح البرنامج تجريبيًا
  if (isRevoked(curCode())) dropLicense();
  // 2) منع لصق رمز ملغى من جديد
  Storage.prototype.setItem = function (k, v) {
    if (this === window.localStorage && k === LIC_KEY && isRevoked(v)) {
      try { sessionStorage.setItem(RV_MSG, "1"); } catch (e) {}
      setTimeout(function () { location.reload(); }, 50);
      return;
    }
    return lsSet.apply(this, arguments);
  };
  // 3) قراءة أحدث قائمة من الإنترنت
  function rvFetch() {
    if (navigator.onLine === false || location.protocol === "file:") return;
    fetch("revoked.json", { cache: "no-store" }).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
      if (!j || !Array.isArray(j.revoked)) return;
      var list = j.revoked.filter(function (h) { return /^[0-9a-f]{64}$/.test(h); });
      try { lsSet.call(localStorage, RV_KEY, JSON.stringify(list)); } catch (e) {}
      if (isRevoked(curCode(), list)) { dropLicense(); location.reload(); }
    }).catch(function () {});
  }
  // 4) رسالة للمستخدم بعد الإلغاء
  function rvNotice() {
    var flag = ""; try { flag = sessionStorage.getItem(RV_MSG); sessionStorage.removeItem(RV_MSG); } catch (e) {}
    if (!flag) return;
    var d = document.createElement("div");
    d.setAttribute("role", "alert");
    d.style.cssText = "position:fixed;top:max(12px,env(safe-area-inset-top));left:12px;right:12px;z-index:9003;margin:auto;max-width:520px;background:#fbe9e4;color:#7a2a17;" +
      "border:1px solid #d99c8c;border-radius:16px;padding:14px 16px;font:700 15px/1.7 Tajawal,system-ui,sans-serif;box-shadow:0 12px 30px rgba(0,0,0,.2);text-align:center";
    d.innerHTML = "🔒 رمز التفعيل في هذا الجهاز أُلغي، والبرنامج رجع نسخة تجريبية.<br><span style='font-weight:500'>بياناتك محفوظة كما هي. للتفعيل من جديد تواصل مع البائع.</span>" +
      "<br><button type='button' style='margin-top:8px;border:0;border-radius:999px;background:#7a2a17;color:#fff;padding:7px 22px;font:700 14px Tajawal,system-ui,sans-serif;cursor:pointer'>حسنًا</button>";
    d.querySelector("button").onclick = function () { d.remove(); };
    document.body.appendChild(d);
  }
  window.addEventListener("load", function () { rvNotice(); rvFetch(); });
  document.addEventListener("visibilitychange", function () { if (!document.hidden) rvFetch(); });
  setInterval(rvFetch, 30 * 60 * 1000);

  /* ---------- الاقتراحات: نموذج يفتح الواتساب برسالة مرتّبة ---------- */
  var WA = "966538847359";
  var SG_CSS = "" +
    "#sgBtn{}" +
    "#sgBg{position:fixed;inset:0;z-index:9002;background:rgba(10,16,20,.55);display:none;align-items:flex-end;justify-content:center;padding:16px}" +
    "#sgBg.on{display:flex}" +
    "#sgCard{background:#fffcf4;color:#12403c;border:1px solid #c9a96a;border-radius:22px;width:min(480px,100%);max-height:92%;overflow:auto;padding:20px;" +
    "font-family:Tajawal,system-ui,sans-serif;margin-bottom:max(0px,env(safe-area-inset-bottom));box-shadow:0 20px 50px rgba(0,0,0,.3)}" +
    "#sgCard h2{margin:0 0 4px;font:700 24px Amiri,serif;color:#1f5f47}" +
    "#sgCard .sub{color:#6b6a58;font-size:14px;margin:0 0 12px;line-height:1.7}" +
    "#sgCard .types{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:12px}" +
    "#sgCard .types label{position:relative}" +
    "#sgCard .types input{position:absolute;opacity:0;inset:0;margin:0;cursor:pointer}" +
    "#sgCard .types span{display:block;border:1px solid #e2d6b8;background:#fff;border-radius:999px;padding:7px 14px;font-weight:700;font-size:15px;color:#6b6a58}" +
    "#sgCard .types input:checked+span{background:#1f5f47;border-color:#1f5f47;color:#fff}" +
    "#sgCard .types input:focus-visible+span{outline:3px solid #c9a96a}" +
    "#sgCard textarea,#sgCard input[type=text]{width:100%;box-sizing:border-box;font:inherit;font-size:16px;color:#12403c;background:#fff;border:1px solid #e2d6b8;border-radius:14px;padding:11px 13px}" +
    "#sgCard textarea{min-height:120px;resize:vertical}" +
    "#sgCard .two{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:8px 0 6px}" +
    "#sgCard .err{color:#b8501a;font-weight:700;font-size:14px;min-height:1.4em;margin:4px 0 8px}" +
    "#sgCard .row{display:flex;gap:10px}" +
    "#sgCard .row button{flex:1;border-radius:999px;padding:12px;font:800 16px Tajawal,system-ui,sans-serif;cursor:pointer}" +
    "#sgGo{background:#1f5f47;color:#fff;border:0}#sgNo{background:#fff;color:#12403c;border:1px solid #e2d6b8}" +
    "#sgCard .meta{font-size:12.5px;color:#8a8672;margin-top:10px;text-align:center}" +
    "@media(max-width:420px){#sgCard .two{grid-template-columns:1fr}}";

  function sgText(id) { var e = document.getElementById(id); return e ? e.textContent.replace(/\s+/g, " ").trim() : ""; }
  function sgBuild() {
    if (document.getElementById("sgBg")) return;
    var st = document.createElement("style"); st.textContent = SG_CSS; document.head.appendChild(st);
    var bg = document.createElement("div");
    bg.id = "sgBg"; bg.setAttribute("role", "dialog"); bg.setAttribute("aria-modal", "true"); bg.setAttribute("aria-labelledby", "sgT");
    bg.innerHTML = "<form id='sgCard' novalidate><h2 id='sgT'>💡 اقتراحك</h2>" +
      "<p class='sub'>عندك فكرة تسهّل شغلك، أو لقيت مشكلة؟ اكتبها وتوصلنا على الواتساب.</p>" +
      "<div class='types' role='radiogroup' aria-label='نوع الرسالة'>" +
      ["💡 اقتراح|اقتراح", "🐞 مشكلة|مشكلة", "❓ سؤال|سؤال", "🌟 شكر|شكر"].map(function (x, i) {
        var p = x.split("|"); return "<label><input type='radio' name='sgt' value='" + p[1] + "'" + (i ? "" : " checked") + "><span>" + p[0] + "</span></label>";
      }).join("") + "</div>" +
      "<textarea id='sgTx' aria-label='نص الاقتراح' maxlength='1500' placeholder='اكتب هنا… مثال: أبي زر يرسل جدول الانتظار لكل معلم مرة وحدة'></textarea>" +
      "<div class='two'><input type='text' id='sgNm' placeholder='اسمك (اختياري)' aria-label='اسمك' autocomplete='name'>" +
      "<input type='text' id='sgSc' placeholder='مدرستك (اختياري)' aria-label='مدرستك' autocomplete='organization'></div>" +
      "<p class='err' id='sgErr' role='alert'></p>" +
      "<div class='row'><button type='submit' id='sgGo'>أرسل على الواتساب</button><button type='button' id='sgNo'>إلغاء</button></div>" +
      "<div class='meta' id='sgMeta'></div></form>";
    document.body.appendChild(bg);
    bg.addEventListener("click", function (e) { if (e.target === bg) bg.classList.remove("on"); });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape") bg.classList.remove("on"); });
    document.getElementById("sgNo").onclick = function () { bg.classList.remove("on"); };
    document.getElementById("sgCard").addEventListener("submit", function (e) {
      e.preventDefault();
      var t = (bg.querySelector("input[name=sgt]:checked") || {}).value || "اقتراح";
      var tx = document.getElementById("sgTx").value.trim(), err = document.getElementById("sgErr");
      if (tx.length < 3) { err.textContent = "اكتب اقتراحك أول 🙏"; document.getElementById("sgTx").focus(); return; }
      if (navigator.onLine === false) { err.textContent = "الإرسال يحتاج إنترنت. اقتراحك محفوظ هنا، أرسله لما يرجع النت."; return; }
      err.textContent = "";
      var nm = document.getElementById("sgNm").value.trim(), sc = document.getElementById("sgSc").value.trim();
      var msg = "*" + t + " · الجدول المدرسي (رفيق مدرستي)*\n\n" + tx +
        (nm ? "\n\n👤 " + nm : "") + (sc ? "\n🏫 " + sc : "") + "\n\n— من البرنامج · " + (sgText("verBadge") || "");
      window.open("https://wa.me/" + WA + "?text=" + encodeURIComponent(msg), "_blank", "noopener");
      bg.classList.remove("on"); document.getElementById("sgTx").value = "";
    });
  }
  function sgOpen() {
    sgBuild();
    var bg = document.getElementById("sgBg"); bg.classList.add("on");
    var school = sgText("schoolName"), sc = document.getElementById("sgSc");
    if (!sc.value && school && !/تجريبية/.test(school)) sc.value = school;
    document.getElementById("sgMeta").textContent = "يُرفق مع رسالتك رقم الإصدار: " + (sgText("verBadge") || "—");
    document.getElementById("sgErr").textContent = "";
    setTimeout(function () { document.getElementById("sgTx").focus(); }, 50);
  }
  function sgButton() {
    var bar = document.querySelector(".tools-in"); if (!bar || document.getElementById("sgBtn")) return;
    var b = document.createElement("button");
    b.type = "button"; b.id = "sgBtn"; b.className = "btn"; b.textContent = "💡 اقتراح";
    b.onclick = sgOpen; bar.appendChild(b);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", sgButton); else sgButton();

  if (!("serviceWorker" in navigator) || location.protocol === "file:") return;

  /* ---------- أيقونة التحديثات ---------- */
  var CSS = "" +
    "#upFab{position:fixed;left:16px;bottom:max(16px,env(safe-area-inset-bottom));z-index:9000;display:none;align-items:center;gap:8px;" +
    "background:#1f5f47;color:#fff;border:2px solid #c9a96a;border-radius:999px;padding:10px 18px 10px 14px;font:700 16px Tajawal,system-ui,sans-serif;" +
    "box-shadow:0 10px 26px rgba(0,0,0,.3);cursor:pointer}" +
    "#upFab.on{display:flex;animation:upIn .35s ease-out}" +
    "#upFab .ic{font-size:20px;display:inline-block;animation:upSpin 2.4s linear infinite}" +
    "#upFab .dot{position:absolute;top:-8px;right:-6px;background:#d6452b;color:#fff;font-size:11px;border-radius:999px;padding:2px 7px;border:2px solid #fff}" +
    "#upBg{position:fixed;inset:0;z-index:9001;background:rgba(10,16,20,.55);display:none;align-items:flex-end;justify-content:center;padding:16px}" +
    "#upBg.on{display:flex}" +
    "#upCard{background:#fffcf4;color:#12403c;border:1px solid #c9a96a;border-radius:22px;width:min(440px,100%);padding:20px;font-family:Tajawal,system-ui,sans-serif;" +
    "margin-bottom:max(0px,env(safe-area-inset-bottom));box-shadow:0 20px 50px rgba(0,0,0,.3)}" +
    "#upCard h2{margin:0 0 4px;font:700 24px Amiri,serif;color:#1f5f47}" +
    "#upCard .v{color:#8a6d1d;font-weight:700;font-size:14px}" +
    "#upCard ul{margin:12px 0 16px;padding:0 20px 0 0;line-height:1.9}" +
    "#upCard .row{display:flex;gap:10px}" +
    "#upCard button{flex:1;border-radius:999px;padding:12px;font:800 16px Tajawal,system-ui,sans-serif;cursor:pointer}" +
    "#upGo{background:#1f5f47;color:#fff;border:0}#upLater{background:#fff;color:#12403c;border:1px solid #e2d6b8}" +
    "#upCard .note{font-size:13px;color:#6b6a58;margin:-6px 0 14px}" +
    "@keyframes upIn{from{transform:translateY(40px);opacity:0}}@keyframes upSpin{to{transform:rotate(360deg)}}" +
    "@media(prefers-reduced-motion:reduce){#upFab,#upFab .ic{animation:none}}";

  var reg = null, shown = false, reloading = false;
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }

  function ui() {
    if (document.getElementById("upFab")) return;
    var st = document.createElement("style"); st.textContent = CSS; document.head.appendChild(st);
    var fab = document.createElement("button");
    fab.id = "upFab"; fab.type = "button"; fab.setAttribute("aria-label", "تحديث جديد متاح");
    fab.innerHTML = "<span class='ic' aria-hidden='true'>🔄</span>تحديث جديد<span class='dot'>جديد</span>";
    var bg = document.createElement("div");
    bg.id = "upBg"; bg.setAttribute("role", "dialog"); bg.setAttribute("aria-modal", "true"); bg.setAttribute("aria-labelledby", "upT");
    bg.innerHTML = "<div id='upCard'><h2 id='upT'>تحديث جديد 🎉</h2><div class='v' id='upV'></div><ul id='upNotes'></ul>" +
      "<p class='note'>بياناتك تبقى كما هي، والتحديث يأخذ ثانية.</p>" +
      "<div class='row'><button type='button' id='upGo'>حدّث الآن</button><button type='button' id='upLater'>لاحقًا</button></div></div>";
    document.body.appendChild(fab); document.body.appendChild(bg);
    fab.onclick = openCard;
    bg.addEventListener("click", function (e) { if (e.target === bg) bg.classList.remove("on"); });
    document.getElementById("upLater").onclick = function () { bg.classList.remove("on"); };
    document.getElementById("upGo").onclick = function () {
      this.textContent = "جارٍ التحديث…"; this.disabled = true;
      if (reg && reg.waiting) reg.waiting.postMessage("SKIP_WAITING"); else location.reload();
    };
  }

  function openCard() {
    var bg = document.getElementById("upBg"); bg.classList.add("on");
    var v = document.getElementById("upV"), ul = document.getElementById("upNotes");
    v.textContent = ""; ul.innerHTML = "<li>تحسينات وإصلاحات</li>";
    fetch("version.json", { cache: "no-store" }).then(function (r) { return r.json(); }).then(function (j) {
      v.textContent = "الإصدار " + j.version + (j.date ? " · " + j.date : "");
      if (j.notes && j.notes.length) ul.innerHTML = j.notes.map(function (n) { return "<li>" + esc(n) + "</li>"; }).join("");
    }).catch(function () {});
  }

  function showUpdate() {
    if (shown) return; shown = true;
    ui(); document.getElementById("upFab").classList.add("on");
  }

  // بعد ما يستلم الإصدار الجديد التحكم، نعيد التحميل مرة واحدة
  navigator.serviceWorker.addEventListener("controllerchange", function () {
    if (reloading) return; reloading = true; location.reload();
  });

  function watch(r) {
    reg = r;
    // يوجد إصدار جديد منزّل وينتظر (والبرنامج يعمل بإصدار سابق)
    if (r.waiting && navigator.serviceWorker.controller) showUpdate();
    r.addEventListener("updatefound", function () {
      var w = r.installing; if (!w) return;
      w.addEventListener("statechange", function () {
        if (w.state === "installed" && navigator.serviceWorker.controller) showUpdate();
      });
    });
    // نبحث عن تحديث عند الفتح، وعند الرجوع للبرنامج، وكل 30 دقيقة
    function check() { if (navigator.onLine !== false) r.update().catch(function () {}); }
    document.addEventListener("visibilitychange", function () { if (!document.hidden) check(); });
    setInterval(check, 30 * 60 * 1000);
  }

  window.addEventListener("load", function () {
    navigator.serviceWorker.register("sw.js").then(watch).catch(function () {});
  });
})();
