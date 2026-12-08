#!/usr/bin/env python3
"""Derive the sound plan from the graphics plan.

Writes three files make_sfx.py already knows how to read:

    work/overlay_plan.json   every alpha overlay, with a `kind` so cards get a
                             card sound and callouts get a callout sound
    anim_beats.json          per-animation element beats, so a list that builds
                             gets a cue per ITEM rather than one at the start
    anim_keys.json           absolute timeline seconds, one per KEYSTROKE

The keystroke timings MIRROR the component's own maths (`cmdKeyFrames` in
Command.tsx, `ctaKeyFrames` in CtaAction.tsx) rather than approximating it. A
click on a guessed interval drifts out of step with the letters within two
words; these land on the exact frame the character appears.
"""
import json, os, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

E = os.environ["EDIT_ROOT"]
WORK = f"{E}/work"
FPS = 50

# ── mirrors of the two components ────────────────────────────────────────
def cmd_key_offsets(cmd, type_for, start_at):
    """Seconds from the animation's start, one per character. Mirrors
    Command.cmdKeyFrames exactly, jitter constant included."""
    w = []
    for i, ch in enumerate(cmd):
        k = 1.0
        if ch == "/":
            k = 1.6
        if ch == " ":
            k = 1.8
        k *= 0.8 + ((i * 2654435761) % 1000) / 2400
        w.append(k)
    s = sum(w)
    acc, out = 0.0, []
    start_f = round(start_at * FPS)
    for x in w:
        acc += x
        out.append(round(start_f + (acc / s) * type_for * FPS) / FPS)
    return out


def prompt_key_offsets(lines, type_for, start_at):
    """Seconds from the animation's start, one per character.
    Mirrors TypedPrompt.promptKeyFrames exactly."""
    n = len(" ".join(lines))
    return [start_at + type_for * (i + 1) / n for i in range(n)]


def cta_key_offsets(text, type_for, start_f=10):
    """Mirrors CtaAction.ctaKeyFrames."""
    w = []
    for i, ch in enumerate(text):
        k = 1.0
        if ch == " ":
            k = 1.7
        if ch in ",.!?":
            k = 2.2
        k *= 0.78 + ((i * 2654435761) % 1000) / 2200
        w.append(k)
    s = sum(w)
    acc, out = 0.0, []
    for x in w:
        acc += x
        out.append(round(start_f + (acc / s) * type_for * FPS) / FPS)
    return out


# ── what each animation types, matching Root.tsx ─────────────────────────
# PER-VIDEO CONTENT. EMPTY ON PURPOSE - fill it from THIS video's Root.tsx.
#
# This table used to ship carrying the last video's commands. The loop below
# skips any name that is not in the current cut, so a stale table does not
# error: every entry is silently skipped, no keystroke fires, and the run still
# prints a confident "N keystrokes" from whatever else happened to match. On
# one video that meant both pasteable prompts typed themselves in total silence
# and it reached the presenter twice. lessons 19.
#
#   "cmdoneline": ("the exact string Root.tsx passes as cmd", typeFor, startAt),
TYPED: dict[str, tuple[str, float, float]] = {}
PROMPTS: dict[str, tuple[list[str], float, float]] = {}   # PER-VIDEO: TypedPrompt
                                                          # compositions, if any
CTA_TEXT = ("", 1.7)   # PER-VIDEO: the ctacomment text from Root.tsx

# ── which overlays are cards, which are callouts ─────────────────────────
def kind_of(name):
    # "sub" as well as "sec": subsection cards are cards and want the same
    # cue. Matching only "sec" left seven of them silent on one video.
    if name.startswith("sec") or name.startswith("sub"):
        return "card"
    if name in ("mcpcost", "subturns") or name.startswith("myth"):
        return "callout"
    return None


