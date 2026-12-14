#!/usr/bin/env python3
"""Draws the app icons and the link-preview image with Pillow.

Run from the repo root:  python3 tools/make-images.py
Not needed to run the app; the PNGs are committed. Keep the drawing in step
with icons/icon.svg if you change the design.
"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
BLUE = (26, 95, 180)
BLUE_DARK = (19, 74, 142)
RED = (180, 35, 24)
WHITE = (255, 255, 255)
FOLD = (201, 216, 238)
LINE = (159, 179, 204)
INK = (27, 31, 36)
MUTED = (91, 100, 112)
SS = 4  # supersampling factor


def draw_mark(d, s, ox=0.0, oy=0.0, k=1.0):
    """Draw the page + magnifier, designed on a 512 grid, scaled by s*k, offset by ox, oy."""
    def p(x, y):
        return (ox + x * k * s, oy + y * k * s)

    def r(v):
        return v * k * s

    # page with a folded corner
    page = [p(150, 96), p(300, 96), p(370, 166), p(370, 416), p(350, 436), p(150, 436), p(130, 416), p(130, 116)]
    d.polygon(page, fill=WHITE)
    d.rounded_rectangle([p(130, 96), p(370, 436)], radius=r(20), fill=WHITE)
    d.polygon([p(300, 96), p(372, 96), p(372, 168)], fill=BLUE)  # cut the corner back out
    d.polygon([p(300, 96), p(300, 166), p(370, 166)], fill=FOLD)
    for y, w in ((200, 160), (246, 130), (292, 100)):
        d.rounded_rectangle([p(170, y), p(170 + w, y + 18)], radius=r(9), fill=LINE)
    # magnifier
    cx, cy, rad = 318, 350, 62
    d.line([p(362, 394), p(414, 446)], fill=BLUE_DARK, width=int(r(30)))
    for (x, y) in ((362, 394), (414, 446)):
        d.ellipse([p(x - 15, y - 15), p(x + 15, y + 15)], fill=BLUE_DARK)
    d.ellipse([p(cx - rad - 11, cy - rad - 11), p(cx + rad + 11, cy + rad + 11)], fill=BLUE_DARK)
    d.ellipse([p(cx - rad + 11, cy - rad + 11), p(cx + rad - 11, cy + rad - 11)], fill=WHITE)
    d.line([p(318, 318), p(318, 356)], fill=RED, width=int(r(20)))
    for y in (318, 356):
        d.ellipse([p(308, y - 10), p(328, y + 10)], fill=RED)
    d.ellipse([p(307, 371), p(329, 393)], fill=RED)


def icon(size, maskable=False, k=0.78):
    big = size * SS
    s = big / 512
    img = Image.new('RGBA', (big, big), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    if maskable:
        d.rectangle([0, 0, big, big], fill=BLUE)
        # k < 1 keeps the mark inside the maskable safe zone
        off = big * (1 - k) / 2
        draw_mark(d, s, off, off, k)
    else:
        d.rounded_rectangle([0, 0, big - 1, big - 1], radius=112 * s, fill=BLUE)
        draw_mark(d, s)
    return img.resize((size, size), Image.LANCZOS)


def font(name, px):
    for path in (f'/usr/share/fonts/opentype/inter/{name}.otf',
                 '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'):
        try:
            return ImageFont.truetype(path, px)
        except OSError:
            continue
    return ImageFont.load_default()


def wrap(d, text, f, width):
    words, lines, line = text.split(), [], ''
    for w in words:
        t = f'{line} {w}'.strip()
        if d.textlength(t, font=f) <= width:
            line = t
        else:
            lines.append(line)
            line = w
    if line:
        lines.append(line)
    return lines


def og_image():
    W, H = 1200, 630
    img = Image.new('RGB', (W * SS, H * SS), WHITE)
    d = ImageDraw.Draw(img)
    d.rectangle([0, 0, W * SS, 18 * SS], fill=BLUE)
    ic = icon(300).resize((300 * SS, 300 * SS), Image.LANCZOS)
    img.paste(ic, (70 * SS, 165 * SS), ic)
    x = 420 * SS
    title = font('Inter-Bold', 76 * SS)
    body = font('Inter-Regular', 34 * SS)
    small = font('Inter-SemiBold', 28 * SS)
    y = 150 * SS
    for line in wrap(d, 'What Am I Signing?', title, 720 * SS):
        d.text((x, y), line, font=title, fill=INK)
        y += 92 * SS
    y += 14 * SS
    sub = 'Upload or snap a lease, quote or contract. Get the plain-English version, red flags and questions to ask before you sign.'
    for line in wrap(d, sub, body, 720 * SS):
        d.text((x, y), line, font=body, fill=MUTED)
        y += 48 * SS
    y += 26 * SS
    d.text((x, y), 'Free  ·  Runs in your browser  ·  Not legal advice', font=small, fill=BLUE)
    return img.resize((W, H), Image.LANCZOS)


if __name__ == '__main__':
    (ROOT / 'icons').mkdir(exist_ok=True)
    icon(192).save(ROOT / 'icons' / 'icon-192.png', optimize=True)
    icon(512).save(ROOT / 'icons' / 'icon-512.png', optimize=True)
    icon(512, maskable=True).save(ROOT / 'icons' / 'icon-maskable-512.png', optimize=True)
    icon(180, maskable=True, k=0.9).convert('RGB').save(ROOT / 'icons' / 'apple-touch-icon.png', optimize=True)
    og_image().save(ROOT / 'og-image.png', optimize=True)
    print('done')
