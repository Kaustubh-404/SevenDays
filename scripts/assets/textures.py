#!/usr/bin/env python3
"""Process the CC0 textures (asset-pack/textures) into apps/web/public/{fx,paper}/ (brief §2.3, §7 budgets).

    python3 scripts/assets/textures.py [--src /downloads/kiroween/plans/ui-overhaul/asset-pack/textures]

- grain.webp: the Kodak Ultramax 400 scan, high-passed to mid-grey, made tileable, 256 px, ≤ 20 KB.
- paper-*.webp: luminance-only paper grain (multiplied over --paper / --kraft in CSS), tileable, ≤ 60 KB each.
- tape-strip.webp: torn tape with the opacity map as alpha.
"""
import argparse, os
from PIL import Image, ImageFilter, ImageOps, ImageChops

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
PUB = os.path.join(ROOT, "apps/web/public")

def tileable(im):
    """Mirror-free seamless tile: blend the image with a half-offset copy through a radial-ish mask."""
    w, h = im.size
    off = ImageChops.offset(im, w // 2, h // 2)
    mask = Image.new("L", (w, h), 0)
    px = mask.load()
    for y in range(h):
        for x in range(w):
            dx = abs(x - w / 2) / (w / 2); dy = abs(y - h / 2) / (h / 2)
            px[x, y] = int(255 * max(0.0, 1 - max(dx, dy)) ** 0.8)
    return Image.composite(im, off, mask)

def highpass(gray, radius):
    blur = gray.filter(ImageFilter.GaussianBlur(radius))
    return ImageChops.add(ImageChops.subtract(gray, blur, 1, 128), Image.new("L", gray.size, 0))

def save(im, path, q, budget_kb):
    while True:
        im.save(path, "WEBP", quality=q, method=6)
        kb = os.path.getsize(path) / 1024
        if kb <= budget_kb or q <= 20:
            print(f"{os.path.relpath(path, ROOT)}  {im.size[0]}x{im.size[1]}  q{q}  {kb:.1f} KB"); return
        q -= 8

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--src", default="/downloads/kiroween/plans/ui-overhaul/asset-pack/textures")
    a = ap.parse_args(); src = a.src
    os.makedirs(os.path.join(PUB, "fx"), exist_ok=True); os.makedirs(os.path.join(PUB, "paper"), exist_ok=True)

    g = Image.open(os.path.join(src, "film-grain-kodak-ultramax400-crop.jpg")).convert("L")
    g = g.crop((1200, 800, 1200 + 960, 800 + 960)).resize((256, 256), Image.LANCZOS)
    g = ImageOps.autocontrast(highpass(g, 6), cutoff=1)
    save(tileable(g), os.path.join(PUB, "fx/grain.webp"), 60, 19)

    # Paper: fibre detail only (a small high-pass radius drops the big crumple shapes that read as marble), at very
    # low contrast around a light base, multiplied over --paper / --kraft in CSS and shown at a large tile size
    # (--paper-tile) so it reads as plain paper at arm's length.
    for name, out, size, radius, amount in (("Paper003_Color.jpg", "paper-label.webp", 512, 5, 0.07),
                                             ("Paper006_Color.jpg", "paper-kraft.webp", 384, 4, 0.10),
                                             ("CardboardSet001_Color.jpg", "paper-card.webp", 512, 5, 0.06)):
        p = Image.open(os.path.join(src, name)).convert("L").resize((size, size), Image.LANCZOS)
        p = ImageOps.autocontrast(highpass(p, radius), cutoff=1)
        p = Image.eval(p, lambda v, a=amount: int(236 + (v - 128) * a))
        save(tileable(p), os.path.join(PUB, "paper", out), 70, 60)

    t = Image.open(os.path.join(src, "Tape005_Color.jpg")).convert("RGB").resize((512, 512), Image.LANCZOS)
    m = Image.open(os.path.join(src, "Tape005_Opacity.jpg")).convert("L").resize((512, 512), Image.LANCZOS)
    t.putalpha(m)
    save(t, os.path.join(PUB, "paper/tape-strip.webp"), 70, 60)

if __name__ == "__main__":
    main()
