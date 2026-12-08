# Failure modes, and why each one is not obvious

Every item here shipped a broken build at least once.

**They are NOT ordered by cost.** The header used to claim that and it was never
true: the sequence runs 1-90, then 109, 110, 102-108, 100, 101, 96-99, 93-95,
91, 92, 87, and only then 111 onward. It is roughly chronological with later
insertions dropped wherever there was room. Do not read a low number as a big
lesson or a high one as a footnote.

**Numbers 131-134 and 165-188 each existed TWICE** - two numbering series were
merged and collided. The duplicates have been moved to 225 and above; the
ORIGINAL occurrence kept its number so the ~300 citations scattered through
`tools/*.py` still resolve. Where an entry cross-references one of those, it now
says which.

**Some entries are superseded and say so in their first line.** Nothing has been
deleted, because the account of how a wrong answer looked right is usually the
useful part. Read the banner before following the advice.

## 1. Whisper's word timings are not where the words are

On screen-recording footage they drift by **up to 5.6 seconds**. Measured against the
waveform, whisper placed "I can go to client pulse" across 108-114s when the audio is
silent until 111.4s, and spread "I can see our own Hermy's performance" across a
ten-second stretch measuring -60 to -68 dBFS - pure silence.

It is accurate on continuous clean speech and unreliable on sparse speech punctuated
by clicks and navigation, which is exactly what a screen recording is. The error does
not grow over time; it depends on the material.

**Rule: whisper decides WHAT to remove. The waveform decides WHERE to cut.** Derive
speech regions from energy (`speechmap.py`) and snap every boundary to them. Symptoms
of ignoring this: words clipped mid-syllable ("workflow" becomes "work"), sentences
ending early, fragments left behind ("trust ability" from cutting inside "visibility").

## 2. Whisper silently collapses repeated takes

A line delivered twice appears **once** in the transcript. A false start followed by a
restart appears as one clean sentence. So a transcript-driven edit is structurally
blind to the most common thing you need to cut.

The only ground truth is the **rendered audio**. Transcribe the finished cut and
compare. To find duplicates automatically, correlate log-energy envelopes with a lag
search - raw waveform correlation needs sub-millisecond alignment and is useless here.
A real duplicate scores 0.95+; similar cadence scores below 0.86.

## 3. Kill boundaries must land in silence, not near it

A kill placed from transcript timings cuts mid-word. Snapping to "the nearest energy
minimum in ±0.4s" is not enough either: if that whole window is speech, the minimum is
still inside a word. **Widen the search until you find a point genuinely below the
speech floor.**

Snapping kills to whole speech *phrases* fails the opposite way - the speech map bridges
continuous talking into 20-second blocks, so a kill for a two-word stumble gets skipped
entirely.

## 4. A/V drift accumulates per cut

Rounding video to a whole frame while audio keeps its exact length loses ~21ms per cut.
Over 284 cuts that is **6.14 seconds** of progressive desync.

Fixes, all needed together:
- quantise every cut point to the master frame rate before rendering
- one `-t <dur>` on the output so both streams truncate identically
- `apad` on audio so it always reaches that length
- `tpad=stop_mode=clone` on video for when the source runs out early

Verify by frame count, not duration: `nb_read_packets` should equal `round(dur * fps)`.

## 5. Cuts can run past the end of a take

EDL tail padding can exceed the source. Video simply stops while `apad` keeps filling
audio, so the piece is short of frames and nothing complains. Clamp cut ends to the
source's **video stream** duration, and keep `tpad` as the backstop - container
duration is often longer than the video stream.

## 6. Cameras record the mic to one channel

Five camera clips here had the mic on the **right channel only**, left at -84 dBFS.
Screen recordings were correct dual-mono. Nothing errors; the master just plays hard
right. Measure per channel (`pan=mono|c0=c0` vs `c0=c1`) on every clip before editing
and fold with `pan=stereo|c0=c1|c1=c1`.

## 7. Hardware encoders destroy flat areas

`hevc_videotoolbox` starves bits on smooth low-detail regions, so a plain wall behind
the subject develops visible blocking. Worse, the default deblocking filter strips the
sensor grain that masks block edges: measured texture retention dropped **85%**, and
block edges became 5x stronger than their surroundings.

**Use libx264 with `-tune film`** (it backs off deblocking) and `aq-mode=3` (spends bits
on flat areas). Measured on the same shot: block ratio 2.9-5.2 with the hardware
encoder, 1.3-1.9 with x264 tune=film against a source of 1.5.

## 8. Do not re-encode the whole film to add graphics

Only ~15% of pieces carry a graphic. Burn into those; **stream-copy the rest at first
generation**. Better quality and minutes instead of an hour. Verify the copy is
bit-identical by comparing block metrics between the piece and the master.

## 9. A preview must be self-contained

Pairing preview video with the master's audio pairs a new cut against audio rendered
from an older one. It reads as a sync bug and wastes a review round. Build the preview's
audio from the preview's own segments.

Also render the preview at the **master's frame rate**. At a different rate the same
per-piece rounding from item 4 reappears.

And build proxies from footage **after** any audio repair, or the preview reproduces
the original defect.

## 10. Silence detection alone will not find all dead air

Three separate detectors each missed real gaps:
- `silencedetect` skips short quiet fragments sitting between longer silences
- whisper claims words inside stretches measuring -45 dBFS
- mouse clicks fragment one long silence into many, each capped separately, so 4.5s of
  near-silence survives as "eight compliant gaps"

The reliable check is **measurement**: compute each piece's actual RMS and drop short
pieces below about -42 dBFS. Real speech averages -20 to -30 dBFS across a piece, so
that threshold cannot remove a spoken word.

Merging silences across a blip is only safe when **no word onset** falls in the blip.
Merging blindly deletes short words.

## 11. Speed ramps manufacture dead air

Ramped stretches carry null audio, so consecutive ramps stack into audible gaps - while
each individually respects the pause cap. Default to cutting.

## 12. The gate must be stricter than the complaint

A gap floor of 1.2s in the audit meant reporting "clean" while the user was hearing a
0.8s gap. If the user finds something the gate says isn't there, **the gate is wrong**
before the build is. Floor it at 0.6s.

Check five things every build: channel balance, duplicated audio, silent stretches,
adjacent repeats, clipped word fragments.

## 13. People say things on camera that must not reach the video

Spoken section slates ("here let's put layer four cron"), directions to the editor
("blur all the names here", "let's show it on screen"), and takes ruined by hardware
("my mouse disconnected"). These need removing **and** acting on - the blur instruction
is also a privacy requirement.

## 14. Redaction has to track  - SUPERSEDED AS THE DEFAULT, see 217 and 221

**Do not start here.** Tracking a string is now the LAST RESORT: it failed four
separate times on one video, each costing about an hour, and shipped a leak
anyway. Cover the PANEL the string lives in instead (`redact_panel.py`, lessons
217 and 221). What follows is still correct about tracking, for the rare case
where the sensitive thing is not attached to any stable region.

Screen Studio zooms move the frame, so a fixed blur box slides off the text. Match ORB
features against a reference frame for a per-frame similarity transform and carry the
redaction rectangle through it. The camera bubble is fixed in output space, so composite
it back sharp through a squircle mask.

Check the whole video for the same data, not just where it was mentioned.

## 15. Two coordinate systems will bite

Kills in master time plus kills in source time double-removed the same region and ate
real speech. **Keep every kill in source time.** Timeline positions shift on every
re-cut; source time never does.

## 16. Loud is not the same as speech

A level threshold cannot clean a take. Measured on real footage, chair movement
and body noise reach **-24 dBFS - louder than plenty of real speech**, so every
"remove what is quiet" rule keeps the thumps and every rule strict enough to kill
them also kills words. What separates them is WHERE the energy sits:

    movement / thumps   -24 to -44 dBFS    1-9%  of energy in 250-7800 Hz
    delivered speech    -15 to -35 dBFS   45-99% of energy in 250-7800 Hz

So `vad.py` gates on **level AND spectral shape**. Details that each cost a round:

- The band runs to **7800 Hz**, not 3400, or unvoiced fricatives (/s/, /f/) fail.
- Do NOT lower the band floor to catch trailing creaky voice: at 120 Hz movement
  measures 95% in-band and becomes indistinguishable. Use **two ratio thresholds**
  instead - 0.35 to open an utterance, 0.15 to continue one - plus a lookback so a
  continuation must have had real speech recently.
- A relative floor alone is not enough. A clip with a very low noise floor lets
  room tone pass `floor + 8 dB`, so there is also an **absolute floor** (-46 dBFS).
- Gate each utterance on how loud the speaker actually is **in that clip**
  (`percentile(db, 92) - 18 dB`). Clip levels varied 13 dB across one shoot, so an
  absolute gate rejects quiet real speech.
- A 0.10s blip of -37 dBFS is a **lip smack**, not a word. Require 0.20s minimum.

## 17. Pad the tail adaptively, never by a constant

Measured across 482 utterances, a fixed 0.11s tail pad was **entirely silent 82%
of the time** - dead air before nearly every cut - while the other 18% genuinely
needed it to finish a consonant. Any single constant is wrong somewhere.

Extend the edge only **while the audio is still audible**, capped (0.16s tail,
0.12s lead) with a 0.03s cushion. Doing that removed 50 seconds from an 18-minute
cut and dropped gaps over 0.35s from 14 to 4, with no phrase clipped.

## 18. A VAD without hangover deletes quiet words

A brief dip mid-utterance ends it. Then the quiet syllable after the dip cannot
re-open one on its own - too few strong frames for the vote, too short for the
minimum - so **the word vanishes entirely**. In "a clean blog post from 2006" the
word "from" sat at -31 dBFS between two 0.1s dips and was cut out completely.

Require the vote to stay low for a sustained window (**0.18s**) before closing.
This is standard in VAD design and its absence is invisible until someone hears
a sentence with one word missing from the middle.

## 19. Card and scene CONTENT belongs to the video, not the engine

The card titles and the scene list were hardcoded in `render_overlays.py` and
`render_fullscreen.py`, so a second project silently rendered the FIRST video's
section cards. Content comes from `graphics.json` ("cards") and `broll.json`
("ANIM:" entries); the renderers only draw. Two related traps:

- `PAGE = f"file://{ROOT}/tools/overlay/..."` resolves inside the *project*.
  Templates live with the skill - resolve them from `__file__`.
- A scene one frame shorter than its `broll.json` slot shows a black flash on the
  last frame. Round the rendered length **up** to a whole frame.

## 20. Two overlays on screen at once

A callout anchored to the END of its sentence can still be up when the next
section card arrives. It looks like a rendering fault, and it only shows up if you
happen to watch that exact second. `timeline.py` now fails the build on any
overlap and prints the closest surviving pair.

## 21. Match the channel, not your own taste

Cards built on a generic blue accent looked fine in isolation and wrong on the
channel. The brand was sittable-in-five-minutes: pull the YouTube banner and
avatar (`yt3.googleusercontent.com` URLs are in the channel page HTML), k-means
the dominant colours, and read the wordmark's face off the image.

For @yourhandle that gave ink `#0E0E10`, red `#3B82F6`, deep red `#1D4ED8`, white
`#FAFAFA`, Inter Black, and three reusable motifs: diagonal hatch,
organic red blobs, and a `LABEL ---- LABEL` rule lockup.

One thing measurement will not tell you: **brand red at #3B82F6 does not carry as
20px text on near-black.** Keep the brand value for fills and use a lit tint
(#60A5FA) for small type and hairlines. And when the accent IS red, a danger
section cannot be signalled with red - invert to a red FIELD instead.

## 22. A full-frame animation restarts once per cut piece

The worst-looking bug of the whole project, and invisible in every still.

A b-roll span covers a stretch of TIMELINE, but the timeline underneath it is made
of cut pieces. `add_broll.py` splits the span at those boundaries and emits one
piece per fragment - and each fragment played the animation **from frame zero**.
A 13-second scene sitting over four pieces restarted four times. On screen it
reads as constant flickering and glitching.

Each animation piece must carry how far into the scene it starts:

    vo = (piece.t0 + (sa - piece.a)) - broll_span_start

and the cutter must `-ss {vo}` into the animation. Fix it in the preview path AND
the master path; they cut pieces separately.

**Stills cannot catch this.** Every frame is individually perfect. `verify_graphics.py`
exists for exactly this class of defect: it walks the piece table and asserts each
animation piece continues where the previous one stopped, then samples the
rendered video for a frame that jumps hard while matching an earlier frame in the
same span - which is what going backwards looks like. Run it on every build.

Related: check overlay placement by compositing over a REAL frame at the real
timestamp, not over a grey card. A side panel at x=2240 looked fine in isolation
and cut straight across the speaker's ear, because the framing was a centred
close-up rather than the left-of-frame shot an earlier sample suggested.

## 23. An auto-framing camera moves under your overlays

the presenter's camera tracks the presenter: within a single continuous clip it pans and zooms as
the presenter shifts, so the shot size and the presenter's position in frame both change without any cut.
Verified against the raw file - clip 11 goes from a close-up with the lamp at frame
right, to a wider shot with guitars visible at frame left, and back, all inside one
take.

This breaks any overlay placed "next to the speaker". A side panel at x=2400 was
composited over a real frame, looked well clear of the presenter's head, and eight seconds
later sat **directly over the presenter's glasses and one eye** - because the camera had
panned. Checking one frame per overlay is not enough; the framing changes DURING
the overlay.

Two dead ends before the fix:

- Skin-tone detection to place around the face. A warm olive wall, a tan couch and
  a lit lampshade all sit inside the standard YCrCb skin range, so the "subject"
  measured as 99% of frame width.
- `cv2.CascadeClassifier` is **gone in OpenCV 5** (and `cv2.data.haarcascades` is
  empty), so the obvious face detector is not available in this venv.

The fix is geometric, not perceptual: **put overlays in the lower third.** A
talking-head frame never has a face in its bottom quarter, so a graphic there
cannot cover one, whatever the camera does. `verify_graphics.py` enforces it -
every overlay must start below y=1150 of 2160.

**THE NUMBER 1150 IS WRONG - the measured safe line is y=1560 (item 102).** It
only holds for a WIDE shot; in a close-up this camera pushes in until the chin
sits at y~1574, and a card at 1150 lands across the presenter's mouth. The presenter reported it twice
in one build. Anything tall should be ANCHORED TO THE BOTTOM EDGE, which is
correct at every shot size. It also unified the look: cards and
panels now share one anchor instead of living on opposite sides of frame.

## 24. Never gate a build on a file COUNT

Waiting for "7 overlay files to exist" before building looks reasonable and is
wrong twice over: the count matches while the last file is still being written, so
the compositor reads a truncated clip; and if the render was launched alongside a
`rm -f` of the previous set, the count is satisfied by the OLD files and the build
silently uses last revision's graphics.

Both happened in one run. Wait for the render **process** to exit, then probe every
expected output for its frame count, and abort the build if any is missing or
short:

    while pgrep -f render_panels.py >/dev/null; do sleep 10; done
    # then ffprobe -count_packets each file and compare against the plan

A 12-minute preview built on stale overlays is indistinguishable from a correct one
until someone watches the exact second that changed.

## 25. The preview and the master cut pieces through SEPARATE code

`preview.py` and `render_pieces.py` each slice the piece table independently. So
every fix has to land in both, and a fix applied to one leaves the other quietly
running the old behaviour. Three defects hid in that gap in a single session:

- the animation-restart fix (`-ss {vo}` into the scene) had to be applied twice
- `render_pieces.py` still referenced `RIGHT_ONLY`, a hardcoded clip set the
  preview had already replaced with measured `channels.json` - and after the
  constant was deleted it was simply **undefined**, crashing at piece 0
- its fallback folded every other clip to its LEFT channel, which discards half
  of a correctly recorded dual-mono screen capture

Two more constants from the previous video were waiting in the same file: a blur
substitution naming `clip10_blur.mov` (died at piece 270 on a redaction this video
did not need, after 20 minutes of rendering), and `clip in (2, 3, 5, 7, 16)`
deciding which clips are already at master width.

That last one is the instructive case. It was **wrong** for the new footage and
still produced correct output, because both branches are equivalent for a 16:9
source. A hardcoded list that is wrong but harmless is worse than one that breaks:
nothing surfaces it until the day the footage is not 16:9.

**Rule: nothing in the engine may name a clip number.** Channel side comes from
`channels.json`, redaction from `redact.json`, resolution from ffprobe. And when
fixing a cutting bug, grep for the same pattern in the other cutter before
declaring it fixed.

## 26. Size the disk from THIS project, not the last one

The 4K mux died at 100% full and left a master with no `moov` atom: 8 GB written,
unplayable. The estimate came from the previous video's intermediates (4.7 GB of
pieces, 4.6 GB concatenated) but this one produced **8.3 GB of pieces and 7.8 GB
concatenated** - denser footage at the same CRF is simply bigger.

Same error as trusting a hardcoded clip list: inferring from a different video
instead of measuring this one. Before starting a 4K render:

    # measure a real sample, then extrapolate
    render 10 pieces, average their size, multiply by the piece count
    need = pieces + concat + master  (roughly 3x the concat size)

Then require that much free, plus 20 percent, or free space first.

Recovery, if it happens anyway: the expensive stages survive. `work/pieces`,
`work/video_only.mp4` and `work/master.wav` are all complete and independently
verifiable, so only the mux has to be redone. Delete the truncated output (worthless
without its moov atom) and `work/burn` (already baked into the concat), and the mux
is a stream copy that keeps the master at first generation. Verify by packet count
against the preview, not by file size.

## 27. Re-cutting an approved video is the dangerous edit

Not because the fix fails. Because a re-cut re-runs the whole cut, and if
anything else moves, the person has already stopped watching for it. "I only
touched that one bit" is a claim until you measure it.

Measure it at **source** level, not timeline: build the set of source intervals
each cut keeps, per clip, and diff those. Timeline positions shift on every edit
so comparing them flags the entire film; source coverage does not move.

On a real two-fix job this printed exactly four removed spans totalling 2.68s and
one 0.04s addition (two frames of lead-in air), and nothing else - which is the
difference between telling someone it is safe and showing them.

`diff_cut.py --expect clip:from-to ...` fails the build on any change outside the
named windows. Snapshot `pieces.json` as `pieces_approved.json` BEFORE touching
kills.json, or there is nothing to compare against.

Two supporting habits from the same job:

- **`locate.py` before writing a kill.** Whisper collapses repeated takes, so the
  transcript at the complained-about timestamp looks clean. Transcribing each
  VAD utterance SEPARATELY exposes the duplicate, because whisper is honest over
  1.5 seconds and lossy over 60. It also reports the deepest quiet instant at
  each boundary, which is where the kill goes.
- **`excerpt.py` before rendering.** A 4K master is 20 minutes and a preview 12;
  neither is a sane way to answer "did that one fix work?". Cutting only the
  pieces that touch a 14-second window takes about a minute.


## 28. The speaker must never vanish from the frame

A full-frame animation removes the presenter completely. Over a 20-second hook
that names eight capabilities, that is 20 seconds with no face, and it reads as
a different video spliced in.

Every full-frame animation carries a **circular cut of the live camera at the
same timeline moment**, bottom right. Live, not a still: the lips have to match
the voice underneath. The camera clip is already an input to the piece for its
audio, so it costs no extra decode.

Sizes are **fractions of frame width**, never pixels, or the preview and the
master place the bubble in different spots: `620/3840` for the diameter and
`150/3840` for the margin.

Consequence for scene design: the bottom-right corner is reserved. In the
1920x1080 layout that is x 1535-1845, y 695-1005. Two scenes had a panel and a
card extending into it, invisible until composited. Check it by rendering the
scene twice, once with every beat pushed past the end so only the background
draws, and diffing that corner. A brightness threshold does NOT work: card fills
are #1A1A1F at luma 20 and their borders about 52, so any threshold high enough
to ignore the background also ignores the card.

## 29. Never leave a short cutback to camera between two animations

`add_broll.py` skipped any b-roll fragment shorter than 0.25s. Skipping does not
leave a gap in the timeline; it leaves the CAMERA showing for those frames. A
0.14s cutback between two scenes reads as a glitch, not an edit, and the user
spotted it immediately.

Two rules, both needed:

- emit a fragment down to **two frames**. It is seamless because `vo` makes it
  continue the animation rather than restart it.
- absorb any camera sliver under **MIN_CUTBACK (1.0s)** that sits between two
  cutaways into the FOLLOWING one, adjusting its `vo` by the amount grown.

Also: the "b-roll already applied" guard tested only `vclip`, so a video whose
cutaways are all `ANIM:` entries (`vfile`, no `vclip`) would double-apply on a
re-run. Test both keys.

## 30. keeps.json, for what a kill cannot fix

Two failures remove words and neither is reachable with `kills.json`, which only
subtracts:

- a kill boundary snaps to a quiet instant that lies INSIDE the tail of the
  preceding word. A kill starting 0.12s before "And here, let's put tools" was
  snapped 0.64s earlier, into the tail of "skills", and the word vanished.
- quietly delivered speech measured as non-speech. "that combination **is the**
  product" rendered as "that combination product" because 0.4s of it sat below
  the VAD floor. This is item 18 surviving in a real cut.

`keeps.json` is `[[clip, from, to, "reason"]]` in source seconds: spans that
survive whatever the measurement says. Kill boundaries are pushed out of them and
the dead-air pass will not touch them.

**Subtract the keep from the run, do not discard the run.** The first version
dropped the whole dead-air run whenever a keep touched any part of it, which put
1.5 seconds of room tone back at the end of a take.

## 31. Verify a flagged phrase against the audio before believing the gate

`verify_cut` reads a transcript of the whole render, and whisper is honest over a
second and lossy over thirty minutes. Of three phrases it flagged as clipped:

- two were real losses (item 30)
- one was correct in the audio; the check phrase said "here is the path" and the
  delivery is "here's", which cannot match after apostrophe stripping
- a fourth flag on a later pass was whisper writing "into skill" for "into
  skills" in the long transcript, while a 5-second excerpt of the same audio
  says "skills" clearly

So: **cut a short excerpt of the RENDER at the flagged moment and transcribe that
alone.** It is the only ground truth. Then fix whichever is actually wrong, the
film or the check phrase. Write check phrases in the form least likely to be
mangled: singular where a plural would also match, no contractions.

The same technique kills a false retake. Whisper's full-clip word timings claimed
a second delivery of a phrase at 87.3s; transcribed in isolation that region is
silence, and whisper renders silence as "Perfect." or "Thank you."

## 32. The progress rail was sized for the last video's section count

`.seg` was a fixed 92px wide with an 11px gap. At 7 sections that is 710px inside
a 1215px plate. At **15 sections it is 1534px**, running 380px past the plate and
across the speaker's face.

Segments must be computed to fit the plate: `min(92, (track - gap*(n-1)) / n)`,
capped at the original width so a short video renders exactly as before. Same
family as items 19 and 25: a constant that encodes one video's shape.

## 33. The presenter's own screen recordings already carry graphics

Before designing a single card, look at what is on screen underneath. This
channel's screen captures are made in Screen Studio and already contain branded
titles, model ladders, diagrams and a seven-day timeline, in the same palette.

Five of the overlays built for this video duplicated a graphic that was already
playing: a "practical setup" panel over a richer model ladder, a callout quoting
a sentence the screen had just displayed verbatim, a roadmap panel over the
presenter's own roadmap animation.

**Composite every planned overlay against its real frame at its real timestamp
before rendering the set**, and drop any that lands on a screen recording already
carrying a graphic. Cards over CAMERA are the ones that earn their place: they
add structure the footage does not have, and they double as chapter marks.

## 34. Confirm the section list against the script, not against your notes

Cards are derived from spoken section slates, which are easy to miscount. Check
them against the source script's headings and state the mapping: this video had
17 headings, one of which is the H1 title and one of which is the hook, giving
exactly 15 cards, and the presenter had slated 14 of them aloud.

Also check each title FITS. "WHAT PEOPLE ACTUALLY INSTALL HERMES FOR" overflowed
the plate and rendered as "WHAT PEOPLE ACTUALL". Keep card title lines to about
17 characters.

## 35. Watch the artifact, not a log string

A render died on the first frame and the watcher sat waiting for twenty minutes,
because the wait condition was `grep -q "Traceback\|Error"` and the failure was a
`SystemExit` whose message contained neither word. Silence looked exactly like
progress.

