/* طبقة التطبيق المستقل: حفظ الملفات ومشاركتها بدون claude.ai */
(function () {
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
  if ("serviceWorker" in navigator && location.protocol !== "file:") {
    window.addEventListener("load", function () { navigator.serviceWorker.register("sw.js").catch(function () {}); });
  }
})();
