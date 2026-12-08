#!/usr/bin/env python3
"""Prove the sidebar is COVERED wherever a sidebar exists, over the cut only.

WHY NOT LOOK FOR THE ADDRESS. Two detectors have now failed to find an address
that a human reads instantly. verify_redaction.py sweeps a TEMPLATE and missed
it because the shot was zoomed past its scale grid. macOS Vision missed it at
every width up to native 4K because the zoom clips the tops of the glyphs.
Both were asked "can you recognise this text", and both can be wrong while the
text is perfectly legible to a person.

So ask a question a program can actually answer. The address only ever appears
in the left panel. The panel is bounded by a full-height divider, which is a
large high-contrast object. For every sampled frame:

    the RAW frame says whether a panel is there, and where it ends
    the REDACTED frame must then be UNRECOGNISABLE left of that edge

"Unrecognisable" is measured as loss of high-frequency detail, because that is
what a blur removes and what legibility depends on. A frame where the panel is
present and the detail survives is a leak, whatever the text happens to say.

    EDIT_ROOT=... python3 verify_sidebar_cover.py [--fps 2] [--clips 2,3]
"""
import json, os, subprocess, sys
import cv2, numpy as np

ROOT = os.environ["EDIT_ROOT"]
SRC = next(os.path.join(ROOT, "raw", d) for d in os.listdir(f"{ROOT}/raw")
           if os.path.isdir(os.path.join(ROOT, "raw", d)))

TW = 640                     # detection width, same basis as redact_sidebar.py
# XMIN IS A FALSE-POSITIVE FLOOR, not a guess. At 0.05 the detector fired
# on the vertical wood slats behind the presenter in a CAMERA take, at
# x=6% of the frame, and reported a leak on a clip with no screen in it.
# A side panel narrow enough to sit inside 12% of a 4K frame would be
# unusable as a panel, so anything left of that is scenery.
XMIN, XMAX = 0.12, 0.52
EDGE, RUN = 4, 0.80
DETAIL_DROP = 0.45           # covered means <45% of the raw's edge energy
MIN_RAW_DETAIL = 6.0         # below this the panel is blank anyway: nothing to read


def probe(path):
    o = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0",
                        "-show_entries", "stream=width,height", "-of", "csv=p=0", path],
                       capture_output=True, text=True).stdout.strip().split(",")
    return int(o[0]), int(o[1])


def divider(g):
    lo, hi = int(g.shape[1] * XMIN), int(g.shape[1] * XMAX)
    band = g[:, lo:hi + 1].astype(np.int16)
    run = (np.abs(np.diff(band, axis=1)) > EDGE).mean(axis=0)
    idx = np.flatnonzero(run >= RUN)
    return lo + int(idx[0]) if idx.size else None


def detail(img):
    """High-frequency energy: what a blur destroys and legibility needs."""
    return float(cv2.Laplacian(img, cv2.CV_32F, ksize=3).var())


def spans_in_cut():
    rows = json.load(open(f"{ROOT}/work/pieces.json"))
    out = {}
    for r in rows:
        out.setdefault(r["clip"], []).append((r["a"], r["b"]))
    for c in out:
        s = sorted(out[c]); m = [list(s[0])]
        for a, b in s[1:]:
            if a <= m[-1][1] + 0.5: m[-1][1] = max(m[-1][1], b)
            else: m.append([a, b])
        out[c] = m
    return out


def frames(path, a, b, fps, w, h):
    p = subprocess.Popen(["ffmpeg", "-v", "error", "-ss", f"{a}", "-to", f"{b}",
                          "-i", path, "-vf", f"fps={fps},scale={w}:{h}",
                          "-f", "rawvideo", "-pix_fmt", "gray", "-"],
                         stdout=subprocess.PIPE,
                         stderr=subprocess.DEVNULL)
    while True:
        buf = p.stdout.read(w * h)
        if len(buf) < w * h: break
        yield np.frombuffer(buf, np.uint8).reshape(h, w)
    p.stdout.close(); p.wait()


def run(clip, spans, fps):
    red = f"{ROOT}/work/blur/{clip}_redacted.mov"
    raw = next((f"{SRC}/{clip}{e}" for e in (".mp4", ".MP4")
                if os.path.exists(f"{SRC}/{clip}{e}")), None)
    if not os.path.exists(red):
        # A clip with no redacted render is only a leak if it HAS a panel.
        # Camera takes have no screen at all, so decide by looking rather than
        # by assuming: sample the raw and see whether a divider ever appears.
        W0, H0, _ = None, None, None
        try:
            W0, H0 = probe(raw)
        except Exception:
            return "NO SOURCE", 0, 0, [("-", "clip missing from raw/")]
        th0 = int(TW * H0 / W0) // 2 * 2
        seen = 0
        for a, b in spans[:6]:
            for fr in frames(raw, a, min(b, a + 6), 0.5, TW, th0):
                if divider(fr) is not None:
                    seen += 1
        if seen:
            return "NO REDACTED RENDER", 0, 0, [
                ("-", f"panel seen on {seen} sampled frame(s) but clip is used raw")]
        return "camera only, no panel", 0, 0, []
    W, H = probe(raw)
    th = int(TW * H / W) // 2 * 2
    leaks, n, panel = [], 0, 0
    for a, b in spans:
        gr = frames(raw, a, b, fps, TW, th)
        gd = frames(red, a, b, fps, TW, th)
        k = 0
        for fr, fd in zip(gr, gd):
            n += 1; k += 1
            x = divider(fr)
            if x is None:
                continue                    # no panel on screen, nothing to cover
            panel += 1
            r = fr[:, :x]; d = fd[:, :x]
            dr = detail(r)
            if dr < MIN_RAW_DETAIL:
                continue                    # blank panel, nothing legible anyway
            if detail(d) > dr * DETAIL_DROP:
                leaks.append((round(a + (k - 1) / fps, 2),
                              f"panel to x={x}, detail {detail(d):.0f} of {dr:.0f} kept"))
    return "checked", n, panel, leaks


if __name__ == "__main__":
    fps = 2.0
    if "--fps" in sys.argv: fps = float(sys.argv[sys.argv.index("--fps") + 1])
    only = None
    if "--clips" in sys.argv:
        only = {int(x) for x in sys.argv[sys.argv.index("--clips") + 1].split(",")}
    cut = spans_in_cut()
    bad = 0
    for clip in sorted(cut):
        if only and clip not in only: continue
        tag, n, panel, leaks = run(clip, cut[clip], fps)
        bad += len(leaks)
        state = "LEAK" if leaks else ("clean" if panel else "no panel in cut")
        print(f"clip {clip:2d}  {n:5d} frames, panel on {panel:5d}   {tag:22} {state}",
              flush=True)
        for t, why in leaks[:12]:
            print(f"        src {t}s  {why}", flush=True)
    print(f"\n{bad} UNCOVERED FRAME(S)" if bad else "\nSIDEBAR COVERED EVERYWHERE IT APPEARS")