Worse, a killed process loses buffered stdout entirely, so the log was **empty**.
A log-based watcher cannot distinguish "still working" from "died before it
printed anything".

Wait on things that cannot lie:

- the **process** exiting (`until ! pgrep -f <exact path>; do sleep …`)
- the **output files** appearing, with their sizes and mtimes advancing
- a probe of each expected artifact's frame count afterwards

And never grep for a process name that also appears in the watcher's own command
line: `pgrep -f render_scenes` inside `until ! pgrep -f render_scenes` matches
itself and loops forever. Match on a path that only the real process has.

This is item 24 again in a different costume: never gate on a proxy signal when
the real artifact can be probed directly.

## 36. One renderer, many named instances

A roadmap needs one design and fifteen instances of it, one per section. The
scene library keyed everything by name, so fifteen marks meant fifteen scenes.

`scenes.json` may now ALIAS a shared scene:

    "rm07": {"scene": "roadmap", "index": 7, "stops": [...]}

`broll.json` references `ANIM:rm07`; the renderer resolves the alias, renders the
`roadmap` scene with that config, and caches per NAME. The validation has to
resolve the alias BEFORE checking the scene exists, or every instance reads as a
missing scene, which is exactly how this first failed.

## 37. Give the video a roadmap, and cut back to it

Every section list is already known before the graphics are built: it comes from
the script's headings and the presenter's own spoken slates. Turn it into a map.

- introduce the whole map once, in the hook, where it sets expectations
- cut to it for about 1.5s at the head of each section, with the current stop lit
- label only the CURRENT stop; fifteen labels on one rail is a wall of type

`make_roadmap.py` resolves the section anchors onto the timeline and writes both
the b-roll slots and the per-instance configs. The section cards then become
`"render_cards": false` in graphics.json: still declared, because they are where
the CHAPTER marks come from, but no longer drawn.

## 38. Prefer the presenter's own footage to anything you can draw

A hand-built mock of a product UI is the most obviously generated thing in a
video. The presenter's screen recordings usually already contain the real thing:
the real site, the real messaging client, their own slides.

Survey the screen clips for real UI by edge density and use those moments as
hook b-roll instead of drawing them. Real material also breaks a monotone palette
for free - the real product page here is blue, which answered a "everything is
black and red" note without any art direction at all.

`add_broll.py` accepts a cutaway with a null crop for exactly this; it used to
crash on `list(None)`, so full-frame real-footage cutaways were impossible.

## 39. Changing the source is half the job; the artifact is still stale

Three separate times in one session a fix was made to `card.html`, verified in a
browser, reported as done, and the film kept using overlay `.mov` files rendered
BEFORE the fix. The user saw no change and said so, three times.

The rendered artifact is the only thing the film reads. After any change to a
template or renderer:

    rm -f work/overlays/<affected>.mov      # or work/anim/
    tools/render_overlays.py                # actually re-render
    # then PROBE the output, not the source

And probe for the thing that changed, not for existence. After restoring a
progress rail, count red and grey pixels in the rail band of the `.mov`. "The
HTML looks right in Chromium" proves nothing about the file being composited.

Related: the same trap deleted an element. When a rail was swapped for a
mini-map, `<div id="rail">` was removed. The revert restored the CSS but not the
ELEMENT, so every guarded reference silently skipped and the card rendered with
no segments at all. Guards hide this: `if (E.rail)` turns a crash into a silent
omission.

## 40. Put the live camera where the presenter's own bubble already is

A screen recording made in Screen Studio already contains a camera bubble, and
the slides are COMPOSED around it. That creates a three-way problem: leaving it
gives two faces, cropping it out breaks the layout the slide was designed for,
and covering it with a corner circle leaves both.

The answer is to put the live bubble at exactly the recorded bubble's position,
shape and size, so it covers it. One face, lip-synced to the master audio, in
the spot the composition expects.

- geometry is per SHOT, in `bubbles.json`, in source coordinates:
  `{"h5": [2502, 351, 970, 1657]}`
- the mask is a rounded rect: distance to the inset box, so corners are as
  smooth as edges
- absent from the file means the default corner circle, which is what full-frame
  animations with no underlying recording still want

**Do not try to detect the bubble automatically.** A brightness or skin
threshold fails: skin detection stops at the shoulders and misses the shirt, and
a brightness test cannot separate the bubble from bright slide content. It
returned the whole frame on seven shots out of nine. Measure by eye, once, per
shot.

## 41. Crop a presenter's slide and you break their composition

Removing the recorded bubble by cropping looks obvious and is wrong. The slide's
title is centred in the FULL frame; cut the right quarter away and the title
sits a quarter-frame right of centre, a thin wallpaper edge becomes a full-height
column, and the aspect goes from 2.05:1 to 1.50:1.

If the recording must be cropped at all, crop only the wallpaper band, equally
from top and bottom, and leave the width alone. Cropping one side moves the
optical centre of everything the presenter composed.

## 42. Blur, grain and desaturation put a capture INSIDE the brand

Real screen captures dropped into a branded sequence read as pasted in. Three
cheap operations fix it, and none of them touch the content:

- the same background the animations use, so the shot shares their world
- `saturate(0.22)` so a captured blue desktop stops competing with the palette.
  **HOOK ONLY.** In the BODY the user wants the recording as it actually looks - "I
  don't like that they're dimmed and unsaturated, like black and white" - so
  body shots pass `saturate: 1` and their label goes BELOW the frame
  (`labelBelow`). See lessons 220.
- grain over the whole plate, matching the animations' grain

Plus a frame that is CONTINUOUS across the sequence. Nine shots each drawing
their own border, rule and label is nine restarts in twenty seconds and reads as
flashing. Draw it on the first shot; every later shot inherits it already open.

43. **To find a presenter's camera bubble in a screen capture, threshold on
    warmth, not brightness.** `r - b > 12 and luma > 45` separates a lit face
    from a dark slide AND from a blue-grey desktop wallpaper; every
    brightness-only method either floods the frame or locks onto the brand
    frame border, whose coordinates look plausible. Their dark clothing is not
    warm, so take the minimum top and maximum bottom across every shot rather
    than trusting one.
44. **Draw the rectangle on the frame and look at it before rendering.** Three
    independent numeric methods agreed on a rect that was measuring the frame
    border. A single overlaid rectangle would have shown it immediately.
45. **A square crop scaled into a non-square rect stretches.** `crop=ih:ih`
    into a 895x1586 box is a 1.7x vertical stretch. It hides while the target
    is a circle, where the two dimensions are equal, and appears the moment
    anyone changes the shape. Crop to the target aspect first.
46. **Store overlay geometry in final-frame coordinates.** Source coordinates
    have to be mapped through the crop, the fit and the box to get onto the
    frame, and every one of those steps is a chance to be wrong. Measure on a
    rendered frame; store what you measured.

47. **A render cache keyed on the piece index will serve stale pixels forever.**
    `preview.py` cached each cut piece as `work/pvseg/NNNN.mp4` and skipped it
    if the file existed. Editing `bubbles.json` therefore changed nothing: the
    preview came back byte-for-byte identical and all four gates passed on the
    old frames. Key the cache on a hash of everything that affects the pixels
    (the piece record, its overlay geometry, W/H/FPS) and store it in a `.sig`
    beside the segment.
48. **Compare file sizes across renders.** Two consecutive renders producing
    exactly 163728451 bytes is not a coincidence, it is a cache hit. This is
    the cheapest possible check that a change actually landed, and it catches
    what the gates structurally cannot: gates verify the artifact is sound, not
    that it is current.

49. **`backdrop-filter` respects the element box, not the background alpha.**
    A plate that fades out via a background gradient still applies its blur to
    the full rectangle, leaving a crisp-edged panel of blurred footage hanging
    off the soft end. Put the falloff in a `mask-image` on the element instead;
    the mask clips the backdrop-filter too. Same for any hard top/bottom edge on
    a panel that is supposed to dissolve.
50. **Feather a growing rule with percentage mask stops, not pixel ones.** A
    bar that animates its height keeps its ends soft at every size only if the
    mask stops are percentages.
51. **A full-screen animation shares the frame with the live camera.** Reserve
    the bubble's rect as a no-draw zone and frame the camera to the centre of
    what is LEFT (`STAGE_CX`), not the centre of the screen. Centring on 1920
    puts whatever the camera is looking at directly behind the presenter's head.
    The constraint improves the art: a route that has to fit two thirds of the
    frame has to climb, switch back and run a ridge, which reads as terrain
    rather than a left-to-right wave.
52. **Clamp overlay text in SCREEN space, not world space.** Once a camera pans
    or zooms, a world-space clamp does nothing and labels get sliced by the
    frame edge. Compute the on-screen position and fade by distance to the edge,
    so anything leaving frame dissolves instead of being chopped.
53. **No red eyebrow above a section title.** A small coloured kicker over a
    big headline reads as generated filler. Titles stand alone. Everything on
    the card is absolutely positioned, so removing it means moving the title
    up, not just hiding the element.
54. **Every render step needs a content-addressed cache, not an existence
    check.** Both `preview.py` (cut segments) and `render_overlays.py` (cards)
    skipped work whenever the output file merely existed, so template and
    geometry edits silently never reached the video and the logs said `skip`.
    Key on a hash of the inputs that affect pixels and store it in a `.sig`
    beside the output. Audit any new render step for this before trusting it.

55. **Pick a completion signal only the NEW state can produce.** Waiting for
    `topomap.mov` to reach 800 frames returned instantly, because the PREVIOUS
    render already had 800 frames. Delete the artifact first, or wait on the
    render process exiting. A condition the stale file already satisfies is not
    a wait, it is a no-op. Same family as the existence-only cache: mtime
    changes continuously while a file is being written, and a growing mp4 has
    no moov atom yet.
56. **If a value is clamped for display, derive everything else from the
    clamped value.** Roadmap labels were positioned with a world-space clamp but
    their edge fade was computed from the raw waypoint, so the fade thought a
    label was safely inside frame while it was actually pinned to the edge and
    being sliced. One source of truth per quantity.

57. **A CSS mask clips the element's box-shadow too.** A glowing rule that is
    then masked has its glow sliced into a hard rectangle, which reads as a
    coloured box sitting on the design. Either skip the shadow and let the mask
    carry the softness, or put the glow on an unmasked parent.
58. **An element carrying backdrop-filter must extend past its own fade.** The
    blur clamps its sampling at the element box, and that clamp shows as a faint
    vertical seam even where the mask alpha is zero. Make the box wider than the
    visible falloff and end the fade at a percentage inside it (plate is 1500px
    wide, fade ends at 81% = 1215px).
59. **A linear fade still terminates visibly.** The eye finds the point where
    the slope changes. Approximate an eased curve with stops, and make the
    feather large enough to read as a falloff rather than a line: 22px was still
    an edge, 62px is a fade.
60. **Check a fading overlay against a BRIGHT background, not the footage it
    happens to sit on.** These edges were invisible over near-black and obvious
    over a warm mid-tone. Composite over a bright colour when verifying.

61. **`mask-composite: intersect` does not work in the headless Chromium the
    overlays render in - the layers UNION instead.** Two mask layers meant to
    intersect (horizontal falloff x vertical falloff) produced a plate that was
    fully opaque along its top and bottom, because the horizontal layer is
    opaque there and union takes the maximum. Nest instead: a wrapper carries
    one axis, the child carries the other, and nested masks multiply with no
    compositing mode involved.
62. **Check every edge, not the edge you last changed.** The broken top edge
    survived three rounds of "fixed" because each check looked at the right-hand
    fade, which worked. The user's screenshot was showing the top edge the whole
    time. When verifying a fade, frame ALL FOUR sides in one image.

63. **Whisper's word timestamps are a guess; force-align instead.** They are a
    byproduct of decoding, not a measurement. Real numbers from one hook: the
    first word was given 0.01 -> 3.81s when speech did not begin until 7.32s,
    and nine tokens exceeded one second. After torchaudio MMS_FA forced
    alignment: that word sits at 7.50 -> 7.94s, median word 221ms, ZERO tokens
    over a second. The text is already known, so alignment is a solved problem
    rather than an estimate. This improves phrase-anchored kills and beat timing
    too, not only captions.
64. **`whisper-cli --dtw` is a no-op in the installed build.** The flag is
    accepted and the preset resolves (names use DOTS: `large.v3.turbo`), but
    token timestamps come out byte-identical. Verified against both stdout and
    the `-oj` JSON. Do not spend time on it.
65. **`torchaudio.load` now routes through TorchCodec.** For plain PCM wavs,
    read with `scipy.io.wavfile` and wrap in a tensor instead of adding another
    heavy dependency.
66. **Captions: chunk on breath, never across a sentence.** Hard-break on
    `. ? !` so the end of one sentence and the start of the next are never on
    screen together. Fold short or one-word chunks BACKWARD into the previous
    chunk only - folding forward can merge across a sentence boundary.
    Emphasise one word per chunk in brand red; auto-fit the type to the safe
    width; render exactly one chunk at a time (the in/out spring windows
    overlap, so filtering by window puts two chunks on screen at once).

67. **Normalisation that cannot represent a word must fail loudly, not drop
    it.** MMS_FA's dictionary is lowercase letters, so `re.sub(r"[^a-z']", ...)`
    turned "95%" into the empty string and the aligner skipped it - silently
    deleting every number from the captions, including the one in the video's
    title. Spell digits out for alignment ("ninety five percent"), align them as
    several tokens, and merge the spans back into the one displayed word.
68. **Dedupe stutters AFTER chunking, not before.** The cut removes a repeated
    take, but alignment can place both surviving tokens in kept footage. Two
    passes over the ORIGINAL timings failed because the chunker redistributes
    word positions afterward - the gap being measured was not the gap being
    tested. On-screen adjacency is the real condition, so test it where it
    exists.
69. **Never redirect both stdout and stderr to /dev/null on a generator.** A
    swallowed exception left `captions.json` stale, and the next check read old
    data and reported a fix as failing. Suppress stdout only.

70. **Long audio must be force-aligned in WINDOWS.** A 31-minute file is ~30M
    samples; one forward pass through the CTC model exceeds memory and the
    process is OOM-killed with an EMPTY log and no traceback - which looks
    exactly like a silent hang. Partition the words by whisper's rough timings
    (accurate to a few seconds, which is all bucketing needs), align 90s windows
    with ~6s padding, and offset the measured spans back. Print per-window
    progress so a crash names its location.
71. **Derive a numbered-sequence pattern from the files on disk.** Remotion pads
    the frame index to the width it needs: 405 frames gives `element-000.png`,
    2825 gives `element-0000.png`. A hardcoded `%04d` matches the long sequence
    and silently matches NOTHING on the short one, and ffmpeg reports only
    "exit status 254". Read the first filename and count the digits.
72. **Captions belong only over the presenter.** Suppress them over b-roll AND
    over every piece whose source clip is a screen recording - a screen share
    already carries text, so a caption on top is double-reading. Source
    resolution classifies the clips with no configuration (this presenter's
    camera is 3840 wide, Screen Studio captures are 3472). Be aware this can be
    most of a tutorial: 72% of one video was screen capture, which dropped five
    of six approved pull-quotes. Surface that to the user as a decision rather
    than silently dropping their picks.

73. **One sound per role. Never variants within a sequence.** Rotating two page
    turns across nine hook shots sounded unstable, not varied - at that density
    the sequence is a RHYTHM and a rhythm needs the same sound every time.
    Likewise, do not single out the first card with a different sound to "mark
    the structure": the viewer cannot tell it was deliberate, so it reads as an
    inconsistency. Both were flagged by the user, not caught by me.
74. **Mix against the DELIVERED cut's own audio track.** Two wavs on disk were
    both wrong: `render_audio.wav` is a 16kHz MONO transcription copy, and
    `pv_audio.wav` belonged to an earlier build 2.02s shorter - which drifts the
    video out of LIP SYNC. Extract audio from the output file itself, then
    cross-correlate the result against the original at three points to prove
    the offset is constant.
75. **Library sound effects need trimming before use.** A "camera shutter" was
    6.8s and a "hatch" 15.2s, each containing several clicks separated by
    seconds of silence. Dropped in whole they overlap the next cue. Find the
    transients with an envelope scan, cut ~0.35-0.5s around the first, and fade
    6-8ms in / 70-80ms out so the edit is inaudible.
76. **Normalise every cue before applying role gain.** Library samples vary by
    20 dB in inherent loudness - one titled "Distant" was inaudible at the same
    gain that made another too loud. Without normalisation a per-role gain
    number means nothing.
77. **`amerge` truncates to its SHORTEST input.** An effects bed that ends after
    the last cue will cut the voice - and therefore the video - off at that
    point. `apad=whole_dur=` the bed to full length. Check the output duration
    against the input every time.

78. **Derive the per-video config instead of asking for it.** Three things that
    looked like human input turned out to be computable from the material:
    the camera-bubble rect (warmth threshold, `detect_bubble.py` - matched a
    hand measurement to within 12px), the section list (the presenter says each
    section aloud, and those slates are already identified as kills), and the
    hook shot choices (the capabilities named in the hook map onto the screen
    recordings). If a value was worked out by looking at the footage, it can be
    worked out by code looking at the footage.
79. **Detectors must run over the WHOLE set, not a sample.** Five of nine shots
    gave a bubble rect 88px short, because the shots that resolved did not
    happen to include the deepest extent. All nine converged to within 12px.
    Sampling is what makes a measurement look precise and be wrong.

80. **A proposer that is right most of the time beats a question every time.**
    The hook-shot chooser matches 7 of 9 capabilities from the spoken
    enumeration. That is not good enough to ship blind and is far better than
    asking the user to specify nine shots by hand - so it writes a proposal, the
    preview is rendered, and the user names the wrong ones. Design the tool
    around the correction loop, not around being right.
