#!/usr/bin/env python3
"""Trim the picture that runs before the first word and after the last one.

    EDIT_ROOT=... python3 trim_holds.py [--check]

WHY THIS IS A TOOL AND NOT A PARAGRAPH. The skill has said, in prose, "before
handing over a preview, list every clip-run head and tail whose lead or hold
exceeds 0.3s and fix them in one pass" since the note first came back. It came
back again anyway: "2:08 here you keep a millisecond or second extra after I'm
done talking, cut it, not by a lot, I clap my hand but I'm not talking" and
"3:19 here as well ... you do it repeatedly wtf". Measured on that cut: 38 held
tails over 0.35s and 78 gaps over 0.55s, on a film that had been through the
pipeline twice. An instruction that has to be REMEMBERED is not a rule, it is a
hope; this runs inside the kills stage every time.

The dead-air pass cannot do this job. It measures LEVEL, and the head and tail
of a take are not silent -- they are a breath, a chair creak, a hand clap at
-38 to -45 dBFS, comfortably above the floor. So a snapped boundary lands
OUTSIDE the breath and the picture holds. These boundaries are measured against
the ALIGNED WORDS instead, and written `"pin": true` so snap_kills leaves them
exactly where they were measured (lessons 174, 276-277).

THREE THINGS THIS HAS TO GET RIGHT, each of which cost a wrong cut first:

  * THE ALIGNED TRANSCRIPT IS NOT IN TIME ORDER. Tokens come back re-seated,
    so "the last word" in LIST order can be a word 2.4 seconds earlier. Taking
    it put a trim straight through "right" at 2:08 -- through the very line the
    note was about. Sort by onset.
  * A WORD'S END CANNOT BE TRUSTED. The aligner stretches a final word over the
    pause behind it: 2.2s for "it", 5.5s for "you" on one film's last shot. Cap
    a word at WORD_CAP so the tail is measured from speech and not from silence
    (lessons 207).
  * A WORD BELONGS TO THE RUN ITS ONSET IS IN. Attributing by overlap pulls in
    a word from the neighbouring take and measures a head against it.

A run with NO word onset in it at all is not a head or a tail, it is picture
with nobody talking -- the tail of one of those stretched words, protected as
speech by the dead-air pass. Those are killed whole (lessons 167, 297).
"""
import json
import os
import sys
import wave

import numpy as np

E = os.environ.get("EDIT_ROOT") or sys.exit("EDIT_ROOT not set")
sys.path.insert(0, E)

LEAD = float(os.environ.get("HOLD_LEAD", "0.26"))    # keep this much before word one
HOLD = float(os.environ.get("HOLD_TAIL", "0.32"))    # keep this much after the last
OVER = float(os.environ.get("HOLD_OVER", "0.45"))    # anything longer is a held end
WORD_CAP = 0.60                                      # no spoken word is longer
SPEECH = float(os.environ.get("HOLD_SPEECH_DB", "-34"))   # above this is a VOICE
GUARD = 0.12                                         # keep this much clear of it
SUSTAIN = 4                                          # blocks (100ms) - a clap is shorter
TAG = "trim_holds:"


