#!/usr/bin/env python3
"""Seed work/pieces.json with one continuous span per clip, which recut.py cuts down.

recut.py takes "continuous spans, one per clip" as input and no tool in the skill
writes that first table, so this does. It is the only place the running order is
established, and it comes from the clip numbers, which the skill defines as the
running order.

Each span is clamped to the clip's VIDEO stream duration rather than the container
duration. Per lessons.md item 5 the container is often longer, and a span that runs
past the end of the video stream leaves a piece short of frames while apad quietly
fills the audio, which nothing else complains about.

Refuses to overwrite an existing pieces.json, because that file is the cut.
"""

import json
import os
import subprocess
import sys
from pathlib import Path

ROOT = Path(os.environ.get("EDIT_ROOT", ""))
if not ROOT.is_dir():
    sys.exit("EDIT_ROOT not set or missing")
WORK = ROOT / "work"
VIDEO_EXT = {".mp4", ".mov", ".m4v", ".mkv", ".avi"}


def video_duration(path):
    out = subprocess.run(
        ["ffprobe", "-v", "error", "-select_streams", "v:0",
         "-show_entries", "stream=duration", "-of", "csv=p=0", str(path)],
        capture_output=True, text=True)
    value = out.stdout.strip()
    if value and value != "N/A":
        return float(value)
    # Some containers omit stream duration. Count packets and divide by fps.
    out = subprocess.run(
        ["ffprobe", "-v", "error", "-select_streams", "v:0", "-count_packets",
         "-show_entries", "stream=nb_read_packets,r_frame_rate", "-of", "csv=p=0",
         str(path)], capture_output=True, text=True)
    fps_raw, packets = out.stdout.strip().split(",")
    num, den = fps_raw.split("/")
    return int(packets) / (int(num) / int(den))


def main():
    target = WORK / "pieces.json"
    if target.exists() and "--force" not in sys.argv:
        sys.exit(f"{target} already exists. That file is the cut. "
                 "Pass --force only if you mean to start the cut over.")

    src = next((d for d in (ROOT / "raw").iterdir() if d.is_dir()), ROOT / "raw")
    clips = {}
    for path in src.iterdir():
        if path.suffix.lower() in VIDEO_EXT and path.stem.isdigit():
            clips[int(path.stem)] = path
    if not clips:
        sys.exit(f"No numbered clips under {src}")

    # NOT EVERY CLIP IS PART OF THE FILM.
    #
    # The default assumption - every numbered clip is a consecutive part of the
    # take - is right when the shoot is a series of segments, and wrong when the
    # video is ONE continuous take plus a folder of b-roll. Seeding the b-roll
    # as timeline spans lays every cutaway end-to-end after the film: on this
    # project that was 27 extra spans and 6.4 minutes of silent screen capture
    # bolted onto the end, and nothing downstream would have called it an error.
    #
    # plan.SPINE names the clips that ARE the film, in order. Everything else
    # stays available to broll.json as a cutaway source but never gets a span.
    spine = None
    try:
        sys.path.insert(0, str(ROOT))
        import plan as _plan
        spine = getattr(_plan, "SPINE", None)
    except Exception:
        pass
    if spine:
        missing = [c for c in spine if c not in clips]
        if missing:
            sys.exit(f"plan.SPINE names clips that are not in raw/: {missing}")
        clips = {c: clips[c] for c in spine}
        print(f"  plan.SPINE: seeding {len(clips)} of "
              f"{len(list(src.glob('*')))} clips as the film\n")

    WORK.mkdir(parents=True, exist_ok=True)
    pieces, total = [], 0.0
    order = spine if spine else sorted(clips)
    for i, clip in enumerate(order):
        dur = video_duration(clips[clip])
        pieces.append({"i": i, "clip": clip, "a": 0.0, "b": round(dur, 3)})
        total += dur
        print(f"  clip {clip:>2}  {clips[clip].name:<10} 0.000 -> {dur:8.3f}")

    target.write_text(json.dumps(pieces, indent=1) + "\n")
    print(f"\n{len(pieces)} spans, {int(total // 60)}m{total % 60:04.1f}s total")
    print(f"wrote {target}")


if __name__ == "__main__":
    main()
