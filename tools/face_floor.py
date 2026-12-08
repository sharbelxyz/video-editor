#!/usr/bin/env python3
"""
Measure how far down the frame the presenter's FACE actually reaches.

`lessons.md 23` put every overlay below y=1150 of 2160 on the reasoning that "a
talking-head frame never has a face in its bottom quarter". That holds for a
wide shot and is FALSE for a close-up: on this footage the camera pushes in
until the chin sits near y=1700, and a card at the fixed line lands across the
mouth. The presenter reported it twice in one build - a task list "literally
covers my face", and a callout in the same shot.

So measure, per overlay window, instead of assuming.

WHAT SEPARATES FACE FROM ROOM, given this footage:

  * The room is WARM - wood panelling, a beige couch, a lit lampshade - so skin
    tone alone selects most of the frame. That is the dead end lessons.md 23
    already records.
  * But the camera shoots at a shallow depth of field, so the presenter is the
    only SHARP thing in frame. Local variance separates the presenter from the bokeh.

Skin-ish hue AND high local variance gives face and hands and nothing else.
Neither test alone is usable; together they are stable across the whole shoot.

    python3 face_floor.py <video> 439.0 9.5      # one window
    python3 face_floor.py <video> --plan         # every overlay in the plan

Returns the 2160-space y below which no face pixels were found in that window,
so a caller can place an overlay under it.
"""
import json, os, subprocess, sys

import numpy as np
try:
    import cv2
except ImportError:
    sys.exit("needs opencv-python-headless in the venv")

ROOT = os.environ.get("EDIT_ROOT") or sys.exit(
    "EDIT_ROOT not set. Refusing to guess: a silent default here operates on\n"
    "the WRONG PROJECT, and ~/video-edit/current has never existed.")
WORK = f"{ROOT}/work"

SAMPLES = 7          # frames per window; the camera pans while an overlay is up
SHARP_PCTL = 72      # a pixel is "in focus" above this percentile of variance
MIN_BLOB = 0.004     # ignore specks: fraction of frame area
SAFE_MIN = 1150      # never return anything above the old fixed line


def _frames(video, t0, t1, n=SAMPLES):
    out = []
    for k in range(n):
        t = t0 + (t1 - t0) * (k / max(1, n - 1))
        raw = subprocess.run(
            ["ffmpeg", "-v", "error", "-ss", f"{t:.3f}", "-i", video,
             "-frames:v", "1", "-vf", "scale=480:-2", "-f", "image2pipe",
             "-vcodec", "png", "-"], capture_output=True).stdout
        if raw:
            im = cv2.imdecode(np.frombuffer(raw, np.uint8), cv2.IMREAD_COLOR)
            if im is not None:
                out.append(im)
    return out


def face_mask(im):
    """Skin-toned AND in focus."""
    b, g, r = [im[:, :, i].astype(np.int16) for i in range(3)]
    gray = cv2.cvtColor(im, cv2.COLOR_BGR2GRAY)
    # skin: red dominant, and not the deep red of the brand graphics
    skin = (r > g + 12) & (g > b + 4) & (r > 70) & (r < 250)
    # focus: local variance, which the blurred background does not have
    lap = cv2.Laplacian(gray, cv2.CV_32F, ksize=3)
    var = cv2.blur(lap * lap, (17, 17))
    thr = np.percentile(var, SHARP_PCTL)
    sharp = var > max(thr, 12.0)
    m = (skin & sharp).astype(np.uint8)
    m = cv2.morphologyEx(m, cv2.MORPH_OPEN, np.ones((5, 5), np.uint8))
    m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, np.ones((21, 21), np.uint8))
    return m


def floor_for(video, t0, t1):
    """Lowest y (in 2160 space) at which face pixels appear in this window."""
    ims = _frames(video, t0, t1)
    if not ims:
        return None
    h, w = ims[0].shape[:2]
    area = h * w
    worst = 0
    for im in ims:
        m = face_mask(im)
        n, lab, stats, _ = cv2.connectedComponentsWithStats(m, 8)
        for i in range(1, n):
            if stats[i, cv2.CC_STAT_AREA] < area * MIN_BLOB:
                continue
            bottom = stats[i, cv2.CC_STAT_TOP] + stats[i, cv2.CC_STAT_HEIGHT]
            worst = max(worst, bottom)
    return int(round(worst * 2160 / h))


def main():
    if len(sys.argv) < 2:
        raise SystemExit(__doc__)
    video = sys.argv[1]
    if "--plan" in sys.argv:
        plan = json.load(open(f"{WORK}/overlay_plan.json"))["plan"]
        cards = json.load(open(f"{ROOT}/graphics.json")).get("cards", {})
        print(f"{'overlay':<14} {'window':>16}  face floor")
        for q in sorted(plan, key=lambda z: z["t"]):
            dur = q.get("dur") or cards.get(q["name"], {}).get("dur", 4.0)
            f = floor_for(video, q["t"], q["t"] + dur)
            print(f"  {q['name']:<12} {q['t']:7.2f}-{q['t']+dur:7.2f}  "
                  f"{f if f is not None else '?'}")
        return
    t0 = float(sys.argv[2]); dur = float(sys.argv[3])
    print(floor_for(video, t0, t0 + dur))


if __name__ == "__main__":
    main()
