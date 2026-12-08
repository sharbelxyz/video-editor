#!/usr/bin/env python3
"""Prove the redaction covers its WHOLE window, not the one frame I looked at.

A tracked box that is correct at 20.0s and absent at 20.6s looks identical in a
spot check (lessons 237). So this samples every STEP seconds of the whole clip.

THREE THINGS THIS GOT WRONG BEFORE, all of them the check asking the wrong
question rather than using the wrong threshold:

  1  It ran the template match against the REDACTED render and called any score
     over 0.70 a leak. That reported 56 leaks on one clip and every one was a
     blank rounded corner - a small run of grey glyphs on a light ground
     correlates 0.71 with any smooth light region once the scale drops below
     0.9. Screen Studio only ever zooms IN, so the unzoomed layout is the
     SMALLEST the string is ever drawn and anything below 0.9 cannot be it.

  2  It measured absolute ink. The string's rect necessarily touches the rows
     above and below it, whose ink keeps the count in the thousands even when
     the string itself is a mosaic. The measurement has to be RELATIVE: the
     same rect, the same frame, before and after.

  3  It found the rect on a frame decoded through an `fps` filter and then
     measured it on a frame decoded with `-ss`. Those are not the same frame,
     and during a zoom they are a long way apart - which reported a leak on a
     frame I had already looked at and confirmed was covered. Both files are
     now walked through the SAME decode, frame index against frame index.

    EDIT_ROOT=... python3 verify_redaction.py [clip ...]
"""
import cv2, numpy as np, os, subprocess, sys

ROOT = os.environ["EDIT_ROOT"]
SRC = next(os.path.join(ROOT, "raw", d) for d in os.listdir(f"{ROOT}/raw")
           if os.path.isdir(os.path.join(ROOT, "raw", d)))
BLUR = f"{ROOT}/work/blur"
TPL = cv2.imread(f"{ROOT}/work/frames/tpl_email.png", cv2.IMREAD_GRAYSCALE)
STEP = 0.4
# fps=1/0.4 does NOT resolve to 2.5: sample 40 came back as source frame 971
# rather than 960, so every timestamp this gate printed was ~0.2s out and sent
# the investigation to the wrong frame. State the rate as a rational.
FPS_N, FPS_D = 5, 2
# 1918, NOT 959. At half that width the template is 58x10 px and stops being
# discriminative: real occurrences score 0.748-0.753 and small blurry UI text
# scores 0.73-0.78, so the two overlap and the gate reports whatever it likes.
# At 1918 the template is 117x21 and a real hit clears 0.80.
TW = 1918
# The sidebar hugs the LEFT edge of the window in every layout Screen Studio
# produces, so the string cannot be in the right of frame. Bounding the search
# removes the remaining false positives AND makes the sweep three times cheaper.
XMAX = 0.42
# CEILING 3.60, NOT 2.40. The first ceiling was MEASURED - 100 frames across
# the two longest recordings, zero hits above scale 1.60 - and it did not
# generalise: the b-roll clip is recorded at a far larger UI zoom throughout,
# and the string sits there at scale 2.5. Above the ceiling the matcher cannot
# see it AT ALL, so the tracker left it legible and the gate reported "all
# covered" because it never detected the string in the first place. A bound
# measured on the longest clips is not a bound measured on the WORST ones.
SCALES = [round(s, 2) for s in np.arange(0.90, 3.60, 0.05)]
FIND = 0.80
EDGE_MIN = 250       # below this the rect has no legible ink to protect
LEAK_RATIO = 0.30    # what fraction of the original's ink may survive
SHRINK = 0.10        # pull the rect off its neighbours before measuring

# The client email report, in SOURCE pixels, and the frame it lands on.
REPORT = {3: [(572, 1372, 1854, 1928)], 4: [(572, 612, 1854, 2160)]}
REPORT_FROM = {3: 58.2, 4: 59.2}


def duration(path):
    return float(subprocess.run(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration",
         "-of", "csv=p=0", path], capture_output=True, text=True).stdout.strip())


def height(path):
    probe = subprocess.run(
        ["ffmpeg", "-v", "error", "-i", path, "-vf", f"scale={TW}:-2",
         "-frames:v", "1", "-f", "rawvideo", "-pix_fmt", "gray", "-"],
        capture_output=True).stdout
    return len(probe) // TW


