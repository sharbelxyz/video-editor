#!/usr/bin/env python3
"""Cover the app's SIDE PANEL, in parallel, instead of hunting the string in it.

READ THIS BEFORE REACHING FOR redact_tracked_TEMPLATE.py.

Recognising a short string wherever it appears is a hard problem, and on the
one edit it failed FOUR separate times, each failure costing about an hour
of compute and each one looking finished:

  1. the mask was only 92% opaque, because a piped GRAY rawvideo mask arrives
     tagged LIMITED range, so 255 lands as ~235 and the text stayed readable
     under something that looked blurred
  2. the scale grid stepped straight over the size the text actually was
  3. a local search window drifted onto neighbouring text and kept "succeeding"
  4. the scale ceiling was measured on the longest clips rather than the most
     zoomed-in one, so a b-roll shot at 2.5x was never covered

It shipped a leak anyway, and a second pass with OCR missed the same address at
every width up to native 4K, because the zoom clipped the tops of the glyphs.

An address lives in the SIDE PANEL. The panel is bounded by a DIVIDER: one
vertical line running the full height of the window. That is a far larger,
far higher-contrast object than 20px of grey type, it is found by one gradient
pass per frame, and when the shot is zoomed into the content pane there is no
such column, which is also the correct answer of "no panel, nothing to cover".

Cover the WHOLE column, not a row inside it. A row needs the panel's layout,
which reorders as items arrive, and that is the same recognition problem in a
smaller costume. Where a row genuinely must stay readable, name it in
`keep_rows` and accept that you are back to recognition for that one shot.

CLIPS RUN CONCURRENTLY. Each clip is a single ffmpeg decode plus a cheap numpy
pass, so it is largely one core; running them one after another left most of the
machine idle and was the single largest block of wall clock in the pipeline.

    EDIT_ROOT=... python3 redact_panel.py                # every clip in redact_panel.json
    EDIT_ROOT=... python3 redact_panel.py 2 3 5          # just these
    EDIT_ROOT=... python3 redact_panel.py --jobs 4

Config, `$EDIT_ROOT/redact_panel.json`. Nothing here may name a clip number:

    {"clips": [2, 3, 4, 5, 6],
     "side": "left",
     "fixed": {"3": {"from": 58.2, "rects": [[572, 1372, 1854, 1928]]}}}

`fixed` is for regions that are NOT in the panel and do not move, in SOURCE
pixels: the on-camera "I am going to blur out the emails" report, a phone
recording with no panel at all. `from` is the second it first appears.
"""
import json, os, sys
from concurrent.futures import ProcessPoolExecutor, as_completed
import subprocess
import cv2, numpy as np

ROOT = os.environ.get("EDIT_ROOT") or sys.exit("EDIT_ROOT not set")
SRC = next(os.path.join(ROOT, "raw", d) for d in os.listdir(f"{ROOT}/raw")
           if os.path.isdir(os.path.join(ROOT, "raw", d)))
OUT = f"{ROOT}/work/blur"

TW = 640                  # detection width; the divider is a whole-height line
# XMIN IS A FALSE-POSITIVE FLOOR, not a guess. At 0.05 the detector fired
# on the vertical wood slats behind the presenter in a CAMERA take, at
# x=6% of the frame, and reported a leak on a clip with no screen in it.
# A side panel narrow enough to sit inside 12% of a 4K frame would be
# unusable as a panel, so anything left of that is scenery.
XMIN, XMAX = 0.12, 0.52   # where a panel divider can be, as a frame fraction
EDGE = 4                  # per-pixel gradient that counts as "on the line"
RUN = 0.80                # share of the height the line must cover
PAD = 10                  # cover this far past the divider, detection pixels
HOLD = 10                 # keep the last width for this many frames after a miss
PRE = 10                  # ...and cover this many before the first hit


def cfg():
    p = f"{ROOT}/redact_panel.json"
    if not os.path.exists(p):
        raise SystemExit(f"!! no {p}. See the docstring for its shape.")
    return json.load(open(p))


def probe(path):
    o = subprocess.run(
        ["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries",
         "stream=width,height,r_frame_rate", "-of", "csv=p=0", path],
        capture_output=True, text=True).stdout.strip().split(",")
    n, d = o[2].split("/")
    return int(o[0]), int(o[1]), int(n) / int(d)


def divider(g):
    """x of the panel's inner edge, in detection pixels, or None."""
    lo, hi = int(g.shape[1] * XMIN), int(g.shape[1] * XMAX)
    band = g[:, lo:hi + 1].astype(np.int16)
    # a vertical line is a column where almost every ROW steps in brightness
    run = (np.abs(np.diff(band, axis=1)) > EDGE).mean(axis=0)
    idx = np.flatnonzero(run >= RUN)
    return lo + int(idx[0]) if idx.size else None


