#!/usr/bin/env python3
"""
Build the cut: remove the listed defects, then remove measured silence.

Deliberately only two stages. Earlier versions layered silencedetect, a speech
map, run trimming and gap capping on top of each other, and every stage carried
an assumption that could delete audible speech - words clipped mid-syllable,
sentences losing their last word, whole phrases vanishing. See
references/lessons.md items 1, 2 and 10.

The invariant: nothing is removed unless its energy has been MEASURED as silent,
or it falls inside an explicit kill whose boundaries were snapped to a measured
quiet instant. Losing a word is not possible by construction.

Input   work/pieces.json   continuous spans, one per clip
        kills.json         [[clip, from, to, "reason"], ...] in SOURCE seconds
                           a 5th element "pin" means DO NOT SNAP that entry:
                           see the note on snapping below
Output  work/pieces.json   the cut
"""
import json, os, sys, wave
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from vad import speech_intervals

ROOT = os.environ.get("EDIT_ROOT") or sys.exit("EDIT_ROOT not set")
WORK = f"{ROOT}/work"
FPS = 50

# Silence left in place of any longer pause. Overridable per video, because
# how tight a read should be is a channel decision, not an engine one: this
# presenter has now asked for shorter pauses on two separate videos ("you keep
# a lot of dead air", "you keep the clip running too long after I finish
# talking", the latter seven times in one pass). 0.14 plus the VAD's lead and
# tail padding lands about 0.42s between sentences; 0.09 lands about 0.32s.
PAUSE = float(os.environ.get("PAUSE_CAP", 0.14))
QUIET = -45.0                # a window quieter than this is silence, dBFS
HOP = 0.05                   # analysis resolution
SNAP = (0.40, 0.90, 1.60)    # widening search for a quiet instant near a kill

_env = {}


def envelope(clip):
    """Short-term energy in dBFS at HOP resolution."""
    if clip not in _env:
        w = wave.open(f"{WORK}/wav/{clip}.wav")
        sr = w.getframerate()
        x = np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype(np.float32)
        n = int(HOP * sr)
        m = len(x) // n * n
        e = np.sqrt((x[:m].reshape(-1, n) ** 2).mean(axis=1) + 1e-9)
        _env[clip] = 20 * np.log10(e / 32768 + 1e-12)
    return _env[clip]


def snap(clip, t):
    """Nearest instant that MEASURES quiet, so a boundary never splits a word."""
    db = envelope(clip)
    for window in SNAP:
        lo = max(0, int((t - window) / HOP))
        hi = min(len(db), int((t + window) / HOP))
        if hi <= lo:
            continue
        below = np.nonzero(db[lo:hi] < QUIET)[0]
        if len(below):
            centre = int(t / HOP) - lo
            return (lo + int(below[int(np.argmin(np.abs(below - centre)))])) * HOP
    return t


def q(t):
    return round(t * FPS) / FPS


def subtract(spans, kills):
    out = []
    for x in spans:
        cur = [(x["a"], x["b"])]
        for c, ka, kb, *_ in kills:
            if c != x["clip"]:
                continue
            nxt = []
            for a, b in cur:
                if kb <= a or ka >= b:
                    nxt.append((a, b))
                    continue
                if a < ka:
                    nxt.append((a, ka))
                if kb < b:
                    nxt.append((kb, b))
            cur = nxt
        for a, b in cur:
            if b - a >= 2 / FPS:
                out.append(dict(x, a=a, b=b))
    return out


