# Brand guidelines

    STATUS: PLACEHOLDER

**This file is a placeholder. The skill will not edit a video while that line
says PLACEHOLDER.** Run the setup in `SETUP.md` and these values get replaced
with the user's own. Change the line to `STATUS: CONFIGURED` when they are.

Everything below is a neutral default chosen to be inoffensive and legible, not
to be anyone's brand. It exists so the pipeline renders out of the box while
you are still testing it.

## Palette

One ground, one raised surface, one accent in three strengths, one paper. That
shape matters more than the values: a system with two accents has no accent.

| role | hex | used for |
|---|---|---|
| ink | `#0E0E10` | the ground behind everything |
| surface | `#1A1A1F` | raised plates, cards, panels |
| surface-2 | `#24242B` | a plate on a plate, rarely |
| accent | `#3B82F6` | fills: bars, chips, the live pin |
| accent deep | `#1D4ED8` | the shadowed side of a fill |
| accent lit | `#60A5FA` | small text and hairlines in the accent |
| paper | `#FAFAFA` | type on dark |
| mute | `#9A9AA2` | secondary type, labels |

**Why the accent has three strengths.** A mid accent on a near-black ground
does not carry as small text: it reads as dark grey and the viewer stops
reading it. Fill shapes with `accent`, draw type and hairlines under about
24px in `accent lit`. If you only take one thing from this file, take that.

**There is no separate warning colour.** The accent is already the one colour
in the system, so adding amber or red for a danger state introduces a second
accent and the system stops meaning anything. Invert instead: a field of the
accent with paper type on it.

## Type

| role | face | weight | tracking |
|---|---|---|---|
| headline | Inter | 900 | -0.028em |
| body / labels | Inter | 400 to 600 | -0.006em |
| eyebrow | Inter | 900, uppercase | +0.16em |

Inter is the default because it is free, open-licensed (SIL OFL) and installed
or fetchable nearly everywhere, so a fresh clone renders without hunting for a
font file. Replace it with the channel's real face at setup.

Headlines are set tight and large. Uppercase for eyebrows and section labels
only, never for body copy.

## Captions

- Plain white (`#FAFAFA`), one highlight colour for the stressed word.
- Highlight: `#FFD60A`.
- Two to five words on screen at a time, word-synced to the audio.
- No box, no outline, no drop shadow. A soft dark scrim behind the text only if
  the footage under it is bright enough to lose the type.
- Captions sit over the speaker, never over a screen recording being narrated:
  covering the thing being described is the most common mistake in this format.

## Motion

Calm. The house setting is that motion explains, it does not perform.

- Things arrive, settle once, and stop. No looping idle animation.
- A camera move never overshoots. A pin landing may overshoot exactly once.
- Default transition is a cut. Reach for a move only when it carries meaning.
- Nothing crosses the frame faster than the eye can follow it.
- A graphic holds long enough to be read twice at a comfortable pace. If it
  cannot, it has too much on it.

## Logos and third-party marks

This repository ships no logos. When a video names a product and its mark
should appear, fetch it at render time from the vendor's own press or brand
page and cache it in the project folder, not in this repository. Someone
else's trademark is theirs, and a skill that redistributes a folder of them
hands every user the same licensing problem.

## Music and sound effects

This repository ships no audio. Point the pipeline at the user's own licensed
library (Epidemic Sound, Artlist, Musicbed, Uppbeat and others all work) and
put the files in the project's `sfx/` and `music/` folders. See
`tools/sfx/README.md` for what the pipeline expects to find.
