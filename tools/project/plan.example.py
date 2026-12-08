#!/usr/bin/env python3
"""A WORKED PLAN, small enough to read in one sitting.

This is the content file for an imaginary 8 minute video, "Three Ways To Back
Up A Database". It exists to show the SHAPE of a plan, not to be copied: your
own will have different sections, different cues and more of them.

CONTENT ONLY. Nothing here renders anything. The resolver is cues.py, the
writer is place.py, the beat engine is rebeat.py. This file is the script,
expressed as data.

THE ONE RULE THAT MATTERS HERE: every graphic is cued to a PHRASE the presenter
actually says, never to a timecode. A timecode moves the moment you re-cut; a
phrase does not. `place.py` re-resolves each cue against the current cut on
every build, so a graphic that drifted is a bug you can see in the log rather
than one the viewer finds.

Run it the way the pipeline does:

    EDIT_ROOT=/path/to/project python3 plan.py
"""

# ── THE SPINE ────────────────────────────────────────────────────────────
# Which source clips make up the body of the film, in order. Numbers are the
# clip files in $EDIT_ROOT/raw/clips/<n>.mp4.
SPINE = [1, 2, 3]

# ── SECTIONS ─────────────────────────────────────────────────────────────
# One card per section, cued to the first words of that section. The title is
# what appears on the card; keep them short, they are set large.
SECTION_TITLES = {
    "sec1": "WHY BACKUPS FAIL",
    "sec2": "THE THREE METHODS",
    "sec3": "RESTORING IT",
}

# ── FULL-FRAME SCENES ────────────────────────────────────────────────────
# A scene REPLACES the picture for its whole slot, so it belongs where the
# presenter is talking to camera, never over a screen recording the presenter is
# narrating: covering the thing being described is the single most common
# mistake this format makes.
#
#   cue    the phrase it opens on, as spoken
#   dur    seconds. Give the animation room; a scene that lands and leaves
#          before it is read is worse than no scene.
#   beats  phrases inside the scene that drive its internal steps
SCENES = [
    {"id": "threeways", "cue": "there are three ways to do this", "dur": 9.5,
     "beats": ["a full dump", "an incremental copy", "a live replica"]},
    {"id": "costs", "cue": "and they cost very different amounts", "dur": 7.0,
     "beats": ["pennies", "a few dollars", "real money"]},
]

# ── ADD-ONS ──────────────────────────────────────────────────────────────
# An add-on sits BESIDE the presenter rather than replacing the frame, so it is
# what you reach for when the presenter is on camera and you want to stress one phrase.
# Keep them under ~5 seconds.
OVERLAYS = [
    {"id": "nocode", "cue": "without writing a single line", "dur": 3.4},
    {"id": "thirtysec", "cue": "in about thirty seconds", "dur": 3.0},
]

# ── CUTAWAYS ─────────────────────────────────────────────────────────────
# Real screen footage, cued to the line it illustrates.
#
#   (cue_clip, phrase, lead, dur, src_clip, src_offset, note)
#
# `note` is not decoration. Write what is ON SCREEN at that offset, not what
# the shot is for: a note reading "15.0: the confirm dialog" under a cue of
# "you pick the database" is a contradiction you can catch in the diff, and
# swapped offsets are otherwise invisible until someone re-watches the film.
FOOTAGE = [
    (1, "you pick the database", 0.3, 4.2, 2, 12.0,
     "12.0: the database list, cursor moving to the second row"),
    (1, "and it starts copying", 0.2, 5.0, 2, 31.5,
     "31.5: the progress bar at about 20 percent, byte count climbing"),
]

# ── PACING ───────────────────────────────────────────────────────────────
# Seconds of silence allowed between sentences before the cut closes it.
# PIN THIS IN THE PROJECT, never pass it from a shell: a value typed into one
# terminal and written down nowhere rebuilds differently next week and the
# only symptom is a runtime that moved.
PAUSE_CAP = 0.25
