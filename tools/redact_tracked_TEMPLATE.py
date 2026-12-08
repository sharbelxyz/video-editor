#!/usr/bin/env python3
"""Render redacted stand-ins for the screen recordings.

TWO redactions, and they need different machinery:

  THE CLIENT EMAIL REPORT  the presenter asks for this on camera ("I'm going to blur out
     the emails because they're sensitive and private"). It is a block of real
     addresses, client names and deal values, and it sits in a window that
     measures STATIC (frame-to-frame mean difference 0.06-0.35 across clip 3's
     59-69s and clip 4's 60-71s), so a fixed rect is correct. It was verified by
     drawing it back onto a frame (lessons 44).

  THEIR OWN ADDRESS IN THE SIDEBAR  the presenter did not ask for this and it is on screen
     for nearly every second of all five recordings. Screen Studio zooms, so it
     MOVES AND SCALES and a fixed box would slide off it (lessons 14). This
     tracks the string itself by template match.

ARCHITECTURE. The obvious build - decode 4K, blur in numpy, re-encode - ran at
2.5 fps because 4K60 raw is 1.5 GB/s through a pipe, not because matching is
slow. So the picture never enters Python at all:

    1  track at QUARTER res off a small pipe            (cheap)
    2  write a per-frame MASK as gray rawvideo          (0.5 MB/frame)
    3  ffmpeg maskedmerge: base, blurred base, mask     (no round trip)

Reads from 0 and computes t as n/FPS: -ss before -i does NOT apply to a
rawvideo pipe (lessons 236). FPS comes off the file, never the project's 50
(lessons 235).

    EDIT_ROOT=... python3 redact_pii.py [clip ...]
"""
import cv2, json, numpy as np, os, subprocess, sys

ROOT = os.environ["EDIT_ROOT"]
SRC = next(os.path.join(ROOT, "raw", d) for d in os.listdir(f"{ROOT}/raw")
           if os.path.isdir(os.path.join(ROOT, "raw", d)))
OUT = f"{ROOT}/work/blur"
os.makedirs(OUT, exist_ok=True)

# The report block, in SOURCE pixels, per clip, and the frame it lands on.
REPORT = {3: [(572, 1372, 1854, 1928)], 4: [(572, 612, 1854, 2160)]}
REPORT_FROM = {3: 58.2, 4: 59.2}

TPL = cv2.imread(f"{ROOT}/work/frames/tpl_email.png", cv2.IMREAD_GRAYSCALE)
# 1918, NOT 959. At half that width the template is 58x10 px and stops being
# discriminative: real occurrences score 0.75 and small blurry UI text scores
# 0.73-0.78, so the two overlap. At 1918 a real hit clears 0.85.
TW = 1918
# The sidebar hugs the LEFT of the window in every layout Screen Studio makes,
# so the string is never in the right of frame. Bounding the search kills the
# false positives AND makes the sweep two and a half times cheaper.
XMAX = 0.60
PAD = 22                          # over-cover: a sliver is the failure mode
HOLD = 14                         # keep the last rect this many frames AFTER
PRE = 14                          # ...and cover this many BEFORE the first hit
GROW = 8                          # extra padding on a pre/post-roll rect
SWEEP_EVERY = 4                   # frames between cold sweeps while lost
# THE SAME GRID THE GATE USES, and a LOWER threshold. verify_redaction sweeps
# 0.90 in steps of 0.05; this started at 0.92, so it never tried scale 1.00  - 
# and on one clip the string sat at exactly 1.00, scoring 0.909 for the gate and
# 0.797 for the tracker at its nearest 1.02. The fix was less sensitive than the
# check that grades it, which is lessons 162 in the scale domain: take the
# number AND the grid from the verifier, never independently.
# CEILING 3.60, NOT 2.40. The first ceiling was MEASURED - 100 frames across
# the two longest recordings, zero hits above scale 1.60 - and it did not
# generalise: the b-roll clip is recorded at a far larger UI zoom throughout,
# and the string sits there at scale 2.5. Above the ceiling the matcher cannot
# see it AT ALL, so the tracker left it legible and the gate reported "all
# covered" because it never detected the string in the first place. A bound
# measured on the longest clips is not a bound measured on the WORST ones.
SCALES = [round(s, 2) for s in np.arange(0.90, 3.60, 0.05)]
FIND = 0.76                       # strictly below the gate's 0.80
KEEP = 0.72                       # a re-find at a known scale may be looser

