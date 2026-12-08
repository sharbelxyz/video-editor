#!/usr/bin/env python3
"""Remove from the transcript the words the CUT removed.

The defect this fixes: the burned-in hook captions opened the video reading
"Thank you." over the presenter's first line. Whisper invented that phrase across the 22
seconds of room tone at the head of clip 1 - "Thank" alone spans 11.80s to
33.91s - and the kill list had already removed every one of those seconds from
the film. But `cues.to_timeline` maps a word inside a kill to the start of the
NEXT surviving piece, which is 0:00, so the caption pass put it on screen.

THE RULE IS THE CUT, NOT A CLASSIFIER. Two earlier attempts here tried to
recognise an invented word by measuring it. One went by duration and queued
four real words for deletion, because force-alignment routinely stretches a
real word across a pause - "how", "i've", "sometimes" and "use" span 2.7 to 4.5
seconds each on this footage. One went by level against the clip's own speech
and queued thirty-four ordinary words, because a word that ends a sentence is
naturally quieter than one in the middle. Both were guessing at intent from
audio, and deleting a real word is the one outcome this must never have.

The cut already knows. A word that no surviving piece covers is not in the
film, so it cannot be in the film's captions, and that test has no false
positives by construction.

One extension, and it is bounded: whisper splits a hallucination across the
silence AND the real onset after it, so clip 1's "you." occupies the 60ms
immediately before the presenter's first real word and does survive the cut. A deletion
therefore runs forward through tokens that start exactly where the previous one
ended, and STOPS on the token that closes the sentence - which is what keeps
the real word after it ("There") out of the deletion.

Run it AFTER the cut is settled and BEFORE captions. Re-cutting the film needs
a re-transcribe (or a fresh align) first, because this edits the transcript in
place.

    EDIT_ROOT=... python3 drop_cut_words.py --check
    EDIT_ROOT=... python3 drop_cut_words.py --write
"""
import json
import os
import sys

E = os.environ.get("EDIT_ROOT") or sys.exit("EDIT_ROOT not set")


# An aligned span longer than this is not a word, it is a smear: alignment had
# nothing to anchor to and spread one token across whatever was there. Measured
# on this footage, real words stretched across a pause reach 4.5s, so the test
# below never relies on duration alone.
SMEAR = 2.50


def survives(by_clip, clip, a, b):
    """Is this word still in the film?

    TWO TESTS, AND BOTH ARE NEEDED, because the two failure cases pull in
    opposite directions:

      * OVERLAP alone is too lenient. The invented "Thank" at the head of clip 1
        spans 22.11s and the first surviving piece clips the last 0.13s of it,
        so it "overlaps" and would be kept - and it is the word that opened the
        video's captions.
      * MIDPOINT alone is too strict. Alignment stretched a real "So" across a
        1.06s pause the dead-air pass then removed, so its CENTRE lands in the
        gap while both ends are delivered. The presenter says it; it belongs in the
        captions.

    So a word survives if any of its audio survives, UNLESS its span is a smear
    and its centre was cut - which is only ever true of a token alignment had
    nothing real to place.
    """
    spans = by_clip.get(clip, ())
    overlap = any(min(b, y) > max(a, x) for x, y in spans)
    if not overlap:
        return False
    if (b - a) > SMEAR:
        mid = (a + b) / 2
        return any(x <= mid < y for x, y in spans)
    return True


def main():
    write = "--write" in sys.argv
    pieces = json.load(open(f"{E}/work/pieces.json"))
    by_clip = {}
    for p in pieces:
        by_clip.setdefault(p["clip"], []).append((p["a"], p["b"]))
    total = 0
    for c in sorted(by_clip):
        path = f"{E}/work/transcript/{c}.aligned.json"
        if not os.path.exists(path):
            continue
        d = json.load(open(path))
        toks = d["transcription"]
        bad = set()
        for i, w in enumerate(toks):
            if i in bad:
                continue
            a, b = w["offsets"]["from"] / 1000, w["offsets"]["to"] / 1000
            if survives(by_clip, c, a, b):
                continue
            bad.add(i)
            j = i
            while (not toks[j]["text"].strip().endswith((".", "?", "!"))
                   and j + 1 < len(toks)
                   and abs(toks[j + 1]["offsets"]["from"]
                           - toks[j]["offsets"]["to"]) <= 5):
                j += 1
                bad.add(j)
        if not bad:
            continue
        total += len(bad)
        text = "".join(toks[i]["text"] for i in sorted(bad))
        print(f"clip {c:>3}: {len(bad):>3} word(s) the cut removed -> "
              f"{text.strip()[:96]!r}")
        if write:
            d["transcription"] = [w for i, w in enumerate(toks) if i not in bad]
            json.dump(d, open(path, "w"))
    print(f"\n{total} word(s) " + ("deleted" if write else
                                   "would be deleted - pass --write"))


if __name__ == "__main__":
    main()
