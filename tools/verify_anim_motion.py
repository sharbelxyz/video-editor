#!/usr/bin/env python3
"""Find the stretches where an animation is on screen and NOTHING IS MOVING.

WHY THIS EXISTS. "Is the picture still changing?" has now been the note twice,
from opposite ends of the same scene:

  THE BLANK OPENING - every element entered on its own measured beat, first one
  included, and the first beat is where the presenter NAMES the first item. One roadmap's
  first beat sat 2.21s in, so the film cut from the presenter's face to a frame with
  nothing on it and held it: "the first shot is empty, there's literally
  nothing on screen right now at this timestamp, which makes it look awkward."

  THE HOLD - a scene with beats [1.57, 3.97, 6.31, 14.65] finished drawing its
  picture at 6.8s and had nothing left to do until 14.2s: "you can end the
  animation that is currently on screen or add one in between, but to keep it
  this way for 3 or 4 seconds is a little boring on screen to watch."

WHY IT MEASURES PIXELS AND NOT BEATS. The obvious version of this check is
arithmetic on `animkeys.json` - gaps between beats - and it was written that
way first and thrown away: it fired on TEN OF TEN animations, because a beat
is not the only thing that moves. A counter rolling to its number, a meter
filling, a frame wiping open and a background settling are all motion with no
beat behind them, and a check that fails everything is a check nobody reads.
The frames know the answer and the beats do not.

AND IT MEASURES ONLY WHAT IS DELIVERED. A scene is usually cut longer than its
slot so the last frames are never frozen (lessons 228), and `place.py` trims it
further. Judging the whole .mov would report a hold that no viewer ever sees.
The window comes out of the piece table: `vo` at the first piece of the run to
`vo` + the run's length.

    EDIT_ROOT=... python3 verify_anim_motion.py [--max 3.0] [--fps 5]

Exit 1 if any animation holds one picture longer than --max (default 4s)
while on screen.
"""
import json, os, subprocess, sys

import numpy as np

E = os.environ.get("EDIT_ROOT") or sys.exit("EDIT_ROOT not set")
ANIM = f"{E}/work/anim"

# HOW MUCH OF THE FRAME CHANGED, not by how much on average.
#
# The mean absolute difference over the whole frame is the obvious metric and
# it does not work: a real screen recording of two people on a stage, framed
# inside the brand at a third of frame area, moves 0.3-1.2 mean levels --
# INSIDE the range that a static plate with the grain layer running over it
# produces. Averaging the moving region against the still 90% of the frame is
# what destroys the signal.
#
# So: count the PIXELS that changed by more than LEVELS, and call the pair
# still when fewer than MOVING of them did. Measured on this pipeline's own
# renders, sampled at 320x180:
#
#   real footage, continuous           0.0085 .. 0.0370   (never lower)
#   a frozen plate                     0.0000
#   a frozen plate under grain         0.0002 .. 0.0028
#   a card landing / a counter step    0.0120 .. 0.0520
#
# 0.004 sits in the two-and-a-half-times gap between the quietest real motion
# and the noisiest dead frame. Grain must NOT count as motion: a grain plate
# over a dead frame is exactly the picture the presenter called boring.
LEVELS = 6        # per-pixel 8-bit change that counts as "this pixel moved"
MOVING = 0.004    # fraction of pixels that must move for the pair to count
W, H = 320, 180


def windows():
    """name -> (start, end) seconds INSIDE its own .mov, as delivered."""
    p = f"{E}/work/pieces.json"
    if not os.path.exists(p):
        return {}
    out = {}
    for piece in json.load(open(p)):
        v = piece.get("vfile")
        if not v:
            continue
        name = os.path.splitext(os.path.basename(v))[0]
        a = float(piece.get("vo", 0.0))
        b = a + (piece["b"] - piece["a"])
        if name in out:
            out[name] = (min(out[name][0], a), max(out[name][1], b))
        else:
            out[name] = (a, b)
    # ADD-ONS TOO. This used to read only the piece table, i.e. full-frame
    # scenes, so an overlay could sit unchanged for 18s ("this motion design
    # stays static for a bit too long") with the gate reporting all clear.
    # An overlay is delivered whole, from 0 to its slot length.
    op = f"{E}/overlays.json"
    if os.path.exists(op):
        for o in json.load(open(op)):
            out.setdefault(o["id"], (0.0, float(o["dur"])))
    return out


def samples(path, a, b, fps):
    """Greyscale thumbnails through [a, b), as one (n, H, W) array."""
    r = subprocess.run(
        ["ffmpeg", "-v", "error", "-ss", f"{a:.3f}", "-i", path,
         "-t", f"{max(0.04, b - a):.3f}",
         "-vf", f"fps={fps},scale={W}:{H},format=gray",
         "-f", "rawvideo", "-"],
        capture_output=True)
    n = len(r.stdout) // (W * H)
    if n < 2:
        return None
    return np.frombuffer(r.stdout[: n * W * H], dtype=np.uint8).reshape(n, H, W)


def longest_still(frames, fps):
    """(seconds, start index) of the longest run of near-identical samples."""
    d = np.abs(frames[1:].astype(np.int16) - frames[:-1].astype(np.int16))
    still = (d > LEVELS).reshape(len(d), -1).mean(axis=1) < MOVING
    best = run = 0
    best_i = run_i = 0
    for i, s in enumerate(still):
        if s:
            if run == 0:
                run_i = i
            run += 1
            if run > best:
                best, best_i = run, run_i
        else:
            run = 0
    # a run of k still PAIRS spans k intervals plus the frame they start from
    return (best + 1) / fps if best else 0.0, best_i / fps


def main():
    argv = sys.argv[1:]
    mx = float(argv[argv.index("--max") + 1]) if "--max" in argv else 4.0
    fps = int(argv[argv.index("--fps") + 1]) if "--fps" in argv else 5
    win = windows()
    if not win:
        # A GATE THAT CANNOT TEST ANYTHING SAYS SO IN THOSE WORDS.
        print("verify_anim_motion: no piece table, nothing to test")
        return 0

    bad = []
    for name in sorted(win):
        path = f"{ANIM}/{name}.mov"
        if not os.path.exists(path):
            print(f"  {name:<16} no .mov on disk - left to verify_anim_frames")
            continue
        a, b = win[name]
        fr = samples(path, a, b, fps)
        if fr is None:
            print(f"  {name:<16} under two samples, skipped")
            continue
        held, at = longest_still(fr, fps)
        flag = "  !! HOLD" if held > mx else ""
        print(f"  {name:<16} on screen {b - a:5.2f}s   longest still "
              f"{held:5.2f}s at +{at:.1f}s{flag}")
        if held > mx:
            bad.append((name, held, at))

    if bad:
        print(f"\n!! {len(bad)} animation(s) hold one picture for more than "
              f"{mx:.1f}s while on screen:")
        for name, held, at in bad:
            print(f"   {name:<16} {held:.2f}s from +{at:.1f}s")
        print("\n   The presenter is still TALKING across that stretch. Read the words "
              "inside it\n   and give them a beat of their own, or end the "
              "scene where it stops\n   having something to say. Do not stretch "
              "what is already there.")
        return 1
    print(f"\n{len(win)} animation(s), none holding longer than {mx:.1f}s")
    return 0


if __name__ == "__main__":
    sys.exit(main())
