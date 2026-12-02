#!/usr/bin/env python3
"""نشر إصدار جديد من البرنامج.

الاستخدام:
    python3 tools/release.py <ملف-النسخة.html> "ميزة جديدة 1" "ميزة جديدة 2" ...

ماذا يفعل:
  1. يحوّل ملف نسخة البيع إلى app/index.html مع طبقة تطبيق الجوال (الأيقونة، العمل بدون إنترنت، حفظ الملفات).
  2. يقرأ رقم الإصدار وتاريخه من شارة «الإصدار N» داخل الملف.
  3. يكتب الرقم في app/sw.js، فتظهر للمستخدمين أيقونة «🔄 تحديث جديد» داخل البرنامج.
  4. يكتب app/version.json بالملاحظات التي تظهر في نافذة التحديث.
بعدها: git commit ثم git push.
"""
import json, os, re, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
APP = os.path.join(ROOT, 'app')

HEAD = '''<meta name="theme-color" content="#1f5f47">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<meta name="apple-mobile-web-app-title" content="الجدول المدرسي">
<link rel="manifest" href="manifest.webmanifest">
<link rel="icon" href="icons/icon-192.png">
<link rel="apple-touch-icon" href="icons/apple-180.png">
<style>body{padding-top:max(20px,env(safe-area-inset-top));padding-bottom:max(48px,env(safe-area-inset-bottom))}</style>
<script src="app.js"></script>
'''
VIEWPORT = '<meta name="viewport" content="width=device-width, initial-scale=1">'
SYNC_OFF = 'off: ["المزامنة غير متاحة في هذا العرض. التعديلات تُحفظ في هذا الجهاز فقط"]'
LIBS = [('https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js', 'vendor/html2canvas.min.js'),
        ('https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js', 'vendor/jspdf.umd.min.js')]


def main():
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    src_path, notes = sys.argv[1], [n.strip() for n in sys.argv[2:] if n.strip()]
    src = open(src_path, encoding='utf-8').read()

    m = re.search(r'id="verBadge">الإصدار (\d+)(?:\s*<small><bdi dir="ltr">([^<]+)</bdi>)?', src)
    if not m:
        sys.exit('لم أجد شارة «الإصدار N» في الملف')
    version, date = m.group(1), (m.group(2) or '').strip()

    if src.count(VIEWPORT) != 1:
        sys.exit('لم أجد وسم viewport المتوقع في الملف')
    src = src.replace(VIEWPORT, VIEWPORT.replace('initial-scale=1"', 'initial-scale=1, viewport-fit=cover"') + '\n' + HEAD)
    if SYNC_OFF in src:
        src = src.replace(SYNC_OFF, 'off: ["📱 التعديلات محفوظة في هذا الجهاز · للنقل بين الأجهزة استخدم «💾 نسخة احتياطية»"]')
    for a, b in LIBS:
        src = src.replace(a, b)
    if 'loadScript("https://cdnjs' in src:
        sys.exit('الملف يحمّل مكتبة خارجية جديدة: أضفها إلى vendor/ وإلى LIBS')

    open(os.path.join(APP, 'index.html'), 'w', encoding='utf-8').write(src)

    sw_path = os.path.join(APP, 'sw.js')
    sw = open(sw_path, encoding='utf-8').read()
    sw, n = re.subn(r'const VERSION = "[^"]*";', 'const VERSION = "%s";' % version, sw)
    if n != 1:
        sys.exit('لم أجد VERSION في app/sw.js')
    open(sw_path, 'w', encoding='utf-8').write(sw)

    info = {'version': version, 'date': date, 'notes': notes or ['تحسينات وإصلاحات']}
    with open(os.path.join(APP, 'version.json'), 'w', encoding='utf-8') as f:
        json.dump(info, f, ensure_ascii=False, indent=2)
        f.write('\n')
    print('جاهز: الإصدار %s (%s) · %d ملاحظة' % (version, date, len(info['notes'])))


if __name__ == '__main__':
    main()
