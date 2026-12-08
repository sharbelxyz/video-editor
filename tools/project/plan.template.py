#!/usr/bin/env python3
"""THE ONE FILE THAT IS GENUINELY THIS VIDEO'S. Copy to plan.py and rewrite.

CONTENT ONLY. The resolver is cues.py, the writer is place.py, the beat engine
is rebeat.py - none of those change per video. Everything here is the script.

Read plan.example.py beside this for a real, shipped version (12 sections,
13 scenes, 34 overlays). Do not copy the example: its cue phrases belong to
another video and will resolve to the wrong words or, worse, to plausible ones.

Two kinds of graphic, and the difference decides everything downstream:

  SCENES   opaque, full frame, they REPLACE the picture. Written to broll.json
           as ANIM:<id>; render_remotion.py encodes them WITHOUT alpha and the
           live camera bubble is drawn into them. Use only where the idea
           genuinely replaces the speaker.
  OVERLAYS transparent, composited OVER the picture. Written to overlays.json.
           These may only sit where the picture is the presenter's FACE (camera_spans.json),
           never over a screen recording that already carries a graphic.
           This is the default: "add-on, not full screen" is a standing note.

A cue is a phrase the presenter SAYS, normalised the same way the transcript is. Anchor to
something unique - a three-or-four word run that appears once in that clip. If
it resolves in the wrong place, cues.find_source takes an `after=` to disambiguate.
"""

# ── SCENES ────────────────────────────────────────────────────────────
# (clip, cue phrase, animation id, slot seconds)
# The slot is capped to the animation's real length by place.py, so an
# over-long slot is safe and an over-short one truncates the animation.
SCENES = [
    # (1, "here is the best way for me to explain", "mechanism", 12.0),
]

# ── OVERLAYS ──────────────────────────────────────────────────────────
# (clip, cue phrase, overlay id, delay seconds)
# Delay is from the cue to the overlay appearing; negative lands it early.
OVERLAYS = [
    # (1, "and the crazy part is almost none", "proofshot", 0.20),
]

# ── OVERLAY ELEMENT BEATS ─────────────────────────────────────────────
# Any overlay whose rows arrive one at a time. rebeat.py measures where each
# word actually lands in the DELIVERED cut and writes the beats into
# remotion/src/animkeys.json, so a row can never appear before the presenter says it.
#
# It also warns when a beat falls past the end of the slot - which is how a
# five-row recap was found to span 28.7s against a 15s composition, with three
# rows that could never have appeared.
OVERLAY_SPOKEN = {
    # "threethings": {
    #     "clip": 9,
    #     "after": "the answer is when three things are true",
    #     "words": ["the output is high volume",
    #               "you will not need the detail again",
    #               "and the session is going to continue"],
    # },
}

# ── SCENE ELEMENT BEATS ───────────────────────────────────────────────
# Same idea for full-frame scenes. `keys` names each element when the scene
# takes a dict of beats rather than a list.
SPOKEN = {
    # "mechanism": {"clip": 1, "keys": ["axis", "one", "two"],
    #               "after": "these models have no memory",
    #               "words": ["your first message costs what you typed",
    #                         "your second costs what you typed",
    #                         "by message twenty"]},
}

# ── SLOT LENGTHS ──────────────────────────────────────────────────────
# id -> seconds. MUST match durationInFrames in remotion/src/Root.tsx: place.py
# fails the build when a plan duration and its rendered .mov disagree, because
# an overlay composited for longer than its .mov exists simply stops.
DUR = {
    # "mechanism": 12.0, "proofshot": 6.0,
}

# ── INDIVIDUALLY CUED SHORT SHOTS ─────────────────────────────────────
# (clip, cue phrase, shot id, seconds). For a shot that belongs on its OWN
# line rather than inside the montage - every promise in the hook wants a
# picture. These bypass the scene path deliberately: at under ~2s the cap and
# the 1.5s minimum delete a scene without saying so.
SHOTS = []

# ── HOOK MONTAGE ──────────────────────────────────────────────────────
# Shots teased in the hook and played in full later. TEASE caps the hook
# appearance; UNTIL/STARTAT trim a shot to the part that earns its place.
EXTRA = {}
TEASE = {}
UNTIL = {}
STARTAT = {}

# ── CHROME ────────────────────────────────────────────────────────────
# Overlays that are ABOUT the edit rather than content in it, and are therefore
# the ONLY ones allowed to sit over a screen recording - an apology for a
# recording fault has to sit on the fault. Everything else must be over the presenter's
# face (lessons 33, 88). Keep this list tiny and deliberate.
CHROME: set = set()


# ── FOOTAGE CUTAWAYS ──────────────────────────────────────────────────
# EVERY CUTAWAY IS FRAMED. A screen recording dropped in at full frame
# REPLACES the presenter, and that note has come back on three videos. Each row is cut
# into remotion/public/hook/ and composited inside the branded HookShot frame
# with the live camera beside it.
#
# Read every `src` off a contact sheet of its own clip and check it against the
# line it sits under. Two cutaways of the same clip must not share source
# range, or the same seconds of UI play twice.
#
# (id, tl_from, tl_to, clip, src, LABEL, crop or None, note)
_B: list = [
    # ("bthing", 61.6, 66.4, 6, 0.5, "What it does", None, "GREEN"),
]

# Panels drawn INSIDE another composition (a roadmap, a split) rather than by
# HookShot: (id, clip, src, dur, output width, label).
_AG: list = []

BSHOTS = (
    [{"id": i, "clip": c, "from": s, "to": round(s + (b - a) + 0.30, 2),
      "label": lab, "w": 2560, **({"crop": cr} if cr else {})}
     for i, a, b, c, s, lab, cr, _n in _B]
    + [{"id": i, "clip": c, "from": s, "to": round(s + d + 0.30, 2),
        "label": lab, "w": w} for i, c, s, d, w, lab in _AG]
)

FOOTAGE = [(a, b, f"ANIM:{i}", 0, None, f"{lab} - {n}")
           for i, a, b, _c, _s, lab, _cr, n in _B]
