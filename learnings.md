# Learnings

Every correction the user gives goes here, as a dated rule, **before** the fix
is applied. This file starts empty on purpose: it fills up with one channel's
taste, and that is the point.

The skill reads this file at the start of every run, before the first cut.

## Why write it down rather than just fix it

A correction that is only applied is a correction you will be given again. A
correction that is written here is one the skill reads before it starts. The
test of an entry is whether it would stop the mistake on a video nobody has
filmed yet: if it only describes what went wrong once, it is a note, not a
rule.

## Format

One entry per correction. Newest at the bottom, so the file reads as history.

    ## YYYY-MM-DD  A short title in plain words

    **What happened:** the mistake, concretely, with the timestamp or the file
    it appeared in.

    **The rule:** what to do instead, written so it applies to the next video
    and not just this one.

    **How to check:** the command, the gate or the thing to look at that
    catches it before the user sees it. Leave this out only when there is
    genuinely no way to check it mechanically.

## An example of the shape

This one is filled in so the format is unambiguous. Delete it once there are
real entries.

    ## 2026-01-15  Captions covered the thing being demonstrated

    **What happened:** at 4:12 the word-synced captions sat over the middle of
    a screen recording, hiding the dialog being described.

    **The rule:** captions go over the speaker, never over a screen recording
    that is being narrated. When the picture is a screen capture, captions are
    suppressed for that span.

    **How to check:** `verify_frames.py` reports caption spans that overlap a
    screen-capture piece. Run it before every preview.

## Entries

<!-- new entries below this line -->
