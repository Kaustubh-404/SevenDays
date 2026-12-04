#!/usr/bin/env python3
"""Subset and instance the UI fonts (docs/design/ui-brief.md §2.2) into apps/web/src/styles/fonts/.

    python3 scripts/assets/fonts.py [--src /downloads/kiroween/plans/ui-overhaul/asset-pack/fonts]

Needs fontTools + brotli. DSEG7 is copied unmodified (OFL Reserved Font Name). OG fonts (TTF, for next/og) go to
apps/web/src/assets/og-fonts/.
"""
import argparse, os, shutil, sys
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer
from fontTools import subset

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
OUT = os.path.join(ROOT, "apps/web/src/styles/fonts")
OG = os.path.join(ROOT, "apps/web/src/assets/og-fonts")
LIC = os.path.join(ROOT, "apps/web/public/fonts/LICENSES")

LATIN = "U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20B9,U+2122,U+2190,U+2192,U+2212,U+2713,U+27EB,U+25B6,U+25C0,U+25A0,U+25CF,U+2022,U+00B7,U+27EA,U+FEFF,U+FFFD"
HAND = "U+0000-00FF,U+2018-201D,U+2026,U+2713,U+2014"
DEVA = "U+0900-097F,U+1CD0-1CF9,U+200C-200D,U+20A8,U+20B9,U+25CC,U+A830-A839,U+A8E0-A8FF,U+0020-002F,U+0030-0039,U+003A-0040"

def ranges(spec):
    out = []
    for part in spec.split(","):
        part = part.strip().replace("U+", "")
        if "-" in part:
            a, b = part.split("-"); out.extend(range(int(a, 16), int(b, 16) + 1))
        else:
            out.append(int(part, 16))
    return out

def _reload(font):
    import io
    buf = io.BytesIO(); font.flavor = None; font.save(buf); buf.seek(0)
    return TTFont(buf)

def sub(font, uni, path, flavor="woff2", features=("*",)):
    font = _reload(font)
    if uni == "ALL":  # OG fonts: keep every glyph the face has (names in cards may use any Latin script)
        uni = ",".join(f"U+{c:04X}" for c in font.getBestCmap().keys())
    opts = subset.Options()
    opts.flavor = flavor
    opts.layout_features = list(features)
    opts.name_IDs = ["*"]
    opts.notdef_outline = True
    opts.drop_tables += ["DSIG"]
    s = subset.Subsetter(opts)
    s.populate(unicodes=ranges(uni))
    s.subset(font)
    font.flavor = flavor
    font.save(path)
    print(f"{os.path.relpath(path, ROOT)}  {os.path.getsize(path)/1024:.1f} KB")

def load(src, name):
    return TTFont(os.path.join(src, name))

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--src", default="/downloads/kiroween/plans/ui-overhaul/asset-pack/fonts")
    a = ap.parse_args()
    os.makedirs(OUT, exist_ok=True); os.makedirs(OG, exist_ok=True); os.makedirs(LIC, exist_ok=True)
    src = a.src

    f = load(src, "AnekLatin[wdth,wght].ttf")
    f = instancer.instantiateVariableFont(f, {"wdth": (75, 100), "wght": (400, 700)})
    sub(f, LATIN, os.path.join(OUT, "AnekLatin-var.woff2"), features=("kern", "liga", "locl", "tnum", "pnum", "case", "ccmp", "mark", "mkmk"))

    for w in (400, 600):
        f = load(src, "AnekDevanagari[wdth,wght].ttf")
        f = instancer.instantiateVariableFont(f, {"wdth": 100, "wght": w})
        sub(f, DEVA, os.path.join(OUT, f"AnekDevanagari-{w}.woff2"))

    sub(load(src, "YatraOne-Regular.ttf"), LATIN, os.path.join(OUT, "YatraOne-latin.woff2"))
    sub(load(src, "YatraOne-Regular.ttf"), DEVA, os.path.join(OUT, "YatraOne-deva.woff2"))

    sub(load(src, "Sixtyfour[BLED,SCAN].ttf"), LATIN, os.path.join(OUT, "Sixtyfour-var.woff2"))

    f = load(src, "ShantellSans[BNCE,INFM,SPAC,wght].ttf")
    f = instancer.instantiateVariableFont(f, {"wght": 500, "INFM": 100, "SPAC": 0, "BNCE": 50})  # static: the BNCE axis costs ~40 KB
    sub(f, HAND, os.path.join(OUT, "ShantellSans-hand.woff2"), features=("kern", "liga", "locl"))

    for n, w in (("Kalam-Regular.ttf", 400), ("Kalam-Bold.ttf", 700)):
        sub(load(src, n), DEVA + "," + LATIN, os.path.join(OUT, f"Kalam-{w}.woff2"))

    for n in ("DSEG7Classic-Regular.woff2", "DSEG7Classic-Bold.woff2"):
        shutil.copyfile(os.path.join(src, n), os.path.join(OUT, n))
        print(f"{n} copied unmodified")

    # OG (next/og / satori needs TTF/OTF/WOFF; static instances only)
    for wght in (400, 700):
        f = load(src, "AnekLatin[wdth,wght].ttf")
        f = instancer.instantiateVariableFont(f, {"wdth": 100 if wght == 400 else 87.5, "wght": wght})
        sub(f, "ALL", os.path.join(OG, f"AnekLatin-{wght}.ttf"), flavor=None)
    f = load(src, "Sixtyfour[BLED,SCAN].ttf")
    f = instancer.instantiateVariableFont(f, {"BLED": 0, "SCAN": 0})
    sub(f, "ALL", os.path.join(OG, "Sixtyfour.ttf"), flavor=None)
    sub(load(src, "YatraOne-Regular.ttf"), "ALL", os.path.join(OG, "YatraOne.ttf"), flavor=None)
    f = load(src, "ShantellSans[BNCE,INFM,SPAC,wght].ttf")
    f = instancer.instantiateVariableFont(f, {"wght": 500, "INFM": 100, "SPAC": 0, "BNCE": 50})
    sub(f, "ALL", os.path.join(OG, "ShantellSans.ttf"), flavor=None)

    for lic in os.listdir(os.path.join(src, "LICENSES")):
        shutil.copyfile(os.path.join(src, "LICENSES", lic), os.path.join(LIC, lic))

if __name__ == "__main__":
    main()
