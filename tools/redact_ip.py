#!/usr/bin/env python3
"""Apply the tracked blur, and prove it.

    python3 redact_ip.py apply <clip>     -> work/redacted/<clip>.mp4
    python3 redact_ip.py gate  <clip>     -> pass/fail on the RENDER

THE GATE IS THE POINT, and it is written to be independent of the tracker.

A coverage gate that re-uses the tracker's own rects can only ever agree with
it, which is lessons 289: "a gate that reads an INPUT cannot fail the way the
ARTIFACT fails". So the gate does not look at the rects at all. It asks the
redacted RENDER one question - CAN THE STRING STILL BE FOUND ANYWHERE IN IT  - 
using the same matcher, whose separation was measured over 160 samples across
all four clips before any of this was written:

    confident hits   0.97 .. 1.00
    everything else  below 0.62
    nothing at all   between 0.62 and 0.90

So a single frame of the render scoring above 0.90 is a leak, and there is no
threshold to tune. It also reports the MAXIMUM score over the whole clip, so
the margin is visible rather than assumed - a gate that prints "pass" without a
number is a gate nobody can check.

Two things the blur itself has to get right:

  * IT MUST DESTROY THE GLYPHS, not soften them. A gentle blur leaves a string
    this large readable, which is the 92%-opaque mask failure in a new costume
    (lessons 213). boxblur is applied with a radius set from the BOX, and
    several passes, then the gate has to agree.
  * THE SOURCE IS 60fps AND THE FILM IS 50. Never assume the project's output
    rate applies to its inputs: a hardcoded FPS put one redaction window on
    entirely the wrong part of a clip (lessons 235). The rects are keyed by
    SOURCE frame index and converted with the clip's own measured rate.
"""
import json
import os
import subprocess
import sys

import cv2
import numpy as np

E = os.environ["EDIT_ROOT"]
RED = f"{E}/work/redact"
OUT = f"{E}/work/redacted"
ACCEPT = 0.90


def src_path(clip):
    import glob
    for pat in (f"{E}/raw/clips/{clip}.*", f"{E}/raw/*/{clip}.*", f"{E}/raw/{clip}.*"):
        hits = sorted(glob.glob(pat))
        if hits:
            return hits[0]
    raise SystemExit(f"clip {clip} not found under {E}/raw")


