#!/usr/bin/env python3
"""
Prove the 4K master is the film the PREVIEW was approved as.

The preview and the master are cut by SEPARATE code (`preview.py` and
`render_pieces.py`), and three defects have hidden in that gap in one session  - 
an animation-restart fix applied to one and not the other, a hardcoded clip set
that crashed at piece 0, a channel fold that discarded half of a dual-mono
capture. "It rendered" is not evidence that it matches.

So compare them directly: same timestamps, same downscale, picture and sound.

    python3 compare_builds.py                       # PREVIEW_SFX vs the master
    python3 compare_builds.py a.mp4 b.mp4 --n 60

Picture is compared as mean absolute luma difference on a 320x180 grey frame.
The two are at different resolutions and bitrates, so a perfect match is not 0  - 
scaling and compression put a well-matched pair in the low single digits. What
matters is an OUTLIER: a missing overlay, a different animation frame or a
shifted cut lands far above the run of the film, and is reported with its
timestamp so it can be looked at.
"""
import json, os, subprocess, sys

import numpy as np

ROOT = os.environ.get("EDIT_ROOT") or sys.exit(
    "EDIT_ROOT not set. Refusing to guess: a silent default here operates on\n"
    "the WRONG PROJECT, and ~/video-edit/current has never existed.")
W, H = 320, 180


def dur(p):
    for sel, ent in ((["-select_streams", "v:0"], "stream=duration"),
                     ([], "format=duration")):
        r = subprocess.run(["ffprobe", "-v", "error", *sel, "-show_entries", ent,
                            "-of", "csv=p=0", p], capture_output=True, text=True)
        v = r.stdout.strip().split("\n")[0]
        try:
            f = float(v)
            if f > 0:
                return f
        except ValueError:
            pass
    return None


def frames(p):
    r = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0",
                        "-count_packets", "-show_entries", "stream=nb_read_packets",
                        "-of", "csv=p=0", p], capture_output=True, text=True)
    return int(r.stdout.strip() or 0)


def grab(p, t):
    raw = subprocess.run(
        ["ffmpeg", "-v", "error", "-ss", f"{t:.3f}", "-i", p, "-frames:v", "1",
         "-vf", f"scale={W}:{H},format=gray", "-f", "rawvideo", "-"],
        capture_output=True).stdout
    a = np.frombuffer(raw, np.uint8)
    return a[:W * H].reshape(H, W).astype(np.float32) if len(a) >= W * H else None


def audio(p, t0, t1, sr=8000):
    raw = subprocess.run(
        ["ffmpeg", "-v", "error", "-ss", f"{t0:.3f}", "-t", f"{t1-t0:.3f}", "-i", p,
         "-vn", "-ac", "1", "-ar", str(sr), "-f", "f32le", "-"],
        capture_output=True).stdout
    return np.frombuffer(raw, np.float32)


