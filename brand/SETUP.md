# First-run setup

Run this with the user the first time the skill is used, before any editing.
It takes about two minutes and it is the difference between the pipeline
rendering in their look and rendering in a stranger's.

## How to run it

Ask the four questions below **in one message, numbered**, with your
recommended default beside each. Do not ask them one at a time and do not
start editing while waiting: a user who answers nothing should still get a
sensible configured file rather than a blocked skill.

Then rewrite `brand-guidelines.md` from the answers and set the status line to
`STATUS: CONFIGURED`.

## The four questions

**1. What is your website or channel URL?**

This is the one that does real work, so ask it first. Fetch the page and
measure rather than guess:

- Pull the computed `font-family` for headings and for body text.
- Pull the background, the text colour and the one colour used for links,
  buttons and highlights. That last one is almost always the accent.
- If they give a YouTube channel instead, the banner and avatar are public
  images; k-means over the banner gives the palette in proportion, and the
  largest cluster is nearly always the ground.

Write what you measured and where it came from, so the next person reading the
file can check it. If nothing is fetchable, say so and keep the defaults
rather than inventing a palette.

**2. Two or three videos whose editing you like.**

Not for copying. For calibration, and specifically for three numbers you
otherwise have to guess:

- How long a shot sits before it cuts, which sets the pacing.
- How often a graphic appears, which sets the density. Counting graphics per
  minute in a reference is more useful than any adjective.
- Whether captions are always on, on for emphasis, or absent.

Watch a minute of each, write those three numbers into the Motion section, and
name the references so the choice can be revisited.

**3. Which editor do you use?**

Premiere Pro, Final Cut Pro, DaVinci Resolve or CapCut. This decides the
hand-off:

| editor | hand-off |
|---|---|
| Final Cut Pro | FCPXML, via `tools/make_fcpxml.py` |
| Premiere Pro | EDL plus the rendered graphics as files |
| DaVinci Resolve | EDL, or FCPXML which Resolve imports |
| CapCut | the rendered master plus separate graphic files |

Record the answer. A user who edits in CapCut has no use for an FCPXML and
should not be handed one.

**4. Which formats do you post?**

Long-form 16:9, shorts and reels 9:16, square 1:1, or a combination. This
decides what gets rendered and, more importantly, where the safe areas are:
a graphic composed for 16:9 loses its edges in a 9:16 crop, so a channel that
posts both needs its graphics composed for the narrower one.

## Writing the file

Replace the whole of `brand-guidelines.md`, keeping its headings, with the
measured values. Keep the explanations: the reason the accent needs a lit
variant for small text is true of every palette, not just the default one.

Then set the first line to:

    STATUS: CONFIGURED

Say in one line what you measured and what you defaulted, so the user can
correct you straight away rather than after the first render.
