#!/usr/bin/env python3
"""Collapse overlapping pieces.

Two pieces on the same clip where the second STARTS before the first ENDS make
the viewer hear the same words twice. keeps.json can cause this: protecting a
span pushes a kill boundary outward until it overlaps its neighbour. The
mid-sentence detector never caught it because it only inspects boundaries, not
overlaps. Run after every cut."""
import json, os, sys
E = os.environ.get("EDIT_ROOT") or sys.exit(
    "EDIT_ROOT not set. Refusing to guess: a silent default here operates on\n"
    "the WRONG PROJECT, and ~/video-edit/current has never existed.")
p = f"{E}/work/pieces.json"
ps = json.load(open(p))
fixed = 0
for i in range(len(ps) - 1):
    a, b = ps[i], ps[i + 1]
    if b["clip"] == a["clip"] and b["a"] < a["b"] - 0.05:
        # keep the LATER piece intact and trim the earlier one back to its start
        a["b"] = round(b["a"], 3)
        fixed += 1
ps = [x for x in ps if x["b"] - x["a"] > 0.04]
json.dump(ps, open(p, "w"))
print(f"collapsed {fixed} overlapping piece(s); {len(ps)} pieces remain")
