# Stage detail and config shapes

All tools read `EDIT_ROOT` from the environment and fail loudly without it.

## Layout

```
$EDIT_ROOT/
  raw/<one folder of clips>/1.mp4 2.MP4 ...   clips numbered; extension may vary
  work/                                       intermediates, safe to delete
  out/                                        deliverables
  kills.json broll.json graphics.json         per-video decisions
  scenes.json channels.json redact.json
  terms.json checks.json
```

Clips must be numbered. The numbers are the running order.

**Nothing in the engine may name a clip number.** Anything a video knows about
itself lives in these files. Eight bugs in one session came from the previous
video's constants surviving inside a tool.

## Stages

| stage | tool | notes |
|---|---|---|
| channels | `channels.py` | **first, before anything reads audio.** Both cutters REFUSE to run without channels.json rather than assuming dual-mono |
| camera | `detect_camera_only.py` | camera-only spans INSIDE screen recordings -> `camera_spans.json`. Overlays and captions key off this, not off clip resolution |
| anims | `render_remotion.py` | every composition the project references; opaque vs alpha is derived from broll.json, never listed |
| seed | `seed_pieces.py` | **before recut.** One continuous span per clip, clamped to the VIDEO stream duration. Nothing else writes the first piece table |
| channels | `channels.py` | **first.** Measures per-channel level -> `channels.json` |
| transcribe | `transcribe.sh` | word-level JSON per clip into `work/transcript/` |
| speech map | `speechmap.py` | measured regions -> `work/speechmap.json` |
| recut | `recut.py` | kills, then VAD. Reads `kills.json` |
| b-roll | `add_broll.py` | cutaways and animations. Reads `broll.json`; writes `vo`. Emits fragments down to 2 frames and absorbs camera slivers under `MIN_CUTBACK` |
| scenes | `render_scenes.py` | full-frame scenes. Reads `broll.json` + `scenes.json` |
| overlays | `render_overlays.py` `render_callouts.py` `render_panels.py` | reads `graphics.json` |
| kills | `make_kills.py` | resolves phrase-anchored `kills_spec.json` into `kills.json` in source seconds; refuses to write on any unresolved anchor or overlapping kill |
| beats | `make_beats.py` | resolves panel and scene beats onto the TIMELINE clock, not the source clock |
| overlay audit | `check_overlays.py` | flags overlays landing on a frame that already carries a graphic |
| graphics map | `timeline.py` | resolves positions from spoken phrases; **fails on an unresolved anchor or an overlap** |
| pieces | `render_pieces.py` | one master format, channel fold, A/V lock, `-ss vo` into animations |
| audio | `assemble.py audio` | voice chain -> `work/master.wav`, -14 LUFS |
| captions | `make_captions.py` | SRT + chapters. Reads `terms.json`, titles from the cards |
| project | `make_fcpxml.py` | Final Cut, references originals, retimes as timeMaps |
| master | `finalize.py` | burns only where needed, concatenates and muxes in one stream copy |

Run `check_space.py` after ~20 pieces and before committing to the full 4K render.

### The five gates. Never hand over a build that has not passed all five.

| gate | catches |
|---|---|
| `verify_master.py` | channel balance, duplicated audio, silences, adjacent repeats, clipped fragments |
| `verify_graphics.py` | animation restarts, scenes running backwards, a graphic that never appeared, an overlay high enough to cover a face, **and a rendered piece that ignored its `vo`** |
| `verify_cut.py` | a phrase clipped at a cut, a spoken slate surviving |
| `verify_frames.py` | A/V drift, a segment short of frames, black frames, frozen video |
| `verify_safe_zone.py` | an overlay painting the head region; scene content hidden behind the bubble |

`contact_sheet.py` lays the film out as frame grids so it can be looked at.

**A gate must be proven against known-bad input before it is trusted.** The
graphics gate passed a master in which every animation restarted, because it was
validating `pieces.json` rather than the frames.

## Master format

