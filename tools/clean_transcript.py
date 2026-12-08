#!/usr/bin/env python3
"""Delete whisper's DEGENERATE LOOPS from a clip transcript.

Whisper does not emit nothing over a long silence. It emits the last thing it
heard, over and over: measured on a 21-minute single take, a 28-second pause
came back as "you can see how it works" repeated eight times, and three shorter
pauses each came back as a phrase from just before them, repeated three or four
times. Every one of those runs sat on audio measuring -41 to -62 dBFS.

Left in, they do real damage, and none of it announces itself:

  * `recut.py` protects every force-aligned word from the dead-air pass, so an
    invented word DEFENDS THE SILENCE IT WAS INVENTED FOR - 28 seconds of room
    tone survives the cut with nothing in the log to say why.
  * `align_words.py` has to place the invented text somewhere, so it steals
    span from the real words either side of the pause and every timing in that
    neighbourhood moves. Kills and cues written against them are wrong.
  * The burned-in hook captions read the invented text out to the viewer.

THE TEST HAS TO RUN ON FORCE-ALIGNED TIMINGS, NEVER ON WHISPER'S OWN.
The first version of this tool measured the level under each token using the
offsets in `<clip>.json` - and those offsets are exactly what `align_words.py`
exists to replace (lessons 1, 63). On this footage they drift by up to five
seconds, so "tell me in the comments" and "anyway I'll see you in the next one"
both measured as silence and were queued for deletion. Real words, real
delivery, wrong clock.

Aligned timings are safe for this even though the alignment itself was computed
WITH the invented text in place: the aligner has to put those tokens somewhere,
and the only thing available under them is the pause. So they land in the
silence and say so.

    clean_transcript.py <clip> [...]     rewrite work/transcript/<clip>.json
    clean_transcript.py --check <clip>   report only

Order: transcribe -> align -> clean -> ALIGN AGAIN. The tool deletes the stale
`<clip>.aligned.json` after editing, because the surviving words had span stolen
from them by the tokens that have just been removed. It keeps `<clip>.raw.json`
beside the file it edits, once, so the original is always recoverable.
"""
import json, os, re, shutil, sys

import numpy as np
from scipy.io import wavfile

ROOT = os.environ.get("EDIT_ROOT") or sys.exit("EDIT_ROOT not set")
WORK = f"{ROOT}/work"

MAXLEN = 8          # longest phrase considered as a loop unit
MINREP = 2          # a phrase repeated this many EXTRA times is a loop
MINRUN = 4          # consecutive tokens over silence before it is a fabrication
QUIET = -40.0       # dBFS peak: above this it is speech and stays, whatever it says


def envelope(clip, hop=0.05):
    sr, x = wavfile.read(f"{WORK}/wav/{clip}.wav")
    if x.ndim > 1:
        x = x.mean(axis=1)
    x = x.astype(np.float32)
    n = int(hop * sr)
    m = len(x) // n * n
    e = np.sqrt((x[:m].reshape(-1, n) ** 2).mean(axis=1))
    return 20 * np.log10(e / 32768 + 1e-12), hop


def peak(db, hop, a, b):
    lo = int(a / hop)
    hi = max(lo + 1, int(b / hop))
    seg = db[lo:min(hi, len(db))]
    return float(seg.max()) if len(seg) else -99.0


def key(t):
    return re.sub(r"[^a-z0-9']", "", (t.get("text") or "").lower())


def loops(toks, silent):
    """Every repetition after the first, where the repeats sit in silence."""
    k = [key(t) for t in toks]
    out, i = [], 0
    while i < len(k):
        hit = None
        for n in range(MAXLEN, 1, -1):
            if i + n * 2 > len(k) or not any(k[i:i + n]):
                continue
            reps = 1
            while k[i + reps * n:i + (reps + 1) * n] == k[i:i + n]:
                reps += 1
            if reps - 1 >= MINREP:
                hit = (n, reps)
                break
        if not hit:
            i += 1
            continue
        n, reps = hit
        span = range(i + n, i + reps * n)
        if sum(silent[j] for j in span) > len(list(span)) * 0.7:
            out.append((i + n, i + reps * n,
                        f"x{reps-1} of {' '.join(k[i:i+n])!r}"))
        i += reps * n
    return out


