#!/usr/bin/env python3
"""Process the team's SHOOT_LIST captures from plans/ui-overhaul/raw/ into apps/web/public/capture/ and record them in
apps/web/src/lib/captures.json (the registry the objects read; a missing capture keeps its grey placeholder).

    python3 scripts/assets/captures.py [--raw DIR] [--only C1,R1,...] [--list]

Files are matched by their SHOOT_LIST id at the start of the name (case-insensitive): `C1_steady.mov`, `r2.jpg`,
`S4-pumpkin.png`, `S4_sheet.jpg`, `V1-front.heic`… Uses ffmpeg + Pillow (+ potrace for S4). Re-runnable: it rebuilds
whatever is in raw/ and leaves other registry entries alone.

Budgets (brief §7): flame sprite ≤ 60 KB, hero loop ≤ 200 KB, phone hero ≤ 120 KB, row thumbnails ≤ 15 KB.
"""
import argparse, glob, json, os, re, shutil, subprocess, sys, tempfile

from PIL import Image, ImageChops, ImageEnhance, ImageFilter, ImageOps

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
PUB = os.path.join(ROOT, "apps/web/public/capture")
REG = os.path.join(ROOT, "apps/web/src/lib/captures.json")
VIDEO = (".mp4", ".mov", ".m4v", ".webm", ".mkv", ".avi")
IMAGE = (".jpg", ".jpeg", ".png", ".webp", ".heic", ".heif", ".tif", ".tiff", ".bmp")

COSTUMES = {  # S4 file-name words -> contract costume ids (@sd/contracts)
    "bedsheet": "bedsheet_ghost", "ghost": "bedsheet_ghost", "pumpkin": "pumpkin", "vampire": "vampire",
    "witch": "witch", "skeleton": "skeleton", "skull": "skeleton", "mummy": "mummy", "zombie": "zombie",
    "cat": "black_cat", "bat": "bat", "scarecrow": "scarecrow", "wisp": "diya_spirit", "lantern": "diya_spirit",
    "flame": "diya_spirit", "vhs": "vhs_head", "cassette": "vhs_head",
}
C5_STATES = {"tall": "C5-tall", "lean": "C5-lean", "glow": "C5-glow", "smoke": "C5-glow", "cold": "C5-cold"}


def run(*cmd):
    subprocess.run(cmd, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)


def kb(p):
    return os.path.getsize(p) / 1024


def files_for(raw, cid):
    out = []
    for f in sorted(os.listdir(raw)):
        if re.match(rf"^{re.escape(cid)}(?![0-9])", f, re.I) and not f.startswith("."):
            out.append(os.path.join(raw, f))
    return out


def open_image(path):
    if path.lower().endswith((".heic", ".heif")):
        tmp = tempfile.mktemp(suffix=".png")
        run("ffmpeg", "-v", "error", "-y", "-i", path, tmp)
        path = tmp
    im = Image.open(path)
    return ImageOps.exif_transpose(im).convert("RGB")  # strips EXIF (incl. GPS) on save


def save_web(im, base, budget_kb, widths=(None,)):
    """Save AVIF + WebP at the largest width that fits the budget (quality steps down first)."""
    out = {}
    for fmt in ("avif", "webp"):
        q = 62 if fmt == "avif" else 72
        path = f"{base}.{fmt}"
        while True:
            im.save(path, fmt.upper(), quality=q, **({"method": 6} if fmt == "webp" else {}))
            if kb(path) <= budget_kb or q <= 28:
                break
            q -= 6
        out[fmt] = "/" + os.path.relpath(path, os.path.join(ROOT, "apps/web/public"))
    return out


