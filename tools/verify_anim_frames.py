#!/usr/bin/env python3
"""Every .mov in work/anim/ has the frame count its plan slot says it should.

WHY THIS EXISTS. render_remotion.py already PRINTS the comparison -- one line
read "costplot  160 png ->     1 frames  opaque  0.2 MB" -- and then carried on
and exited 0. 160 stills were rendered and the encode emitted a single frame
(the image2 demuxer stops at the first gap in the index), so a 3.2s scene went
to disk as a 0.02s file. place.py checks duration against plan.DUR and would
have caught this one, but only for ids that are IN plan.DUR: a HookShot's
length comes from shots.json, and nothing downstream compares it at all.

A number the tool already computed and printed but did not act on is not a
check. Exit non-zero and name the files.

    EDIT_ROOT=... PYTHONPATH=$EDIT_ROOT python3 tools/verify_anim_frames.py
"""
import json, os, subprocess, sys

ROOT = os.environ["EDIT_ROOT"]
sys.path.insert(0, ROOT)
import plan                                                      # noqa: E402

FPS = 50
TOL = 2          # frames


def count(path):
    o = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0",
                        "-count_packets", "-show_entries",
                        "stream=nb_read_packets", "-of", "csv=p=0", path],
                       capture_output=True, text=True).stdout.strip()
    return int(o) if o.isdigit() else -1


def main():
    want = dict(plan.DUR)
    # The agenda's panels are CUT but never registered as compositions of their
    # own -- Agenda.tsx mounts them itself -- so they are in shots.json and will
    # never have a .mov. Skipping them by name would be fragile; take the list
    # from the plan.
    panels = {r[0] for r in getattr(plan, "_AG", [])}
    for sh in json.load(open(f"{ROOT}/remotion/src/shots.json")):
        if sh["id"] in panels:
            continue
        # shots.json WINS over plan.DUR for a shot, and this was a setdefault.
        #
        # A SLOT IS NOT A COMPOSITION LENGTH. plan.DUR holds how long a hook
        # shot is ON SCREEN; shots.json holds how long it was CUT, which is
        # deliberately longer so the last frames of the slot are never a frozen
        # picture (lessons 228: three of four teasers were 1.70s of frames in a
        # 2.38s slot). Root.tsx registers durationInFrames from shots.json, so
        # that is what the .mov must match -- checking it against the slot
        # failed all four montage shots on a correct render.
        want[sh["id"]] = sh["cut"]

    bad, missing, ok = [], [], 0
    for name, dur in sorted(want.items()):
        p = f"{ROOT}/work/anim/{name}.mov"
        if not os.path.exists(p):
            missing.append(name); continue
        n, exp = count(p), round(dur * FPS)
        if abs(n - exp) > TOL:
            bad.append((name, n, exp))
        else:
            ok += 1

    for name, n, exp in bad:
        print(f"  !! {name:<16} {n:>5} frames, expected {exp:>5}  "
              f"({n / FPS:.2f}s vs {exp / FPS:.2f}s)")
    for name in missing:
        print(f"  !! {name:<16} MISSING")
    print(f"{ok} ok, {len(bad)} wrong length, {len(missing)} missing")
    return 1 if (bad or missing) else 0


sys.exit(main())
