#!/usr/bin/env python3
"""Cut one template per RENDERING of the string, per clip.

    EDIT_ROOT=... python3 make_templates.py [clip ...]

WHY ONE TEMPLATE PER CLIP IS NOT ENOUGH, measured rather than assumed.

A screen capture that zooms does not SCALE the picture, it re-renders the text
at the new size: different hinting, different antialiasing, different stroke
weights. Correlating a 1x template upscaled 2.5x against that re-render is a
weak match no matter how fine the scale grid is. On clip 7 the address is
plainly legible at 2.5x and the best score over a grid with 1% resolution was
0.749 -- BELOW two pieces of ordinary tab-bar noise at 0.752. The tracker
preferred the noise, painted the blur 1100px away from the address on every
zoomed frame, and the string shipped legible. That is "the fucking blur is
everywhere, wtf" and "you're over blurring and your blur is on places that
aren't the ip" in one defect.

Cut a SECOND template from the clip's own zoomed frames and it matches at 0.92
where it belongs and 0.41 everywhere else. That separation is what lets the
accept floor sit above the noise instead of underneath it.

So: sample the clip, find the best match with the templates known so far, and
whenever the winner is at a scale no existing template covers, cut a new
template at the SOURCE resolution from that frame. Repeat until nothing new
turns up. The result is `tpl_<clip>.png`, `tpl_<clip>b.png`, ... and the tracker
searches all of them.
"""
import glob
import os
import subprocess
import sys

import cv2
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import track_ip as tr                                          # noqa: E402

E = os.environ["EDIT_ROOT"]
RED = f"{E}/work/redact"
STEP = 0.5                 # sampling interval, seconds
# ...but never more than this many samples. At a flat 0.5s a 5-minute clip is
# 610 samples and one discovery pass over it is most of an hour, which is the
# oversubscription lesson wearing a different hat. A rendering that appears in
# a capture appears for seconds at a time, so 140 samples spread over the clip
# find it just as well.
MAX_SAMPLES = 140
FIND = 0.70                # loose: this is looking for CANDIDATES, not deciding
# CUTTING a template is a decision, and it must be a confident one. At 0.70 the
# first run cut a "template" out of a 0.737 false positive on clip 7's tab bar,
# which would have taught the tracker to blur the tab bar on purpose. 0.90 is
# where the gate calls an occurrence legible, so it is where a rendering is real.
CUT = 0.90
NEAR = 0.06                # a scale within 6% of 1.0 is already covered
MAX_TPL = 4
SUFFIX = ["", "b", "c", "d", "e"]


def src(clip):
    for pat in (f"{E}/raw/clips/{clip}.*", f"{E}/raw/*/{clip}.*", f"{E}/raw/{clip}.*"):
        hits = sorted(glob.glob(pat))
        if hits:
            return hits[0]
    raise SystemExit(f"clip {clip} not found")


def grid(top):
    g, s = [], 0.90
    while s <= top + 1e-9:
        g.append(round(s, 3)); s *= 1.04
    return sorted(set(g) | {1.0})


def samples(path, ww, w, h, step=None):
    step = step or STEP
    p = subprocess.Popen(
        ["ffmpeg", "-v", "error", "-i", path, "-vf", f"fps=1/{step},scale={ww}:-1",
         "-f", "rawvideo", "-pix_fmt", "gray", "-"], stdout=subprocess.PIPE)
    i = 0
    while True:
        b = p.stdout.read(w * h)
        if len(b) < w * h:
            break
        yield i * step, np.frombuffer(b, np.uint8).reshape(h, w)
        i += 1
    p.stdout.close(); p.wait()


def full_frame(path, t, W, H):
    r = subprocess.run(["ffmpeg", "-v", "error", "-ss", str(t), "-i", path,
                        "-frames:v", "1", "-f", "rawvideo", "-pix_fmt", "gray", "-"],
                       capture_output=True)
    if len(r.stdout) < W * H:
        return None
    return np.frombuffer(r.stdout[:W * H], np.uint8).reshape(H, W)


