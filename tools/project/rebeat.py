#!/usr/bin/env python3
"""Recompute every animation's beats from where it ACTUALLY starts.

Beats in animkeys.json are seconds-INTO-the-animation, but they are measured
from spoken words on the TIMELINE clock - and add_broll snaps a b-roll span to
piece boundaries, so the animation almost never starts exactly where place.py
asked. Without this correction every element fires early and the presenter's
note is "the words pop up before I say them".

Run AFTER place.py + add_broll, BEFORE the final render of the animations.
"""
import json, os, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import cues, plan                                            # noqa: E402

E = os.environ["EDIT_ROOT"]
KEYS = f"{E}/remotion/src/animkeys.json"


def anim_runs():
    """Where each animation actually begins on the delivered timeline.

    Grouped into contiguous RUNS: one animation FILE can appear more than once
    (a hook teaser and then the real placement), and treating both as one scene
    produces nonsense (lessons 126). The longest run is the real placement.
    """
    pieces = json.load(open(f"{E}/work/pieces.json"))
    runs, t, cur = [], 0.0, None
    for p in pieces:
        f = p.get("vfile")
        name = os.path.basename(f)[:-4] if f else None
        d = (p["b"] - p["a"]) / (p.get("speed", 1.0) or 1.0)
        if cur and name != cur[0]:
            runs.append(cur)
            cur = None
        if name:
            cur = [name, t, t + d] if not cur else [cur[0], cur[1], t + d]
        t += d
    if cur:
        runs.append(cur)
    best = {}
    for name, a, b in runs:
        if name not in best or (b - a) > (best[name][1] - best[name][0]):
            best[name] = (a, b)
    return best


def check_dicts():
    """A beat spec in the WRONG dict is skipped in total silence (lessons 140).

    rebeat has two branches. SPOKEN resolves a name against the piece table,
    where SCENES live; OVERLAY_SPOKEN resolves it against overlays.json, where
    add-ons live. A scene listed in OVERLAY_SPOKEN can never be found, so it
    prints "not placed, left alone" and its animation runs the whole film on the
    guessed stagger baked into the component - which reads to the presenter as
    "the animations pop up before I say them", with nothing in the log to point
    at. Two animations shipped a whole cut that way. It is always a typo, never
    a choice, so it stops the build rather than printing a note.
    """
    # INDEX, DO NOT UNPACK. A SCENES row carries an optional 5th field (a
    # delay), so a fixed 4-tuple unpack turns "this video uses a delay" into a
    # ValueError three stages into the chain.
    scenes = {r[2] for r in plan.SCENES}
    overlays = {r[2] for r in getattr(plan, "OVERLAYS", [])}
    bad = []
    for n in plan.SPOKEN:
        if n in overlays and n not in scenes:
            bad.append(f"  {n!r} is an OVERLAY but its beats are in SPOKEN"
                       f" -> move them to OVERLAY_SPOKEN")
    for n in getattr(plan, "OVERLAY_SPOKEN", {}):
        if n in scenes and n not in overlays:
            bad.append(f"  {n!r} is a SCENE but its beats are in OVERLAY_SPOKEN"
                       f" -> move them to SPOKEN")
    for n in list(plan.SPOKEN) + list(getattr(plan, "OVERLAY_SPOKEN", {})):
        if n not in scenes and n not in overlays:
            bad.append(f"  {n!r} has beats but is in neither SCENES nor OVERLAYS")
    if bad:
        raise SystemExit("rebeat: beat specs in the wrong table.\n"
                         + "\n".join(bad)
                         + "\n\nThese would be skipped silently and the"
                           " animation would run on its guessed stagger.")


def main():
    check_dicts()
    starts = anim_runs()
    keys = json.load(open(KEYS)) if os.path.exists(KEYS) else {}
    changed = 0

    for name, spec in plan.SPOKEN.items():
        if name not in starts:
            print(f"  {name:<13} not placed, left alone")
            continue
        a0, a1 = starts[name]
        clip = spec["clip"]

        # search forward from the scene's own cue, never from the clip head
        cue_src = None
        for r in plan.SCENES:                      # rows may carry a 5th field
            if r[2] == name:
                cue_src = cues.find_source(r[0], r[1])
        at = cue_src if cue_src is not None else 0.0

        offs = []
        for w in spec["words"]:
            s = cues.find_source(clip, w, after=at)
            if s is None:
                offs = None
                print(f"  {name:<13} '{w[:40]}' not found, left alone")
                break
            at = s
            tl = cues.to_timeline(clip, s)
            if tl is None:
                offs = None
                print(f"  {name:<13} a beat word is inside a kill, left alone")
                break
            offs.append(round(max(0.0, tl - a0), 2))
        if not offs:
            continue

        past = [o for o in offs if o > (a1 - a0) - 0.4]
        if past:
            print(f"  {name:<13} !! {len(past)} beat(s) past the span "
                  f"({a1-a0:.2f}s): {past}")

        # A DICT IS A TRAP FOR ANY COMPONENT THAT INDEXES BY NUMBER.
        # `{context: 0.01}[0]` is undefined in JavaScript, so the component
        # falls back to its guessed stagger and nothing reports it. Say which
        # shape was written so a mismatch is at least visible in the log.
        value = offs if spec.get("list") else dict(zip(spec["keys"], offs))
        if not spec.get("list"):
            print(f"  {name:<13} !! wrote a DICT ({list(value)}) - the component "
                  f"must read beats BY NAME, not by index")
        if keys.get(name, {}).get("beats") != value:
            keys.setdefault(name, {})["beats"] = value
            changed += 1
        print(f"  {name:<13} starts {cues.mmss(a0)}  span {a1-a0:5.2f}s  beats {value}")

    # ── overlays ────────────────────────────────────────────────────────
    # Add-ons are not in the piece table (they are composited on top), so their
    # start comes from overlays.json rather than from a vfile run.
    ov = {o["id"]: o for o in json.load(open(f"{E}/overlays.json"))}
    for name, spec in getattr(plan, "OVERLAY_SPOKEN", {}).items():
        if name not in ov:
            print(f"  {name:<13} not placed, left alone")
            continue
        a0, d = ov[name]["t"], ov[name]["dur"]
        clip = spec["clip"]
        at = cues.find_source(clip, spec["after"]) or 0.0
        offs = []
        for w in spec["words"]:
            src = cues.find_source(clip, w, after=at)
            if src is None:
                offs = None
                print(f"  {name:<13} '{w[:40]}' not found, left alone")
                break
            at = src
            tl = cues.to_timeline(clip, src)
            if tl is None:
                offs = None
                break
            offs.append(round(tl - a0, 2))
        if not offs:
            continue
        # a beat may resolve just before the slot starts; clamp rather than
        # dropping the row
        offs = [max(0.0, o) for o in offs]
        past = [o for o in offs if o > d - 0.6]
        if past:
            print(f"  {name:<13} !! {len(past)} beat(s) past the {d}s slot: {past} "
                  f"-> the composition must be at least {max(offs)+1.2:.1f}s")
        if keys.get(name, {}).get("beats") != offs:
            keys.setdefault(name, {})["beats"] = offs
            changed += 1
        print(f"  {name:<13} starts {cues.mmss(a0)}  slot {d:5.1f}s  beats {offs}")

    json.dump(keys, open(KEYS, "w"), indent=1)
    print(f"\nrebeat: {changed} animation(s) corrected -> {KEYS}")
    if changed:
        print("Re-render those compositions; the .mov is the only thing the film reads.")


if __name__ == "__main__":
    main()
