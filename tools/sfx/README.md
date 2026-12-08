# Sound palette

**This folder ships empty.** Sound effects are licensed, so none are included
here. Put your own in `$EDIT_ROOT/sfx/` and the pipeline will use them.

## What the pipeline looks for

`make_sfx.py` reads `$EDIT_ROOT/sfx/*.wav` and places cues against the cut. It
expects at most a handful of files, named by role:

| file | role |
|---|---|
| `camera1.wav` | hook shots, section cards, callouts |
| `camera2.wav` | secondary marks, roadmap pins |
| `callout.wav` | an overlay arriving beside the speaker |
| `key.wav` | a keystroke or a small UI tick |

Trim each one to its transient and normalise it before use. A sound with
50ms of silence in front lands late, and late is worse than absent.

## Two is usually enough

Rotating many variants across a fast sequence reads as unstable rather than
varied, and giving one card a different sound reads as a mistake rather than
as emphasis. Pick one or two and let repetition do the work.

## Where to get them

Any library you have a licence for: Epidemic Sound, Artlist, Musicbed,
Uppbeat, or a one-off pack you bought. If one of them has an MCP connected,
the skill can search and pull directly. Public-domain and CC0 sources work
too, but check the licence covers monetised video.
