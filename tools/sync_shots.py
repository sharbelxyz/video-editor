#!/usr/bin/env python3
"""Rewrite remotion/src/shots.json from hookshots_built.json.

THE STEP THE CHAIN DOES NOT DO FOR YOU. `cut_hookshots.py` MEASURES each cut's
real aspect and duration into hookshots_built.json and stops there;
`remotion/src/Root.tsx` reads shots.json for `ar`, `label` and `cut`, and
nothing in the skill updates it. Skip this and the renderer works from the
PREVIOUS cut's aspects and durations, which letterboxes a shot inside its own
frame and runs it for the wrong length -- with every log line still green.

It was a paragraph in SKILL.md and a hand step here, so it is a script now.

    EDIT_ROOT=... python3 sync_shots.py
"""
import json
import os
import sys

E = os.environ.get("EDIT_ROOT") or sys.exit("EDIT_ROOT not set")

built = json.load(open(f"{E}/hookshots_built.json"))
dst = f"{E}/remotion/src/shots.json"
old = {s["id"]: s for s in json.load(open(dst))} if os.path.exists(dst) else {}

rows = [{"id": b["id"], "ar": b["ar"], "cut": b["dur"], "label": b["label"]}
        for b in built]
json.dump(rows, open(dst, "w"), indent=1)

new = {r["id"]: r for r in rows}
added = [i for i in new if i not in old]
gone = [i for i in old if i not in new]
moved = [i for i in new if i in old and old[i] != new[i]]
print(f"shots.json: {len(rows)} shots")
if added:
    print(f"  added  : {', '.join(added)}")
if gone:
    print(f"  removed: {', '.join(gone)}")
for i in moved:
    o, n = old[i], new[i]
    bits = [f"{k} {o.get(k)!r} -> {n[k]!r}" for k in ("ar", "cut", "label")
            if o.get(k) != n[k]]
    print(f"  changed: {i:14} {'; '.join(bits)}")
if not (added or gone or moved):
    print("  unchanged")

# A shot id Root lists with no row here throws inside durationInFrames and the
# bundle fails for EVERY composition, not just the bad one -- and tsc does not
# catch it, because the lookup is `!`-asserted.
root = open(f"{E}/remotion/src/Root.tsx").read()
for i in gone:
    if f'"{i}"' in root:
        sys.exit(f"!! {i} is gone from shots.json but still named in Root.tsx")
