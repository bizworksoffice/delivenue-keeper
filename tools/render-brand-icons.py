#!/usr/bin/env python3
"""Draw the paid Avenis icons and header silhouettes.

The free icon files (icons/delivenue-*.png, apple-touch-icon.png, favicon-*.png)
are not written. Requires rsvg-convert.
"""
import os
import subprocess
from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "icons", "src")
ICON_DIR = os.path.join(ROOT, "icons")
os.makedirs(SRC, exist_ok=True)

BAND = (194, 65, 12, 255)  # #c2410c, the app accent
BOX = (167, 82, 0, 255)
INK = (24, 16, 8, 255)


def smooth(pts):
    n = len(pts)
    parts = []
    for i in range(n):
        p0 = pts[(i - 1) % n]
        p1 = pts[i]
        p2 = pts[(i + 1) % n]
        p3 = pts[(i + 2) % n]
        c1 = (p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6)
        c2 = (p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6)
        if i == 0:
            parts.append(f"M {p1[0]:.1f} {p1[1]:.1f}")
        parts.append(f"C {c1[0]:.1f} {c1[1]:.1f} {c2[0]:.1f} {c2[1]:.1f} {p2[0]:.1f} {p2[1]:.1f}")
    parts.append("Z")
    return " ".join(parts)


# Side view facing right: upswept tail, long seat, sharp cowl, beak fender,
# larger front wheel. Not a trace of a photograph.
AVENIS_PTS = [
    (132, 312), (114, 274), (128, 232), (104, 188),
    (156, 174), (210, 184), (290, 198), (340, 192),
    (358, 220), (348, 262), (440, 270), (472, 226),
    (500, 164), (552, 144), (604, 166), (646, 208),
    (612, 230), (572, 246), (536, 292), (460, 304),
    (280, 308), (214, 292), (176, 318), (148, 300),
]
LAMP = "M 528 168 L 586 186 L 574 232 L 520 210 Z"

AVENIS_SVG = f'''<svg xmlns="http://www.w3.org/2000/svg" width="780" height="470" viewBox="0 0 780 470">
  <circle cx="200" cy="338" r="50" fill="none" stroke="#fff" stroke-width="44"/>
  <circle cx="200" cy="338" r="11" fill="#fff"/>
  <circle cx="560" cy="328" r="58" fill="none" stroke="#fff" stroke-width="52"/>
  <circle cx="560" cy="328" r="13" fill="#fff"/>
  <path fill="#fff" fill-rule="evenodd" d="{smooth(AVENIS_PTS)} {LAMP}"/>
  <path fill="#fff" d="M 558 136 L 574 78 H 592 L 578 136 Z"/>
  <circle cx="588" cy="68" r="16" fill="#fff"/>
  <rect x="118" y="148" width="112" height="96" rx="12" fill="#a75200"/>
  <rect x="150" y="126" width="48" height="28" rx="9" fill="#a75200"/>
  <rect x="132" y="192" width="84" height="7" rx="2" fill="#6a3400"/>
</svg>'''

BICYCLE_SVG = '''<svg xmlns="http://www.w3.org/2000/svg" width="460" height="260" viewBox="0 0 460 260">
  <circle cx="92" cy="176" r="58" fill="none" stroke="#fff" stroke-width="16"/>
  <circle cx="92" cy="176" r="7" fill="#fff"/>
  <circle cx="352" cy="176" r="58" fill="none" stroke="#fff" stroke-width="16"/>
  <circle cx="352" cy="176" r="7" fill="#fff"/>
  <path d="M92 176 L168 176 L214 86 L292 176 L352 176" fill="none" stroke="#fff" stroke-width="14" stroke-linejoin="round" stroke-linecap="round"/>
  <path d="M214 86 H292" fill="none" stroke="#fff" stroke-width="14" stroke-linecap="round"/>
  <path d="M292 86 L338 46" fill="none" stroke="#fff" stroke-width="14" stroke-linecap="round"/>
  <path d="M314 46 H368" fill="none" stroke="#fff" stroke-width="12" stroke-linecap="round"/>
  <path d="M188 78 H236" fill="none" stroke="#fff" stroke-width="12" stroke-linecap="round"/>
  <rect x="28" y="96" width="78" height="58" rx="8" fill="#a75200"/>
  <rect x="48" y="82" width="36" height="18" rx="6" fill="#a75200"/>
</svg>'''

KEI_SVG = '''<svg xmlns="http://www.w3.org/2000/svg" width="480" height="250" viewBox="0 0 480 250">
  <circle cx="118" cy="186" r="36" fill="none" stroke="#fff" stroke-width="14"/>
  <circle cx="118" cy="186" r="6" fill="#fff"/>
  <circle cx="360" cy="186" r="36" fill="none" stroke="#fff" stroke-width="14"/>
  <circle cx="360" cy="186" r="6" fill="#fff"/>
  <path fill="#fff" fill-rule="evenodd" d="
    M 36 168 L 40 92 Q 46 48 92 48 L 300 48 L 392 78 L 430 104 L 438 168
    Q 438 176 420 176 L 400 176 L 392 168 L 148 168 L 140 176 L 56 176 Q 36 176 36 168 Z
    M 78 72 H 248 Q 262 72 262 86 V 112 H 70 V 86 Q 70 72 78 72 Z
    M 286 78 L 360 100 L 360 118 L 276 118 Z"/>
</svg>'''