def frames(path, h):
    """Every STEP seconds, at TW wide, gray. ASK the decoder for its geometry
    rather than deriving it (lessons 131)."""
    p = subprocess.Popen(
        ["ffmpeg", "-v", "error", "-i", path, "-vf",
         f"fps={FPS_N}/{FPS_D},scale={TW}:{h}", "-f", "rawvideo", "-pix_fmt", "gray", "-"],
        stdout=subprocess.PIPE)
    while True:
        b = p.stdout.read(TW * h)
        if len(b) < TW * h:
            break
        yield np.frombuffer(b, np.uint8).reshape(h, TW)
    p.wait()


def density(img, rect):
    x1, y1, x2, y2 = rect
    x1, y1 = max(0, x1), max(0, y1)
    x2, y2 = min(img.shape[1], x2), min(img.shape[0], y2)
    if x2 - x1 < 4 or y2 - y1 < 3:
        return None
    roi = img[y1:y2, x1:x2]
    return round(cv2.Canny(roi, 60, 160).sum() / 255 / (roi.size / 1e6))


def main():
    clips = [int(a) for a in sys.argv[1:]] or [2, 3, 4, 5, 6, 8, 10, 11, 12]
    tpl = cv2.resize(TPL, (int(TPL.shape[1] * TW / 3836),
                           int(TPL.shape[0] * TW / 3836)))
    bad = 0
    for clip in clips:
        red, raw = f"{BLUR}/{clip}_redacted.mov", f"{SRC}/{clip}.mp4"
        if not os.path.exists(red):
            print(f"  clip {clip}: NO REDACTED RENDER"); bad += 1; continue
        # An mp4 still being written has no moov atom yet, and decoding it
        # returns zero frames - which the checks below would report as a
        # measurement failure rather than as "come back later".
        if subprocess.run(["ffprobe", "-v", "error", "-show_entries",
                           "format=duration", "-of", "csv=p=0", red],
                          capture_output=True).returncode:
            print(f"  clip {clip}: STILL RENDERING"); bad += 1; continue
        h = height(raw)
        sx, sy = TW / 3836, h / 2160
        rep = [(int(a * sx), int(b * sy), int(c * sx), int(d * sy))
               for a, b, c, d in REPORT.get(clip, [])]
        rfrom = REPORT_FROM.get(clip)

        leaks, worst, n, seen = [], (0, 0, 0), 0, 0
        for i, (g0, g1) in enumerate(zip(frames(raw, h), frames(red, h))):
            n += 1
            t = i * STEP
            best = (0.0, None)
            for s in SCALES:
                th, tw = int(tpl.shape[0] * s), int(tpl.shape[1] * s)
                if th < 5 or tw < 16 or th >= h or tw >= TW:
                    continue
                r = cv2.matchTemplate(g0[:, :int(TW * XMAX)],
                                      cv2.resize(tpl, (tw, th)),
                                      cv2.TM_CCOEFF_NORMED)
                _, mx, _, loc = cv2.minMaxLoc(r)
                if mx > best[0]:
                    best = (mx, (loc[0], loc[1], tw, th))
            if best[0] >= FIND:
                seen += 1
                x, y, tw, th = best[1]
                mx_, my_ = int(tw * SHRINK), max(1, int(th * SHRINK))
                rect = (x + mx_, y + my_, x + tw - mx_, y + th - my_)
                before, after = density(g0, rect), density(g1, rect)
                if (before is not None and after is not None
                        and before >= EDGE_MIN and after > before * LEAK_RATIO):
                    leaks.append((round(t, 1), f"{before}->{after}"))
            if rfrom is not None and t >= rfrom:
                for r_ in rep:
                    d0, d1 = density(g0, r_), density(g1, r_)
                    if d1 is not None and d1 > worst[1]:
                        worst = (round(t, 1), d1, d0 or 0)

        if n == 0:
            sys.exit(f"!! decoded nothing for clip {clip}")
        note = ""
        if clip in REPORT:
            ok = worst[1] <= max(EDGE_MIN, worst[2] * LEAK_RATIO)
            note = (f"   report {worst[2]}->{worst[1]} edges/Mpx"
                    f" (worst, at {worst[0]}s)")
            if not ok:
                note += "  *** STILL READABLE ***"
                bad += 1
        if leaks:
            bad += 1
        state = (f"{seen}/{n} samples carry the string, all covered"
                 if not leaks else f"{len(leaks)}/{seen} LEAK(S) {leaks[:6]}")
        print(f"  clip {clip}: {state}{note}", flush=True)

    print("\nREDACTION OK" if not bad else f"\n{bad} PROBLEM(S)")
    sys.exit(1 if bad else 0)


if __name__ == "__main__":
    main()
