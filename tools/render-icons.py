#!/usr/bin/env python3
"""Build the two Avenis icons from the flat scooter mask.

The wordmark and the delivery box are copied from icons/delivenue-512.png.
The scooter shape comes from tools/avenis-mask.png, scaled into the same
slot as the public icon's scooter. Run from the repo root:

    python3 tools/render-icons.py
"""
import os

from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'icons')
INK = (28, 18, 14, 255)


def is_orange(r, g, b):
    return r > 100 and r > g + 30 and r > b + 40


def scooter_slot(original):
    pix = original.load()
    minx, miny, maxx, maxy = 999, 999, -1, -1
    for y in range(175, original.height):
        for x in range(original.width):
            r, g, b, a = pix[x, y]
            if min(r, g, b) > 160 and max(r, g, b) - min(r, g, b) < 40:
                minx, miny = min(minx, x), min(miny, y)
                maxx, maxy = max(maxx, x), max(maxy, y)
    return minx, miny, maxx, maxy


def scaled_scooter(slot):
    mask = Image.open(os.path.join(ROOT, 'tools', 'avenis-mask.png')).convert('L')
    minx, miny, maxx, maxy = slot
    slot_w, slot_h = maxx - minx + 1, maxy - miny + 1
    scale = min(slot_w / mask.width, slot_h / mask.height)
    size = (round(mask.width * scale), round(mask.height * scale))
    sprite = mask.resize(size, Image.Resampling.LANCZOS).point(lambda p: 255 if p >= 128 else 0)
    x0 = minx + (slot_w - size[0]) // 2
    y0 = maxy + 1 - size[1]
    return sprite, x0, y0


def paint(original, sprite, origin, keep_box):
    image = original.copy()
    pix = image.load()
    old = original.load()
    for y in range(175, image.height):
        for x in range(image.width):
            r, g, b, a = old[x, y]
            if keep_box and is_orange(r, g, b):
                continue
            pix[x, y] = (0, 0, 0, 255)
    x0, y0 = origin
    sp = sprite.load()
    for y in range(sprite.height):
        for x in range(sprite.width):
            if sp[x, y] > 128:
                pix[x0 + x, y0 + y] = (255, 255, 255, 255)
    for y in range(image.height):
        for x in range(image.width):
            r, g, b, a = old[x, y]
            if y < 175 or (keep_box and is_orange(r, g, b)):
                pix[x, y] = (r, g, b, a)
    return image


def write_sizes(image, stem):
    image.save(os.path.join(OUT, stem + '-512.png'), optimize=True)
    for size in (192, 180, 32):
        image.resize((size, size), Image.Resampling.LANCZOS).save(
            os.path.join(OUT, f'{stem}-{size}.png'), optimize=True)


def header_marks(image):
    bare = image.crop((0, 175, image.width, image.height)).convert('RGBA')
    pix = bare.load()
    for y in range(bare.height):
        for x in range(bare.width):
            r, g, b, a = pix[x, y]
            if r < 16 and g < 16 and b < 16:
                pix[x, y] = (0, 0, 0, 0)
    crop = bare.crop(bare.getbbox())
    crop.save(os.path.join(OUT, 'logo-sport.png'), optimize=True)
    ink = crop.copy()
    ip = ink.load()
    for y in range(ink.height):
        for x in range(ink.width):
            r, g, b, a = ip[x, y]
            if a < 10 or is_orange(r, g, b):
                continue
            ip[x, y] = (INK[0], INK[1], INK[2], a)
    ink.save(os.path.join(OUT, 'logo-sport-ink.png'), optimize=True)


def compose():
    original = Image.open(os.path.join(OUT, 'delivenue-512.png')).convert('RGBA')
    sprite, x0, y0 = scaled_scooter(scooter_slot(original))
    with_box = paint(original, sprite, (x0, y0), True)
    plain = paint(original, sprite, (x0, y0), False)
    write_sizes(with_box, 'avenis-box')
    write_sizes(plain, 'avenis-plain')
    header_marks(with_box)
    print('wrote Avenis icons at', x0, y0, sprite.size)


if __name__ == '__main__':
    compose()
