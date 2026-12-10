/* بصمة — بيانات وصفية داخل الملفات (PNG: tEXt/iTXt، JPEG: COM + XMP) وقراءتها، والبحث عن رموز بصمة في أي ملف */
(function (B) {
  "use strict";
  const C = B.core;

  function u32(b, o) { return ((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]) >>> 0; }
  function w32(v) { return [v >>> 24, (v >>> 16) & 255, (v >>> 8) & 255, v & 255]; }
  function latin1(str) { const a = new Uint8Array(str.length); for (let i = 0; i < str.length; i++) a[i] = str.charCodeAt(i) & 255; return a; }
  function concat(parts) {
    const n = parts.reduce((s, p) => s + p.length, 0), out = new Uint8Array(n);
    let o = 0; for (const p of parts) { out.set(p, o); o += p.length; }
    return out;
  }

  function pngChunk(type, data) {
    const t = latin1(type), body = concat([t, data]);
    return concat([new Uint8Array(w32(data.length)), body, new Uint8Array(w32(C.crc32(body)))]);
  }
  // iTXt: keyword\0 compressionFlag(0) method(0) lang\0 translated\0 text(UTF-8)
  function iTXt(keyword, text) {
    return pngChunk("iTXt", concat([latin1(keyword), new Uint8Array([0, 0, 0, 0, 0]), C.utf8(text)]));
  }
  function tEXt(keyword, text) { return pngChunk("tEXt", concat([latin1(keyword), new Uint8Array([0]), latin1(text.replace(/[^\x20-\x7e]/g, "?"))])); }

  function addPng(bytes, info) {
    if (u32(bytes, 0) !== 0x89504E47) return bytes;
    // أدخل قبل IDAT الأول
    let o = 8;
    while (o < bytes.length) {
      const len = u32(bytes, o), type = String.fromCharCode(bytes[o + 4], bytes[o + 5], bytes[o + 6], bytes[o + 7]);
      if (type === "IDAT") break;
      o += 12 + len;
    }
    const add = [
      iTXt("Copyright", info.copyright),
      iTXt("Author", info.owner || ""),
      iTXt("Description", info.description || ""),
      tEXt("Basma", info.token),
      iTXt("basma", JSON.stringify(info.data)),
    ];
    return concat([bytes.slice(0, o), ...add, bytes.slice(o)]);
  }

  function xml(s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }
  function xmpPacket(info) {
    return `<?xpacket begin="﻿" id="W5M0MpCehiHzreSzNTczkc9d"?><x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">` +
      `<rdf:Description rdf:about="" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:xmpRights="http://ns.adobe.com/xap/1.0/rights/" xmlns:basma="https://basma.app/ns/1.0/">` +
      `<dc:rights><rdf:Alt><rdf:li xml:lang="x-default">${xml(info.copyright)}</rdf:li></rdf:Alt></dc:rights>` +
      `<dc:creator><rdf:Seq><rdf:li>${xml(info.owner || "")}</rdf:li></rdf:Seq></dc:creator>` +
      `<dc:description><rdf:Alt><rdf:li xml:lang="x-default">${xml(info.description || "")}</rdf:li></rdf:Alt></dc:description>` +
      `<xmpRights:Marked>True</xmpRights:Marked><basma:token>${xml(info.token)}</basma:token><basma:data>${xml(JSON.stringify(info.data))}</basma:data>` +
      `</rdf:Description></rdf:RDF></x:xmpmeta><?xpacket end="w"?>`;
  }
  function addJpeg(bytes, info) {
    if (bytes[0] !== 0xFF || bytes[1] !== 0xD8) return bytes;
    let o = 2;
    // بعد APP0 (JFIF) إن وجد
    if (bytes[o] === 0xFF && bytes[o + 1] === 0xE0) o += 2 + ((bytes[o + 2] << 8) | bytes[o + 3]);
    const xmpData = concat([latin1("http://ns.adobe.com/xap/1.0/\0"), C.utf8(xmpPacket(info))]);
    const app1 = concat([new Uint8Array([0xFF, 0xE1, (xmpData.length + 2) >> 8, (xmpData.length + 2) & 255]), xmpData]);
    const comTxt = C.utf8(info.copyright + " | " + info.token);
    const com = concat([new Uint8Array([0xFF, 0xFE, (comTxt.length + 2) >> 8, (comTxt.length + 2) & 255]), comTxt]);
    return concat([bytes.slice(0, o), app1, com, bytes.slice(o)]);
  }

  function add(bytes, info) {
    if (bytes[0] === 0x89 && bytes[1] === 0x50) return addPng(bytes, info);
    if (bytes[0] === 0xFF && bytes[1] === 0xD8) return addJpeg(bytes, info);
    return bytes;
  }

  // قراءة: يعيد قائمة بما وُجد
  function read(bytes) {
    const found = [];
    if (bytes[0] === 0x89 && bytes[1] === 0x50) {
      let o = 8;
      while (o + 12 <= bytes.length) {
        const len = u32(bytes, o), type = String.fromCharCode(bytes[o + 4], bytes[o + 5], bytes[o + 6], bytes[o + 7]);
        if (type === "tEXt" || type === "iTXt") {
          const d = bytes.subarray(o + 8, o + 8 + len);
          let z = d.indexOf(0); const k = String.fromCharCode(...d.subarray(0, z));
          let text;
          if (type === "tEXt") text = String.fromCharCode(...d.subarray(z + 1));
          else {
            let p = z + 3; p = d.indexOf(0, p) + 1; p = d.indexOf(0, p) + 1;
            text = d[z + 1] ? "(مضغوط)" : C.fromUtf8(d.subarray(p));
          }
          found.push({ key: k, value: text });
        }
        if (type === "IEND") break;
        o += 12 + len;
      }
    } else if (bytes[0] === 0xFF && bytes[1] === 0xD8) {
      let o = 2;
      while (o + 4 < bytes.length && bytes[o] === 0xFF) {
        const m = bytes[o + 1], len = (bytes[o + 2] << 8) | bytes[o + 3];
        if (m === 0xDA || m === 0xD9) break;
        const seg = bytes.subarray(o + 4, o + 2 + len);
        if (m === 0xFE) found.push({ key: "Comment", value: C.fromUtf8(seg) });
        if (m === 0xE1) {
          const s = C.fromUtf8(seg);
          if (s.startsWith("http://ns.adobe.com/xap/1.0/")) {
            const g = (re) => { const x = s.match(re); return x ? x[1] : null; };
            const rights = g(/<dc:rights>[\s\S]*?<rdf:li[^>]*>([\s\S]*?)<\/rdf:li>/);
            if (rights) found.push({ key: "Copyright", value: unxml(rights) });
            const cr = g(/<dc:creator>[\s\S]*?<rdf:li[^>]*>([\s\S]*?)<\/rdf:li>/);
            if (cr) found.push({ key: "Author", value: unxml(cr) });
            const bd = g(/<basma:data>([\s\S]*?)<\/basma:data>/);
            if (bd) found.push({ key: "basma", value: unxml(bd) });
          } else if (s.startsWith("Exif")) {
            found.push({ key: "Exif", value: "(بيانات EXIF)" });
          }
        }
        o += 2 + len;
      }
    }
    return found;
  }
  function unxml(s) { return s.replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&"); }

  // بحث عن رموز BSM في أي ملف (PDF، فيديو، نص…) — يقرأ النص الخام بلا فك ضغط
  const L1 = new TextDecoder("latin1");
  const TOKEN_RE = /BSM([0-9A-F]{8})([A-Z2-9]{10})/g;
  function scanTokens(bytes) {
    const out = new Map();
    const chunk = 1 << 20;
    for (let o = 0; o < bytes.length; o += chunk - 64) {
      const s = L1.decode(bytes.subarray(o, Math.min(bytes.length, o + chunk)));
      let m; TOKEN_RE.lastIndex = 0;
      while ((m = TOKEN_RE.exec(s))) out.set(m[0], { token: m[0], id: parseInt(m[1], 16) >>> 0 });
    }
    return Array.from(out.values());
  }
  function scanText(text) {
    const out = new Map(); let m; TOKEN_RE.lastIndex = 0;
    while ((m = TOKEN_RE.exec(text))) out.set(m[0], { token: m[0], id: parseInt(m[1], 16) >>> 0 });
    return Array.from(out.values());
  }
  function verifyToken(key, tok) { return C.searchToken(key, tok.id) === tok.token; }

  B.meta = { add, read, scanTokens, scanText, verifyToken, xmpPacket };
})(globalThis.Basma = globalThis.Basma || {});