# NO LOCAL WINDOW. Searching a +/-46px box around the last hit is the obvious
# optimisation and it has one bad failure mode: the window accepts the best
# thing IN IT, so once the match drifts onto neighbouring UI text the tracker
# keeps "succeeding" there, never re-sweeps, and blurs the wrong spot while the
# real string sits uncovered - which is exactly what the gate caught on clip 11
# at 0.945. Sweeping the WHOLE STRIP at the two or three scales either side of
# the known one costs about 40ms a frame, which is cheaper than the cold sweeps
# the drift was causing anyway, and it cannot lock onto the wrong thing.
NEAR = 0.09                       # scale band to re-search at once locked

# THERE IS NO FIXED HOME RECT. The first version of this assumed one, because
# the string sat at exactly (70, 286) on every sample I happened to take, and
# checked a +/-12px window around it. The sidebar is a LIST: its rows reorder as
# conversations arrive, so the row the string is on moves by tens of pixels
# without any zoom at all. That window then clipped the template and scored
# 0.000 -- not "no match", a arithmetic artefact of the window being smaller
# than the thing it was searching for -- and the address shipped legible on a
# frame the gate later caught at 0.937. Search the whole sidebar strip.


def probe(path):
    o = subprocess.run(
        ["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries",
         "stream=width,height,r_frame_rate", "-of", "csv=p=0", path],
        capture_output=True, text=True).stdout.strip().split(",")
    num, den = o[2].split("/")
    return int(o[0]), int(o[1]), int(num) / int(den)


def sweep(g, tpl, scales, x0=0, y0=0):
    best = (0.0, None)
    for s in scales:
        th, tw = int(tpl.shape[0] * s), int(tpl.shape[1] * s)
        if th < 6 or tw < 20 or th >= g.shape[0] or tw >= g.shape[1]:
            continue
        r = cv2.matchTemplate(g, cv2.resize(tpl, (tw, th)), cv2.TM_CCOEFF_NORMED)
        _, mx, _, loc = cv2.minMaxLoc(r)
        if mx > best[0]:
            best = (mx, (x0 + loc[0], y0 + loc[1], tw, th, s))
    return best


