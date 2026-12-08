#!/usr/bin/env python3
"""Merge the real-footage cutaways into broll.json, after place.py has run.

place.py resolves ANIMATIONS from spoken cues. It has no idea about cutaway
FOOTAGE, and it rewrites broll.json wholesale, so the footage has to be merged
in afterwards rather than edited into the file by hand - a hand edit is lost the
next time anything moves.

Run order, and it matters:

    place.py  ->  add_footage.py  ->  add_broll.py  ->  rebeat.py

Everything here comes from plan.FOOTAGE and plan.MATTE. Nothing in this file
names a clip, a time or a window; it is the same engine on the next video.

    EDIT_ROOT=... python3 add_footage.py [--check]
"""
import json
import os
import subprocess
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import cues                                                  # noqa: E402
import plan                                                  # noqa: E402

E = os.environ["EDIT_ROOT"]
ANIM = f"{E}/work/anim"
MIN_CUTBACK = 1.0        # the same floor add_broll uses


def _clip_path(clip):
    """raw/ may be flat or hold one subfolder (lessons 255): try both."""
    import glob
    for pat in (f"{E}/raw/clips/{clip}.*", f"{E}/raw/*/{clip}.*", f"{E}/raw/{clip}.*"):
        hits = sorted(glob.glob(pat))
        if hits:
            return hits[0]
    raise SystemExit(f"add_footage: clip {clip} is not under {E}/raw")


def src_len_path(path):
    out = subprocess.run(
        ["ffprobe", "-v", "error", "-select_streams", "v:0",
         "-show_entries", "stream=duration", "-of", "csv=p=0",
         path], capture_output=True, text=True).stdout.strip()
    return float(out) if out and out != "N/A" else 0.0


def src_len(clip):
    return src_len_path(_clip_path(clip))


def _spoken_index():
    """Every aligned word, mapped onto the delivered timeline."""
    import glob as _g
    W = {}
    for f in _g.glob(f"{E}/work/transcript/*.aligned.json"):
        c = os.path.basename(f).split(".")[0]
        if not c.isdigit():
            continue
        W[int(c)] = sorted((w["offsets"]["from"] / 1000, w["text"].strip())
                           for w in json.load(open(f))["transcription"]
                           if w["text"].strip())
    out = []
    for p in cues.pieces():
        for ws, tx in W.get(p["clip"], []):
            if p["a"] - 0.02 <= ws <= p["b"] + 0.02:
                out.append((p["t0"] + (ws - p["a"]), tx))
    out.sort()
    return out


def _words_between(idx, a, b):
    return " ".join(t for tt, t in idx if a <= tt <= b)


