#!/usr/bin/env python3
"""Shrink every kill off the speech it is cutting into, by MEASUREMENT.

WHY THE EXISTING GUARDS DO NOT CATCH THIS. There are two, and each is blind in
a different way:

  * The speech map merges across inter-word pauses, so one "speech region" can
    be twenty-three seconds long. Testing "is this boundary inside a region"
    answers yes for every ordinary gap between two words, so it cannot separate
    a kill in a pause from a kill through a word.
  * The word timings come from whisper, and whisper's word END is an estimate
    that consistently under-runs the release. It put the end of "ChatGPT," at
    246.132 when the sound actually runs to 246.50, so a kill starting at
    246.220 looks clear of the word and is not. Same story for "So" and for
    "...you already have".

So ask the AUDIO, at the boundary, at the resolution the defect lives at:
40 ms windows, RMS for level and an autocorrelation peak in the 75-330 Hz band
for voicing, because a breath and a room tone have level but no pitch.

A kill may only ever SHRINK here. Its start walks forward past any speech still
sounding, its end walks back before any speech already begun. Nothing is ever
extended, so this pass cannot remove a word that was previously kept, and a
kill that shrinks to nothing is dropped.

    EDIT_ROOT=... python3 snap_kills.py            # report only
    EDIT_ROOT=... python3 snap_kills.py --write    # rewrite kills.json
"""
import json, os, subprocess, sys
import numpy as np

ROOT = os.environ.get("EDIT_ROOT") or sys.exit("EDIT_ROOT not set")
SR = 16000
WIN = 0.04
STEP = 0.02
LEVEL = -45.0        # below this it cannot be speech, whatever the pitch says
PITCH = 0.30         # autocorrelation peak that separates voice from breath
MARGIN = 0.06        # clear of the last sounding sample, so the release lands
LIMIT = 0.60         # never walk further than this; past it, leave it alone


def load(clip):
    raw = subprocess.run(
        ["ffmpeg", "-v", "error", "-i", f"{ROOT}/work/wav/{clip}.wav",
         "-f", "s16le", "-ac", "1", "-ar", str(SR), "-"],
        capture_output=True).stdout
    return np.frombuffer(raw, np.int16).astype(np.float32) / 32768


def voiced(x, t):
    a, b = int(t * SR), int((t + WIN) * SR)
    seg = x[a:b]
    if len(seg) < 64:
        return False
    rms = 20 * np.log10(max(1e-9, float(np.sqrt((seg ** 2).mean()))))
    if rms < LEVEL:
        return False
    y = seg - seg.mean()
    ac = np.correlate(y, y, "full")[len(y) - 1:]
    ac = ac / max(1e-9, ac[0])
    lo, hi = SR // 330, SR // 75
    # A loud unvoiced fricative is still speech. Level alone decides above
    # -30 dBFS; pitch is only asked in the quiet band where a breath lives.
    return rms > -30.0 or (hi < len(ac) and float(ac[lo:hi].max()) > PITCH)


def main():
    kills = json.load(open(f"{ROOT}/kills.json"))
    audio, out, moved = {}, [], []
    pinned = 0
    for k in kills:
        clip, a, b = k[0], float(k[1]), float(k[2])
        # A PINNED KILL IS ALREADY MEASURED AGAINST THE WORDS. LEAVE IT ALONE.
        #
        # This tool shrinks any boundary that sits inside speech, which is right
        # for a phrase-anchored kill and wrong for a measured one: `pin` means
        # somebody read the aligned word timings and put the boundary exactly
        # where it belongs (lessons 174). Shrinking it walks the head PAST the
        # first word it exists to remove.
        #
        # Measured cost of not doing this, on one video: two of five retake
        # kills were shrunk off their first word, and the cut shipped "and it is
        # definitely and it is defining anything" and "allow it once, allow it
        # once, allow it for the whole session" - the exact duplicates the kills
        # were written to remove. Both reached the retake gate, which is the
        # only reason they were caught.
        if len(k) > 4 and "pin" in k[4:]:
            out.append(k)
            pinned += 1
            continue
        if clip not in audio:
            audio[clip] = load(clip)
        x = audio[clip]
        a0, b0 = a, b

        # the START walks FORWARD while sound is still coming out of the mouth
        t, walked = a, 0.0
        while voiced(x, t - WIN) and walked < LIMIT:
            t += STEP
            walked += STEP
        if walked:
            a = round(t + MARGIN, 3)

        # the END walks BACK while the next sound has already begun
        t, walked = b, 0.0
        while voiced(x, t) and walked < LIMIT:
            t -= STEP
            walked += STEP
        if walked:
            b = round(t - MARGIN, 3)

        if b - a < 0.06:
            moved.append((clip, a0, b0, None, None, k[3] if len(k) > 3 else ""))
            continue
        if abs(a - a0) > 0.001 or abs(b - b0) > 0.001:
            moved.append((clip, a0, b0, a, b, k[3] if len(k) > 3 else ""))
        out.append([clip, round(a, 3), round(b, 3)] + list(k[3:]))

    saved = sum((b0 - a0) - ((b - a) if a is not None else 0)
                for _, a0, b0, a, b, _ in moved)
    print(f"{len(kills)} kills -> {len(out)} kept, "
          f"{len(moved)} adjusted, {sum(1 for m in moved if m[3] is None)} dropped")
    print(f"{saved:.2f}s of measured speech was being cut and is now kept\n")
    for clip, a0, b0, a, b, why in moved:
        if a is None:
            print(f"  clip {clip}  {a0:8.3f}-{b0:8.3f}  DROPPED, it is all speech   {why[:44]}")
        else:
            print(f"  clip {clip}  {a0:8.3f}-{b0:8.3f} -> {a:8.3f}-{b:8.3f}  "
                  f"(+{(b0-a0)-(b-a):.3f}s kept)   {why[:44]}")
    if "--write" in sys.argv:
        json.dump(out, open(f"{ROOT}/kills.json", "w"), indent=1)
        print(f"\nwrote kills.json")
    else:
        print("\n(report only; pass --write to apply)")


if __name__ == "__main__":
    main()
