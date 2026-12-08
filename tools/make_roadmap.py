#!/usr/bin/env python3
"""Generate the roadmap: one introduction in the hook, one mark per section.

The consultant's rule: every video needs a roadmap, introduced in the hook, and
cut back to at the head of each section so the viewer feels progression. This
resolves the section anchors already declared in graphics.json onto the timeline
and writes the b-roll slots and per-instance scene configs for them.

    ./make_roadmap.py                 report what it would write
    ./make_roadmap.py --write         merge into broll.json and scenes.json

Reads  graphics.json  "section_cards" for the section list and their anchors
Writes broll.json     ANIM:rmintro plus ANIM:rmNN per section
       scenes.json    each mapped to the shared "roadmap" scene with its index

The cards themselves stop rendering (set "render_cards": false in graphics.json)
but stay declared, because they are also where the chapter marks come from.
"""

import argparse
import json
import os
import sys
from pathlib import Path

ROOT = Path(os.environ.get("EDIT_ROOT", ""))
if not ROOT.is_dir():
    sys.exit("EDIT_ROOT not set or missing")
sys.path.insert(0, str(Path(__file__).resolve().parent))
from timeline import Timeline  # noqa: E402

MARK_DUR = 1.5      # a section mark; long enough to read, short enough to keep pace
MARK_LEAD = 0.25    # how far BEFORE the first word the mark starts
INTRO_DUR = 4.7     # the hook introduction, where the whole map assembles


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--write", action="store_true")
    ap.add_argument("--intro-at", type=float, default=None,
                    help="timeline second for the hook introduction")
    args = ap.parse_args()

    g = json.loads((ROOT / "graphics.json").read_text())
    cards = g.get("cards", {})
    marks = g.get("section_cards", [])
    if not marks:
        sys.exit("no section_cards in graphics.json to build a roadmap from")

    stops = [cards[name]["title"].replace("|", " ") for name, *_ in marks]
    tl = Timeline()

    slots, scenes = [], {}
    if args.intro_at is not None:
        slots.append([round(args.intro_at, 2), round(args.intro_at + INTRO_DUR, 2),
                      "ANIM:rmintro", 0, None, "roadmap introduced in the hook"])
        scenes["rmintro"] = {"scene": "roadmap", "stops": stops, "index": None}

    print(f"{'stop':<6}{'section':<34}{'at':>10}")
    for i, (name, clip, phrase, delay) in enumerate(marks):
        t = tl.find(clip, phrase) if phrase else tl.section_start(clip)
        if t is None:
            sys.exit(f"anchor did not resolve for {name}: {phrase!r} in clip {clip}")
        # Land the mark ON the section's first words, not in the gap before
        # them. The gap is where the speaker repositions between takes, so a
        # mark placed there shows a bubble with nobody in it.
        t = max(0.0, t + delay - MARK_LEAD)
        key = f"rm{i:02d}"
        slots.append([round(t, 2), round(t + MARK_DUR, 2), f"ANIM:{key}", 0, None,
                      f"roadmap mark {i+1}/{len(marks)}: {stops[i]}"])
        scenes[key] = {"scene": "roadmap", "stops": stops, "index": i}
        print(f"{i+1:<6}{stops[i][:32]:<34}{int(t//60):>4}:{t%60:05.2f}")

    slots.sort(key=lambda x: x[0])
    for a, b in zip(slots, slots[1:]):
        if b[0] < a[1]:
            sys.exit(f"roadmap slots overlap: {a[5]} and {b[5]}")

    print(f"\n{len(slots)} slots, {len(stops)} stops")
    if not args.write:
        print("[not written, pass --write]")
        return 0

    bp, sp = ROOT / "broll.json", ROOT / "scenes.json"
    broll = json.loads(bp.read_text()) if bp.exists() else []
    broll = [x for x in broll if not (isinstance(x[2], str) and x[2].startswith("ANIM:rm"))]
    broll.extend(slots)
    broll.sort(key=lambda x: x[0])
    bp.write_text(json.dumps(broll, indent=1) + "\n")

    sc = json.loads(sp.read_text()) if sp.exists() else {}
    sc = {k: v for k, v in sc.items() if not k.startswith("rm")}
    sc.update(scenes)
    sp.write_text(json.dumps(sc, indent=1) + "\n")
    print(f"wrote {bp}\nwrote {sp}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
