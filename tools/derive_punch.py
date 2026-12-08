#!/usr/bin/env python3
"""Write `cam` and `punch` into the piece table, BEFORE anything renders.

THE ORDERING BUG THIS EXISTS TO KILL (lessons 157). The 4.5% alternating
punch-in used to be derived inside render_pieces.main() - that is, inside the
MASTER stage - and written back into work/pieces.json as a side effect. The
preview runs BEFORE the master, so on a first pass the flag simply did not
exist yet: preview.py read j.get("punch") -> None and rendered every camera
piece flat, the presenter reviewed and approved that, and then the master
invented the flags and delivered a different framing on half the film.

On this video that was 174 of 350 pieces. It went unnoticed because the only
check that would have caught it, compare_builds.py, was itself pointed at a
filename nothing writes (lessons 156), so it had never once run.

A picture decision belongs to the CUT, not to one of the two renderers. Run
this at the end of the cut, and both cutters read the same flags.

    derive_punch.py            write cam/punch into work/pieces.json
    derive_punch.py --check    report only, exit 1 if any piece lacks them
"""
import json, os, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

ROOT = os.environ.get("EDIT_ROOT") or sys.exit("EDIT_ROOT not set")
P = f"{ROOT}/work/pieces.json"


def main():
    jobs = json.load(open(P))
    check = "--check" in sys.argv

    missing = [j["i"] for j in jobs if "punch" not in j or "cam" not in j]
    if check:
        if missing:
            print(f"  {len(missing)} of {len(jobs)} pieces have no cam/punch: "
                  f"{missing[:8]}{'...' if len(missing) > 8 else ''}")
            raise SystemExit(1)
        n = sum(1 for j in jobs if j.get("punch"))
        print(f"  cam/punch present on all {len(jobs)} pieces ({n} punched)")
        return
    if not missing:
        n = sum(1 for j in jobs if j.get("punch"))
        print(f"  cam/punch already set on all {len(jobs)} pieces ({n} punched)")
        return

    # CAMERA COMES FROM camera_spans.json, THE MEASURED ARTIFACT - not from
    # render_pieces.is_camera(), which re-derives the same fact from a colour
    # guess: "Screen Studio frames have a bright blue wallpaper border". On a
    # dark-desktop capture that guess returns CAMERA for every screen-share
    # frame. Measured on this video: camera_spans.json correctly reported ZERO
    # camera in clips 2/4/5/6/7, while is_camera said 51 of 51 pieces in clip 4
    # were camera, so half of them got a 4.5% punch-in ON A SCREEN RECORDING  - 
    # the presenter's note was "why does it zoom in and out when we're
    # screensharing". Two sources of truth for one fact, and the renderer used
    # the wrong one. See lessons 158.
    spans = json.load(open(f"{ROOT}/camera_spans.json"))

    def is_camera(clip, t):
        for a, b in spans.get(str(clip), []):
            if a <= t <= b:
                return True
        return False

    # AND THE PICTURE HAS TO BE THE ONE BEING TESTED.
    #
    # `clip` is where a piece's SOUND comes from; `vclip`/`vfile` override its
    # PICTURE. A cutaway to a homepage shot is still clip 1 for audio, so
    # camera_spans said camera, so it was punched - a 4.5% zoom-in on a screen
    # recording, which is the note "why does it zoom in and out when we're
    # screensharing" (lessons 158) arriving through a second door. `_vf_plain`
    # applies the punch from the flag alone and ignores the camera argument
    # entirely, so this is the only place the distinction can be made.
    cam_run = 0
    for j in jobs:
        borrowed = bool(j.get("vfile") or j.get("vclip"))
        c = (not borrowed
             and is_camera(j["clip"], j["a"] + min(0.3, (j["b"] - j["a"]) / 2)))
        cam_run = cam_run + 1 if c else 0
        j["cam"] = c
        # the SAME expression render_pieces used, so a table derived here and
        # one derived there cannot disagree
        j.setdefault("punch", c and (cam_run % 2 == 0))
        j.setdefault("note", "")
    json.dump(jobs, open(P, "w"), indent=1)
    print(f"  derived cam/punch for {len(jobs)} pieces "
          f"({sum(1 for j in jobs if j['cam'])} camera, "
          f"{sum(1 for j in jobs if j['punch'])} punched) -> {P}")


if __name__ == "__main__":
    main()
