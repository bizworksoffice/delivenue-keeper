#!/usr/bin/env python3
"""Replace only the scooter in the public icon with an Avenis 125 side view.

The wordmark and the delivery box are copied from icons/delivenue-512.png.
Run from the repo root: python3 tools/render-icons.py
"""
import io
import os

import cairosvg
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'icons')
INK = (28, 18, 14, 255)

# Drawn in the 512 icon's pixel space, in the same slot as the old scooter.
# Front wheel is the larger 12-inch one. The lamp cutout stays inside the cowl.
BIKE = '''<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512">
  <g fill="#ffffff">
    <path fill-rule="evenodd" d="M168 400 m-44 0 a44 44 0 1 0 88 0 a44 44 0 1 0 -88 0 M168 400 m-16 0 a16 16 0 1 0 32 0 a16 16 0 1 0 -32 0"/>
    <path fill-rule="evenodd" d="M365 392 m-52 0 a52 52 0 1 0 104 0 a52 52 0 1 0 -104 0 M365 392 m-19 0 a19 19 0 1 0 38 0 a19 19 0 1 0 -38 0"/>
    <path fill-rule="evenodd" d="
      M 130 318
      L 205 334
      L 258 338
      L 276 360
      L 322 364
      L 356 336
      L 338 272
      L 350 240
      L 370 230
      L 386 248
      L 406 312
      L 430 346
      L 400 358
      L 330 346
      L 290 368
      L 220 364
      L 185 376
      L 160 358
      L 136 334
      Z
      M 374 300 L 398 318 L 390 330 L 366 312 Z
    "/>
    <circle cx="360" cy="218" r="10"/>
    <path d="M354 226 L346 254 L366 250 L360 224 Z"/>
  </g>
</svg>'''


def is_orange(r, g, b):
    return r > 100 and r > g + 30 and r > b + 40


def compose():
    png = cairosvg.svg2png(bytestring=BIKE.encode('utf-8'), output_width=512, output_height=512)
    bike = Image.open(io.BytesIO(png)).convert('RGBA')
    original = Image.open(os.path.join(OUT, 'delivenue-512.png')).convert('RGBA')
    image = original.copy()
    pix = image.load()
    old = original.load()
    width, height = image.size
    for y in range(175, height):
        for x in range(width):
            r, g, b, a = old[x, y]
            if not is_orange(r, g, b):
                pix[x, y] = (0, 0, 0, 255)
    image.paste(bike, (0, 0), bike)
    for y in range(height):
        for x in range(width):
            r, g, b, a = old[x, y]
            if y < 175 or is_orange(r, g, b):
                pix[x, y] = (r, g, b, a)
    image.save(os.path.join(OUT, 'avenis-512.png'), optimize=True)
    for size, name in ((192, 'avenis-192.png'), (180, 'avenis-180.png'), (32, 'avenis-32.png')):
        image.resize((size, size), Image.Resampling.LANCZOS).save(os.path.join(OUT, name), optimize=True)

    # Header marks use the same bike and box, without the wordmark.
    bare = image.crop((0, 175, width, height)).convert('RGBA')
    bp = bare.load()
    for y in range(bare.height):
        for x in range(bare.width):
            r, g, b, a = bp[x, y]
            if r < 16 and g < 16 and b < 16:
                bp[x, y] = (0, 0, 0, 0)
    crop = bare.crop(bare.getbbox())
    crop.save(os.path.join(OUT, 'logo-sport.png'), optimize=True)
    ink = crop.copy()
    ip = ink.load()
    for y in range(ink.height):
        for x in range(ink.width):
            r, g, b, a = ip[x, y]
            if a < 10:
                continue
            if is_orange(r, g, b):
                continue
            ip[x, y] = (INK[0], INK[1], INK[2], a)
    ink.save(os.path.join(OUT, 'logo-sport-ink.png'), optimize=True)
    print('wrote the Avenis icon and header marks')


if __name__ == '__main__':
    compose()
