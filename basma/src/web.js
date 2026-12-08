/* بصمة — مراقبة الإنترنت: روابط بحث جاهزة (الرموز المخفية، العنوان، مواقع القرصنة الشائعة، البحث العكسي بالصور)
   وبلاغات الحذف (DMCA) وتقرير الإثبات. البرنامج لا يرسل أي شيء بنفسه: كل الروابط تفتح في متصفحك. */
(function (B) {
  "use strict";
  const enc = encodeURIComponent;
  const ENGINES = {
    google: q => "https://www.google.com/search?q=" + enc(q),
    bing: q => "https://www.bing.com/search?q=" + enc(q),
    yandex: q => "https://yandex.com/search/?text=" + enc(q),
    ddg: q => "https://duckduckgo.com/?q=" + enc(q),
  };
  // مواقع يشيع فيها تسريب الكتب والملفات (عربية وعالمية)
  const SITES = [
    ["t.me", "قنوات تيليجرام"], ["telegram.me", "تيليجرام"], ["archive.org", "أرشيف الإنترنت"], ["scribd.com", "Scribd"],
    ["noor-book.com", "مكتبة نور"], ["foulabook.com", "فولة بوك"], ["kotobati.com", "كتوباتي"], ["4shared.com", "4shared"],
    ["mediafire.com", "ميديا فاير"], ["drive.google.com", "قوقل درايف"], ["docdroid.net", "DocDroid"], ["issuu.com", "Issuu"],
    ["dokumen.pub", "Dokumen"], ["pdfcoffee.com", "PDFCoffee"], ["studocu.com", "Studocu"], ["slideshare.net", "SlideShare"],
    ["pinterest.com", "Pinterest"], ["x.com", "إكس (تويتر)"], ["facebook.com", "فيسبوك"], ["instagram.com", "إنستقرام"],
    ["tiktok.com", "تيك توك"], ["youtube.com", "يوتيوب"], ["reddit.com", "Reddit"],
  ];

  function tokenQueries(tokens) {
    // قوقل يقبل حتى 32 كلمة تقريبًا: نجمع الرموز في استعلامات بـ OR
    const out = [];
    for (let i = 0; i < tokens.length; i += 12) out.push(tokens.slice(i, i + 12).map(t => `"${t}"`).join(" OR "));
    return out;
  }

  function plan(work, issues) {
    const title = (work && work.title) || "";
    const tokens = issues.map(i => i.token);
    const groups = [];
    if (tokens.length) groups.push({
      title: "🔎 الرموز المخفية (الأقوى)", desc: "كل نسخة PDF فيها رمز مخفي فريد. إذا رفع أحد نسختك على موقع مفهرس، البحث بالرمز يطلّع الصفحة ويحدد صاحب النسخة مباشرة.",
      links: tokenQueries(tokens).flatMap((q, i) => [
        { label: `قوقل — مجموعة ${i + 1}`, url: ENGINES.google(q) },
        { label: `Bing — مجموعة ${i + 1}`, url: ENGINES.bing(q) },
        { label: `Yandex — مجموعة ${i + 1}`, url: ENGINES.yandex(q) },
      ]),
    });
    if (title) {
      groups.push({
        title: "📄 البحث بعنوان العمل", desc: "ملفات PDF وروابط تحميل تحمل اسم عملك.",
        links: [
          { label: "قوقل: ملفات PDF", url: ENGINES.google(`"${title}" filetype:pdf`) },
          { label: "قوقل: تحميل", url: ENGINES.google(`"${title}" (تحميل OR pdf OR download)`) },
          { label: "Bing: PDF", url: ENGINES.bing(`"${title}" filetype:pdf`) },
          { label: "Yandex", url: ENGINES.yandex(`"${title}" pdf`) },
          { label: "DuckDuckGo", url: ENGINES.ddg(`"${title}" pdf`) },
          { label: "صور قوقل", url: "https://www.google.com/search?tbm=isch&q=" + enc(title) },
        ],
      });
      groups.push({
        title: "🏴‍☠️ مواقع التسريب الشائعة", desc: "بحث بعنوانك داخل المواقع اللي تنتشر فيها النسخ المقرصنة.",
        links: SITES.map(([d, n]) => ({ label: n, url: ENGINES.google(`site:${d} "${title}"`) })),
      });
      groups.push({
        title: "🔔 تنبيهات تلقائية", desc: "خل قوقل يرسل لك إيميل أول ما يظهر عنوانك أو رمزك في صفحة جديدة.",
        links: [{ label: "تنبيه قوقل للعنوان", url: "https://www.google.com/alerts?q=" + enc(`"${title}"`) }]
          .concat(tokens.slice(0, 3).map(t => ({ label: "تنبيه للرمز " + t.slice(3, 11), url: "https://www.google.com/alerts?q=" + enc(`"${t}"`) }))),
      });
    }
    groups.push({
      title: "🖼️ البحث العكسي بالصورة", desc: "للصور والأغلفة ولقطات الفيديو: افتح الموقع وارفع الصورة (أو الصق رابطها) ليعرض لك أين نُشرت.",
      links: [
        { label: "Google Lens", url: "https://lens.google.com/" }, { label: "Bing Visual Search", url: "https://www.bing.com/visualsearch" },
        { label: "Yandex صور", url: "https://yandex.com/images/" }, { label: "TinEye", url: "https://tineye.com/" },
      ],
    });
    return groups;
  }
  function imageUrlLinks(u) {
    return [
      { label: "Google Lens", url: "https://lens.google.com/uploadbyurl?url=" + enc(u) },
      { label: "Bing", url: "https://www.bing.com/images/search?view=detailv2&iss=sbi&q=imgurl:" + enc(u) },
      { label: "Yandex", url: "https://yandex.com/images/search?rpt=imageview&url=" + enc(u) },
      { label: "TinEye", url: "https://tineye.com/search?url=" + enc(u) },
    ];
  }

  const REPORT_LINKS = [
    ["Google (إزالة من نتائج البحث)", "https://reportcontent.google.com/forms/dmca_search"],
    ["Google Drive / Blogger / YouTube", "https://support.google.com/legal/answer/3110420"],
    ["YouTube حقوق الطبع", "https://www.youtube.com/copyright_complaint_form"],
    ["Telegram (بريد dmca@telegram.org)", "mailto:dmca@telegram.org"],
    ["Meta (فيسبوك وإنستقرام)", "https://www.facebook.com/help/intellectual_property"],
    ["X (تويتر)", "https://help.x.com/forms/ipi"],
    ["TikTok", "https://www.tiktok.com/legal/report/Copyright"],
    ["Internet Archive", "mailto:info@archive.org"],
  ];

  function takedown(d, lang) {
    const date = new Date().toISOString().slice(0, 10);
    if (lang === "en") return `Subject: DMCA Takedown Notice — Copyright Infringement

To whom it may concern,

I am the copyright owner (or authorized to act on behalf of the owner) of the work titled "${d.title}".
The following content infringes my copyright and was published without permission:

Infringing URL(s):
${d.urls || "[URL]"}

Original work: ${d.title}${d.origUrl ? "\nAuthorized source: " + d.origUrl : ""}

Evidence: the infringing copy contains a unique forensic watermark (Basma ID ${d.code}${d.token ? ", token " + d.token : ""}) that was embedded only in a personally licensed copy. This proves the content is a copy of my work.

I have a good faith belief that use of the material in the manner complained of is not authorized by the copyright owner, its agent, or the law.
The information in this notice is accurate, and under penalty of perjury, I am the owner, or an agent authorized to act on behalf of the owner, of an exclusive right that is allegedly infringed.

Please remove or disable access to the infringing material.

Name: ${d.owner || "[Your name]"}
Email: ${d.email || "[Your email]"}
Date: ${date}
Signature: ${d.owner || "[Your name]"}
`;
    return `الموضوع: بلاغ انتهاك حقوق ملكية فكرية وطلب حذف (DMCA)

السادة المسؤولون،

أنا مالك حقوق العمل «${d.title}» (أو مفوَّض من المالك). المحتوى التالي يتعدى على حقوقي ونُشر دون إذن:

الروابط المخالفة:
${d.urls || "[الرابط]"}

العمل الأصلي: ${d.title}${d.origUrl ? "\nالمصدر المرخَّص: " + d.origUrl : ""}

الدليل: النسخة المنشورة تحتوي بصمة رقمية جنائية فريدة (المعرف ${d.code}${d.token ? "، الرمز " + d.token : ""}) لم توضع إلا في نسخة مرخصة شخصيًا، وهذا يثبت أن المحتوى نسخة من عملي.

أقر بحسن نية أن استخدام هذه المواد بهذه الطريقة غير مصرح به من المالك أو وكيله أو القانون، وأن المعلومات في هذا البلاغ صحيحة.

أرجو حذف المحتوى المخالف أو تعطيل الوصول إليه.

الاسم: ${d.owner || "[اسمك]"}
البريد: ${d.email || "[بريدك]"}
التاريخ: ${date}
`;
  }

  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]); }
  // تقرير إثبات قابل للطباعة كـ PDF
  function evidenceHtml(rep, m, st, img) {
    const rows = m.methods.map(f => `<tr><td>${esc(rep.METHOD[f.method] || f.method)}</td><td>${esc(f.detail)}</td><td>${f.conf}%</td></tr>`).join("");
    return `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>تقرير إثبات — ${esc(m.code)}</title>
<style>body{font-family:Tahoma,Arial,sans-serif;max-width:800px;margin:24px auto;padding:0 16px;color:#111;line-height:1.7}h1{font-size:22px;border-bottom:3px solid #0f766e;padding-bottom:8px}table{width:100%;border-collapse:collapse;margin:12px 0}td,th{border:1px solid #ccc;padding:6px 8px;text-align:right;font-size:14px;vertical-align:top}th{background:#f1f5f4}.k{color:#555;width:32%}img{max-width:100%;border:1px solid #ccc;margin-top:8px}.foot{color:#666;font-size:12px;margin-top:24px}@media print{button{display:none}}</style></head><body>
<button onclick="print()">🖨️ طباعة / حفظ PDF</button>
<h1>تقرير إثبات تسريب — بصمة رقمية</h1>
<table><tr><td class="k">تاريخ الفحص</td><td>${esc(new Date().toLocaleString("ar"))}</td></tr>
<tr><td class="k">الملف المفحوص</td><td>${esc(rep.file.name)} (${(rep.file.size / 1024).toFixed(0)} ك.ب)</td></tr>
<tr><td class="k">بصمة الملف SHA-256</td><td style="direction:ltr;text-align:left;font-family:monospace;font-size:12px">${esc(rep.file.sha256 || "—")}</td></tr>
<tr><td class="k">مالك الحقوق</td><td>${esc(st.owner || "—")}</td></tr>
<tr><td class="k">العمل</td><td>${esc(m.work ? m.work.title : "—")}</td></tr>
<tr><td class="k">معرف النسخة</td><td style="font-family:monospace">${esc(m.code)}</td></tr>
<tr><td class="k">النسخة صدرت لـ</td><td><b>${esc(m.rec ? m.rec.name : "غير موجود في السجل")}</b> ${esc(m.rec ? (m.rec.email || "") + " " + (m.rec.phone || "") : "")}</td></tr>
<tr><td class="k">تاريخ إصدار النسخة</td><td>${esc(m.issue ? new Date(m.issue.date).toLocaleString("ar") : "—")}</td></tr>
<tr><td class="k">رمز البحث</td><td style="font-family:monospace">${esc(m.issue ? m.issue.token : "")}</td></tr>
<tr><td class="k">درجة الثقة</td><td><b>${m.conf}%</b></td></tr></table>
<h3>طرق الكشف التي وجدت البصمة</h3><table><tr><th>الطريقة</th><th>التفاصيل</th><th>الثقة</th></tr>${rows}</table>
${img ? `<h3>صورة من الملف المفحوص</h3><img src="${img}">` : ""}
<p class="foot">أُنشئ هذا التقرير ببرنامج «بصمة». البصمة الخفية مولّدة بمفتاح سري لا يملكه إلا صاحب الحقوق، ولا يمكن أن تظهر صدفةً في ملف آخر (احتمال التطابق العشوائي أقل من واحد في المليون).</p>
</body></html>`;
  }

  B.web = { plan, imageUrlLinks, takedown, REPORT_LINKS, evidenceHtml, SITES };
})(globalThis.Basma = globalThis.Basma || {});