def run(clip):
    path = f"{SRC}/{clip}.mp4"
    W, H, fps = probe(path)
    th_ = int(TW * H / W) // 2 * 2
    dst = f"{OUT}/{clip}_redacted.mov"

    # ── 1. track ───────────────────────────────────────────────────────
    k = TW / W
    tpl = cv2.resize(TPL, (int(TPL.shape[1] * k), int(TPL.shape[0] * k)))
    strip = int(TW * XMAX)
    p = subprocess.Popen(
        ["ffmpeg", "-v", "error", "-i", path, "-vf", f"scale={TW}:{th_}",
         "-f", "rawvideo", "-pix_fmt", "gray", "-"], stdout=subprocess.PIPE)
    track, state, n, found, since, last = [], None, 0, 0, SWEEP_EVERY, None
    while True:
        buf = p.stdout.read(TW * th_)
        if len(buf) < TW * th_:
            break
        g = np.frombuffer(buf, np.uint8).reshape(th_, TW)
        r = None
        if state:
            sc = state[4]
            near = [v for v in SCALES if abs(v - sc) < NEAR] or [sc]
            b_ = sweep(g[:, :strip], tpl, near)
            if b_[0] >= KEEP:
                r = b_[1]
        if r is None:
            since += 1
            if since >= SWEEP_EVERY:
                since = 0
                b_ = sweep(g[:, :strip], tpl, SCALES)
                if b_[0] >= FIND:
                    r = b_[1]
        if r:
            state, found, last = r, found + 1, (n, r)
            track.append((n, r[0], r[1], r[2], r[3]))
        elif last and n - last[0] <= HOLD:
            track.append((n,) + tuple(last[1][:4]))
        else:
            state = None
        n += 1
        if n % 1200 == 0:
            print(f"  clip {clip} track {n/fps:6.1f}s  hit {found}/{n}", flush=True)
    p.wait()
    print(f"  clip {clip}: {n} frames, string located on {found} "
          f"({100*found/max(n,1):.0f}%)", flush=True)

    # ── 2. mask ────────────────────────────────────────────────────────
    #
    # DILATE THE TRACK. Detection is not instantaneous: while the string is
    # absent the sweep only runs every SWEEP_EVERY frames, so the frames
    # between it appearing and being found are uncovered - measured on clip 11,
    # the string was legible from frame 971 and the blur did not start until
    # ~990. That is a third of a second of a readable email address, and it is
    # exactly what the gate caught. Carry each hit's rect backwards over the
    # detection latency and forwards over the same, padded, since over-covering
    # is invisible and under-covering is the whole failure.
    by_frame = {t[0]: t[1:5] for t in track}
    hits = sorted(by_frame)
    for k in hits:
        x, y, w, h_ = by_frame[k]
        grown = (x - GROW, y - GROW, w + 2 * GROW, h_ + 2 * GROW)
        for j in list(range(k - PRE, k)) + list(range(k + 1, k + 1 + HOLD)):
            if 0 <= j < n and j not in by_frame:
                by_frame[j] = grown
    sx, sy = TW / W, th_ / H
    rep = [(int(a*sx), int(b*sy), int(c*sx), int(d*sy))
           for a, b, c, d in REPORT.get(clip, [])]
    rfrom = REPORT_FROM.get(clip)
    enc = subprocess.Popen(
        ["ffmpeg", "-v", "error", "-y",
         "-i", path,
         "-f", "rawvideo", "-pix_fmt", "gray", "-s", f"{TW}x{th_}", "-r", f"{fps}",
         "-i", "-",
         "-filter_complex",
         # A rawvideo GRAY mask arrives tagged LIMITED range, so 255 lands as
         # ~235 and maskedmerge only ever reaches 92% opacity - the region
         # looks blurred and the text underneath is still readable. Verified
         # side by side on one frame. setrange=full + alphamerge is opaque.
         f"[0:v]scale=iw/48:ih/48,scale={W}:{H}:flags=neighbor,"
         f"boxblur=10:1,format=yuva444p[bl];"
         f"[1:v]setrange=full,scale={W}:{H}:flags=bilinear,"
         f"format=gray,boxblur=8:1[mk];"
         f"[bl][mk]alphamerge[blA];[0:v][blA]overlay=0:0[v]",
         # An INTERMEDIATE, not a deliverable: both cutters re-encode it, so the
         # only requirement is that it be visually transparent. crf 15 at
         # "faster" ran a 90s clip in 40 minutes; ultrafast at crf 12 is a
         # bigger file, the same picture, and about eight times quicker.
         "-map", "[v]", "-map", "0:a?", "-c:v", "libx264",
         "-preset", "ultrafast", "-crf", "12", "-pix_fmt", "yuv420p",
         "-c:a", "copy", dst],
        stdin=subprocess.PIPE)
    blank = np.zeros((th_, TW), np.uint8)
    for i in range(n):
        m = blank
        r = by_frame.get(i)
        if r or (rfrom is not None and i / fps >= rfrom):
            m = blank.copy()
            if r:
                x, y, w, h = r
                cv2.rectangle(m, (x - PAD, y - PAD), (x + w + PAD, y + h + PAD),
                              255, -1)
            if rfrom is not None and i / fps >= rfrom:
                for a, b, c, d in rep:
                    cv2.rectangle(m, (a, b), (c, d), 255, -1)
        enc.stdin.write(m.tobytes())
    enc.stdin.close()
    enc.wait()
    print(f"  clip {clip} -> {dst}", flush=True)


if __name__ == "__main__":
    for c in ([int(a) for a in sys.argv[1:]] or [2, 3, 4, 5, 6, 8, 10, 11, 12]):
        run(c)