def build(clip, top):
    """ONE sampling pass, then cut a template per distinct rendering found.

    The first version re-scanned the whole clip after every template it cut,
    which is five passes for four templates and by far the slowest thing in the
    pipeline. It does not need to: one pass over the samples records, for each
    one, WHICH SCALE won and WHERE - and the distinct scale clusters in that
    record are exactly the renderings the clip contains.
    """
    path = src(clip)
    D = float(subprocess.run(["ffprobe", "-v", "error", "-show_entries",
                              "format=duration", "-of", "csv=p=0", path],
                             capture_output=True, text=True).stdout or 0)
    step = max(STEP, D / MAX_SAMPLES) if D else STEP
    SW, SH, _ = tr.probe(path)
    ww = tr.work_width(SW)
    w, h = tr.geometry(path, ww)
    k = SW / w
    p0 = f"{RED}/tpl_{clip}.png"
    if not os.path.exists(p0):
        p0 = f"{RED}/tpl.png"
    if not os.path.exists(p0):
        raise SystemExit(f"clip {clip}: no template to start from")
    t0 = cv2.cvtColor(cv2.imread(p0), cv2.COLOR_BGR2GRAY)
    b0 = cv2.resize(t0, (max(8, int(t0.shape[1] / k)), max(4, int(t0.shape[0] / k))))
    tpls = {}
    for s in grid(top):
        tw, th = int(b0.shape[1] * s), int(b0.shape[0] * s)
        if 8 < tw < w and 4 < th < h:
            tpls[s] = cv2.resize(b0, (tw, th))

    # ITERATE, CHEAPLY. Each template raises what the next pass can see: clip
    # 7's 2.5x rendering scores 0.73 against the 1x template and well over 0.90
    # against the 1.28x one cut in the first pass. One pass over the samples is
    # a few seconds, so run until nothing new clears CUT.
    tplsets = [tpls]
    bases = [b0]
    # ABSOLUTE scale of each template, relative to the one we started from, and
    # the band the tracker will search around it (0.55..1.35 of itself). A new
    # template is only worth cutting for a rendering that falls OUTSIDE every
    # band - otherwise the iteration keeps cutting 200-byte slivers of things
    # already covered, which is what it did on the first run.
    absS = [1.0]
    BAND = (0.55, 1.35)
    cut = 0
    wins = []
    for _ in range(MAX_TPL):
        wins = []
        # KEEP THE BEST PER SCALE, NOT THE SAMPLE'S ARGMAX. The whole point is
        # to find a rendering the current templates match BADLY, and by
        # definition something else outscores it: on clip 7 the 2.5x address
        # scored 0.733 while a piece of tab-bar noise at 0.9x scored 0.738, so
        # an argmax-per-sample pass proposed nothing at all and the zoomed
        # rendering stayed invisible for another round.
        for t, im in samples(path, ww, w, h, step):
            for i, d in enumerate(tplsets):
                for s, tt in d.items():
                    rr = cv2.matchTemplate(im, tt, cv2.TM_CCOEFF_NORMED)
                    _, mx, _, ml = cv2.minMaxLoc(rr)
                    if mx >= FIND:
                        wins.append((mx, s, int(ml[0] * k), int(ml[1] * k),
                                     int(tt.shape[1] * k), int(tt.shape[0] * k), t, i))
        if not wins:
            break
        # the strongest win at a scale NO template already covers near 1.0
        # OUT-OF-BAND CANDIDATES ARE PROPOSED, NOT TRUSTED. A rendering no
        # template covers is exactly the one that cannot be detected
        # confidently yet -- clip 7's 2.5x address scores 0.73 against the 1x
        # template -- so demanding CUT here can never cut the template that
        # would fix it. The tool proposes at FIND and the cut templates are
        # then LOOKED AT before tracking: they are small crops, and reading
        # them takes a minute for the whole film.
        cand = None
        for bw in sorted(wins, key=lambda x: -x[0]):
            a = absS[bw[7]] * bw[1]            # the rendering's absolute scale
            if any(BAND[0] * A <= a <= BAND[1] * A for A in absS):
                continue                       # a template already covers it
            if bw[0] < FIND:
                continue
            cand = bw
            break
        if cand is None:
            break
        score, sc, x, y, bw_, bh_, t, _i = cand
        fr = full_frame(path, t, SW, SH)
        if fr is None:
            break
        x0, y0 = max(0, x), max(0, y)
        x1, y1 = min(SW, x + bw_), min(SH, y + bh_)
        if x1 - x0 < 24 or y1 - y0 < 8:
            break
        out = f"{RED}/tpl_{clip}{SUFFIX[cut + 1]}.png"
        cv2.imwrite(out, fr[y0:y1, x0:x1])
        print(f"  clip {clip}: cut {os.path.basename(out)} {x1-x0}x{y1-y0} "
              f"at t={t:.1f}s scale {sc} src {x0},{y0} (score {score:.3f})", flush=True)
        nb = cv2.cvtColor(cv2.imread(out), cv2.COLOR_BGR2GRAY)
        nb = cv2.resize(nb, (max(8, int(nb.shape[1] / k)), max(4, int(nb.shape[0] / k))))
        d = {}
        for s in grid(top):
            tw, th = int(nb.shape[1] * s), int(nb.shape[0] * s)
            if 8 < tw < w and 4 < th < h:
                d[s] = cv2.resize(nb, (tw, th))
        bases.append(nb); tplsets.append(d)
        absS.append(absS[cand[7]] * sc)
        cut += 1
    n = cut
    if not wins:
        print(f"clip {clip}: nothing found at any scale - no templates cut", flush=True)
        return
    print(f"clip {clip}: {len(wins)} sample(s) with a match, {n} zoomed template(s)",
          flush=True)


if __name__ == "__main__":
    top = float(os.environ.get("SCALE_MAX", "3.00"))
    for c in (int(a) for a in sys.argv[1:]):
        build(c, top)
