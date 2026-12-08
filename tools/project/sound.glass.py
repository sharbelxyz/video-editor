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
CTA_TEXT = ("Ponytail first, then Planning With Files", 1.7)   # the ctacomment text (motion.py)


def _resolved(m, keys):
    """motion.json props with every {b: N} resolved to its measured `at`, the
    same rule Root.tsx applies - so a cue lands where the picture changes."""
    beats = (keys.get(m["id"]) or {}).get("beats")
    beats = beats if isinstance(beats, list) else None
    def res(v):
        if isinstance(v, dict):
            o = {k: res(x) for k, x in v.items()}
            if isinstance(v.get("b"), int) and beats and v["b"] < len(beats):
                o["at"] = beats[v["b"]] + v.get("off", 0)
            return o
        if isinstance(v, list):
            return [res(x) for x in v]
        return v
    return res(m["props"])


def event_cues(at_of, dur_of):
    """ONE CUE PER THING THAT VISIBLY HAPPENS, with a sound that fits it.

    The old rule fired a cue on every measured beat, and beats also steer
    scrolls and timing that change nothing on screen ("2 SFX in a row but
    nothing changes on screen"). Each component's own EVENT props are read
    here instead; scroll keyframes are never events."""
    motion = json.load(open(f"{E}/remotion/src/motion.json"))
    keys = json.load(open(f"{E}/remotion/src/animkeys.json"))
    cues = []
    def cue(t, role, why):
        if t is not None:
            cues.append({"t": round(t, 3), "role": role, "why": why})
    for m in motion:
        n = m["id"]
        if n not in at_of:
            continue
        t0, D, c, p = at_of[n], dur_of.get(n, m["dur"]), m["comp"], _resolved(m, keys)
        A = lambda k: (p.get(k) or {}).get("at")
        if c == "ChatGlass":
            cue(t0, "glasswhoosh", f"{n} panel")
            for msg in p.get("msgs", []):
                if "at" not in msg:
                    continue
                if msg["who"] == "me":
                    cue(t0 + msg["at"] + len(msg["text"]) / msg.get("cps", 26) + 0.05, "send", f"{n} sent")
                elif msg["who"] in ("agent", "file"):
                    cue(t0 + msg["at"] + msg.get("think", 0.7), "receive", f"{n} reply")
                elif msg["who"] == "yap":
                    cue(t0 + msg["at"] + 0.3, "whip", f"{n} wall of text")
                elif msg["who"] == "answer":
                    cue(t0 + msg["at"], "success", f"{n} the answer")
                elif msg["who"] == "gap":
                    cue(t0 + msg["at"], "whip", f"{n} time skip")
        elif c == "Chips":
            for it in p.get("items", []):
                cue(t0 + it.get("at", 0), "pop", f"{n} chip")
        elif c == "CountCard":
            cue(t0, "glasswhoosh", f"{n} card rises")
            if p.get("px"):
                cue(t0 + p.get("resolve", 0.75), "shimmer", f"{n} name resolves")
            if p.get("stars"):
                cue(t0 + 1.62, "impact", f"{n} stars stamp")
        elif c == "SkillCarousel":
            cue(t0, "whip", f"{n} whips in"); cue(t0 + D - 0.6, "whip", f"{n} whips out")
        elif c == "SkillWall":
            cue(t0 + 0.15, "glasswhoosh", f"{n} wall"); cue(t0 + p.get("fillDur", 2.4) * 0.9, "impact", f"{n} count stamps")
        elif c == "GlassShot":
            for i, pn in enumerate(p.get("panes", [])):
                cue(t0 + pn.get("at", 0), "glasswhoosh" if i == 0 else "whip", f"{n} pane {i}")
                if pn.get("stamp", {}).get("at") is not None:
                    cue(t0 + pn["stamp"]["at"], "impact", f"{n} stamp")
        elif c == "BeforeAfter":
            cue(t0, "glasswhoosh", f"{n} opens")
            for k, r in (("afterFirst", "whip"), ("split", "whip"), ("crown", "success")):
                if A(k) is not None: cue(t0 + A(k), r, f"{n} {k}")
        elif c == "Countdown":
            for i in range(len(p.get("items", []))):
                cue(t0 + A("sweep") + i * 0.22, "select", f"{n} station {i}")
            cue(t0 + A("land"), "impact", f"{n} lands on 10")
        elif c == "HookVideo":
            cue(t0, "glasswhoosh", n); cue(t0 + A("play"), "pop", f"{n} plays")
        elif c == "HookReach":
            cue(t0 + A("open"), "success", f"{n} unlocks"); cue(t0 + A("post"), "receive", f"{n} post")
        elif c == "GraphBrain":
            cue(t0, "glasswhoosh", n); cue(t0 + A("recall"), "receive", f"{n} recall")
            if A("own") is not None and abs(A("own") - A("recall")) > 0.3: cue(t0 + A("own"), "pop", f"{n} local")
        elif c == "ChatToAgent":
            cue(t0, "glasswhoosh", n); cue(t0 + A("agent"), "whip", f"{n} becomes agent")
            for i in range(len(p.get("tasks", []))): cue(t0 + A("agent") + 0.55 + i * 0.32, "select", f"{n} task {i}")
        elif c == "DiagramMess":
            cue(t0, "glasswhoosh", n); cue(t0 + A("clean"), "shimmer", f"{n} snaps clean")
        elif c == "DropIn":
            for it in p.get("items", []): cue(t0 + it["at"], "pop", f"{n} {it['kind']}")
        elif c == "GlassCommand":
            done = t0 + A("type") + len(p["cmd"]) / p.get("cps", 34) + 0.25
            cue(done, "success", f"{n} output")
        elif c == "GuessVsProof":
            cue(t0, "glasswhoosh", n); cue(t0 + A("flip"), "whip", f"{n} proof")
        elif c == "CodeHoles":
            cue(t0, "glasswhoosh", n)
            for h in p.get("holes", []): cue(t0 + h["at"], "error", f"{n} hole")
        elif c == "AttackScan":
            for f_ in p.get("findings", []): cue(t0 + f_["at"], "error", f"{n} finding")
            for i in range(len(p.get("findings", []))): cue(t0 + A("fix") + i * 0.25, "success", f"{n} patched")
            for fw in p.get("frameworks", []): cue(t0 + fw["at"], "pop", f"{n} framework")
        elif c == "LoginShield":
            cue(t0, "glasswhoosh", n); cue(t0 + A("shield"), "success", f"{n} shield")
        elif c == "Disclaimer":
            cue(t0, "glasswhoosh", n); cue(t0 + A("strike"), "error", f"{n} strike"); cue(t0 + A("tag"), "pop", f"{n} tags")
        elif c == "TasteUI":
            cue(t0, "glasswhoosh", n)
            for k in ("spacing", "flat", "generic"): cue(t0 + A(k), "error", f"{n} tell {k}") if A(k) is not None else None
            for k in ("fSpacing", "fType", "fLayout", "fMotion"): cue(t0 + A(k), "pop", f"{n} fix {k}") if A(k) is not None else None
            if A("scan") is not None: cue(t0 + A("scan"), "glasswhoosh", f"{n} review pass")
            if A("fixes") is not None: cue(t0 + A("fixes") + 2.25, "impact", f"{n} 100 fixes")
            if A("apps") is not None: cue(t0 + A("apps"), "whip", f"{n} mobile")
            if A("sideProj") is not None: cue(t0 + A("sideProj"), "pop", f"{n} side project")
            if A("funded") is not None: cue(t0 + A("funded"), "success", f"{n} funded")
        elif c == "NoVideo":
            cue(t0, "glasswhoosh", n); cue(t0 + A("empty"), "error", f"{n} no video")
        elif c == "Pipeline":
            for nd in p.get("nodes", []): cue(t0 + nd["at"], "pop", f"{n} node")
        elif c == "LoginWall":
            cue(t0 + A("blind"), "error", f"{n} blind"); cue(t0 + A("keys"), "whip", f"{n} key"); cue(t0 + A("keys") + 0.55, "success", f"{n} unlocked")
        elif c == "Failover":
            cue(t0 + A("block"), "error", f"{n} 429"); cue(t0 + A("reroute"), "whip", f"{n} reroute")
        elif c == "Quotes":
            cue(t0, "glasswhoosh", f"{n} browsing")
            for q in p.get("quotes", []): cue(t0 + q["at"], "pop", f"{n} quote")
            cue(t0 + p["summary"]["at"], "whip", f"{n} summary")
        elif c == "PrevVideo":
            cue(t0, "glasswhoosh", n)
        elif c == "MemReset":
            cue(t0, "glasswhoosh", n); cue(t0 + A("reset"), "whip", f"{n} wiped")
        elif c == "KeywordGraph":
            cue(t0, "glasswhoosh", n); cue(t0 + A("graph"), "shimmer", f"{n} links")
        elif c == "Top3":
            for i in range(3): cue(t0 + 0.1 + i * 0.18, "pop", f"{n} card {i}")
        elif c == "FilesOnDisk":
            cue(t0 + A("files"), "glasswhoosh", f"{n} files")
            for k in ("steps", "problems", "progress"): cue(t0 + A(k), "pop", f"{n} {k}")
            cue(t0 + A("crash"), "error", f"{n} /clear"); cue(t0 + A("resume"), "success", f"{n} resumed")
        elif c == "FileExplosion":
            for k in ("files", "config", "helper"): cue(t0 + A(k), "pop", f"{n} {k}")
            cue(t0 + A("breaks"), "error", f"{n} breaks")
        elif c == "Ladder":
            for r in p.get("rungs", []): cue(t0 + r["at"], "select", f"{n} rung")
            cue(t0 + A("write"), "success", f"{n} write")
        elif c == "CodeRace":
            cue(t0, "glasswhoosh", n)
            for d2 in (1.4, 2.6, 3.8): cue(t0 + A("reused") + d2, "pop", f"{n} reused")
            for mt in p.get("meters", []): cue(t0 + mt["at"] + 0.6, "impact", f"{n} meter")
    return cues