def diagnose(A, B, t, thr):
    """Say WHY a sample differs. A bare timestamp and a number sends you frame
    stepping for an hour; every mismatch so far has been one of three things, and
    each is cheap to test for.

    Found by this, on the film it was written for: 35% of the pieces carried a
    4.5% push-in that render_pieces applied and preview.py did not, so the
    approved preview was not the framing the master delivered (lessons 122).
    """
    try:
        import cv2
    except ImportError:
        return ""
    fa = grab(A, t)
    if fa is None:
        return ""

    # 1. TIMING. One build is a few frames ahead - a cut moved, or a concat
    #    rounded. Sweep a second of the master for the frame that matches.
    raw = subprocess.run(
        ["ffmpeg", "-v", "error", "-ss", f"{max(0, t-0.5):.3f}", "-i", B,
         "-frames:v", "51", "-vf", f"scale={W}:{H},format=gray", "-f", "rawvideo", "-"],
        capture_output=True).stdout
    fr = np.frombuffer(raw, np.uint8)[: 51 * W * H].reshape(-1, H, W).astype(np.float32)
    if len(fr):
        d = [float(np.abs(fa - f).mean()) for f in fr]
        i = int(np.argmin(d))
        n = i - (len(fr) // 2)
        if d[i] < thr * 0.6 and n:
            return f"timing - matches {n:+d} frames ({n/50:+.2f}s) away"

    # 2. FRAMING. Same picture at a different zoom: a punch-in, a crop or a
    #    scale applied by one cutter and not the other.
    fb = grab(B, t)
    if fb is not None:
        tpl = fa[45:135, 60:260]
        best = (-9.0, 1.0)
        for s in np.arange(0.88, 1.21, 0.01):
            t2 = cv2.resize(tpl, None, fx=s, fy=s)
            if t2.shape[0] >= H or t2.shape[1] >= W:
                continue
            mx = float(cv2.minMaxLoc(cv2.matchTemplate(fb, t2, cv2.TM_CCOEFF_NORMED))[1])
            if mx > best[0]:
                best = (mx, float(s))
        if best[0] > 0.90 and abs(best[1] - 1.0) > 0.015:
            return (f"framing - same picture at scale {best[1]:.3f}; one build "
                    f"applies a zoom the other does not")

    # 3. Neither. The builds genuinely show different things here.
    return "content - no timing or scale alignment found; LOOK AT THE FRAMES"


def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    if len(args) >= 2:
        A, B = args[0], args[1]
    else:
        slug = os.path.basename(ROOT.rstrip("/"))
        # THE APPROVED PREVIEW IS out/PREVIEW.mp4. finish.py composites the
        # overlays, captions and full mix onto it in place, so it IS the
        # finished, approved build. out/PREVIEW_SFX.mp4 is a name from an older
        # pipeline where that was a separate file, and NOTHING writes it now  - 
        # so this comparison, the last check standing between a 5.6 GB master
        # and the upload, died on a missing file every single run.
        A = next((f"{ROOT}/out/{n}" for n in ("PREVIEW_SFX.mp4", "PREVIEW.mp4")
                  if os.path.exists(f"{ROOT}/out/{n}")), f"{ROOT}/out/PREVIEW.mp4")
        B = f"{ROOT}/out/{slug}_4K.mp4"
    n = 40
    if "--n" in sys.argv:
        n = int(sys.argv[sys.argv.index("--n") + 1])
    for p in (A, B):
        if not os.path.exists(p):
            raise SystemExit(f"missing {p}")

    da, db = dur(A), dur(B)
    print(f"  approved : {os.path.basename(A):<28} {da:9.2f}s  {frames(A):6d} frames")
    print(f"  master   : {os.path.basename(B):<28} {db:9.2f}s  {frames(B):6d} frames")
    ok = True
    if abs(da - db) > 0.15:
        print(f"  *** DURATION DIFFERS by {abs(da-db):.2f}s ***")
        ok = False

    # picture, sampled across the whole film
    span = min(da, db)
    ts = [span * (i + 0.5) / n for i in range(n)]
    diffs = []
    for t in ts:
        fa, fb = grab(A, t), grab(B, t)
        if fa is None or fb is None:
            continue
        diffs.append((t, float(np.abs(fa - fb).mean())))
    vals = np.array([d for _, d in diffs])
    med = float(np.median(vals))
    # an outlier is judged against the film's own run, not an absolute number
    thr = max(med * 3.0, med + 8.0)
    print(f"\n  picture: {len(diffs)} samples   median diff {med:.2f}   "
          f"outlier threshold {thr:.2f}")
    bad = [(t, d) for t, d in diffs if d > thr]
    causes = []
    for t, d in sorted(bad, key=lambda x: -x[1])[:8]:
        why = diagnose(A, B, t, thr)
        causes.append(why.split("  - ")[0])
        print(f"    {int(t//60)}:{t%60:05.2f}   diff {d:5.2f}   {why}")
        ok = False
    # One cause behind every flag is a SYSTEMATIC difference between the two
    # cutters, not a defect in this particular film - say so, because the fix is
    # in the code rather than in the render. Several different causes means
    # something is wrong with this build specifically.
    if len(set(causes)) == 1 and len(causes) > 1:
        print(f"\n    all {len(causes)} flags share one cause ({causes[0]}): "
              "a systematic difference between preview.py and render_pieces.py, "
              "not something wrong with this render")
    if not bad:
        print("    every sample within the film's own spread")

    # sound, at three points, as a correlation
    print("\n  sound:")
    for t0 in (span * 0.10, span * 0.50, span * 0.90):
        xa, xb = audio(A, t0, t0 + 4.0), audio(B, t0, t0 + 4.0)
        m = min(len(xa), len(xb))
        if m < 8000:
            continue
        xa, xb = xa[:m], xb[:m]
        c = float(np.corrcoef(xa, xb)[0, 1]) if xa.std() and xb.std() else 0.0
        flag = "" if c > 0.95 else "   <-- DIFFERS"
        if c <= 0.95:
            ok = False
        print(f"    {int(t0//60)}:{t0%60:05.2f}   correlation {c:6.3f}{flag}")

    print("\n" + ("MASTER MATCHES THE APPROVED PREVIEW" if ok
                  else "*** MASTER DIFFERS FROM THE APPROVED PREVIEW ***"))
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
