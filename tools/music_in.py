#!/usr/bin/env python3
"""Where a music bed should START, measured off the track's own envelope.

"Music is bad, it takes way too long for it to start." Every library track
opens with a long ramp, and cueing the bed at the top of it puts the quietest
twenty seconds of the music under the most important twenty seconds of the
film. On the track that drew that note, in 1s RMS windows: -42.8 dB at 0s,
-36.1 at 10s, -26.9 at 25s, and then -10.0 at 30.6s. It was cued at 10.0s.

So: find the first point where the track reaches its own body level AND HOLDS
it for the length of the hook, then report the hit to 0.1s so `in` can sit a
beat in front of it. A single peak is not an entry point.

    EDIT_ROOT=... python3 music_in.py music/hook.wav [--hook 60]

Prints the envelope, the proposed `in`, and what the level does across the
window that would actually play. `gain` must be re-run through
calibrate_music.py afterwards: a different part of a track is a different
level, and the old number will bury or drown the voice.
"""
import os, subprocess, sys

import numpy as np

SR = 8000


def env(path, win):
    r = subprocess.run(["ffmpeg", "-v", "error", "-i", path, "-ac", "1",
                        "-ar", str(SR), "-f", "f32le", "-"],
                       capture_output=True)
    x = np.frombuffer(r.stdout, dtype=np.float32)
    if x.size < SR:
        sys.exit(f"no audio in {path}")
    n = int(x.size // win)
    f = x[: n * win].reshape(n, win)
    return 20 * np.log10(np.maximum(np.sqrt((f ** 2).mean(axis=1)), 1e-9))


def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    if not args:
        sys.exit(__doc__)
    path = args[0]
    if not os.path.isabs(path):
        path = os.path.join(os.environ.get("EDIT_ROOT", "."), path)
    hook = (float(sys.argv[sys.argv.index("--hook") + 1])
            if "--hook" in sys.argv else 60.0)

    coarse = env(path, SR)                       # 1s windows
    body = float(np.percentile(coarse, 75))      # the level it spends its life at
    floor = body - 6.0
    hold = int(round(min(hook, len(coarse) * 0.5)))

    print(f"  {len(coarse)}s   body (p75) {body:6.2f} dB   entry floor "
          f"{floor:6.2f} dB   must hold {hold}s\n")
    for i in range(0, min(len(coarse), 180), 5):
        print(f"  {i:4d}s {coarse[i]:7.2f}  {'#' * int(max(0, coarse[i] + 50))}")

    # THE FIRST SECOND THAT IS UP *AND STAYS UP*. A single hit is not an entry.
    start = None
    for i in range(len(coarse) - 1):
        w = coarse[i: i + hold]
        if len(w) < hold // 2:
            break
        if coarse[i] >= floor and float(np.median(w)) >= floor:
            start = i
            break
    if start is None:
        print("\n!! this track never holds its body level for the hook's "
              "length.\n   Pick another one rather than cueing into a ramp.")
        return 1

    # sharpen to 0.2s around the second it crossed
    fine = env(path, SR // 5)
    lo = max(0, (start - 2) * 5)
    hit = None
    for j in range(lo, min(len(fine), (start + 2) * 5)):
        if fine[j] >= floor:
            hit = j / 5
            break
    hit = hit if hit is not None else float(start)

    print(f"\n  the track reaches its body at {hit:.1f}s")
    print(f'  -> "in": {max(0.0, hit - 0.2):.2f}, "fade_in": 0.25   '
          f"(the first frame lands on the hit)")
    w = coarse[int(hit): int(hit) + int(hook)]
    print(f"  across the {int(hook)}s that would play: "
          f"min {w.min():.1f}  median {float(np.median(w)):.1f}  max {w.max():.1f} dB")
    print("\n  Now re-run calibrate_music.py --write: this window is a "
          "different level\n  from the old one and the old gain is wrong for it.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