def crop_ratio(im, ratio):
    w, h = im.size
    if w / h > ratio:
        nw = int(h * ratio)
        return im.crop(((w - nw) // 2, 0, (w - nw) // 2 + nw, h))
    nh = int(w / ratio)
    return im.crop((0, (h - nh) // 2, w, (h - nh) // 2 + nh))


def video_frames(path, start, count, fps, w, h):
    tmp = tempfile.mkdtemp()
    x0, y0, x1, y1 = FLAME_BOX
    vf = f"fps={fps},crop={x1 - x0}:{y1 - y0}:{x0}:{y0},scale={w}:{h}:flags=lanczos"
    run("ffmpeg", "-v", "error", "-y", "-ss", str(start), "-i", path, "-vf", vf, "-frames:v", str(count),
        os.path.join(tmp, "f%03d.png"))
    return [feather(Image.open(p).convert("RGB")) for p in sorted(glob.glob(os.path.join(tmp, "f*.png")))]


def duration(path):
    r = subprocess.run(["ffmpeg", "-i", path], capture_output=True, text=True)
    m = re.search(r"Duration: (\d+):(\d+):([\d.]+)", r.stderr)
    return int(m[1]) * 3600 + int(m[2]) * 60 + float(m[3]) if m else 0.0


# The candle clips are 1080x1920 with the flame above a tealight on a warm bokeh background, so blending can't drop
# the background out. Crop tight on the flame + wick + the top of the wax (9:16 box) and fade the edges with a
# feathered elliptical alpha mask, so no rectangle shows on any surface.
FLAME_BOX = (304, 360, 776, 1200)  # x0, y0, x1, y1 in the 1080x1920 frame


def flame_cut(im):
    """RGB frame (any size) -> RGBA cut-out of FLAME_BOX with feathered edges."""
    w, h = im.size
    sx, sy = w / 1080, h / 1920
    box = tuple(int(v * (sx if i % 2 == 0 else sy)) for i, v in enumerate(FLAME_BOX))
    return feather(im.crop(box))


_MASKS = {}


def feather(im):
    w, h = im.size
    if (w, h) not in _MASKS:
        m = Image.new("L", (w, h), 0)
        px = m.load()
        for y in range(h):
            for x in range(w):
                dx = (x - w / 2) / (w / 2)
                dy = (y - h * 0.52) / (h * 0.5)
                r = (dx * dx + dy * dy) ** 0.5
                px[x, y] = int(255 * max(0.0, min(1.0, (1.0 - r) / 0.45)) ** 1.6)
        _MASKS[(w, h)] = m
    # luminance key: the out-of-focus background (dark olive, luma ~30-70) drops out, the flame and wax stay
    luma = im.convert("L").point(lambda v: int(255 * max(0.0, min(1.0, (v - 62) / 48)) ** 1.2))
    alpha = ImageChops.multiply(_MASKS[(w, h)], luma)
    out = im.convert("RGBA")
    out.putalpha(alpha)
    return out


def flame_levels(im):
    return flame_cut(im)


def strip(frames, path, budget_kb):
    w, h = frames[0].size
    sheet = Image.new("RGBA", (w * len(frames), h), (0, 0, 0, 0))
    for i, f in enumerate(frames):
        sheet.paste(f, (i * w, 0))
    q = 70
    while True:
        sheet.save(path, "WEBP", quality=q, method=6, alpha_quality=80)
        if kb(path) <= budget_kb or q <= 25:
            break
        q -= 5
    return {"src": "/" + os.path.relpath(path, os.path.join(ROOT, "apps/web/public")), "frames": len(frames), "w": w, "h": h}


def do_flame(reg, raw, cid, frames=24, budget=60):
    src = files_for(raw, cid)
    vids = [f for f in src if f.lower().endswith(VIDEO)]
    if not vids:
        return
    v = vids[0]
    d = duration(v)
    # C1: a steady stretch from the middle; C3 (blow-out) and C4 (lighting) keep their event, which sits early-mid
    start = max(0.0, d / 2 - 1.0) if cid in ("C1", "C2") else max(0.0, d * 0.25)
    fr = video_frames(v, start, frames, 24, 72, 128)
    reg[cid] = strip(fr, os.path.join(PUB, f"{cid.lower()}-sprite.webp"), budget)
    if False:  # hero loop: an mp4 can't carry the feathered alpha, and nothing uses it yet
        hero = os.path.join(PUB, "c1-hero.mp4")
        run("ffmpeg", "-v", "error", "-y", "-ss", str(start), "-t", "2", "-i", v, "-an", "-vf",
            "crop='min(iw,ih*9/16)':'min(ih,iw*16/9)',scale=270:480,fps=24", "-c:v", "libx264", "-crf", "30",
            "-preset", "slow", "-pix_fmt", "yuv420p", "-movflags", "+faststart", hero)
        reg["C1-hero"] = "/capture/c1-hero.mp4" if kb(hero) <= 200 else None
    print(f"{cid}: {os.path.basename(v)} -> sprite {kb(os.path.join(PUB, cid.lower() + '-sprite.webp')):.1f} KB")


def do_c5(reg, raw):
    for f in files_for(raw, "C5"):
        if not f.lower().endswith(IMAGE):
            continue
        name = os.path.basename(f).lower()
        key = next((v for k, v in C5_STATES.items() if k in name), None)
        if not key:
            print(f"C5: {name}: no state word (tall/lean/glow/cold) in the name, skipped")
            continue
        im = flame_cut(open_image(f).resize((1080, 1920), Image.LANCZOS)).resize((180, 320), Image.LANCZOS)
        out = save_web(im, os.path.join(PUB, key.lower()), 15)
        reg[key] = {**out, "w": 180, "h": 320}
        print(f"{key}: {name}")


def grade(im, warm):
    im = crop_ratio(im, 3 / 2)
    if warm:  # ~3000 K, blacks to #110C09, highlights towards #FFE7B0
        r, g, b = im.split()
        im = Image.merge("RGB", (r.point(lambda v: min(255, int(v * 1.06))), g, b.point(lambda v: int(v * 0.82))))
        lo, hi = (17, 12, 9), (255, 231, 176)
    else:  # ~6500 K look, slightly desaturated, shadows to #06080D
        im = ImageEnhance.Color(im).enhance(0.8)
        r, g, b = im.split()
        im = Image.merge("RGB", (r.point(lambda v: int(v * 0.9)), g, b.point(lambda v: min(255, int(v * 1.08)))))
        lo, hi = (6, 8, 13), (220, 232, 255)
    chans = []
    for c, l, h in zip(im.split(), lo, hi):
        chans.append(c.point(lambda v, l=l, h=h: int(l + (h - l) * v / 255)))
    return Image.merge("RGB", chans)


def do_room(reg, raw, cid):
    imgs = [f for f in files_for(raw, cid) if f.lower().endswith(IMAGE)]
    if not imgs:
        return
    im = grade(open_image(imgs[0]), warm=cid == "R2")
    big = im.resize((1600, 1067), Image.LANCZOS)
    small = im.resize((900, 600), Image.LANCZOS)
    out = save_web(big, os.path.join(PUB, f"{cid.lower()}-1600"), 220)
    out_s = save_web(small, os.path.join(PUB, f"{cid.lower()}-900"), 120)
    reg[cid] = {**out, "small": out_s, "w": 1600, "h": 1067}
    print(f"{cid}: {os.path.basename(imgs[0])}")


def do_s4(reg, raw):
    if not shutil.which("potrace"):
        print("S4: potrace missing")
        return
    reg.setdefault("S4", {})
    os.makedirs(os.path.join(ROOT, "apps/web/public/costumes"), exist_ok=True)
    for f in files_for(raw, "S4"):
        if not f.lower().endswith(IMAGE):
            continue
        name = os.path.basename(f).lower()
        cid = next((v for k, v in COSTUMES.items() if k in name), None)
        if not cid:
            print(f"S4: {name}: no costume word in the name, skipped (sheets need splitting by hand)")
            continue
        im = ImageOps.grayscale(open_image(f))
        im = ImageOps.autocontrast(im.filter(ImageFilter.MedianFilter(3)), cutoff=2)
        bw = im.point(lambda v: 0 if v < 128 else 255, "1")
        bbox = ImageOps.invert(bw.convert("L")).getbbox()
        if bbox:
            bw = bw.crop(bbox)
        bw.thumbnail((600, 800))
        tmp = tempfile.mktemp(suffix=".pbm")
        bw.save(tmp)
        out = os.path.join(ROOT, "apps/web/public/costumes", f"{cid}.svg")
        run("potrace", tmp, "-s", "-o", out, "--turdsize", "20", "--alphamax", "1.1")
        reg["S4"][cid] = f"/costumes/{cid}.svg"
        print(f"S4 {cid}: {name} -> {kb(out):.1f} KB")


def do_v1(reg, raw):
    imgs = [f for f in files_for(raw, "V1") if f.lower().endswith(IMAGE)]
    if not imgs:
        return
    im = crop_ratio(open_image(imgs[0]), 1.6).resize((800, 500), Image.LANCZOS)
    out = save_web(im, os.path.join(PUB, "v1"), 60)
    reg["V1"] = {**out, "w": 800, "h": 500}
    print(f"V1: {os.path.basename(imgs[0])}")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--raw", default="/downloads/kiroween/plans/ui-overhaul/raw")
    ap.add_argument("--only", default="")
    ap.add_argument("--list", action="store_true")
    a = ap.parse_args()
    if not os.path.isdir(a.raw):
        sys.exit(f"no raw dir {a.raw}")
    if a.list:
        for f in sorted(os.listdir(a.raw)):
            print(f)
        return
    os.makedirs(PUB, exist_ok=True)
    reg = json.load(open(REG))
    only = set(x.strip().upper() for x in a.only.split(",") if x.strip())
    want = lambda k: not only or k in only
    if want("C1"): do_flame(reg, a.raw, "C1")
    if want("C2"): do_flame(reg, a.raw, "C2")
    if want("C3"): do_flame(reg, a.raw, "C3", frames=12, budget=40)
    if want("C4"): do_flame(reg, a.raw, "C4", frames=10, budget=40)
    if want("C5"): do_c5(reg, a.raw)
    if want("R1"): do_room(reg, a.raw, "R1")
    if want("R2"): do_room(reg, a.raw, "R2")
    if want("S4"): do_s4(reg, a.raw)
    if want("V1"): do_v1(reg, a.raw)
    with open(REG, "w") as fh:
        json.dump(reg, fh, indent=2, ensure_ascii=False)
        fh.write("\n")


if __name__ == "__main__":
    main()