def glass_keystrokes(at_of):
    """Keystrokes for this video's glass components, read from motion.json with
    the SAME beat resolution Root.tsx applies (b: N -> beats[N] + off), so a
    click lands on the frame its character appears. Mirrors ChatGlass (CPS 26,
    per-message cps), GlassCommand (cps prop, default 34) and HookVideo (30)."""
    motion = json.load(open(f"{E}/remotion/src/motion.json"))
    keys = json.load(open(f"{E}/remotion/src/animkeys.json"))
    def res(v, beats):
        if isinstance(v, dict):
            o = {k: res(x, beats) for k, x in v.items()}
            if isinstance(v.get("b"), int) and beats and v["b"] < len(beats):
                o["at"] = beats[v["b"]] + v.get("off", 0)
            return o
        if isinstance(v, list):
            return [res(x, beats) for x in v]
        return v
    out = []
    for m in motion:
        if m["id"] not in at_of:
            continue
        beats = (keys.get(m["id"]) or {}).get("beats")
        pr = res(m["props"], beats if isinstance(beats, list) else None)
        t0 = at_of[m["id"]]
        if m["comp"] == "ChatGlass":
            for msg in pr.get("msgs", []):
                if msg.get("who") == "me" and "at" in msg:
                    cps = msg.get("cps", 26)
                    out += [t0 + msg["at"] + (i + 1) / cps for i in range(len(msg["text"]))]
        elif m["comp"] == "GlassCommand" and "at" in pr.get("type", {}):
            cps = pr.get("cps", 34)
            out += [t0 + pr["type"]["at"] + (i + 1) / cps for i in range(len(pr["cmd"]))]
        elif m["comp"] == "BeforeAfter" and pr.get("prompt", {}).get("at") is not None:
            out += [t0 + pr["prompt"]["at"] + (i + 1) / 28 for i in range(len(pr["prompt"]["text"]))]
        elif m["comp"] == "HookVideo" and "at" in pr.get("type", {}):
            out += [t0 + pr["type"]["at"] + (i + 1) / 30 for i in range(len(pr["prompt"]))]
    return out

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

    # raw-beat cues are OFF for this video: every sound comes from event_cues()
    keys = json.load(open(f"{E}/remotion/src/animkeys.json"))
    _ab = element_beats(keys)
    json.dump({k: v for k, v in _ab.items() if k in ("ctalike", "ctasubscribe")}, open(f"{E}/anim_beats.json", "w"), indent=1)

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
    strokes += glass_keystrokes(at)
    dur_of = {o["id"]: o["dur"] for o in overlays}
    if os.path.exists(_bp):
        for r in json.load(open(_bp)):
            if isinstance(r, list) and len(r) >= 3 and str(r[2]).startswith("ANIM:"):
                dur_of.setdefault(str(r[2])[5:], float(r[1]) - float(r[0]))
    ev = event_cues(at, dur_of)
    json.dump(sorted(ev, key=lambda c: c["t"]), open(f"{E}/extra_cues.json", "w"), indent=1)
    print(f"  event cues:   {len(ev)} (roles: {sorted({c['role'] for c in ev})})")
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