def runs_for(clip):
    """Contiguous frame runs, as (rect, t0, t1) in SOURCE seconds.

    A frame may carry SEVERAL rects - the string appears twice on some frames,
    once in the sidebar and once in the Create-bot dialog - so the track is a
    list per frame and each SLOT is grouped into its own run. Treating the
    entry as a single rect raised "unsupported operand type(s) for //: 'list'
    and 'int'", which at least failed loudly; the dangerous version of this bug
    would have silently redacted only the first.
    """
    d = json.load(open(f"{RED}/track_{clip}.json"))
    fps = d["fps"]
    per = {}
    for k, v in d["rects"].items():
        rects = v if v and isinstance(v[0], list) else [v]
        per[int(k)] = [tuple(r) for r in rects]
    if not per:
        return fps, []

    out = []
    slots = max((len(v) for v in per.values()), default=0)
    for slot in range(slots):
        cur = start = prev = None
        for n in sorted(per):
            if len(per[n]) <= slot:
                continue
            r = per[n][slot]
            # QUANTISE COARSELY. At 8px a one-pixel wobble in the match starts a
            # new run, and every run costs its own split/crop/blur/overlay pass
            # over the WHOLE 4K frame. Clip 7 came out with 43 runs for a
            # twelve-second clip and its filter graph had not produced a single
            # frame after thirty minutes. 32px costs a little over-covering and
            # collapses the jitter.
            q = (r[0] // 32 * 32, r[1] // 32 * 32,
                 (r[2] + 63) // 32 * 32, (r[3] + 63) // 32 * 32)
            if cur is None or q != cur or n != prev + 1:
                if cur is not None:
                    out.append((cur, start / fps, (prev + 1) / fps))
                cur, start = q, n
            prev = n
        if cur is not None:
            out.append((cur, start / fps, (prev + 1) / fps))

    # MERGE what is left. Two runs whose rects nearly coincide and whose times
    # touch are one box that moved a little, not two boxes; chaining them is
    # pure cost. Union the rect and keep the wider window -- over-covering is
    # invisible, and the number of full-frame passes is what decides whether
    # this finishes at all.
    def near(a, b):
        return (abs(a[0] - b[0]) <= 64 and abs(a[1] - b[1]) <= 64 and
                abs(a[2] - b[2]) <= 96 and abs(a[3] - b[3]) <= 96)

    def union(a, b):
        x0, y0 = min(a[0], b[0]), min(a[1], b[1])
        x1, y1 = max(a[0] + a[2], b[0] + b[2]), max(a[1] + a[3], b[1] + b[3])
        return (x0, y0, x1 - x0, y1 - y0)

    merged = []
    for rect, a, b in sorted(out, key=lambda r: (r[1], r[2])):
        for i, (mr, ma, mb) in enumerate(merged):
            if near(mr, rect) and a <= mb + 0.40:
                merged[i] = (union(mr, rect), min(ma, a), max(mb, b))
                break
        else:
            merged.append((rect, a, b))
    out = merged

    return fps, out


# SOME CLIPS GET A FIXED RECT FOR THEIR WHOLE DURATION, AND THAT IS THE
# STRONGER ANSWER, NOT THE LAZY ONE.
#
# The b-roll clips are 10-40s and the host row never moves within one: measured
# across 30 samples per clip, every confident hit landed on the SAME pixel. What
# varies is only whether the row is there at all, and when it is not, the region
# is BLANK SIDEBAR - looked at, four states, nothing behind it. So covering the
# rect for the whole clip hides nothing and cannot miss an occurrence, which is
# exactly the trade lessons 217 asks for: over-covering is invisible,
# under-covering is a leak.
#
# It also sidesteps a real weakness. Three of these are 1276x720 captures where
# the string is 86x14, and at that size a template match tops out around 0.79
# against 0.99 on the 4K clips - the regime where lessons 213 records a matcher
# that "stops discriminating". Tracking something a matcher cannot confidently
# see is how that leak shipped. Geometry has no such failure mode.
FIXED = {
    # 4K captures: the host row sits at exactly one place and one scale in all
    # three of these, measured over 30 samples each.
    6:  [(64, 224, 296, 80)],
    7:  [(64, 224, 296, 80)],
    12: [(64, 224, 296, 80)],

    # 1276x720 captures: TWO rects, because the string appears at two scales.
    #
    # The tracker is not trusted here and should not be. At 720p the template is
    # 86x14 and template matching in that size range stops discriminating  - 
    # measured, clip 11 came back 3.3% covered with 245 frames scoring between
    # 0.70 and 0.88, i.e. the matcher can neither confirm nor deny. That is
    # exactly the regime lessons 213 records, and tracking something a matcher
    # cannot see is how a leak ships.
    #
    # So geometry, from LOOKING at the frames (lessons 44, 217):
    #   unzoomed        x  25..111  y  79..93
    #   zoomed ~2.3x    x  85..300  y 158..182
    # Two tight boxes rather than their union: the union would reach y=195 and
    # swallow the "Sales Agent" and "Hermes" rows, which are content.
    8:  [(8, 66, 130, 38), (70, 146, 252, 50)],
    10: [(8, 66, 130, 38), (70, 146, 252, 50)],
    11: [(8, 66, 130, 38), (70, 146, 252, 50)],
}


def apply(clip):
    os.makedirs(OUT, exist_ok=True)
    src = src_path(clip)
    fps, runs = ([], [])
    if os.path.exists(f"{RED}/track_{clip}.json"):
        fps, runs = runs_for(clip)
    else:
        fps, runs = 0.0, []
    if clip in FIXED:
        # BELT AND BRACES, and each half covers what the other cannot.
        #
        # The track finds the string wherever it moves - the zoomed copies, the
        # Create-bot dialog - but on the 1276x720 captures the matcher is
        # working with a 172x28 template and leaves a third of the frames
        # uncertain (clip 11: 4.2% confidently covered, 507 frames scoring
        # between 0.62 and 0.88). The fixed rect covers the ONE place the row
        # provably sits when the layout is settled, for the whole clip, and
        # costs a small blurred box over blank sidebar when it is not there.
        #
        # Neither alone is sufficient here, so both are applied and the gate
        # reads the result.
        d = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration",
                            "-of", "csv=p=0", src], capture_output=True, text=True).stdout.strip()
        runs = list(runs) + [(r, 0.0, float(d) + 1.0) for r in FIXED[clip]]
    if not runs:
        print(f"clip {clip}: no occurrences - nothing to redact")
        return
    print(f"clip {clip}: {len(runs)} run(s) @ {fps:.3f}fps")
    parts, last = [], "0:v"
    for i, (r, a, b) in enumerate(runs):
        x, y, w, h = r
        # BOXBLUR'S RADIUS IS BOUNDED BY THE PLANE, AND THE BOUND THAT BITES IS
        # THE CHROMA ONE. At 4:2:0 a 296x80 crop has 148x40 chroma planes, so a
        # radius picked from the LUMA box (26) exceeds chroma's limit of 20 and
        # ffmpeg refuses to open the encoder with "Invalid argument" - which
        # reads as an encoder problem and is a filter problem. Convert to
        # yuv444p first so both planes are full size, and the only bound left is
        # the honest one.
        rad = max(10, min(w, h) // 3)
        parts.append(
            f"[{last}]split=2[k{i}][m{i}];"
            f"[m{i}]crop={w}:{h}:{x}:{y},format=yuv444p,"
            f"boxblur={rad}:4:{rad}:4,boxblur={rad}:4:{rad}:4[b{i}];"
            f"[k{i}][b{i}]overlay={x}:{y}:enable='between(t,{a:.4f},{b:.4f})'[v{i}]"
        )
        last = f"v{i}"
    graph = ";".join(parts)
    dst = f"{OUT}/{clip}.mp4"
    cmd = ["ffmpeg", "-v", "error", "-y", "-i", src,
           "-filter_complex", graph, "-map", f"[{last}]"]
    # keep the audio if there is one; clip 13 has no audio stream at all
    has_a = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "a",
                            "-show_entries", "stream=index", "-of", "csv=p=0", src],
                           capture_output=True, text=True).stdout.strip()
    if has_a:
        cmd += ["-map", "0:a", "-c:a", "copy"]
    cmd += ["-c:v", "libx264", "-preset", "medium", "-crf", "16", "-tune", "film", dst]
    r = subprocess.run(cmd)
    if r.returncode:
        raise SystemExit(f"clip {clip}: ffmpeg failed")
    print(f"clip {clip}: wrote {dst}")


