#!/usr/bin/env python3
"""
Where speech actually is, measured from the waveform.

Whisper's word timings are unreliable on this footage: in clip 10 it places
"I can go to client pulse" across 108-114s when the waveform shows that region
is silent until 111.4. Every fragment, mid-word clip and stray dead beat in
this edit traced back to trusting those timings for cut placement.

So the cut is derived from energy instead. Whisper is still used to decide WHAT
to remove (a stumble, a retake, a slate), but never WHERE the boundary lands.

A region counts as speech when short-term energy rises a margin above the
clip's own noise floor. Hysteresis stops a single quiet consonant from
splitting one utterance into two.
"""
import os, wave
import numpy as np

ROOT = os.environ.get("EDIT_ROOT") or os.sys.exit("EDIT_ROOT not set")
WORK = f"{ROOT}/work"

HOP = 0.010          # 10 ms analysis frames
SMOOTH = 0.06        # smoothing window
OPEN_MARGIN = 11.0   # dB above the noise floor to call speech
CLOSE_MARGIN = 6.0  # stay in speech until it drops this far (hysteresis)
LEAD = 0.16          # keep this much before the first sample of a phrase
TAIL = 0.26          # and this much after, so plosives are never clipped
MIN_SPEECH = 0.12    # ignore isolated ticks shorter than this
BRIDGE = 0.30        # merge phrases separated by less than this


def envelope(path):
    w = wave.open(path)
    sr = w.getframerate()
    x = np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype(np.float32)
    hop = max(1, int(HOP * sr))
    n = len(x) // hop * hop
    e = np.sqrt((x[:n].reshape(-1, hop) ** 2).mean(axis=1) + 1e-9)
    db = 20 * np.log10(e / 32768 + 1e-12)
    k = max(1, int(SMOOTH / HOP))
    db = np.convolve(db, np.ones(k) / k, mode="same")
    return db, HOP


def speech_regions(clip):
    """[(start, end)] seconds of real speech in a source clip."""
    db, hop = envelope(f"{WORK}/wav/{clip}.wav")
    floor = np.percentile(db, 15)          # this clip's own noise floor
    hi, lo = floor + OPEN_MARGIN, floor + CLOSE_MARGIN

    regions, start, inside = [], None, False
    for i, v in enumerate(db):
        if not inside and v > hi:
            inside, start = True, i
        elif inside and v < lo:
            inside = False
            regions.append((start * hop, i * hop))
    if inside:
        regions.append((start * hop, len(db) * hop))

    regions = [(a, b) for a, b in regions if b - a >= MIN_SPEECH]

    merged = []
    for a, b in regions:
        if merged and a - merged[-1][1] <= BRIDGE:
            merged[-1] = (merged[-1][0], b)
        else:
            merged.append((a, b))

    padded = []
    for a, b in merged:
        a, b = max(0.0, a - LEAD), b + TAIL
        if padded and a <= padded[-1][1]:
            padded[-1] = (padded[-1][0], max(b, padded[-1][1]))
        else:
            padded.append((a, b))
    return padded


if __name__ == "__main__":
    import sys, json, glob
    clips = [int(c) for c in sys.argv[1:]] or sorted(
        int(os.path.basename(f)[:-4]) for f in glob.glob(f"{WORK}/wav/*.wav")
        if os.path.basename(f)[:-4].isdigit())
    out = {}
    for c in clips:
        r = speech_regions(c)
        out[c] = r
        total = sum(b - a for a, b in r)
        print(f"clip {c:>2}: {len(r):>3} phrases, {total:6.1f}s of speech")
    json.dump({str(k): v for k, v in out.items()},
              open(f"{WORK}/speechmap.json", "w"), indent=1)
    print(f"\nwrote {WORK}/speechmap.json")
