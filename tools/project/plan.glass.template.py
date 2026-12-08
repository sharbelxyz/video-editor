#!/usr/bin/env python3
"""THE ONE FILE THAT IS GENUINELY THIS VIDEO'S - derived from motion.py.

Every table place.py / rebeat.py / sound.py read is generated here from the
motion table, so a scene's id, cue, slot and beat words exist in exactly one
place. Edit motion.py, never these tables.
"""
import motion as _m

_rows, _problems = _m.resolve()
if _problems:
    raise SystemExit("motion.py has unresolved cues:\n" + "\n".join(_problems))

SCENES = [(1, r["cue"], r["id"], r["slot"]) for r in _rows if r["kind"] == "s"]
OVERLAYS = [(1, r["cue"], r["id"], r["delay"]) for r in _rows if r["kind"] == "o"]
DUR = {r["id"]: r["slot"] for r in _rows}
SPOKEN = {r["id"]: {"clip": 1, "list": True, "words": r["words"]} for r in _rows if r["kind"] == "s" and r["words"]}
OVERLAY_SPOKEN = {r["id"]: {"clip": 1, "after": r["cue"], "words": r["words"]} for r in _rows if r["kind"] == "o" and r["words"]}
# graphics that sit BEHIND the presenter: finish.py lays the presenter's matted cut-out over these
BEHIND = {r["id"] for r in _rows if r["behind"]}
REGION = {r["id"]: r["region"] for r in _rows}

# the section cards are the countdown cards; derive_sections keys off these
SECTION_TITLES = {f"sec{n:02d}": f"#{n} {_m.NAMES[n]}" for n in range(10, 0, -1)}
SECTION_TITLES["sechm"] = "Honorable mention: Mission Control"

SHOTS: list = []
EXTRA: dict = {}
TEASE: dict = {}
UNTIL: dict = {}
STARTAT: dict = {}
CHROME: set = set()
_B: list = []
_AG: list = []
BSHOTS: list = []
FOOTAGE: list = []