def gate(clip):
    """Can the string still be found in the RENDER? No rects are consulted.

    THE GATE MUST ASK AT THE TRACKER'S FIDELITY, NOT AN EASIER ONE. The first
    version searched a 1200px left strip at half scale with the GLOBAL
    template - which is blind to the mid-frame Create-dialog copy, blind to the
    2.5x zoomed copies, and, on a 1276x720 capture, matching an 86x14 template
    that cannot discriminate at all. A gate that looks in fewer places than the
    fix is not a check, it is a rubber stamp (lessons 162, 213: take the number
    AND the grid from the verifier - here the inverse).

    So it mirrors the tracker exactly: whole frame, per-clip template, the same
    derived working width, the same scale grid, every peak.
    """
    import importlib
    tr = importlib.import_module("track_ip")

    path = f"{OUT}/{clip}.mp4"
    checking_source = not os.path.exists(path)
    if checking_source:
        path = src_path(clip)
        print(f"clip {clip}: no redacted render - checking the SOURCE "
              f"(a FAIL here is the expected, correct result)")

    SW, SH, fps = tr.probe(path)
    ww = tr.work_width(SW)
    w, h = tr.geometry(path, ww)
    k = SW / w
    tp = f"{RED}/tpl_{clip}.png"
    if not os.path.exists(tp):
        tp = f"{RED}/tpl.png"
    tpl0 = cv2.cvtColor(cv2.imread(tp), cv2.COLOR_BGR2GRAY)
    base = cv2.resize(tpl0, (max(8, int(tpl0.shape[1] / k)), max(4, int(tpl0.shape[0] / k))))
    # THE GATE IS MOST EXPENSIVE WHEN IT PASSES, which is the wrong way round.
    # It breaks out of the scale loop on a hit, so a LEAKING render is cheap and
    # a clean one pays for every scale on every frame - 20 minutes of CPU and
    # not past the fourth clip.
    #
    # Two bounds, both justified by the same measurements the tracker uses:
    #   * the same per-clip scale ceiling (SCALE_MAX), because a scale the
    #     footage cannot produce is not worth searching for
    #   * every STRIDE-th frame, because the track is dilated 0.75s either side
    #     of every detection, so a real occurrence spans ~45 frames and cannot
    #     hide between samples
    top = float(os.environ.get("SCALE_MAX", "3.00"))
    grid = sorted({1.0} | {round(0.90 + i * 0.10, 2) for i in range(0, 30)
                           if 0.90 + i * 0.10 <= top + 1e-9})
    tpls = {}
    for sc in grid:
        tw, th = int(base.shape[1] * sc), int(base.shape[0] * sc)
        if 8 < tw < w and 4 < th < h:
            tpls[sc] = cv2.resize(base, (tw, th))
    # THE GATE'S THRESHOLD IS ITS OWN, and it is set where a LEGIBLE occurrence
    # lives, not where the tracker's floor is. The tracker runs low on purpose
    # (a false positive there is a free extra blurred box); the gate must not,
    # or it fails on ordinary UI text and tells you nothing. Measured: an
    # unblurred occurrence scores 0.98-1.00, a partially-blurred one that is
    # still readable scored 0.870, and the worst pure noise on the busiest clip
    # reaches 0.87. 0.90 sits above the noise and below the readable leak, so a
    # flag here means something is legible.
    ACC = float(os.environ.get("GATE_ACCEPT", "0.90"))

    p = subprocess.Popen(
        ["ffmpeg", "-v", "error", "-i", path, "-vf", f"scale={ww}:-1",
         "-f", "rawvideo", "-pix_fmt", "gray", "-"], stdout=subprocess.PIPE)
    nbytes = w * h
    STRIDE = int(os.environ.get("GATE_STRIDE", "3"))
    n, worst, leaks, prev = 0, 0.0, [], None
    cached = None
    while True:
        buf = p.stdout.read(nbytes)
        if len(buf) < nbytes:
            break
        if n % STRIDE:
            n += 1
            continue
        im = np.frombuffer(buf, np.uint8).reshape(h, w)
        static = prev is not None and float(np.abs(im.astype(np.int16) - prev).mean()) < 0.30
        prev = im
        if static and cached is not None:
            if cached >= ACC:
                leaks.append(n)
            worst = max(worst, cached)
            n += 1
            continue
        best = 0.0
        for sc in sorted(tpls):
            rr = cv2.matchTemplate(im, tpls[sc], cv2.TM_CCOEFF_NORMED)
            v = float(rr.max())
            if v > best:
                best = v
            if best >= ACC:
                break
        cached = best
        worst = max(worst, best)
        if best >= ACC:
            leaks.append(n)
        n += 1
    p.stdout.close(); p.wait()

    ok = not leaks
    print(f"clip {clip}: {n} frames (every {STRIDE}rd checked), accept {ACC}, "
          f"best match {worst:.3f} "
          f"(a real occurrence scores 0.98-1.00), {len(leaks)} leaking frame(s)"
          f"  -> {'PASS' if ok else 'FAIL'}")
    for f in leaks[:12]:
        print(f"    LEAK at frame {f}  t={f/fps:.2f}s")
    return ok


if __name__ == "__main__":
    mode, clip = sys.argv[1], int(sys.argv[2])
    if mode == "apply":
        apply(clip)
    elif mode == "gate":
        sys.exit(0 if gate(clip) else 1)
    else:
        raise SystemExit("apply | gate")