Pick from the footage, do not assume. Here: camera 4K/25 and screen 3472x2160/60,
mastered at **3840x2160 / 50fps**. `render_pieces.py` branches on each clip's
**measured** width; screen recordings scale to fill width and centre-crop.

## Config shapes

`kills.json` - `[[clip, from, to, "reason"], ...]` in **source** seconds. Boundaries
snap to a measured quiet instant, so approximate values are fine.

`channels.json` - `{"1": "right", "2": "both"}`. Written by `channels.py`. Cameras
frequently record the mic to one channel only.

`broll.json` - `[[tl_from, tl_to, source, va, crop, "note"]]` in **timeline**
seconds. `source` is a clip number or `"ANIM:<scene>"`.

`scenes.json` - `{"<scene>": {"beats": [...]}}`, offsets inside the slot at which
each element lands, measured from the cut's own word timings.

`graphics.json` - five blocks:

```json
{"cards":  {"sec0": {"kicker": "The problem", "title": "TWO|LINES",
                     "railTotal": 7, "railIndex": 0, "dur": 4.3, "mode": "warn"}},
 "section_cards": [["sec0", 3, "phrase or null", 0.15]],
 "callouts":      [["co1", 3, "anchor", "display text", "accent words", 5.4]],
 "panels": {"p1": {"eyebrow": "...", "rows": [...], "beats": [...], "dur": 18.1}},
 "panel_marks":   [["p1", 3, "anchor", -0.30]]}
```

`redact.json` - `[{"clip": 10, "from": 95.5, "to": 119.8, "file": "work/blur/x.mov"}]`.
Validated before rendering starts, not at piece 270.

`keeps.json` - `[[clip, from, to, "reason"]]` in **source** seconds. Spans that
survive both a kill boundary snapping into them and the dead-air pass. Subtract
the keep from the removable run; discarding the whole run restores real silence.

`terms.json` - `{"cloud code": "Claude Code"}`. Whisper mangles product names and
which names appear changes every video.

`checks.json` - `{"must_keep": [...], "must_go": [...]}` for `verify_cut.py`.
Write phrases in the form least likely to be mangled by a 20-minute whisper
pass: no contractions, and no leading unstressed article - "the" is dropped over
a long file and present in a 6s excerpt of the same audio (lessons 31).

`camera_spans.json` - `{"2": [[a, b], ...]}` in source seconds, written by
`detect_camera_only.py`. Where the picture is the presenter's FACE, including
camera-only stretches inside a screen recording.

`anim_beats.json` - `{"name": [offsets]}` or `{"name": {"beats": [...],
"role": "tick"}}`, seconds from that animation's own slot start. One sound cue
per item that lands. An animation whose items arrive faster than ~0.35s needs
the lighter `tick` role or the shutter's minimum gap eats most of them
(lessons 115).

`music.json` - `[{"file","t","in","dur","gain","fade_in","fade_out"}]`, licensed
tracks from `$EDIT_ROOT/music/`. **`gain` must be CALIBRATED per video, never
copied**: measure the raw track's RMS and the mastered voice's RMS, then
`gain = voiceRMS - 12 - trackRMS` for a bed 12 dB under the voice. A carried-over
-21 put one bed 24 dB down and the duck buried it completely (lessons 134).

`brief.json` - `{"sections": [...]}` from the Notion page, so `derive_sections.py`
can reconcile the spoken slates against the script. Both agreeing is the real
confirmation the structure is right.

## Audio chain

`highpass=75, adeclip, -2.2dB at 210Hz, +1.6dB at 3.2kHz, deesser, compressor
(-19dB, 2.8:1), limiter, loudnorm to -14 LUFS / -1 dBTP`. `adeclip` matters:
camera clips often peak at 0.0 dBFS.

## Fast review loop

```sh
~/.video-edit-venv/bin/python tools/make_proxies.py   # once, ~1 GB
~/.video-edit-venv/bin/python tools/preview.py        # ~1 min per round
```