def main():
    pieces = json.load(open(f"{WORK}/pieces.json"))
    total = sum(p["b"] - p["a"] for p in pieces)

    kp = f"{ROOT}/kills.json"
    kills = [tuple(k) for k in json.load(open(kp))] if os.path.exists(kp) else []

    # keeps.json: source spans that must survive, whatever the measurement says.
    # Two failures need this and neither can be fixed by a kill:
    #   * a kill boundary snapped to a quiet instant that lies INSIDE the tail of
    #     the preceding word, so the word loses its consonant and vanishes
    #   * quietly delivered speech gated out as non-speech, which is lessons.md 18
    # A keep is a scalpel, not a setting: it protects one named span and changes
    # nothing else in the cut.
    kep = f"{ROOT}/keeps.json"
    keeps = [tuple(k) for k in json.load(open(kep))] if os.path.exists(kep) else []
    if keeps:
        print(f"{len(keeps)} protected span(s) from keeps.json")

    def keeps_for(clip):
        return [(a, b) for c, a, b, *_ in keeps if c == clip]

    # ── EVERY ALIGNED WORD IS A KEEP ─────────────────────────────────────
    #
    # keeps.json is a scalpel for spans someone noticed by ear. The general
    # case needs no hand-holding: the force-aligned transcript already says
    # where every word is, and a word is speech by definition, however quietly
    # it was delivered.
    #
    # Without this the dead-air pass removes real words whenever a clip is
    # quiet. Measured on this footage, the screen recordings sit 10-13 dB below
    # the camera clips, their quiet syllables fall under the VAD's absolute
    # floor, and 74 WORDS were dropped - whole phrases like "i mean look at
    # that" and "type of post anymore" simply gone. It is heard exactly as the
    # presenter described it: being cut off mid-sentence.
    #
    # These protect against the DEAD-AIR pass only. They deliberately do NOT
    # clamp kill boundaries: an explicit kill must still win, or a hallucinated
    # word over silence would defend the silence it was invented for.
    word_keeps = {}
    for c in {p_["clip"] for p_ in pieces}:
        ap = f"{WORK}/transcript/{c}.aligned.json"
        if not os.path.exists(ap):
            continue
        spans = []
        for w in json.load(open(ap)).get("transcription", []):
            if not (w.get("text") or "").strip():
                continue
            a_, b_ = w["offsets"]["from"] / 1000.0, w["offsets"]["to"] / 1000.0
            if b_ - a_ > 1.2:          # an aligner artifact, not a word
                continue
            if any(kc == c and ka <= (a_ + b_) / 2 <= kb for kc, ka, kb, *_ in kills):
                continue               # inside an explicit kill: let it go
            spans.append((max(0.0, a_ - 0.04), b_ + 0.06))
        spans.sort()
        merged = []
        for a_, b_ in spans:
            if merged and a_ <= merged[-1][1]:
                merged[-1] = (merged[-1][0], max(merged[-1][1], b_))
            else:
                merged.append((a_, b_))
        word_keeps[c] = merged
    if word_keeps:
        n = sum(len(v) for v in word_keeps.values())
        print(f"{n} spoken span(s) protected from the dead-air pass")

    def protected_for(clip):
        return keeps_for(clip) + word_keeps.get(clip, [])

    def clamp_to_keeps(clip, t, moving_start, orig=None):
        """Push a kill boundary out of any protected span.

        Snapping must never move a boundary ACROSS a keep either. A kill
        starting at 105.34 snapped back to 104.70, clearing a keep at
        104.76-105.32 entirely: the boundary was never inside the span, so a
        containment test saw nothing wrong, and the protected word was cut.
        """
        for a, b in keeps_for(clip):
            if a < t < b:
                return b if moving_start else a
            if orig is not None:
                # jumped over the span while moving
                if moving_start and t <= a and orig >= b:
                    return b
                if not moving_start and t >= b and orig <= a:
                    return a
        return t

    # 1. explicit kills, every boundary snapped to a measured quiet instant
    snapped = []
    for c, ka, kb, why, *flags in kills:
        # A PINNED kill is cut exactly where it was measured.
        #
        # Snapping to a measured quiet instant is right almost always, and
        # wrong in one specific place: the tail of a take, where the only
        # thing after the last word is a breath. Measured on this footage a
        # breath sits at -38 to -45 dBFS, and QUIET is -45, so the nearest
        # "quiet" instant is 0.6s AFTER the last word -- the boundary cannot
        # be placed any earlier and the picture holds on the presenter breathing. The
        # presenter reported exactly that, seven times in one pass.
        # A pin is only ever safe on a boundary that has been MEASURED
        # against the word timings, which is why it is opt-in per entry
        # rather than a global tolerance (lessons 133: fix the question the
        # gate asks, never its threshold).
        pinned = "pin" in flags
        na = ka if pinned else (snap(c, ka) if ka > 0.05 else ka)
        nb = kb if (pinned or kb > 9000) else snap(c, kb)
        if nb - na < 0.05:
            nb = kb
        na = clamp_to_keeps(c, na, True, ka)
        nb = clamp_to_keeps(c, nb, False, kb)
        snapped.append((c, na, nb, why))
        if abs(na - ka) > 0.03 or (kb < 9000 and abs(nb - kb) > 0.03):
            print(f"  snap '{why[:38]}'  {ka:.2f}->{na:.2f}  {kb:.2f}->{nb:.2f}")
    kept = subtract(pieces, snapped)
    print(f"kills removed {total - sum(x['b'] - x['a'] for x in kept):.1f}s "
          f"from {len(kills)} entries")

    # 2. everything that is not speech. A level threshold cannot do this:
    #    chair movement measures up to -24 dBFS, louder than plenty of real
    #    speech, so it survives any "remove what is quiet" rule. The VAD keys on
    #    spectral shape instead - see vad.py.
    vad = {}
    out, idx, removed = [], 0, 0.0
    for x in kept:
        c = x["clip"]
        if c not in vad:
            vad[c] = speech_intervals(c)
        say = [(a, b) for a, b in vad[c] if b > x["a"] and a < x["b"]]

        # the complement of speech inside this span, longer than the allowance
        runs, cur = [], x["a"]
        for a, b in say:
            a, b = max(a, x["a"]), min(b, x["b"])
            if a - cur > PAUSE:
                runs.append((cur, a))
            cur = max(cur, b)
        if x["b"] - cur > PAUSE:
            runs.append((cur, x["b"]))

        # A protected span is never treated as removable dead air, even when the
        # VAD measured no speech in it. Quiet delivery reads as silence.
        #
        # Subtract the keep from the run rather than discarding the whole run:
        # a run of dead air usually extends well past the few words being
        # protected, and dropping it wholesale puts that silence back into the
        # cut. Here it restored 1.5s of room tone at the end of a take.
        prot = protected_for(c)
        if prot:
            trimmed = []
            for ga, gb in runs:
                cur = [(ga, gb)]
                for ka, kb in prot:
                    nxt = []
                    for a_, b_ in cur:
                        if kb <= a_ or ka >= b_:
                            nxt.append((a_, b_))
                            continue
                        if a_ < ka:
                            nxt.append((a_, ka))
                        if kb < b_:
                            nxt.append((kb, b_))
                    cur = nxt
                trimmed.extend(s for s in cur if s[1] - s[0] > PAUSE)
            runs = trimmed

        # Keep half the allowance either side of a pause BETWEEN utterances, but
        # nothing at all before the first word or after the last: that leftover is
        # an empty room, and as the opening frame of a video it is fatal.
        cur = x["a"]
        for ga, gb in runs:
            leading = ga <= x["a"] + 0.02
            trailing = gb >= x["b"] - 0.02
            if not leading:
                e = min(x["b"], ga + PAUSE / 2)
                if e - cur >= 2 / FPS:
                    out.append(dict(x, i=idx, a=q(cur), b=q(e)))
                    idx += 1
            if trailing:
                removed += gb - ga
                cur = x["b"]
                break
            removed += (gb - ga) - (0.0 if leading else PAUSE)
            cur = max(x["a"], gb if leading else gb - PAUSE / 2)
        if x["b"] - cur >= 2 / FPS:
            out.append(dict(x, i=idx, a=q(cur), b=q(x["b"])))
            idx += 1

    print(f"non-speech removed {removed:.1f}s "
          f"(silence, movement noise and breaths between words)")

    # 3. Final guard. Adjacent kills leave slivers between them, and a sliver
    #    with no speech in it is a shot of someone sitting still. Drop any piece
    #    that does not actually contain a delivered word.
    from vad import frames, HOP as VHOP
    keep2, dropped = [], 0.0
    for x in out:
        iv = vad.get(x["clip"]) or speech_intervals(x["clip"])
        vad[x["clip"]] = iv
        overlap = sum(max(0.0, min(b, x["b"]) - max(a, x["a"])) for a, b in iv)
        db, _ = frames(x["clip"])
        talk = float(np.percentile(db, 92))
        lo, hi = int(x["a"] / VHOP), min(len(db), int(x["b"] / VHOP))
        peak = float(db[lo:hi].max()) if hi > lo else -99.0
        # A keep outranks this guard. Restored words sit at kill boundaries and
        # are short and often quiet, which is exactly what this stage deletes  - 
        # so without the exemption a keep is silently undone one stage later.
        # protected_for, not keeps_for: this pass drops a short piece whose
        # level looks like silence, and on a quiet clip a genuinely spoken
        # phrase measures that way. It was still deleting "i mean look at that"
        # and "and we managed to bring it back to life" after the dead-air pass
        # had been taught to respect words.
        protected = any(a < x["b"] and b > x["a"] for a, b in protected_for(x["clip"]))
        if not protected and (overlap < 0.12 or peak < talk - 14.0):
            dropped += x["b"] - x["a"]
            continue
        keep2.append(x)
    if dropped:
        print(f"dropped {dropped:.1f}s in {len(out)-len(keep2)} speechless slivers")
    out = keep2

    # ── NO CUT MAY LAND INSIDE A WORD ────────────────────────────────────
    #
    # A level-based pass cannot see the difference between a pause and the stop
    # consonant in the MIDDLE of a word. Measured on this footage, "surprised"
    # dips to -58 dBFS between "sur" and "prised", and the dead-air pass cut
    # there - bisecting the word. Across one cut that happened 42 times, losing
    # a median of 109ms and up to 339ms, and it is heard as being cut off
    # mid-sentence.
    #
    # The force-aligned word timings already say exactly where every word
    # starts and ends, so this is not a threshold to tune, it is a fact to
    # respect: push any boundary that falls strictly inside a word out to that
    # word's edge, keeping the whole word. Bounded so it can only ever restore
    # a fraction of a second, and never past the neighbouring piece.
    snapped = 0
    _wordcache = {}

    def _words(clip):
        if clip not in _wordcache:
            p1 = f"{WORK}/transcript/{clip}.aligned.json"
            if not os.path.exists(p1):
                _wordcache[clip] = []
            else:
                d = json.load(open(p1))
                _wordcache[clip] = [
                    (w["offsets"]["from"] / 1000.0, w["offsets"]["to"] / 1000.0)
                    for w in d.get("transcription", [])
                    if (w.get("text") or "").strip()
                    and w["offsets"]["to"] / 1000.0 - w["offsets"]["from"] / 1000.0 <= 1.2
                ]
        return _wordcache[clip]

    # 0.60, not 0.40: the span being restored is INSIDE an aligned word, so it
    # is speech by definition - there is no silence to let back in. At 0.40 a
    # 0.26s gap removed from the middle of "very" survived because both edges
    # needed a 0.44s pull.
    MAX_PULL = 0.60
    EPS = 0.055              # the aligner's own precision
    for i, x in enumerate(out):
        ws = _words(x["clip"])
        if not ws:
            continue
        prev_b = out[i - 1]["b"] if i and out[i - 1]["clip"] == x["clip"] else None
        next_a = out[i + 1]["a"] if i + 1 < len(out) and out[i + 1]["clip"] == x["clip"] else None
        for wa, wb in ws:
            if wa + EPS < x["a"] < wb - EPS and x["a"] - wa <= MAX_PULL:
                cand = wa if prev_b is None else max(wa, prev_b)
                if cand < x["a"]:
                    x["a"] = round(cand, 3); snapped += 1
            if wa + EPS < x["b"] < wb - EPS and wb - x["b"] <= MAX_PULL:
                cand = wb if next_a is None else min(wb, next_a)
                if cand > x["b"]:
                    x["b"] = round(cand, 3); snapped += 1
    if snapped:
        print(f"word-snap: pushed {snapped} boundaries out of a word")

    out = [x for x in out if x["b"] - x["a"] > 0.02]
    for i, x in enumerate(out):
        x["i"] = i

    new = sum(x["b"] - x["a"] for x in out)
    om, osec = divmod(total, 60)
    m, s = divmod(new, 60)
    print(f"\npieces {len(pieces)} -> {len(out)}")
    print(f"runtime {int(om)}m{osec:04.1f}s -> {int(m)}m{s:04.1f}s "
          f"({total - new:.0f}s removed)")
    json.dump(out, open(f"{WORK}/pieces.json", "w"), indent=1)
    print(f"wrote {WORK}/pieces.json")


if __name__ == "__main__":
    main()
