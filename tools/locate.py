#!/usr/bin/env python3
"""
Find out what is ACTUALLY said at a timestamp the user complained about.

Whisper silently collapses repeated takes (lessons.md item 2), so when someone
says "at 6:51 I repeat myself", the transcript of the finished cut shows one
clean sentence and you cannot see the problem at all. Reading the transcript
harder will never reveal it.

Three things defeat that, and this runs all three:

  1. Map the timeline position back to its source clip and time.
  2. Measure the waveform there - the VAD utterances and the quiet windows
     between them. A doubled phrase shows up as an extra utterance with a
     suspiciously long gap after it.
  3. Transcribe each utterance SEPARATELY. Whisper collapses repeats across a
     long stretch but transcribes a 1.5s span honestly, so the two takes finally
     appear as two different strings.

Output includes the deepest quiet instant at each boundary, which is where a
kill should start and end so no word is clipped.

Usage:  locate.py 6:51          (or 411, or 6:51 16:40 for several at once)
"""
import json, os, subprocess, sys, wave
import numpy as np

ROOT = os.environ.get("EDIT_ROOT") or sys.exit("EDIT_ROOT not set")
WORK = f"{ROOT}/work"
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from vad import speech_intervals
MODEL = os.path.expanduser("~/video-edit/models/ggml-large-v3-turbo.bin")
PAD = 4.5           # how much context either side to inspect


def secs(s):
    if ":" in s:
        m, x = s.split(":")
        return int(m) * 60 + float(x)
    return float(s)


def envelope(clip, lo, hi, hop=0.01):
    w = wave.open(f"{WORK}/wav/{clip}.wav")
    sr = w.getframerate()
    x = np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype(np.float32)
    x = x[int(lo * sr):int(hi * sr)]
    n = int(hop * sr)
    m = len(x) // n * n
    e = np.sqrt((x[:m].reshape(-1, n) ** 2).mean(axis=1) + 1e-9)
    return 20 * np.log10(e / 32768 + 1e-12), hop


def say(clip, a, b, tag):
    """Transcribe one short span on its own, where whisper does not collapse."""
    wav, base = f"{WORK}/loc_{tag}.wav", f"{WORK}/loc_{tag}"
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-ss", f"{a:.3f}", "-t", f"{b-a:.3f}",
                    "-i", f"{WORK}/wav/{clip}.wav", "-ar", "16000", "-ac", "1", wav], check=True)
    subprocess.run(["whisper-cli", "-m", MODEL, "-f", wav, "-l", "en", "-t", "8",
                    "-oj", "-of", base, "-np"], capture_output=True)
    d = json.load(open(base + ".json"))
    return " ".join(s["text"].strip() for s in d["transcription"] if s["text"].strip())


def main():
    marks = sys.argv[1:]
    if not marks:
        raise SystemExit("usage: locate.py 6:51 [16:40 ...]")
    pieces = json.load(open(f"{WORK}/pieces.json"))

    for mi, mark in enumerate(marks):
        want = secs(mark)
        t, hit = 0.0, None
        for x in pieces:
            d = (x["b"] - x["a"]) / (x.get("speed", 1.0) or 1.0)
            if t <= want < t + d:
                hit = (x, x["a"] + (want - t))
                break
            t += d
        if not hit:
            print(f"\n{mark}: past the end of the cut")
            continue
        x, src = hit
        clip = x["clip"]
        lo, hi = max(0, src - PAD), src + PAD
        print(f"\n{'='*66}\n{mark}  ->  clip {clip}, source {src:.2f}s   "
              f"(piece {x['i']}, keeps {x['a']:.2f}-{x['b']:.2f})\n{'='*66}")

        iv = [(a, b) for a, b in speech_intervals(clip) if b > lo and a < hi]
        db, hop = envelope(clip, lo, hi)

        print("\n  what is actually said, utterance by utterance:")
        prev_end = None
        for k, (a, b) in enumerate(iv):
            gap = f"   [{a-prev_end:.2f}s gap before]" if prev_end else ""
            txt = say(clip, max(a - .06, 0), b + .06, f"{mi}_{k}")
            flag = "   <-- long pause, often a false start above" if prev_end and a - prev_end > .55 else ""
            print(f"   {a:8.2f}-{b:8.2f} ({b-a:5.2f}s){gap}{flag}\n        \"{txt}\"")
            prev_end = b

        print("\n  quiet windows you can cut in (>=60ms below -44 dBFS):")
        runs, cur = [], None
        for i, v in enumerate(db):
            tq = lo + i * hop
            if v < -44:
                cur = [tq, tq] if cur is None else [cur[0], tq]
            elif cur:
                runs.append(cur); cur = None
        if cur:
            runs.append(cur)
        for a, b in runs:
            if b - a < 0.06:
                continue
            seg = db[int((a-lo)/hop):int((b-lo)/hop)+1]
            deep = a + float(np.argmin(seg)) * hop
            print(f"   {a:8.2f} - {b:8.2f}  ({b-a:.2f}s)   deepest at {deep:.3f}s "
                  f"({seg.min():.0f} dBFS)")

        print("\n  to remove an utterance, add to kills.json in SOURCE seconds:")
        print(f"   [{clip}, <deepest quiet before>, <deepest quiet after>, \"reason\"]")


if __name__ == "__main__":
    main()