class Level:
    """Block RMS of a clip's own audio, in dBFS.

    THE ALIGNMENT IS NOT EVIDENCE ABOUT WHERE SPEECH IS. Word timings come back
    out of order, and words come back SEATED IN THE WRONG PLACE -- on one film
    "disable it" was aligned four words from where it is spoken, and "to a five"
    was aligned after the clause that follows it. Trims measured against those
    boundaries, and gated against those same boundaries, cut into the middle of
    four sentences: "it was never the bots ---", "from a three ---", "behind a
    yes ---". Every one of those windows measured -12 to -27 dBFS, against room
    tone at -55 to -65. The audio knew; the transcript did not.

    So the words still CHOOSE a boundary -- they are what says "this is the end
    of the sentence" -- and the audio VETOES it. A breath or a hand clap sits at
    -38 to -45 and is still trimmed; a voice is not.
    """

    def __init__(self, clip):
        self.ok = False
        p = f"{E}/work/wav/{clip}.wav"
        if not os.path.exists(p):
            return
        w = wave.open(p)
        self.sr = w.getframerate()
        a = np.frombuffer(w.readframes(w.getnframes()), np.int16).astype(np.float32)
        if w.getnchannels() == 2:
            a = a.reshape(-1, 2).mean(1)
        self.a = a / 32768.0
        self.ok = True

    def db(self, t0, t1, ms=25):
        """[(t, dBFS)] for each block between t0 and t1."""
        k = max(1, int(self.sr * ms / 1000))
        s0, s1 = max(0, int(t0 * self.sr)), min(len(self.a), int(t1 * self.sr))
        out = []
        for i in range((s1 - s0) // k):
            b = self.a[s0 + i * k: s0 + (i + 1) * k]
            r = float(np.sqrt((b ** 2).mean())) if len(b) else 0.0
            out.append((t0 + i * k / self.sr, 20 * np.log10(max(r, 1e-9))))
        return out

    def _runs(self, t0, t1):
        """Spans of SUSTAINED level - a voice, not a transient.

        SUSTAIN IS WHAT SEPARATES A VOICE FROM A HAND CLAP, and the clap is the
        whole reason this trim exists: "I clap my hand but I'm not talking."
        A clap is loud and over in 25-50ms; the end of a spoken word carries for
        150ms or more. Requiring SUSTAIN consecutive blocks lets the clap be
        trimmed and stops the trim eating the word.
        """
        bs = self.db(t0, t1)
        out, run = [], []
        for t, v in bs:
            if v >= SPEECH:
                run.append(t)
            else:
                if len(run) >= SUSTAIN:
                    out.append((run[0], run[-1] + 0.025))
                run = []
        if len(run) >= SUSTAIN:
            out.append((run[0], run[-1] + 0.025))
        return out

    def voiced(self, t0, t1):
        """The last moment a VOICE is heard in [t0, t1], or None."""
        r = self._runs(t0, t1)
        return r[-1][1] if r else None

    def first_voiced(self, t0, t1):
        r = self._runs(t0, t1)
        return r[0][0] if r else None


def main():
    import cues                                              # the project's own
    pieces = cues.pieces()
    clips = sorted({p["clip"] for p in pieces})
    W = {}
    for c in clips:
        p = f"{E}/work/transcript/{c}.aligned.json"
        if not os.path.exists(p):
            continue
        W[c] = sorted((w["offsets"]["from"] / 1000, w["offsets"]["to"] / 1000,
                       w["text"].strip())
                      for w in json.load(open(p))["transcription"] if w["text"].strip())

    runs = []
    for p in pieces:
        if runs and runs[-1][-1]["clip"] == p["clip"] and p["a"] - runs[-1][-1]["b"] < 0.05:
            runs[-1].append(p)
        else:
            runs.append([p])

    L = {}
    new = []
    for r in runs:
        c, a, b = r[0]["clip"], r[0]["a"], r[-1]["b"]
        if c not in W:
            continue
        inside = [(s, e, t) for s, e, t in W[c] if a - 0.02 <= s <= b + 0.02]
        if not inside:
            lv = L.get(c)
            if lv is None:
                lv = L[c] = Level(c)
            # a "wordless" run that is audibly someone talking is not wordless,
            # it is a run the aligner failed to seat any word into
            if lv.ok and lv.voiced(a, b) is not None:
                continue
            new.append({"clip": c, "from": round(a, 3), "to": round(b, 3), "pin": True,
                        "reason": f"{TAG} {b-a:.2f}s of picture with nobody talking - no word "
                                  f"BEGINS in this run. It is the tail of a word the aligner "
                                  f"stretched over the pause behind it, which the dead-air pass "
                                  f"then protected as speech (lessons 167, 207, 297)."})
            continue
        fs = inside[0][0]
        le = min(inside[-1][1], inside[-1][0] + WORD_CAP)
        lv = L.get(c)
        if lv is None:
            lv = L[c] = Level(c)
        # THE AUDIO VETOES THE WORDS. Pull each boundary back past anything that
        # is actually voiced inside the span this trim would remove.
        if lv.ok:
            v = lv.voiced(le, b)
            if v is not None:
                le = max(le, v + GUARD)
            v = lv.first_voiced(a, fs)
            if v is not None:
                fs = min(fs, v - GUARD)
        if fs - a > OVER and (fs - LEAD) - a >= 0.06:
            new.append({"clip": c, "from": round(a, 3), "to": round(fs - LEAD, 3), "pin": True,
                        "reason": f"{TAG} held head - {fs-a:.2f}s of picture before the first "
                                  f"word, trimmed to {LEAD}s. Measured against the aligned words "
                                  f"and pinned (lessons 174, 276-277)."})
        if b - le > OVER and b - (le + HOLD) >= 0.06:
            new.append({"clip": c, "from": round(le + HOLD, 3), "to": round(b, 3), "pin": True,
                        "reason": f"{TAG} held tail - {b-le:.2f}s of picture after the last word, "
                                  f"trimmed to {HOLD}s. 'You keep a second extra after I'm done "
                                  f"talking, you do it repeatedly.'"})

    # NO TRIM MAY EAT A SPOKEN WORD. This is the gate on this tool's own output,
    # and it is what caught the list-order bug: a trim through "right" at 2:08.
    bad = []
    for e in new:
        for s, en, t in W[e["clip"]]:
            sp = min(en, s + WORD_CAP)
            if min(e["to"], sp) - max(e["from"], s) > 0.05:
                bad.append(f"clip {e['clip']} {e['from']:.2f}-{e['to']:.2f} eats {t!r}")
    if bad:
        print(f"!! {len(bad)} trim(s) would cut into speech, nothing written:")
        for x in bad[:12]:
            print("   " + x)
        sys.exit(1)

    heads = sum(1 for e in new if "held head" in e["reason"])
    tails = sum(1 for e in new if "held tail" in e["reason"])
    print(f"{heads} held head(s), {tails} held tail(s), "
          f"{len(new)-heads-tails} wordless run(s) - {sum(e['to']-e['from'] for e in new):.1f}s")
    if "--check" in sys.argv:
        print("--check: nothing written")
        return

    p = f"{E}/kills_spec.json"
    spec = [e for e in json.load(open(p)) if TAG not in str(e.get("reason", ""))]
    json.dump(spec + new, open(p, "w"), indent=1)
    print(f"wrote kills_spec.json ({len(spec) + len(new)} entries)")


if __name__ == "__main__":
    main()
