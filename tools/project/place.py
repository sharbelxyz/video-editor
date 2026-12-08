#!/usr/bin/env python3
"""Resolve plan.py onto the timeline: broll.json, overlays.json, anims.json.

Reads the cut, resolves every spoken cue, caps each scene to its animation's
real length, links adjacent scenes so no sliver of face flashes between them,
and REFUSES to place an overlay anywhere the picture is not the presenter's face.

    python3 place.py                  # write
    python3 place.py --check          # report only
    python3 place.py --overlays-only  # re-time overlays against the delivered
                                      # cut; broll.json is left untouched
"""
import json, os, subprocess, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import cues, plan                                            # noqa: E402

E = os.environ["EDIT_ROOT"]
ANIM = f"{E}/work/anim"
FPS = 50
MIN_CUTBACK = 1.0        # a camera sliver shorter than this reads as a glitch
TAIL = 0.6               # margin so piece rounding cannot run past the .mov

# SLOT LENGTHS COME FROM plan.py, NOT FROM HERE.
#
# These two tables used to hold one video's durations INSIDE the engine, which
# is lessons 19 in its original costume: the next project inherited the last
# one's numbers. Worse, the overlay lookup is a PREFIX match, so a new video
# whose cards are named sec01.. silently picked up the previous video's "sec"
# length and every card was mis-sized - with no error, because a plausible
# number was found.
#
# plan.DUR is now the single source, and it is checked against each rendered
# .mov before the build proceeds. The dicts below remain only as a fallback for
# older projects whose plan.py predates DUR.
DECLARED = {}
OVERLAY_DUR = {}
try:
    DECLARED = dict(getattr(plan, "DUR", {}) or {})
    OVERLAY_DUR = dict(DECLARED)
except NameError:
    pass
_LEGACY = {
    "auditpromptteaser": 4.0, "agenda": 8.0, "compound": 26.0,
    "auditprompt": 31.0, "cachebreaks": 20.0, "cachesafe": 12.5,
    "filterprompt": 15.0, "submath": 10.5, "noisyinstall": 24.0,
    "sec": 3.4, "ctacomment": 3.4, "ctalike": 2.0, "ctasubscribe": 3.2,
    "myth": 6.5, "mcpcost": 5.4, "subturns": 5.6,
    "usageproof": 6.0, "stack37": 8.0,
    "cmdclear": 5.2, "cmdrename": 3.2, "cmdresume": 4.4, "cmdmodel": 5.0,
    "cmdrewind": 4.8, "modelpick": 6.4,
    "cacheratio": 7.5, "cacheexpiry": 8.0,
    "logopops": 7.5, "threetrue": 7.0, "recap": 31.0,
}
if not DECLARED:
    DECLARED = dict(_LEGACY)
    OVERLAY_DUR = dict(_LEGACY)


# WHERE each overlay draws. Two graphics on screen at once only reads as a
# rendering fault when they are in the SAME place (lessons 20) - a section card
# in the bottom band and a logo stack in the right margin is a composition. The
# check is per region rather than blanket.
OVERLAY_REGION = {
    "logopops": "right", "usageproof": "right",
}


def region_of(name):
    # plan.REGION is where a video names its own right-margin overlays; the
    # table above is only the legacy default (lessons 19: content belongs to
    # the video, never the engine).
    per_video = getattr(plan, "REGION", {}) or {}
    r = per_video.get(name, OVERLAY_REGION.get(name, "bottom"))
    # a graphic BEHIND the presenter still occupies its side of the frame
    return r[len("behind-"):] if r.startswith("behind-") else r


def overlay_dur(name):
    # EXACT match first. The prefix fallback exists for older projects that
    # named a family ("sec") rather than each card, but an exact entry must
    # always win or a new video's sec01 picks up a legacy "sec" length.
    if name in OVERLAY_DUR:
        return OVERLAY_DUR[name]
    for k in sorted(OVERLAY_DUR, key=len, reverse=True):
        if name.startswith(k):
            return OVERLAY_DUR[k]
    raise SystemExit(
        f"no duration declared for overlay {name!r}. Add it to DUR in plan.py "
        f"(and match durationInFrames in remotion/src/Root.tsx).")


