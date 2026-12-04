#!/usr/bin/env python3
"""Trim the UI sound cues (brief §4, asset manifest Audio) into apps/web/public/sound/ as mono Opus (.webm) + AAC (.m4a).

    python3 scripts/assets/audio.py [--src DIR] [--raw DIR]

For each cue: decode → find the first onset (RMS > 25% of the peak) → take `dur` seconds from 10 ms before it →
high-pass 80 Hz, 5 ms fade-in, fade-out, normalise to −3 dBFS → mono 48 kHz. A team recording in --raw (F1, F4, …)
replaces the placeholder of the same cue when present. Prints the per-codec total (budget: 120 KB).
"""
import argparse, array, os, subprocess, sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
OUT = os.path.join(ROOT, "apps/web/public/sound")

# cue → (placeholder file, team capture id, seconds, extra ffmpeg filter)
CUES = {
    "tape-insert": ("fs216766_tape-insert_PanZen.mp3", "F1", 0.55, ""),
    "tape-eject": ("fs216765_tape-eject_PanZen.mp3", None, 0.6, ""),
    "power-off": ("fs693860_crt-switch-on_Fission9.mp3", None, 0.7, "areverse,"),
    "match": ("fs248236_match-strike_JarredGibb.mp3", "F5", 0.9, ""),
    "chime": ("fs351408_lift-chime_newagesoup.mp3", None, 2.0, ""),
    "paper": ("fs349698_soft-swoosh_Mikes-MultiMedia.mp3", "F6", 0.45, ""),
    "tear": ("fs593146_envelope-tear_21100375.mp3", "F6", 0.6, ""),
    "shutter": ("fs616967_polaroid-click-whirr_TRP.mp3", None, 1.0, ""),
    "rewind": ("fs407721_vcr-rewind_airblock.mp3", None, 1.2, ""),
    "knock": ("chipLay1.ogg", "F8", 0.17, ""),
    "candy": ("chipsHandle1.ogg", "F10", 0.6, ""),
    "seal": ("fs181774_paper-rustle_keweldog.mp3", "F12", 0.3, ""),
    "blowout": ("fs242867_candle-blowout_Reitanna.mp3", None, 0.7, ""),
}

def pcm(path):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", path, "-ac", "1", "-ar", "16000", "-f", "s16le", "-"],
                         capture_output=True, check=True).stdout
    return array.array("h", raw)

def onset(samples, sr=16000):
    win = sr // 100
    rms = []
    for i in range(0, len(samples) - win, win):
        s = samples[i:i + win]
        rms.append((sum(x * x for x in s) / win) ** 0.5)
    if not rms:
        return 0.0
    peak = max(rms)
    for i, r in enumerate(rms):
        if r > 0.25 * peak:
            return max(0.0, i * win / sr - 0.01)
    return 0.0

def find_raw(raw_dir, cid):
    if not raw_dir or not cid or not os.path.isdir(raw_dir):
        return None
    for f in sorted(os.listdir(raw_dir)):
        if f.upper().startswith(cid) and f.lower().endswith((".wav", ".mp3", ".m4a", ".ogg", ".flac")):
            return os.path.join(raw_dir, f)
    return None

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--src", default="/downloads/kiroween/plans/ui-overhaul/asset-pack/audio-placeholders")
    ap.add_argument("--raw", default="/downloads/kiroween/plans/ui-overhaul/raw")
    a = ap.parse_args()
    os.makedirs(OUT, exist_ok=True)
    totals = {"webm": 0, "m4a": 0}
    for cue, (file, cid, dur, pre) in CUES.items():
        src = find_raw(a.raw, cid) or os.path.join(a.src, file)
        # rewind: skip the button clunk, take the whirr; power-off: the CRT-on "tunk" reversed
        t0 = 12.0 if cue == "rewind" and src.endswith(file) else onset(pcm(src))
        fade_out = max(0.03, min(0.25, dur * 0.3))
        af = (f"atrim=start={t0}:duration={dur},asetpts=N/SR/TB,{pre}"
              f"atrim=duration={dur},highpass=f=80,afade=t=in:d=0.005,afade=t=out:st={dur - fade_out}:d={fade_out},"
              f"loudnorm=I=-16:TP=-3:LRA=11,aresample=48000")
        for ext, codec in (("webm", ["-c:a", "libopus", "-b:a", "24k", "-application", "audio"]),
                           ("m4a", ["-c:a", "aac", "-b:a", "40k"])):
            out = os.path.join(OUT, f"{cue}.{ext}")
            subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", src, "-af", af, "-ac", "1", *codec, "-map_metadata", "-1", out], check=True)
            totals[ext] += os.path.getsize(out)
        print(f"{cue:12s} from {os.path.basename(src)} @ {t0:.2f}s, {dur}s  "
              f"webm {os.path.getsize(os.path.join(OUT, cue + '.webm')) / 1024:.1f} KB")
    for k, v in totals.items():
        print(f"total {k}: {v / 1024:.1f} KB (budget 120 KB)")
    if max(totals.values()) > 120 * 1024:
        sys.exit("over the 120 KB sound budget")

if __name__ == "__main__":
    main()
