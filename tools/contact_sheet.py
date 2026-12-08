#!/usr/bin/env python3
"""
Contact sheets of the whole film, so the build can actually be LOOKED at.

Reading a gate's output is not the same as watching the video. This lays the film
out as grids of frames - evenly spaced, plus one inside every graphic - which is
enough to spot a black frame, a graphic that never appeared, text running out of
its box, or a screen recording that got cropped wrong.

Usage: contact_sheet.py [video] [--every 14] [--cols 6]
Writes work/sheet_NN.png
"""
import json, os, subprocess, sys
import numpy as np
import cv2

ROOT = os.environ.get("EDIT_ROOT") or sys.exit("EDIT_ROOT not set")
WORK = f"{ROOT}/work"
TILE_W = 420
PER_SHEET = 24


def arg(name, default):
    return type(default)(sys.argv[sys.argv.index(name) + 1]) if name in sys.argv else default


def main():
    video = next((a for a in sys.argv[1:] if not a.startswith("--")
                  and os.path.exists(a)), f"{ROOT}/out/PREVIEW.mp4")
    every = arg("--every", 14.0)
    cols = arg("--cols", 6)
    dur = float(subprocess.run(["ffprobe", "-v", "error", "-show_entries",
                                "format=duration", "-of", "csv=p=0", video],
                               capture_output=True, text=True).stdout.strip())

    marks = [(t, "") for t in np.arange(1.0, dur - 0.5, every)]
    # one frame inside every graphic, labelled, so a missing one is obvious
    pp = f"{WORK}/overlay_plan.json"
    if os.path.exists(pp):
        # graphics.json is the LEGACY card config. A project driven by plan.py
        # never writes one, and overlay_plan.json already carries each entry's
        # own `dur` - so requiring it turned a review tool into a crash for
        # every current project. Same family as lessons 155/156: a step naming
        # an artifact this pipeline does not produce. Optional now.
        gp = f"{ROOT}/graphics.json"
        cards = json.load(open(gp)).get("cards", {}) if os.path.exists(gp) else {}
        for q in json.load(open(pp))["plan"]:
            d = q.get("dur") or cards.get(q["name"], {}).get("dur", 4.0)
            marks.append((q["t"] + d * 0.62, q["name"]))
    # and three frames inside each full-frame scene: start, middle, end
    t, seen = 0.0, {}
    for p in json.load(open(f"{WORK}/pieces.json")):
        d = (p["b"] - p["a"]) / (p.get("speed", 1.0) or 1.0)
        if p.get("vfile"):
            n = os.path.basename(p["vfile"])[:-4]
            seen.setdefault(n, []).append((t, t + d))
        t += d
    for n, sp in seen.items():
        a, b = min(x for x, _ in sp), max(y for _, y in sp)
        for f in (0.25, 0.60, 0.92):
            marks.append((a + (b - a) * f, f"{n} {int(f*100)}%"))

    marks.sort()
    tiles = []
    for t, label in marks:
        raw = subprocess.run(["ffmpeg", "-v", "error", "-ss", f"{t:.3f}", "-i", video,
                              "-frames:v", "1", "-vf", f"scale={TILE_W}:-2", "-f",
                              "image2pipe", "-vcodec", "png", "-"],
                             capture_output=True).stdout
        im = cv2.imdecode(np.frombuffer(raw, np.uint8), cv2.IMREAD_COLOR)
        if im is None:
            continue
        tag = f"{int(t//60)}:{t%60:04.1f}" + (f"  {label}" if label else "")
        cv2.rectangle(im, (0, 0), (im.shape[1], 26), (0, 0, 0), -1)
        cv2.putText(im, tag, (5, 19), cv2.FONT_HERSHEY_SIMPLEX, 0.46, (60, 60, 255), 1)
        # A hole in the timeline is black. So is a full-frame scene on an ink
        # background, so only flag frames that are black AND have no graphic.
        if im.mean() < 5 and not label:
            cv2.putText(im, "BLACK", (5, im.shape[0] - 10),
                        cv2.FONT_HERSHEY_SIMPLEX, 0.9, (0, 0, 255), 2)
        tiles.append(im)

    h, w = tiles[0].shape[:2]
    tiles = [cv2.resize(x, (w, h)) for x in tiles]
    n = 0
    for s in range(0, len(tiles), PER_SHEET):
        chunk = tiles[s:s + PER_SHEET]
        while len(chunk) % cols:
            chunk.append(np.zeros_like(chunk[0]))
        rows = [np.hstack(chunk[i:i + cols]) for i in range(0, len(chunk), cols)]
        out = f"{WORK}/sheet_{n:02d}.png"
        cv2.imwrite(out, np.vstack(rows))
        print(f"{out}  ({len(tiles[s:s+PER_SHEET])} frames)")
        n += 1
    print(f"\n{len(tiles)} frames across {dur/60:.1f} min")


if __name__ == "__main__":
    main()