def anim_len(name):
    p = f"{ANIM}/{name}.mov"
    if not os.path.exists(p):
        return DECLARED.get(name)
    out = subprocess.run(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration",
         "-of", "csv=p=0", p], capture_output=True, text=True).stdout.strip()
    return float(out) if out else DECLARED.get(name)


def camera_at(t):
    """Is the picture the presenter's FACE at timeline second t?

    Resolution alone cannot answer this: the presenter cuts to a full-frame camera shot
    without stopping the screen capture, so one 3836-wide file alternates
    (lessons 88). camera_spans.json is the measurement.
    """
    spans = json.load(open(f"{E}/camera_spans.json"))
    for p in cues.pieces():
        if p["t0"] <= t < p["t0"] + (p["b"] - p["a"]):
            src = p["a"] + (t - p["t0"])
            for a, b in spans.get(str(p["clip"]), []):
                if a <= src <= b:
                    return True, p["clip"], src
            return False, p["clip"], src
    return False, None, None


def main():
    check = "--check" in sys.argv
    # --overlays-only: SKILL.md and lessons 267 documented this flag and it did
    # not exist, so `place.py --overlays-only` silently re-ran the full
    # placement and rewrote broll.json from plan.SCENES alone, deleting every
    # footage row add_footage.py had merged in. The cut still showed the
    # footage, so nothing looked wrong until the hook captions, which read
    # broll.json, were drawn straight over the presenter's b-roll.
    overlays_only = "--overlays-only" in sys.argv
    problems = []

    # ── scenes -> broll.json ────────────────────────────────────────────
    broll = []
    for clip, phrase, name, slot in plan.SCENES:
        t = cues.cue(clip, phrase)
        if t is None:
            problems.append(f"scene {name}: cue not found: {phrase[:50]}")
            continue
        end = t + slot
        # an explicit OUT point, as the phrase the presenter is finishing
        if name in plan.UNTIL:
            uclip, uph = plan.UNTIL[name]
            ut = cues.cue(uclip, uph)
            if ut is not None and ut > t + 2.0:
                end = ut + 1.4
        broll.append([round(t, 2), round(end, 2), f"ANIM:{name}", 0, None,
                      f'{name} <- "{phrase[:44]}"'])

    broll.sort()
    # Cap to the animation's real length FIRST: the cap shortens spans and can
    # re-open gaps, so linking has to happen after it (lessons 110, and the
    # ordering bug place.py carried on the previous video).
    for b in broll:
        n = b[2][5:]
        cap = (anim_len(n) or DECLARED[n]) - TAIL
        if cap > 1.0 and b[1] - b[0] > cap:
            b[1] = round(b[0] + cap, 2)

    # Link anything within MIN_CUTBACK, or push it out to a deliberate cut.
    for i in range(len(broll) - 1):
        gap = broll[i + 1][0] - broll[i][1]
        if broll[i][1] > broll[i + 1][0]:
            broll[i][1] = round(broll[i + 1][0], 2)
        elif 0 < gap < MIN_CUTBACK:
            room = (anim_len(broll[i][2][5:]) or 0) - TAIL
            if broll[i][1] - broll[i][0] + gap <= room:
                broll[i][1] = round(broll[i + 1][0], 2)
            else:
                broll[i][1] = round(broll[i + 1][0] - 1.3, 2)

    broll = [b for b in broll if b[1] - b[0] >= 1.5]

    # THE HOOK MONTAGE, appended after the filters above on purpose: each shot
    # is well under the 1.5s minimum those filters enforce, and they are meant
    # to be a fast run of cuts rather than a scene.
    m = getattr(plan, "MONTAGE", None)
    if m:
        a = cues.cue(*m["from"])
        b = cues.cue(*m["to"])
        if a is None or b is None:
            problems.append("montage: a window cue did not resolve")
        else:
            b -= m.get("gap", 0.0)
            n = len(m["shots"])
            # EACH SHOT GETS ITS OWN LENGTH, not an equal share of the window.
            # Dividing evenly asks a 1.7s clip to fill a 2.38s slot, and what
            # fills the difference is a frozen last frame -- which is what the
            # graphics gate reported as "tzhand.mov is 1.70s but has to reach
            # 2.38s" on three of four teasers. They pack back to back and END on
            # the window's close, so the montage still hands off exactly where
            # the next thing starts and any slack stays on camera at the front.
            lens = [plan.DUR[sid] for sid in m["shots"]]
            total = sum(lens)
            if total > (b - a) + 0.01:
                problems.append(f"montage: {n} shots need {total:.2f}s "
                                f"but the window is {b-a:.2f}s")
            t0 = b - total
            for i, sid in enumerate(m["shots"]):
                broll.append([round(t0, 2), round(t0 + lens[i], 2), f"ANIM:{sid}", 0, None,
                              f"hook tease {i+1}/{n}"])
                t0 += lens[i]
            broll.sort()

    # INDIVIDUALLY CUED SHORT SHOTS. The montage is one contiguous window; this
    # is the same thing for shots that belong on their OWN line, each landing
    # where a particular clause is spoken. They are appended here, after the
    # filters, for the montage's reason: a 1.9s shot cannot survive the scene
    # path at all - the cap takes the TAIL margin off its declared length and
    # the 1.5s minimum then deletes what is left, silently. Two hook shots
    # disappeared that way and the placement report simply did not mention them.
    for clip, phrase, sid, dur in getattr(plan, "SHOTS", []):
        t = cues.cue(clip, phrase)
        if t is None:
            problems.append(f"shot {sid}: cue not found: {phrase[:50]}")
            continue
        broll.append([round(t, 2), round(t + dur, 2), f"ANIM:{sid}", 0, None,
                      f'{sid} <- "{phrase[:40]}"'])
    if getattr(plan, "SHOTS", None):
        broll.sort()

    # ── overlays -> overlays.json ───────────────────────────────────────
    if overlays_only:
        # SCENE SPANS FROM THE DELIVERED CUT, NOT FROM broll.json. broll.json
        # is written on the clock BEFORE add_broll, which drops camera slivers
        # and shortens the film by ~0.6s; the overlay cues below resolve on the
        # clock AFTER it. Mixing the two reported two section cards "inside"
        # scenes they clear (lessons 267 says this; the first version of this
        # flag read broll.json anyway).
        runs, t, cur = [], 0.0, None
        for pc in json.load(open(f"{E}/work/pieces.json")):
            d = (pc["b"] - pc["a"]) / (pc.get("speed", 1.0) or 1.0)
            f = pc.get("vfile")
            name = os.path.basename(f)[:-4] if f else None
            if cur and name != cur[2][5:]:
                runs.append(cur); cur = None
            if name:
                cur = [t, t + d, f"ANIM:{name}"] if not cur else [cur[0], t + d, cur[2]]
            t += d
        if cur:
            runs.append(cur)
        broll = [[round(a, 2), round(b, 2), n, 0, None, "span in the delivered cut"]
                 for a, b, n in runs] or broll
    overlays = []
    for clip, phrase, name, delay in plan.OVERLAYS:
        t = cues.cue(clip, phrase)
        if t is None:
            problems.append(f"overlay {name}: cue not found: {phrase[:50]}")
            continue
        # ON THE FRAME GRID. A start like 105.85s is half a frame at 50fps, and
        # the matted cut-out laid over a behind-the presenter graphic then lands one frame
        # off the picture under it: a double edge on every movement.
        t = round(round((t + delay) * FPS) / FPS, 2)
        d = overlay_dur(name)
        # An overlay must sit over the presenter's FACE, never over a screen recording
        # that already carries a graphic. Sample the span, not just its head:
        # the auto-framing camera and the Screen Studio cuts both move.
        n = max(2, int(d / 0.5))
        off = sum(1 for k in range(n) if not camera_at(t + d * k / (n - 1))[0])
        # CHROME IS THE ONE EXEMPTION, and it is a named list, never a guess.
        # Every add-on must sit over the presenter's FACE, because a card on top of a screen
        # share is double-reading (lessons 33, 88). An element that is ABOUT the
        # edit rather than content in it - a note saying the pauses were
        # trimmed - belongs precisely where the edit shows, which is over the
        # screen recording. Naming them in plan.CHROME keeps that a decision
        # rather than a hole in the rule.
        if name in getattr(plan, "CHROME", set()):
            pass
        elif off / n > 0.40:
            ok, c, src = camera_at(t)
            problems.append(
                f"overlay {name} at {cues.mmss(t)} is {off}/{n} samples OFF camera "
                f"(clip {c}, source {src:.1f}s) - it would land on a screen recording")
        # A scene replaces the picture, so an overlay inside one is invisible.
        for a, b, s, *_ in broll:
            if t < b and a < t + d:
                problems.append(
                    f"overlay {name} at {cues.mmss(t)} is inside scene {s[5:]} "
                    f"[{cues.mmss(a)}-{cues.mmss(b)}]")
        overlays.append({"id": name, "t": t, "dur": d})

    # THE DECLARED LENGTH MUST MATCH THE RENDERED ONE.
    #
    # OVERLAY_DUR here and durationInFrames in Root.tsx are two copies of the
    # same number, and they silently disagreed: recap was composited for 31s
    # against a 15s .mov, so the last three of its five word-locked rows could
    # never appear. Same species as lessons 122 - a constant duplicated across
    # two files needs a guard, not care.
    for o in overlays:
        m = f"{ANIM}/{o['id']}.mov"
        if not os.path.exists(m):
            continue
        got = subprocess.run(
            ["ffprobe", "-v", "error", "-show_entries", "format=duration",
             "-of", "csv=p=0", m], capture_output=True, text=True).stdout.strip()
        if got and abs(float(got) - o["dur"]) > 0.08:
            problems.append(
                f"overlay {o['id']}: plan says {o['dur']}s but {o['id']}.mov is "
                f"{float(got):.2f}s - Root.tsx and place.py disagree")

    overlays.sort(key=lambda o: o["t"])
    for i, x in enumerate(overlays):
        for y in overlays[i + 1:]:
            if y["t"] >= x["t"] + x["dur"]:
                break
            if region_of(x["id"]) == region_of(y["id"]):
                problems.append(
                    f"two overlays in the {region_of(x['id'])} region at once: "
                    f"{x['id']} [{cues.mmss(x['t'])}] and {y['id']} [{cues.mmss(y['t'])}]")

    # ── report ──────────────────────────────────────────────────────────
    print(f"runtime {cues.mmss(cues.runtime())}\n")
    print(f"{len(broll)} scene(s):")
    for a, b, s, *rest in broll:
        print(f"  {cues.mmss(a)} -> {cues.mmss(b)}  ({b-a:5.2f}s)  {rest[-1]}")
    print(f"\n{len(overlays)} overlay(s):")
    for o in overlays:
        ok, c, src = camera_at(o["t"])
        print(f"  {cues.mmss(o['t'])}  {o['id']:<14} {o['dur']:4.1f}s  "
              f"clip {c:<2} {'camera' if ok else 'SCREEN':<6} {region_of(o['id'])}")

    if problems:
        print(f"\n{len(problems)} PROBLEM(S), nothing written:")
        for p in problems:
            print("  " + p)
        sys.exit(1)

    if check:
        print("\n--check: nothing written")
        return

    if overlays_only:
        print("--overlays-only: broll.json left untouched")
    else:
        json.dump(broll, open(f"{E}/broll.json", "w"), indent=1)
    json.dump(overlays, open(f"{E}/overlays.json", "w"), indent=1)
    # render_remotion.py derives opaque-vs-alpha from broll.json; anims.json is
    # how the alpha overlays get into its render set.
    json.dump([{"name": o["id"]} for o in overlays],
              open(f"{E}/anims.json", "w"), indent=1)
    print("\nwrote " + ("" if overlays_only else "broll.json, ") + "overlays.json, anims.json")


if __name__ == "__main__":
    main()