def render_svg(svg, name, width):
    svg_path = os.path.join(SRC, name + ".svg")
    png_path = os.path.join(SRC, "." + name + ".render.png")
    with open(svg_path, "w", encoding="utf-8") as handle:
        handle.write(svg)
    subprocess.check_call(["rsvg-convert", "-w", str(width), svg_path, "-o", png_path])
    image = Image.open(png_path).convert("RGBA")
    image.load()
    os.remove(png_path)
    return image


def trim(im, pad=8):
    bbox = im.getbbox()
    if not bbox:
        return im
    x0, y0, x1, y1 = bbox
    return im.crop((
        max(0, x0 - pad),
        max(0, y0 - pad),
        min(im.width, x1 + pad),
        min(im.height, y1 + pad),
    ))


def to_ink(im):
    out = Image.new("RGBA", im.size, (0, 0, 0, 0))
    src = im.load()
    dst = out.load()
    for y in range(im.height):
        for x in range(im.width):
            r, g, b, a = src[x, y]
            if a < 8:
                continue
            if r > g + 25 and r > 90 and g < 170:
                dst[x, y] = (BOX[0], BOX[1], BOX[2], a)
            else:
                dst[x, y] = (INK[0], INK[1], INK[2], a)
    return out


def place(canvas, im, cx, cy, max_w, max_h):
    scale = min(max_w / im.width, max_h / im.height)
    nw = max(1, int(round(im.width * scale)))
    nh = max(1, int(round(im.height * scale)))
    resized = im.resize((nw, nh), Image.Resampling.LANCZOS)
    canvas.alpha_composite(resized, (int(cx - nw / 2), int(cy - nh / 2)))


def wordmark():
    im = Image.open(os.path.join(ICON_DIR, "delivenue-512.png")).convert("RGBA")
    crop = im.crop((55, 78, 465, 162))
    out = Image.new("RGBA", crop.size, (0, 0, 0, 0))
    src = crop.load()
    dst = out.load()
    for y in range(crop.height):
        for x in range(crop.width):
            r, g, b, a = src[x, y]
            if r > 210 and g > 210 and b > 210:
                dst[x, y] = (255, 255, 255, 255)
            elif r > 160 and g > 160 and b > 160 and abs(r - g) < 20:
                dst[x, y] = (255, 255, 255, int((r + g + b) / 3))
    return trim(out, 2)


def step_from_original():
    """The current free-icon scooter, kept as the step-through header choice."""
    im = Image.open(os.path.join(ICON_DIR, "delivenue-512.png")).convert("RGBA")
    crop = im.crop((88, 200, 430, 460))
    out = Image.new("RGBA", crop.size, (0, 0, 0, 0))
    src = crop.load()
    dst = out.load()
    for y in range(crop.height):
        for x in range(crop.width):
            r, g, b, a = src[x, y]
            if a < 10 or (r < 40 and g < 40 and b < 40):
                continue
            if r > g + 30 and r > 80:
                dst[x, y] = (BOX[0], BOX[1], BOX[2], 255 if r > 140 else min(255, int(r * 1.4)))
            elif r > 180 and g > 180 and b > 180:
                dst[x, y] = (255, 255, 255, 255)
            elif r > 70:
                dst[x, y] = (255, 255, 255, min(255, int((r + g + b) / 2)))
    return trim(out, 4)


def icon_standard(avenis, word):
    canvas = Image.new("RGBA", (512, 512), (0, 0, 0, 255))
    place(canvas, word, 256, 118, 400, 72)
    place(canvas, avenis, 256, 330, 470, 300)
    return canvas


def icon_large(avenis, word):
    canvas = Image.new("RGBA", (512, 512), (0, 0, 0, 255))
    place(canvas, avenis, 256, 200, 490, 360)
    place(canvas, word, 256, 452, 380, 70)
    return canvas


def icon_band(avenis, word):
    canvas = Image.new("RGBA", (512, 512), (0, 0, 0, 255))
    place(canvas, avenis, 256, 190, 470, 340)
    ImageDraw.Draw(canvas).rectangle((0, 408, 512, 512), fill=BAND)
    place(canvas, word, 256, 460, 360, 80)
    return canvas


def save_icon(name, image):
    image.save(os.path.join(ICON_DIR, f"avenis-{name}-512.png"))
    for size in (192, 180, 32):
        image.resize((size, size), Image.Resampling.LANCZOS).save(
            os.path.join(ICON_DIR, f"avenis-{name}-{size}.png")
        )


def main():
    avenis = trim(render_svg(AVENIS_SVG, "avenis", 1600), 12)
    bicycle = trim(render_svg(BICYCLE_SVG, "bicycle", 900), 8)
    kei = trim(render_svg(KEI_SVG, "kei", 900), 8)
    step = step_from_original()
    word = wordmark()
    save_icon("standard", icon_standard(avenis, word))
    save_icon("large", icon_large(avenis, word))
    save_icon("band", icon_band(avenis, word))
    for name, image in (("sport", avenis), ("step", step), ("bicycle", bicycle), ("kei", kei)):
        image.save(os.path.join(ICON_DIR, f"logo-{name}.png"))
        to_ink(image).save(os.path.join(ICON_DIR, f"logo-{name}-ink.png"))
    print("wrote avenis icons and header logos")


if __name__ == "__main__":
    main()
