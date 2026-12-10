"""أدوات اختبار: تحويل الصور إلى بيانات خام وتطبيق هجمات (ضغط، تصغير، قص، تدوير، تصوير شاشة بالجوال)."""
import sys, struct, io, numpy as np, cv2
from PIL import Image

def read_raw(p):
    b = open(p, 'rb').read(); w, h = struct.unpack('<II', b[:8])
    return np.frombuffer(b[8:], np.uint8).reshape(h, w, 4)

def write_raw(p, a):
    a = np.ascontiguousarray(a.astype(np.uint8)); h, w = a.shape[:2]
    if a.shape[2] == 3: a = np.dstack([a, np.full((h, w), 255, np.uint8)])
    open(p, 'wb').write(struct.pack('<II', w, h) + a.tobytes())

def jpeg(a, q):
    buf = io.BytesIO(); Image.fromarray(a[:, :, :3]).save(buf, 'JPEG', quality=q); buf.seek(0)
    return np.array(Image.open(buf).convert('RGB'))

def camera(a, seed=1, tilt=0.06, rot=3, scale=2.2, blur=1.2, noise=3.0, q=85, moire=True, gamma=0.9):
    """محاكاة تصوير الشاشة بالجوال: تكبير (دقة الكاميرا)، منظور، دوران، تمويه، تموّج شاشة، ضوضاء، تصحيح جاما، ضغط."""
    rng = np.random.default_rng(seed)
    img = a[:, :, :3].astype(np.float32)
    h, w = img.shape[:2]
    # شبكة بكسلات الشاشة (نقاط سوداء بين البكسلات) تظهر كتموّج عند التصوير
    if moire:
        up = cv2.resize(img, (w * 3, h * 3), interpolation=cv2.INTER_NEAREST)
        grid = np.ones((h * 3, w * 3, 1), np.float32); grid[2::3, :, :] = 0.75; grid[:, 2::3, :] = 0.75
        img = up * grid; h, w = h * 3, w * 3; scale = scale / 3
    W, H = int(w * scale) + 200, int(h * scale) + 200
    cx, cy = W / 2, H / 2
    src = np.float32([[0, 0], [w, 0], [w, h], [0, h]])
    dw, dh = w * scale / 2, h * scale / 2
    dst = np.float32([[-dw, -dh], [dw, -dh], [dw, dh], [-dw, dh]])
    t = np.deg2rad(rot); R = np.array([[np.cos(t), -np.sin(t)], [np.sin(t), np.cos(t)]])
    dst = dst @ R.T
    dst += rng.uniform(-tilt, tilt, dst.shape) * np.array([dw, dh]) * 2 * 0.5
    dst += np.float32([cx, cy])
    M = cv2.getPerspectiveTransform(src, dst.astype(np.float32))
    out = cv2.warpPerspective(img, M, (W, H), flags=cv2.INTER_LINEAR, borderValue=(30, 30, 30))
    out = cv2.GaussianBlur(out, (0, 0), blur)
    out = 255 * (np.clip(out, 0, 255) / 255) ** gamma
    out += rng.normal(0, noise, out.shape)
    # إضاءة غير متساوية
    yy, xx = np.mgrid[0:H, 0:W]; vign = 1 - 0.15 * (((xx - cx) / W) ** 2 + ((yy - cy) / H) ** 2) * 4
    out = out * vign[:, :, None]
    out = np.clip(out, 0, 255).astype(np.uint8)
    return jpeg(out, q), M

