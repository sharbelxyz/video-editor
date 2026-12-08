#!/usr/bin/env python3
"""
Measure where the presenter's RECORDED camera bubble lands on the finished frame.

A screen recording made in Screen Studio already contains a camera bubble, and
the slides are composed around it. The live bubble is drawn on top to COVER it,
so there is one face in the spot the composition expects (lessons.md 40) - and
that only works if the rect is right.

FOUR THINGS THIS GETS WRONG IF YOU ARE NOT CAREFUL, all paid for:

1. MEASURE ON THE RENDERED ANIMATION, NOT THE SOURCE. `HookShot` letterboxes the
   capture inside a framed box, so a rect measured in source coordinates lands
   somewhere else entirely once rendered (lessons.md 46).
2. CLOSE, NEVER OPEN. A morphological open erodes the blob by the kernel radius,
   so the box comes out SMALLER than the thing it has to hide and a sliver of the
   recorded bubble leaks out from behind the live one (lessons.md 111).
3. EXCLUDE THE BRAND RED. A naive r>g>b skin test counts the frame's red border
   and pulls the measured edge onto it (lessons.md 112).
4. UNION ACROSS EVERY SHOT, and pad. Sampling is what makes a measurement look
   precise and be wrong (lessons.md 79). Over-covering is invisible;
   under-covering is a seam.

    python3 detect_bubble.py            # measure and report
    python3 detect_bubble.py --write    # write bubbles.json
    python3 detect_bubble.py --draw     # draw the rect on a frame and LOOK
"""
import json, os, subprocess, sys

import numpy as np
try:
    import cv2
except ImportError:
    sys.exit("needs opencv-python-headless in the venv")

ROOT = os.environ.get("EDIT_ROOT") or sys.exit("EDIT_ROOT not set")
ANIM = f"{ROOT}/work/anim"
PAD = 12                 # every side; see note 4
SAMPLE_TS = (0.2, 0.6, 1.0, 1.4)


def shots():
    """Animations that stand in for a screen recording - the ones with a
    recorded bubble in them. Taken from broll.json, so nothing is hardcoded."""
    p = f"{ROOT}/broll.json"
    if not os.path.exists(p):
        return []
    out = []
    for r in json.load(open(p)):
        if isinstance(r, list) and len(r) >= 3 and str(r[2]).startswith("ANIM:"):
            n = str(r[2])[5:]
            if os.path.exists(f"{ANIM}/{n}.mov"):
                out.append(n)
    return out


def frame(path, t):
    r = subprocess.run(["ffmpeg", "-v", "error", "-ss", str(t), "-i", path,
                        "-frames:v", "1", "-f", "image2pipe", "-vcodec", "png", "-"],
                       capture_output=True)
    return cv2.imdecode(np.frombuffer(r.stdout, np.uint8), cv2.IMREAD_COLOR) if r.stdout else None


def bubble_box(im):
    """Bounding box of the recorded bubble in this frame, or None."""
    h, w = im.shape[:2]
    b = im[:, :, 0].astype(np.int16)
    g = im[:, :, 1].astype(np.int16)
    r = im[:, :, 2].astype(np.int16)
    # THE WHOLE PANEL, not just skin. The bubble contains dark hair, dark
    # clothing and the warm room behind the presenter - a skin test finds the face and
    # reports a box that starts below the hairline, which is 350px short at the
    # top. Threshold on the panel being WARMER than the desaturated capture
    # around it, and exclude the brand's saturated red so the frame border is
    # not counted as content (note 3).
    luma = cv2.cvtColor(im, cv2.COLOR_BGR2GRAY).astype(np.int16)
    m = (((r - b) > 3) & (luma > 30) & ((r - b) < 95))
    m[:, : int(w * 0.60)] = False            # the bubble lives at frame right
    m = m.astype(np.uint8)
    m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, np.ones((25, 25), np.uint8))   # note 2
    n, lab, stats, _ = cv2.connectedComponentsWithStats(m, 8)
    if n < 2:
        return None
    i = 1 + int(np.argmax(stats[1:, cv2.CC_STAT_AREA]))
    x, y, bw, bh, area = stats[i]
    if area < w * h * 0.015:
        return None
    # IS THIS SHAPE ACTUALLY A BUBBLE? A recorded camera bubble is a tall narrow
    # panel at frame right. A designed full-frame scene is warm edge to edge, so
    # its "blob" is the whole stage - and a shot whose own content is a video of
    # the presenter merges with it. Both produce a wide box, and both would
    # inflate the union into nonsense. Require the shape.
    if bw > w * 0.30 or bh < bw * 1.4 or x < w * 0.66:
        return None
    return int(x), int(y), int(bw), int(bh)


