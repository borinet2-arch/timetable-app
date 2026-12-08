/* بصمة — السجل المحلي (IndexedDB): الإعدادات، المستلمون، الأعمال، النسخ الصادرة، سجل الكشف.
   كل شيء يبقى في جهاز المستخدم؛ النسخة الاحتياطية ملف JSON يتضمن المفتاح السري. */
(function (B) {
  "use strict";
  const DB = "basma", VER = 1, STORES = ["settings", "recipients", "works", "issues", "detections"];
  let dbp = null;
  function db() {
    if (dbp) return dbp;
    dbp = new Promise((res, rej) => {
      const r = indexedDB.open(DB, VER);
      r.onupgradeneeded = () => {
        const d = r.result;
        if (!d.objectStoreNames.contains("settings")) d.createObjectStore("settings");
        if (!d.objectStoreNames.contains("recipients")) d.createObjectStore("recipients", { keyPath: "rid" });
        if (!d.objectStoreNames.contains("works")) d.createObjectStore("works", { keyPath: "wid" });
        if (!d.objectStoreNames.contains("issues")) d.createObjectStore("issues", { keyPath: "id" });
        if (!d.objectStoreNames.contains("detections")) d.createObjectStore("detections", { keyPath: "did" });
      };
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
    return dbp;
  }
  function tx(store, mode, fn) {
    return db().then(d => new Promise((res, rej) => {
      const t = d.transaction(store, mode), s = t.objectStore(store);
      let out;
      const r = fn(s);
      if (r && "onsuccess" in r) r.onsuccess = () => { out = r.result; };
      t.oncomplete = () => res(out);
      t.onerror = () => rej(t.error);
      t.onabort = () => rej(t.error);
    }));
  }
  const all = store => tx(store, "readonly", s => s.getAll()).then(a => a || []);
  const get = (store, k) => tx(store, "readonly", s => s.get(k));
  const put = (store, v, k) => tx(store, "readwrite", s => (k !== undefined ? s.put(v, k) : s.put(v)));
  const del = (store, k) => tx(store, "readwrite", s => s.delete(k));
  const clear = store => tx(store, "readwrite", s => s.clear());

  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

  /* ---- الإعدادات ---- */
  let settingsCache = null;
  async function settings() {
    if (settingsCache) return settingsCache;
    let s = await get("settings", "main");
    if (!s) {
      s = { key: B.core.randomKey(), owner: "", email: "", site: "", copyright: "", created: new Date().toISOString(), layers: null, lastWork: null };
      await put("settings", s, "main");
    }
    return (settingsCache = s);
  }
  async function saveSettings(patch) {
    const s = Object.assign(await settings(), patch);
    settingsCache = s;
    await put("settings", s, "main");
    return s;
  }

  /* ---- المستلمون ---- */
  async function addRecipient(r) {
    const rec = Object.assign({ rid: uid(), name: "", email: "", phone: "", note: "", created: new Date().toISOString() }, r);
    await put("recipients", rec);
    return rec;
  }
  /* ---- الأعمال ---- */
  async function upsertWork(w) {
    const list = await all("works");
    const ex = w.sha256 && list.find(x => x.sha256 === w.sha256);
    if (ex) { Object.assign(ex, w, { wid: ex.wid }); await put("works", ex); return ex; }
    const rec = Object.assign({ wid: uid(), created: new Date().toISOString() }, w);
    await put("works", rec);
    return rec;
  }
  /* ---- النسخ الصادرة ---- */
  async function newIssueId() {
    for (;;) {
      const id = B.core.randomId();
      if (id && !(await get("issues", id))) return id;
    }
  }
  async function addIssue(i) { await put("issues", i); return i; }

  async function exportAll() {
    const out = { app: "basma", version: 1, exported: new Date().toISOString() };
    for (const s of STORES) out[s] = s === "settings" ? await settings() : await all(s);
    return out;
  }
  async function importAll(data, mode) {
    if (!data || data.app !== "basma") throw new Error("ملف غير صالح");
    if (mode === "replace") for (const s of STORES) await clear(s);
    if (data.settings) {
      const cur = await settings();
      if (mode === "replace" || !cur.owner) await saveSettings(Object.assign({}, data.settings));
      else if (data.settings.key !== cur.key) {
        // احتفظ بالمفاتيح الأخرى لتستمر قراءة النسخ القديمة
        const extra = new Set(cur.extraKeys || []); extra.add(data.settings.key);
        for (const k of data.settings.extraKeys || []) extra.add(k);
        extra.delete(cur.key);
        await saveSettings({ extraKeys: Array.from(extra) });
      }
    }
    for (const s of ["recipients", "works", "issues", "detections"]) for (const v of data[s] || []) await put(s, v);
  }

  B.store = { all, get, put, del, clear, uid, settings, saveSettings, addRecipient, upsertWork, newIssueId, addIssue, exportAll, importAll };
})(globalThis.Basma = globalThis.Basma || {});
