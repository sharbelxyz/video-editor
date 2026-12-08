#!/usr/bin/env python3
"""Measured speech regions that contain NO WORDS: throat clears, shuffling, breaths.

THE GAP `list_gaps.py` CANNOT SEE. That tool finds SILENCES in the delivered
cut. It will never find the other half of the same note, because the thing the presenter
is complaining about is not quiet:

    "you kept a clip of me just clearing my throat here, cut it out please"
    "you also kept 2 clips or maybe 1 clip of me clearing my throat"

A throat clear measures about -25 dBFS. That is speech level, so speechmap.py
calls it a phrase and protects it, and the dead-air cap refuses to snap through
it. Level cannot tell a throat clear from a word. Only the transcript can.

So this crosses the two: every region in work/speechmap.json, against the words
in work/transcript/<clip>.aligned.json. A region with zero words in it is a
noise the cut is keeping on purpose, and nothing else reports it.

CONFIRM BEFORE YOU KILL. The aligner's word list thins out across long gaps,
which is exactly how one real word ends up inside a "wordless" region. Transcribe
the window ALONE (`--verify` prints the ffmpeg + whisper line for each) and read
it before writing a pinned span kill.

    EDIT_ROOT=... python3 list_noise.py             # every clip in the spine
    EDIT_ROOT=... python3 list_noise.py 1 5         # just these clips
    EDIT_ROOT=... python3 list_noise.py --min 0.5   # only regions this long

Regions already inside a kill are not listed: the question is what is STILL in
the cut, and without that filter the clip heads and every resolved note drown
the two lines that matter.

Reads  work/speechmap.json, work/transcript/<clip>.aligned.json, kills.json
Prints a table; writes nothing.
"""
import json
import os
import subprocess
import sys

ROOT = os.environ.get("EDIT_ROOT") or sys.exit("EDIT_ROOT not set")
WORK = f"{ROOT}/work"

# Below this a wordless region is a breath between two sentences, which the
# pause cap already handles. Above it, it is something the presenter said to cut.
MIN_S = 0.40


def killed(clip):
    """Spans already removed, so the listing is what SURVIVES into the cut."""
    p = f"{ROOT}/kills.json"
    if not os.path.exists(p):
        return []
    out = []
    for k in json.load(open(p)):
        if isinstance(k, dict):
            c, a, b = k.get("clip"), k.get("from"), k.get("to")
        else:
            c, a, b = k[0], k[1], k[2]
        if str(c) == str(clip) and a is not None and b is not None:
            out.append((float(a), float(b)))
    return out


def words(clip):
    p = f"{WORK}/transcript/{clip}.aligned.json"
    if not os.path.exists(p):
        return None
    toks = json.load(open(p))["transcription"]
    return [(t["offsets"]["from"] / 1000.0, t["offsets"]["to"] / 1000.0,
             t["text"].strip()) for t in toks if t["text"].strip()]


def peak_db(clip, a, b):
    """Loudest 20ms in the region, so a shuffle and a throat clear are telling
    apart in the listing rather than only by opening the file."""
    try:
        import numpy as np
    except ImportError:
        return None
    src = f"{WORK}/wav/{clip}.wav"
    if not os.path.exists(src):
        return None
    raw = subprocess.run(
        ["ffmpeg", "-v", "error", "-ss", f"{a:.3f}", "-t", f"{b - a:.3f}",
         "-i", src, "-ac", "1", "-ar", "16000", "-f", "f32le", "-"],
        capture_output=True).stdout
    x = np.frombuffer(raw, "<f4")
    hop = 320
    if len(x) < hop:
        return None
    n = len(x) // hop
    best = max(float((x[i * hop:(i + 1) * hop] ** 2).mean()) for i in range(n))
    return 20 * __import__("math").log10(best ** 0.5 + 1e-12)


def main():
    mn = MIN_S
    args = sys.argv[1:]
    if "--min" in args:
        i = args.index("--min")
        mn = float(args[i + 1])
        # drop BOTH the flag and its value, or the value is read as a clip
        # number and the run reports "clip 0.55: no aligned transcript"
        del args[i:i + 2]
    verify = "--verify" in args
    argv = [a for a in args if not a.startswith("--")]

    sm = json.load(open(f"{WORK}/speechmap.json"))
    clips = argv or sorted(sm, key=lambda c: int(c))

    model = os.path.expanduser("~/video-edit/models/ggml-large-v3-turbo.bin")
    total = 0
    for clip in clips:
        regions = sm.get(str(clip)) or []
        ws = words(clip)
        if ws is None:
            print(f"clip {clip}: no aligned transcript, skipped")
            continue
        cuts = killed(clip)
        hits = []
        for a, b in regions:
            if b - a < mn:
                continue
            # already removed, or mostly so
            if any(ka <= a and b <= kb for ka, kb in cuts):
                continue
            # a word counts as inside if it OVERLAPS the region at all
            if any(we > a and ws_ < b for ws_, we, _ in ws):
                continue
            hits.append((a, b))
        if not hits:
            continue
        print(f"\nclip {clip}: {len(hits)} wordless region(s) of {mn}s or more")
        for a, b in hits:
            db = peak_db(clip, a, b)
            before = max((w for w in ws if w[1] <= a), key=lambda w: w[1], default=None)
            after = min((w for w in ws if w[0] >= b), key=lambda w: w[0], default=None)
            lvl = f"{db:6.1f} dBFS" if db is not None else "    ?     "
            print(f"  {a:9.2f} -> {b:9.2f}  ({b - a:5.2f}s)  peak {lvl}"
                  f"   after {before[2]!r} / before {after[2]!r}"
                  if before and after else
                  f"  {a:9.2f} -> {b:9.2f}  ({b - a:5.2f}s)  peak {lvl}")
            if verify:
                print(f"      ffmpeg -v error -ss {a - 0.5:.2f} -t {b - a + 1.0:.2f} "
                      f"-i {WORK}/wav/{clip}.wav /tmp/n.wav && "
                      f"whisper-cli -m {model} -f /tmp/n.wav -ml 1 -oj -of /tmp/n")
        total += len(hits)

    print(f"\n{total} wordless region(s). Each one is a candidate kill, NOT a kill:")
    print("transcribe the window alone before writing it, then pin the span in")
    print("kills_spec.json so recut does not snap the boundary back into speech.")


if __name__ == "__main__":
    main()
