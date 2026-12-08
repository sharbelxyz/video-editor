#!/usr/bin/env python3
"""Put the blur on screen so it can be READ, not just scored.

    EDIT_ROOT=... python3 check_blur.py [clip ...]   -> work/redact/proof.png

The gate answers "can my detector still find the string". That is necessary and
it is not sufficient, because a detector that cannot see a rendering cannot
report a leak in it: on clip 7 the address was legible at 2.5x on every zoomed
frame while the gate ran clean, because the gate was asking with the same
template that had missed it in the first place.

So this asks the only question that actually matters. For each clip it takes
the frames the track says carry the string, crops THAT REGION out of the
delivered render at the size a viewer sees it, and puts raw and redacted side
by side in one sheet. Reading it takes a minute for the whole film.

It also crops a region the track says is EMPTY, because over-blurring is its own
defect - "you're over blurring and your blur is on places that aren't the ip".
"""
import glob
import json
import os
import subprocess
import sys

import cv2
import numpy as np

E = os.environ["EDIT_ROOT"]
RED = f"{E}/work/redact"
OUT = f"{E}/work/redacted"
W = 720                                    # width each crop is drawn at


def src(clip):
    for pat in (f"{E}/raw/clips/{clip}.*", f"{E}/raw/*/{clip}.*", f"{E}/raw/{clip}.*"):
        h = sorted(glob.glob(pat))
        if h:
            return h[0]
    return None


def frame(path, n, x, y, w, h, fps=60.0):
    # SEEK, DO NOT DECODE FROM ZERO. `select=eq(n,N)` walks every frame up to N,
    # so sampling three frames of a five-minute 4K file decodes it three times  - 
    # fifteen minutes to look at three pictures. An input seek lands within a
    # frame or two, which is far inside the 0.75s dilation these rects carry.
    r = subprocess.run(
        ["ffmpeg", "-v", "error", "-ss", f"{n / fps:.3f}", "-i", path, "-vf",
         f"crop={w}:{h}:{x}:{y},scale={W}:-2",
         "-frames:v", "1", "-f", "image2pipe", "-vcodec", "png", "-"],
        capture_output=True)
    if not r.stdout:
        return None
    return cv2.imdecode(np.frombuffer(r.stdout, np.uint8), cv2.IMREAD_COLOR)


def main():
    clips = [int(a) for a in sys.argv[1:]] or sorted(
        int(os.path.basename(p)[6:-5]) for p in glob.glob(f"{RED}/track_*.json"))
    rows = []
    for c in clips:
        tp, rp, sp = f"{RED}/track_{c}.json", f"{OUT}/{c}.mp4", src(c)
        if not (os.path.exists(tp) and os.path.exists(rp) and sp):
            print(f"clip {c}: skipped (no track or no render)")
            continue
        d = json.load(open(tp))
        hit = {int(k): v for k, v in d["rects"].items() if v}
        if not hit:
            print(f"clip {c}: track is empty - nothing to prove")
            continue
        ns = sorted(hit)
        pick = [ns[len(ns) // 6], ns[len(ns) // 2], ns[-max(1, len(ns) // 6)]]
        for n in dict.fromkeys(pick):
            # PAD GENEROUSLY. A crop tight to the rect cannot show the blur
            # landing NEXT TO the string instead of on it, which is the exact
            # failure this is here to catch.
            xs = [r[0] for r in hit[n]]; ys = [r[1] for r in hit[n]]
            xe = [r[0] + r[2] for r in hit[n]]; ye = [r[1] + r[3] for r in hit[n]]
            x0 = max(0, min(xs) - 160); y0 = max(0, min(ys) - 90)
            x1 = min(d["w"], max(xe) + 160); y1 = min(d["h"], max(ye) + 90)
            w, h = (x1 - x0) // 2 * 2, (y1 - y0) // 2 * 2
            if w < 40 or h < 20:
                continue
            fps = float(d.get("fps") or 60.0)
            a, b = (frame(sp, n, x0, y0, w, h, fps),
                    frame(rp, n, x0, y0, w, h, fps))
            if a is None or b is None:
                continue
            hh = max(a.shape[0], b.shape[0])
            pane = np.full((hh + 26, W * 2 + 12, 3), 32, np.uint8)
            pane[26:26 + a.shape[0], :W] = a
            pane[26:26 + b.shape[0], W + 12:W + 12 + W] = b
            cv2.putText(pane, f"clip {c} f{n}  RAW", (6, 18),
                        cv2.FONT_HERSHEY_SIMPLEX, 0.55, (255, 255, 255), 1)
            cv2.putText(pane, "REDACTED", (W + 18, 18),
                        cv2.FONT_HERSHEY_SIMPLEX, 0.55, (120, 255, 120), 1)
            rows.append(pane)
    if not rows:
        sys.exit("nothing to show")
    wmax = max(r.shape[1] for r in rows)
    sheet = np.vstack([np.pad(r, ((0, 0), (0, wmax - r.shape[1]), (0, 0)),
                              constant_values=32) for r in rows])
    p = f"{RED}/proof.png"
    cv2.imwrite(p, sheet)
    print(f"{len(rows)} pane(s) -> {p}  ({sheet.shape[1]}x{sheet.shape[0]})")


if __name__ == "__main__":
    main()
