#!/usr/bin/env python3
"""Resolve phrase-anchored kills into kills.json in source seconds.

The skill's rule is to build the EDL from phrase anchors, not timecodes, because
whisper's word timings drift and any number typed by hand is a guess. So each kill
is written as:

    {"clip": 8, "context": "...a long unique run of words...",
     "kill": "the exact words to remove", "reason": "spoken slate"}

The context locates the passage unambiguously, the kill names the words to remove
inside it, and this script converts that to the start of the first killed word and
the end of the last one. recut.py then snaps both boundaries to a measured quiet
instant, so small imprecision here is expected and safe.

Reads  $EDIT_ROOT/kills_spec.json
Writes $EDIT_ROOT/kills.json
"""

import json
import os
import re
import sys
from pathlib import Path

HEAD_SNAP_S = 3.5      # a kill starting this close to a clip head owns the head

ROOT = Path(os.environ.get("EDIT_ROOT", ""))
if not ROOT.exists():
    sys.exit("EDIT_ROOT not set or missing")

# Lead-in and tail cushion around the resolved words, in seconds. Small, because
# recut.py widens to the nearest genuinely quiet instant anyway.
PAD_HEAD, PAD_TAIL = 0.12, 0.12


def norm(text):
    return re.sub(r"[^a-z0-9 ]", " ", text.lower()).split()


def load_words(clip):
    # force-aligned when available; see timeline.load_words for why
    path = ROOT / "work" / "transcript" / f"{clip}.aligned.json"
    if not path.exists():
        path = ROOT / "work" / "transcript" / f"{clip}.json"
    data = json.loads(path.read_text())
    out = []
    for seg in data["transcription"]:
        text = seg["text"].strip()
        if not text:
            continue
        for token in norm(text):
            out.append((seg["offsets"]["from"] / 1000, seg["offsets"]["to"] / 1000, token))
    return out


def find(words, phrase, start_at=0):
    """Index of the first word of phrase, searching from start_at."""
    target = norm(phrase)
    if not target:
        return -1
    tokens = [w[2] for w in words]
    for i in range(start_at, len(tokens) - len(target) + 1):
        if tokens[i:i + len(target)] == target:
            return i
    return -1


def main():
    spec_path = ROOT / "kills_spec.json"
    if not spec_path.exists():
        sys.exit(f"No spec at {spec_path}")
    spec = json.loads(spec_path.read_text())

    kills, failures = [], []
    for item in spec:
        clip = item["clip"]

        # MEASURED entry: explicit source seconds, no phrase anchor.
        # Phrase anchoring cannot reach the single most important class of cut.
        # Whisper COLLAPSES repeated takes (lessons.md 2), so a false start
        # followed by a restart appears in the transcript once, and there is no
        # text to anchor to - one video had "You are..." / "The age..." /
        # "You are the agent." land in the cut as a phantom duplicate that the
        # spec had no way to express. locate.py measures these boundaries off
        # the WAVEFORM, which is the right source for them anyway, so an entry
        # may carry from/to directly. recut.py still snaps both ends to a
        # genuinely quiet instant.
        if "from" in item and "to" in item:
            a, b = float(item["from"]), float(item["to"])
            if b <= a:
                failures.append(f"clip {clip}: from >= to ({a} -> {b})")
                continue
            entry = [clip, round(a, 2), round(b, 2), item["reason"]]
            # "pin": cut exactly here, do not snap. Only for a boundary
            # that was MEASURED against the word timings - see recut.py.
            if item.get("pin"):
                entry.append("pin")
            kills.append(entry)
            continue

        words = load_words(clip)
        ctx_at = find(words, item["context"]) if item.get("context") else 0
        if ctx_at < 0:
            failures.append(f"clip {clip}: context not found: {item['context'][:60]}")
            continue
        at = find(words, item["kill"], ctx_at)
        if at < 0:
            failures.append(f"clip {clip}: kill not found: {item['kill'][:60]}")
            continue
        n = len(norm(item["kill"]))
        if at + n > len(words):
            failures.append(f"clip {clip}: kill runs past end of clip")
            continue
        start = round(max(0.0, words[at][0] - PAD_HEAD), 2)
        end = round(words[at + n - 1][1] + PAD_TAIL, 2)
        # A kill that resolves near a clip head is a spoken slate, and the
        # room tone BEFORE the first word belongs to it. Whisper used to place
        # that word at ~0.01s so the kill reached the clip start by accident;
        # force-aligned timings put it where it really is, which would leave the
        # leading silence in the cut. Extend back explicitly instead.
        if start <= HEAD_SNAP_S:
            start = 0.0
        entry = [clip, start, end, item["reason"]]
        if item.get("pin"):
            entry.append("pin")
        kills.append(entry)

    if failures:
        print("UNRESOLVED ANCHORS, nothing written:")
        for f in failures:
            print("  " + f)
        sys.exit(1)

    kills.sort(key=lambda k: (k[0], k[1]))
    # A KEEP THAT CONTAINS A KILL'S HEAD INVERTS THE KILL.
    #
    # keeps.json pushes a kill boundary OUT of a protected span. If the keep
    # reaches past the first word the kill is meant to remove, the head is
    # pushed beyond that word and the WRONG HALF of a self-correction survives
    # - shipped once as "bugs hiding across a whole database" when the point of
    # the kill was to leave "a whole code base" (lessons 261). Both halves look
    # plausible in the log; only the delivered transcript shows it.
    _kp = ROOT / "keeps.json"
    if _kp.exists():
        try:
            _keeps = json.loads(_kp.read_text())
        except Exception:
            _keeps = []
        for k in kills:
            _c, _a, _b = k[0], float(k[1]), float(k[2])
            for _kk in _keeps:
                if len(_kk) < 3 or _kk[0] != _c:
                    continue
                _ka, _kb = float(_kk[1]), float(_kk[2])
                if _ka <= _a < _kb:
                    print(f"  !! keeps.json [{_c}, {_ka}, {_kb}] contains the HEAD "
                          f"of the kill at {_a:.2f} - the kill will be pushed past "
                          f"the word it exists to remove.\n"
                          f"     End the keep before {_a:.2f}, or make this kill a "
                          f'MEASURED entry with "pin": true (lessons 174, 261).')

    # Overlapping kills in source time double-remove and eat real speech.
    for a, b in zip(kills, kills[1:]):
        if a[0] == b[0] and b[1] < a[2]:
            sys.exit(f"Overlapping kills on clip {a[0]}: {a} and {b}")

    (ROOT / "kills.json").write_text(json.dumps(kills, indent=1) + "\n")
    total = sum(k[2] - k[1] for k in kills)
    print(f"{len(kills)} kills, {total:.1f}s removed\n")
    for clip, start, end, reason, *flags in kills:
        print(f"  clip {clip:>2}  {start:8.2f} -> {end:8.2f}  ({end-start:5.2f}s)  {reason}")
    print(f"\nwrote {ROOT / 'kills.json'}")


if __name__ == "__main__":
    main()