Preview and master share the piece table, so a timestamp in one maps to the other.
**But they cut pieces through separate code**, so every cutting fix must be applied
to both `preview.py` and `render_pieces.py`, and verified in both. The face bubble
on full-frame animations lives in both as `_bubble_filter`, sized as a fraction of
frame width so the two frames agree.

## Tools not covered elsewhere

Written across the "Stop Prompting AI Agents" edit. Each exists because a stage
named a file that did not exist, or because a decision was being made by hand
every round.

    fetch_footage.py     pulls the Drive folder (or a local path) into raw/ and
                         PROBES what arrived - a half-finished download is
                         indistinguishable from a good one until something
                         decodes it
    redact_panel.py      THE DEFAULT REDACTION. Covers the PANEL a sensitive
                         string lives in, found by its full-height divider, and
                         runs every clip CONCURRENTLY. Read lessons 217, 221 and
                         222 before changing its bounds
    verify_panel_cover.py  its gate, and not optional: proves coverage by
                         MEASURING DETAIL LOSS inside the panel rather than by
                         trying to read what is there, and decides "camera take,
                         no screen" by looking rather than assuming
    redact_tracked_TEMPLATE.py  LAST RESORT, not the default. A TRACKED redaction for something that MOVES
                         with a Screen Studio zoom. Copy it in, point it at a
                         crop of the string, and read lessons 213 FIRST
    verify_redaction.py  the gate for the above, and it is not optional: it
                         caught four separate wrong answers that each looked
                         finished, including a "blur" that was only 92% opaque
                         because a piped gray mask arrives tagged limited-range
    make_redact_proxies.py  proxy-sized copies of every redacted render, which
                         preview.py REQUIRES and deliberately refuses to fall
                         back from (lessons 25, 90, 159)
    check_wiring.py      proves every graphic is the KIND it was designed as:
                         opaque scenes have marks across the frame, alpha
                         add-ons are not full-frame (lessons 173, 186)
    calibrate_music.py   sets music.json's gain from THIS video's own voice.
                         A gain copied from the docs put one bed 24 dB under
                         and the note back was "there is no hook music"
                         (lessons 134)
    run_gates.py         the four verification gates as one job; see SKILL.md
    compare_builds.py    proves the 4K master is the film the preview was
                         approved as. Run on EVERY master
    fit_overlays.py      computes the smallest `delay` change that puts each
                         card and callout wholly over camera, instead of nudging
                         numbers until timeline.py stops failing
    face_floor.py        measures how low the presenter's head reaches, per
                         shot, so a graphic's safe line is a measurement rather
                         than the guess that put text across the presenter's face twice
    vad.py               voice activity, the measured basis for speechmap
    make_anims.py        renders the Remotion compositions listed in anims.json
    make_music.py        lays the licensed bed under the cut, with its own
                         sidechain duck (longer release than the effects duck,
                         so it breathes back in rather than pumping)
    make_roadmap.py      the blurred-roadmap section opener
    render_fullscreen.py the earlier, pre-Remotion full-frame renderer; kept
                         because two videos reference its scenes
    blur_region_TEMPLATE.py  starting point for a tracked blur; copy per video

## Two config files that had no entry

    sections.json      written by derive_sections.py: the section list, each
                       {name, clip, phrase, t} resolved from the spoken slates
                       ("here let's put the manual agent trap") cross-checked
                       against the Notion brief's headings. graphics.json's
                       section_cards are placed against these. Derived, not
                       hand-written, but check it: on the reference video 10/10
                       agreed across both sources, and the misses on an earlier
                       one were beats retitled on the day.

    anim_keys.json     per-animation key moments in SECONDS INTO THE ANIMATION,
                       {"template": [2.06, 5.42, ...]}. make_sfx.py reads these
                       to fire a cue on a real visual event rather than on a
                       guessed interval; anim_beats.json is the same idea for
                       where elements LAND, used when rendering. A cue placed
                       without one of these drifts out of step within two items
                       and reads as lag.
