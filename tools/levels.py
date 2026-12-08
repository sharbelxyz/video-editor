#!/usr/bin/env python3
"""
Measure each clip's SPEECH level and write the gain that brings them together.

A shoot mixes sources: a camera with a lav, and screen recordings whose audio
went through a different path. Measured on one video the spread was 16.2 dB
between the camera hook and the first screen recording, and the cut between them
lands as an audible drop - the presenter reported it as "the audio here is a lot
lower" and, because a quiet track reads as disconnected from the picture, also
as "it's not synced" (it was: +8.8ms).

The master chain cannot fix this. `assemble.py` normalises the FINISHED track to
-14 LUFS, so a level difference BETWEEN clips survives intact inside it - the
whole film moves together and the step stays exactly where it was.

So it has to be corrected per clip, before the pieces are cut. This measures the
level of actual SPEECH (from the speech map, not the whole file, or silence
drags the average down differently per clip) and writes the gain each clip needs
to reach a common target.

    python3 levels.py            # measure and write levels.json
    python3 levels.py --check    # report only

Reads  work/speechmap.json, work/wav/<clip>.wav
Writes levels.json  {"2": 14.8, ...}  gain in dB, applied by both cutters.
"""
import json
import os
import subprocess
import sys

import numpy as np

ROOT = os.environ.get("EDIT_ROOT") or sys.exit(
    "EDIT_ROOT not set. Refusing to guess: a silent default here operates on\n"
    "the WRONG PROJECT, and ~/video-edit/current has never existed.")
WORK = f"{ROOT}/work"

# Where every clip should land before the master chain. -20 dBFS at the 92nd
# percentile of speech leaves plenty of headroom for peaks while being loud
# enough that the compressor is not doing all the work.
TARGET_P92 = -20.0
MAX_GAIN = 18.0          # beyond this the source is broken, not quiet
SR = 16000


def speech_db(clip, spans):
    path = f"{WORK}/wav/{clip}.wav"
    if not os.path.exists(path):
        return None
    raw = subprocess.run(
        ["ffmpeg", "-v", "error", "-i", path, "-ac", "1", "-ar", str(SR),
         "-f", "f32le", "-"], capture_output=True).stdout
    x = np.frombuffer(raw, np.float32)
    if not len(x):
        return None
    seg = []
    for a, b in spans[:60]:
        s = x[int(a * SR):int(b * SR)]
        if len(s) > SR // 4:
            seg.append(s)
    if not seg:
        return None
    y = np.concatenate(seg)
    hop = int(SR * 0.02)
    n = len(y) // hop
    if n < 10:
        return None
    db = np.array([20 * np.log10(np.sqrt((y[i * hop:(i + 1) * hop] ** 2).mean()) + 1e-12)
                   for i in range(n)])
    db = db[db > -70]
    return float(np.percentile(db, 92)) if len(db) else None


def main():
    sm_path = f"{WORK}/speechmap.json"
    if not os.path.exists(sm_path):
        raise SystemExit("no work/speechmap.json - run speechmap.py first")
    sm = json.load(open(sm_path))

    out, rows = {}, []
    for clip in sorted(sm, key=int):
        p92 = speech_db(clip, sm[clip])
        if p92 is None:
            rows.append((clip, None, 0.0))
            continue
        gain = max(-MAX_GAIN, min(MAX_GAIN, TARGET_P92 - p92))
        out[str(clip)] = round(gain, 2)
        rows.append((clip, p92, gain))

    print(f"  {'clip':>4} {'speech p92':>11} {'gain':>8}")
    for clip, p92, gain in rows:
        if p92 is None:
            print(f"  {clip:>4} {'no audio':>11} {'-':>8}")
        else:
            flag = "   <-- large" if abs(gain) >= 8 else ""
            print(f"  {clip:>4} {p92:10.1f} {gain:+7.1f} dB{flag}")
    spread = max(out.values()) - min(out.values()) if out else 0
    print(f"\n  spread across the shoot: {spread:.1f} dB")
    if spread < 3:
        print("  (already even; the gains will be inaudible either way)")

    if "--check" in sys.argv:
        return
    json.dump(out, open(f"{ROOT}/levels.json", "w"), indent=1)
    print(f"wrote {ROOT}/levels.json")


if __name__ == "__main__":
    main()
