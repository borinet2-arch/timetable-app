/* بصمة — أدوات أساسية: مولد أرقام عشوائية بمفتاح، تجزئة، CRC، ترميز */
(function (B) {
  "use strict";

  // تجزئة نص إلى أربعة أعداد 32 بت (cyrb128) — لاشتقاق البذور من المفتاح السري
  function cyrb128(str) {
    let h1 = 1779033703, h2 = 3144134277, h3 = 1013904242, h4 = 2773480762;
    for (let i = 0, k; i < str.length; i++) {
      k = str.charCodeAt(i);
      h1 = h2 ^ Math.imul(h1 ^ k, 597399067);
      h2 = h3 ^ Math.imul(h2 ^ k, 2869860233);
      h3 = h4 ^ Math.imul(h3 ^ k, 951274213);
      h4 = h1 ^ Math.imul(h4 ^ k, 2716044179);
    }
    h1 = Math.imul(h3 ^ (h1 >>> 18), 597399067);
    h2 = Math.imul(h4 ^ (h2 >>> 22), 2869860233);
    h3 = Math.imul(h1 ^ (h3 >>> 17), 951274213);
    h4 = Math.imul(h2 ^ (h4 >>> 19), 2716044179);
    h1 ^= (h2 ^ h3 ^ h4); h2 ^= h1; h3 ^= h1; h4 ^= h1;
    return [h1 >>> 0, h2 >>> 0, h3 >>> 0, h4 >>> 0];
  }

  // مولد sfc32 سريع وقابل للتكرار
  function sfc32(a, b, c, d) {
    return function () {
      a >>>= 0; b >>>= 0; c >>>= 0; d >>>= 0;
      let t = (a + b) | 0;
      a = b ^ (b >>> 9);
      b = (c + (c << 3)) | 0;
      c = (c << 21) | (c >>> 11);
      d = (d + 1) | 0;
      t = (t + d) | 0;
      c = (c + t) | 0;
      return (t >>> 0) / 4294967296;
    };
  }

  function rng(seedStr) {
    const s = cyrb128(String(seedStr));
    const r = sfc32(s[0], s[1], s[2], s[3]);
    for (let i = 0; i < 12; i++) r();
    return r;
  }

  function shuffle(arr, r) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      const t = arr[i]; arr[i] = arr[j]; arr[j] = t;
    }
    return arr;
  }

  // CRC-16/CCITT-FALSE
  function crc16(bytes) {
    let crc = 0xFFFF;
    for (let i = 0; i < bytes.length; i++) {
      crc ^= bytes[i] << 8;
      for (let b = 0; b < 8; b++) crc = (crc & 0x8000) ? ((crc << 1) ^ 0x1021) & 0xFFFF : (crc << 1) & 0xFFFF;
    }
    return crc;
  }

  let CRC32_T = null;
  function crc32(bytes, start, end) {
    if (!CRC32_T) {
      CRC32_T = new Uint32Array(256);
      for (let n = 0; n < 256; n++) {
        let c = n;
        for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
        CRC32_T[n] = c >>> 0;
      }
    }
    let c = 0xFFFFFFFF;
    start = start || 0; end = end == null ? bytes.length : end;
    for (let i = start; i < end; i++) c = CRC32_T[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
  }

  const enc = typeof TextEncoder !== "undefined" ? new TextEncoder() : null;
  const dec = typeof TextDecoder !== "undefined" ? new TextDecoder() : null;
  function utf8(str) { return enc.encode(str); }
  function fromUtf8(bytes) { return dec.decode(bytes); }

  // معرف المستلم: 32 بت يُعرض بـ 8 خانات ست عشرية «A3F9-12C7»
  function idToCode(id) {
    const h = (id >>> 0).toString(16).toUpperCase().padStart(8, "0");
    return h.slice(0, 4) + "-" + h.slice(4);
  }
  function codeToId(code) {
    const h = String(code || "").replace(/[^0-9a-fA-F]/g, "");
    if (h.length !== 8) return null;
    return parseInt(h, 16) >>> 0;
  }
  function randomId() {
    const a = new Uint32Array(1);
    (globalThis.crypto || require("crypto").webcrypto).getRandomValues(a);
    return a[0] >>> 0;
  }
  function randomKey() {
    const a = new Uint8Array(16);
    (globalThis.crypto || require("crypto").webcrypto).getRandomValues(a);
    const al = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    let s = "";
    for (let i = 0; i < 16; i++) s += al[a[i] % al.length];
    return "BSK-" + s.slice(0, 4) + "-" + s.slice(4, 8) + "-" + s.slice(8, 12) + "-" + s.slice(12);
  }
  // رمز بحث فريد في الإنترنت مشتق من المفتاح والمعرف — حروف وأرقام فقط ليفهرسه قوقل
  function searchToken(key, id) {
    const h = cyrb128(key + "|tok|" + id);
    const al = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    let s = "", v = h[0] ^ h[2];
    for (let i = 0; i < 6; i++) { s += al[v & 31]; v >>>= 5; }
    v = h[1];
    for (let i = 0; i < 4; i++) { s += al[v & 31]; v >>>= 5; }
    return "BSM" + idToCode(id).replace("-", "") + s;
  }
  function idToBytes(id) { return new Uint8Array([(id >>> 24) & 255, (id >>> 16) & 255, (id >>> 8) & 255, id & 255]); }

  async function sha256Hex(buf) {
    const c = globalThis.crypto || require("crypto").webcrypto;
    const d = await c.subtle.digest("SHA-256", buf instanceof ArrayBuffer ? buf : (buf.buffer ? buf.slice().buffer : buf));
    return Array.from(new Uint8Array(d)).map(b => b.toString(16).padStart(2, "0")).join("");
  }

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const tick = () => new Promise(r => setTimeout(r, 0));

  B.core = { cyrb128, sfc32, rng, shuffle, crc16, crc32, utf8, fromUtf8, idToCode, codeToId, randomId, randomKey, searchToken, idToBytes, sha256Hex, clamp, sleep, tick };
})(globalThis.Basma = globalThis.Basma || {});