# ── element beats: one cue per thing that LANDS ──────────────────────────
def element_beats(keys):
    """Seconds into each animation's slot, DERIVED from animkeys.json.

    This used to be a hand-written list of animation names, which meant every
    new video inherited the previous one's cues - firing clicks at nothing and
    silently missing its own (lessons 19, and lessons 115 for the cue that fired
    against a box that had been designed out). rebeat.py has already measured
    where every element lands, so read that instead of naming things.

    Role is chosen by DENSITY, not by name: a shutter has a 0.35s minimum gap,
    so an animation whose items arrive faster than that needs the lighter tick
    or most of its cues are eaten.
    """
    b = {}
    for name, entry in (keys or {}).items():
        v = entry.get("beats") if isinstance(entry, dict) else entry
        if isinstance(v, dict):
            v = sorted(float(x) for x in v.values())
        if not isinstance(v, list) or not v:
            continue
        v = [float(x) for x in v]
        gaps = [b2 - a for a, b2 in zip(v, v[1:])]
        dense = gaps and (sorted(gaps)[len(gaps) // 2] < 0.35)
        b[name] = {"beats": v, "role": "tick" if dense else "camera2"}
    # the two button presses are structural, not element beats
    b["ctalike"] = {"beats": [0.55], "role": "camera1"}
    b["ctasubscribe"] = {"beats": [0.85], "role": "camera1"}
    return b


def _unused_legacy_element_beats(keys):
    """seconds into each animation's slot. camera2 unless it builds fast."""
    b = {}
    # scenes whose measured beats already live in animkeys.json
    for name in ("cachebreaks", "cachesafe"):
        v = keys.get(name, {}).get("beats")
        if isinstance(v, list):
            b[name] = {"beats": v, "role": "camera2"}
    for name in ("compound", "submath"):
        v = keys.get(name, {}).get("beats")
        if isinstance(v, dict):
            b[name] = {"beats": sorted(float(x) for x in v.values()), "role": "camera2"}
    # the agenda's boxes arrive every 0.30s - a shutter's minimum gap would eat
    # most of them, so they get the lighter tick (lessons 115)
    b["agenda"] = {"beats": [0.4 + i * 0.30 for i in range(7)], "role": "tick"}
    # add-ons that build
    b["stack37"] = {"beats": [0.35, 1.4], "role": "camera2"}
    b["cacheratio"] = {"beats": [0.4, 1.5, 3.4], "role": "camera2"}
    b["cacheexpiry"] = {"beats": [0.4, 1.6, 3.6], "role": "camera2"}
    # These two are WORD-LOCKED by rebeat, so the cue must follow the measured
    # beat rather than a stagger - otherwise the click and the row disagree.
    for name in ("threetrue", "recap"):
        v = keys.get(name, {}).get("beats")
        b[name] = {"beats": v if isinstance(v, list) else [0.35], "role": "camera2"}
    b["noisyinstall"] = {"beats": [2.2], "role": "camera2"}
    b["logopops"] = {"beats": [0.3, 1.15, 2.0], "role": "camera2"}
    # the two button presses
    b["ctalike"] = {"beats": [0.55], "role": "camera1"}
    b["ctasubscribe"] = {"beats": [0.85], "role": "camera1"}
    return b


def main():
    overlays = json.load(open(f"{E}/overlays.json"))
    plan = []
    for o in overlays:
        e = {"name": o["id"], "t": o["t"], "dur": o["dur"], "x": 0, "y": 0}
        k = kind_of(o["id"])
        if k:
            e["kind"] = k
        plan.append(e)
    json.dump({"plan": plan}, open(f"{WORK}/overlay_plan.json", "w"), indent=1)

    # verify_graphics measures each overlay's ALPHA BBOX from work/overlays/<n>.mov
    # (lessons 101). The Remotion path writes work/anim/, so without these links
    # the gate finds no clip, falls back to the plan's y, and reports every
    # overlay at y=0 "ABOVE THE SAFE LINE" - a gate that is not running.
    od = f"{WORK}/overlays"
    os.makedirs(od, exist_ok=True)
    # PRUNE FIRST. A retired overlay leaves its symlink behind pointing at a
    # .mov that has been deleted, and the next preview dies inside the
    # compositor on FileNotFoundError - a crash caused by a graphic the video
    # no longer has. This directory is derived from overlays.json, so anything
    # not in it, or dangling, does not belong here.
    want = {o["id"] for o in overlays}
    for f in os.listdir(od):
        if not f.endswith(".mov"):
            continue
        p_ = os.path.join(od, f)
        if f[:-4] not in want or not os.path.exists(os.path.realpath(p_)):
            os.remove(p_)
    linked = 0
    for o in overlays:
        src, dst = f"{WORK}/anim/{o['id']}.mov", f"{od}/{o['id']}.mov"
        if os.path.exists(src) and not os.path.exists(dst):
            os.symlink(src, dst)
        linked += os.path.exists(dst)
    print(f"  overlays/:    {linked}/{len(overlays)} linked for the placement gate")

    keys = json.load(open(f"{E}/remotion/src/animkeys.json"))
    json.dump(element_beats(keys), open(f"{E}/anim_beats.json", "w"), indent=1)

    # keystrokes, in ABSOLUTE timeline seconds
    at = {o["id"]: o["t"] for o in overlays}
    # SCENES too: a typed prompt is often full-frame b-roll, and a lookup that
    # only knows about add-ons drops it without a word (lessons 140).
    _bp = f"{E}/broll.json"
    if os.path.exists(_bp):
        for r in json.load(open(_bp)):
            if isinstance(r, list) and len(r) >= 3 and str(r[2]).startswith("ANIM:"):
                at.setdefault(str(r[2])[5:], float(r[0]))
    strokes = []
    for name, (cmd, tf, sa) in TYPED.items():
        if name not in at:
            continue
        strokes += [at[name] + x for x in cmd_key_offsets(cmd, tf, sa)]
    for name, (lines, tf, sa) in PROMPTS.items():
        if name not in at:
            print(f"  !! typed prompt {name!r} is not in the cut - no keystrokes")
            continue
        strokes += [at[name] + x for x in prompt_key_offsets(lines, tf, sa)]
    if "ctacomment" in at:
        strokes += [at["ctacomment"] + x
                    for x in cta_key_offsets(CTA_TEXT[0], CTA_TEXT[1])]
    strokes.sort()
    json.dump([round(x, 3) for x in strokes], open(f"{E}/anim_keys.json", "w"), indent=1)

    nb = sum(len(v["beats"]) for v in json.load(open(f"{E}/anim_beats.json")).values())
    print(f"  overlay_plan: {len(plan)} entries "
          f"({sum(1 for e in plan if e.get('kind') == 'card')} cards, "
          f"{sum(1 for e in plan if e.get('kind') == 'callout')} callouts)")
    print(f"  anim_beats:   {nb} element cues")
    print(f"  anim_keys:    {len(strokes)} keystrokes")


if __name__ == "__main__":
    main()
