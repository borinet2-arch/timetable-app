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