def main():
    check = "--check" in sys.argv
    broll = json.load(open(f"{E}/broll.json"))
    before = len(broll)
    problems, unrendered = [], []

    # A CUTAWAY IS CUED TO A SPOKEN LINE, NOT TO A TIMECODE.
    #
    # Timeline positions are the lesson this file already carries for kills,
    # and footage is no different: one re-cut moved all 27 cutaways by up to
    # 12.8s, and the round after that moved them again -- "when I say 'you hit
    # new bot' you're not showing that", "I'm saying a name and a title and the
    # broll is of me giving it a description". Absolute windows in the plan
    # have to be re-derived after every change to the cut, by hand, and nobody
    # does that reliably. A cue is re-resolved on every build for free.
    rows = []
    for row in plan.FOOTAGE:
        if len(row) == 6 and not isinstance(row[0], str):
            rows.append(row)                     # legacy (a, b, clip, src, crop, note)
            continue
        cue_clip, phrase, lead, dur, clip, src_from, crop, note = row
        t = cues.cue(cue_clip, phrase)
        if t is None:
            problems.append(f"cutaway {note[:28]!r}: cue not found: {phrase[:46]!r}")
            continue
        rows.append((round(t + lead, 2), round(t + lead + dur, 2),
                     clip, src_from, crop, note))
    rows.sort()

    for a, b, clip, src_from, crop, note in rows:
        need = b - a
        # A FRAMED CUTAWAY IS AN ANIMATION, NOT A CLIP. "ANIM:<id>" means the
        # shot has already been cut and composited inside the branded frame by
        # cut_hookshots + HookShot, so the thing on the timeline is a .mov and
        # there is no raw clip to measure. Dropping a screen recording in at
        # full frame REPLACES the presenter, and the presenter's standing note across three
        # videos is "we have a b-roll system where my face is still showing,
        # why didn't you use that" -- so this is the ordinary path for body
        # b-roll and a bare clip number is the exception (lessons 40, 305).
        if isinstance(clip, str) and clip.startswith("ANIM:"):
            # NOT A BUILD FAILURE WHEN THE .mov IS ABSENT. render_remotion.py
            # decides opaque-vs-alpha by reading broll.json, so broll.json has
            # to exist BEFORE anything is rendered -- failing here on the first
            # pass would deadlock the pipeline against itself. A render that is
            # too SHORT is still a hard failure: those frames come out black
            # (lessons 110).
            mov = f"{ANIM}/{clip[5:]}.mov"
            if not os.path.exists(mov):
                unrendered.append(clip[5:])
            elif need > src_len_path(mov) + 0.02:
                problems.append(
                    f"{clip}: the cut needs {need:.2f}s but the render is "
                    f"only {src_len_path(mov):.2f}s")
            broll.append([round(a, 2), round(b, 2), clip, 0, None, note])
            continue
        have = src_len(clip) - src_from
        if need > have + 0.02:
            problems.append(
                f"clip {clip}: the cut needs {need:.2f}s from {src_from:.2f}s "
                f"but only {have:.2f}s of source remains")
        broll.append([round(a, 2), round(b, 2), clip, round(src_from, 2),
                      list(crop) if crop else None, note])

    # THE BEACH BEAT IS NOT AN ORDINARY CUTAWAY. matte_scene.py keys the presenter out of
    # the camera take and puts the beach behind the presenter, so the resulting file
    # already CONTAINS the presenter's face and must carry an explicit null in bubbles.json
    # or the cutter draws a second one on top.
    m = getattr(plan, "MATTE", None)
    if m:
        t = cues.cue(m["clip"], m["cue"])
        if t is None:
            problems.append(f"matte {m['name']}: cue not found: {m['cue']!r}")
        else:
            broll.append([round(t, 2), round(t + m["dur"], 2),
                          f"ANIM:{m['name']}_matted", 0, None,
                          f"{m['name']} matted: the beach behind the presenter, "
                          f'<- "{m["cue"][:34]}"'])

    broll.sort()

    # A HARD CUT FROM AN ANIMATION STRAIGHT INTO THE REAL SCREENSHOT IS THE
    # POINT, so close the rounding gap rather than reporting it. "The animation
    # explains it, the real capture proves it" is the shape of two sections
    # here, and a two-frame flash of face between them reads as a dropout. The
    # earlier entry is extended to meet the later one, which is always within
    # the 0.6s tail margin place.py already left on every scene.
    JOIN = 0.12
    joined = 0
    for i in range(len(broll) - 1):
        gap = broll[i + 1][0] - broll[i][1]
        if 0 < gap < JOIN:
            broll[i][1] = broll[i + 1][0]
            joined += 1
    if joined:
        print(f"joined {joined} animation-to-footage cut(s) with no camera "
              f"sliver between them\n")

    # No overlaps, and no sliver of camera between two cutaways: add_broll
    # absorbs anything under MIN_CUTBACK, but a deliberate cutback should be
    # deliberate, so anything shorter is reported here rather than silently
    # swallowed.
    for i in range(len(broll) - 1):
        gap = broll[i + 1][0] - broll[i][1]
        if gap < -0.01:
            problems.append(
                f"{cues.mmss(broll[i][0])} {broll[i][5][:30]!r} overlaps "
                f"{cues.mmss(broll[i + 1][0])} {broll[i + 1][5][:30]!r} "
                f"by {-gap:.2f}s")
        elif 0.0 < gap < MIN_CUTBACK:
            problems.append(
                f"only {gap:.2f}s of camera between "
                f"{cues.mmss(broll[i][1])} and {cues.mmss(broll[i + 1][0])} "
                f"({broll[i][5][:24]!r} -> {broll[i + 1][5][:24]!r}) - "
                f"under {MIN_CUTBACK}s reads as a glitch")

    # PRINT THE LINE EACH CUTAWAY SITS ON. A footage window is a TIMELINE
    # position, and every change to the cut moves it: one re-cut that removed
    # 13.4s left 27 cutaways pointing up to 12.8 seconds away from the line
    # they were chosen for, silently, because the table still looked the same.
    # With the words under it in the report, a drifted cutaway is obvious the
    # first time it is printed.
    words = _spoken_index()
    print(f"{before} scene(s) + {len(broll) - before} footage cutaway(s):\n")
    for a, b, s, va, crop, note in broll:
        kind = s if isinstance(s, str) else f"clip {s} @{va:.2f}"
        print(f"  {cues.mmss(a)} -> {cues.mmss(b)}  ({b - a:5.2f}s)  "
              f"{kind:<26} {note[:46]}")
        said = _words_between(words, a, b)
        if said:
            print(f"{'':>50}   over: \"{said[:78]}\"")

    if unrendered:
        print(f"\n{len(unrendered)} framed shot(s) not rendered yet - run "
              f"render_remotion.py after this:\n  " + " ".join(sorted(unrendered)))
    if problems:
        print(f"\n{len(problems)} PROBLEM(S), nothing written:")
        for p in problems:
            print("  " + p)
        sys.exit(1)
    if check:
        print("\n--check: nothing written")
        return
    json.dump(broll, open(f"{E}/broll.json", "w"), indent=1)
    print(f"\nwrote broll.json ({len(broll)} entries)")


if __name__ == "__main__":
    main()