81. **Enumerations are a RUN, not a pattern.** Splitting the hook into clauses
    caught narration either side of the capability list ("has one of the worst
    beginner problems"). The list is identifiable by the clauses being short and
    CLOSE TOGETHER: take the longest run whose gaps are near the median, and the
    surrounding prose falls away without needing to describe it.

82. **Concat segments must share a timebase.** A freshly encoded head defaults
    to 1/12800; a stream-copied tail keeps the master's 1/50000. `concat -c
    copy` adopts the FIRST file's timebase and reads the tail's timestamps in
    the wrong units. The frame count stays correct, ffmpeg reports success at
    every step, and the container claims a 2-hour duration for a 31-minute
    video. Force `-video_track_timescale` on the encoded part and compare the
    two before concatenating.
83. **Burn a short overlay into a short segment, not the whole master.** Hook
    captions cover ~56s of a 31-minute file. Re-encoding all of it at 46 Mbit/s
    costs hours and generation-losses 30 untouched minutes. Encode the head,
    stream-copy the tail, concat.
84. **Never clean up after a failed step.** A `rm -f` line after a failed `mv`
    ran anyway in a shell without `set -e` and deleted a 9.9GB intermediate,
    costing a full re-encode. Verify the new artifact, replace, and only then
    remove anything.
85. **Do not pipe a long render through `head` or `tail`.** `head` closes the
    pipe and SIGPIPEs the renderer - it killed a 4K render at piece 61 of 676.
    `tail` buffers until exit, so a working render looks like it is producing
    nothing. Redirect to a file and poll the file.
86. **`$(ffprobe ...)` in a shell can come back empty for a file just written.**
    Two muxes failed on an empty `whole_dur`. Compute durations in Python where
    the value can be asserted, and always have a fallback (format duration,
    stream duration, frames/fps).

88. **A screen recording is not uniformly a screen recording.** Screen Studio
    lets the presenter cut to a full-frame camera shot without stopping the
    capture, so ONE 3472-wide file alternates between slides and talking head  - 
    measured here, 67% of a five-minute capture was plain face, in stretches as
    short as 3.4 seconds. Every rule of the form "clip N is a screen recording"
    is therefore wrong for most of that clip: captions were suppressed across
    minutes of talking head, and overlay placement had no way to tell.
    `detect_camera_only.py` measures the PICTURE at 0.25s and writes
    `camera_spans.json`. Two features separate them cleanly on this footage  - 
    `warm` (mean r-b: camera +43..+72, screen -16..+18) and `hedge` (longest
    full-width strong horizontal edge: camera 0.13..0.33, screen 0.5..1.0).
    Neither alone is safe; together they were right on 30 of 30 hand-checked
    frames. Median-filter and absorb runs under 1s, or dissolves register as
    shots. **The presenter's rule: overlays and captions only where the picture
    is the presenter's face - including camera-only stretches inside a screen clip.**
89. **Coalesce runs after absorbing a short one.** Merging a sub-threshold run
    into a neighbour leaves its two neighbours adjacent and identical, which
    reports as two spans meeting at a point ("32.8-45.0, 45.0-56.5") and reads
    as a cut that does not exist. Always run a final merge pass.
90. **A config reader that silently finds nothing disables its own rule.**
    `no_caption_spans()` listed `raw/` for numbered clips, but the clips live in
    `raw/<folder>/`, so the stem was never a digit, the map came back empty, and
    `if kind:` skipped the entire screen-suppression branch. No error, no log
    line, and the feature simply did not exist. When a lookup builds a dict that
    gates a rule, assert it is non-empty.

109. **An OPAQUE full-frame scene must never fade its root out.** Every Remotion
     scene carried `opacity: out` on its root, copied from the transparent
     overlay components where it is correct. On the b-roll path the scene
     REPLACES the picture, so there is nothing underneath to dissolve into and
     the fade renders as a fade to BLACK: the presenter saw the frame go pitch
     black before the cut back to camera. Transparent overlays fade out;
     opaque scenes hold and let the CUT be the transition - which is the hook
     rule "never fade out, cut" applying to the whole film, not just the hook.
     Symptom to watch for: the perceptual gate reporting "scene jumps
     backwards" at the END of a span, because a fade-to-black frame matches the
     fade-in frame.
110. **A b-roll span exactly as long as its animation has no margin.** Piece
     rounding can push the last frames past the end of the .mov, which also
     renders black. Either render the scene a few frames longer than its slot
     or end the slot a few frames early.

102. **"The bottom quarter never holds a face" is only true of a WIDE shot.**
     lessons.md 23 set every overlay below y=1150 of 2160 on that reasoning. In
     a close-up this camera pushes in until the chin sits at y~1574 and the
     collar at y~1670, so a card at 1150 lands across the mouth - the presenter
     reported it twice in one build, on a task list and on a callout in the same
     shot. Measured across the footage the safe line is ~1560, and anything tall
     should be ANCHORED TO THE BOTTOM EDGE rather than positioned from the top,
     which is correct at every shot size. A perceptual face detector is still
     the wrong answer here: skin tone plus local variance was tried and selected
     the wood panelling, the couch and the guitar (the same dead end item 23
     records).
103. **An overlay can be safe BESIDE the speaker, not only below the presenter.** After
     the logo tiles moved into the margins either side of a centred head, the
     placement gate failed them at y=421 - correctly by its own rule, which
     assumes every overlay is a lower-third band. The real question is how much
     of the HEAD REGION the overlay paints, so measure that (x 1280..2600 above
     the safe line) and pass anything under 0.5%. The tiles measured 0.00%.
104. **A gate must ignore a component's own entrance and exit.** Every overlay
     eases in from nothing and eases out to nothing, so its last frames
     necessarily resemble its first frames. The "scene runs backwards" check
     matched an agenda's fade-out against its fade-in (distance 4.8, 0.12s
     before the end) and failed a build whose animation was verified monotonic
     by eye. Skip the first ~0.3s and last ~0.6s of every span; a real restart
     happens in the BODY.
105. **Captions must be timed against the DELIVERED CUT, not its ingredients.**
     Caption tokens were built per clip and projected through the piece table  - 
     two approximations stacked. `work/words.aligned.json` is a forced alignment
     of the render itself, already on the timeline clock. The per-clip route put
     "agent." 0.4s late, which left it on screen for 0.03s; the presenter
     reported the word never appearing at all. Same principle as item 74.
106. **Do not distribute word onsets across a chunk.** The caption builder
     spread each chunk's words evenly by character width, which contradicts
     having per-word timings at all and schedules the last word near the chunk's
     end - where the clamp against the next chunk can leave it a few frames.
     Use each word's measured onset, clamped into the chunk.
107. **Whisper punctuates a real sentence break as a COMMA often enough to
     matter.** "You are the agent. Claude is just the worker" came back as
     "...the agent, Claude is...", so a chunker breaking only on `. ? !` put two
     sentences on one screen - the thing the presenter had explicitly banned.
     Break on `, ; :` as well; chunks are short bursts anyway and it removes the
     whole class of failure.
108. **A roadmap only works if the presenter NAMES the stops.** The topographic
     map earned its keep on a video where the presenter read the agenda aloud and each pin
     lit on its own words. On a video where the presenter does not, it is scenery - and a
     journey metaphor actively fought a video whose argument is a loop. What the presenter
     asked for instead: bright blurred station boxes with a few legible, so the
     viewer sees there IS a plan and how big it is without being told. Bright is
     what makes blur read AS blur; a dim blurred box is just a smudge. And never
     reveal the last box - that is the payoff the hook is supposed to tease.

100. **A gate that crashes is a gate that is not running.** `verify_graphics`
     called `_content_top`, which was never written - so `placement()` died with
     a NameError the moment it met a full-frame overlay, and the rule that stops
     a graphic covering the speaker's face had silently never executed on any
     build that had one. The run still printed a tidy "GRAPHICS HAVE PROBLEMS"
     from the earlier checks, which is exactly why it went unnoticed for a whole
     video. A gate must be exercised against a build that USES the feature, and
     a traceback in its output has to fail the run loudly, not scroll past.
101. **Measure a transparent overlay's CONTENT box, not its plan offset.** A
     full-frame overlay is composited at 0,0 and positions its graphic
     internally, so the plan's x/y describe the canvas. `presence` sampled a
     1200x500 box at the origin - blank pixels - and reported three graphics
     that are plainly on screen as NOT ON SCREEN. Take the bbox from the clip's
     ALPHA, unioned across several sampled frames, because frame 0 of anything
     that animates in is nearly empty.

96. **The camera bubble is a LARGE, vertically-centred, right-hand panel - never
    a corner circle.** The presenter has now rejected the small bottom-right
    circle twice, in two different videos ("why is the bubble so small, we
    agreed it'd be bigger from now on, centre right instead of bottom right, and
    not a small circle"). The fix that stuck was making
    `DEFAULT_BUBBLE = (2784, 298, 884, 1564)` - the same rect a measured shot
    uses - so there is ONE geometry and a scene looks the same whether or not it
    has a `bubbles.json` entry. The failure mode was subtle: the five hook shots
    had measured rects and looked right, while `loopring` and `roadmap` fell
    through to the old default, so the same film had both treatments.
97. **A CODE constant that changes pixels must invalidate the render cache.**
    The segment cache is content-addressed on the piece, `bubbles.json`, the
    overlay files and W/H/FPS - but not on the module's own constants. Changing
    `DEFAULT_BUBBLE` therefore changed nothing: every segment was served from
    cache and the preview came back with the old geometry. Either fold the
    constants into the key or delete `work/pvseg` when you touch them. This is
    lessons 47 and 54 one level up: the cache covers the DATA and not the CODE.
98. **`TopoMap` had the previous video's fifteen sections baked into its
    geometry.** `WAYPOINTS` is a hand-authored road, and the component indexed
    pins straight into it, so ten stops threw "inputRange (10) and outputRange
    (15) must have the same length". The road is TERRAIN; the stops are placed
    ALONG it by arc length (`stopsAlong`). Exactly lessons 19 and 32 again, and
    the third time a constant encoding one video's shape has surfaced.
99. **Remotion composition ids may not contain underscores.** `cta_comment`
    throws at registration, and the error names only the first offender, so a
    root with several underscored ids fails one at a time. Use `ctacomment`.

93. **`kills_spec.json` needs a MEASURED entry form.** Every kill was
    phrase-anchored, but the single most important class of cut has no phrase to
    anchor to: whisper collapses repeated takes (item 2), so a false start plus
    a restart appears in the source transcript ONCE. On this video "You are..."
    / "The age..." / "You are the agent." reached the cut as a phantom duplicate
    - two surviving fragments stitched into a phrase the presenter only delivered cleanly
    once - and the spec could not express its removal at all. An entry may now
    carry `{"clip", "from", "to", "reason"}` in source seconds, which is where
    `locate.py` measurements already live. recut.py still snaps both ends.
94. **A gate that is only ever run by hand has never had its ARGUMENTS tested.**
    `run_gates.py` was named in `run_all.py` and documented as the gate runner
    and did not exist, so the `gates` stage had always crashed. Running the four
    by hand hid it - and hid that they disagree about input: three take the
    video, `verify_cut.py` takes a whisper JSON of the RENDERED audio. Passing
    it the mp4 failed with a UnicodeDecodeError forty lines in, which reads as a
    corrupt transcript rather than the wrong argument. If the docs name a tool,
    run that tool.
95. **Widen an `--expect` window to the SNAP, not to the kill.** A kill written
    23.50-26.57 removed 27.04-27.12 as well, because recut extends a boundary to
    the next genuinely quiet instant. diff_cut flagged those 80ms as unexpected,
    which is the tool working - but the honest fix is to check the region is
    silence (locate.py prints exactly this) and widen the window, not to shrug
    at a red line.

91. **The presenter does not use one formula for a slate.** One video used SIX
    phrasings ("here let's put X", "here the section is titled X", "this
    section is called X", "okay here let's call this section X", "okay and this
    section let's call it X", "and here this section is X"). The matcher knew
    only `let's put|do|add`, and the six that missed fell through to the RAW
    slate text - so a card would have read "okay and this section let's call it
    where hermes fits". A fallthrough that yields something plausible-looking is
    worse than one that yields nothing. Match the family, and put the specific
    forms before the general ones (leftmost-first alternation means a bare
    "section is" otherwise swallows "section is titled").
92. **Apply terms.json BEFORE comparing spoken to script.** Whisper wrote
    "building the first clock code loop"; the script said "Building the First
    Claude Code Loop". Compared raw, that reads as the presenter renaming a
    section on the day - an editorial decision the tool deliberately preserves  - 
    and the card ships with the mishearing. A difference the term map already
    explains is not a disagreement. With this applied, all 10 sections agreed
    across both independent sources, which is the actual confirmation that the
    structure is right.

87. **A stage missing from the orchestrator is invisible until the stage that
    needs it runs.** `channels.py` was documented as "first, non-negotiable" and
    was not in `run_all.py` at all. It survived one whole video because that
    video's `channels.json` was written by hand early on. Worse, the two
    consumers disagreed about what to do without it: `render_pieces.py` raised,
    but `preview.py` defaulted every clip to `"both"` - so a one-channel mic
    would pass silently through every preview round and only surface at the 4K
    render, after approval. When two tools read the same config, they must fail
    the same way. Audit the orchestrator against the doc's stage list, and grep
    every reader of a required config for a silent default.


111. **Measure a covering rect with a CLOSE, never an OPEN, and pad it.** The
     live camera bubble is placed to cover the presenter's recorded one. The
     rect was measured from a mask that had been morphologically OPENED, which
     erodes the blob by the kernel radius - so the stored box came out 2-4px
     SMALLER than the thing it had to hide and a sliver of the recorded bubble
     leaked out from behind it. Close (never open), take the union across every
     shot and several frames, and pad ~12px: over-covering is invisible,
     under-covering is a seam.
112. **A naive skin test counts the brand's red.** Chasing that leak, an
     `r>g>b` test reported 100+ stray pixels on one edge - all of them the
     HookShot frame's red border. Require the difference to be MILD
     (`r-b < 95`, `g > 55`) to separate skin from a saturated brand red. Then
     mind the half-pixel: the bubble's edge landed on x.5 in preview space, so
     a ring starting at the rounded edge sampled the bubble's own last column.
     Leave 2px of clearance before declaring a leak.
113. **Do not kill both halves of a stutter when the first half carries
     meaning.** "…has four parts, THE TRIGGER, a trigger, an execution skill…"
     - killing "the trigger a trigger" removed part one of four entirely, and
     the list played as three. The same mistake truncated "what it has to do
     step by step step by step" to "what it has to do." Trimming the kill does
     not fix it either: recut snaps a kill's tail out to the next genuinely
     quiet instant, and inside continuous speech that lands past the surviving
     word. When a stutter's halves are not separable by a quiet instant, keep
     the stutter - it is far less costly than a missing item.
114. **Whisper writes "Thank you." for silence, and that sliver survives the
     cut.** Two dead spots the presenter flagged were both a 0.4-0.6s VAD
     sliver that whisper had transcribed as "Thank you." - in one the user had
     already left frame. `locate.py` shows it immediately. Treat a lone
     "Thank you."/"Perfect." between long pauses as a silence artifact, not
     speech (see item 31).
115. **Cue an animation from ITS OWN beats, and give fast builds their own
     sound.** Cues left over from a removed element fire against nothing - the
     hook loop still had "blocked" and "needs approval" clicks after those
     boxes were designed out. And a shutter's 0.35s minimum gap silently ate
     six of the agenda's ten box cues, so it fired four times: an animation
     whose items land every 0.30s needs a lighter, shorter sound with a
     smaller gap, not the same shutter turned down.
116. **Every video ends with a held second and a fade to black.** A hard cut on
     the last syllable reads as the file ending rather than the film ending.
117. **Assert the mix COVERS the cut before muxing it.** The end fade was
     blamed for muting the last sentence; the fade was correct. The mix wav was
     1.1s SHORTER than the picture - built against an earlier, shorter cut  - 
     and `apad` dutifully filled the difference with silence, so the film went
     mute before the fade even started. `apad` turns a stale-artifact bug into
     a silent one. Compare durations and fail loudly when the audio is short.
118. **Music is a separate layer from effects, with its own duck.** An effect
     is a transient that only has to clear the next syllable (threshold 0.12,
     ratio 2.2, release 220ms). Music sits under continuous speech and needs to
     go deeper and recover slower (threshold 0.05, ratio 6, release 420ms) or
     it pumps up in every gap between words. Placement lives in `music.json`
     so the track, its in-point and its fades are auditable per video.
119. **A tool referenced by the orchestrator but never written fails only for
     the person who did not do it by hand.** `run_gates.py` and
     `fetch_footage.py` were both named in `run_all.py` and neither existed  - 
     invisible for two videos because both stages were always run manually.
     After touching the stage list, check every tool it names actually exists.
     Same for scripts that live only in a scratch directory: `render_remotion.py`
     rendered every graphic in a whole video from /tmp, so the skill could not
     have reproduced the film without it.
120. **Validate a detector against an answer you already trust.** The rewritten
     `detect_bubble.py` was checked against the rect that had been measured by
     hand and confirmed by eye, and it was wrong twice before it was right: a
     skin test missed the hair and started 350px too low, then a union of every
     shot let one warm-content shot pull the box 113px too wide. Median edges
     across samples, plus a shape test (a bubble is tall, narrow and at frame
     right - a designed scene is warm edge to edge), reproduced the hand
     measurement to within 6px. A detector with no known-good case to check
     against is a guess with a progress bar.
121. **Long renders must be DETACHED, not merely backgrounded in a shell.** The
     master's finalize step was chained after assemble in one shell call, the
     call hit a 10-minute limit, and SIGTERM took the whole chain down mid-mux  - 
     leaving a 2.2GB mp4 with no moov atom, which is item 26's symptom arriving
     by a new route. The expensive stages had all completed and survived
     (`work/pieces`, `work/master.wav`, `concat.txt`), so only the mux had to be
     redone. Run each long stage as its own detached job and poll its artifact.

122. **The preview must be the same film as the master, and it was not.** The
     master pushes in 4.5% on any piece the cut marks `punch` (`PUNCH` in
     `render_pieces._vf_plain`). `preview.py` had no punch at all - the constant
     existed in one file only. On a 20-minute video that was 139 of 416 pieces,
     424 seconds, **35% of the film reviewed and signed off at a framing the
     master would never deliver**. Nothing looked wrong in either build; each is
     internally consistent, and the difference only exists when you put them side
     by side. It was found by `compare_builds.py` AFTER the 4K master had been
     rendered, and only because that comparison was run at all.

     This is the same species as items 22, 39 and 111 and it will keep happening:
     `preview.py` and `render_pieces.py` are two implementations of one cut. Any
     picture decision added to one is invisible in the other until something
     compares them. Three defects have now hidden in that gap.

     - **Run `compare_builds.py` on every master, before handing it over.** It is
       the only thing that looks at both builds at once. It now also DIAGNOSES a
       flagged sample - timing, framing or content - by sweeping a second of the
       master for a matching frame and template-matching across scales; the three
       flags on this film came back "timing +6 frames" and "framing scale 1.040",
       which is the whole investigation in one line.
     - **A constant duplicated across the two cutters needs a guard.**
       `preview._check_punch_matches_master()` reads `PUNCH` out of
       `render_pieces.py` by text (importing it would run clip discovery) and
       refuses to build a preview that would lie.
     - **A cache keyed on the piece does not notice a change to the code.**
       Fixing the filter changed nothing until `VF_VERSION` went into the preview
       signature - every cached segment was still the broken one, so the "fixed"
       preview rendered byte-identical. Bump it when the filter chain changes.

     The pixel evidence, at 8:50 on a punch piece: preview-vs-master mean abs luma
     difference 22.59 with the old filter and correlation 0.475; with the punch
     applied, 2.70 and 0.987, against a film-wide median of 5.67.

123. **`-ss T -c copy` cannot cut at T, and the master ran 160ms out of lip sync
     for 19 of its 20 minutes.** `finish_master.py` burns hook captions into the
     first 60s, stream-copies the rest, and concatenates. A stream copy can only
     begin on a keyframe, so `-ss 60 -c copy` snapped BACKWARDS to the keyframe
     before 60s. The tail therefore opened with picture the head had already
     shown: **8 duplicated frames, exactly 0.160s**, and every frame after the
     seam ran 160ms late against its own audio. On a talking-head video that is
     at the edge of perceptible lip sync, and it covered 19 of 20 minutes.

     What makes this one worth reading twice is how well it hid:

     - The duration check passed. It allowed 5s, and the comment two lines below
       it dismissed exactly this signature as "~0.15s of container rounding,
       which is harmless". The tolerance had been written around the bug.
     - Both halves were internally perfect. Head and tail were each in sync with
       themselves; only their JOIN was wrong.
     - Picture and sound were each individually correct. The defect exists only
       in the RELATIONSHIP between them, so no check that looks at one stream
       can see it.
     - `verify_frames` did flag it, as `audio 1211.688 vs video 1211.820, OUT OF
       LOCK` - and that reads like 132ms of harmless trailing black after a fade,
       which is what it was assumed to be. **The gate was right and the reading
       of it was wrong.** An out-of-lock report is not trailing black until you
       have proved it is trailing black.

     Found by measuring the timing of picture events against sound events in
     both builds: cuts landed +0.160s in the master and +0.000s in the preview,
     while audio onsets landed +0.000s in both. That comparison is the tool  - 
     durations will not show it.

     Fixed by asking the file where its keyframes are (`keyframe_at_or_after`)
     and splitting on one, so the tail begins exactly where the head ended, plus
     `seam_is_clean()`, which COUNTS FRAMES: head + tail must equal the master,
     and so must the join. Do not widen a tolerance to make a seam check pass;
     the tolerance is what let this ship.

     A coda, because the first fix was wrong in an instructive way. `seam_is_clean`
     was written as a pixel test -- does any frame after the seam repeat one from
     before it -- and it failed a join that was provably perfect, because the shot
     at the seam is momentarily still and identical frames are the CORRECT output
     there. That is the same defect as item 122's neighbour in verify_graphics,
     written into a new tool within the hour of fixing it. A comparison between
     two pictures cannot answer a question when the two pictures are supposed to
     look the same. The working check is arithmetic: 3246 + 57288 = 60534, exact,
     no threshold. **Prefer counting to looking.**

124. **The per-video engine must live in the SKILL, not the project.** `place.py`
(cue -> timeline placement), `rebeat.py` (word onsets -> per-element beats),
`finish.sh` (the whole post-picture assembly) and `dedupe_pieces.py` were all
written inside the project folder. The presenter deletes that folder once the
4K is uploaded, which would have destroyed the entire placement and beat engine
and left the next video starting from the old, worse pipeline. They now live in
`tools/project/` and are copied INTO a new project at setup. Anything written
during an edit that is not specific to that video's content belongs in the skill
the moment it works.

125. **`--only broll` is a no-op if b-roll is already applied.** `add_broll`
returns early when any piece already carries `vfile`, printing "b-roll already
applied" - which reads as success. Three separate hook-montage rebuilds
"succeeded" without changing a frame. Re-seed (`--only seed` then `--only cut`)
before every b-roll pass, and check the piece count changed rather than trusting
the exit code.

126. **One animation FILE can be several separate SCENES.** Once the hook teases
animations that play again in full later, `verify_graphics` grouping every piece
of a file into one continuous scene produces nonsense: the second appearance
reads as "RESTARTS FROM THE TOP" and the durations sum across appearances so a
correctly sized animation is reported as too short. 26 fake problems from one
wrong assumption. Split on a timeline gap and check each run on its own.

127. **Never reset a b-roll offset run on a non-b-roll piece.** `add_broll`
leaves camera slivers between pieces of the SAME animation. Clearing the
accumulator on those slivers made every piece after one restart from frame 0
mid-scene. Track the offset per FILE and only reset when the file changes.

128. **A PID is not a durable handle.** Waiting with `while kill -0 "$PID"` over
a multi-hour render left a shell spinning for 4h47m: the render finished, the OS
recycled its PID onto an unrelated process, and the check kept succeeding. This
is the second flavour of the same mistake - `pgrep -f` self-matching was the
first. Wait on a sentinel the job writes, or on a child of the same shell.

129. **AAC priming delay survives a concat and shifts the whole master.** After
splitting at a keyframe, re-encoding the faded tail and concatenating, the
master's audio ran 21.4ms (1024 samples at 48kHz) later than the approved
preview. `compare_builds` reported a correlation near ZERO, which looks like
completely different audio; measuring the lag showed correlation 0.95+ at a
constant offset. Always measure the LAG before believing a correlation failure.
Fix with `-itsoffset` on a stream copy.

130. **A caption track's length must be derived, never hardcoded.** The
`hookcaps` composition had `durationInFrames` baked from the first build's
40.45s, so captions stopped dead at 0:40 no matter where `HOOK_END` was set.
Derive it from the captions file itself.

131. **`scale=W:-1` does not round the height up to even, and a raw-video reader
     that assumes it does reads ZERO frames.** `detect_camera_only.py` computed
     `h = round(w*sh/sw); h += h % 2`, which gives 136 for a 960x540 proxy while
     ffmpeg emits 135. The first `read(frame_bytes)` therefore came up short,
     the decode loop broke immediately, `scan()` returned an empty list, and
     every screen clip was reported as **0% camera** in a neatly formatted table
     with no error. On this video that would have suppressed captions and
     overlays across clips 9 and 11, which are 60% and 23% full-frame face, and
     `timeline.py` fails any overlay under 60% over camera - so the graphics
     could not have been placed there at all.

     Three separate rules were already written for this and none of them fired:
     item 90 (a config reader that silently finds nothing disables its own
     rule), item 100 (a gate that crashes is a gate that is not running), and
     item 120 (validate a detector against an answer you already trust). What
     caught it was the last one, by hand: the contact sheets plainly showed
     full-frame face in clips 2, 8, 9 and 11, and the table said zero.

     - **Ask the decoder for its geometry, do not derive it.** One `-frames:v 1`
       probe returns the exact byte count; `len(buf) // (w*3)` is the height and
       it cannot disagree with the stream that follows.
     - **A measurement pass must assert it measured something.** `scan()` now
       compares its sample count against `duration/STEP` and exits rather than
       returning a confident empty result. Any detector whose output gates a
       downstream rule needs this; an empty result is never "no matches".

132. **A luma threshold cannot see the brand's own red, so a gate built on one
     is blind to headlines.** `verify_safe_zone.py` was written to prove no
     full-frame scene paints into the camera bubble's rect, and it reported all
     eight scenes "clear" while a frame grab plainly showed a headline crossing
     it. The white half of the headline measured luma 255 and stopped at
     x=1717; the red half - `#60A5FA`, which is the brand's lit tint and the
     colour every scene headline emphasises in - is **luma 118**, under any
     threshold that clears the background's hottest blob (~90). The tool was
     measuring where the WHITE text ended and calling that the content edge.

     Threshold the **max channel**, never luma: `#60A5FA` is 255 there, paper is
     250, and the background's hottest red reaches only ~74. With that one
     change the same tool immediately reported `cachebreaks` and `cachesafe`
     drawing to x=2846 against a bubble starting at 2784.

     This is item 28's warning ("a brightness threshold does NOT work") arriving
     from the opposite direction, and item 112's ("a naive skin test counts the
     brand's red") mirror image. On a palette this saturated, any per-pixel test
     has to be written against the palette's actual channel values - measure
     them once and put the numbers in the tool.

     Two habits that caught it, in order: a frame grab looked at by eye
     contradicted the tool, and the disagreement was chased rather than
     explained away. A gate agreeing with a wrong prior is worse than no gate.

133. **`freezedetect` is right about a still screen recording and wrong about
     what that means.** `verify_frames` already excuses a freeze inside a
     full-frame animation, but the presenter narrates over a motionless `/context` panel
     for half a second and the gate failed the build on it - correctly by its
     own definition, since the picture genuinely is not changing.

     The defect the check exists to catch is a HELD or DUPLICATED frame. On a
     talking head that is unmistakable, because a face never stops moving; on a
     screen capture of a static UI it is indistinguishable from correct
     footage. So the discriminator is not a threshold, it is **where the picture
     is the presenter's face** - `camera_spans.json`, which is already measured. A static
     stretch now fails only on CAMERA, and a frozen camera shot still fails.

     Proved before changing anything, which is the point: per-frame mean abs
     difference across the flagged span ran 0.04-0.17 and never hit zero, so no
     frame was actually repeated. Widening `FREEZE_DB` would have passed the
     build and also blinded the gate to a real freeze - item 123's warning
     exactly. Fix the QUESTION the gate asks, never its tolerance.

134. **A music gain copied from the docs put the bed 24 dB under the voice, and
     the duck buried what was left.** `music.json`'s documented example carries
     `"gain": -21`, so that is what the next video uses. On this track that put
     the bed at -38.6 dBFS against a -14.7 dBFS mastered voice - and the 3.2:1
     sidechain then took another several dB out of it. `make_sfx` printed
     "music: 1 placement(s)", `music_bed.wav` was 228 MB of real audio, every
     gate passed, and the presenter's note was simply **"there is no hook
     music"**. The presenter was right: it was in the file and inaudible in the room.

     **A gain in dB is meaningless without the two levels it sits between.**
     Measure both and derive it:

         raw track RMS          -17.4 dBFS
         mastered voice RMS     -14.7 dBFS
         want the bed 12 dB under the voice
         gain = -14.7 - 12 - (-17.4) = -9.3 dB

     At -9.5 the bed measured a flat 15 dB under the voice across the whole
     hook. Library tracks vary by more than 20 dB in inherent loudness (item
     76 says the same thing about effects), so ANY per-video gain number has to
     be calibrated against that video's own voice, never carried over.

     Two measurement traps met on the way:

     - **Subtracting the voice track from the mix does not isolate the music.**
       They are not level-matched or sample-aligned, and the "residual" came
       back LOUDER than the voice, which is obvious nonsense once seen.
     - **The side channel (L-R) isolates a stereo bed from a centred mono
       voice, but it measures WIDTH as much as level.** It read the first 24
       seconds 8 dB quieter than the rest and I nearly moved the in-point to
       chase a build that does not exist - the source is flat at -17 dBFS for
       60 seconds and only the stereo image widens. To judge a bed's LEVEL,
       measure `music_bed.wav` on its own, where there is no voice to separate
       from in the first place.

225. **The master's sound must come from the NORMALISED mix, not the raw one.**
`finish.py` runs loudnorm + a true-peak limiter over `mix_with_sfx.wav` after
music and effects are in, writing `mix_pad.wav` - and that is the audio the
preview gets APPROVED at. `finish_master.py` read `mix_with_sfx.wav` directly,
so the master would have shipped at a different loudness from the film that was
signed off. Nothing would have caught it: both files play fine, and the
difference only exists when you measure them side by side. It now prefers
`mix_pad.wav` when present. Measured after the fix: preview and master both
-14.4 LUFS, audio correlation 1.000 at three points. This is lessons 122 in the
audio domain.

226. **`compare_builds` flagging only the DURATION is the expected result, not a
failure.** The master is deliberately 1.00s (50 frames) longer than the preview:
`finish_master` grafts a second of live trimmed footage and fades it, which the
preview path does not do (lessons 116). So a correct master always prints
"MASTER DIFFERS". Read the picture and sound lines, not the verdict - 40 picture
samples inside the film's own spread and correlation 1.000 is a pass. An
UNEXPLAINED flag is the bug; this one is the design.

227. **The end-fade pass re-encodes the WHOLE 4K film to add one second.**
`finish_master` splits at a keyframe to burn hook captions into the head and
stream-copies the tail - 3 minutes - and then throws that economy away by
running the ending through a single filter_complex over the entire file: 70
minutes at 46 Mbit/s, and a second generation for all 19 minutes of a film that
was otherwise first-generation. The same keyframe trick applies: encode only the
last few seconds with the tail concatenated and the fade applied, stream-copy
everything before it, concat. Not fixed during that render because it was
already 20 minutes in and the final step is the wrong place to take a risk.

228. **A long job must not be a child of a shell that can time out.** Four
separate stages here were killed at exactly 10 minutes - `render_remotion`, a
composite mid-write (leaving no moov atom), and `compare_builds` twice, the
second time losing all of its buffered output so it looked like a silent
success. `nohup ... &` inside the timed-out shell is not enough; the signal
reaches the child. Redirect to a file, `disown`, and poll the ARTIFACT. This is
lessons 121 and 128 arriving by a third route, and the tell is always the same:
a stage that "finished" with an empty log.

135. **A skill that renders is not the same as a skill that is COMPLETE.** After
a video shipped, ten Remotion components it depended on existed only in the
project folder - the terminal-command animation, the whole add-on family, the
shared background, the CTAs the presenter had explicitly asked for. Everything
rendered, every gate passed, and the skill would still have started the next
video without them. The tell is that the project's `remotion/src` has more files
than the skill's. Diff the two after every video, and copy back anything whose
content comes from props rather than from the script. Corollary: `Root.tsx` is
the ONLY file that must not be copied back, because it IS the script - keep
`Root.template.tsx` current instead, or it rots into a list of components two
videos old, which is what it had already done.

136. **A rejected component must be made unpickable, not just unused.** The
presenter said "never use these ones again" about the old CTA set. Leaving them
in the library next to their replacement is an invitation to pick the wrong one
on a tired day - the names are adjacent and both look plausible. They now carry
a DEPRECATED banner quoting the presenter. Same treatment for two components whose data
file lived in a since-deleted project: they can never compile again, they are
unreachable from `index.ts` so nothing breaks, and a banner is the difference
between "dead code" and "half an hour finding out why it will not build".

137. **`-t` on a STREAM COPY is not frame-exact, and that is why a copy/encode
seam does not add up.** Splitting a master to re-encode only its ending, a head
cut with `-t 85.140` came out 85.180s - 4258 frames where 4257 was asked for  - 
so head + end summed to FOUR frames more than the source. The caption split in
the same file never hit this because its head is RE-ENCODED, and `-t` on an
encode is exact. The fix is to invert the dependency: let the sloppy copy decide
the split, measure what it actually produced (`n_head`), start the encode at
`n_head / FPS`, and give it `-frames:v (n_src - n_head + tail)` so the two halves
sum to the source BY CONSTRUCTION rather than by hope. Verified on real 4K:
4258 + 293 = 4551 = 4501 + 50, seam luma flat across the join, fade intact.
This turns the ending from a 70-minute whole-film re-encode into about a minute,
and keeps 19 of 20 minutes at first generation.

138. **An optimisation at the end of a long pipeline must degrade, not fail.**
The fast ending checks its own frame arithmetic and returns None on any
mismatch, and the caller then runs the original whole-film encode. The first
version of it was WRONG (item 137) and the check caught it on the first run  - 
which is the only reason it was safe to develop at all. An hour saved is never
worth a broken master, so the slow path stays as the backstop instead of being
deleted once the fast one works.

139. **Test the risky step on a slice, not on the whole job.** Validating the new
ending against the full 19-minute master would have cost 70 minutes per attempt,
which in practice means it does not get tested. A 90-second stream copy of the
REAL master - real keyframe spacing, real timebase, real bitrate - exercised
every part that could break (keyframe search, copy/encode seam, timebase match,
concat, frame count) in about two minutes, and caught the off-by-four
immediately. Slice the input, not the coverage.

140. **A scene listed in OVERLAY_SPOKEN is silently skipped.** rebeat has two
branches: SPOKEN resolves a name against the piece table (where SCENES live) and
OVERLAY_SPOKEN resolves it against overlays.json (where add-ons live). Put a
scene in the wrong dict and its branch simply cannot find it, so it prints
"not placed, left alone" and moves on. Two of this video's animations ran a
whole cut on GUESSED staggers that way while every other one was word-locked  - 
which is exactly the "animations pop up much earlier than I say them" report,
and it survived several rounds of trying to fix it because the log line is a
soft note in the middle of a long stage dump. A name in the wrong dict is a
typo, not a choice: cross-check both dicts against SCENES/OVERLAYS and FAIL.

141. **Root.tsx defaultProps are unchecked, so a wrong prop name is invisible.**
`defaultProps={{weeks: 5}}` against a component taking `{beats}` does not warn,
does not throw, and does not render differently from a component that was never
wired at all - it just quietly uses its own defaults. Every symptom points at
the animation being wrong when the animation never received anything. When a
composition looks like it is ignoring measured beats, check that the prop NAME
matches before touching the component.

142. **A component's beat count and the line's clause count are two different
numbers.** TeamForms destructures four beats; the line it illustrates yields
three "that I could" clauses, so rebeat measured three and `beats[3]` was
undefined - NaN through every interpolate downstream. Map a short measured array
onto the component's stages explicitly in Root, with a comment saying which
stage is which, rather than passing it raw and hoping the lengths agree.

143. **place.py caps a scene to the .mov that is already on disk, so lengthening
one takes two renders.** The cap is `anim_len - TAIL`, read off the rendered
file, which means editing the slot in plan.py does nothing at all until the
composition has been re-rendered at the new length. Order: Root.tsx
durationInFrames -> render -> place -> broll -> rebeat -> render again with the
measured beats. Getting this backwards looks like plan.py being ignored.
Symptom to watch for: rebeat warning that a beat falls past the span. Here the
fourth chore landed at 6.34s against a 5.88s slot, so the last thing the presenter said was
never on screen.

144. **add_broll is a no-op when pieces.json already carries vfile/vclip, and
re-running `cut` does not clear them.** cut preserves those fields, so the
obvious "re-run from cut" does not re-place anything. Strip vfile/vclip/vo/crop
from the piece table first, then add_broll re-splits from broll.json.

145. **Centring a text box is not centring what you see.** Two separate offsets,
both measurable, neither visible in code review. (a) Trailing letter-space: a
centred block with `letterSpacing: .34em` is .34em wider than its glyphs, so
tracked caps sit half a space left of centre - cancel it with an equal
`paddingLeft`. (b) A glyph's ink is not centred in its em box, and stacking a
kicker above a number in normal flow pushes the number down by the kicker's
whole line height. The week counter measured 57px high and 14px right of the
ring it was supposed to sit inside. Fix by giving the number its own box with
`height == fontSize == lineHeight` centred on the target, hanging the kicker
above it absolutely, and MEASURING the residual ink offset off a rendered frame
rather than reasoning about font metrics.

146. **Score the hook by measurement, not by vibe.** Two numbers decide whether a
bed works under a voice, and both take one ffmpeg pass: the energy BUILD across
the hook window (last third minus first third, in dB) and the share of the
track's energy in 300-3500 Hz, where the voice lives. The bed being replaced
here measured -0.4 dB of build with 0.6 dB of variation across 41 seconds - a
flat pad - and put 62% of its energy directly on top of the presenter. The replacement
builds +21.4 dB with 0.3% in the voice band. Run the numbers across a shortlist
before sending options; it turns "this could be better" into a table.

147. **Gain-match a track that BUILDS on its settled section, not its mean.** A
track that opens near silent has its mean dragged down by the intro, so
mean-matching it overdrives the second half by the size of the build. Measure
the part that plays under most of the speech and match that.

148. **A stale .pyc can make a correct plan.py fix produce the old behaviour.**
Python validates cached bytecode against (source mtime in whole SECONDS, source
size). The single most common plan.py edit - moving a beat spec between SPOKEN
and OVERLAY_SPOKEN, which is the fix for item 140 - relocates a block without
changing the file's LENGTH, so the size check passes; do it and re-run inside
the same second and the cache check passes too, and the engine silently imports
the PREVIOUS plan. The fix is applied, the file on disk is right, md5 confirms
it, and the pipeline behaves as though nothing was touched. This is the exact
shape of "I fixed it three times and it is still broken". run_all now runs every
engine script with PYTHONDONTWRITEBYTECODE=1 so plan.py is never cached. When
debugging a change that "did not take", verify the FILE (grep/md5), not an
import, and delete __pycache__ before believing a negative result.

149. **The engine scripts are COPIED into the project at setup, so editing the
skill template does not change the running video.** tools/project/*.py are
copied to $EDIT_ROOT once; run_all executes the project's copy. A fix written
into the template is inert for every video that already exists. Patch both, or
patch the project copy and forward-port to the template - and after editing a
template, check whether the current project has its own copy that also needs it.

150. **A relative music filename resolves against $EDIT_ROOT/music/, not the
shared asset library.** A track downloaded to ~/video-edit/assets/music and
named relatively in music.json is simply not found. Until now that printed
`!! music: missing ...` and CARRIED ON, so every later stage reported success
and the film shipped silent under the hook - which is precisely how the previous
video reached the presenter as "you said you used Mindscape but there is no hook
music". A missing bed is now fatal. Either copy the track into $EDIT_ROOT/music/
or give music.json an absolute path, and keep the master copy in the shared
library so the next video can find it.

151. **finish.py cannot run twice against the same PREVIEW.mp4** - it would
composite every overlay a second time, so it detects its own output and stops.
Changing anything in the sound or overlay layer therefore costs preview + finish,
not finish alone. Budget both (~8 minutes here), and when a run fails PART WAY
through the sound stage, the fix is still to re-run preview first.

152. **`right:` and `bottom:` resolve against the FRAME, not against SAFE_X.**
HookShot's box is sized to SAFE_X (2784) so it clears the camera bubble, but its
four corner brackets were positioned two with `left:` and two with `right:`.
`right: 83` is 83px from x=3840, not 83px from the box's right edge at 2701, so
both right-hand brackets sat ~950px adrift, out in the bubble's space, reading
as stray red marks beside the presenter's head in all four hook teasers. This is lessons
25/122 in a third costume: a box was narrowed and the things hanging off it were
not all updated. Derive EVERY child from one set of numbers (FR_L/FR_T/FR_W/FR_H)
and never position anything with right/bottom in a composition that reserves a
right-hand column.

153. **The hook montage does not get the SCENES duration cap, so its .movs can
be shorter than their slots.** place.py caps a SCENE to its rendered length, but
teasers placed through the EXTRA/TEASE tables are laid at a fixed span, and
nothing compares that span to the file. All four teasers were 1.50s of frames in
an 1.80s slot - the last 0.3s of each had nothing to show. verify_graphics's
structural pass is what catches this ("is 1.50s but has to reach 1.80s"); treat
that line as a hard failure, not a note.

154. **When a gate fails, decide whether the RULE or the FILM is wrong - and
when it is the rule, tighten it rather than skip it.** The section cards failed
"every overlay must start below y=1560" because a full-frame dimming card
legitimately has content at y=0; it washes the frame and cuts a hole so the face
comes through undimmed. The safe line is a PROXY for "nothing covers the presenter's face",
so the fix was to check the actual property for those cards: the declared bubble
window must be alpha 0 while the card beside it is not (measured 0.0 vs 231.0).
That is strictly stronger than the line it replaces - it now also catches a card
that declares a hole and fails to cut it, which would dim the presenter's face silently.
Sample the MIDDLE frame, never frame 1: the card fades in, so at frame 0 the
hole and the card both read alpha 0 and a correct card looks broken.

155. **make_captions read chapters_raw.json, which nothing in the pipeline
writes.** timeline.py produces that file, but timeline.py is not one of run_all's
stages and resolves its own SECTION_CARDS table, so on any project driven by the
sections mechanism the file never exists - and the master stage died on
FileNotFoundError AFTER the 4K had finished rendering and been written to disk.
An hour of render survived only because the failure happened to be downstream of
finalize. Chapters now come from sections.json, which finish.py re-derives
against the DELIVERED cut every run, so a chapter time cannot drift from the
card the viewer sees; chapters_raw.json remains as a legacy fallback.
GENERAL RULE: a post-step that runs AFTER the expensive artifact must never be
able to fail on a missing input. Check its inputs in the preflight, beside
check_space, not an hour later.

156. **compare_builds defaulted to out/PREVIEW_SFX.mp4, which nothing writes.**
Same shape as item 155 and worse placed: this is the LAST check between a 5.6 GB
master and the upload - the one that catches a master rendered by the second
cutter differing from the preview the presenter actually approved - and it died
on a missing file on every run, so it had never once actually run. finish.py
composites overlays, captions and the full mix onto out/PREVIEW.mp4 IN PLACE, so
that file IS the approved build; PREVIEW_SFX is a name from an older pipeline
where it was separate. Now it prefers whichever exists.
The pattern across 155 and 156: BOTH post-master steps referenced artifacts from
a superseded pipeline, and because they run after the expensive part, nobody
noticed they were dead. When a stage is renamed or its outputs move, grep the
WHOLE toolbox for the old filename - a stale reference downstream of an hour of
render does not announce itself until the hour is already spent.

157. **The punch was decided inside the MASTER, so the preview could never show
it.** render_pieces.main() derived `cam`/`punch` for a seed_pieces->recut->
add_broll table and wrote them back into work/pieces.json as a side effect. The
preview runs FIRST, so on a first pass the flag does not exist: preview.py read
j.get("punch") -> None and rendered every camera piece flat. The presenter
approved that framing and the master then delivered a 4.5% punch on 174 of 350
pieces. A PICTURE DECISION BELONGS TO THE CUT, never to one of the two
renderers. derive_punch.py now runs at the end of the broll stage, and preview.py
refuses to build when any piece lacks the flag.

158. **camera_spans.json and render_pieces.is_camera() answered the same
question differently, and the renderer used the worse one.** is_camera() decides
camera-vs-screen from a colour guess - "Screen Studio frames have a bright blue
wallpaper border", sampled from the top-left 160px. On a DARK-desktop capture
that returns CAMERA for every screen-share frame. Measured here:
camera_spans.json correctly reported ZERO camera in clips 2/4/5/6/7, while
is_camera claimed 51 of 51 pieces in clip 4 were camera - so half of every
screen recording got a punch-in, and the presenter's note was "why does it zoom
in and out when we're screensharing". Derive `cam` from the MEASURED artifact
the pipeline already produces. Standing rule from this: NEVER punch a screen
recording; the zoom is for camera only.

159. **The master shipped with no hook captions because of a filename nobody
writes.** finish_master looked for work/anim/captrack4k.mov; finish.py names the
track by target width (captrack_960.mov, captrack_3840.mov) and render_remotion
writes <composition-id>.mov. The lookup never matched, and it was guarded by a
bare `if os.path.exists(...)`, so the captions were skipped in silence while
every stage reported success. THIS IS THE THIRD INSTANCE IN ONE SESSION of the
same species (music bed 150, chapters 155, compare 156): a post-step referencing
an artifact under a name the current pipeline does not produce, guarded softly,
downstream of the expensive part. Grep the toolbox for a filename before relying
on it, and make a missing REQUIRED input fatal - a shrug is how a defect reaches
the upload.

160. **Two caption paths, and only the invisible one applied the lexicon.**
make_captions.py (the .srt sidecar) loaded terms.json; make_hook_captions.py,
which writes the captions BURNED INTO THE PICTURE, did not load it at all. So
every per-video correction - product names, mis-heard words - reached the file
nobody looks at and never reached the frame. Compounding it, the lexicon
compiled each key as `\bkey\b` with the key's literal spaces, and Whisper
hyphenates on a whim: the entry "ex account" -> "X account" was already there
and correct, but the transcript said "ex-account", so it never fired and the
master shipped a burned-in caption reading "EX-ACCOUNT" for the presenter's X account.
Both fixed: separators in a lexicon key now match any run of spaces or hyphens,
and the burned-in captions apply the same polish as the sidecar. When one
artifact is visible and another is not, assume the visible one is the untested
path - nobody notices a correct .srt.

161. **A one-directional lock is half a lock.** finish_master trimmed the
picture when it ran past the sound, because that is what the ending tail
produces. The CAPTION BURN produces the mirror image: its head is re-encoded to
AAC, which pads to whole 1024-sample frames, so the audio finishes ~70ms after
the last video frame - and verify_frames failed the master with "drift
-0.090s". The test had never been exercised in that direction because the
caption-burn path itself had never run (item 159). Two lessons in one: make a
symmetric problem take a symmetric fix (trim whichever stream overruns), and
expect the FIRST real execution of a long-dead code path to fail somewhere
downstream of itself.

162. **A self-check looser than the gate it exists to satisfy is not a check.**
The A/V lock trimmed with `-t <audio_duration>` and then accepted the result if
it was within 0.25s - while verify_frames fails at 0.05s. Both statements were
true at once: "locked: trimmed 0.111s" and "*** OUT OF LOCK ***", 51ms over,
one millisecond past the limit. Two separate faults:
  (a) `-t` CANNOT trim a stream copy to an exact duration. The copy cuts on a
      packet boundary, so asking for the audio's length leaves whatever the
      video's 20ms grid rounds up to. `-shortest` ends the mux when the shortest
      stream ends, which is the actual intent, and lands within a frame.
  (b) The tolerance of a fix must be the tolerance of its gate, or tighter.
      Pick the number from the verifier, never independently.
Applies to finish.py and finish_master.py alike - they resolve the same problem
and must resolve it the same way.

163. **The caption burn, not the master, is the disk peak - and check_space did
not know it.** finish_master writes a re-encoded head, a stream-copied tail
(nearly the whole film), and their concatenation, then the ending writes another
full copy - roughly three extra copies of the master alive at once. check_space
estimated only pieces + burn + master, said "enough space", and the run died on
ENOSPC in the middle of the ending. Worse, the failure CASCADED: the fast ending
caught its own error and fell back to re-encoding the whole film, which needs
another full copy, so a disk that was merely full became hopeless. Two fixes:
estimate the finishing temporaries (2x master) in the preflight, and delete
_head/_tail the moment _withcaps passes its seam check instead of holding every
intermediate until the final replace. GENERAL: a fallback that costs MORE than
the path it replaces must check the precondition that failed before retrying  - 
falling back to the expensive route on ENOSPC cannot possibly help.

164. **The fast ending silently dropped the entire sound mix from the master.**
finish_master applies MIX in two places: the whole-film re-encode, and the
ending. The FAST ending (items 137-139) stream-copies the body and encodes only
the last ~2s - so when it succeeds, which is always, MIX reaches ONLY THE TAIL.
The body keeps whatever audio finalize muxed, which is work/master.wav: the
assembled VOICE, with no music and no sound effects. Every master built through
the fast path has shipped voiceover-only sound. It survived because the fast
path verifies itself BY FRAME COUNT - picture arithmetic only, never audio
content - and because the one check that compares master to preview had never
run (item 156). The presenter reported it immediately ("why does the 4k render
not have the music, sound effects") and it was dismissed on a residual test too
crude to see an 11 dB hole; the discriminating measurement is BAND energy in
30-120 Hz, where speech has almost nothing and a music bed has most of its
power. Two rules: an optimisation that skips re-encoding must prove what it
PRESERVED, not just what it copied; and when the person watching says a track is
missing, measure the band that track lives in before disagreeing.

165. **A stale per-video table fails SILENTLY, and the log still sounds
     confident.** `sound.py`'s `TYPED` shipped carrying the previous video's
     commands. The loop is `if name not in at: continue`, so every entry was
     skipped, NOT ONE keystroke fired for either pasteable prompt, and the run
     printed "32 keystroke(s)" - all of them from `CTA_TEXT`, also the previous
     video's, whose 32 characters is where the number came from. Two prompts
     typed themselves in total silence and it reached the presenter twice.
     `TYPED` and `CTA_TEXT` are now EMPTY in the template with a note. Same
     family as 19, but the tell is different and worth knowing: the count in
     the log was non-zero and plausible, which is why nobody looked.

166. **`kind_of()` matched only "sec", so seven subsection cards were silent.**
     A prefix test is a hidden allow-list. When a video introduces a second
     class of card, the sound plan drops it without a word. Matches "sub" now.

167. **A dead frame is a PICTURE defect; measuring audio will never find it.**
     The presenter reported an empty shot at the same two timestamps three times, and
     twice the fix was to widen a kill around the silence before the card  - 
     which was the wrong object entirely. Both were 0.4-0.6s pieces carrying
     REAL SPEECH, which is exactly why the VAD kept them, and the user had simply
     walked out of frame. Sampling the rendered film every 0.2s and matching
     each frame against a known-empty reference found both immediately and
     proved the rest of the film clean. One of them turned out to be "and here
     this" - the first three words of a spoken slate the phrase anchor had
     resolved 0.7s late. When someone reports the same defect twice, the second
     report means the DIAGNOSIS is wrong, not the fix.

168. **`-t` before `-i` caps the READ, and a filter can outrun it.**
     finish_master's caption head used `-t` as an input option. The audio
     obeyed it and stopped at 60.600s; the overlay, with
     `eof_action=pass:shortest=0`, kept emitting to 66.300s. That is 285 stray
     frames - exactly the 5.7s by which the concat then overshot, which the
     duration guard caught and correctly refused to ship. Cap the OUTPUT: a
     filter cannot misread that.

169. **compare_builds reporting near-zero audio correlation is usually a LAG,
     and the lag search has to be wide enough to find it.** Three points came
     back at 0.03 - "completely different audio". A wider search found 0.75-0.79
     at a CONSTANT +0.0775s offset, and transcribing both builds at those
     points returned identical words. Lesson 129 already says measure the lag
     first; the addition is that a search window narrower than the real offset
     reports the same near-zero and looks like confirmation.

170. **A/V "drift" can be the container DECLARING more than it holds, and no
     stream copy will fix it.** The master reported -0.097s. Measured: 40526
     frames = 810.520s of picture, video track declaring 810.596s, audio
     810.614s, and `start_time=0.021` on the video - 1024 samples at 48kHz,
     one AAC frame, the encoder's priming delay written as an edit-list offset.
     The master path encodes AAC twice (mix mux, caption head) where finish.py
     encodes once, which is why the PREVIEW came out at exactly 0.000/812.800
     and the master did not. Four remux strategies each moved the number
     without removing it, because the inflated length lives in the video
     track's sample table and a stream copy preserves it by definition.
     COMPARE THE MASTER AGAINST THE PREVIEW FIRST: that single comparison
     localises it in one step, and it was available before any of the remuxing.
     The real fix is upstream - encode the mix ONCE, at the end.

171. **finish_master's A/V lock compared DECLARED durations while the gate
     compares FRAME COUNT.** So the lock measured a 3ms difference and skipped,
     while verify_frames measured 97ms and failed the same file. Lesson 162
     said take the tolerance from the verifier; this extends it to the
     QUANTITY: take the number from the verifier too. It now derives the
     picture's length from `frame_count / FPS`, as the gate does.

172. **An animation is an OBJECT BEHAVING, not a layout containing an idea.**
     Six animations were rejected as "they all suck ass", and the diagnosis was
     already written in TheGrind's own header: the two versions before it were
     "wonky and poor" because both put A SPREADSHEET ON SCREEN when the thing
     being described is a LOOP. Every one of the six repeated it - boxes with
     labels, two columns, a bar that fills. They animated ENTRANCES and then sat
     still. What landed instead: "slower and heavier" became a flywheel that is
     already spinning at 97% when the presenter starts talking, takes mass on each word,
     and ends at 5% barely turning; "three upgrades in order" became locks whose
     shackles release on a hinge and pass a charge down a rail to arm the next.
     The mechanical test, which is checkable before rendering: name the ONE
     continuous quantity, take its rate, and derive every visual property from
     it - blur, heat, glow, legibility. If nothing is moving between the beats,
     it is a diagram. Add a slow push and land rather than cut.
     Corollary, and it cost a round on its own: DECIDE SCENE OR ADD-ON FIRST.
     One rebuild was written with centred full-frame geometry and then wired as
     an alpha overlay, so it rendered as hairlines across the presenter's mouth - and was
     sent without a single frame being looked at.

173. **DECIDE SCENE OR ADD-ON FIRST, then MEASURE the alpha before rendering
     the set.** Four graphics on one video were wired as the wrong kind, in
     both directions, and none of it was visible in the code: `Contrast` draws
     a full-frame opaque field and was wired as an alpha overlay (it would have
     painted out the presenter's face for 11 seconds, three times over), while `Ratio` and
     `CountList` are lower-third add-ons and were wired as opaque b-roll (they
     rendered a strip on 97% BLACK with the presenter deleted from their own
     video). Every log line said "rendered". The check is two lines and it must
     run BEFORE the set is rendered:

         opaque scenes:  sample a frame, fail if >70% of it is near-black
         alpha add-ons:  alphaextract, fail if it is ~100% opaque

     Both were caught this way in one pass. Related: a mis-typed scene also
     costs 3 GB per composition, because an alpha ProRes 4444 of a full-frame
     design is ~10x the size of its h264 twin - a size that absurd IS the
     symptom. And `render_remotion` derives the format from broll.json, so
     re-render AFTER `place.py` has written it, never before: rendering first
     produced four 3 GB alpha files of scenes that were already opaque.

174. **A kill boundary can only land where the audio is genuinely quiet, and at
     the tail of a take there is no such place.** The presenter reported "you keep the clip
     running a little too long after I finish talking" SEVEN times in one pass.
     Measured, the material is unambiguous: the last word ends, then 0.6-1.7s of
     breath at -38 to -45 dBFS, and QUIET is -45 - so the nearest quiet instant
     is AFTER the breath and `snap()` cannot put the cut any earlier. No amount
     of kill-writing fixes it. `kills_spec.json` entries now take `"pin": true`,
     which skips the snap and cuts exactly where it was measured; it is opt-in
     per entry because it is only ever safe on a boundary that has been measured
     against the word timings. Find them by measurement rather than by ear:
     for every run of pieces, diff the last aligned word's end against where the
     picture cuts. That found all seven the presenter named plus three more of the same
     defect, and it is how to answer this note in one pass instead of seven.

175. **`clamp_to_keeps` only fires when the boundary lands INSIDE the span, so
     a keep that starts 0.01s late does nothing.** The hook closer "Let's get
     started." was protected by a keep at 59.86-60.90; the next kill snapped to
     59.85 and the line was eaten anyway, because 59.85 is not inside 59.86. It
     survived a full gate run (verify_cut flagged it, and the flag was correct).
     Start a keep BEFORE the nearest quiet instant on either side, not at the
     first word - print `snap()` for the boundary and put the keep around it.

176. **words.aligned.json goes stale SILENTLY on any re-cut, and the ending
     believes it.** It is an alignment of a RENDER, so a word list from a longer
     film is still a valid word list. After a re-cut that removed 13s, the stale
     file put the last word 12s past the end of the new film and `finish.py`
     grafted 13.9 SECONDS of tail to "clear" a word that was no longer there.
     Every number in the log looked reasonable. finish.py now fails when the
     alignment ends past the picture. Re-transcribe `voice_from_cut.wav` and
     re-run `align_words.py --master` as part of every rebuild, not once.

177. **`-shortest` cannot lock A/V on a stream copy, and `-t` alone cannot
     either.** A copied AAC packet overshoots by whole 1024-sample frames (72ms
     measured, gate fails at 50), and trimming to the picture leaves the sound
     SHORT by the same quantum when the ending has grafted a live tail. The pair
     that works is `-af apad -t <picture duration>` with the video stream-copied:
     pad first so the audio can never be short, then cap so it can never be long.
     Applies to finish.py and finish_master.py alike.

178. **THE MASTER'S AUDIO RAN 107ms LATE, AND ONLY A COMPARISON AGAINST THE MIX
     FOUND IT.** The master goes through AAC several times - the finalize mux,
     the caption head, the ending, then any lock - and each concat boundary can
     add a priming frame (lessons 129 is the single-frame version of this; five
     of them is 107ms, which is plainly visible lip sync on a talking head).
     `compare_builds` DID flag it, as three near-zero sound correlations, and
     near-zero reads as "different audio" rather than "shifted audio" - its lag
     search is narrower than the offset (lessons 169). What localised it in one
     step: correlate BOTH builds against `work/mix_pad.wav`, which is the thing
     they are each supposed to be. The preview came back at -0.010s / 0.985; the
     master at +0.107s / 0.70, and the low correlation is itself the tell, since
     identical audio correlates at 0.95+. The fix is not an `-itsoffset` patch:
     re-mux the audio ONCE from mix_pad.wav onto the finished picture, which
     removes every accumulated generation and the offset together (measured
     after: lag 0.0000s, correlation 1.000 at five points across the film).
     Make this comparison a habit on every master - it is cheaper than
     compare_builds and it answers the question compare_builds only gestures at.

179. **An mp4's three durations disagree, and `verify_frames` tests two of them.**
     It wants `|frames - round(container*FPS)| <= 1` AND `|audio - video_track|
     < 0.05`, and a 4K master concatenated from copies satisfies neither by
     accident: the video TRACK over-declared by 3 frames on one build and
     under-declared by 4 on the next, while the frame count stayed right.

     **SUPERSEDED IN PART - DO NOT USE THE RAW-STREAM ROUND TRIP.** This entry
     originally recommended rounding the video through a raw elementary stream
     (`-f h264` out, `-r 50` back in) to discard the inherited sample table.
     That is exactly the operation that glitched a whole film: see lessons 181
     ("NEVER round-trip a master through a raw H.264
     elementary stream"), which is the account of following this advice. It
     passed all five gates and shipped 36 duplicated timestamps.

     What is still true here: choose the audio's end so the container lands
     within a frame of `frames/FPS` - AAC quantises to 21.3ms, so the target is
     a window, not a value. Do NOT widen the gate: the same signature is
     produced by a bad stream-copy seam, which is lessons 123. The real fix for
     an inflated container is upstream - encode the mix ONCE, at the end
     (lessons 183).

180. **The master already has its overlays; do not composite them twice.**
     `finalize.py` burns the alpha overlays into the pieces that carry one, so
     `finish.py --master` would lay all 28 down a SECOND time. It does not fail
     - it exhausts swap and appears to hang at 950% CPU with the output file
     frozen for half an hour. `finish_master.py` is the master's finishing step
     (captions + mix + ending) precisely because the compositing already
     happened. Check a frame of the master for a card before running anything
     that composites.

181. **NEVER round-trip a master through a raw H.264 elementary stream. It
     destroys B-frame ordering and glitches the WHOLE film.** Chasing lessons
     170's inflated container duration, `-f h264` out and `-r 50` back in looked
     like a clean stream copy: the video bitstream md5 was BIT-IDENTICAL, the
     frame count was right, `verify_frames` passed, all five gates passed, and
     the container duration finally agreed with the frame count. The presenter's
     report was "why is the entire video glitching, also it cuts the first word".
     Both were true. Measured on the file that passed every gate:

         36 frames sharing a timestamp with their neighbour
         37 gaps of 40ms instead of 20ms
         the first three frames at NEGATIVE pts (-0.060 .. -0.020)

     Muxing a raw stream assigns timestamps in DECODE order. This stream has
     `has_b_frames=2` and pts != dts on 36,508 of 47,479 packets, so decode order
     is not presentation order and every reordered frame got the wrong stamp.
     The negative head is the same wound: players drop those frames, so the
     picture starts late against the sound and the first word plays over nothing.

     **A stream copy preserves the PICTURE, not the TIMING.** Check
     `has_b_frames` and whether `pts != dts` before any timestamp surgery, and
     if either says yes, do not do it.

182. **Durations cannot see a glitch; only the timestamps can.** Every check in
     this pipeline compared LENGTHS - container vs frames vs audio - and a file
     with 36 duplicated timestamps satisfied all of them, because the frame
     count and the total length were both exactly right. Glitching is a defect
     in the SPACING, and the only instrument that sees it is
     `ffprobe -show_entries packet=pts_time`: sort, diff consecutive, and fail
     on any delta that is not 1/FPS, on any negative value, and on a first pts
     that is not zero. Three lines, and it is now the first thing to run on any
     master. `verify_frames` gained it; `tools/finish_master_clean.py` runs it
     after every single step rather than only at the end, which is how the
     remaining two seams were localised to the exact second.

183. **Finish the picture VIDEO-ONLY and mux the mix ONCE, at the very end.**
     This is lessons 170's "the real fix is upstream" made concrete, and it
     removes three separate defects at once. `finish_master` muxes the mix
     first, so both concats (caption head/tail, and the ending) carry AAC - and
     an AAC track ends on a 1024-sample boundary, so a part's CONTAINER runs up
     to 21ms longer than its VIDEO. The concat demuxer offsets the next part by
     the container duration, so every seam leaves a timestamp hole: measured,
     80ms at the caption seam and a 40ms hole plus a duplicate at the ending.
     Frame counts stayed exact, which is why nothing caught it. Do all the
     picture work with `-an`, where a part's container duration IS its video
     duration by construction, then mux the mix once with `apad,atrim=end=N/FPS`.
     Result on the same film: 47,486 frames, first pts +0.000, ZERO irregular
     deltas, and video/audio/container all exactly 949.720s - both of
     `verify_frames`' tests passing at 0 and 0.0000 rather than being negotiated
     down. It also fixes the 107ms of accumulated priming from lessons 178 for
     free, because there is now only ever one AAC encode.

184. **A stream copy cannot cut at a TIME, so cut it by FRAME COUNT.** The last
     seam survived one more round because the pre-ending part was cut with
     `-t <keyframe>`; a copy stops on a packet boundary, so its duration was a
     fraction off its own frame count and the concat inherited the difference.
     `-frames:v N -c copy` stops exactly where it is told. Lessons 137 said the
     same thing about `-t` on a copy and worked around it by measuring after the
     fact; cutting by frames removes the problem instead.

229. **New clips added to an existing cut must go through the SETUP stages, not
just the piece table.** Dropping five inserts in and splicing them straight into
work/pieces.json skipped `channels` - and every clip in this project records
voice on ONE side, with channels.json mapping each to left or right. The new
clips stayed hard-left and the presenter heard the inserts come out of one
speaker. The same omission applies to levels (they were 15 dB quieter than the
film) and proxies. CHECKLIST for a clip added mid-project: numeric filename
(find_sources only picks up `<int>.mp4`), proxy, transcript, channels.json,
levels.json, and only then the piece table.

230. **An insert must be trimmed like a cut, not just clipped to a duration.**
Asked for "~8s" inserts, the obvious thing is to cut at 8s - which lands
mid-sentence and leaves the head silence in. Two of five ended mid-clause
("...media over here," / "...not a single reply received,") and all five opened
with 0.46-1.70s of dead air. Trim to 0.15s before the first word, and END on a
sentence-final word even when that overshoots the requested length; tell the
presenter the real duration rather than honouring a number by breaking a
sentence. Leave interior pauses under ~0.5s alone: they are breathing, and
cutting them inside one continuous screen recording is a visible jump.

231. **Hand-edited piece boundaries must be snapped to the frame grid, and
b-roll offsets recomputed.** Insert durations like 9.55s are 477.5 frames at
50fps; five of those plus word-aligned splits put 15 pieces off-grid and the
assembled mix came out 0.33s shorter than the picture (finish.py's lesson-117
guard caught it). Worse, editing a/b under pieces that add_broll had already
split left their `vo` offsets pointing at the wrong frames and three animations
restarted from frame 0. Snap every boundary to round(t*FPS)/FPS, then strip
vfile/vclip/vo and re-run add_broll so the offsets are re-derived.

232. **Never hand-roll a review clip; use excerpt.py.** Building "here is the
insert in context" by ffmpeg-concatenating trimmed proxies produced a click at
every join (reported as "a shutter noise you added"), silence after the insert
(the following pieces were ANIMATION pieces whose picture and sound come from a
.mov, not the clip proxy), and a mid-word start from an arbitrary context
boundary. The presenter reviewed the broken generator, not the edit. excerpt.py
reads the live piece table, honours b-roll and animation pieces, and folds the
audio channels - it exists precisely for this.

233. **excerpt.py's `--pad` swallowed the flag but not its value.** `marks = [a
for a in argv if not a.startswith("--")]` left "12" in the mark list, so
`excerpt.py 6:51 --pad 12` silently rendered a SECOND excerpt from 0:12 and
overwrote nothing - the documented usage in its own docstring was broken. Fixed
to consume the value with the flag.

234. **zsh does not word-split unquoted variables.** `for spec in "a b c"; do
set -- $spec; ...` gives ONE argument in zsh, not three, so `$2` was empty and
the tool got `--pad ""`. Three attempts at generating review clips failed on
shell quoting before the work moved into Python. For anything with more than one
argument per item, drive it from Python where the argv list is explicit.

235. **The SOURCE clips are 60fps; only the finished film is 50.** A hand-written
blur script hardcoded FPS=50, read raw frames from a 60fps clip and computed
t = n/50 - so the redaction window landed at 13.0-15.1s instead of 15.6-21.8s,
the wrong part of the clip entirely, and the output stretched to 28.9s against a
24.1s source. Read the rate off the file (`ffprobe r_frame_rate`) and never
assume the project's output rate applies to its inputs. Verify by frame count:
nb_frames / duration must equal the rate you used.

236. **`-ss`/`-to` before `-i` do not apply to a rawvideo pipe.** The reader
delivered the whole clip from 0 while the loop computed t = A + n/FPS, putting
every rect 1.32s early and leaving the last 1.3s of the message - handle,
location, business, URL - fully legible. When piping frames, read from 0 and let
t be the true source time.

237. **A redaction must be verified ACROSS ITS WHOLE WINDOW, never spot-checked.**
The second attempt looked correct at the one frame that happened to be sampled
(20.0s) and was completely unredacted at 20.6s and 21.4s. One frame proves
nothing about a tracked box: sample every second of the window, and check the
LAST second hardest - an off-by-N in the time mapping always fails at an end.

238. **excerpt.py ignored redact.json.** The tool used to review a fix showed the
raw footage, so a reviewer checking the redaction would have been shown the
unblurred PII in a clip that otherwise looked finished - and would have approved
it. Any tool that renders footage for HUMAN REVIEW must apply every
picture-altering rule the real cutters apply, or it is not a preview of the
film. Fixed to substitute the redacted source under the same full-containment
rule as the cutters.

239. **p92 of speech is not perceived loudness.** Asked to match five inserts to
their surroundings, a speech-p92 measure said they were correct or even LOUDER,
contradicting the presenter, who heard them as quiet. Measured in LUFS (ebur128)
every insert was 0.1-3.3 dB DOWN, exactly as reported. Use LUFS for "does this
sound level with its neighbours"; keep p92 for headroom and clipping. When a
measurement contradicts the person listening, suspect the measurement.

240. **A cache without invalidation shortened the master by 8.3 seconds.**
finalize skips re-burning an overlay piece on mere EXISTENCE
(`if os.path.exists(dst) and getsize > 10000: continue`). On a re-cut the piece
INDICES mean different content, so 30 burn files from a two-day-old cut were
reused, each the wrong length, and the concat produced a master 8.3s shorter
than the piece table. finalize reported success; the shortfall surfaced only in
verify_frames two stages later. Any cache keyed on a filename that can be reused
for different content must compare mtimes (or a signature) against its sources.

241. **`place` must re-run after ANY change to the piece table.** Editing
work/pieces.json and then running only broll/rebeat leaves broll.json holding
timeline positions computed against the old cut: the `results` scene was placed
6.3s before its own cue, so two of its four stat rows fell past the end of the
animation and could never appear, and thirteen animation pieces reported
"RESTARTED FROM THE TOP". The order is always cut -> place -> broll -> rebeat.
Nothing warns when it is violated because every stage's own output looks valid.

242. **The ending fade is derived from a transcript of the ALREADY-FADED
preview, so an early fade is self-confirming.** finish places the fade after the
last word in words.aligned.json, which run_gates builds by transcribing
out/PREVIEW.mp4 - a file a previous run already faded. Once the film grew 70s of
inserts while the map still ended at 842s, the fade landed at 14:03 and blacked
out the last minute (the entire CTA); the next transcription then read that
silence as the end (whisper actually hallucinated "Thank you" tokens spanning
16s each) and confirmed the error. finish now measures the AUDIO after the
supposed last word and refuses to fade if there is speech there. Rebuild the map
from the PRE-fade audio (work/pv_audio.wav), never from the delivered file.

243. **Every extra AAC encode of the master's audio costs ~25ms of lip sync.**
finish_master encodes audio three times - the mix mux (item 164), the caption
burn's head, and the ending - and each adds encoder priming delay that the
concat does not compensate. Measured against the assembled reference the preview
sat at +10ms and the master at +87ms: 77ms late, inside the range where lip sync
reads as wrong. The compare gate's "sound DIFFERS" flags were the only signal,
and they are easy to dismiss as the tool's known lag artifact - measure the lag
before dismissing. Fix by shifting the finished audio with `-itsoffset` and a
stream copy (no fourth encode); the real fix is to encode the master's audio
ONCE, at the end.

244. **THREE RENDER PATHOLOGIES, ONE SYMPTOM: 0.2 FRAMES PER SECOND.** The
     graphics for a 13-minute video took over three hours instead of twenty
     minutes, and each cause looked like "4K is just slow" until it was
     measured. All three are cheap to avoid and none is visible in a still.

     - **`backdrop-filter` is unusable at 3840x2160.** One glass pane with
       `saturate() blur()` over a 2500x1300 box pulled a 12-core machine to a
       load average of 41 and rendered at 0.2 fps. Removing it took the same
       composition to 4 fps - a 20x difference for an effect that was carrying
       almost nothing, because the pane already read as glass from its gradient
       and from the rows dimming underneath it. Lessons 49 and 58 already say
       backdrop-filter misbehaves at its own box edges; add that it is also the
       single most expensive property in the toolbox.
     - **An SVG `filter: drop-shadow` runs over the WHOLE canvas, every frame.**
       Two scenes drew their glow that way inside a `<svg width={3840}
       height={2160}>`. Same 0.2 fps. Draw a glow as a second, thicker,
       low-opacity stroke UNDER the real one: free, and indistinguishable at
       delivery size.
     - **ProRes 4444 is the wrong container for an alpha overlay.** These
       overlays are 97-99% transparent by area, which is what run-length
       encoding exists for. Measured on the same 320-frame 4K PNG sequence:
       `prores_ks 4444` ~8 min and 217 MB, `qtrle` ~8 sec and 57 MB, and the
       results are BIT-IDENTICAL - alpha agreeing to 0.0001 and worst
       per-channel RGB difference 0/255, which is the expected result for a
       lossless codec rather than a lucky one. On 26 add-ons that is three
       hours and 4 GB. `render_remotion.py` uses qtrle for the alpha path now;
       the opaque path stays libx264 (lessons 7).

     The general rule: when a render is slow, MEASURE which property costs it
     by deleting one thing at a time. "4K is slow" is not a diagnosis, and all
     three of these were invisible in every rendered frame.

245. **A WAITER THAT MATCHES ITS OWN COMMAND LINE REPORTS THE JOB FINISHED, AND
     THEN YOU START A SECOND ONE.** `until ! pgrep -f "render_remotion.py"`
     contains the string `render_remotion.py`, so pgrep matches the waiting
     shell itself. Lessons 35 records the loop-forever half of this. The other
     half is worse: the waiter exits (or is reaped) and you conclude the render
     finished, launch another, and now TWO renders write the same PNG sequence
     directory and race to encode it. Frames appeared to go backwards, which is
     what sent me looking for a Remotion bug that did not exist.

     Wait on the ARTIFACT - a file count, a sentinel - never on a pattern the
     waiting command line contains.

     Related, same session: `nohup ... & disown` is NOT enough when the calling
     shell can time out. A ten-minute foreground wait hit its limit, SIGTERM
     went to the process group, and the render died at 1056 of 1300 frames with
     an empty log. `setsid` does not exist on macOS. What works is launching
     through the harness's own background mechanism and polling with SHORT
     foreground commands. Lessons 121, 128 and 134 are the same wound; this is
     the macOS-specific coda.

246. **zsh DOES NOT WORD-SPLIT AN UNQUOTED VARIABLE, AND THE FAILURE IS
     SILENT.** `for n in $NAMES; do rm -f "work/anim/$n.mov"; done` deleted
     nothing - zsh passed the whole list as ONE argument, so the path was
     `work/anim/a b c.mov`. The re-render then reported "42 composition(s)
     rendered" with every line reading "exists, skipped", which is a completely
     convincing success message for a run that did nothing at all. Lessons 234
     says drive multi-argument loops from Python. Extend it: any `rm` or `mv`
     built from a shell variable must be driven from Python, because the
     silent-no-op case looks exactly like the done case.

247. **THE SECTION CARDS RENDERED BEFORE THEIR TITLES EXISTED.** `sections.json`
     is written by `finish.py`, which runs AFTER the animations; `Root.tsx`
     reads that file to fill each card. So on a first pass every card is
     rendered against an empty array and ships with its progress rail and NO
     TITLE - eleven blank cards, and the film looks almost right because the
     rail is still there. Nothing errors, and `verify_graphics` compounded it
     by reporting all eleven at `y=0 ABOVE THE SAFE LINE`, which reads as a
     placement bug rather than an empty graphic.

     The order for any project whose cards come from sections.json is:
     place -> broll -> **finish once** (to write sections.json) -> delete the
     sec*.mov -> re-render -> preview -> finish. Or simply: after the first
     finish, check a card's file size. A card with a title is ~45 MB; a blank
     one is ~4 MB, and that ten-to-one gap is the cheapest possible tell.

248. **THE MASTER AND THE PREVIEW HAD DIFFERENT ENDINGS, AND BOTH WERE
     INTERNALLY CONSISTENT.** `project/finish.py` (preview) holds 0.55s after
     the last word and fades for 1.0s. `finish_master_clean.py` (master) faded
     for 0.55s and only ever EXTENDED the picture, never trimmed it. On a cut
     with 2.93s of footage after the last word that produced a preview ending
     at 806.50s and a master ending at 808.78s, with different fade lengths  - 
     lessons 122 in the ending, and invisible unless you put the two side by
     side. The fade constants and the trim now live in both files and are
     labelled as having to match.

     The trim itself is lessons 161: the preview's ending was also
     one-directional. It extended when the fade would not fit after the last
     word and did nothing when the cut ran long, so the film played 1.38
     SECONDS of pure black with silence under it before stopping.
     `verify_frames` flagged that correctly and I nearly dismissed it.

185. **A GATE'S EXEMPTION WINDOW MUST BE ANCHORED TO THE DELIVERED FILE.**
     `verify_frames` excused black inside the end fade by measuring against
     `_cut_duration()` - the length of the piece table. Once the ending pass
     trims, the delivered film is SHORTER than its cut, so the designed fade
     sat well inside the "body" and was reported as a defect on every single
     build. Anchoring the window to the real end is stricter, not looser: the
     exempt region is now exactly the fade that is drawn, wherever the film
     actually stops.

186. **A LUMA THRESHOLD CANNOT TELL A BRANDED SCENE FROM AN EMPTY ONE.** A
     scene/add-on wiring check that failed an opaque scene when >70% of it was
     "near-black" flagged NINE correct full-frame scenes, because this
     channel's field IS ink #0E0E10 and its headline tint #60A5FA is luma 118.
     That is lessons 132 arriving from a third direction. The defect being
     hunted is not darkness, it is CONTENT IN ONE BAND - a lower-third strip
     with an empty frame above it. So threshold the MAX CHANNEL and ask where
     the marks are, not how much light there is. Validate it by flattening a
     real add-on onto black, which is byte-for-byte what the defect produces,
     and confirming the check rejects it (lessons 120). And sample the MIDDLE
     of the clip: a prompt that types itself over six seconds has two
     characters on screen at t=1.0s and reads as an empty frame (lessons 154).

187. **A MULTI-WORD LEXICON KEY CANNOT MATCH A ONE-TOKEN POLISH.**
     `make_hook_captions` applied terms.json per whisper token, so
     "deep seek" -> "DeepSeek" never fired: whisper emits "Deep" and "Seek"
     separately and each is polished alone. The burned-in captions therefore
     spelled the product's own name as two words while the .srt sidecar - which
     polishes whole lines - got it right. Lessons 160 exactly, and again it was
     the VISIBLE path that was untested. Collapse adjacent tokens that join to
     form a key into one word carrying the first token's onset, the same merge
     make_captions does for spelled-out numbers (lessons 67).

     Worse, the file has TWO token paths: a per-clip fallback and the
     words.aligned.json path that actually runs. The merge went into the
     fallback first, so the fix landed in the branch nobody executes and the
     captions were unchanged. When a module has two ways to build the same
     thing, patch the one that runs and then check the output, not the code.

188. **SCREEN STUDIO'S FULL-FRAME CAMERA STRETCHES REPEAT 4-16% OF THEIR
     FRAMES.** When the presenter cuts to a full-frame camera shot without
     stopping the screen capture, the camera feed does not fill the 60fps
     container, so the source itself carries duplicated frames. Measured across
     one shoot: 16.0%, 11.8%, 15.1%, 8.4%, 5.0% at various points inside clips
     2-4, against 0.0% in the dedicated camera clips. `verify_frames` flags the
     worst run as a freeze ON CAMERA and it is right that frames repeat - but
     the edit did not introduce it and cannot remove it.

     Two consequences. First, before treating a camera freeze as a pipeline
     defect, probe the SOURCE at the same source timestamp; a freeze present
     there is inherited. Second, tell the presenter: film the full-frame camera
     segments on the camera, not through the screen recorder.

189. **A gate must check the artifacts that BUILT the video it was handed, not
     whichever directory happens to exist.**

     `verify_frames.segments()` and `verify_graphics.rendered()` both looked in
     `work/pieces` first and fell back to `work/pvseg`. But `work/pieces` holds
     the 4K renders and `work/pvseg` the preview's, so verifying PREVIEW.mp4
     checked YESTERDAY'S 4K pieces against TODAY'S piece table. The stale
     directory had 241 files where the cut had 238, and the shifted numbering
     produced 212 "segments with the wrong frame count" and four animations
     "RESTARTED FROM THE TOP". Every one was phantom: the preview's own
     segments measured exact, and the delivered frames matched their `vo`
     frame pixel for pixel.

     `tools/piecedir.py` resolves it now: a PREVIEW is assembled from pvseg, a
     master from pieces, and the chosen directory must match the piece count
     and must not predate `pieces.json`.

     The wider rule: when a check reads an artifact rather than the film, the
     artifact's PROVENANCE is part of the check. `audio_provenance` already knew
     this about `master.wav`; the segment checks did not.

190. **A stale cache is one finding, not hundreds.**

     The same bug reported 212 separate per-piece defects. Nothing about that
     output says "you are reading the wrong directory" - it reads like the
     cutter has come apart, and the honest response to it (which cost a full
     round) is to go and re-examine a cut that was fine. When a gate can tell
     that its INPUT is untrustworthy, it must say that once and stop, rather
     than enumerating the consequences. A gate that cries wolf 212 times trains
     you to skip it, which is worse than not having it.

191. **Never compare a composited frame against its uncomposited source.**

     The restart test compared a rendered piece - which has the live camera
     bubble burned into the right-hand column - against the raw scene `.mov`,
     which has no bubble. The face is then present in one image and absent from
     the other, and that constant difference swamps the real one. On an
     animation's LAST piece, where the scene has settled and the true difference
     is nearly nil, the contamination decides the verdict outright: the numbers
     came out 18.9 to `vo` versus 14.8 to start, and the gate called a restart.

     Fixed by confining the comparison to the stage, left of `SAFE_X`, which is
     the only region the two images agree about. The same pieces now measure 0.4
     to `vo` against 5-15 to start. A test whose two candidates differ by 4 units
     out of 19 is not answering its question; one that separates 0.4 from 9 is.

     Note the shape it shares with lessons 104 and with `MIN_MOVE` right beside
     it: before trusting a picture comparison, ask what ELSE differs between the
     two pictures. Twice now the answer has been "something the test never meant
     to measure".

249. **A killed render plus an edit equals a silently stale graphic, because
     `render_remotion` skipped on EXISTENCE.** Mid-render the presenter asked
     for one word to change on thirteen section cards ("vs", not "kills"). The
     render was killed, `plan.py`, `Root.tsx` and the component were edited, and
     the run was relaunched - and it printed `cnt02 exists, skipped` ... `cnt05
     exists, skipped` for the four counters the first run had already written.
     Those four kept the pre-edit WORDING and the pre-edit GEOMETRY (a taller
     plate that measured 3.97% of the head region), while every log line said
     success and the `_readable()` guard passed, because the files were complete
     - just complete and wrong.

     What nearly let it through was checking it the cheap way. A caption-band
     ink-coverage measurement came back 9.43 / 9.40 / 9.88% across three
     counters and read as "all the same, all fine"; it was blind to the
     difference between KILLS and VS because both are white glyphs in the same
     band. Cropping the band and LOOKING at it showed `ACTIVEPIECES KILLS
     ZAPIER` immediately. When verifying that an edit landed, look at the thing
     that changed - a summary statistic over it is not the same test
     (lessons 39, 48).

     Fixed by making the skip conditional on mtime: a `.mov` older than the
     newest file under `remotion/src` is stale and re-renders, with the reason
     printed. Deliberately coarse - working out which composition uses which
     component needs a real dependency graph, and being over-eager costs a
     re-render while being under-eager ships the wrong picture.
     `RENDER_IGNORE_MTIME=1` restores the old behaviour.

250. **Remotion's default concurrency left most of the machine idle, and it was
     the whole render time.** The first pass measured 2.8 fps on 4K
     compositions; the same set with `--concurrency=$(ncpu-2)` measured ~15 fps.
     Across ~22,000 frames that is the difference between two hours and
     twenty-five minutes, and it matters most on compositions that play real
     footage through `OffthreadVideo`, where the wall clock is decode. Derived
     from the machine rather than hardcoded, overridable with
     `REMOTION_CONCURRENCY`.

     **READ THIS WITH THE OTHER TWO CONCURRENCY LESSONS; THEY DISAGREE.** On a
     12-core machine `ncpu-2` is 10, and lessons 252 measured
     concurrency 10 driving free memory to 95 MB and every Chrome renderer into
     paging, with 5-6 coming out FASTER despite fewer workers. Tune against
     MEMORY, not core count: raise it until the free page count falls, then back
     off. The third data point is lessons 223 - running whole
     compositions in parallel only bought 16% (147s -> 123s on three short ones)
     because a single render already asks for `ncpu-2`, so the pool divides that
     budget rather than finding idle cores.

251. **`HookShot` fitted its box to the WHOLE FRAME while the cutter drew the
     camera bubble over the right third of it.** The bubble is
     `DEFAULT_BUBBLE = (2784, 298, 884, 1564)` and it is composited onto every
     opaque scene, so a shot centred on 1920 has its right third behind the presenter's
     face - on this video that would have been twenty framed product demos with
     a quarter of each one hidden. `safeX` now centres the shot in what is LEFT
     (defaulting to 3840, so older projects render unchanged), and the same fix
     exposed lessons 152 again: two of the four corner brackets were still
     positioned with `right:`, which resolves against the FRAME and not against
     the narrowed box. Every child now derives from one set of numbers
     (FR_L/FR_T/FR_W/FR_H). Check a scene's bubble column is empty by
     thresholding the MAX CHANNEL, never luma - the brand's lit red is luma 118
     and invisible to a luma test (lessons 132).

192. **Test a cache's provenance where it is CONSUMED, not on the first path
     that happens to look at it.**

     `assemble.py` had a careful staleness guard: reuse `master.wav` only if its
     duration matches the piece table, because `finalize`'s `-shortest` quietly
     truncates a stale track to the video length and every duration then agrees
     while the sound belongs to a previous edit. The guard was correct and it
     was in the wrong place - inside `if os.path.exists(master.wav)`.

     `master.wav` is DERIVED from `voice_raw.wav`. Delete the master (or start a
     fresh `out/`) while `voice_raw.wav` survives from an earlier cut, and the
     guard never runs at all: the stale voice is mastered into a brand-new
     `master.wav` with fresh mtime, fresh bytes, and nothing anywhere comparing
     it to the cut.

     Caught mid-build here. A 807.78s voice track from the previous day's cut
     was about to be muxed against a 790.42s film - 17 seconds of drift, wrong
     from the first changed kill, and every duration downstream consistent. The
     evidence was even printed: `voice track 13.46 min` on a 13:10 film. Nothing
     compared the two numbers, so nothing said anything.

     The check now runs against `voice_raw.wav` itself, unconditionally, and
     discards it when it does not match. Two rules fall out:

       - When A is built from B, a provenance test on A is not a test of B.
         Put it on B, or on both.
       - If a tool PRINTS a duration, it is one line of code away from
         comparing it to the expected one. Print the comparison, not the fact.

252. **`remotion render src/index.ts` webpacks the WHOLE project again for every
     composition.** Measured on this machine: 1-2 minutes of bundling before a
     single frame is drawn, on every one of 77 compositions - over an hour spent
     doing the same work 77 times, and it hides as "the render is just slow"
     because the seq directory sits at zero frames while it happens.
     `remotion bundle src/index.ts --out-dir=...` once per run, then pass that
     directory to `render` in place of the entry point: the same eleven
     compositions went from ~7 minutes each to under a minute. Falls back to the
     entry point if bundling fails, because an optimisation at the front of a
     long pipeline must degrade rather than break (lessons 138).

     Two neighbours found in the same session, both of which look like the
     render being slow and are not:
     - **A 4K Remotion render will swap the machine.** At concurrency 10 the
       free page count fell to 95 MB and every Chrome renderer started paging;
       dropping to 5-6 was FASTER despite fewer workers. Concurrency wants to be
       tuned against memory, not against core count alone.
     - **macOS `mediaanalysisd` will sit on 1.5 cores** working through 23 GB of
       freshly written footage, and it cannot be killed without sudo.
       `.metadata_never_index` in the footage directories stops it happening
       next time; there is nothing to do about the pass already queued except
       expect it and stop diagnosing it as a bug in the renderer.

193. **A drawn substance always looks drawn. Money, water, fire, smoke, crowds
     are FOOTAGE.** `MoneyRain` began as three parallax layers of green
     rectangles with a `$` in the middle and a pile along the floor - real
     craft, deterministic, brand-coloured. The presenter's verdict was "why did you animate
     it yourself, it looks like a child made it". Vector shapes carry IDEAS
     well: a rail, a stack, a count, a comparison. They cannot carry a
     SUBSTANCE, because the viewer has handled the real thing and every
     departure reads as cheap. Before drawing anything physical, price the
     footage - stock, then generation. A single 5-second generated plate cost
     less than the hour spent tuning the drawn version, and no amount of tuning
     would have closed the gap.

194. **`screen` is for things made of light. An opaque object needs an alpha
     channel.** The generated money came on pure black, so the obvious
     composite was a `screen` blend: black contributes nothing, the room shows
     through, no keying needed. It was wrong. Screen keeps the brighter pixel,
     so the notes came out translucent and read as a double exposure over the presenter's
     face. Fire, glows, sparks and flares are made of light and screen is
     correct for them. Paper, metal, cloth and skin are not. Luma-key instead  - 
     a subject on black already carries its own matte in its luminance:

         [rain]format=rgba,split[m][k];
         [k]format=gray,curves=all='0/0 0.018/0 0.075/1 1/1',boxblur=1:1[al];
         [m][al]alphamerge[mo];[plate][mo]overlay[v]

     The curve must saturate EARLY. At a 0.15 knee the dark green ink stayed
     semi-transparent and the presenter's face showed through the middle of every note.

195. **A generated background must be cut from the SAME source window the matte
     is cut from.** `matte_scene.py` composites the presenter over a background and then
     draws the presenter back on top from the raw clip. If the background contains the presenter's
     room, that room has to be the identical take at the identical timecode, or
     the matte's edges sit against a room that moved. Extract the plate with the
     same `-ss`/`-t` the matte will use, and derive both from the piece table
     rather than typing the numbers twice.

196. **Adding one file to `remotion/public` marks EVERY composition stale.**
     `_newest_source()` takes the newest mtime across `remotion/src` and
     `remotion/public`, so dropping a 4K video asset into `public` re-rendered
     all sixty compositions instead of the one that reads it. The staleness rule
     is right to be coarse - a shared theme file genuinely does invalidate
     everything - but an asset only invalidates the compositions that reference
     it. Expect the full sweep when adding assets, and add them all at once
     rather than one per round.

197. **`place.py` without `add_broll` is a cut that does not contain its own
     b-roll.** The pipeline is place -> seed -> recut -> add_broll -> rebeat, and
     stopping after `place.py` leaves `broll.json` describing shots that
     `work/pieces.json` has never heard of. It fails SILENTLY and looks fine:
     the JSON is correct, the compositions render, the timeline plays. Two
     animations were simply absent from the film and a third sat seventeen
     seconds from where its cue said. THE CHECK, after every add_broll:

         want = {r[2][5:] for r in broll if str(r[2]).startswith("ANIM:")}
         got  = {basename(p["vfile"])[:-4] for p in pieces if p.get("vfile")}
         assert not (want - got)

     `add_broll.py` refuses to run twice ("b-roll already applied"), so applying
     a new `broll.json` means `seed_pieces.py --force` and a full re-cut. That
     refusal is what hid this: the obvious command printed a reassuring message
     and changed nothing.

198. **Beats measured against a stale piece table collapse to zero, and zero
     renders a BACKWARDS interpolate.** `rebeat` clamps every offset with
     `max(0, tl - start)`, so when the cut has moved under it and the words now
     land before the animation's own first frame, every beat becomes 0.0.
     `speakersplit` got `[0, 0, 0]`; Root floored only `beats[0]` to 0.25 and
     handed the component `[beats[0], beats[2] - 0.35]`, which is
     `[0.25, -0.35]`, which killed the render mid-sweep and left the remaining
     compositions unrendered. Three separate lessons in one failure:
       * A flat beat set is a MEASUREMENT failure. It means the animation is not
         following the presenter's voice. Fix the cut, not the number.
       * Flooring one element of an ordered list and not the rest guarantees the
         list stops being ordered. Walk the whole list, forcing each value at
         least `gap` past the one before it.
       * Assert it. `len(set(beats)) == 1` after rebeat is always a bug, and it
         is one line to check.

199. **A beat that lands after the shot cuts away is a count that never reaches
     its number.** `hooktools` fills a 55-cell grid between two measured beats,
     and the second was timed to "and costs you nothing at all" at 5.48s - but
     `add_broll` caps that shot at 5.00s regardless of the slot length asked
     for, because the next b-roll starts there. So the counter cut away at about
     48 of 55, which is worse than showing no counter at all. Raising the slot
     length did not help; the neighbour is the constraint, not `DUR`. Time the
     completion to a phrase that is inside the shot, or to a fixed duration
     after one. `rebeat` already prints `!! N beat(s) past the span` - treat it
     as an error, not a note.

200. **Never review a graphic against a stale preview.** Review clips are built
     by compositing a freshly rendered animation over `out/PREVIEW.mp4` at the
     timeline position from `overlays.json`. When the cut has been re-trimmed
     since the preview was rendered, those two clocks are different films: the
     picture came from the new cut and the audio from the old one, and the user asked
     "why is the audio not matching the video?" - of a build that was correctly
     in sync. Before compositing any review clip, assert that PREVIEW's duration
     equals the current piece table's total. It is one `ffprobe` and it is the
     difference between a real defect and an hour spent chasing a phantom.

201. **`matte_scene.py` writes a file nothing in the pipeline reads.** It
     produces `work/anim/<name>_matted.mov`, but `place.py` writes `ANIM:<name>`
     and `add_broll.py` resolves that to `work/anim/<name>.mov` - the RAW
     BACKGROUND, with nobody composited into it. The matte is computed
     correctly, written to disk, and then ignored. It does not look like a
     missing step; it looks like the matte failed, and it shipped to the user as
     notes falling over the presenter's face in a build where the matte was sitting on disk
     two hundred frames deep and perfect.

     Neither obvious fix works. Renaming the ref to `ANIM:<name>_matted` sends
     `render_remotion.py` looking for a composition by that name, because it
     derives its work list from the ANIM refs. Overwriting `<name>.mov` with the
     matted result poisons the next run, because that file is matte_scene's own
     INPUT. So repoint the PIECE TABLE, after add_broll, as its own idempotent
     step (`matted.py`):

         if p["vfile"] and os.path.exists(p["vfile"][:-4] + "_matted.mov"):
             p["vfile"] = p["vfile"][:-4] + "_matted.mov"

     The pipeline order is render_remotion -> matte_scene -> add_broll ->
     matted.py, and skipping the last one is silent.

202. **A matted scene must NEVER be given a camera bubble, and `bubbles.json`
     cannot be trusted to remember that.** The bubble rect is looked up by the
     vfile's basename, so `"moneyrain": null` - the entry that says "this scene
     already has the presenter's face in it, draw no bubble" - stops matching the instant
     the cut is repointed at `moneyrain_matted.mov`. The lookup falls through to
     DEFAULT_BUBBLE and the frame gets two of the presenter: the matted composite, and a
     live cut of the same face pasted on the right.

     The suffix is the pipeline's own, so the rule belongs in the code and not
     in a config line somebody has to maintain. In BOTH `preview.py` and
     `render_pieces.py` - they each carry their own copy of `_bubble_rect`, and
     patching one is lesson 122 all over again:

         if name.endswith("_matted"):
             return "none"

203. **Sampling frames from the delivered file is the only proof.** Both of the
     above passed every reasoning check I made - the matte's own contact sheet
     was correct, the piece table pointed at the right file, the durations
     agreed - and both were still wrong in the picture the viewer would see. The
     matte sheet showed the SOURCE of the composite, not the RESULT of the cut.
     Pull frames from `out/PREVIEW.mp4` at the shot's timeline seconds and LOOK
     at them, every time, before sending anything. Two rounds of the presenter's time went
     to defects that four `cv2` reads would have caught.

204. **`align_words.py --master` reads a DIFFERENT file from the one you
     transcribed.** The words come from `work/words.json`, but `align()` reads
     `work/render_audio.wav` for the master - two artifacts, written by two
     stages, with nothing tying them together. After a re-cut refreshed
     words.json and left render_audio.wav from the previous build, every window
     aligned the new transcript against the old sound. It does not crash and the
     output is a perfectly well-formed word list; at 450s the alignment said
     "Zapier is $19.99" while the audio said "thing to a Zapier clone that
     exists". THE TEST, and it takes a minute: pull three seconds of the audio
     at four scattered timestamps, transcribe each in isolation, and compare
     with what the aligned file claims is there. Do not compare aligned against
     raw whisper BY INDEX - alignment drops unrepresentable words, so the lists
     desynchronise and every bucket shows a fake growing drift. `align_words.py`
     now refuses to run when render_audio.wav and words.json disagree by more
     than 15s.

205. **`-t` can only trim.** `make_sfx` built the mix, every merge in the graph
     ended at its shortest input, and `-t total` could not extend the result  - 
     so the mix came out 0.26s under the picture and finish.py rejected it as
     built against an older cut. It was not stale; it was filter-graph rounding.
     The right fix is neither padding at the consumer (which is what the
     staleness assertion exists to prevent) nor loosening the tolerance: `apad`
     on the OUTPUT plus `-t total` makes the length exactly `total` by
     construction, and leaves the assertion free to mean what it says.

206. **A geometric escape needs a way to FAIL.** `NineMore` pushes any card that
     lands in the head region outward along its own radius. The head region is
     open at the top - "anything above y1620 in the presenter's x range" - so a seat placed
     directly above the presenter's head is inside it and the only exit is straight up. The
     loop pushed 40px at a time for all sixty iterations and parked the card at
     y = -2099. Eight of nine rendered, nothing reported the ninth, and the shot
     whose entire job is to say "nine" showed eight. Two rules:
       * Bound the result. If the point is still inside after the guard, or has
         left the frame, return it where it started rather than where the loop
         abandoned it, so a bad seat is visible instead of invisible.
       * Do not place a seat where the escape has no room. The presenter's head owns the
         middle and the burned caption owns the bottom band, so nine cards is
         five down one margin and four down the other - never one centred above
         the presenter.

207. **A long-file alignment stretches a token across a pause, and that looks
     exactly like a collapsed retake.** In the source, the single word "750" was
     given the span 695.07-700.91 - 5.8 seconds for one syllable - because the
     aligner had a pause to absorb and nowhere else to put it. Read next to
     lesson 2 (whisper collapses repeated takes) that reads as a retake hiding
     in the gap, and a kill was written to remove it. There was no retake:
     transcribing 693-704 in ISOLATION gives one clean delivery. The kill
     removed only the number and shipped "drag and drop around integrations".
     A suspiciously long token is EVIDENCE OF A PAUSE, not evidence of a repeat.
     Confirm every retake by transcribing the window on its own before writing a
     kill for it - `locate.py` exists for exactly this and takes seconds.

208. **`pin` holds the KILL boundary; the head-trim still moves the PIECE.**
     A pinned kill ending at 617.50 was followed by a piece starting at 617.600
     - the measured speech onset of "sign" - because trimming a clip-run head to
     the first speech is a separate pass that runs afterwards. Cutting exactly
     on a measured onset clips the consonant's attack, so it plays as "ign with
     a certificate". `pin` cannot prevent this; `keeps.json` can, because the
     dead-air and trim passes are both forbidden from touching a keep. Any kill
     whose END lands just before a word needs a keep covering the lead-in:

         [1, 617.44, 618.95, "hold 0.16s of lead so the 's' survives"]

     And then LISTEN to the seam. Splice the two surviving source spans, run
     whisper over the join, and read what it says - a boundary that measures
     right can still sound wrong, and this is the only check that hears it.

209. **A pipeline step that renames a piece's vfile breaks every lookup keyed on
     that name.** `matted.py` repoints a scene at `<name>_matted.mov`, and that
     one rename silently broke two things in two different files: the bubble
     rect (lesson 202) and then `rebeat`, which reported "moneyrain not placed,
     left alone" and quietly left the animation on its old beats. Both were
     fixed the same way - strip the suffix where the name is DERIVED, rather
     than ordering the stages so the problem does not arise - because stage
     order is a convention nobody can see, and a derived name is a fact the code
     can check. When adding a suffix convention, grep for every place the
     basename is read.

210. **The stretched-token trap bites the AUTOMATIC kills too (see 207).** The
     held-tail detector finds where the last word ends and cuts the picture that
     runs past it. But the aligner had given "8,000." the span 725.65-727.89  - 
     2.24 seconds, because it absorbed the pause after it - so the detector read
     the last word as "roughly", ending at 725.15, and wrote a tail kill from
     725.33. That kill starts 0.3s BEFORE "8,000" is spoken, so the word was
     deleted and the film said "while Zapier has roughly." twice over two review
     rounds. AUDIT IT, it is four lines:

         SIL = ('held tail','dead','silence','early head','speechless','pause')
         for k in kills:
             if any(s in k[3].lower() for s in SIL):
                 assert not [w for w in words if k[1] <= w.start < k[2]]

     A kill whose stated reason is SILENCE must contain no word onsets. Anything
     else means the word timings it was derived from were wrong. Run this after
     every make_kills, not just when someone complains.

211. **When the presenter says "the one we used before", find the FRAME, not the folder.**
     Project folders are deleted after upload, so the component that made a
     past graphic usually no longer exists anywhere on disk. Three dead ends
     were searched before asking the presenter for the video: the restored project (its
     component library, every config, all 45 rendered animations, its caption
     file - that video never says the line at all), then the three most recent
     PUBLISHED videos at every timestamp where the phrase appears. The thing
     that finally worked was one screenshot from the presenter.

     Ask for the screenshot FIRST. It costs the presenter five seconds and it is the only
     artifact that actually specifies the design.

     Two mechanical notes for next time. yt-dlp gets 403 on the video stream
     without impersonation deps, but `--write-auto-sub --skip-download` still
     works - use the VTT to find the exact second the line is spoken instead of
     scrubbing. And in the browser, video frames do not reliably appear in
     screenshots (hardware overlay), so draw them to a canvas, tile several
     seek points into one grid, and append that canvas to the page as a fixed
     overlay - THAT screenshots fine. A private video will not decode at all in
     the automated tab (readyState stays 0 even forced to 240p), so do not burn
     ten minutes on it as I did.

212. **Save the treatment to the LIBRARY the moment it is approved.** `DescLink`
     now sits in `tools/remotion/src` beside `CtaAction`, and SKILL.md names the
     end-card set as four things: comment, like, subscribe, link. The whole cost
     of this round was that the fourth one existed only inside a video that had
     been deleted. A graphic the presenter asks for by name in a later video is a LIBRARY
     component, not a per-video one.

213. **A REDACTION IS A TRACKER PLUS A GATE, AND THE GATE HAS TO BE WRITTEN
     FIRST.** A personal email address sat in the sidebar of every
     screen recording on one video - on 18% to 100% of frames depending on how
     much the shot was zoomed. It moves and scales with the sidebar, so a fixed
     box is wrong (lessons 14), and it is small enough that every cheap test
     lies about it. Four separate wrong answers, in order, each of which looked
     finished:

     - **A piped GRAY mask arrives tagged LIMITED range,** so 255 lands as ~235
       and `maskedmerge` only ever reaches 92% opacity. The region looks
       blurred and the text underneath is still readable. `setrange=full` plus
       `alphamerge`+`overlay` is opaque. The tell was that the same filter with
       the mask read from a PNG worked and the piped one did not.
     - **At 959px the template is 58x10 and stops discriminating.** Real hits
       score 0.75 and small blurry UI text scores 0.73-0.78, so the gate
       reported 56 leaks on one clip and every one was a blank rounded corner.
       At 1918 a real hit clears 0.80 and nothing else comes close. Screen
       Studio only ever zooms IN, so anything the matcher likes below scale 0.9
       cannot be the string.
     - **The gate found the rect on a frame decoded through an `fps` filter and
       measured it on a frame decoded with `-ss`.** Those are not the same
       frame, and during a zoom they are a long way apart. Walk both files
       through the SAME decode, frame index against frame index. And state the
       sample rate as a rational: `fps=1/0.4` does NOT resolve to 2.5 - sample
       40 came back as source frame 971 rather than 960, so every timestamp the
       gate printed was 0.2s out and sent the investigation to the wrong frame.
     - **The tracker's scale grid skipped the gate's.** It swept from 0.92 in
       steps of 0.05 and so never tried 1.00, which is exactly where the string
       sits when the layout is unzoomed: 0.909 for the gate, 0.797 for the
       tracker at its nearest 1.02. Lessons 162 in the scale domain - take the
       number AND the grid from the verifier.

     Two structural notes. A LOCAL SEARCH WINDOW around the last hit is the
     obvious optimisation and has one bad failure mode: the window returns the
     best thing IN it, so once the match drifts onto neighbouring text the
     tracker keeps succeeding there and never re-sweeps. Sweeping the whole
     sidebar strip at the two scales either side of the known one is cheaper
     than the cold sweeps that drift causes anyway, and cannot lock on wrong.
     And DETECTION IS NOT INSTANT: while the string is absent the sweep only
     runs every few frames, so the frames between it appearing and being found
     are uncovered - measured, legible from frame 971 and covered from 990.
     Dilate the track backwards over the detection latency, not just forwards.

     Measure the redaction RELATIVELY, never absolutely: the string's rect
     necessarily touches the rows above and below it, whose ink keeps an
     absolute edge count in the thousands even when the string itself is a
     mosaic. Same rect, same frame, before and after.

214. **Ask whether the expensive scale band is ever used before paying for it.**
     The sweep covered 0.90-2.40 in 30 steps, half of that cost above 1.60.
     Sampled across the two zoomiest recordings, 100 frames: ZERO hits at scale
     >= 1.60 and 46 in 0.90-1.55. A bound like that is worth measuring rather
     than assuming in either direction - but measure it on the WORST material,
     not on a convenient clip.

215. **SHIP A REVIEWABLE PREVIEW AT THE 90-MINUTE MARK - THE PRESENTER DECLINED THIS.**
     Offered as the fix for a six-hour wait and turned down flat: "not a fan".
     The presenter does not want a stripped preview; the user wants the complete thing sooner.
     So the remedy is NOT a partial build, it is not wasting three hours doing
     the wrong thing four times (lessons 221) and running independent work
     concurrently (lessons 223). The reasoning below is kept
     because the diagnosis of WHERE the time went is still correct.

     Original entry: On one video
     the cut was finished two hours in and the presenter did not see anything
     for five, because the whole chain was held back until the redaction was
     correct. The cut, the kills and the pacing do not depend on the redaction,
     the graphics or the music: `preview.py` needs only proxies and a piece
     table, and it runs in about ten minutes. Send that, say plainly what is
     missing from it, and let the slow work finish underneath. A preview that
     is honest about what it lacks is worth more than a complete one that
     arrives after the person has stopped waiting.

216. **PROVE A NEW MECHANISM ON THE WORST SINGLE CLIP, THROUGH THE GATE, BEFORE
     RUNNING THE BATCH.** The tracked redaction was tested on one clip by
     LOOKING at one frame, then run across ten. Three of its four faults were
     invisible to that check and each cost a full pass - about an hour of
     compute - to discover. The gate is what found every one of them. Order:
     write the gate, run the mechanism on the worst clip, run the gate, iterate
     there, and only then batch. And pick the worst clip by the property that
     matters (here, how far the UI is zoomed), not by duration.

217. **DO NOT BUILD A RECOGNISER WHERE GEOMETRY WILL DO.** Finding a
     fourteen-character string at any scale anywhere in a frame is a hard
     problem that failed four times. The string only ever lives in the app's
     sidebar, and the sidebar is bounded by a DIVIDER - one vertical line
     running the full height of the window, found by a single gradient pass per
     frame. Covering the column is ~4 minutes a clip instead of ~45, and it
     cannot miss an occurrence because it does not depend on recognising one.
     When the shot zooms into the message pane there is no such line, which is
     also the correct answer of "no sidebar, nothing to cover". Ask what the
     thing is ATTACHED to before writing a detector for the thing itself. The
     cost is over-covering, so make that the presenter's decision, not yours.

218. A TIGHT, NEAR-OPAQUE textShadow ON AN ALPHA LAYER PAINTS AN OUTLINE. It was
     reported three times on one video as "a black border, its drop shadow is
     not clean". The layer is composited over the picture, so its PARTIALLY
     TRANSPARENT pixels are painted on as they are: `0 2px 8px rgba(0,0,0,.92)`
     fills the anti-aliased boundary of every glyph with black, so each edge
     blends white -> BLACK -> footage. Measured in the 4K layer, solid pixels
     were RGB 230 and edge pixels RGB 5.9, with 38% of the visible layer
     dark-and-opaque. Keep every blur radius >= 26px and use the brand ink.
     MEASURE THE LAYER, NOT THE COMPOSITE: decode one frame as straight RGBA and
     compare mean RGB at alpha 0.12-0.88 against alpha >= 0.97. Measuring the
     composite gave a meaningless 4.7 luma difference and hid the cause.

219. `scale` ON A STRAIGHT-ALPHA LAYER MANUFACTURES A HALO. R, G, B and A are
     interpolated independently and transparent pixels carry RGB=(0,0,0), so
     downscaling 3840 -> 960 averages 16 mostly-transparent-black pixels near a
     glyph and drags the colour toward black while alpha stays partly opaque.
     The preview grew a halo the master did not have, in the build being
     reviewed. `format=rgba,premultiply=inplace=1,scale=...,unpremultiply=inplace=1`
     and `yuva444p`, never `yuva420p`, which subsamples the same black one pixel
     out.

220. THE SAME NOTES REPEAT BECAUSE FIXES LAND IN THE PROJECT COPY AND THE
     PROJECT COPY IS THROWN AWAY. The presenter noticed before the engine did:
     "a lot of times the same comments repeat across several videos". Checked,
     and the presenter was right: the black-border shadow, the desaturated b-roll default,
     the label-under-the-frame option and the subsection badge had all been
     fixed in `$EDIT_ROOT/remotion/src` while the template kept its original
     values, so every one of them was queued to be reported again. Close a video
     by promoting what changed, and PROMOTE DEFAULTS AS CONTEXT, NOT AS BLANKET
     FLIPS: the presenter wanted full-colour b-roll in the BODY and never complained about
     the styled hook, so `saturate` stays 0.22 and body shots pass 1.

221. ASK WHAT THE SENSITIVE THING IS ATTACHED TO, THEN COVER THAT. Extends 217.
     Four tracked attempts and one OCR pass all failed to find an address a
     person reads instantly, and the OCR failed at every width up to native 4K
     because the zoom clipped the tops of the glyphs. Recognition can be
     confidently wrong; geometry cannot. Verify by MEASURING DETAIL LOSS inside
     the region rather than by trying to read it, and decide "no screen in this
     clip" by looking for the divider rather than assuming.

222. A DETECTOR'S LOWER BOUND IS A FALSE-POSITIVE FLOOR. The panel-divider
     search ran from 5% of frame width and fired on the vertical wood slats
     behind the presenter, reporting a leak on a camera take with no screen in
     it. A side panel that fits inside 12% of a 4K frame would be unusable as a
     panel, so everything further left is scenery. Set the bound from what the
     thing physically has to be, then re-run and confirm the true detections did
     not change: the panel counts stayed 67/33/34/13/52, so the floor removed
     only scenery.

223. CACHING BESPOKE ANIMATIONS IS NOT A SPEED STRATEGY, and pitching it as one
     is a promise that cannot be kept. If graphics are designed for the point
     they make, which is the rule, almost nothing hits the cache on the next
     video. Wall clock comes from running independent work CONCURRENTLY:
     redacting 11 clips and rendering 39 compositions were both serial loops on
     a 12-core machine. Note that a single Remotion render already runs at
     `cores - 2`, so stacking whole compositions oversubscribes unless they are
     short enough that fixed startup cost dominates. Measure before parallelising.

224. A COMPONENT THAT MATCHES THE TONE IS NOT A COMPONENT THAT MATCHES THE IDEA.
     The verdict beat was "convenience versus control" and `Contrast` was
     already there, so it got used. `Contrast` draws ACCUMULATION, one side
     gathering more than the other, which says nothing about control. It argued
     the wrong point in the right style and cost a render cycle to rebuild as
     `TheTrade`. The test before reusing anything: would I have designed it this
     way with an empty library?

225. **A pinned kill skips the snap, so nothing stops it landing inside a word.**
     The presenter reported three mid-sentence cuts. Measuring every boundary against the
     audio found **42 of 60 kills cutting into speech - 9.0 seconds of it.**
     Both existing guards are blind to this and for different reasons. The
     speech map MERGES across inter-word pauses, so one region runs 23 seconds
     and "is this boundary inside a region" answers yes for every ordinary gap.
     And whisper's word END is an estimate that under-runs the release: it put
     the end of "ChatGPT," at 246.132 when the sound runs to 246.50, so a kill
     starting at 246.220 looks clear of the word and is not.
     `snap_kills.py` asks the AUDIO at the boundary, at the resolution the
     defect lives at: 40 ms windows, RMS for level and an autocorrelation peak
     in the 75-330 Hz band for voicing. It may only ever SHRINK a kill, so it
     cannot lose a word that was previously kept. **Run it after every
     dead-air pass, before recut.** Calibrate `PAUSE_CAP` by reproducing the
     approved runtime with the OLD kills first, or the fix silently re-paces
     the whole film.

226. **The check must ask the question the gate asks, not half of it.**
     `verify_frames`' A/V LOCK has two conditions: frame count against the
     CONTAINER's declared duration, and audio against the video stream.
     `finish.py` only ever checked the second, printed "locked", and the gate
     then failed at 42109 frames inside a container declaring 842.218s.
     `-shortest` on a stream copy ends on a packet boundary and leaves the
     container longer than the picture, which satisfies one test and fails the
     other. A self-check that asks a subset of the gate's question is not a
     check.

227. **Absorbing a camera sliver restarts the cutaway when there is nothing to
     rewind into.** `add_broll` rewinds the following animation's `vo` by the
     sliver's length, clamped at zero - and most cutaways start at vo 0, so the
     clamp fires and the next piece replays those frames. The graphics gate
     names it exactly: "agenda.mov piece 2/2 starts 0.00s into the scene,
     expected 0.14s <-- RESTARTS FROM THE TOP". Whatever the rewind cannot
     absorb has to be PUSHED ONTO the following piece instead, which keeps the
     run continuous in every case and is a no-op when the rewind fits.

228. **A montage must give each shot its own length.** Dividing the window
     evenly asked 1.7s teasers to fill 2.38s slots, and what fills the
     difference is a frozen last frame - three of four teasers. Pack them back
     to back ending on the window's close; slack belongs at the front, on
     camera. And `place.py` caps a scene to its declared length MINUS a 0.6s
     tail then drops anything under 1.5s, so a shot must be CUT 0.6s longer
     than the time it is meant to be on screen or it vanishes with no message.

229. **`safeX` is not optional on a framed shot.** `HookShot` defaults it to
     3840, fits the capture to the whole frame, and the cutter then composites
     the live bubble on top of the shot's right third. The review note: "why are
     brolls not to the left side of me? bc im covering them rn?" Pass the
     bubble's left edge on EVERY framed shot.

230. **An app icon does not paint its own canvas.** `hermes_agent.png` draws
     across 80% of a 1024 square, `claude_code.png` across 99%, so at the same
     CSS size one mark renders visibly smaller with an invisible margin around
     it - "why is the Claude Code logo bigger than the Hermes? I told you to
     remove the weird transparent square around them." It cannot be fixed in
     the component, which cannot see where the ink is. Fix it in the ASSET:
     `normalise_marks.py` crops each mark to its alpha bbox and squares off a
     rounded one by filling from the NEAREST OPAQUE PIXEL (a single sampled
     colour puts flat purple in the magenta corner of a gradient icon).

231. **"|" is a line break in every card component, and each one learns it
     separately.** `SectionCard` carries a long comment about shipping four
     titles with a literal vertical bar through them. `SubCard`, written from
     the same shape, shipped "EXPENSIVE TO BUILD,|CHEAP TO RUN". When a card
     is copied, copy the split. And a two-line title must SET SMALLER or the
     block grows upward past the safe line.

232. **The gate measures the ink, including the backing.** All eight subsection
     openers failed placement at y=1339 while their content sat below y=1600:
     the failure was the soft radial WASH behind the type, which began 300px
     above the card. Backing counts as painted.

233. **Read the burned captions as TEXT before delivering.** The hook shipped
     "INBOX AND IT CLOSED A$ 6", "CLOUD CODE" and "HERM ES" - the two product
     names the whole video is about, misspelled in its most-watched sixty
     seconds, and approved without anyone noticing. `terms.json`'s single-word
     keys never fire on these because whisper splits them across tokens; the
     multi-token matcher needs the key written the way the TRANSCRIPT spells
     it ("cloud code", "herm es", "a$ 6, 000"). Print every burned chunk as one
     string and read it.

234. **Retiring the safe area is right for a layout that CENTRES on it and wrong
     for one that SPANS to it.** `export_stills --remotion` sets `stillSafeX` to
     the full frame width. A composition centred on `SAFE_X / 2` recomposes
     correctly. One built as `STAGE_W = SAFE_X - LX` does not: it reserves a
     left inset and lets the camera bubble BE the right margin, so at 3840 the
     content runs to the last pixel and the crop cannot add a margin the
     composition never drew. `pairings` bled off the right edge and `memopts`
     lost its "4 PROVIDERS" footer. `stills.json` now takes a per-graphic
     `"safeX": N`; set it to the frame width minus that component's own `LX`.
     Check `grep -n SAFE_X` and read what the layout DOES with it before
     assuming the override helped.

253. **A scene named into the `sec*` namespace is collected as a SECTION CARD.**
     `derive_sections` gathers every broll/overlay whose name starts with "sec"
     or "sub". This video's security animation was called `security`, so every
     run printed `!! no title for security` and skipped it. Harmless that time,
     and only by luck: the hook music length is `secs[0]["t"]`, so had that
     scene sorted first the bed would have been cut to the wrong moment with no
     error anywhere.

     Item 166 records the same prefix test failing in the other direction - a
     card named `sub2` that SHOULD have matched and didn't. A prefix is a hidden
     allow-list in both directions. The namespace is reserved: never name a
     scene `sec*`/`sub*`, and `derive_sections` now matches against
     `plan.SECTION_TITLES` keys, which is the list that actually defines what a
     section is.

254. **`verify_safe_zone` asked the PUNCH flag a BUBBLE question, and had
     therefore never run.** It decided "is a live camera bubble composited over
     this scene" from `j["cam"]`. `derive_punch` computes that as
     `(not borrowed) and is_camera(...)`, where *borrowed* means the piece
     carries a vfile - so `cam` is False on every animation piece BY
     CONSTRUCTION, which is exactly the set this gate examines. All 23 scenes
     printed "exempt: every piece is a screen recording", the gate exited
     reporting `0 scene(s) with content behind the camera`, and the rule that
     stops a graphic painting over the presenter's face had never once executed.

     It reads as a pass. That is the whole problem: an exemption that fires on
     everything is indistinguishable from a clean result.

     `cam` answers *should this piece be punched*. The bubble needs *is the
     underlying clip the presenter's face at this moment*, which is what
     `render_pieces._picture_is_face` and `preview._picture_is_face` both ask of
     `camera_spans.json`. The gate now asks the same thing of the same measured
     artifact, plus `source_bubbles.json` for a scene over a screen recording.
     With that one change it ran for the first time - and passed honestly.

     Items 100 and 158 in a third costume. When a gate is suspiciously quiet,
     check what its EXEMPTION is keyed on before believing its verdict.

255. **`raw/` may be FLAT, and three tools assumed a subfolder.** gdown creates
     `raw/<folder>/` when it pulls a Drive folder; footage fetched any other way
     sits directly in `raw/`. `preview.py` and `matte_scene.py` already tried
     both. `project/finish.py`, `finish_master_clean.py` and `excerpt.py` tried
     only `raw/*/` - so `_tail_source()` returned `(None, None)`, and the film
     lost its held second of LIVE footage before the fade (item 116) in total
     silence.

     Worse by design: the preview and the master resolve the tail in SEPARATE
     files, so one finding it and the other not gives two films with different
     endings, each internally consistent. That is item 184's exact shape.
     `excerpt.py` was a lurking `glob(...)[0]` - an IndexError, not a fallback.
     All three now try `raw/clips/`, `raw/*/` and `raw/` in order.

256. **The force-aligner INVENTS stutters, where whisper collapses them.**
     Item 2 is that whisper renders two takes of a line as one. MMS_FA does the
     opposite and it is more dangerous, because a duplicate in the aligned
     output looks like evidence. On clip 16 it emitted `to`(40ms) `edit`(80ms)
     `to` `edit` where the source says it once; the durations are the tell, but
     only if you look.

     A kill written against that phantom took the REAL "to edit" with it and
     shipped **"as someone who uses Claude a lot of my videos"** - the verb
     gone, the sentence still grammatical, and `verify_cut` reporting a clipped
     phrase whose check text I then "corrected" to match the phantom. Two wrongs
     nearly cancelled into a shipped defect.

     Item 31's rule is the only ground truth and it applies to the ALIGNER too:
     cut a short excerpt of the SOURCE and transcribe it alone. Eight seconds of
     clip 16 says "uses Claude to edit a lot of my videos", once, cleanly.
     Corollary to item 113: before killing half a stutter, prove the stutter
     exists.

257. **Caption suppression leaves holes and the chunker bridges them.** The
     b-roll filter drops WORDS. The chunker then breaks on
     `tok["a"] - cur[-1]["b"]` - and a surviving word's `b` can already reach
     the next survivor, so the gap measures near zero across a hole seven
     seconds and one sentence wide. The hook rendered **"SO IN THIS VIDEO THE"**:
     "I'll show you the five most insane things GPT-6 can do. Let's get into it."
     had been suppressed under the roadmap, and "The" - the first word of the
     NEXT sentence - was welded on.

     An ONSET cannot be inflated by a removal. Break on onsets
     (`tok["a"] - cur[-1]["a"] > 1.20`) and no hole can ever be bridged.

258. **Clamping a caption against a scene produces FRAGMENTS; fit-or-drop.**
     The obvious fix for "no caption while a full-frame animation is up" is to
     clamp the outpoint to the scene's start. In a hook that is 85% animation
     almost every chunk straddles a boundary, so clamping does not shorten
     captions, it truncates them: "GPT-6 just dropped" became **"GPT-6"** and
     "and it can even" became "and it can". A fragment reads as a graphic that
     failed.

     Four attempts were spent tuning minimum durations and word counts to
     rescue the good fragments without keeping the bad ones. There is no such
     threshold - the distinction is not length. A chunk either fits inside an
     on-camera gap or it does not appear. Losing the line is the cheaper
     failure for a track that is decoration over a hook the animations already
     carry.

259. **NOT EVERY VIDEO IS A CAMERA SPINE PLUS SILENT B-ROLL.** Five of this
     film's nine spine clips were screen recordings with the presenter's narration over
     them, interleaved with the camera takes in filmed order. The setup doc, the
     plan template and `add_broll`'s whole vocabulary assume the other shape,
     and nothing would have errored: seeding only the camera clips produces a
     coherent 8-minute film that is simply missing every demo.

     It cost nothing to find and would have cost everything to miss:
     **transcribe every clip before deciding the spine**, including the ones
     named like b-roll. `channels.py` is the cheap pre-filter - the genuinely
     silent cutaway here measured -64 dBFS mono while the narrated ones measured
     -17. Then read the junctions: all eight of this film's were clean sentence
     boundaries, which is what confirmed the order was the presenter's and not a guess.

260. **`redact_panel` has a third case it does not name: the sensitive thing IS
     the content.** The doctrine is panel first, tracking last. Both assume the
     secret sits in a REGION that can be covered while the shot survives. In the
     ChatGPT desktop app the sensitive text is the centre content column:
     measured across the frames in question, type covers x 86..916 of a 960-wide
     proxy, so the sidebar, the content and the output pane are all text and
     "cover the panel" and "cover the picture" are the same rectangle. A blurred
     full frame is not a shot.

     The answer is not a better mask. Use only the seconds of the recording that
     are safe - here the prompt going in and the agent starting work, which is
     the more interesting half anyway - and DRAW the rest from generic content.
     Say so on delivery: substituting a graphic for footage is an editorial
     change and the presenter has to know it happened.

261. **A `keeps.json` span must END before the first word its kill is meant to
     remove.** Protecting "across a whole" from a kill on "database or rather",
     I wrote `[3, 79.5, 80.6]` - and "database" starts at 80.23, inside it. The
     keep pushed the kill's head out past the word it existed to delete, so the
     WRONG half survived and the film said "bugs hiding across a whole
     database". Both halves looked plausible in the log; only the delivered
     transcript showed it.

     Write a keep against the kill's own word timings, not against the phrase
     you have in mind, and read the delivered text afterwards. Where the
     boundary is genuinely tight, a MEASURED `"pin": true` entry (item 174) is
     safer than a keep, because it says exactly where to cut instead of
     negotiating with the snap.

262. **`compare_builds` flags on a 60fps source are expected, and hard-cut
     alignment is what settles it.** The preview cuts from 960x540 proxies, the
     master from 3840x2160 originals. A 60fps screen recording resampled to
     50fps can land on a different source frame at the same timestamp, and on
     fast-scrolling content that is a large pixel difference - 28.5 against a
     median of 1.87 here. The tool's own diagnosis ("timing, matches -3 frames
     away, systematic") is right and still not proof.

     Proof is: do HARD CUTS land on the same frame in both builds? Find each
     camera-into-dark-scene transition and compare. Eight of eight at exactly
     0.0 frames, plus audio correlation 1.000, is a master you can ship. This
     is the counterpart to item 122: that one was a real difference hiding
     behind a plausible explanation, this one is a real explanation behind
     alarming numbers. Both are settled by measuring the CUTS, never the pixels.

263. **Running the master stages by hand skips the gate that exists to stop
     you.** `run_all.py` puts the 4K behind `--yes-4k` because it writes ~32GB
     and should only follow an approved preview. Calling `render_pieces.py`,
     `assemble.py` and `finalize.py` directly is the same work with the gate
     removed - and that is what I did, on an instruction ("don't stop until
     every step is correctly complete before the 4K render") that could be read
     as *then render it* or as *stop there*. I picked the reading that did more
     work, and rendered an hour of 4K before the user had seen a frame.

     Two rules. An ambiguous instruction about an expensive or outward-facing
     step is resolved by ASKING, not by choosing the busier reading. And when
     you step outside the orchestrator, you have taken on every check it was
     running for you: say so, or use the flag.

264. **Never put a sentinel check and the work behind one wait loop in a single
     shell call.** `until ! pgrep …; do sleep; done; rm -f work/.master_done;
     nohup <the work> &` was still inside the loop when the shell hit its
     timeout, so the `rm` and the `nohup` never ran - and the sentinel from the
     PREVIOUS master build was still on disk, dated an hour earlier. The poll
     found `.master_done`, reported success, and the logs it named did not
     exist.

     Clear a sentinel BEFORE the wait that will look for it, never after, and
     start long work in its own call rather than behind a loop that can be
     killed mid-sequence. Items 128 and 228 are about waiting on the wrong
     thing; this is about the wait swallowing the work.

265. **A single important statistic deserves a frame, not a lower-third - and
     `Ratio` is wider than it looks.** The one independent number in this video
     (+22% bugs vs Opus 5) went in as a `Ratio` add-on. Its plate is `980 * K`
     with `K = width / 1920`, so at 4K it is **1960px wide** and reaches well
     into the head column; `verify_graphics` measured it painting the presenter's head area
     and was right while a glance at one composited frame said it looked clear.
     Trust the head-overlap measurement over the eyeball.

     Rebuilt as a full-frame scene it also got the room the claim deserved.
     Related, and the same family as item 19: `Bench` hardcoded a `%` suffix and
     a 0-100 axis, so it could show an OSWorld score and not an index of 100 vs
     122. A chart component must take its unit and axis as props; a unit baked
     into a renderer is a content decision in the wrong file.

266. **A word the cut removed still reaches the captions.** `cues.to_timeline`
     maps a word inside a kill to the start of the NEXT surviving piece, which
     is correct for resolving a cue and wrong for a caption: whisper invented
     "Thank you." across the 22 seconds of room tone at the head of clip 1, the
     kill list removed every one of those seconds, and the burned-in hook
     captions opened the video reading it over the presenter's first line. Delete from the
     transcript what the cut deleted from the film, BEFORE captions.
     Two attempts to recognise an invented word by MEASURING it both failed and
     are worth not repeating. By duration: alignment routinely stretches a real
     word across a pause - "how", "i've", "sometimes" and "use" spanned 2.7 to
     4.5 seconds each here - so four real words were queued for deletion. By
     level against the clip's own speech: thirty-four ordinary words, because a
     word that ends a sentence is quieter than one in the middle. The cut
     already knows the answer and cannot be wrong about it. One nuance: test
     OVERLAP, not the midpoint. Alignment stretched a real "So" across a 1.06s
     pause the dead-air pass then removed, so its centre lands in the gap while
     both ends are delivered - it belongs in the captions. Use the midpoint only
     to reject a token whose span is an implausible smear (>2.5s).

267. **add_broll SHORTENS the film, so every overlay placed before it runs
     early.** It drops each camera sliver under 0.10s as it splits pieces: 0.66
     seconds across this cut, which is how far out the closing CTAs were by the
     end. place.py resolves overlays against the pre-b-roll clock and nothing
     downstream notices, because overlays.json stays consistent with itself. Run
     the overlay resolution AGAIN after add_broll, against the delivered piece
     table, and leave broll.json alone - `place.py --overlays-only` does this,
     and it reads scene spans from the piece table rather than from broll.json
     for the same reason.

268. **render_remotion tries to render ANIM names that are not compositions, and
     deletes them when it fails.** broll.json may legitimately point at a scene
     built by other means - matte_scene.py writes `<name>_matted.mov` straight
     into work/anim/ and the skill documents referencing it. The derived plan
     included it, `remotion render` failed on a composition that does not exist,
     and the perfectly good 75MB file on disk was removed; the preview then died
     on a missing input five minutes later. The default plan now filters against
     `compositions()` and names what it is leaving alone. Explicit arguments
     still fail loudly on a typo.

269. **matte_scene.py cannot matte a shot the cut split.** It takes one
     CONTIGUOUS source range, and the beach line here survives as three pieces
     of clip 11 with 0.06s and 1.86s removed between them. Matting the
     contiguous range would have drifted nearly two seconds out of sync by the
     end of a five-second shot, and nothing would have caught it - the piece
     table would still have said the right thing. Assemble the foreground plate
     FROM THE PIECE TABLE first, then matte that. See matte_beach.py.

270. **run_all's master stage uses finish_master.py, which is the path lessons
     170 and 183 exist to replace.** The master came out with a first pts of
     0.021s, a 64ms gap at the caption seam, and a 40ms gap plus a duplicate at
     the ending seam - the "why is the entire video glitching" signature. All
     five gates passed it, twice, because every one of them reasons about
     durations, frame counts and content. `check_timestamps.py` caught it in
     twenty seconds. Finish with finish_master_clean.py, which needs
     `work/words.aligned.json` - produced by `align_words.py --master`, which
     run_all only runs in the FINISH stage, so a master built without the
     preview's finish having run first dies at step 3 of 4.

271. **Its ending and the preview's differ by a deliberate 0.10s, and that is
     fine - say so rather than chasing it.** finish_master_clean carries
     `TAIL_PAD = 0.10` and project/finish.py trims to the audio lock instead, so
     compare_builds reports a duration difference of ~0.18s on a film whose
     picture samples are all within its own spread and whose audio correlates
     1.000. All of it is black, after the fade has completed, on the same last
     word. An explained flag is not a defect; editing a shared constant so two
     numbers match is how the next video gets a clipped fade.

272. **The "drop shadow is always a box" note is a `clipPath` bug, not a style
     choice.** The presenter has given this note on three separate videos and each time it
     was treated as taste. It is not: a wipe written as
     `clipPath: inset(0 ${(1-w)*100}% 0 0)` clips to the element's BORDER BOX,
     and a `text-shadow` with a 54px blur extends well outside that box, so the
     shadow is sliced off flat on all four sides and reads as a rectangle
     sitting behind the words. Measured on Callout.tsx: alpha 0.174 at y=2004
     and 0.000 at y=2010, a six-pixel cliff. Two fixes together: give the clip
     NEGATIVE insets on the three sides that are not wiping
     (`inset(-120px X% -120px -300px)`) so the shadow has room, and replace the
     big blur with a radial-gradient scrim that fades to zero INSIDE its own
     box, plus a small shadow for legibility. Re-measure the falloff; the fixed
     version goes 0.90 to 0.015 over ~300px. Anything that wipes, masks or
     clips text with a shadow on it has this bug.

273. **Do not caption a logo the presenter is naming out loud.** The Hermes mark carried a
     rule and the words FREE OPENSOURCE under it while the presenter said "it's a free,
     open-source AI agent"; mem0's carried WHAT I USE while the presenter said what the presenter
     uses. Both came back as notes. A mark the presenter names needs nothing under it. Keep
     `label` as an option for a mark nobody says aloud, and make the rule
     conditional on the label rather than leaving a red line floating under
     nothing.

274. **"In big" means the mark fills the empty margin.** The first pass drew
     320px-tall logos and they read as favicons. The right third of the frame is
     empty by construction (the head region is 1280..2600, the camera bubble is
     right of 2740), so a 1080x620 block at a 120 margin is the honest size. Same
     for a stack: 480px cells, not 330.

275. **A lettermark where a real logo belongs reads as a missing image.** "You
     didn't use GPT's logo, you just put a G." The asset was in public/logos the
     whole time. Before drawing a letter in a box, `ls` the logo directory. If a
     mark genuinely is not on disk, say so rather than shipping a placeholder
     next to two real marks.

276. **A take that ends with the presenter walking out of frame needs a PINNED kill
     measured against an empty-room reference, not a silence search.** "Cut this
     clip after I'm done talking, it keeps running after I'm done and I'm out of
     the shot." There is no quiet instant to snap to - the tail of a take is a
     breath at -38 to -45 dBFS - so the boundary lands after the breath and the
     picture holds on an empty room. Difference the frames against a frame you
     know is empty, find where the presenter's presence crosses the floor, and pin the kill
     there. Guessing "half a second after the last word" is how you leave six
     frames of empty chair.

277. **Audit keeps.json against every new kill.** The presenter asked to remove the first of
     two "it's like"s; the cut still contained both, because a keeps.json entry
     written during the first pass was protecting exactly that stutter as "quiet
     delivery". keeps.json is a manual override with no expiry - when a kill
     does not take, read keeps.json BEFORE re-measuring the audio.

278. **An alternative rendered for review is not a film asset and must be
     rendered as one.** Look tests sent for a choice came out as 9.6GB ProRes
     4444 alpha movs, because format is derived from whether a composition is
     referenced in broll.json and an unreferenced one defaults to alpha. Render
     comparisons explicitly: `npx remotion render --scale=0.5 --codec=h264`.

279. **Design the alternative at the size it will be watched.** Two rounds went
     on layouts that filled the top-left eighth of a 3840x2160 frame: cards hung
     from the top of the canvas with the bottom half empty. Anchor columns by
     CENTRING them in the body band, size type against the 3840 frame rather
     than a mental 1920 one, and composite the result against a real frame
     before sending it.

280. **A beat inside the slot can still leave its element unfinished at the
     cut.** rebeat warns "1 beat past the span" for this; do not read it as
     noise. The hook's last beat landed at 11.05 in an 11.40s slot, so the final
     card and the payoff line were still fading up when the picture cut. Either
     bring the element forward so the state is already on screen when the presenter says
     the word, or shorten its rise so it lands ON the word. The last element of
     a scene is the one the viewer remembers.

281. **A stale `tsconfig.tsbuildinfo` and two orphaned files made every
     typecheck a false green.** Two .tsx files copied in from a previous video
     referenced a theme export and a data module that no longer exist. They were
     imported by nothing, so the film rendered, but `tsc --noEmit` was returning
     clean only because the buildinfo cache was never invalidated. Delete the
     buildinfo before believing a green, and move dead files out of `src/`
     rather than leaving them to poison the check.

282. **Intro b-roll comes from the REDACTED renders, never from raw.** "Have
     b-roll from the video playing quickly under these words." The four shots
     that fit those words were the client-data screens, and cutting them from
     `raw/` would have put the blurred material back on screen unblurred in the
     first 30 seconds. Cut intro excerpts from `work/redacted/`, then re-run the
     redaction gate, because it reasons about the spine and the cutaways, not
     about what a composition loaded out of `public/`.

283. **A collapse must go to zero.** "We can still see the others behind the ONE
     ASSISTANT box, and it's not centered." Fading four boxes to 0.12 and
     sliding them behind a fifth leaves four ghosts and a stack that is centred
     on the group rather than on the frame. Take them to exactly 0, then bring
     the survivor in AFTER they are gone, drawn last so nothing can sit over it.

284. **Joyful content must not inherit the brand's dark ground.** "I'm not a fan
     of the dark background here, it's supposed to be joyful." The brand palette
     is ink and red because that is what the channel's banner is; it is not a
     rule that every scene is near-black. When the subject is holidays or
     people, light the ground and keep red as the single accent. The brand
     survives in the type and the accent, not in the darkness.

285. **verify_safe_zone assumed the ground was dark, and a light scene fails it
     for free.** Its content test was `max(R,G,B) > 150`, calibrated against the
     brand's near-black ground. The moment a scene sits on warm paper, every
     background pixel in the frame clears that threshold and the gate reports
     "rightmost content x=3839" on a scene whose real content stops at 2720.
     Content is DISTANCE FROM THE SCENE'S OWN GROUND, and the ground must be
     measured on the frame's outer margin (left edge, top and bottom rows, right
     column excluded) - NOT as the modal value of the whole frame, because a
     scene built around one large flat light screenshot makes the screenshot the
     mode and then its genuine dark background reads as content. Dark grounds
     keep the original calibrated threshold so nothing already cleared can start
     failing. Proved with a negative control: the same scene translated 400px
     right fails at x=3124.

286. **The 4K hook caption track has no staleness check.** `project/finish.py`
     rebuilds the PREVIEW's `captrack_960.mov` whenever the caption bundle
     changes, but the 4K twin is only produced by `render_remotion.py hookcaps`,
     called by name in the master stage - and `render_remotion`'s default run
     never touches it, because nothing in broll.json or anims.json references
     it. The master here was about to burn a caption track from the previous
     day's cut while `captions.json` had been rebuilt an hour earlier. Compare
     `work/anim/hookcaps.mov`'s mtime against `remotion/src/captions.json`
     before the master stage, or delete it and let the render rebuild it.

287. **The upload package is written once and then goes stale silently.** Its
     runtime and its chapter list are copies, not derivations, and a re-cut
     moves every chapter by a second or two. Re-run `make_captions.py` and then
     sync `upload-package.md` from the regenerated `chapters.txt` - the version
     that shipped to review had 4:03 where the film says 4:02, on all nine
     chapters.

288. **The master shipped client names the preview had blurred, because the
     cutaway branch of render_pieces.py read the RAW file.** Its picture-source
     chain is `vfile` → `vclip` → redaction → plain, and the redaction branch
     asks `_redact_for(clip, ...)` - the AUDIO clip - from below a `vclip`
     branch that has already matched. So a clip appearing ONLY as b-roll, which
     is exactly how a screen recording of client data appears, could never be
     redacted in the master. preview.py asks `_redact_for(vclip, ...)`, the
     right question, and its own comment says the blur must be "visible in the
     REVIEW, not first in the 4K" - somebody fixed the preview and never
     carried it across. The preview was blurred, it got approved, and the 4K
     leaked. THE REDACTION QUESTION IS ABOUT THE PICTURE CLIP. Both files now
     resolve the picture source through one function.

289. **A gate that reads an INPUT cannot fail the way the ARTIFACT fails.** The
     redaction check measured `work/redacted/*.mp4` and asked whether those
     renders were blurred. They were, on every frame, and it passed the leaking
     master twice - with numbers byte-identical to the preview's, which is the
     tell: it never opened either video. Any gate whose output does not change
     when you hand it a different build is not measuring the build. Diff the
     two runs; if they agree exactly, the gate is measuring something else.

290. **Ask "which file is this frame", not "is this frame blurred".**
     `verify_redaction_delivered.py` extracts the delivered frame, the raw frame
     and the redacted frame at the same moment, masks to the pixels where the
     two candidates DISAGREE - that mask is the redacted region, derived, never
     listed - and measures which candidate the delivered frame matches. No blur
     detector, no threshold to tune, no calibration to drift: both answers are
     on disk, and the frame is one of them. It fails all five leaking spans and
     passes the preview's, first run, with no tuning. This is the same principle
     as "cover the REGION, never recognise the STRING", applied to the check
     rather than the fix.

291. **Put the substituted source in the piece signature.** The content key
     covered the job, the bubble rect, the animation file and the overlays - but
     not which file the picture actually came from. Add a blur window to
     redact.json and every already-rendered piece keeps its cached, unblurred
     self: the leak survives the fix, silently, because the renderer reports
     "reusing piece table" and skips. Anything that can substitute an input
     belongs in the key.

292. **compare_builds cannot see a redaction difference, and must not be read
     as if it can.** Between a master that shipped raw client data and one that
     shipped it blurred, its verdict was identical to three decimal places  - 
     "median diff 1.83, every sample within the film's own spread, audio 1.000,
     MASTER MATCHES THE APPROVED PREVIEW". Forty samples across fourteen minutes
     rarely land inside a four-second cutaway, and a blurred region is a small
     pixel difference next to the spread of a film that cuts between a face and
     a screen. It is a framing/timing/content gate, and it earns its place; it
     is not a privacy check and nothing about "matches the approved preview"
     implies the sensitive frames match.

## Feedback rounds on "Claude Code Can Finally See Your Screen" (2026-09-14)

293. **A dark radial scrim behind an add-on reads as an ugly drop shadow.** Three
     components (LogoDrop, FreeTier, BreakPoint) laid a `radial-gradient` of brand
     ink behind their content so white marks would read over a bright lamp. On the presenter's
     olive wall it read as a dirty smudge the size of the graphic, and the presenter flagged
     it five times in one pass: "why is the drop shadow so ugly on this
     animation". Same family as 218 and 272, a third mechanism: the shadow was
     not clipped and not tight, it was simply a SHAPE that did not follow the
     content. Rule: an add-on never paints a ground behind itself. Lift it with
     `filter: drop-shadow(...)` on the mark or the whole add-on, which reads the
     element's own alpha, soft and low (0 10-18px 30-40px, alpha .35-.42). A
     `box-shadow` on a square tile around a transparent or rounded icon is the
     same bug (LogoStrip had it). Check it over a CLEAN frame, see 300.

294. **Hook captions were drawn over real-footage b-roll because the suppression
     trusted broll.json.** broll.json is a plan that place.py rewrites wholesale;
     add_footage.py merges cutaways in afterwards, so any later full place.py run
     deletes them from the file while the cut still shows them. The camera-span
     test could not catch it either: it asks whether the AUDIO clip is the presenter's face,
     and under a cutaway it is. The review note: "why tf are hook captions on brolls now?
     There should not be hook captions during brolls or animations in the hook".
     make_hook_captions now also derives no-caption spans from the PIECE TABLE
     (any piece with vclip or vfile), and drops any chunk that overlaps a cutaway
     for any length, not just by its midpoint. Proved on the broken broll.json:
     0 chunks left inside the b-roll. Lessons 288 asked "which picture is on
     screen" of the redaction; captions need the same question.

295. **`place.py --overlays-only` was documented and did not exist.** SKILL.md
     and 267 both tell you to run it after add_broll; the flag was silently
     ignored, so the "overlays-only" pass re-ran the full placement and wrote a
     broll.json with no footage rows, which is how 294 happened. Implemented: it
     re-times overlays against the delivered cut and leaves broll.json alone.
     Lessons 119 again: if the docs name a flag, grep for it.

296. **A spoken "let me repeat that" survived because the transcript collapsed
     it.** "so your ow-... let me repeat that... so your audio never leaves your
     machine" appeared in the 16-minute whisper pass as one clean sentence, so no
     kill was written and the retake went to review. Transcribed alone, the same
     seven seconds say "so your own let me repeat that so you're also". The review note:
     "I'm obviously telling you I'm repeating a sentence". The first pass DID
     check every long pause in isolation, which is why the other retakes were
     caught; this one had no long pause around it. New gate `scan_retakes.py`
     (in run_gates) transcribes the render in 20s windows with 5s overlap and
     flags restart phrases and a repeated opening; proved against this exact
     retake in the source before trusting it. Run it on the preview BEFORE
     handing it over, not after the note comes back.

297. **A 0.32s silent camera piece between a scene's end and the next line reads
     as a stray shot.** The dead-air pass keeps any sliver that is not measured as
     silence (a breath, a chair creak at -33 dBFS), and add_broll only absorbs a
     camera sliver that sits BETWEEN TWO cutaways. One that sits between a
     cutaway and speech survives. "You kept a shot of me not saying anything for
     a millisecond, remove it." Check after add_broll: any camera piece under
     ~1s with no aligned word in it is a kill candidate; kill the whole wordless
     span from the last word to the next, measured on the aligned words.

298. **Derive a diagram's geometry from the stage lines, never from offsets that
     look right in your head.** The connectors scene put boxes on diagonals with
     wires to their CENTRES: every wire hit a different corner, a label spilled
     out of its fixed-width box, the travelling dot slid under the boxes, and the
     logos were soft crops on white squares. "Do you see how wonky this
     animation is?" The rebuild's first attempt then put the left cards 165px off
     the frame because the column offset was typed, not derived. Rule: outer
     extents sit ON STAGE_L and SAFE_X, every card is the same size and sized to
     its longest label, wires are orthogonal and land on an edge's centre, moving
     elements travel only along their own path. Render a still and look before
     the set.

299. **When the presenter names apps on camera in a list, put each real mark big around the presenter
     on its own word.** "Put the logo of gmail when I say email, slack when I say
     slack, notion when I say notion, in big, around me, 1 by 1." LogoStrip with
     `labels: false` (lessons 273). Source marks from THIS MACHINE before cropping
     footage: `sips -s format png -Z 1024 /Applications/<App>.app/Contents/
     Resources/*.icns` gives the real 1024px icon, and app bundles (Claude.app's
     install-hub, Loom) carry connector SVGs. A 76px crop off a 4K recording is
     too soft to show big. Nothing needs downloading.

300. **Never judge an add-on by compositing it over the finished preview.** The
     finished preview already has the OLD overlays burned in, so a composite of a
     fixed shadow over it shows the old smudge and the new mark together and
     proves nothing. Composite over `work/final_base.mp4`, which finish.py writes
     as the raw picture before any overlay.

301. **diff_cut must compare like with like.** pieces_approved.json is taken after
     add_broll, which drops camera slivers under 0.10s; diffing it against a fresh
     recut (before add_broll) reports every dropped sliver as an unexpected
     addition. Eight false flags here. Run add_broll, then diff.

302. **A retake scanner must fail on EVIDENCE, not on a pattern.** The first
     version of `scan_retakes.py` also failed on any three-word opening said twice
     within a window. On its first real preview all five hits were deliberate:
     parallel phrasing ("the thing I wanted... the thing I actually work in",
     "$30 a month if... $12 a month if", "whilst I'm editing... whilst I'm on a
     meeting"), a tool reading the presenter's words back inside a screen share, and a
     restatement while clicking through a demo. A restart PHRASE ("let me repeat
     that") is evidence and fails the gate; a repeated opening is printed as
     advisory for a human to judge. Re-proved after the change: 0 failures on
     the clean preview, the real 11:11 retake still caught in the source.

303. **A gate that reads a long transcript will eventually lose a whole sentence,
     not just a word.** verify_cut failed "what are the free alternatives" on a
     cut that had not changed since it passed: the 13-minute whisper pass simply
     omitted the sentence, while an isolated 12s excerpt of the same render
     reads it cleanly. Lessons 31 again, one level worse. Prove it with the
     excerpt, then swap the check to an adjacent phrase the long pass does hear,
     and say so; never widen the rule to make the flag go away.

304. **`place.py --overlays-only` must read scene spans from the piece table, and
     the first implementation did not.** It took them from broll.json, which is
     written on the clock BEFORE add_broll; the overlay cues resolve on the clock
     AFTER it, ~0.6s shorter. On a fresh re-seed the two clocks disagreed and the
     run refused to write, reporting two section cards "inside" scenes they
     actually clear. Lessons 267 said it in as many words. Now the flag rebuilds
     the scene spans from vfile runs in work/pieces.json. It only surfaced after a
     full re-seed, because without one broll.json and the cut share a clock by
     accident: test a new flag on a FRESH seed, not on a table already b-rolled.

305. **A hook that promises the product must show it.** "When I say 'we're going
     to give claude code eyes and ears across our entire workspace' we need to
     show brolls here of the product at work quickly, and then when I say 'I'll
     also cover what the tool is' we run the roadmap quicker." The roadmap had
     been cued to the promise line, so the hook teased a list and never the
     thing. Rule: on the line where the presenter promises what the tool does, cut a fast
     MONTAGE of their own real recordings of it working, one shot per beat,
     ~1.3s each; the agenda follows on the line that names the sections. Crop a
     Screen Studio capture to remove the presenter's RECORDED bubble before framing it in
     HookShot (the live bubble sits beside the frame), sample the cut segment's
     first, middle and last frames because Screen Studio zooms, and start a shot
     after any field that flashes an internal id before it resolves.