def run_clip(clip, fixed):
    path = next(f"{SRC}/{clip}{e}" for e in (".mp4", ".MP4", ".mov", ".MOV")
                if os.path.exists(f"{SRC}/{clip}{e}"))
    W, H, fps = probe(path)
    th = int(TW * H / W) // 2 * 2
    dst = f"{OUT}/{clip}_redacted.mov"

    p = subprocess.Popen(
        ["ffmpeg", "-v", "error", "-i", path, "-vf", f"scale={TW}:{th}",
         "-f", "rawvideo", "-pix_fmt", "gray", "-"],
        stdout=subprocess.PIPE, stderr=subprocess.DEVNULL)
    widths = []
    while True:
        b = p.stdout.read(TW * th)
        if len(b) < TW * th:
            break
        widths.append(divider(np.frombuffer(b, np.uint8).reshape(th, TW)))
    p.stdout.close(); p.wait()
    n = len(widths)
    found = sum(1 for w in widths if w)

    # carry each hit over the frames either side: a divider momentarily lost
    # mid-zoom must not open a hole in the cover
    solid = list(widths)
    for i, w in enumerate(widths):
        if not w:
            continue
        for j in range(max(0, i - PRE), min(n, i + HOLD + 1)):
            if not solid[j] or solid[j] < w:
                solid[j] = w

    rects = fixed.get("rects", []) if fixed else []
    rfrom = fixed.get("from") if fixed else None
    sx, sy = TW / W, th / H
    enc = subprocess.Popen(
        ["ffmpeg", "-v", "error", "-y", "-i", path,
         "-f", "rawvideo", "-pix_fmt", "gray", "-s", f"{TW}x{th}",
         "-r", f"{fps}", "-i", "-",
         "-filter_complex",
         # setrange=full: a rawvideo GRAY mask arrives tagged LIMITED, so 255
         # lands as ~235 and a merge never reaches full opacity. The region
         # looks blurred and the text under it stays readable.
         f"[0:v]scale=iw/48:ih/48,scale={W}:{H}:flags=neighbor,"
         f"boxblur=10:1,format=yuva444p[bl];"
         f"[1:v]setrange=full,scale={W}:{H}:flags=bilinear,format=gray,"
         f"boxblur=8:1[mk];[bl][mk]alphamerge[a];[0:v][a]overlay=0:0[v]",
         "-map", "[v]", "-map", "0:a?", "-c:v", "libx264",
         "-preset", "ultrafast", "-crf", "12", "-pix_fmt", "yuv420p",
         "-c:a", "copy", dst],
        stdin=subprocess.PIPE, stderr=subprocess.DEVNULL)
    blank = np.zeros((th, TW), np.uint8)
    for i in range(n):
        w = solid[i]
        want = rfrom is not None and i / fps >= rfrom
        m = blank
        if w or want:
            m = blank.copy()
            if w:
                cv2.rectangle(m, (0, 0), (w + PAD, th), 255, -1)
            if want:
                for a, b_, c, d in rects:
                    cv2.rectangle(m, (int(a * sx), int(b_ * sy)),
                                  (int(c * sx), int(d * sy)), 255, -1)
        enc.stdin.write(m.tobytes())
    enc.stdin.close()
    enc.wait()
    return clip, n, found, dst


def main():
    c = cfg()
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    jobs = int(sys.argv[sys.argv.index("--jobs") + 1]) if "--jobs" in sys.argv \
        else max(1, min(6, (os.cpu_count() or 4) // 2))
    clips = [int(a) for a in args] or c["clips"]
    fixed = {int(k): v for k, v in c.get("fixed", {}).items()}
    os.makedirs(OUT, exist_ok=True)
    print(f"redacting {len(clips)} clip(s) across {jobs} worker(s)", flush=True)
    with ProcessPoolExecutor(max_workers=jobs) as ex:
        futs = {ex.submit(run_clip, cl, fixed.get(cl)): cl for cl in clips}
        for f in as_completed(futs):
            clip, n, found, dst = f.result()
            print(f"  clip {clip:2d}  {n:6d} frames, panel on {found:6d} "
                  f"({100*found/max(n,1):3.0f}%)  -> {os.path.basename(dst)}",
                  flush=True)
    print("\nNow run verify_panel_cover.py. It is not optional: every previous\n"
          "method here shipped a leak that looked finished.")


if __name__ == "__main__":
    main()
