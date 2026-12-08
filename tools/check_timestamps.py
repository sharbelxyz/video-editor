#!/usr/bin/env python3
"""Every presentation timestamp, in order, exactly one frame apart.

The five gates cannot see this. A master with 36 duplicated timestamps passed
all of them and the report that came back was "why is the entire video
glitching" - because every gate reasons about durations and content, and a
container whose packets are out of order has the right duration and the right
pictures.

Fails on: a first pts that is not zero, any negative delta, any duplicate, and
any gap that is not 1/fps within a frame's tolerance.

    EDIT_ROOT=... python3 check_timestamps.py out/PREVIEW.mp4
"""
import collections
import subprocess
import sys


def main():
    if len(sys.argv) < 2:
        raise SystemExit(__doc__)
    path = sys.argv[1]

    fps_raw = subprocess.run(
        ["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries",
         "stream=r_frame_rate", "-of", "csv=p=0", path],
        capture_output=True, text=True).stdout.strip()
    num, den = (fps_raw.split("/") + ["1"])[:2]
    fps = int(num) / int(den)
    step = 1.0 / fps

    out = subprocess.run(
        ["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries",
         "packet=pts_time", "-of", "csv=p=0", path],
        capture_output=True, text=True).stdout.split()
    pts = sorted(float(x.rstrip(",")) for x in out if x.strip(",").replace(".", "").isdigit())
    if not pts:
        raise SystemExit("no video packets")

    problems = []
    if abs(pts[0]) > 1e-6:
        problems.append(f"first pts is {pts[0]:.6f}, not 0")

    dup = [t for t, n in collections.Counter(pts).items() if n > 1]
    if dup:
        problems.append(f"{len(dup)} DUPLICATED timestamp(s), first at "
                        f"{sorted(dup)[0]:.3f}s")

    tol = step * 0.5
    bad = []
    for i in range(1, len(pts)):
        d = pts[i] - pts[i - 1]
        if d <= 0 or abs(d - step) > tol:
            bad.append((pts[i - 1], d))
    if bad:
        problems.append(f"{len(bad)} irregular gap(s); first at "
                        f"{bad[0][0]:.3f}s is {bad[0][1] * 1000:.1f}ms "
                        f"(expected {step * 1000:.1f}ms)")
        for t, d in bad[:6]:
            problems.append(f"    {t:9.3f}s -> +{d * 1000:7.2f}ms")

    print(f"{path}")
    print(f"  {len(pts)} frames at {fps:g} fps, "
          f"{pts[-1] + step:.2f}s of presentation time")
    if problems:
        print("\nTIMESTAMP PROBLEMS:")
        for p in problems:
            print("  " + p)
        sys.exit(1)
    print("  timestamps are continuous: no duplicates, no gaps, starts at zero")


if __name__ == "__main__":
    main()
