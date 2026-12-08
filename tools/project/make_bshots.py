#!/usr/bin/env python3
"""Write hookshots.json from plan.BSHOTS, then cut every shot.

Nothing here names a clip or a time: the table lives in plan.py, which is the
script. This exists so the cut list cannot drift from the timeline -- the same
rows produce the framed .mp4 files and the b-roll entries.

    EDIT_ROOT=... python3 make_bshots.py [--cut]
"""
import json, os, subprocess, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import plan                                                  # noqa: E402

E = os.environ["EDIT_ROOT"]
spec = plan.BSHOTS
json.dump(spec, open(f"{E}/hookshots.json", "w"), indent=1)
print(f"hookshots.json: {len(spec)} shot(s)")
if "--cut" in sys.argv:
    subprocess.run([sys.executable, f"{E}/cut_hookshots.py"], check=True)
