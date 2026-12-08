#!/usr/bin/env python3
"""Make the SFX fire on the beat the PICTURE actually lands on.

THE BUG THIS EXISTS TO KILL. Two files carried the same measurement:

    remotion/src/animkeys.json   written by rebeat.py -> what the COMPONENT draws
    anim_beats.json              read by make_sfx.py  -> when the POP plays

Nothing tied them together. rebeat re-measures against the delivered cut on
every build; anim_beats.json was written once and never again, so after any
re-cut the pops kept the OLD timings. The gap was systematic and audible:

    memorysave  sfx 1.38  picture 1.04     (+0.34)
    profiles    sfx 2.16  picture 1.82     (+0.34)
    otherjobs   sfx 2.17  picture 1.89     (+0.28)
    tworules    sfx 4.01  picture 3.89     (+0.12)
    tierbot     sfx 0.20  picture 0.08     (+0.12)

The review note: "the text animations aren't coming on screen as I say them, their
sound effect pop up and when they come out on screen is delayed/different".

So animkeys is now the single source and this copies it across, keeping any
per-animation `role` already set in anim_beats.json. Entries that exist ONLY in
anim_beats are left alone: those are components with an internal animation
rebeat does not measure (the CTA plates), and make_sfx drops any whose
animation no longer has a slot.

Run it AFTER rebeat.py and BEFORE make_sfx.py / finish.py.

    EDIT_ROOT=... python3 sync_sfx_beats.py [--check]
"""
import json
import os
import sys

E = os.environ.get("EDIT_ROOT") or sys.exit("EDIT_ROOT not set")
AB = f"{E}/anim_beats.json"
AK = f"{E}/remotion/src/animkeys.json"


def beats_of(v):
    if isinstance(v, dict):
        return v.get("beats")
    return v if isinstance(v, list) else None


ab = json.load(open(AB)) if os.path.exists(AB) else {}
ak = json.load(open(AK))

moved, added, kept = [], [], []
for name, raw in ak.items():
    pic = beats_of(raw)
    if not pic:
        continue
    old = beats_of(ab.get(name))
    if name not in ab:
        ab[name] = pic
        added.append(name)
    elif old != pic:
        # keep the role override; replace only the timings
        if isinstance(ab[name], dict):
            ab[name]["beats"] = pic
        else:
            ab[name] = pic
        moved.append((name, old, pic))

for name in ab:
    if name not in ak:
        kept.append(name)

print(f"anim_beats.json: {len(ab)} animations")
for name, old, new in moved:
    d = max(abs(a - b) for a, b in zip(old, new)) if old and len(old) == len(new) else None
    print(f"  retimed: {name:14} {old} -> {new}" + (f"   (worst {d:+.2f}s)" if d else ""))
for name in added:
    print(f"  added  : {name:14} {ab[name]}")
if kept:
    print(f"  sfx-only, left alone: {', '.join(sorted(kept))}")
if not (moved or added):
    print("  already in step with the picture")

if "--check" in sys.argv:
    sys.exit(1 if moved else 0)
json.dump(ab, open(AB, "w"), indent=1)