def main():
    cmd = sys.argv[1]
    if cmd == 'toraw':
        a = np.array(Image.open(sys.argv[2]).convert('RGBA')); write_raw(sys.argv[3], a)
    elif cmd == 'topng':
        a = read_raw(sys.argv[2]); Image.fromarray(a[:, :, :3]).save(sys.argv[3])
    elif cmd == 'attack':
        a = read_raw(sys.argv[2]); kind = sys.argv[4]; p = sys.argv[5:] 
        img = a[:, :, :3]
        if kind == 'none': out = img
        elif kind == 'jpeg': out = jpeg(img, int(p[0]))
        elif kind == 'scale':
            f = float(p[0]); out = cv2.resize(img, (int(img.shape[1] * f), int(img.shape[0] * f)), interpolation=cv2.INTER_AREA if f < 1 else cv2.INTER_CUBIC)
            out = jpeg(out, int(p[1])) if len(p) > 1 else out
        elif kind == 'crop':
            f = float(p[0]); h, w = img.shape[:2]; ch, cw = int(h * f), int(w * f); y0, x0 = (h - ch) // 3, (w - cw) // 2
            out = img[y0:y0 + ch, x0:x0 + cw]
        elif kind == 'rotate':
            ang = float(p[0]); h, w = img.shape[:2]; M = cv2.getRotationMatrix2D((w / 2, h / 2), ang, float(p[1]) if len(p) > 1 else 1.0)
            out = cv2.warpAffine(img, M, (w, h), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)
            out = jpeg(out, 90)
        elif kind == 'screenshot':
            # عرض مصغر في الشاشة ثم لقطة PNG مع إطار واجهة
            f = float(p[0]); h, w = img.shape[:2]
            sm = cv2.resize(img, (int(w * f), int(h * f)), interpolation=cv2.INTER_AREA)
            canvas = np.full((sm.shape[0] + 180, sm.shape[1] + 60, 3), 245, np.uint8)
            canvas[120:120 + sm.shape[0], 30:30 + sm.shape[1]] = sm
            out = canvas
        elif kind == 'camera':
            out, M = camera(img, seed=int(p[0]) if p else 1, rot=float(p[1]) if len(p) > 1 else 3, tilt=float(p[2]) if len(p) > 2 else 0.06,
                            scale=float(p[3]) if len(p) > 3 else 2.2)
            np.save(sys.argv[3] + '.M.npy', M)
        elif kind == 'gray':
            out = cv2.cvtColor(cv2.cvtColor(img, cv2.COLOR_RGB2GRAY), cv2.COLOR_GRAY2RGB); out = jpeg(out, 80)
        elif kind == 'bright':
            out = np.clip(img.astype(np.float32) * float(p[0]) + float(p[1]), 0, 255).astype(np.uint8); out = jpeg(out, 85)
        elif kind == 'blur':
            out = cv2.GaussianBlur(img, (0, 0), float(p[0])); out = jpeg(out, 85)
        else: raise SystemExit('unknown attack ' + kind)
        write_raw(sys.argv[3], out)
    elif cmd == 'docpage':
        # صفحة كتاب صناعية بنص كثيف
        from PIL import ImageDraw, ImageFont
        W, H = int(sys.argv[3]), int(sys.argv[4])
        im = Image.new('RGB', (W, H), (252, 251, 247)); d = ImageDraw.Draw(im)
        f = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSerif.ttf', max(12, W // 50))
        rng = np.random.default_rng(3); words = 'lorem ipsum dolor sit amet consectetur adipiscing elit sed do eiusmod tempor incididunt ut labore et dolore magna aliqua'.split()
        y = H // 12; lh = int(W / 50 * 1.6)
        d.text((W // 10, y), 'Chapter Seven', font=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf', W // 25), fill=(20, 20, 20)); y += lh * 3
        while y < H - H // 10:
            line = ' '.join(rng.choice(words, 12)); d.text((W // 10, y), line, font=f, fill=(25, 25, 25)); y += lh
        write_raw(sys.argv[2], np.array(im))
    elif cmd == 'sample':
        import skimage.data as sd
        a = getattr(sd, sys.argv[3])(); a = a if a.ndim == 3 else np.dstack([a] * 3)
        f = float(sys.argv[4]) if len(sys.argv) > 4 else 1
        if f != 1: a = cv2.resize(a, (int(a.shape[1] * f), int(a.shape[0] * f)), interpolation=cv2.INTER_CUBIC)
        write_raw(sys.argv[2], a)

main()