def over_silence(toks, silent):
    """Runs of tokens whose audio is silent for the WHOLE run.

    The repetition test needs an EXACT repeat and whisper's loops are not always
    exact - one run came back as "everything you can see how it works" four
    times with the "everything" on only some of them, so the phrase never
    repeated cleanly. What every one of them does share is that there is nothing
    under it, token after token.

    Four consecutive tokens all peaking under -40 dBFS cannot be delivered
    speech, however quietly it was said: lessons 30's quiet words, the ones
    keeps.json exists to protect, measure -31 dBFS. One or two can, at the edge
    of a pause, so the run has to be long enough to be unambiguous.
    """
    out, i = [], 0
    while i < len(silent):
        if not silent[i]:
            i += 1
            continue
        j = i
        while j < len(silent) and silent[j]:
            j += 1
        if j - i >= MINRUN:
            txt = " ".join((toks[x].get("text") or "").strip() for x in range(i, j))
            out.append((i, j, f"{j-i} tokens over silence: {txt[:60]!r}"))
        i = j
    return out


def map_to_raw(raw, aligned):
    """Index in `raw` for each token of `aligned`.

    align_words drops any token that normalises to nothing (punctuation, an
    empty string), so the two lists are the same ORDER but not the same length.
    Walk them together and match on text.
    """
    out, r = [], 0
    for a in aligned:
        want = key(a)
        while r < len(raw) and key(raw[r]) != want:
            r += 1
        if r >= len(raw):
            raise SystemExit("aligned transcript does not track the raw one; "
                             "re-run align_words.py for this clip")
        out.append(r)
        r += 1
    return out


def main():
    check = "--check" in sys.argv
    clips = [a for a in sys.argv[1:] if not a.startswith("--")]
    if not clips:
        raise SystemExit("usage: clean_transcript.py [--check] <clip> [...]")

    for clip in clips:
        rawp = f"{WORK}/transcript/{clip}.json"
        alp = f"{WORK}/transcript/{clip}.aligned.json"
        if not os.path.exists(alp):
            raise SystemExit(
                f"{alp} does not exist. This test is only sound on FORCE-ALIGNED "
                f"timings - whisper's own drift by seconds and real words then "
                f"measure as silence. Run align_words.py {clip} first.")
        raw = json.load(open(rawp))
        aligned = json.load(open(alp))["transcription"]
        db, hop = envelope(clip)
        silent = [peak(db, hop, t["offsets"]["from"] / 1000,
                       t["offsets"]["to"] / 1000) < QUIET for t in aligned]

        found = loops(aligned, silent) + over_silence(aligned, silent)
        if not found:
            print(f"clip {clip}: no degenerate loops")
            continue
        drop = set()
        for a, b, why in sorted(found):
            drop.update(range(a, b))
            ta = aligned[a]["offsets"]["from"] / 1000
            tb = aligned[b - 1]["offsets"]["to"] / 1000
            print(f"clip {clip}: {ta:8.2f}-{tb:8.2f}s  "
                  f"{peak(db, hop, ta, tb):6.1f} dBFS peak  {why}")
        print(f"clip {clip}: {len(drop)} of {len(aligned)} aligned tokens are invented")
        if check:
            continue

        idx = map_to_raw(raw["transcription"], aligned)
        rdrop = {idx[i] for i in drop}
        if not os.path.exists(f"{WORK}/transcript/{clip}.raw.json"):
            shutil.copy(rawp, f"{WORK}/transcript/{clip}.raw.json")
        raw["transcription"] = [t for i, t in enumerate(raw["transcription"])
                                if i not in rdrop]
        json.dump(raw, open(rawp, "w"))
        os.remove(alp)
        print(f"clip {clip}: wrote {rawp} (original at {clip}.raw.json); "
              f"deleted the stale alignment - re-run align_words.py {clip}")


if __name__ == "__main__":
    main()
