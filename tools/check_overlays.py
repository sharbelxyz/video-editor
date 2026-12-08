#!/usr/bin/env python3
"""Flag overlays that land on footage which already carries a graphic.

The skill says to composite every overlay against its real frame before
rendering the set. This automates the part that is easy to skip: when the
presenter makes their own slides, the screen recordings already contain branded
titles, diagrams and lists, and an overlay dropped on top duplicates them.

Judged from the FRAME, never from the clip's resolution. A Screen Studio
recording holds both screen content and full-camera moments in one file, so
"clip 6 is a screen recording" says nothing about what is on screen at 9:59.

The measure is edge density in the upper two thirds, above the band where
overlays sit. Rendered UI, titles and diagrams are full of hard straight edges;
a face against a wall is not. Calibrate with --calibrate before trusting a
threshold on a new channel.

    ./check_overlays.py                  report against out/PREVIEW.mp4
    ./check_overlays.py <video>          report against another render
    ./check_overlays.py --calibrate      print the metric at sample moments
"""

import argparse
import json
import subprocess
import sys
import tempfile
from pathlib import Path

import cv2
import numpy as np

ROOT = Path(__file__).resolve().parent
# Overlays sit in the lower third (y >= 1210 of 2160). Measure above that band
# so the overlay never scores itself.
MEASURE_BOTTOM = 0.56
# Measured on this channel: camera talking head 1.25-1.28%, screen recordings
# carrying a title or diagram 2.53-3.13%, full-frame animation 3.37%. The gap
# between 1.3 and 2.5 is wide, so 2.0 separates them with room either side.
GRAPHIC_EDGES = 2.0


def frame(video, t, tmp):
    subprocess.run(["ffmpeg", "-v", "error", "-ss", f"{t:.2f}", "-i", str(video),
                    "-frames:v", "1", "-y", str(tmp)], check=True)
    im = cv2.imread(str(tmp))
    return im


def edge_density(im):
    """Percent of pixels lying on a hard edge, above the overlay band."""
    if im is None:
        return None
    h, w = im.shape[:2]
    top = im[: int(h * MEASURE_BOTTOM), :]
    g = cv2.cvtColor(top, cv2.COLOR_BGR2GRAY)
    return float((cv2.Canny(g, 80, 200) > 0).mean() * 100.0)


def timeline_clip(pieces, t):
    cur = 0.0
    for p in pieces:
        dur = (p["b"] - p["a"]) / (p.get("speed") or 1.0)
        if cur <= t < cur + dur:
            return p["clip"], bool(p.get("vfile"))
        cur += dur
    return None, False


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("video", nargs="?", help="default out/PREVIEW.mp4")
    ap.add_argument("--calibrate", action="store_true")
    args = ap.parse_args()

    import os
    edit_root = Path(os.environ.get("EDIT_ROOT", ""))
    if not edit_root.is_dir():
        sys.exit("EDIT_ROOT not set or missing")
    preview = Path(args.video) if args.video else edit_root / "out" / "PREVIEW.mp4"
    if not preview.exists():
        sys.exit(f"No preview at {preview}; render one first")
    pieces = json.loads((edit_root / "work" / "pieces.json").read_text())
    plan = json.loads((edit_root / "work" / "overlay_plan.json").read_text())["plan"]

    with tempfile.TemporaryDirectory() as td:
        tmp = Path(td) / "f.png"

        if args.calibrate:
            print("Sample the metric yourself, then set GRAPHIC_EDGES between the two "
                  "clusters.\nPass timestamps as seconds on stdin, one per line, or "
                  "edit the list below.\n")
            for t in (573, 578, 600, 1100, 1300, 1780, 1800):
                d = edge_density(frame(preview, t, tmp))
                print(f"  {int(t//60)}:{t%60:05.2f}  edges {d:6.2f}%")
            return 0

        flagged = []
        print(f"{'overlay':<8}{'at':>9}{'clip':>6}{'edges%':>9}  what is underneath")
        for q in sorted(plan, key=lambda z: z["t"]):
            t = q["t"] + 1.2
            clip, is_anim = timeline_clip(pieces, t)
            d = edge_density(frame(preview, t, tmp))
            if d is None:
                continue
            if is_anim:
                verdict = "an animation"
            elif d >= GRAPHIC_EDGES:
                verdict = "*** already shows a graphic, check for duplication"
                flagged.append(q["name"])
            else:
                verdict = "plain footage"
            print(f"{q['name']:<8}{int(t//60):>4}:{t%60:05.2f}{clip:>6}{d:>9.2f}  {verdict}")

    if flagged:
        print(f"\n{len(flagged)} overlay(s) sit on a frame that already carries a "
              f"graphic: {', '.join(flagged)}")
        print("Composite each against its frame and drop any that duplicates it.")
    else:
        print("\nNo overlay sits on a frame that already carries a graphic.")
    return len(flagged)


if __name__ == "__main__":
    sys.exit(main())