def main():
    names = shots()
    if not names:
        raise SystemExit(f"no rendered b-roll animations in {ANIM}; render them first")

    per, boxes = {}, []
    for n in names:
        got = []
        for t in SAMPLE_TS:
            im = frame(f"{ANIM}/{n}.mov", t)
            if im is None:
                continue
            bb = bubble_box(im)
            if bb:
                got.append(bb)
        if got:
            per[n] = got
            boxes += got

    if not boxes:
        raise SystemExit("no bubble found in any shot - is this footage a screen "
                         "recording with a camera bubble at all?")

    # OUTLIER-GUARDED UNION, not a plain median.
    #
    # The median was chosen because a plain union let one warm-content shot pull
    # the rect 113px too wide (lessons.md 120). But the median has the opposite
    # failure and it is the WORSE one: here two of five shots measured 110px
    # taller than the median, so the median rect stopped above the presenter's
    # shoulders and a band of the presenter's recorded bubble showed below the live one.
    # Over-covering is invisible; under-covering is a seam (lessons.md 111), and
    # the drawn check made it obvious immediately.
    #
    # So: throw out boxes that are wildly bigger than typical (the warm-content
    # failure the median was defending against), then UNION what is left, which
    # is the only statistic that guarantees coverage.
    areas = np.array([b[2] * b[3] for b in boxes], dtype=float)
    med = float(np.median(areas))
    good = [b for b, a in zip(boxes, areas) if a <= med * 1.6]
    dropped = len(boxes) - len(good)
    if not good:
        good = boxes
    X  = min(b[0] for b in good)
    Y  = min(b[1] for b in good)
    X2 = max(b[0] + b[2] for b in good)
    Y2 = max(b[1] + b[3] for b in good)
    rect = [X - PAD, Y - PAD, (X2 - X) + 2 * PAD, (Y2 - Y) + 2 * PAD]
    if dropped:
        print(f"  dropped {dropped} outlier box(es) more than 1.6x the median area")

    print(f"{'shot':<14}{'samples':>8}   x     y     w     h")
    for n, got in per.items():
        x = min(b[0] for b in got); y = min(b[1] for b in got)
        print(f"  {n:<12}{len(got):>8} {x:5} {y:5} "
              f"{max(b[0]+b[2] for b in got)-x:5} {max(b[1]+b[3] for b in got)-y:5}")
    skipped = [n for n in names if n not in per]
    if skipped:
        print(f"\n  no bubble in: {', '.join(skipped)}"
              f"\n  (a designed scene has no recorded bubble - that is expected)")
    print(f"\nunion + {PAD}px pad -> {rect}")

    if "--draw" in sys.argv:
        n = names[0]
        im = frame(f"{ANIM}/{n}.mov", 0.6)
        cv2.rectangle(im, (rect[0], rect[1]), (rect[0] + rect[2], rect[1] + rect[3]),
                      (0, 0, 255), 8)
        out = f"{ROOT}/work/bubble_check.jpg"
        cv2.imwrite(out, cv2.resize(im, (1200, int(1200 * im.shape[0] / im.shape[1]))),
                    [cv2.IMWRITE_JPEG_QUALITY, 88])
        print(f"drew it on {n} -> {out}   LOOK AT IT before trusting the number")

    if "--write" in sys.argv:
        p = f"{ROOT}/bubbles.json"
        d = {"_note": ("FINAL-FRAME coords on the 3840x2160 render, measured with a "
                       "morphological CLOSE and padded. See detect_bubble.py.")}
        for n in per:                 # only shots that HAVE a recorded bubble
            d[n] = rect
        json.dump(d, open(p, "w"), indent=1)
        print(f"-> {p}")
    else:
        print("\n(dry run; --write to save, --draw to check it by eye)")


if __name__ == "__main__":
    main()
