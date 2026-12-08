---
name: video-editor
description: Edit a filmed talking-head video end to end, from raw clips to an upload-ready master, with captions, chapters, animated graphics and a verification pass that checks its own render. Use when someone gives a folder of footage (local or a Drive link) and asks for a video to be edited, cut, tightened, finished or re-cut. Handles tight cutting, dead-air and filler removal, retake and stumble removal, removal of spoken notes to the editor, sensitive-information blurring with motion tracking, audio mastering, motion-graphic scenes and overlays, and a gate that refuses to ship a broken render. Also use for notes and fixes on a video it already edited.
license: MIT
---

# Video editor

Turns raw clips into a finished video. The engine is generic; every per-video
decision lives in the project folder as data, so the same pipeline edits any
channel's footage in that channel's own look.

## FIRST RUN: check the machine, then set up the brand

**Run `python3 tools/check_setup.py` before anything else, on every machine.**
It probes, it installs nothing, and it exits non-zero with the exact command
for each thing that is absent. Read its output and offer to install the
missing items ONE AT A TIME, asking before each: a run that installs a 1.5GB
model and a torch wheel without being asked is a run nobody will trust again.

Two of its checks are the ones that cost a whole session when they are skipped.
The whisper model is a 1.5GB download whose absence does not surface at the
transcribe step; it surfaces six stages later as a missing JSON, and the
obvious reading of that error is a bug in the pipeline. And a venv package that
pip installed for the wrong architecture is present to `pip list` and absent to
`import`, so the script imports every one of them rather than listing them.

Re-run it whenever a stage fails for a reason that smells environmental.

## FIRST RUN: set up the brand before anything else

**Read `brand/brand-guidelines.md` before you do anything in this skill.** If
its first line still contains `STATUS: PLACEHOLDER`, stop. Do not copy footage,
do not transcribe, do not render. Run the setup in
`brand/SETUP.md` with the user, write their answers into
`brand/brand-guidelines.md`, and only then start editing.

This is not ceremony. Every graphic, caption and card in this pipeline reads
its colours, type and motion from that one file. Editing a video against the
placeholder produces a technically correct render in a stranger's palette,
which is worse than no render: it looks finished, so the mistake is only caught
after someone has watched it.

The setup asks four things and takes about two minutes:

1. Their website or channel, so the colours and type can be measured rather than guessed.
2. Two or three videos whose editing they like, so the pacing and graphic density have a reference.
3. Which editor they use (Premiere Pro, Final Cut Pro, DaVinci Resolve or CapCut), which decides the hand-off format.
4. Which formats they post (long-form 16:9, shorts 9:16, square 1:1), which decides what gets rendered.

Write the answers in, change `STATUS: PLACEHOLDER` to `STATUS: CONFIGURED`,
and the gate opens. A user who wants to skip it can set the status themselves
and live with the defaults.

## Offer the review desk

`review-app/index.html` is a one-page workspace for running edits: the user
names one, drops in the footage, writes the brief, then watches the cut and
pins notes to exact frames. `review-app/README.md` says how to publish it as
an artifact on their account and how to restyle it to their brand first.

Offer it once, when a review is about to start, and never twice. Typed notes
work fine and some people prefer them.

It is worth offering because of what it fixes, which is not convenience:

- **A note pinned to a frame cannot drift.** "About two minutes in, the caption
  thing" costs a round of guessing. `2:14.30 [caption]` does not.
- **The notes come back as data.** They are read from the artifact's database
  rather than retyped out of a message, so nothing is transcribed and nothing
  is lost between the review and the fix.
- **Marking each one fixed is visible.** Set `status` to `fixed` as you work
  and the entries turn green in their list, so progress is legible without
  anyone asking for it.

**Write `cutPath` on the project whenever you render a cut**, as the absolute
path of the file you produced. A browser cannot open a path on its own, and a
long-form preview is far past the 32MB upload ceiling, so the cut stays on
disk and the user picks it. Printing the exact path above the picker is the
difference between one click and a hunt through folders:

    {"op":"update","path":"projects/<id>","data":{"cutPath":"/abs/path.mp4"}}

**Tell them to press Attach after the first load.** A cut of any size can live
in the page: one asset is capped at 32MB, so a bigger file is sliced into
parts and reassembled in the browser. Once attached it plays there every
visit, which is what makes a timestamped note possible at all. Loading from
disk stays available for anyone who would rather not upload.

One thing to say plainly, because it will otherwise be discovered at a bad
moment: it cannot start a run. Every button assembles a prompt for a human to
paste.

## Every correction goes in learnings.md

When the user corrects something, write the rule into `learnings.md` as a dated
entry before fixing it, in the format that file documents. The point is not
record keeping. A correction that is only applied is a correction you will need
again on the next video; a correction that is written down is one the skill
reads at the start of every run. Check that file before the first cut.

## What to ask for up front

1. **Footage** - a Google Drive folder link (set to "anyone with the link") or a local path.
2. **Title** - used for the project folder name and the upload package.
3. **Script** (optional) - a Notion link or pasted text. Only useful for spotting
   beats the user intended but skipped; the cut never depends on it. A private
   Notion link needs `/mcp` auth, so ask them to paste it if the fetch fails.

Then confirm four things before building. Recommend the first option in each:

- **Pacing** - pause cap between sentences. Default 0.32s (plus 0.15s safety margins
  each side, so ~0.6s effective). Tighter reads breathless; looser reads slack.
  **Whatever is chosen, PIN IT IN THE PROJECT, never in the shell.** `recut.py`
  takes `PAUSE_CAP` from the environment; a cut was made at 0.07 from one
  terminal, once, and written down nowhere, so re-running the chain for a
  round of fixes silently rebuilt it at the 0.14 default and the film came
  back **13.5s LONGER** than the one the user had just asked to be tighter. Every
  gate passed - the only symptom was a runtime. Put it in the project's
  `run_rest.py` env with the measurement beside it, and re-read the runtime
  after any re-cut: a delivered length that moved by more than the kills you
  added is a question, not a rounding.
- **Fast forwards on screen navigation** - default **no**. Speed ramps carry null
  audio, which manufactures dead-air gaps. Cut straight to speech.
- **Personality asides** - keep or cut. Default keep; they're what makes it feel human.
- **Music** - a licensed track under the hook, none under the body. Never a
  synthesised bed; it reads as a system chime. See the Music section: expect two
  or three rejected suggestions before one lands, so send playable LINKS rather
  than downloading a guess.
- **Style: CLASSIC or GLASS.** The user wants to choose per video. CLASSIC is the default
  look (ink + one accent, flat plates, `Root.template.tsx`). GLASS is the motion system
  built for a software walkthrough: charcoal room, one ambient hue per
  section, glass panes, graphics BEHIND the presenter via a matte, word-by-word captions.
  Its library, templates and pipeline pieces are listed in
  `tools/remotion/glass/README.md`; copy them in at setup when the user picks it.

## Setup

```sh
export EDIT_ROOT="$HOME/video-edit/<slug>"
mkdir -p "$EDIT_ROOT/raw"
# Drive: gdown --folder "<link>"   (into $EDIT_ROOT/raw, creates one subfolder)
# whisper: brew install whisper-cpp; model at ~/video-edit/models/ggml-large-v3-turbo.bin
# venv: python3 -m venv ~/.video-edit-venv; pip install gdown opencv-python-headless playwright numpy
#       ~/.video-edit-venv/bin/playwright install chromium
```

Every tool reads `EDIT_ROOT` from the environment and fails loudly without it.

## Order of work

**Understand the material first.** Run `channels.py` before anything else: it
measures per-clip channel levels into `channels.json`, and a mic recorded to one
channel silently ruins the master. Then probe every clip (`ffprobe`) for
resolution, fps and codec. Extract frames and actually look at them.
Cameras frequently record the mic to **one channel only** - check before anything else,
because it silently ruins the master. Note which clips are camera and which are screen
recordings; they usually differ in resolution and fps.

Then:

1. `transcribe.sh` - 16k mono WAV per clip, word-level whisper JSON.
2. **Read the whole transcript, and WATCH every clip against it.** Contact-sheet
   each b-roll clip at ONE SECOND per frame - not every two, not every five  - 
   and write down what each second contains before choosing a single offset:
   "clip 8: 2-4 the + menu and New bot, 5-14 naming it, 15-25 the description
   being typed". The note, after a pass built on coarser sampling: "please
   actually watch every frame of every broll to understand exactly what each
   part of a broll is doing, and use them where they fit." Nine of twenty-seven
   were pointing at the wrong moment on one video, and on the next round a shot
   of the description was sitting under "a name and a title", because the clip
   was sampled rather than watched. Also check that two cutaways of the same
   clip do not share source range, or the same few seconds of UI plays twice.

   **AND THE SECOND-BY-SECOND READING GOES IN THE PLAN, BESIDE THE OFFSET.**
   Every `plan._B` row already carries a note; make that note say what is on
   screen AT THAT OFFSET, not what the shot is for. The reason is that this
   rule keeps being broken in a way nothing catches: the round that produced
   *"show me clicking on Keys first, instead here you're already showing the
   next step"* had two shots with their offsets SWAPPED - `bconnect` on the
   copy-code dialog and `bpair` on the dashboard. Both rows named the right
   clip, both cued the right sentence, every log line was green, and the only
   way to see it was to re-watch the clip. A note reading "15.0: the COPY CODE
   dialog" under a row cued to "you choose to connect" is a contradiction you
   can read in the diff. Writing the sheet down is not paperwork; it is the
   only artefact that survives to be checked.

   **A CLEAN WINDOW IS SHORTER THAN THE CLIP.** Phone recordings in
   particular: an iOS long-press blurs the whole screen behind its menu, and
   on one 33s capture that removed 2.5s in the middle and 3.5s at the end.
   Eyeballing a contact sheet misses it. `cv2.Laplacian(...).var()` on the
   top third of each frame, sampled every 0.5s, separates the sharp windows
   from the blurred ones in one pass - then choose offsets inside a sharp run.
   The same scan tells you honestly when a note asking for a LONGER shot
   cannot be satisfied, which is a thing to report, not to silently ignore.

   **A clip usually does the same thing TWICE and only one of them is the
   line.** Clip 10 picks a model at 4-9s and again at 12-16s; the first is the
   strong one and the second is the cheap one, and "put them on a cheaper
   model" wants the second. Clip 11 changes the keep-warm number at 15.5-18s
   and the idle timeout at 19.5-25.5s - two beats, two cutaways, and a single
   shot spanning both plays the wrong half under each line ("it should end a
   little bit after I switch it from 3 to 5, instead you keep playing it until
   I'm changing the idle timeout").

   **A CONTINUOUS RUN'S LEADS ARE SOLVED, NEVER TYPED.** When shots butt end
   to end, every lead depends on the one before it, so fixing the gap
   `add_footage` names just moves it to the next seam - and the next run
   reports the same thing one shot later. That happened twice, on a six-shot
   sign-in flow and again on a ten-shot walkthrough, and both times the
   by-hand pass took four rounds to converge and still left a 0.01s overlap.
   Resolve each cue with `cues.to_timeline()`, walk the list once carrying the
   previous shot's end, and write `lead = end - cue` for every shot after the
   first. One pass, no cascade.

   **CUE EVERY CUTAWAY TO A SPOKEN LINE. Never to a timecode.** A timeline
   window moves whenever the cut does, and it moved twice: one re-cut left all
   27 cutaways up to 12.8s from the line they were chosen for, and the round
   after that they had drifted again into "when I say 'you hit new bot' you're
   not showing that" and "I'm saying you give it two things, a name and a
   title, yet the broll is of me giving it a description". Remapping by hand
   after every change is the instruction that replaced, and it failed the same
   way twice. `plan.FOOTAGE` rows carry `(cue_clip, phrase, lead, dur, ...)`
   and `add_footage.py` re-resolves them on every build; it also prints the
   words each cutaway sits over, so a wrong one is visible the first time.

   **NOTHING GOES OVER A SCREEN SHARE THE PRESENTER IS NARRATING.** A cutaway there hides
   the thing being described: "why tf are you putting a broll on a screen
   shared section, I'm talking about hitting an error and you've hidden that."
   Cutaways belong over the CAMERA. The one exception used to be `CHROME`, a
   note about the edit rather than about content - and that is gone too: "remove
   this note, no need for it, I'm literally saying it." If the presenter says it out loud,
   the screen must not also say it (lessons 33, 38).

   **THAT RULE BANS A LABEL, NOT A HEADLINE.** It was written about a caption
   naming the thing the picture was already doing, and reading it as "never put
   the presenter's words on screen" leaves the presenter's strongest promises bare. Two notes in one
   round, both asking for the opposite: *"when I say no code required and copy
   paste any prompt, let's motion design and animate those on screen"* and
   *"here when I say cloud servers, animate the word 'cloud servers' on
   screen under my face."* The distinction is what the words are DOING. A line
   that describes what is already visible is noise; a short phrase the presenter is
   landing - a promise, a term the presenter is naming for the first time, a number - is
   the thing itself, and typography is how a video emphasises it. When in
   doubt, a claim in the hook gets the treatment and a description of a
   screenshot does not.

   **WHEN THE PRESENTER NAMES A THING THAT EXISTS ON VIDEO, SHOW THAT VIDEO - DOING THE
   THING, AND BEFORE YOU SHOW WHERE IT LIVES.** Four notes in one round, one
   rule. A founder described as an ex-OpenAI researcher got a push into the presenter's
   blog post, and *"you can put the announcement video because the presenter's speaking in
   the announcement video. That would communicate it a lot more than just
   zooming into an article where the audience member can't really read much of
   it in that short time span."* A tool got its GitHub repo and not its demo:
   *"you didn't show the demo of that product. You need to show the demo first
   ... and then show the repo."* A morphing text box opened on the finished
   result: *"show the person typing it and the thing loading in real time. The
   wow effect is how fast it can do it as it's being typed"* - the shot had been
   cut 23 seconds late, at a moment where the same answer sits as a settled
   row. And a compaction demo got an unrelated index page. So: find the real
   recording, cut it at the moment the thing HAPPENS rather than after, and START
   it the moment it becomes the subject (right after the prompt lands, not on
   the word naming the result: *"start the Hyperframes video earlier"*, twice,
   after it was moved once from "you're watching" to "rendered it into"); put
   the repo, the article or the ranking AFTER the proof, not instead of it. If
   the demo genuinely cannot be sourced, drive the live product yourself and
   record it - a Playwright pass that types a query and captures the result at
   50fps is twenty lines and beats a screenshot of a README.

   **THIS INCLUDES THE HOOK'S OWN EVIDENCE, AND IT CAME BACK AS THE FIRST NOTE
   OF A ROUND.** A claim about what Anthropic's engineers said got their
   engineering POST, rendered as a page - and the first note was simply the
   question this rule is: *"is this the best reference picture? Is there a
   video? Did they say it in a video or something? If there is a better source,
   like a video, then maybe we can put it of them speaking on stage."* There
   was one, and it took a single search to find. A page is what you reach for
   when the recording has not been looked for. So `PaperShot` and every other
   document treatment is the SECOND choice by definition: before building one,
   search for the talk, the launch video or the demo, and say in the plan what
   you searched and what you found. "There is no recording" is a finding; not
   having looked is not.

   **AND A NEWS STORY ABOUT A PRODUCT IS NOT THE PRODUCT.** Same rule, third
   round, new disguise: a claim that a vendor had launched a new tier got a
   real, correctly-sourced HEADLINE about that tier, and the note was simply
   *"is the $500 a month subscription not live yet to show them that?"* - read
   it as "if it exists, show me the thing, not the coverage". It did exist,
   and the vendor's own page carried the table. So the order is the vendor's
   own page, then their docs or help centre, then the press. When the public
   pricing page does not print the number (it advertised "from EUR 103, your
   choice of 3 usage tiers"), the help article that does IS the primary
   source, and it is worth the extra fetch. If headless capture is blocked on
   that host, open it in a real browser rather than falling back to the
   article - a block is a captcha-free obstacle, not a verdict on the
   source.

   **AND WHEN THE ARTEFACT ARRIVES, IT ARRIVES BESIDE THE PRESENTER.** The second half of
   that same note: *"I don't think it needs a full screen animation. I think you
   can put it as an add-on next to my face, or you can have my camera move a bit
   to the left with this picture coming in from the right without cropping it."*
   A five-second piece of evidence is not an idea that replaces the speaker; it
   is a thing the presenter is pointing at. Frame it (`HookShot` with `safeX`, so the live
   bubble keeps the presenter's face) or make it an add-on, and do not crop the artefact to
   make it fit - cropping away the text is cropping away the evidence. See
   "Add-on, not full frame, for a short explainer", which is the same rule.

   **AND MEASURE THE FRAMING BEFORE YOU PLAN A SINGLE MARK.** The rule above
   assumes there is somewhere for the artefact to go. On a tight close-up there
   is not, and that is not rare: measured on one hook, the speaker's head spanned
   x 700-1250 of 1920 with an instrument on one side and a second person on the
   other, so every "beside the speaker" position was over either the face or the room.
   Placing marks there anyway is how a graphic ends up covering the thing it was
   meant to support.

   So before choosing any position, measure where the speaker actually is on a
   frame from the beat in question, not from the plan and not from a different
   shot. Then pick:

   - **Room beside the speaker.** Place the add-on there. This is the normal case.
   - **No room.** The CAMERA MAKES THE ROOM: ease the picture down to about half
     width, anchor it to one corner, and let the marks arrive in the space that
     opens, over the house ground. One presenter put it as: *"have my camera
     move a bit to the left with this picture coming in from the right."*
   - **Several marks and a tight frame.** Same move, then grid them in the freed
     space rather than scattering them round the edges.

   One camera move, eased, holding until the beat ends. Do not resize per mark:
   a frame that breathes in and out reads as a mistake rather than as emphasis.

   **AND THEIR OWN BACK CATALOGUE IS AN ARTEFACT TOO.** The rule below gets
   applied to other people's work and forgotten for the presenter's: two cross-promo beats
   went out as a line of type in a plate - "Bot Mode - a team of them" - and
   came back as *"instead of this animation, we could animate on-screen the
   thumbnail and title of that YouTube video"*, twice in the same round. When
   the presenter says "I covered that in my X video", the video exists, has a real
   thumbnail, a real title and a real view count, and all three are one API
   call away (a channel-analytics MCP if one is connected, or the channel page).
   Show the card. The same goes for anything else of the presenter's the presenter names in passing:
   a repo, a post, a site.

   **AND EVERY TIME THE PRESENTER CTAs SOMETHING OF THEIRS, ITS PLATE GOES ON SCREEN - NOT
   JUST AT THE END.** Same rule, next film, twice in one round: *"here since
   I'm calling out my CTA, put the article CTA animation on screen at the
   middle bottom like we do at the end of the video"* and *"here since I CTA my
   article, put an on-screen animation of my article on screen."* The CTA set
   already exists and already runs over the ending; a mid-film mention of the
   article, the newsletter or the site is the same ask and gets the same plate.
   Grep the transcript for their own domain and brand names once per video and
   cue one at each hit - this is NOT the "if the presenter says it out loud the screen
   must not also say it" case, because a CTA is an instruction to the viewer
   rather than a label on a picture, and the user has asked for it four times across
   two films.

   **AND "DO NOT FABRICATE" MEANS SOURCE IT, NEVER LEAVE IT BLANK.** This is
   the failure mode of the rule above, and it is worth naming because the
   reasoning feels responsible right up to the moment the user sees it. A scene about
   how many community plugins exist was drawn as a list of rows with anonymous
   grey BARS where the names go, on the argument that inventing names would be
   fabricating evidence. True, and only half the thought: *"actually have a
   bunch of the mods names instead of the blank placeholders bc this doesn't
   make sense, you can find them on X, other YouTube videos, GitHub, etc."* A
   placeholder is not neutral; it reads as unfinished art, and it is the one
   thing on screen that is definitely not real. The answer to "I must not invent
   this" is twenty minutes of sourcing - the vendor's own page, their own
   recordings, the public catalogues - not a grey bar. If a name genuinely
   cannot be sourced it does not go in, and the list is shorter.

   **A PLAUSIBLE NUMBER IS THE ONE THAT SLIPS THROUGH, AND A SHORT LIST IS THE
   SAME FAILURE.** The grey-bar version of this is easy to catch, because a
   placeholder is visibly unfinished. The next film shipped `spend = 148` as a
   monthly subscription figure - a number nobody questions, invented to fill a
   slot, sitting next to figures that were all properly sourced off vendor
   pages. Nothing distinguishes it on screen. So **every figure that reaches a
   frame carries its source in the plan**, beside it, as a URL or a timecode in
   their own footage, and a figure with no source line does not render. When one
   genuinely cannot be found - a price tier that appears on no page the vendor
   publishes - that is a blocker to report, not a gap to fill.

   The other half: the COUNT of a sourced set comes from the sourcing, and
   stopping early reads as a claim too. A list built to illustrate "an
   extensive list" shipped with three rows and got *"the extensive list, do we
   only want it to be 3 items long? I thought it would be a lot more
   extensive."* Three real rows under the word "extensive" contradicts the line
   the presenter is saying. Source until the set matches the claim, or the claim is wrong.

   **AND THE ARTEFACT ITSELF, NOT A TYPESET VERSION OF IT.** Headlines set in
   the brand face got: *"actually put the screenshots of the headlines and
   articles and titles, not a fabricated animation from Remotion. Like exactly
   this, but the actual thing."* A headline the viewer can see came from Tom's
   Hardware is evidence; the same words in Inter Black are a claim about what
   people are saying. Keep the DEVICE - the cut, the rhythm, the count - and
   fill it with real captures: crop the page's own `<h1>` with an element
   screenshot, after removing consent overlays and letting webfonts settle.
   Same for engagement: when the presenter says a post got thousands of likes, show THE
   POST with its counter, not the repo it links to.

   **AND THE ARTEFACT HAS TO SAY THE THING.** Real is necessary, not
   sufficient: a cycle of real but NEUTRAL headlines ("Introducing System One
   Models", "now available on AI Gateway") got *"you didn't put headlines that
   are saying good things about it"*. When the line is about praise, the
   captures have to carry praise - search the platform and pick the rows whose
   titles actually make the claim. A YouTube `ytd-video-renderer` row is the
   ideal unit: thumbnail, title, channel and view count together, and it comes
   out near 4.3:1 rather than the 37:1 strip a one-line `<h1>` gives you.

   **A HIGHLIGHT IS TYPOGRAPHY, NOT AN EVENT.** Draw it at full strength on
   the FIRST frame the thing appears and never animate it: *"highlight the word
   from the get-go. Don't make an animation to highlight the word. Have the
   word already highlighted."* A mark that arrives is a second thing to watch
   in a shot that already has one. Same for the rings on a cutaway - `at: 0`.

   **AND STRIP THE CHROME TO WHAT THE USER ASKED FOR.** A real artefact is not a
   licence to keep all of it: search-result rows carry a thumbnail, a channel,
   a description and a chapter list, and the note was *"I just want the text,
   like the titles... without the thumbnail."* Crop the capture to its own ink,
   then drop the paper - a white page behind black text becomes a slab on a
   dark film, so convert to white-on-transparent and let it composite onto the
   film's own ground. The glyphs, the face and the line breaks are still the
   capture; only the background is gone.

   **SIZE A SET OF CAPTURES ON THEIR TEXT HEIGHT, NOT BY FITTING A BOX.**
   Fitting each into a common box makes a short title enormous and a long one
   tiny, because the box constrains whichever dimension runs out first. Scale
   so the LINE height matches across the set, clamp the width, and drop any
   member that cannot reach the shared size - a 26:1 title or a three-line
   article clamps to a third of the others and reads as a mistake.

   **MEASURE A WORD'S RECTANGLE AT CAPTURE TIME IF YOU INTEND TO HIGHLIGHT
   IT.** Wrap the word in a span in the live DOM, read its rect relative to the
   element, and store it normalised beside the image. Guessing it afterwards,
   against a screenshot whose layout can no longer be queried, is how a ring
   ends up next to the thing it is ringing. Two traps in that capture: a `/g`
   regex is STATEFUL, so `.test()` in a loop skips every other match - give the
   test its own non-global copy; and the browser-side script must TAG the
   element it chose (`data-grab`), because re-querying by selector can resolve
   to a different node.

   **AND A MEASURED RECT IS ONLY VALID IF THE ELEMENT RENDERS AT THE GEOMETRY
   YOU MEASURED AGAINST.** Measuring correctly is half of it; the CSS can
   invalidate the measurement underneath you and nothing reports it. Two rings
   in one round landed on the wrong line - "Hardware-accelerated ray tracing"
   instead of the bandwidth, "prompt eval count" instead of the eval rate  - 
   because the container used `objectFit: cover`, which CROPS the image to
   fill the box, so a fraction of the WHOLE image no longer addresses what is
   on screen. Anything that changes the mapping does this: `cover`, a
   `transform: scale`, a crop, a container of a different aspect. **Give the
   box the image's own ratio** (width = height x w/h) and use `fill`, so the
   fractions stay exact. Then check the ring by cropping those pixels out of
   the rendered frame and looking at them, every time - the same proof the
   measurement itself demands.

   **AND WHERE THERE IS NO DOM TO QUERY, THERE IS NO HONEST MARK: DO NOT DRAW
   ONE.** A still the presenter sends you - a PNG, a screenshot pasted into the brief  - 
   cannot be measured, only guessed at. A ring placed at typed fractions of
   such a capture ("0.295 of its height, 0.135 of its width") landed on blank
   paper, and the note was *"wtf are you highlighting on the screenshot?
   Literally blank, just don't highlight anything instead."* The shot reads on
   its own with a heading above it. "No mark" is the correct answer here, not
   a fallback - and the same goes for any value you INFER from something next
   to the thing rather than read off the thing itself.

   **AND DO NOT REPORT A SOURCE AS UNFINDABLE UNTIL THE OBVIOUS ROUTES ARE
   EXHAUSTED.** A post reported as unsourceable one round ("no handle
   published") was found the next by reading X's own trending page for the
   story, which lists the posts in it with their counts - 10,830 likes. The
   routes that work, in order: the build/aggregator index, the trending topic
   page, `cdn.syndication.twimg.com/tweet-result?id=<id>` for exact counts
   without auth, and a plain web search for the artefact's name.

   **AND IT HAS TO BE ON SCREEN LONG ENOUGH TO READ.** Four notes in one
   round, all the same note: *"here you cut this broll too short, keep it
   playing, we need to see it answer back"*, *"this broll is way too short,
   not enough time for viewers to read the screen"*, *"keep this broll on
   screen until around 12:32, you're cutting through the brolls too fast"*,
   *"you cut the broll too short again, keep it playing as long as you can."*
   A cutaway is not a punctuation mark. Two numbers decide its length and
   neither of them is a default:

   * **It must reach the moment it exists to show.** A shot of a prompt being
     sent that ends while the spinner is still going has shown nothing - *"we
     need to see it answer back."* Find the frame where the thing HAPPENS and
     make sure the cut contains it, with a beat after it to land.
   * **Text on screen needs reading time.** A UI state, a price row, a
     notification - budget from the words actually on it, not from the
     sentence underneath.

   The failure mode is structural, not careless: a duration written as "about
   three seconds" for every row produces a film that flickers. Write each
   row's length from what its own footage is doing, and when the clean window
   is shorter than the line, say so rather than quietly cutting early.

   **AND A WALKTHROUGH IS A SEGMENT, NOT A SET OF SHOTS.** That is the part
   the per-shot version above missed, and it came straight back: *"you're
   going through the brolls of the different groups too quickly, keep them
   onscreen throughout the segment, don't go back to full screen until
   12:01"*, and *"you're cutting through the brolls too fast."* Seven notes
   across two rounds now. When the presenter walks through a thing on screen - rooms,
   settings, a sign-in flow - the picture STAYS on it from the first line to
   the last, and a two-second return to the presenter's face in the middle of it is the
   flicker the presenter is naming. Plan those stretches as one continuous run with an
   end time, not as a row per sentence.

   **THE FIX FOR A SHORT WINDOW IS A HELD FRAME, AND THE USER SUPPLIED IT:** *"if
   the video is too short to keep playing, you can freeze the last frame so
   that it stays until then."* `cut_hookshots.py` does this with `tpad`, and
   `plan.LIVE[id]` sets how many seconds of REAL source a shot uses before it
   holds - needed because a window usually ends for a reason the file length
   cannot show (an iOS long-press blurs the rest of the capture, a scroll
   starts, the next screen is one that must not be shown).

   **A HOLD MUST LAND ON A SETTLED FRAME.** This is the whole craft of it.
   `tpad` freezes the LAST frame, so a window that ends mid-scroll freezes
   mid-scroll and reads as a stuck video - which is worse than the cut the presenter
   complained about. Measure it: sample the window every 0.1s, take the mean
   absolute inter-frame difference, and hold at the last instant under ~1.5.
   On one phone capture only two of nine windows were settled at their
   natural end; moving each hold back to its last quiet frame cost real
   footage but every shot came out clean. And measure the whole window too  - 
   if its motion is near zero the screen is static and the hold is invisible,
   so it can carry a long one.

   **AND SAY WHAT FRACTION IS HELD.** A run that is 40% frozen is a decision
   the presenter should get to make. Report it per shot and offer the real fix, which is
   usually re-filming the walkthrough.

   **AND LOOK AT WHAT THE CUTAWAY ACTUALLY SHOWS.** A page capture went out
   reading *"Tweet not found. Was this an error?"* - the build index embeds a
   post that 404s, so the capture recorded the embed's error state. "I'm not
   sure what you were trying to put as a B-roll. It literally says... And you
   just screen recorded it and put it." A capture is not evidence that a shot
   exists; the FRAME is. This is the same check as "why is there no titles in
   these 4 brolls": before handing over, look at one frame of every cutaway in
   the delivered cut, not of the source.

   This is where you find the spoken slates
   ("here let's put layer four"), the editor notes said aloud ("blur the names here"),
   the retakes, and any privacy work the user asked for on camera. Build the EDL from
   phrase anchors, not timecodes.
3. `speechmap.py` - **measured** speech regions per clip from waveform energy. Every
   later cut snaps to this. Non-negotiable; see references/lessons.md.
4. `recut.py` - applies kills, caps silence, trims clip-run heads and tails, snaps
   everything to the speech map. Reads `kills.json`.
5. `cut_hookshots.py` then `add_footage.py` then `add_broll.py` - cutaways and
   full-frame animations. Reads `broll.json`.

   **ONE TABLE OWNS EVERY SHOT ON SCREEN.** A shot left out of it is not
   rebuilt and not re-labelled, and nothing says so: four hook montage shots
   dropped out of the table during a rewrite and kept an OLD render's blur for
   a whole delivery - "why is there no titles in these 4 brolls", "why is the
   blur here blurring everything, it's not even needed". The blur had already
   been fixed everywhere else. After changing the table, `ls` the cut directory
   and check that every file in it is still named by the table.

   **EVERY CUTAWAY IS FRAMED. A full-frame screen recording is the exception
   and needs a reason.** A capture dropped in at full frame REPLACES the
   presenter, and this note has now come back on THREE videos: "we have a
   broll system where my face is still showing on screen, why didn't you use
   that, instead you put the brolls full screen", and then "the brolls need to
   be like the others, in our template, not full screen like that, we don't
   see me talking here". The system is `hookshots.json` -> `cut_hookshots.py`
   -> a HookShot composition per shot, referenced from `broll.json` as
   `ANIM:<id>`; `add_footage.py` accepts those in `plan.FOOTAGE` exactly like a
   clip number. Build the table once from the plan so the cut list cannot drift
   from the timeline.

   **THE CHAIN IS `make_bshots.py` -> `cut_hookshots.py` -> rewrite
   `remotion/src/shots.json` FROM `hookshots_built.json`.** `cut_hookshots`
   measures each cut's real aspect into `hookshots_built.json` and stops there;
   `shots.json` is what Root.tsx reads for `ar`, `label` and `cut`, and nothing
   updates it. Skip that last step and the renderer works from the PREVIOUS
   cut's aspects and durations. `make_bshots.py` imports `plan`, so it needs
   `PYTHONPATH=$EDIT_ROOT` - without it the run dies on ModuleNotFoundError and
   `cut_hookshots` happily re-cuts the stale table.

   **A SHOT ID IN A ROOT LIST WITH NO `shots.json` ROW KILLS THE WHOLE RENDER
   SWEEP.** `shot(id)` returns undefined, `durationInFrames={S(shot(b.id).cut)}`
   throws `Cannot read properties of undefined (reading 'cut')`, and the bundle
   fails for ALL the compositions, not just the bad one. When a cutaway is
   promoted to a full-frame scene, take it out of the BODY list in the same
   edit. `tsc --noEmit` does not catch it - the lookup is `!`-asserted - so
   diff the two id sets directly.

   A capture made with the presenter's own camera bubble in it must have that
   bubble CROPPED OFF before framing, or there are two of the presenter on screen: crop
   only the side the bubble is on, never rebalance by cropping the other - the
   capture was composed around its own bubble, so taking a slice off one edge
   moves the optical centre of everything the presenter laid out. The live bubble then
   goes where the recorded one was (`bubbles.json`). Draw the frame ONCE across
   a sequence rather than per shot. Lessons 40 to 42.

   Body shots are framed DIFFERENTLY from the hook montage, and the difference
   is also a note: `saturate: 1` ("I don't like that they're dimmed and
   unsaturated, like black and white"), the label BELOW the frame instead of on
   the picture, and no shot counter - there is no montage to count. Pass the
   `ar` that `cut_hookshots.py` MEASURED off each cut file; a defaulted one
   letterboxes the shot inside its own frame.

   **DO NOT ZOOM. `focus` IS THE EXCEPTION AND IT CARRIES A REASON.** This
   rule used to read "when a lot is happening on screen, punch in and mark the
   part that matters", and reading it as a licence put a push on FOURTEEN of
   seventeen cutaways on one film. The presenter failed four of them in a single round:
   *"there's no need for you to zoom in here. I'm not understanding why you're
   zooming in on things there's no need to zoom into. Like here, it's clearly
   readable, legible, but when you zoom, it doesn't become legible. You zoom in
   too much, and it cuts away at the text that we need to read."* And: *"stop
   zooming just for the sake of zooming if it's not needed and if you're not
   zooming on something particular that's focused that you're tracking."*

   A HookShot already presents a 2560-wide capture at ~2530px on a 3840 frame.
   **That is 1:1.** Anything legible on the original screen is legible in the
   shot, and a push only removes the edges - including, twice, the headline and
   the number the shot existed to show.

   **AND THE MOTION IS NOT ALWAYS IN THE RENDER - CHECK THE SOURCE CLIP.**
   This note came back FOUR TIMES, and three of those I "fixed" the render and
   reported it done: the `focus` zoom was off, the frame's bbox measured
   identical across the whole shot, and the picture inside it was still
   sliding. `make_page_clips.py` generates a page capture as a slow push or
   pan, so the motion is baked into the CLIP, one stage earlier than anyone
   looks. Cropping a moving source still moves.

   **Measure it, do not eyeball it.** `cv2.phaseCorrelate` on the first and
   last frame of every cut reports the translation in pixels; anything over ~1
   is a shot that drifts. Run it across the whole cut directory - on one film
   it found FOUR synthetic pans and only one had been complained about.
   Regenerate those as stills (`zoom: 1.0` at the image's own aspect, or freeze
   the mid-frame the shot already shows). Real screen recordings move too and
   that motion is content; the test tells you which is which by what the source
   IS, not by how much it moved.

   So: the default is no `focus`. And when the target IS a small part of a busy
   frame, **crop it at the CUT, not at the render** - `plan._B`'s `crop`, in
   source pixels. Showing a whole page and then pointing into it is the same
   mistake one step earlier: *"just start with a correctly cropped image, and
   then highlight where you want to highlight."* A cropped cut arrives already
   large, holds still, and costs nothing at render time. Re-normalise any
   `marks` to the cropped frame and verify them on a real frame - a mark is a
   fraction of the CUT, so changing the crop moves every ring.

   **WHERE THE POINT IS A SPECIFIC STRING, RING IT AND DO NOT MOVE.** `marks`
   with `zoom: 1.0` is a highlight with no motion: *"it's a text. You can just
   put the text and highlight it. That's it. You don't need to do any of
   that."* And a mark rides the SAME transform as the picture, so a ring on a
   moving frame drifts off whatever it was welded to - *"since you're zooming
   and panning, the box that you drew does not pin to confidence."* A fixed
   frame is what makes a ring land. Mark every element the presenter names, not just the
   first one.
6. `render_pieces.py` - cuts every piece to one master format, folds one-channel
   camera audio to centre, locks A/V per piece.
7. `assemble.py audio` - voice chain and mastering to -14 LUFS. It rebuilds
   `voice_raw.wav` whenever that file's duration disagrees with the piece
   table: a voice track left over from a previous cut is mastered into a
   brand-new `master.wav`, and `finalize`'s `-shortest` then makes every
   duration agree while the sound is wrong from the first changed kill
   (lessons 192). If the printed `voice track N min` does not match the
   runtime you expect, stop.
8. `timeline.py` - resolves graphics positions from spoken phrases. Reads `graphics.json`.
9. `make_captions.py`, `make_fcpxml.py` - SRT, chapters, Final Cut project.
   Before building the cards, **reconcile the section list against the script's
   headings** and against the slates the presenter spoke aloud, and state the
   mapping. **Cue each card on the first line UNDER its Notion heading**, never on
   the handoff sentence before it ("Now let's move on…", "and before you go…"):
   that line belongs to the previous section. Four of nine cards landed early on
   one video, each flagged "you could've seen that if you had read the notion
   script". Once sections are numbered, every card after the hook carries its
   number and the rail counts them all; dropping it on the last two read as a
   bug ("we're at number 7, why doesn't it have numbers anymore?"). Keep card
   title lines to about 17 characters or they overflow the plate.

   **THE HOOK ENDS WHERE THE FIRST SECTION CARD LANDS, and every other thing
   that ends with the hook is DERIVED from that one position** - the burned-in
   captions, the music bed, the montage. Never a constant. `HOOK_END` defaulted
   to 56s and nobody passed it, so on a film whose hook ended at 0:40 the
   captions ran sixteen seconds into section 1, over the section card, with the
   music still under them: "the hook ends here, yet you keep the subtitles and
   don't start section title 1, bro read the fucking notion script, you can
   clearly see where it starts, the fucking music should end too." The same
   hardcoded 56 had already made the hook music the wrong length on an earlier
   video. `make_hook_captions.py` now reads the first card's position out of
   `overlays.json`, and `finish.py` takes the music out 0.9s before it. The
   script says where the hook ends; read it, and make the cut agree.
10. `finalize.py` - burns graphics into only the pieces that carry one, stream-copies
    the rest at first generation, muxes the mastered audio.
11. **The gates. Never hand over a build that has not passed every one.**
    - `verify_master.py` - channel balance, duplicated audio, silences, adjacent
      repeats, clipped fragments
    - `verify_graphics.py` - animation restarts, scenes running backwards, a
      graphic that never appeared, an overlay high enough to cover a face, and a
      rendered piece that ignored its `vo`
    - `verify_cut.py` - a phrase clipped at a cut, a spoken slate surviving
      (reads `checks.json`)
    - `verify_frames.py` - A/V drift, a segment short of frames, black frames,
      frozen video. Every frame, not a sample
    - `verify_safe_zone.py` - an overlay painting the head region, and scene
      content hidden behind the camera bubble
    - `verify_redaction_delivered.py` - whether the blur reached the DELIVERED
      file. Not whether the redacted renders are blurred: that question passed a
      master that shipped client names in full (lessons 288-290).
      **A GATE THAT EXITS WITH A MESSAGE IS COUNTED AS A FAILURE, AND A GATE
      THAT ALWAYS FAILS IS A GATE NOBODY READS.** This one resolved its source
      as `raw/<clip>.<ext>` and nothing else - but `gdown --folder` puts the
      footage in `raw/<folder name>/`, which is the documented normal case, so
      on every Drive project it exited "no raw file for clip N" and was scored
      FAIL. The gate that proves the redaction reached the film had never once
      run. Any gate that can exit without testing anything should say so in
      those words, and a FAIL whose message is about the gate rather than the
      film gets read before it is worked around
    - `diff_cut.py` - on any re-cut of an approved video: proves nothing moved
      except the windows you named. Diff tables from the SAME stage (both after
      add_broll), or every dropped sliver reads as a change
    - `scan_retakes.py`: listens in 20s windows for "let me repeat that" and
      friends. A whole-film transcript collapses a retake into one clean line;
      "I say it twice" has now come back on THREE videos (lessons 2, 27, 296).
      Kill the first delivery AND the aside - and **start the kill before the
      first delivery's FIRST WORD, not at the point the two takes diverge.**
      "...team **and it is** definitely [no, let me repeat this part] **and it
      is** defining anything" needs the kill to open in the gap after "team";
      opened at "definitely" it removes the aside and leaves BOTH copies of
      "and it is", which is the stutter the note was about.
      **AND THE REPEAT OFTEN HAS NO ASIDE AT ALL, SO THIS SCAN WILL MISS IT.**
      It listens for "let me repeat that"; a bare false start just stops and
      restarts, and the whole-film transcript collapses it exactly the same
      way. *"I say 'where you see 20' twice, cut the first one out"* - and the
      source transcript showed ONE clean "where you see", with the aligner
      hiding the rest inside a single token stretched over 5.1s. That
      stretched token IS the tell: a word whose span is several seconds is a
      repeat, a stumble or a long pause the aligner swallowed, so grep the
      aligned transcript for tokens over ~1.5s to FIND them.
      **BUT DO NOT TAKE THE BOUNDARY FROM A TRANSCRIPTION WINDOW - THIS
      REPLACES THE "re-transcribe in 2-3s windows" INSTRUCTION ADDED THE ROUND
      BEFORE, WHICH WAS WRONG AND CAUSED THE NEXT ROUND'S NOTE.** A 3s window
      starting at 336.84 came back "where you see", so the kill was ended
      there - but a 3s window cannot localise an onset to better than 3s, and
      the speech it heard was actually at 339.09. The cut shipped with 1.68s of
      silence in it: *"here you keep me saying nothing, being silent, cut the
      silence out."* Windows tell you WHICH take is where; they never tell you
      WHEN one starts. **Take every onset from `silencedetect`**  - 
      `-af silencedetect=noise=-38dB:d=0.2`, tightened to -45dB for a quiet
      head - which answers in milliseconds. The same measurement catches the
      other half of that note, a shot opening on a silent head too short for
      trim_holds to flag. Then VERIFY by splicing the proposed cut and both
      transcribing it AND re-running silencedetect over the splice: the
      transcript proves the words are intact, and only the silence scan proves
      there is no hole between them

    **Before any of them, check the TIMESTAMPS** - `check_timestamps.py`, now
    the first thing `run_gates.py` runs, before it even transcribes. Durations
    cannot see a glitch: a master with 36 duplicated timestamps passed every
    gate and the presenter's report was "why is the entire video glitching".
    It sorts `ffprobe -show_entries packet=pts_time`, diffs consecutive, and
    fails on any delta that is not 1/FPS, any negative pts, or a first pts that
    is not zero.
    Never round-trip a master through a raw H.264 stream to fix a container
    duration - it reorders B-frames and is what caused that (lessons 181-182).

    Finish a master with `tools/finish_master_clean.py`: it does the caption
    burn and the ending VIDEO-ONLY and muxes the mix once at the end, which is
    the only arrangement that leaves the seams' timestamps continuous
    (lessons 183-184).

    `run_gates.py <video>` runs the timestamp check and every gate as one job. They do not agree on how
    they want to be called - three take the video, `verify_cut.py` takes a
    whisper JSON of the RENDERED audio - so it transcribes once, caches that next
    to the video, and exits with the number of gates that failed. Whispering a
    20-minute master takes several minutes: run it detached and poll.

    `contact_sheet.py` lays the film out as frame grids so it can be looked at.

12. **`compare_builds.py` - run it on every master, before handing it over.**
    The preview and the master are cut by two separate programs, and four
    defects have now hidden in that gap. It samples both builds at the same
    timestamps, flags any picture sample that is an outlier against the film's
    own spread, correlates the audio, and DIAGNOSES each flag as timing, framing
    or content. A master whose only flags are explained is a master you can ship;
    an unexplained one is a bug. See lessons 122 - 35% of a film was approved at
    a framing the master did not deliver, and nothing else would have caught it.

### Fixing a defect in an approved cut

The dangerous edit is the small one. Once someone has signed off, a re-cut can
quietly move something else and nobody notices until they rewatch the whole film.
Never re-cut an approved video without these four steps:

```sh
cp work/pieces.json work/pieces_approved.json     # 1. snapshot BEFORE touching kills
tools/locate.py 6:51 16:40                        # 2. what is ACTUALLY said there
#    add the kills it prints, in SOURCE seconds, then recut + add_broll
tools/diff_cut.py work/pieces_approved.json work/pieces.json \
    --expect 5:105-107.7 11:236.3-239             # 3. PROVE only those moved
tools/excerpt.py 6:51 16:38                       # 4. let them hear it, ~1 min
```

**MAP A NOTE'S TIMESTAMP THROUGH THE CURRENT PIECE TABLE, NOT THROUGH A FILE
FROM THE LAST BUILD.** `out/*.srt` is written by the `finish` stage and is NOT
regenerated by a re-cut, so after any change to the cut it describes a film
that no longer exists. Using it to locate a note put two kills six seconds off
their target: the fix was reported as done, the defect shipped unchanged, and
the note came back as "I ALREADY TOLD YOU TO REMOVE IT". The same staleness
made a correctly-placed cutaway look eight seconds late.

Use `work/render_<name>.json` - the whisper pass `run_gates.py` caches beside
the DELIVERED file - or map through `work/pieces.json` directly. And after any
kill, **prove the thing you removed is gone** by re-measuring the delivered
file; a kill that lands in the wrong place still reports as applied, because it
did remove something.

`locate.py` exists because **whisper collapses repeated takes**, so a user
reporting "I say it twice at 6:51" will find a perfectly clean transcript there.
It maps the timestamp to source, measures the utterances and gaps, and
transcribes each utterance separately, which is where the duplicate finally
appears. It also prints the deepest quiet instant at every boundary, which is
where the kill should start and end.

**A WIDE WINDOW CANNOT DISPROVE WHAT A NARROW ONE FOUND.** This is the same
fact used backwards, and it hid a retake for a whole delivery. A 1.4s window
transcribed alone came back "Let me repeat that."; re-transcribing 20s around
it came back clean, and the clean one was believed. It was clean because that
is what whisper DOES with a repeated take - the wide read is the unreliable
one. `locate.py`'s utterance-by-utterance pass later found the same aside with
the first delivery in front of it. When the two disagree, the NARROW read
wins, and the only way to settle it is to transcribe each utterance alone.

**AND THE ALIGNER IS NO HELP IN A REPEAT AT ALL.** Over a stretch where the presenter
says the same phrase twice, the forced alignment comes back with the words out
of time order and interleaved - one film's read "there we we go it is creating
the four agents go that i asked from it" for an audible "there we go it is
creating the four agents that I asked from it ... there we go". Boundaries in a
repeat come from transcribing short windows, never from the word table.

**Two failure modes specific to re-cut notes:**

- *"I say it twice, remove the first"* and the cut still has both - read
  `keeps.json` BEFORE re-measuring the audio. A keeps entry written during the
  first pass to protect quiet delivery can be protecting exactly the stutter the
  note is about, and it silently pushes the new kill boundary back out.
- *"Cut this clip after I'm done talking"*, *"you keep too much of the clip
  before I start talking"*, *"you kept a shot of me not saying anything"* - one
  defect with three faces, and **`trim_holds.py` in the `kills` stage is the
  answer to all three, automatically, every run.** It used to be this
  paragraph, ending "before handing over a preview, list every clip-run head
  and tail whose lead or hold exceeds 0.3s and fix them in one pass" - and the
  note came back anyway ("you keep a millisecond or second extra after I'm done
  talking... you do it repeatedly wtf"), on a film that measured 38 held tails
  over 0.35s. An instruction that has to be REMEMBERED is not a rule.

  What it does, and why each part is load-bearing: the dead-air pass measures
  LEVEL, and the end of a take is a breath or a hand clap at -38 to -45 dBFS,
  so a snapped boundary lands outside it and the picture holds.

  **THE WORDS CHOOSE THE BOUNDARY. THE AUDIO VETOES IT.** This is the part that
  was missing, and it cost four sentences cut in half in one delivery - "it was
  never the bots ---", "--- disable it", "from a three ---", "behind a yes ---".
  The alignment is not evidence about where speech is: timings come back out of
  time order, and words come back SEATED IN THE WRONG PLACE entirely. Every one
  of those four windows measured -12 to -27 dBFS against room tone at -55 to
  -65. So after the words pick a boundary, measure the clip's own audio in the
  span the trim would remove and pull the boundary back past anything VOICED  - 
  four consecutive 25ms blocks above -34 dBFS. Four blocks, because a hand clap
  is loud and over in one or two and the clap is the whole point of the trim
  ("I clap my hand but I'm not talking"), while the end of a word carries 150ms.

  Measured against the audio rather than the transcript, one film had **six**
  genuine held tails of 0.46-0.56s, not the thirty-eight the alignment claimed.
  If a pass wants to remove ten seconds of "held tail", it is not tightening
  the edit, it is eating the performance.

  **AND THE PAUSE INSIDE A CLIP IS THE SAME NOTE.** `trim_holds` only looks at
  clip-run heads and tails, so a long gap in the MIDDLE of the main take is not
  its problem and the dead-air cap is supposed to take it - except the cap
  snaps to the speech map, and the speech map measures LEVEL, so an audible
  breath reads as speech and the cap refuses to snap through it. Two survived
  one delivery and both came back as notes: *"you kept a good second of me just
  breathing, not saying anything. Why is that?"* (1.28s) and *"you left a shot
  of me switching the camera angle. I'm not saying anything"* (0.74s, out of
  4.27s of source silence). **Before handing over, run
  `tools/list_gaps.py`** - every silence in the DELIVERED cut over 0.60s, and
  over 0.45s inside the HOOK, named with the words either side. It measures
  the forced alignment of the delivered audio, not the caption cues: a cue's
  END is padded past its last word, so the very silence that drew this note
  measures 0.00s between two cues and never appears.

  **AND A SOUND THE FOOTAGE MAKES IS CONTENT, WHICH NO LEVEL PASS CAN KNOW.**
  The dead-air cap and `list_noise` both ask "is anyone talking here", and the
  answer in a product demo is sometimes no and the gap is still the point. A
  Plan Progress demo turned on the mod's completion chime, and the presenter says "there
  you go" and then "I don't know if you heard it or if it was recording"  - 
  around a 0.18s transient at **-37.4 dBFS**, far under the speech threshold.
  speechmap saw silence, the 0.25s cap snapped straight through it, and the cut
  deleted the one sound the whole beat exists to demonstrate: *"you cropped the
  little ding dong sound effect it made in the video."*

  It is cheap to find and impossible to notice afterwards, so look before the
  cut, not after: for every gap the cap is about to close, read the words either
  side of it, and if they POINT AT A SOUND - "there you go", "did you hear
  that", "it makes a noise", "listen" - measure the gap for a transient above
  the room floor and pin a `keeps.json` span around it. Keep the span tight: the
  rest of the gap should still be capped, so the beat lands as speech, chime,
  speech rather than as a hole.

  **AND THE OTHER HALF OF THAT NOTE IS NOISE, NOT SILENCE.** `list_gaps.py`
  finds SILENCES. It cannot find the thing the presenter flags just as often: *"you kept
  a clip of me just clearing my throat here, cut it out please"*, and sixty
  seconds later *"you also kept 2 clips or maybe 1 clip of me clearing my
  throat."* A throat clear is 0.7s at **-25 dBFS** - speech level - so
  `speechmap.py` calls it a phrase, the dead-air cap refuses to snap through
  it, and no silence detector will ever name it.

  Level cannot tell a throat clear from a word. Only the TRANSCRIPT can. So
  the detector is a cross-reference, and it is three lines: for every measured
  speech region, count the aligned words inside it, and list the regions with
  ZERO. On the film that drew those two notes that listed exactly the two
  offending windows plus a 16s stretch of shuffling between takes - nine
  regions, not one word in any of them. Confirm each by transcribing that
  window ALONE before killing it (the aligner's word list is sparse in long
  gaps, which is how a real word hides in one), then write a pinned span kill.
  `tools/list_noise.py` is that cross-reference: it filters by kills.json, so
  what it prints is what SURVIVES into the cut, and it reports each region's
  peak level next to the words either side of it.

  A gap the cap could not
  take is an explicit kill, which is what the presenter is asking for when the presenter points at
  the timestamp.
  The hook gets its own number because the 0.60s threshold let one through at
  **0.56s** and the presenter named it anyway: *"you keep a bit of silence, a few more
  milliseconds of silence before I start talking again. It's a few
  milliseconds, it's not that much, but it's still noticeable when you're
  watching, especially in the hook."* Under sixty seconds of talking, with the
  music under it and nothing else to look at, a pause that would pass
  unnoticed in the body is the loudest thing in the cut.

  Three smaller traps, all of them still live: **sort the transcript by onset**
  (list order put a trim through the middle of a word); **cap a word at 0.6s**
  (the aligner stretches a final word over the pause behind it - 2.2s for "it",
  5.5s for "you"); **attribute a word to the run its ONSET is in**. A run with
  no word onset at all is only "picture with nobody talking" if the AUDIO
  agrees - otherwise it is a run the aligner failed to seat a word into, and it
  stays. Lessons 167, 174, 207, 276-277, 297.

  **Re-measure from an UNTRIMMED cut, and the ORDER is re-seed -> trim_holds
  -> recut.** The tool removes its own previous entries and re-measures, so
  running it against a table that already carries its trims finds nothing left
  to do and silently deletes them all. Knowing that is not enough - re-seeding
  and then running `recut.py` BEFORE `trim_holds.py` puts the trims back into
  the table before it is measured, which is the same state by a different
  route: it reported "0 held tails" and dropped three real entries from
  `kills_spec.json`. (They survived only because `trim_holds` writes the SPEC
  while `recut` had already consumed `kills.json`.) After any re-seed, run
  `trim_holds` on the seeded table, then recut - and diff the two files
  afterwards, because `kills.json` and `kills_spec.json` disagreeing is the
  symptom.

`diff_cut.py` compares SOURCE coverage rather than timeline positions, because
timeline positions shift on every edit and would flag the whole film. Anything
outside `--expect` fails the build. Run it before rendering, never after.

**A SOURCE THAT IS FULL WIDTH BUT SHORT OF 16:9 CONFORMS DIFFERENTLY IN THE TWO
PROGRAMS, AND ONE OF THEM USED TO REFUSE TO RENDER.** Screen Studio writes
3840x2152. `render_pieces._vf_plain` branches on the measured native width and
STRETCHES a full-width source to frame; `preview.py` had no such branch and
always scaled-then-cropped, so its 960x538 proxy met `crop=960:540` and ffmpeg
exited "Invalid too big or non positive size" with nothing written. Both now ask
the same question. If you add a conform branch to one, add it to the other: this
is lessons 122 and 158, caught only because the mismatch happened to be fatal
rather than silent.

`preview.py` renders a 540p version in about a minute from proxies
(`make_proxies.py`, one time). Use it for every review round; only render the 4K
master once the cut is settled.

## Project config

`$EDIT_ROOT/kills.json` - `[[clip, from, to, "reason"], ...]` in **source** seconds.
Source time never shifts when the cut changes; timeline positions do.

`$EDIT_ROOT/bubbles.json` - `{"h5": [x, y, w, h]}` per animation, in **FINAL
3840x2160 FRAME** coordinates, not source: the shot is letterboxed inside a
framed box, so a source rect lands somewhere else entirely (lessons 46). It is
where the presenter's own recorded bubble ends up on the rendered frame, and the
live bubble is drawn there to COVER it, so there is one face.

Measure with a morphological CLOSE, never an OPEN - opening erodes the blob and
the box comes out smaller than the thing it must hide, leaking a sliver - and
pad ~12px on every side (lessons 111). Exclude the brand red from any skin test
or you will measure the frame border (lessons 112).

Absent name = `DEFAULT_BUBBLE`, the same large vertically-centred right-hand
panel. **Never a small corner circle** - that has been rejected twice
(lessons 96).

`$EDIT_ROOT/kills_spec.json` - an entry may carry `"pin": true`, which cuts it
exactly where it was measured instead of snapping to a quiet instant. The tail
of a take has no quiet instant - the last word is followed by a breath at -38 to
-45 dBFS - so a boundary there can only land AFTER the breath, and the picture
holds. Pin only a boundary measured against the word timings (lessons 174).

`$EDIT_ROOT/keeps.json` - `[[clip, from, to, "reason"], ...]` in **source** seconds:
spans that must survive whatever the measurement says. Kill boundaries are pushed
out of them and the dead-air pass will not touch them. For a word lost to a kill
boundary snapping into its tail, or to quiet delivery gated out as silence.

**`add_broll.py` IS NOT IDEMPOTENT - re-cut before every placement pass.** It
SPLITS pieces and writes `vfile`/`vo` onto them, so running it twice over the
same table makes the second pass re-derive offsets from an already-split one.
The symptom is silent and specific: a 16-second scene plays for 7 and its last
element never appears, while `broll.json` still reads 16. The order is always
`recut.py -> place.py -> add_footage.py -> add_broll.py`, and if you need a
second pass (because the animations did not exist during the first), start it
from `recut.py` again.

`$EDIT_ROOT/broll.json` - `[[tl_from, tl_to, source, va, crop, "note"], ...]` where
`source` is a clip number or `"ANIM:<scene>"`. `crop` is `[centre_x, centre_y, width]`
in source pixels for a framed punch-in, or `null`.

`$EDIT_ROOT/graphics.json` - three blocks:
`"cards"` maps a name to its CONTENT (`kicker`, `title` with `|` for a line break,
`railTotal`, `railIndex`, `dur`, `mode: "warn"`); `"section_cards"` places them
(`[name, clip, phrase_or_null, delay]`); `"callouts"` is
`[[name, clip, anchor, text, accent_words, dur]]`.

`$EDIT_ROOT/scenes.json` - `{"<scene>": {"beats": [...]}}`, the offset inside the
slot at which each element of a full-frame scene lands.

`$EDIT_ROOT/channels.json` - measured per-clip channel side. Written by `channels.py`.
`$EDIT_ROOT/redact.json` - `[{"clip", "from", "to", "file"}]` tracked-blur substitutions.
`$EDIT_ROOT/terms.json` - `{"cloud code": "Claude Code"}` caption spelling fixes.
`$EDIT_ROOT/checks.json` - `{"must_keep": [...], "must_go": [...]}` for `verify_cut.py`.

**Nothing in the engine may name a clip number**, or infer anything from a previous
video. Run `check_space.py` after ~20 pieces: a 4K mux that runs out of disk leaves
an unplayable file that looks like a render bug.

## Graphics

Animations are HTML with a deterministic `render(t)`, stepped frame by frame in
headless Chromium and encoded to video. Never CSS animations - they aren't
reproducible frame by frame. Lay out at 1920x1080 with `device_scale_factor=2` so
type is genuinely 4K sharp.

- `overlay/card.html` - section title cards, progress rail, `warn` variant
- `overlay/callout.html` - key-line callouts
- `overlay/scenes.html` - the full-frame scene library. **New scenes go here.**
- `overlay/hookscenes.html`, `overlay/fullscreen.html` - earlier, video-specific
- `overlay/panel.html` - side panels: a list that builds BESIDE the speaker
- `render_overlays.py`, `render_callouts.py`, `render_scenes.py`, `render_panels.py`

**Never clip text that has a shadow on it.** "The drop shadow on these screen
text animations is always a box instead of looking natural" is the note this
presenter has given on three separate videos, and it is a bug, not taste: a wipe
written `clipPath: inset(0 X% 0 0)` clips to the BORDER BOX, so a 54px
text-shadow is sliced off flat and reads as a rectangle. Give the clip negative
insets on every side that is not wiping. And **never paint a ground behind an
add-on**: no radial scrim, no box-shadow on a tile. This paragraph used to
recommend the scrim, and on a light wall it read as a dirty blob: the same note,
"why is the drop shadow so ugly", five times in one pass on a fourth video. Lift
marks with `filter: drop-shadow(...)`, which follows the element's own alpha,
soft and low (0 10-18px 30-40px, alpha ~.4). Judge it composited over
`work/final_base.mp4`, never over a finished preview that already has the old
overlay burned in. Lessons 272, 293, 300.

**A logo the presenter names out loud needs nothing written under it.** No caption, and no
red rule under the absent caption. Size it to the empty right margin (~1080x620
at a 120 margin, clear of the 1280..2600 head region), and use the real mark of
the PRODUCT the presenter names - not an avatar cropped off the presenter's screenshots (*"this is Hermy,
not the product's logo"*: an agent's profile picture had been used as the
agent's face in every chat) - `ls` the logo directory before drawing a lettermark, because a letter in a box
next to two real logos reads as a missing image. When the presenter names SEVERAL apps in a
row, each mark lands big around the presenter on its own word (`LogoStrip`,
`labels: false`); the user has asked for marks "in big, next to me, 1 by 1" on two
videos. A 76px crop off a recording is too soft at that size: take the real
icon from the app bundle first (`sips -s format png -Z 1024 .../*.icns`).
Lessons 273-275, 299.

**Show alternatives at watch size, in h264.** When a look is up for a choice,
render each option `--scale=0.5 --codec=h264` (an unreferenced composition
defaults to ProRes alpha and comes out at gigabytes), centre the content in the
body band instead of hanging it from the top of a 3840x2160 canvas, and make the
options differ in KIND rather than in styling. Lessons 278-279.

**Re-render the artifact, not just the source.** Changing a template or renderer
does nothing until its `.mov` is rebuilt, and the film only reads the `.mov`.
Delete the affected files, re-render, then probe the OUTPUT for the thing that
changed. This cost three rounds in one session. See lessons 39.

**The speaker never leaves the frame.** Every full-frame animation carries the
live camera at the same timeline moment, in `DEFAULT_BUBBLE` (2784,298,884x1564)
unless `bubbles.json` says otherwise, and no scene content may enter that rect.

**ANYTHING DRAWN AROUND OR UNDER THE BUBBLE USES THE CUTTER'S OWN GEOMETRY,
AND THE BUBBLE GLOWS LIKE EVERY OTHER PANE.** The live face is masked as a
superellipse (exponent 2.6, corner 260 at 884 wide; `preview._bubble_filter`).
It came back in two rounds running, at every scene each time. Round one: a ring
drawn as a CSS rounded rect *"is fatter on the sides and top and not the same
shape."* Round two: *"why is the bottom of my video bubble 90 degree angled? And
why is the glow around my video bubble not as smooth as the other glows"*. The
zone under the face was repainted as a plain RECT of floorless ground, and its
square corners showed in the corner wedges wherever the scene's lit floor sat
behind them; the ring was three hard stroke bands beside soft `Glass` halos. So:
the repaint is clipped to the face's own path (`bubPathAt`), never a rect; the
outline is the `Glass` recipe (one wide blurred halo, a 1px tint edge, a white
hairline) from `bubPath(offset)` in `glass/Root.glass.template.tsx`, masked to
OUTSIDE the face so nothing paints under it. `verify_safe_zone` tests the
rounded mask with an 8px pad on all four sides, not the bounding rect.
Check the bubble's corners over a LIT part of the scene (the floor), not just
on the dark top: a mismatch is invisible on a uniform ground.

## Redaction: cover the REGION, never recognise the STRING

`redact_panel.py` first, every time. `redact_tracked_TEMPLATE.py` is the last
resort, not the default.

**UNLESS THE USER ASKS FOR THE KEYWORDS, which the presenter now has twice.** "Wtf are you
blurring? You're over blurring and your blur is on places that aren't the ip"
on one video, and on the next: *"since those are real emails with real invoice
numbers, real names, is there a way you could blur the sensitive parts? Maybe
don't blur entire sections, just the names or keywords themselves of sensitive
things."* Covering the column is then the wrong answer - it hides the thing the
shot exists to show. The region rule stands as the DEFAULT because recognising
a string is unreliable; it is not a reason to over-cover when the user has asked for
precision. What makes the precise version tractable is not OCR:

- **Find a MARKER GLYPH that appears nowhere else,** and template-match that
  instead of reading text. Every sensitive string on one screen began with `#`
  (`#0000-0000-0000`, `[#0000-0000]`, `#INV-0000000-000000-0000`) and `#`
  appeared in no other label, so one 26x34 template found all of them at any
  row position on any frame. Pick the marker by checking it is absent from the
  rest of the layout, not by assuming.
- **A marker must be DISCRIMINATIVE AT ITS SIZE.** A 22x28 `@` scored 0.865
  against the `g` in "Everything else: 135" - the sender lines are set in the
  same monospace face as every other small label - and greyed out a harmless
  column footer. The marker became the whole domain, 188px of `@gmail.com`,
  which matches only an address. Same trap as the 959 vs 1918 template width.
- **Sweep at half res, CONFIRM at full res.** A half-size template stops being
  discriminative; a two-stage match keeps the speed and the precision.
- **MEASURE the run, never assume a width.** Follow the text out from the
  marker until it stops, against the band's OWN contrast (a list that fades its
  rows in defeats an absolute threshold: one frame boxed `#00` and left
  `0-0000-0000` in the clear). A fixed width either leaks the tail of the long
  string or greys out half the card on the short one.
- **A standing rect is wrong wherever the layout MOVES,** and a populating list
  moves: rows pushed each other down across four seconds while the numbers
  changed identity. Track per frame or do not track at all.
- **Verify by drawing the rects back onto real frames,** and read them. Then
  verify the DELIVERED file the same way. Both passes caught a defect here.

Recognising a short string wherever it appears is a hard problem that looks
easy. On one edit the tracked approach failed four separate times, each
costing about an hour of compute and each looking finished, then shipped a leak
anyway; a follow-up OCR pass missed the same address at every width up to native
4K because the zoom clipped the tops of the glyphs. Both were asked "can you
recognise this text", and both can be confidently wrong while a person reads it
instantly.

Ask a question a program can actually answer. Sensitive text lives in a PANEL.
A panel is bounded by a full-height divider, which is a large high-contrast
object found by one gradient pass. Cover the whole column. Where the shot is
zoomed past the panel there is no divider, which is also the correct answer of
"nothing to cover".

    redact_panel.py         geometry, all clips CONCURRENTLY (they are
                            independent, and running them in series was the
                            single largest block of wall clock in the pipeline)
    verify_panel_cover.py   the gate, and it is not optional

**`redact.json`'s `from` IS WHERE THE FILE STARTS, NOT JUST WHICH SPAN TO
BLUR.** Both renderers seek the substituted source at `vstart - from`, and they
only substitute it at all when the piece sits ENTIRELY inside `[from, to]`. So
the file named there has to BEGIN at `from`. `apply_redaction.py` writes a
FULL-LENGTH file, so for a full-length file the entry is `from: 0.0, to:
<clip duration>` - anything else is two bugs at once, and both shipped: a 28.4
pulled every redacted piece 28.4 SECONDS EARLY (*"why tf did the same video but
a few seconds earlier start playing? The audio is right but you switched the
video"*), while the pieces that straddled `to` fell through to the raw proxy and
shipped the unredacted text the window existed to cover. The spans you actually
want blurred live in `work/redact/track_<clip>.json`; this file only says which
file to read and where it starts.

**A TRACK RECT IS `(x, y, WIDTH, HEIGHT)`, NOT TWO CORNERS.** `apply_redaction`
reads `work/redact/track_<clip>.json` as `{"frames": N, "rects": {frame: [[x, y,
w, h], ...]}}` in SOURCE pixels, and unpacks it `for x, y, w, h in rects`.
Hand-writing a track as corners is silent and enormous: `(1010, 1022, 2575,
1190)` becomes a 2575x1190 box FROM (1010, 1022), so a 1565x168 band over three
lines of text covered x 1010-3585 and y 1022-2212 - the camera bubble and four
harmless paragraphs with it, which is "you're over blurring and your blur is on
places that aren't the ip" by arithmetic rather than by tracking error. Nothing
fails; the gate still passes, because the thing that had to be covered IS
covered. Measure it: diff raw against redacted FRAME-ACCURATELY (`-ss` AFTER
`-i`, or a keyframe seek compares two different frames and you measure the presenter's head
moving), and report what fraction of the changed pixels falls outside the rects
you asked for. Under a percent of the frame and ~all of it inside the rects is
right; 80% outside is this bug.

The gate proves coverage by MEASURING DETAIL LOSS inside the panel, not by
trying to read what is there: a frame where the panel is present and the
high-frequency detail survives is a leak, whatever the text happens to say. It
decides "camera take with no screen" by looking for a divider rather than
assuming, because a clip with no redacted render is only a leak if it has a
panel.

Two calibration notes that cost real time:

- **A piped GRAY rawvideo mask arrives tagged LIMITED range**, so 255 lands as
  ~235 and a merge never reaches full opacity. The region looks blurred and the
  text under it stays readable. `setrange=full` then `alphamerge`.
- **A divider floor is a false-positive floor.** At 5% of frame width the
  detector fired on the vertical wood slats behind the presenter and reported a
  leak on a camera take. A panel that narrow would be unusable, so anything
  further left is scenery.

### When the panel cannot be used and it has to be tracked

The presenter may ask for the string itself, frame by frame - "blur all instances of it,
frame by frame". Four things decide whether that works, and all four have been
got wrong:

- **ONE TEMPLATE PER RENDERING, NOT PER CLIP.** A capture that zooms RE-RENDERS
  the text rather than scaling it: different hinting, different antialiasing.
  Correlating a 1x template upscaled 2.5x against that re-render is weak no
  matter how fine the scale grid is - measured, a plainly legible 2.5x
  occurrence topped out at 0.749 while ordinary tab-bar noise reached 0.752, so
  the tracker took the noise and painted the blur 1100px from the address on
  every zoomed frame. A template cut from the clip's OWN zoomed frames scores
  0.92 there and 0.41 elsewhere. `make_templates.py` finds each rendering and
  cuts it; the tracker searches all of them.
- **A GEOMETRIC SCALE GRID, and a NARROW BAND per template.** What matters is
  relative error: a 0.10 step is 11% at 0.9 and 3% at 3.0, and half a step out
  at 2.5x misaligns a 654px string by 26 pixels. Constant ratio (1.04), 0.55 to
  1.35 of each template - scaling a template that was already cut at 2.5x up
  another 3x is searching for a rendering the capture cannot produce.
- **LEARN THE CLIP'S SCALES, NEVER ASSUME A NEIGHBOURHOOD.** A fixed
  {0.9, 1.0, 1.1} fast path is a guess about the footage, and it is the guess
  that missed the zoom. Sample the clip first and take the ARGMAX scale per
  sample, not every scale that clears the floor - the floor is deliberately
  low, a wrong scale degrades smoothly, and "every scale above ACCEPT" is the
  whole grid, which then blurred 23 places on one frame. That is the other
  half of the same note: "you're over blurring and your blur is on places that
  aren't the ip, don't just blur randomly."
- **A MARGINAL HIT IS NOT A REASON TO SKIP THE SWEEP.** A fast-path hit ends
  the frame only when it is confident; anything weaker is re-decided against
  the whole grid.

**A COVERAGE GATE THAT CROPS THE TRACKER'S OWN RECT IS CIRCULAR.** This is the
one that cost a round even after the padding was fixed. The macOS pointer turns
into an ARROW over the panel and covers the words the tracker anchors on, so on
20 of 540 frames the match landed 450 px away on blank sidebar. The rect was
blurred - correctly, in the wrong place - and the coverage gate cropped THAT
rect, found it smooth, and passed. The collateral gate measured changed pixels,
which a full re-encode dominates. The tracker reported 540/540 at 0.89 median.
`K2GT220J6M` was legible at 62.4s in a file three gates called clean.

So the redaction gate must ask the question directly: **multi-scale match the
STRING ITSELF against the delivered frames**, a template per rendering, and a
hit means it is still legible. Nothing that takes the rect as its input can
answer this. Two cheap signals catch the bad rects at source as well, and both
are needed: a match score in the bottom few percent of the clip's own
distribution (0.72-0.75 against a 0.89 median - the ACCEPT floor is set for the
hardest legitimate frame and admits these too), and a centre more than ~100 px
from the rolling median of its neighbours, since a panel and a lens both move
smoothly. Reject on either and INTERPOLATE from the accepted neighbours: that
errs toward covering, and a redaction wrong in that direction is cosmetic while
the other direction publishes the presenter's serial number.

**Then LOOK at the delivered frame.** Crop the region the string is known to be
in, out of the REDACTED render, at the size a viewer sees, and read it. The gate
is necessary and it is not sufficient: it ran clean on a set of renders that
still showed the address at 1:40, because the gate had last been run against a
different version of the fix. One `ffmpeg -ss … -vf crop` per clip is thirty
seconds and it is the only step that answers the question actually being asked.

**THE PADDING COMPOUNDS, AND IT IS MEASURED IN SOURCE PIXELS.** "You're over
blurring" has been given on two films now, and the second time the TRACKING was
perfect - every rect sat on the serial number, verified by drawing them back
on - and the presenter still said it three times in one round: *"the blur is too intrusive,
you're blurring everything instead of just the serial number which you said was
the only sensitive part."* The cause was arithmetic. The tracker padded its rect
by 9 px; the mask builder added its own 6 px pad to a mask built 960 wide and
upscaled to a 3840 frame, which is 24 source px. 33 px a side, on a text row
50 px tall zoomed and 20 px unzoomed, covered the three rows above and below
it - and "Memory 18 GB" was the one thing the shot existed to show. So:

- **build the mask at FULL source resolution**, never at the proxy's width and
  upscaled: a pad at 960 is a pad times four, and the number in the code is not
  the number on the frame
- **one pad, total, and it is a feather: 3 px.** If the rect needs a margin,
  widen the rect where you can see it, not the mask where you cannot
- **size the blur kernel to the RECT, not to the frame** - `k ≈ 0.45 ×` the
  median rect height. A 28 px box blur on a 20 px row is most of its
  neighbourhood, which is how a blur reaches text it was never pointed at
- **a correct track is not a correct redaction.** The gate reports held frames
  and confidence, both of which were perfect here. Crop the delivered frame and
  read what is ILLEGIBLE as well as what is hidden

**Blur PER FRAME, via a mask - never a standing box.** One split/crop/blur/
overlay pass per run is O(runs) full-frame passes and a 43-run graph never
produced a frame in thirty minutes, so the first fix collapsed the runs into a
few static regions covering whole clips. That was the wrong trade and it showed:
a permanent grey slab sits on blank sidebar for most of a clip and slides off
the string the moment the layout moves. Over-covering is only invisible when it
is SMALL and BRIEF. A mask costs ONE pass however many rects there are: blur the
whole frame once, `alphamerge` it with a black-and-white mask built at the
SOURCE frame rate, and overlay.

**Redaction is outward-facing and must be re-verified after ANY re-cut**, because
the b-roll cutaways come from `broll.json` and the compositions that read clip
footage, which the spine gate does not cover.

**Verify it on the DELIVERED FILE, every build, and never on the work files.**
`verify_redaction_delivered.py` takes the video and asks, at each moment a
redaction window reaches the cut, whether the frame on screen is the RAW frame
or the REDACTED one - both are on disk, so it masks to the pixels where they
disagree and measures which one shipped. It needs no blur detector and no
threshold. This exists because the previous check measured `work/redacted/*.mp4`
and passed a 4K master that showed client names in full, returning numbers
identical to the preview's - which is the tell that a gate is not reading the
build at all (lessons 288-290).

**The redaction question is about the PICTURE clip, not the audio clip.** A
screen recording of sensitive material almost always appears as b-roll under
someone else's voice, so a renderer that resolves redaction from the piece's own
clip number will never redact it. `render_pieces.py` and `preview.py` both
resolve the picture source through one function for this reason, and the
resolved source is part of the piece signature - otherwise adding a blur window
leaves every cached piece unblurred (lessons 291).

**Never leave a short cutback to camera between two animations, and never
leave a wordless one anywhere near a cutaway.** A fragment of a second of face
reads as a glitch on its own, and with nobody talking it reads as a mistake:
*"you kept a shot of me just walking not saying anything for less than a
second, so please remove it."* `add_broll.py` emits fragments down to two
frames and absorbs any camera sliver under 1.0s BETWEEN two cutaways;
`tools/absorb_slivers.py`, run after `derive_punch.py`, takes the two cases it
leaves behind, and they are different jobs:

- **sliver -> cutaway** is absorbed into the cutaway that follows, by shifting
  `vo` on that cutaway's WHOLE run - moving only the first piece made the next
  piece jump back 0.1s, which `verify_graphics` caught (lessons 297).
- **cutaway -> sliver** cannot be absorbed: extending the cutaway BEFORE it
  needs picture past the end of a render that was cut to length, which is how a
  shot freezes its last frame (lessons 228). The tool prints the
  `kills_spec.json` row and **exits 1**, so the chain stops and the kill gets
  written instead of shipped.

**Its cap is 1.0s, the same number `add_broll` uses.** It was 0.30s, which is
the whole reason the note came back: a 0.32s sliver and a 0.50s sliver both
survived a delivery and arrived together as one complaint. Two thresholds for
one idea is one threshold too many.

**Overlays and captions go over the PRESENTER'S FACE, never over a screen
recording.** This is the presenter's own rule, and it is not decidable from a
clip's resolution: the presenter cuts to a full-frame camera shot without stopping the
screen capture, so one file alternates between slide and face, sometimes for
only a few seconds. Run `detect_camera_only.py --write` after the proxies; it
measures the picture and writes `camera_spans.json` in source seconds.
`timeline.py` FAILS the build on any overlay less than 60% over camera, and
`make_hook_captions.py` suppresses captions outside those spans. See lessons 88.
The picture question has TWO halves and both must be asked: is the SOURCE the presenter's
face (`camera_spans.json`), and is the piece showing its own picture at all. A
piece carrying `vclip` (footage) or `vfile` (an animation) is not the presenter's face even
when its audio clip is. Captions over b-roll came back twice, most recently as
"why tf are hook captions on brolls now?" (lessons 72, 258, 294).

**The one exemption: CHROME.** An overlay that is ABOUT the edit rather than
content in it belongs precisely where the fault is, which is usually a screen
recording - an apology for a recording hiccup has to sit on the hiccup. Name
those in `plan.CHROME` and `place.py` skips the camera test for that set alone.
Keep the set tiny: everything else is content and the rule stands.

**Check what is already on screen first.** A presenter who makes their own slides
already has graphics in the screen recordings. Composite every planned overlay
against its real frame at its real timestamp BEFORE rendering the set, and drop
any that duplicates what the footage already shows. Cards over camera earn their
place; a panel over a screen capture usually does not. See lessons.md 33.

**Place overlays against a real frame.** Composite over the actual footage at the
actual timestamp before rendering the set. Framing varies shot to shot, and a
panel that looks well placed over a grey card can cut across the speaker's head.

**EVERY FULL-FRAME SCENE DRAWS INTO `Bg`.** Forty components in the library
already do; a set written fresh for one video used `background: C.ink` instead
and came back as *"why are they pure black background with no background
elements like the roadmap has"*. `Bg` is the channel's own field - the drifting
red blobs, the diagonal hatch off the banner, the contour plate - and without
it a dark frame reads as an empty one rather than as a room. A new scene starts
`<Bg/> <Grain/>` plus a light pool at the bottom, never a flat fill. The same
note names the fix: the house components already looked right, so compare any
new scene against one of them before rendering the set.

**AND A PRODUCT THE SCRIPT NAMES IS DRAWN IN THAT PRODUCT'S OWN MATERIALS.**
A brief asking four separate times for "clean motion design of <product>-like
UI" was answered with outlined circles and wires on black - a diagram ABOUT the
product rather than the product - and the note was *"these don't look like
<product> UI motion designs"*. Measure the real surfaces off their own captures
(one was pure `#FFFFFF` panels, `#F7F7F7` wells, near-black type, generously
rounded) and build the mechanism out of those: light cards, rounded tiles,
pills, skeleton rows, lit from below by the brand field. That is also what both
of the references the presenter pointed at do - light cards in a dark room with a coloured
pool under them.

**Content never lives in a renderer.** Card text comes from `graphics.json`, the
scene list and durations from `broll.json`. A renderer with the last video's
titles baked in fails silently on the next project.

**Beats, not staggers.** Pass `scenes.json` beats measured from the cut's own word
timings so each element lands on the word that introduces it. A guessed stagger
drifts out of step within two items and reads as lag.

### Match the channel's brand

Before designing anything, pull the user's YouTube banner and avatar - the
`yt3.googleusercontent.com` URLs are in the channel page HTML - and k-means the
dominant colours. Read the wordmark's typeface off the image and check what is
actually installed (`fc-list`).

For @yourhandle: ink `#0E0E10`, red `#3B82F6`, deep red `#1D4ED8`, white
`#FAFAFA`, Inter Black headlines, Inter for small type. Motifs
worth reusing: diagonal hatch, organic red blobs, `LABEL ---- LABEL` rule lockup,
and no rounded corners anywhere.

Two rules that measurement will not give you: keep the brand red for **fills** but
use a lit tint (`#60A5FA`) for small **text**, and when the accent already is red,
signal a danger section by inverting to a red **field** rather than adding amber.

**Hook rules learned the hard way.** One animation per thing named, not one list for
all of them - a list shows nothing. **Where the presenter says what the thing does, SHOW it
working, fast, from their own recordings**: a montage of ~1.3s real shots, one per
beat, framed in `HookShot` beside the live bubble (crop out the presenter's recorded Screen
Studio bubble first, and sample each cut segment's first, middle and last frame,
because Screen Studio zooms). The presenter has asked for this twice: "I feel this intro
lacks brolls" and "we didn't visually tease the payoff/product at all in the
hook" (lessons 305) - and then a third time, on a hook whose first nine seconds
were camera and nothing else: "you don't add enough animations and brolls
throughout the hook, it's way too underwhelming."

**Go through the hook CLAUSE BY CLAUSE and give each promise a picture.** That
is the check, and it is cheap: list the hook's clauses with their measured
onsets, and any run of camera longer than about three seconds where the presenter is
naming a thing is a missing shot. "A few months ago I ran one AI agent" and
"now I run a team of them" are two promises and they want two shots, not a
montage four seconds later.

**And do not tease what the presenter says the presenter will show.** "When I say things like 'at the
end I'll build one with you', SHOW IT." Holding the payoff back is right for a
NAME or a URL; it is wrong for the thing the hook is promising to deliver.

**The agenda comes AFTER, on the line that names the sections - and it runs as
long as the presenter spends naming them.** A scene's slot is DERIVED from the span of its
own measured beats, never picked. One roadmap ran 7.5s from a cue at 0:21.45
while the presenter went on describing the plan until 0:38.8, so its second and third
panels landed after the graphic had already cut away and what was on screen was
one lonely box: "way too underwhelming, it doesn't give off value". Take the
first and last beat of the list, add the tail margin, and that is the duration.
A list scene that ends before its last item is spoken is a bug, and
`plan.SPOKEN` already holds the words to measure it from.

Real footage beats a rebuilt UI; rebuild only what was
never recorded. Never fade out, cut.

**THE PAYOFF IS SHOWN ONCE, WHERE IT IS EARNED.** A name, a URL, a list's items
or a demo's RESULT belongs to its own section; before that it is teased. Two
notes on one film: *"it's too early to reveal what all 10 are... in the hook we
should tease"* (the fix: the real names and artwork PIXELATED, resolving to sharp
on each section's own card), and *"you have the same slide load up 3 times...
that's the payoff, so don't use it here yet, make motion designs that bring to
life what we're talking about"* (the finished after-diagram had been reused as
the illustration of "drop it into a website, a video, a deck" seconds before the
before/after). Illustrate a claim with a GENERIC instance of the thing, and keep
the real result for the beat that reveals it. Never show one capture twice in a
row as three tiles.

## Review rounds

Notes arrive as a list of timestamps against the PREVIEW. Two things make this
go wrong, and both have happened:

**Resolve every timestamp to what is actually there before changing anything.**
A note reads "0:16 the logo should pop up next to me"; the overlay at 0:15.06 is
`hermeslogo` and the thing at 0:16 in the master is two seconds later. Print the
overlay and b-roll tables with timestamps and map each note to a named object
first. Then work the list in order and say, per note, what you changed. A note
you cannot map is a note you have misread, not a note to skip.

**A repeated note is a bug you have not found yet.** "The drop shadow is always
a box" came back on three videos and was restyled twice before anyone measured
it and found the `clipPath` (lessons 272). When a note recurs across videos,
stop adjusting the look and go find the mechanism.

Three more that cost a round each here:

- **Alternatives are shown, not shipped.** When the presenter asks for "3 variations, don't
  put them in the video", register them as compositions referenced by nothing,
  render them `--scale=0.5 --codec=h264`, and wire the chosen one afterwards.
  Wiring changes `vfile` paths in `pieces.json`, so any 4K pieces already
  rendered are stale - do not start the master until the look is chosen.
- **Re-run the WHOLE placement chain after any change to the cut or plan**:
  `place.py` → `add_footage.py` → `add_broll.py` → `derive_punch.py` →
  `place.py --overlays-only` → `rebeat.py` → `sync_sfx_beats.py`. And if any
  `plan._B` row moved, the shot chain comes first: `make_bshots.py` →
  `cut_hookshots.py` → rewrite `remotion/src/shots.json` from
  `hookshots_built.json`. The sync step at the end is not optional - it is
  what stops the pops drifting off the picture (see "ONE MEASUREMENT, NOT TWO
  FILES OF IT"). `add_broll` shortens the runtime, so
  overlays placed before it land early; `--overlays-only` re-times them and
  leaves broll.json alone. **Anything that asks what is on screen, or when,
  reads `work/pieces.json`.** broll.json and overlays.json are PLANS on an
  earlier clock and a full `place.py` rewrites broll.json without the footage
  rows. That mistake shipped twice in consecutive rounds: captions drawn over
  b-roll, then two cards rejected as "inside" scenes they cleared
  (lessons 294, 295, 304). Test a pipeline flag on a FRESH seed.
- **RE-CONFORM A SOURCE CLIP, RE-MAKE ITS PROXY.** `preview.py` cuts from
  `work/proxy/<n>.mp4`, not from `raw/clips/<n>`, so replacing a clip and
  rebuilding everything downstream changes nothing at all: the whole chain
  ran, every stage reported success, and the delivered film still carried the
  old audio. The segment cache made it worse - its key covered the cutaway
  `vfile` but not the proxy, so even a fresh proxy would have been ignored.
  The key now includes the proxy's stat, and `make_proxies.py` must run after
  any change to a source clip. **Verify a source-level fix by measuring the
  DELIVERED file, never the file you edited**; measuring `raw/clips/20.mp4`
  said the fix was in, and it was nowhere near the preview.

- **A CACHE WILL HAND YOU YESTERDAY'S ANSWER WHILE YOU VERIFY TODAY'S FIX.**
  `plan.py` edits were written, the verification printed the OLD leads, and
  the reading was "my regex did not match" - it had matched, and Python was
  serving `__pycache__/plan.cpython-*.pyc`. Same shape as a clean `tsc
  --noEmit` from a stale `tsconfig.tsbuildinfo`. `cutenv.sh` exports
  `PYTHONDONTWRITEBYTECODE=1` for exactly this, so SOURCE IT in every shell
  that touches the plan, and when a verification disagrees with a diff you
  just read, clear the cache before you believe the verification.

- **`render_remotion.py` re-renders everything whose source is newer**, and
  editing `Root.tsx` or `theme.ts` makes every composition newer. Expect the
  full set, and budget the wall clock rather than assuming a two-file change is
  a two-file render. `RENDER_IGNORE_MTIME=1` plus an explicit `--force` list is
  the way to re-render the fourteen that actually changed instead of ninety.
- **RENDER AFTER `add_footage`, NEVER BETWEEN IT AND `place`.** Whether a
  composition is encoded with an alpha channel is DERIVED from `broll.json`:
  `opaque_names()` reads it, and anything referenced there as `ANIM:<id>`
  replaces the picture and encodes opaque. So a HookShot rendered while
  `broll.json` is mid-chain - after a `place.py` that rewrote it without the
  footage rows, or after an `add_footage.py` that refused and wrote nothing  - 
  is not in that set, and comes out as a qtrle ALPHA file. The symptom is the
  size: a 94-frame cutaway encoded 146 MB instead of 1.4 MB. Nothing fails;
  the render log just says `alpha` where it said `opaque` last time, which is
  the only place to catch it. **When a stage prints "N PROBLEM(S), nothing
  written", every later stage in that run is operating on the previous build's
  files** - `add_broll` will say "b-roll already applied" and mean it about
  the OLD table. Fix the problem and re-run the chain from `place.py`, rather
  than continuing down the list.

## Deliverables

`$EDIT_ROOT/out/`: the 4K MP4, `.fcpxml`, `.srt`, `chapters.txt`, `upload-package.md`
(titles, thumbnail text, description, pinned comment), and `PREVIEW.mp4`.

## Read before editing

`references/lessons.md` - the failure modes that cost the most rounds. Read it. Most
of them look like they can't happen until they do.

`references/pipeline.md` - stage-by-stage detail and config shapes.


## Full-frame animations and the camera bubble

Any animation that fills the frame shares it with the live camera. Give it the
same bubble rect the b-roll shots use by adding its name to `bubbles.json`, and
compose the animation around that rect:

- treat `x >= SAFE_X` as a no-draw zone for paths, pins and labels
- frame the camera to `STAGE_CX` (the centre of the usable stage), never 1920
- fade labels by their ON-SCREEN distance to the frame edge

## Section cards

No kicker. A red eyebrow above the headline reads as AI filler; the title
stands alone. Panels that fade must carry the falloff in a `mask-image`, not a
background gradient, or `backdrop-filter` leaves a hard-edged blur rectangle.


## Remotion - EVERY graphic, not just the ones with footage in them

`tools/remotion/` is the whole graphics system. Copy it to `$EDIT_ROOT/remotion`,
`npm install`, and write a per-video `Root.tsx` from the template.

Section cards and callouts used to come from `overlay/*.html` through Playwright.
They are Remotion components now (`SectionCard`, `Callout`), because one system
means one look and because the HTML path could only fade a plate in. The old
renderers still exist for older projects; new videos should not use them.

    render_remotion.py            renders everything the project references
    render_remotion.py --list     shows what, and in which pixel format

**The format is DERIVED, never listed.** A composition referenced from
broll.json as `ANIM:<name>` replaces the picture, so it encodes opaque; anything
else is composited over the picture and needs alpha. A hardcoded name→format map
is lesson 19 in a new costume.

**Opaque scenes must NOT fade their root out.** B-roll replaces the picture, so
there is nothing underneath to dissolve into and a root fade renders as a fade to
BLACK. Transparent overlays fade; scenes hold and let the cut do the work.
See lessons 109.

### The library is a set of MECHANISMS, not a menu of slides

**Default to building a new animation. Reach for an existing one only when the
idea genuinely has that shape.** The test: *would I have designed it this way
with an empty library?* If yes, use it. If the honest answer is "it was already
there and it was cheap", build new.

This is the presenter's own standing note, given twice: "only if the animations
make sense to use in a place, use them, but generally we need new animations",
and later "I don't want it reusing graphics or animations just for their sake
because they're available, if they don't fit that section, make a new one."

The worked example. On one edit the verdict beat was "convenience
versus control", and `Contrast` was already there, so it got used. `Contrast`
draws accumulation: one side gathering more than the other. Accumulation says
nothing about control, so the graphic argued the wrong point in the right
style, and it had to be rebuilt as `TheTrade`. A whole render cycle to learn
that a component matching the TONE is not a component matching the IDEA.

So the three tiers, and they are not equal:

- **Infrastructure - always reuse, invisibly.** Safe zones, the face-floor
  measurement, camera-bubble compositing, beat resolution against the cut
  clock, brand tokens, the title fitter, the shadow treatment. This is what
  makes any animation correct and it has no opinion about content.
  `src/stage.ts` is where it lives for layout: `LX/RX/TOP/BOT`, `cols()`,
  `band()`, the defensive `beatAt()`, and `fitBox()` - the reserve-then-fit
  sizer that every panel taking its shape from a clip's aspect must go
  through. Compose into the stage; do not type offsets that look right.
- **Mechanisms - reuse only on a genuine shape match.** A comparison table when
  the idea really is "two things, same rows, different answers". A meter when
  there is one quantity with a hidden scale. A ring when several things sit
  inside one boundary. Content always arrives through props.
- **Content, framing and metaphor - never reuse.** Per-video by definition.

Caching finished animations is NOT a speed strategy, and it was pitched as one
once. If the animations are bespoke, which they should be, almost nothing hits
the cache. Wall-clock comes from running independent work concurrently, not
from re-showing last video's pictures.

### The component library

FULL-FRAME SCENES - opaque, referenced from broll.json as `ANIM:<id>`:

    HookShot        real screen capture in a branded frame, for hook b-roll
                    (`ar` is the clip's aspect - do not leave it defaulted)
    LoopV2          a job moving through a mechanism: the "line" language
    Agenda          what the video covers, as bright BLURRED stations on a rail
    Contrast        a two-state argument as accumulation (one chip vs a tower)
    Compound        one cost multiplying turn over turn, as a stacking axis
    CacheKeys       two labelled lists side by side: what breaks it, what is safe
    SubMath         in / out / what it ACTUALLY burned, for a false economy
    NoisyInstall    command output flooding a context tank that fills as it lands
    PromptTemplate  a literal prompt, verbatim, for the viewer to screenshot
    RepoStars       a repo header with its star count climbing to the real number
    HarnessRing     named parts clipping onto a ring around a core
    Decisions       ONE thing happening to two boards; a pane seals one of them
    Resilience      pull a component out: one rail snaps, the other reroutes
    InstallCommands a block of shell commands typing itself, with keystroke cues
    FreePaths       lanes racing the same workload to different fates
    CompareTable    a two-column table that scans down and resolves row by row
    Packages        package cards resolving out of a registry, with the evidence
    DriveLayer      a layer spawning children as real processes, one shot each
    ProviderList    a settings catalogue loading, rows lighting on their own word
    TwoPurchases    one bundled bill splitting, and one half draining to zero
    PaperShot       a REAL rasterised paper page, read down, its own lines pulled out
    Arch/Instrument/Meter   bespoke mechanisms for individual argument moments

ADD-ONS - alpha, composited over the picture, never replacing the presenter:

    SectionCard     section titles, with the progress rail
    Callout         a pull-quote; SkillChip a named thing
    ReadmeQuote     a REAL screenshot of a file, scanned until the clause lights
    PaceNote        a small notice at the bottom apologising for a recording fault
    Command         a slash command TYPED into a terminal, key by key
    StatRows        rows of figure + label landing one at a time
    Ratio           two quantities as bars, with the multiple
    Stack           one unit multiplying into many
    UsageProof      a real screenshot, framed, as evidence
    MythCard        a claim struck through
    TaskList        a numbered list that builds on the words
    LogoPops        named tools arriving beside the presenter as the presenter says them
    LogoStrip       provider marks arriving around the speaker, left and right
    LogoDrop        ONE mark, large, in the empty right margin, for a product the presenter
                    names on camera. No caption and no rule: the presenter is saying the
                    words. `label` exists for a mark nobody says aloud
    LogoRow         several marks stacked in that margin, one per word, for
                    "Supermemory, Zep or Letta". `caption` only for a symbol
                    whose lockup does not already contain its name
    CtaAction       comment typed / like pressed / subscribe pressed
    DescLink        the link plate: destination + falling chevrons
    HookCaptions    the burned-in hook caption track

`Cta` and `CtaApproved` are DEPRECATED and carry a banner saying so. The
presenter rejected them by name; new work uses `CtaAction`.

**THE END-CARD SET IS FOUR THINGS, AND THE USER ASKS FOR THEM BY NAME.** `CtaAction`
covers three - a comment typing itself out, a like being pressed, a subscribe
button being pressed - and `DescLink` is the fourth, for the line where the presenter sends
people to the description. Use these rather than designing a new treatment: the presenter
has rejected two previous sets and these are the ones that survived.

`DescLink` is a black plate on the bottom centre line, under the presenter's face: a red
spine down its left edge, the destination set large in the head face, "LINK IN
THE DESCRIPTION" small and red and widely tracked beneath it, and a column of
chevrons falling on a CONTINUOUS loop for as long as the plate is up. The loop
is the point - a chevron that animates in once and settles is a decoration,
one that keeps falling is an instruction - so it is `(t * SPEED + i * GAP) %
SPAN` with a positional fade at both edges of the clip, never a spring.

**Its `url` must be the real destination.** It is the one frame a viewer reads
carefully enough to type, so it can never carry a guessed or placeholder domain;
set it from what the presenter actually pastes into the description.

### Standing rules, asked for by name

These are not per-video choices. The presenter has asked for each of them explicitly, and
several of them twice.

- **NO EM DASHES ON SCREEN. The presenter prefixes this one with "as I always ask".**
  Two more in one round - "Bot Mode - a team of them", "Cached - charged
  once" - and the note came back twice in the same list. It is a standing rule
  across everything the presenter publishes, not a note about one plate. Use a comma, a
  colon, or two sentences. The dash is the tell, so sweep for it before
  handing over: `grep -n " - "` across `plan.py` and every `defaultProps` in
  `Root.tsx`, and read each hit - the ones in CODE COMMENTS are fine, the ones
  inside a quoted string are copy and have to go. Prose in the skill and in
  the plan's own commentary is not the target; anything a viewer can read is.

- **Every slash command the video names gets a `Command` animation** - a
  terminal opening and the command typed character by character, with a
  keystroke cue on each. "It should become a rule for all commands stated in a
  video." `Command` exports `cmdKeyFrames` so `sound.py` fires on the exact
  frame each character lands.
- **IN THE HOOK, AN ADD-ON GOES IN A SIDE MARGIN. THE BOTTOM BAND BELONGS TO
  THE CAPTIONS.** Every add-on in this library is bottom-anchored and so is
  the hook caption track, and they do not merely overlap: a plate reaching
  below y = 0.81 * H makes `make_hook_captions.py` SUPPRESS the captions for
  its whole span, by design and by measurement. Two plates put there deleted
  five seconds of captions out of a sixty-second hook, and the note was exact:
  *"here you removed the hook captions, I wanted it to be add-on animations on
  the left or right side of my face, not to replace the hook captions."*
  So inside the hook, use a side-margin component (`SideCallout`) whose lowest
  pixel is above that line, and check it the way the suppressor does - read
  the alpha bbox off the rendered .mov. Past the hook the bottom band is free
  and an ordinary `Callout` is right.

- **Add-on, not full frame, for a short explainer.** A full-frame scene throws
  the presenter's face away mid-sentence; for a fifteen-second concept, or for a five-second
  piece of evidence the presenter is pointing at, that is the wrong trade. Use a side panel
  for enumerations, a callout for one strong line, a framed `HookShot` with
  `safeX` for a real recording, and a full-frame scene only where the idea
  genuinely replaces the speaker.
- **Anywhere a concept is introduced, visualize it, in the form a viewer reads
  without being taught.** A quantity that grows step by step is a bar per step
  (stacked when the parts matter), not a bespoke metaphor. A pile of message
  bars beside a cost curve got "this sucks and doesn't help the viewer
  understand, a stacked bar chart would be easier"; the same verdict as the six
  "suck ass" animations in lessons 172. Invent a mechanism only when no standard
  chart carries the idea.
- **LESS TEXT, MORE VISUALIZATION - and the presenter prefixes this one with "I told you,
  and I always tell you".** Three animations in one round were failed for it.
  The operational form, in the presenter's words: *"if we're trying to portray something
  taking a lot of time, you show a clock or a running counter. You don't write
  'it takes a lot of time'."* So: **an instrument, not a sentence.** A clock, a
  counter, a meter, a toggle, a gauge, a list with one row taken - widgets the
  viewer has used need no caption, and the only words left on screen should be
  the data itself. One rebuilt scene went from a paragraph of fake email, a
  labelled choice card, a confidence number, a millisecond readout, a progress
  bar and a caption - to a toggle reading YES, a list with one row lit, and a
  gauge at 0.87. Six words, all of them data.
- **A concept may be SEVERAL mini-animations. One idea per frame.** *"Don't
  limit yourself to one animation per concept. It can be multiple
  mini-animations, as long as each animation isn't cluttered."* The failure this
  replaces is the opposite instinct - putting all three clauses of a line on
  screen at once and leaving them there, which packs the top half and leaves the
  bottom 40% dead. Give each clause the WHOLE stage in turn.
  **And hand over as a CUT, not a crossfade:** a symmetric 0.28s dissolve puts
  two ideas on screen together for a third of a second, which is the same
  crowding in miniature. The outgoing beat must finish EXACTLY where the
  incoming one starts - leave a gap between them and you get a frame with
  nothing on it, which a sampled still will find and a viewer will feel.
- **NOTHING HOLDS STILL. Measure the GAPS between a scene's beats against its
  delivered span, and give every gap over ~3s its own beat.** An animation is
  not sized by how long it is, it is sized by how often the picture changes
  inside it. Twice now that has been the note. First as length: a roadmap ran
  7.5s while the presenter kept describing the plan for seventeen, so two of three
  promises landed after the graphic had cut away and what was on screen was one
  box, briefly - *"way too underwhelming, it doesn't give off value"*. Then as
  a hold: a scene whose beats were [1.57, 3.97, 6.31, 14.65] finished filling
  its shelf at 6.8s and had nothing left to do until 14.2s, and the note landed
  in the middle of that gap - *"you can end the animation that is currently on
  screen or add one in between, but to keep it this way for 3 or 4 seconds is a
  little boring on screen to watch."*
  The material for the missing beat is always there, because the presenter is still
  talking: read the words inside the gap and give them the picture of their own
  sentence. That one filled with "you're moving away from the need to build
  more AI employees", which is what the closing line was about anyway.
  **`tools/verify_anim_motion.py` measures this, after every render sweep, and
  it measures PIXELS rather than beats.** The obvious version is arithmetic on
  `animkeys.json` - gaps between beats - and it was written that way first and
  thrown away: it fired on TEN OF TEN animations, because a beat is not the
  only thing that moves. A counter rolling, a meter filling, a frame wiping
  open and a background settling are all motion with no beat behind them. The
  tool samples the DELIVERED window of each .mov (from the piece table, so a
  cut that is longer than its slot is not judged on frames nobody sees) and
  reports the longest stretch where the picture does not change. It catches
  the blank opening and the dead hold with one measurement. **It measures the
  ADD-ONS too** (from `overlays.json`): it used to read only scenes, and a
  35-second side panel sat unchanged for 18s while the gate said all clear  - 
  *"this motion design stays static for a bit too long, add more motion designs
  or have more things happen."* A long add-on is a list of its own sentences:
  give each a beat (a scan, a counter, a badge, a reply), not one entrance.
  Every scene it names is then either given a beat or accepted out loud with a
  reason - it is a thing to read, not a number to get under.
  **AND "NOT STILL" MEANS A BEAT OR ONE SHARED DRIFT, NEVER PER-ITEM WOBBLE.**
  Persona chips that each bobbed and tilted on their own sine, sliding in
  160px with an overshooting spring, drew *"why do the boxes move so
  robotically"* twice on the same 5:11 stack, the second time after the curve
  had been swapped for a spring. A group floats as ONE body (a slow shared
  translate of a few px), each item ARRIVES with a short rise out of blur on a
  critically damped spring (no overshoot), and items in one stack share one
  width.
  **AND WHEN IT FLAGS A SCENE THAT ALREADY HAS A BEAT THERE, THE BEAT IS TOO
  SMALL TO SEE, NOT MISSING.** This is the common case and it reads as a
  mystery until you check: five scenes in one pass held still across beats that
  were firing correctly, because what each one changed was a single 62px tile,
  a 7px ring on a strip, a tag swapping its words, or one line of sub-text.
  The gate measures a FRACTION OF THE FRAME, so at 3840x2160 a widget under
  about half a percent of it is invisible to the gate and very nearly
  invisible to the viewer. Before adding a beat, check whether the one that is
  already there moves enough of the frame: fill a band rather than a dot, turn
  a row of chips rather than one chip, push the capture toward the number the presenter
  is naming rather than outlining it. Scale the response to the frame, not to
  the widget.
- **A SLOT IS MEASURED IN DELIVERED SECONDS, AND THE ALIGNER CANNOT TELL YOU
  WHERE THE PRESENTER STOPS TALKING.** Two notes in one round, same sentence twice:
  *"this prompt animation should end here, when I finish saying it, not
  before."* Both slots had been sized by eye. Sizing them properly has two
  traps and both are silent.

  The first is the aligner. Asked where the cron prompt's last sentence ended,
  it said 1044.86s; the speech map and an isolated re-transcription both put
  that word at 1021.86. MMS forced alignment stretches a final token across
  the silence after it, so a slot sized from `<clip>.aligned.json` can be
  twenty-five seconds long for a five-second sentence. **Take the end of a
  spoken passage from the speech map or from a transcript of that window
  alone, never from the last word's `to`.**

  The second is the clock. A slot's length is DELIVERED seconds, and the gaps
  between the presenter's sentences shrink in the cut. One table sized to the source gap
  between two lines - 20.1s apart in the take - overran the next add-on,
  because the pause cap had taken 3.3s out of the middle and the delivered gap
  was 16.85s. Resolve both cues with `cues.to_timeline()` and size the slot
  against THAT difference. `place.py` catches the overlap and refuses to
  write, which is the only reason it is a correction rather than a delivery;
  do not treat that refusal as a reason to shorten by trial and error.

- **AN INSTRUMENT HAS TO REACH A NUMBER.** A counter that is still moving when
  the scene cuts has not said anything: *"it sits on it, decides for hours or
  multiple seconds, and you don't zoom in on the speed or really highlight the
  speed. You don't highlight the cost. We don't reach a resolution for the
  cost. It just rolls and then cuts away."* Two clocks were sized to run for
  the whole beat and were cut off at 8,064 of 8,400 and $0.0585 of $0.0612.
  So: fill FAST (well inside the beat), STOP on the value, STAMP it (a number
  that has stopped should say so), and then land the comparison itself as one
  figure. Size the fill against the beat's MEASURED length, never against the
  slot.
- **A SCENE'S FIRST BEAT WORD MUST BE AT OR AFTER THE SCENE'S OWN CUE.**
  `rebeat.py` anchors the search at the scene's cue and walks FORWARD, so a
  beat phrase spoken before that cue is searched for after it and never found
  - the scene is reported "left alone" and falls through to its invented
  `lead + i * step` ladder, which is lessons 140 wearing a different hat. It
  caught three scenes on one video: each was cued on its second or third beat
  because that phrase read like the scene's title. The cue is the FIRST thing
  the scene illustrates, not the best-sounding line in it. The symptom to
  watch for in rebeat's output is a beat list of all zeros, or `0.0` followed
  by a suspiciously small second value: that is every word resolving to the
  clamp, not to the words.

- **A list lands on the word that names it, never before - BUT THE FIRST THING
  IS ON SCREEN FROM THE FIRST FRAME.** Put the animation in
  `plan.OVERLAY_SPOKEN` and let `rebeat.py` measure the beats. A guessed stagger
  was 2.3s early on one list and left three of another's five rows off the end
  of the composition entirely.
  The other edge of the same rule cost a round of its own: every element,
  including the first, entered on its own measured beat - and the first beat is
  where the presenter NAMES the first item, which on one roadmap was 2.21s into the scene.
  So the film cut from the presenter's face to a black frame and held it for two seconds:
  *"the first shot is empty, there's nothing on screen right now at this
  timestamp. If you look at it, there's literally nothing on screen, which
  makes it look awkward."* The beat governs the thing that LIGHTS UP (the rail
  filling, the row highlighting), not whether the frame has a picture in it.
  Item one is present at t=0; items two onward arrive on their words.
  **THE FURNITURE HAS TO FILL THE PANEL, AND A DIMMED ROW IS NOT A REVEAL.**
  Both halves of that came back in one round. A card is not furniture if it is
  mostly empty paper: two cards ran blank from their pill down to their title,
  which is most of their height, and a 1170-tall panel shipped holding one
  560x200 widget - *"overall I'm disappointed by how boring and lifeless the
  current motion design and animations are"*. Give every panel a middle that
  shows the thing it names, sized off the panel it is actually in.
  **THE TOLERANCE IS ONE SECOND, SO MEASURE IT.** Asked how empty is too
  empty, the presenter set the bar himself: a void at the top of a scene *"is okay as long
  as they don't stay in void for more than 1 second"*. That is a number, not a
  taste, which means it belongs in a tool rather than in an eye. `verify_open.py`
  samples the head of every placed animation, takes the background from the
  corners of its own first frame, and reports the first moment at least 3% of
  the frame carries something. Run it after each sweep alongside
  `verify_anim_motion`. It also stops the over-correction: structure does NOT
  have to be present on frame one, it has to be present by 1.0s, which leaves
  room for an opening move.
  And the rule above governs STRUCTURE, not CONTENT.
  **A LIST OF N POINTS IS N SCENES, NOT ONE SCENE WITH N ROWS.** This is the
  note the presenter has now given twice, and the second time was because the first fix
  was too small. Round one: *"you're revealing all 3 right away, it should be 1
  reveal at a time with an animation or multiple motion designs for each."* The
  rows were duly made to arrive one per beat - and it came back harder: *"this
  animation is still too boring, we need 3 or more separate animations to
  illustrate each point, not 1 animation that doesn't move much for almost a
  minute."* A 32-second card whose only event is rows lighting up is one
  picture, however the rows arrive. Split it: each point gets a scene built
  around what it actually IS, cued to its own sentence and sized to the
  distance to the next one, and they should share no layout - a flow, a pair
  of brand plates, a loop and a meter read as four things; four cards read as
  one. If a point already has its own scene later in the film, the opener must
  NOT name it: listing all three up front spoils the two that are coming and
  leaves the opener with nothing of its own to give.
  **AND CHECK THE INDEX ARRAYS INSIDE THE COMPONENT, NOT JUST THAT BEATS
  ARRIVED.** A scene that maps beats to elements by hand - `rowBeat = [0,3,6]`,
  `noteA = [1,4,7]` - is a second place the wiring can be wrong, and nothing
  reports it: every beat resolves, every log line is green, the typecheck is
  clean, and the picture is simply about a different sentence than the audio.
  A nine-row table had its indices off by one from beat 5 onward, so "+$400,
  two months of the plan" landed under "the ones that don't even load on
  mine" and the third row lit while the presenter was still describing the second; its
  closing line read an index `noteB` already owned, so the verdict fired on
  the wrong clause and the real closing beat was never used at all - which is
  also where the motion gate found a 10.8s still frame. Elsewhere two brand
  plates sat on beat 2 and arrived six seconds before the presenter named them. **Write
  the beat list and its words out as a comment beside the arrays, one line
  each, and read the two columns against each other.** A mapping you can read
  in the diff is the only thing that catches this.
  **AND PROVE THE MEASURED BEATS REACH THE COMPONENT.** Measuring them is not
  the same as using them, and the gap between the two is silent. `animkeys.json`
  is `{id: {beats: [...]}}`; the accessor cast the file to
  `Record<string, number[]>` and handed each scene the WRAPPER OBJECT, so
  `beats()` read `list?.[i]`, got `undefined` for every i, and fell through to
  its synthetic `lead + i * step` ladder - EVERY scene in the film animated on
  an invented clock while `sfx.json`, generated from the same table, fired on
  the real one. That is three separate notes in one round with one cause: the
  logo marks "appearing much earlier on screen" than their sound effect, a
  sound effect arriving "before the animation comes on", and an agenda station
  landing "like a second delay" after the presenter named it. A fourth symptom: the
  fallback ladder is built for a ten-second scene, so in a 3.2s slot the third
  beat fell at 6.35s and that element never appeared at all.
  `tsc --noEmit` had been reporting it as TS2352 the whole time. **Typecheck the
  Remotion project before every render sweep, and treat a beats prop that is not
  an array as a build failure, not a default.**
  **AND ONE MEASUREMENT, NOT TWO FILES OF IT.** The same note came back a
  round later with a different cause and the same shape: *"the text animations
  aren't coming on screen as I say them, their sound effect pop up and when
  they come out on screen is delayed/different."* The picture reads
  `remotion/src/animkeys.json`, written by `rebeat.py` on every build. The
  sound reads `anim_beats.json`, read by `make_sfx.py` - a SECOND file holding
  the same numbers, written once and never again. After any re-cut the pops
  keep the old timings and the pictures move: measured on one film,
  `memorysave` sfx 1.38 against picture 1.04, `profiles` 2.16 against 1.82,
  `otherjobs` 2.17 against 1.89, `tworules` 4.01 against 3.89. Every one late,
  none of them flagged by anything.
  Two files holding one measurement will always drift, because only one of
  them is downstream of the thing that changes. So `anim_beats.json` is
  DERIVED: run a sync step straight after `rebeat.py` that copies animkeys
  across (keeping any per-animation `role` override, and leaving alone the
  entries that exist only on the sound side, like a CTA plate whose pop is
  internal to the component). Anything that needs the same number twice gets
  it from one source or it gets it wrong. Diff the two whenever a beat and
  its cue feel out of step; the offsets are small and uniform, which is what
  a stale copy looks like.
  **AND A BEAT NAME IS A POINTER: NEVER REUSE ONE.** Re-cueing an animation
  rewrites what its beats MEAN while every component still reads them by index.
  On one film `twothings` was re-staged, so `b2` stopped being the moment it had
  been, and three model rows still asking for `b2` arrived **6.1s after the presenter said
  them** - the JSON was fresh, `rebeat.py` had run, nothing was stale and
  nothing was flagged. After re-cueing anything, re-run `rebeat.py` AND grep
  every component for that animation's keys; and when a beat's meaning changes,
  give it a new name so the stale reference fails loudly instead of resolving
  to the wrong instant.
  **AND THE `gap` FLOOR MUST NOT RE-TIME A GOOD BEAT SET.** `beats()` forces
  each value to be at least `gap` past the one before it, which exists to catch
  a flat set - but at 1.6s it silently OVERRODE the measurement, moving a beat
  from 5.67s to 5.97s so the animation arrived a third of a second after the
  words. Keep the floor small (~0.5s). If a measured set trips a large floor,
  that is a measurement to look at, not a number to round up.
  **AND INDEX THE BEATS ARRAY DEFENSIVELY.** A component that asks `beats()`
  for two entries in one phase and three in another must not read `B[2]`
  unconditionally: `undefined` reaches `interpolate` and Remotion dies with
  "inputRange must contain only finite numbers, but got [NaN,NaN]". That kills
  the RENDER, not the frame - and with it every composition queued behind it in
  the same batch, which is how one missing beat cost four scenes.
- **Nothing outgrows the frame - and that includes the frame's BOTTOM EDGE.
  THIS NOTE HAS NOW ARRIVED TWICE, FOR THE SAME COMPONENT, WITH THE PROSE RULE
  ALREADY WRITTEN.** A roadmap panel took its width from the stage and its
  height from the clip's aspect; the recordings were cropped near-square, so the
  panel came out 1893px tall from y=300 and ran off the bottom of a 2160 frame,
  carrying the three station titles with it: *"the B-roll is out of the screen,
  like at the bottom, it continues... we can't really see the mini titles, like
  the things that I'm saying. You know how there are 3 at the bottom?"* It was
  rebuilt, the same arithmetic was written again on the next video, and it came
  back as *"now we're supposed to be in the roadmap section, yet there's no
  roadmap at the bottom. Our roadmap animation, where there are sections at the
  bottom that go from left to right, one by one, yet there isn't."*
  So this is no longer a thing to remember, it is a call:
  **`stage.ts`'s `fitBox(ar, {top, reserve})` is the only sanctioned way to size
  a panel from a clip's aspect.** It reserves the band the furniture needs,
  fits the picture into the box that is LEFT, centres it, and returns the
  furniture's top - which is therefore inside the frame by construction. A
  component that computes `h = w / ar` and then positions anything below it is
  the bug, every time, and the second occurrence is proof that a paragraph
  saying "reserve first" does not stop it. Still measure the rendered still's
  content bbox against 0..H and 0..SAFE_X; the arithmetic is the fix, the
  measurement is the check.
  **Text never outgrows its box either.** Size every plate, tag and label to its
  content (padding, `white-space: nowrap`, no fixed width) and look at a still of
  each graphic for overflow before rendering the set: "START" spilled out of a
  fixed 140px tag and "TO SUMMARISE" out of a fixed 360px box in one round, read
  as "a cheap wonky animation". A decoration on multi-line text is per LINE: one
  strike bar across a two-line title ran between the lines and struck neither,
  flagged four times on four cards. **And a FILL is a decoration:** a bar whose
  width animates to a measured fraction has to be clamped to its track and
  `overflow: hidden` on the track, or it keeps going - *"look at how wonky this
  animation is, the red bar is literally outside its box and onto the text."*
  Same note, same words, as the fixed-width tags above. It came back twice more
  on one glass film: chips sized as `2.4 x height` put "Content creators"
  through their right edge, and diagram boxes that rearrange ran out of their
  pane mid-transition. So: **a width is a function of its own text** (chars x
  em-width of THAT face + padding), never a multiple of something else; **check
  every moving element at BOTH end states and along the path between them**
  against its container; and give the container `overflow: hidden` as the
  backstop, never as the fix.
- **Fill the frame.** The presenter has flagged "it isn't taking up much space, leaving a
  lot of dark screen" on three separate animations, once twice on the same one.
  Scale type to the space and size the plate to its content; do not top-anchor a
  short panel and leave the bottom 40% dead.
  **A GENERATED CLIP INHERITS ITS SOURCE'S ASPECT, OR IT IS CROPPED.**
  `make_page_clips.py` fits the image to the `w`/`h` you give it, so a
  4.43:1 contact grid rendered into a 2560x1156 frame lost the outer columns  - 
  a promised set of ten showed six, and the note was "when I say the 10 ways,
  we only see six on screen". Compute `h` from the image: `h = w * ih / iw`.
  **AND CHOOSE THE GRID'S SHAPE FOR THE BOX IT WILL SIT IN.** Fixing the crop
  is not enough if the grid is the wrong shape: ten tiles at five per row is
  4.43:1, which lands in a 16:9 panel as a thin strip with dead space above and
  below - "you put 5 per line which doesn't capitalize on space, put like 4 per
  line so that it vertically takes more space too". Fewer per row, more rows;
  centre a short final row.
  Then let the LAYOUT fit that aspect into its box (see "Nothing outgrows the
  frame") rather than forcing the render to match the layout.
  **A WIDE MARK IS SIZED BY WIDTH, NEVER BOXED IN A SQUARE.** "Why is the logo
  so small" has now come back on THREE videos, and the number had already been
  raised twice - because the raise was being thrown away: the marks were fitted
  `objectFit: contain` into a 520px SQUARE, and a 3726x800 wordmark in a square
  renders 520 wide and 112 TALL, about 5% of the frame height. Drive the width
  and cap the height. The same arithmetic applies to any panel whose size comes
  from a clip's aspect - see "Nothing outgrows the frame".
- **A HOUSE TEMPLATE IS NOT A THING TO VARY FOR INTEREST, AND SOME BEATS HAVE
  ONE.** When the video makes the same promise more than once, it gets the same
  animation every time. Reasoning that "the same instruction should not arrive
  three times in the same clothes" produced a lighter variant for two of three
  description-link promises, and the presenter overruled it twice in one pass - *"this
  isn't our link and description animation, our typical link and description
  animation. I don't know why you changed it. The one we have, the template we
  have, it's in the middle and it's way bigger"* - and then, at the one that WAS
  the house component, *"yes, this is the animation I was talking about."*

  **AND THE SAME APPLIES WHEN YOU HAVE NOT FORKED IT BUT SIMPLY NOT REACHED FOR
  IT.** The note came back on the next video in the opposite form - *"you put no
  roadmap animation from our templates"* - for a hook whose agenda beat had been
  designed from scratch. Three beats are HOUSE FURNITURE and the component is
  the answer whenever the beat occurs, no design question attached:

      the agenda / roadmap        `Agenda`
      the end-card set            `CtaAction` x3 + `DescLink`
      a framed screen capture     `HookShot`, or `UsageProof` as an add-on

  "Default to building a new animation" below governs ARGUMENT scenes - the
  mechanism that carries an idea. It does not govern these. Reach for the
  component, and if it genuinely does not fit, say so rather than quietly
  building past it.

  **AND A LOOK THE PRESENTER NAMES GOVERNS EVERY GRAPHIC IN THAT SECTION, NOT ONE OF
  THEM.** Asked for "a Claude UI, clean motion design" for an intro, one of the
  three hook scenes was built as a rebuilt product UI and the other two as
  abstract brand graphics: *"why don't the motion designs in the intro look
  different? I said clean Claude UI motion designs, instead you only made 1 like
  that."* A named look is a brief for the section, the same way a brand is a
  brief for the film. Apply it to all of them or none.
- **The CTAs animate the ACTION,** with the presenter's real channel avatar
  (`remotion/public/avatar.png`, pulled from the channel page and kept in
  `~/video-edit/assets/`), never a lettermark.
- **Nothing covers the presenter's face.** `verify_safe_zone.py` is a gate for this.

**Persistent chrome DEMOTES IN PLACE; it does not travel.** A subsection badge
opened bottom-left and settled bottom-RIGHT, and the note came back on all ten
cards: *"instead of taking the number 1 to the bottom right, which is quite the
journey from the bottom left to the bottom right, you can move it to the bottom
left. That way, it's a smaller journey. It's not dragged from left to right on
the screen. It just goes a bit to the bottom."* Shrink and settle in the same
column. And a small mark that has to survive over a light app pane is FILLED,
not outlined - at 54px an outlined ring is a thin circle around a dark hole.

**Three things make a 4K render 20x slower, and none of them shows in a
frame.** `backdrop-filter` at 3840x2160; `filter: drop-shadow` on anything
inside a full-frame `<svg>` (draw the glow as a wider, fainter stroke instead);
and encoding alpha overlays as ProRes 4444 rather than qtrle, which is lossless,
bit-identical and about sixty times faster on a 97%-transparent overlay. All
three cost one video three hours. See lessons 180.

**NO GATE READS THE WORDS INSIDE A GRAPHIC. YOU HAVE TO.**
`tools/verify_graphic_text.py`, before every render sweep, next to
`check_wiring.py`. A delivered 4K master carried `41\u00d7 faster` across the
hook in 156px red type for a second, because an escape is only an escape
inside a quoted string:

```tsx
{Math.round(BIG_MS / JEV_MS)}\u00d7        // JSX TEXT: six literal characters
{r.done ? "DONE" : "\u2026"}               // STRING LITERAL: renders as …
```

Both forms sat on the same screen and only one was wrong. Every gate passed:
they check timing, frames, drift, safe zones, redaction and retakes, and not
one of them looks at the copy. **Read every still before delivery** - exporting
the graphics for the article is what finally caught it, four rounds after it
shipped. Paste the real glyph, or move it inside a string.

**A RENDERED .mov IS NOT A RENDERED SCENE - CHECK THE FRAME COUNT.**
`tools/verify_anim_frames.py`, against `plan.DUR` and `shots.json`, after every
sweep. A 3.2s scene went to disk as a 0.02s file: the render produced all 160
stills and the encode emitted ONE frame, because the image2 demuxer takes a
`%0Nd` pattern, guesses the padding width from the first filename, and stops
silently at the first index it cannot find. A killed render leaves its frames
behind and the next run writes into them, so one `element-0.png` beside 160
`element-000.png` is all it takes. Three fixes, all of them in
`render_remotion.py` now: clear the sequence directory before rendering, order
by the parsed INDEX rather than the filename ("element-10" sorts before
"element-2"), and RENAME to a canonical `f_%06d.png` before encoding. The
concat demuxer looks like the obvious answer here and is not: per-file
`duration` entries plus the trailing repeat, resampled to CFR, turned 250
stills into 253 frames, and 0.06s of drift per scene fails place.py's duration
check. The tool had already PRINTED
`160 png ->     1 frames` and exited 0 - **a number you compute and print but
do not act on is not a check.**

**A SLOT LONGER THAN THE DISTANCE TO THE NEXT CUE DOES NOT MAKE A SCENE
LONGER, IT MAKES THE REST OF THE SECTION LATE.** `place.py` will not overlap
two scenes, so it LINKS the second to the end of the first, and that push
cascades: one slot declared 13.0s with 11.66s to the next cue put every
remaining scene in the section up to two seconds after the words it
illustrates. Nothing failed - the only symptom was `rebeat` printing a first
beat of 0.0 and a second of 0.36 where it should have been 2.08, three stages
downstream. Before declaring a slot, subtract: `next cue - this cue`, and keep
the span (slot minus the 0.6s TAIL) inside it. Checking all of them at once is
twelve lines and it is the only way the cascade is visible.

**AND THE CONVERSE: RAISING A SLOT CAN MAKE THE SHOT SHORTER.** `place.py` caps a span to the render's real length minus `TAIL`
(0.6s), and then, if the gap to the next element falls under `MIN_CUTBACK`
(1.0s), pulls the span back 1.3s rather than leave a camera sliver. Asked to
make a 2.10s beat longer, declaring 3.80 produced **2.70s** - the cap left a
0.80s gap, which tripped the cutback. To actually lengthen a shot, declare
enough that the span reaches the next element and LINKS to it: on-screen
duration then equals the distance to that element. Always read the delivered
span back out of `broll.json` after changing a slot; the number in `plan.DUR`
is an input, not a result. A component that lays itself out over
`durationInFrames` also needs the visible length passed in, or its last beat
falls in the part that is trimmed.

**PLACE THE RENDERED PIXELS, NOT THE BOX - AND PUT THEM ON WHOLE PIXELS.**
Layout numbers are not what reaches the frame, and both ways that diverge cost
a round.
A DROP-SHADOW IS CONTENT. The placement gate measures the first
non-transparent pixel, and a panel with a 34-44px offset and a 76-110px blur
reaches ~140px ABOVE its own box - so an add-on placed at y=1468, comfortably
under the 1560 line that keeps graphics off the presenter's face, was reported at 1404 and
would have sat on the presenter's chin. Estimating the overhang is not enough either: the
first correction, to 1640, still measured 1500. Render it, measure the first
visible row, move it, measure again.
A FRACTIONAL POSITION FLICKERS. `BOX.y + (BOX.h - stackH) / 2` came out
385.5px, and a half-pixel edge is dithered by the rasteriser - the per-frame
float differences flip which side it rounds to, so a card's 1px border
alternated between its own white and the dark ground for the whole shot:
*"why is the top YouTube video's borders keep flashing?"* `Math.round` every
centring expression. The test is cheap and exact: decode the settled part of
the scene at full frame rate and look for a small area that changes and then
REVERTS - a beat never goes back, a flicker always does. Judge it on a window
with no beat in it, or the arrival swamps the measurement.

**A SCENE MUST NOT OPEN ON ITS OWN CONCLUSION, AND A COUNTER MUST NOT SHOW
ITS PRE-ROLL VALUE.** Two faces of the same fault: a number on screen that is
not yet true, sitting exactly where the eye goes first. A comparison opened on
the ANSWER - 236 GB in red on frame one, with the 64 GB it is being compared
to arriving four seconds later - and the note was *"it opens at 236 GB in red
which is where our eyes are drawn to, we need it to be something like a
counter at 64 GB and then it goes up drastically to 236 GB to show how much
bigger it needs to be."* Start from the thing the viewer already has, and let
the number travel to the claim; the distance IS the point, and a figure that
arrives finished throws it away. The counter version is quieter and shipped
twice in one pass: a price that counts up printed a literal "$0" for several
seconds before its beat, and a speed that rolls to ~14 held "~0 tokens a
second" for six. Both read as real figures. **A counter renders nothing until
it starts counting** - keep the label and the unit so the column does not
move, and gate the value on its own beat.

**AND A SCENE'S LENGTH LIVES IN TWO FILES, SO CHANGE BOTH.** `plan.DUR` is
what you want; `durationInFrames` in `Root.tsx` is what gets rendered; and
`place.py` caps every span to the animation's REAL length, which it reads off
the existing `.mov`. Change `plan.DUR` alone and nothing happens - the cap is
still the old render, so the scene keeps its old span and any beat past it is
reported as "past the span" with no clue why. Twice in one session: a scene
extended from 16.0s to 22.0s to cover its own punchline figure stayed at
15.4s, and a 3.7s shot trimmed to 3.4s stayed 3.7s and kept overrunning the
next cue. The order is: edit BOTH numbers, render that composition, THEN
rebuild - `place.py` cannot give a scene room the render does not have yet.
`verify_anim_frames.py` is what catches the half-done version.

**THE SAME IS TRUE OF YOUR OWN PATCH SCRIPTS.** A script that applies several
edits and asserts on each one writes the file ONCE, at the end - so a failed
assertion on the third edit silently discards the first two. A rule added to
this file that way was reported as written and was simply absent a round later.
Apply edits one per script, or write after each; then grep the file for the new
text before saying it is in.

**AND NEVER SPLICE `plan.py` BY CHARACTER INDEX.** `s[:s.index(a)] + new +
s[s.index("]", s.index(b)):]` reads like a surgical replacement and is a loaded
gun: `b` was `"BUILD YOUR OWN"`, which also appears in `SECTION_TITLES` two
hundred lines earlier, so the resume point landed ABOVE the start point and the
file came back with 162 lines duplicated. Python then bound the names twice and
the SECOND `_AG` - the stale one - won, so three freshly written crops were
simply not in the film and every log line said success. Replace on a unique
anchor string, assert the count is exactly 1, and then prove it by importing the
module and printing the table you just changed, not by reading the diff.

**A STAGE THAT ABORTS ON A GUARD LEAVES ITS OUTPUT UNWRITTEN - AND THE NEXT
STAGE WILL NOT SAY SO.** Lengthening a cutaway made `add_footage.py` refuse
("the cut needs 6.60s but the render is only 5.30s"), correctly, because the
.mov was still the old length. But it refused by not writing `broll.json` at
all, so the file kept only the SCENES; the render then read it, found those two
ids absent, and encoded both full-frame shots as 97%-transparent alpha at 586MB
and 672MB. Nothing failed. After any stage that can refuse, **check its output
actually changed** - row count, mtime - before running the one after it. The
order for a length change is: re-render the shot, THEN re-run the chain.

**AND YOUR OWN RUNNER MUST ENFORCE THAT, OR THE RULE ABOVE IS DECORATION.**
Knowing this was not enough: a project chain script piped every stage through
`tail -1`, so when `place.py` printed "1 PROBLEM(S), nothing written" and
exited **0**, the four stages after it ran against the previous build's
`broll.json` and `overlays.json`. The symptom surfaced three stages later as
five scenes with every beat at 0.0 and one scene "not placed", twenty minutes
from the cause. A refusal is not a warning: make the runner `grep` each
stage's output for `nothing written` and exit on it. `set -e` does not catch
this, because the stage was right to exit 0 - it did exactly what it said.

**Decide SCENE or ADD-ON first, then prove it before rendering the set.** A
full-frame component wired as an alpha overlay paints out the presenter's face; a
lower-third component wired as opaque b-roll renders a strip on black with the presenter
gone. Both shipped on one video and neither is visible in the code. Sample one
frame of every opaque scene (fail if >70% near-black) and alphaextract every
add-on (fail if ~100% opaque). Render only AFTER `place.py` writes broll.json,
which is what decides the pixel format. Lessons 173.

**Show options, do not guess taste.** Three designs for a moment, each cut
against the REAL camera at its real timestamp with `preview_option.py`, settles
in one round what argument settles in four. A bare composition asks someone to
imagine it in context and they will imagine it wrong.


## Word timings

`transcribe.sh` runs `align_words.py` automatically, writing
`work/transcript/<clip>.aligned.json` - force-aligned timings from torchaudio's
MMS_FA. Prefer these everywhere; whisper's own offsets are estimates and are
badly wrong at file starts. Needs `torch` and `torchaudio` in the venv; the
1.18GB model caches after first use.

## Hook captions

Baking them in, after the preview or master is assembled:

    ffmpeg -i <video> -i work/anim/captrack.mov -filter_complex \
      "[0:v][1:v]overlay=0:0:eof_action=pass:shortest=0,format=yuv420p[v]" \
      -map "[v]" -map 0:a -c:v libx264 -crf 18 -c:a copy -y <out>

`eof_action=pass` matters: the caption track only covers the hook, and the rest
of the video must pass through untouched. Render `captrack.mov` at the SAME
resolution as the target - the preview is 960x540, the master is 3840x2160, so
the `hookcaps` composition size has to match what it is being laid over.


    tools/make_hook_captions.py     -> captions.json (timeline seconds)
    remotion/src/HookCaptions.tsx   -> the caption track

Breath-based chunks, hard-broken on sentence end, one emphasised word per chunk,
auto-fit to the safe width.

**A `verify_cut` "CLIPPED" IS A CLAIM, NOT A FINDING - CONFIRM IT BEFORE YOU
TOUCH ANYTHING.** It has now been wrong twice, in two different ways, and both
times the instinct was to edit `checks.json`. Once on normalisation: the
phrase was "100 gpu" and the presenter says "a hundred percent GPU", which the delivered
pass spells out and the source pass wrote in digits. Once on transcription:
whisper's single pass over a 15-minute render silently dropped ~49 words and
closed the gap without leaving a timestamp hole, so its transcript ran six
seconds ahead and two true phrases came back CLIPPED. **Settle it by
transcribing a 20-30s window of the RENDERED file around that moment** - one
command, and it is the only evidence that distinguishes a bad cut from a bad
transcript. Only then decide: re-anchor the phrase on normalisation-stable
words, or accept the gate is wrong and say so. Never weaken the phrase list to
make a gate go green.
The second cause is now FIXED at the root rather than worked around:
`run_gates.transcribe` whispers the render in 240s chunks with a 12s overlap,
resolved at the overlap's midpoint, instead of one pass over the whole film.
On the render that exposed it this recovered 39 dropped words (2463 -> 2502
tokens) and the gate went green on its own. The same transcript is copied to
`work/words.json` for `align_words --master`, so the drop would have reached
the .srt as well - a long single pass is not just a gate problem.

**CAPTIONS COME FROM THE DELIVERED AUDIO, OR THEY WILL PRINT WORDS THAT ARE
NOT IN THE FILM.** `finish.py` wants `work/words.aligned.json` - the forced
alignment of the CUT - and when it is missing it says so in one line and falls
back to per-clip SOURCE timings. Those timings know nothing about kills, so the
chunk gathers every word in the source span including the ones you removed. A
hook caption went out reading "Let me show you how. Let me repeat this. Let me
show you how" over audio that cleanly says "Let me show you how it works" - the
cut was right and the caption described footage that no longer existed. Worse,
the file is STALE after any re-cut, so it has to be regenerated every time the
cut moves: whisper the delivered audio, run `align_words.py --master`, THEN
`finish.py`. If a caption ever reads like a retake, suspect this before you
suspect the cut, and settle it by transcribing the delivered audio.

**AND NEVER DELETE `work/finished.json` TO "RESET" A RUN.** `finish.py`
composites onto `out/PREVIEW.mp4`, which is also what it WRITES, so running it
twice lays every overlay down a second time on top of itself. It already
refuses to do that - the stamp is a fingerprint of what it produced - and the
only way past the guard is to remove it, which I did twice in one session
while trying to force a rebuild. The result looks almost right: the overlays
land in the same place and simply get denser, and the only visible symptom was
the caption track, where the OLD text and the NEW text were both burned in and
the word the note had asked me to remove was still legible underneath. To
rebuild, regenerate the PICTURE first (`run_all.py --only preview` rewrites
out/PREVIEW.mp4 as raw picture), then run `finish.py` once and leave the stamp
alone. If finish refuses, the base is already composited and the answer is a
new base, never a deleted guard.

**READ THE BURNED-IN CAPTIONS BEFORE SHIPPING, AND ADD WHAT WHISPER GOT WRONG
TO `terms.json`.** It mis-hears product names constantly and the sidecar .srt
is not what the viewer sees - a hook caption went out reading "CHATCPT". The
lexicon had `chatgpt` and `chat gpt` and neither matched, because the token was
a single mis-spelled word. Entries are matched as written, so add the FORM
whisper produced, not the form you expect. Captions stop where the FIRST SECTION CARD lands - read out of
`overlays.json`, never a constant (see step 9). `HOOK_END` still overrides, for
a film with no section cards at all; with nothing to read and nothing passed it
raises rather than guessing.

**THE CAPTION IS ON EXACTLY WHEN THE PICTURE IS THE PRESENTER'S FACE.** Both halves, one
rule. This used to read "suppressed under b-roll shots that carry their own
label", which is only the first half, and writing only the first half is what
emptied a hook: three filters had accumulated to stop a caption colliding with a
shot's label - suppress a sentence wholly under a shot, drop a chunk whose
midpoint is in one, drop a chunk that touches one at all - and on a hook that is
80% cutaway they left THREE chunks in 66 seconds and eleven bare holes. The presenter
flagged four of them by timestamp in one pass: "when there is no B-roll or no
animation on screen, there needs to be hook captions... The moment a B-roll
starts playing, the hook caption stops. The moment it stops playing, it starts.
That's how it should be."

A chunk that runs into a shot is not a collision, it is a chunk that has not
been CUT yet. So:

- **the GAP is the unit, not the chunk.** Breath boundaries and cutaway
  boundaries are set by different things and never line up: one 1.25s gap held
  the last 0.31s of one chunk and all of the next, and clipping each chunk
  separately produced a sliver that failed the minimum and an orphan that
  failed the tail rule, so the gap went out bare. Gather every word the gap
  contains, then decide once.
- **a short fragment borrows its run-up.** A 1s gap in a cutaway-heavy hook
  usually holds only the TAIL of a sentence, so the choice is an orphan
  ("telling you.") or a bare screen, and the user has asked for neither. The words in
  front of it were spoken under the cutaway; printing them now makes it read as
  "not what they're telling you", which is a phrase. Only when RESUMING after a
  cutaway - borrowing inside the same gap reprints the card the viewer just
  read.
- **the last card of a gap runs to the cutaway,** not to its final word's onset
  plus a fade.
- and the stray-tail rule that survives all this matches on PROVENANCE, not
  `id()`. It compared object identity against the survivors, which worked only
  while the filters DROPPED chunks; clipping builds new dicts, every id() missed
  and the rule discarded the whole track.

Measure it. `0 holes` over the hook is the pass condition, and it is two lines
of arithmetic against the piece table - not something to eyeball in a preview.


## The per-video engine

`tools/project/` holds four scripts that are COPIED INTO each new project, then
edited for that video's content. They are the placement and beat engine and they
must not be rewritten from scratch each time (lessons 124):

    cp tools/project/*.py tools/project/finish.sh "$EDIT_ROOT/"

- `place.py` - resolves every animation and repo shot from a spoken CUE to a
  timeline position, caps each span to its animation's real length, links
  adjacent animations so no sliver of face flashes between them, and appends the
  hook montage after the filters that would otherwise delete it. The per-video
  content is the `EXTRA`, `TEASE`, `UNTIL` and `STARTAT` tables at the top.
- `rebeat.py` - turns measured word onsets into per-element beats and writes
  `remotion/src/animkeys.json`. Its `SPOKEN` table is per-video; everything else
  is engine.
- `finish.sh` - everything after the picture: sections and CTAs re-derived
  against the current cut, sound, music, caption and card tracks, the composite,
  and the held-then-fade ending. Run it after EVERY picture rebuild, or the
  preview looks like the sound was deleted.
- `dedupe_pieces.py` - collapses overlapping pieces after a hand edit.

## Running the whole thing

    export EDIT_ROOT=~/video-edit/<slug>
    python3 tools/run_all.py --list        # stages, and which outputs exist
    # 'channels' runs second, before anything reads audio. Both cutters now
    # REFUSE to run without channels.json rather than assuming dual-mono.
    python3 tools/run_all.py               # run to the preview, then stop
    python3 tools/run_all.py --from cut    # restart at a stage
    python3 tools/run_all.py --only sfx    # one stage

Stops before the 4K master, which needs `--yes-4k` - it writes ~32GB and should
only run once the preview is approved. Every stage declares its inputs, so a
missing file stops the run naming both the file and the stage that produces it,
rather than a tool half-succeeding on stale data.

**THE SHELL IS zsh, AND zsh DOES NOT WORD-SPLIT AN UNQUOTED VARIABLE.**
`IDS="a b c"; tool $IDS` passes ONE argument, not three. It is in lessons 234
and 246 and it has now cost time a third time, on the render sweep: 47
composition names arrived as a single string and the run reported
`no such composition(s): ['hypewall headlines costplot ...']` and exited 0.
When a command takes a list, build the argv in Python and `subprocess.run`
it - do not loop or expand in the shell.

**A FAILED PROBE IS NOT AN EMPTY RESULT.** `remotion compositions` opens a
headless browser to evaluate the root, and under memory pressure it dies on
teardown AFTER bundling and before printing - the id set came back empty and
the typo guard rejected all 47 real names as "no such composition", printing
`available: []`, which reads as a broken project rather than a broken probe.
`render_remotion.py` now returns `None` for "could not list" and skips the
guard. Any check that can fail open should distinguish "I looked and found
nothing" from "I could not look".

**Run the long jobs ONE AT A TIME and account for every one you start.** Three
of these steps saturate the machine on their own: a 4K Remotion render, a
tracker, a per-frame blur. Started together they drove this machine to a load
average of 90 with 97 MB free and everything got slower, not faster (lessons
252). Worse, a job whose approach you have since REPLACED keeps running: two
orphaned ffmpeg processes from a superseded filter-graph attempt were still
burning a core each five hours later, and a superseded batch was busy writing
the very renders the new approach was about to overwrite. Before starting a
long job, `ps` for the last one; when you change the approach, kill the old run
first. And never wait on a job with a `pgrep -f` that matches the waiter
itself, or with a backgrounded `sleep` - neither waits.
**THIS RULE KEEPS BEING BROKEN, SO STOP NAMING PROCESSES AT ALL.** Written
once and violated twice more in a single session, for 117 minutes of nothing:
`until ! pgrep -f make_proxies` matched its own wrapper and blocked the next
stage for 44 minutes, and `pkill -9 -f "remotion"` killed the live render
because the binary's own path contains `/remotion/`, leaving four zero-byte
PNGs for the next run to write into - which is how a 160-frame scene encodes
as one frame and nothing reports it. **Launch long jobs through a wrapper that
writes a PID FILE and a DONE SENTINEL, poll the files, and stop by `kill
$(cat pidfile)` plus `pkill -P` for its children.** `kill -- -PID` is not the
answer either: `nohup` does not start a process group, so that kill silently
fails and two runs then fight over the same scratch directory. A status check
that reads files cannot match itself; one that reads the process table
always can.
**AND NEVER RUN TWO CHAINS OVER THE SAME OUTPUT.** The render chain writes
`out/PREVIEW.mp4` at two stages - the picture pass writes the raw file, finish
overwrites it with the composite - so a second chain started while the first
is still going will have one stage stamping on another's output. That is what
it looks like: the composite was replaced by raw picture, finish then refused
to write ("end-fade pass changed the duration"), the stamp described a file
that no longer existed, and the gates failed on a cut that was fine. Three red
gates, no defect. Run the chain SERIALLY end to end, and if you have to
restart it, let the running one finish or stop it first.

Derived automatically by the `derive` stage - nothing to supply per video:

    tools/derive_sections.py --write     # from the spoken slates + Notion brief
    tools/propose_hook_shots.py --write  # capability -> screen recording
    tools/detect_bubble.py --check       # bubbles.json from the footage

Accuracy on the reference video: sections 12/14 exact (the two misses were
retitled on the day), bubble rect within 12px of hand-measured, hook shots 7/9.
None of these ship blind - render the preview, watch, and correct what is wrong.

## Music

    $EDIT_ROOT/music.json    [{"file","t","in","dur","gain","fade_in","fade_out"}]
    $EDIT_ROOT/music/*.wav   the tracks themselves

Licensed music only. Pull it from whichever library the user subscribes to
(Epidemic Sound, Artlist, Musicbed, Uppbeat) via its MCP if one is connected, or from the
site in a browser. Do NOT substitute a synthesised bed; it reads as a system
chime. `make_sfx.py` mixes it as its OWN layer with its OWN ducking, because an
effect only has to clear the next syllable while music sits under whole
sentences: effects duck 2.2:1 from a 0.12 threshold, music 3.2:1 from 0.10 with
a longer release. Ducking music harder than that makes it inaudible under
speech, which in a hook is always (lessons 118).

**PITCH THE TRACK BEFORE YOU DOWNLOAD ONE, AND MATCH THE REGISTER OF THE
SCRIPT.** The "send playable LINKS rather than downloading a guess" line in the
setup checklist is not a suggestion and it has now been broken: a single track
was picked, downloaded, calibrated and cut in, and the note was *"the music is
ass, you didn't pitch me the songs, it doesn't fit this video, feels like a gay
trailer."* Three or four `lqmp3Url` links in a message cost a minute and settle
it in one round.

The register is the half that gets guessed wrong. Read the script's own
register note - the presenter's drafts carry one - and search for THAT, excluding the moods
that fight it. A news-first, "this just dropped" hook wants electronic, driving,
restless, no vocals; `cinematic`, `epic`, `euphoric` and `hopeful` are the
trailer swell the presenter is naming, and most libraries' mood filter takes
`matchType: "NOT_ANY"` for exactly this.

Default placement is the hook only, out before the first section line, so the
body stays dry.

**THE BED HAS TO BE AUDIBLE FROM THE FIRST FRAME, AND THAT IS TWO SEPARATE
MEASUREMENTS. Both of them have now come back as a note.**

- **`gain` is calibrated against THIS video's voice, never copied.** A gain in
  dB is meaningless without the two levels it sits between; the documented
  example got copied onto a different track and put the bed 24 dB under the
  voice, and the note back was *"there is no hook music"*. Run
  `tools/calibrate_music.py --write` AFTER the audio stage, every time, and
  re-run it whenever `in` moves - a different part of a track is a different
  level.
- **`in` lands on the DROP, not on the build.** Every library track opens with
  a long ramp, and starting at the top of it puts the quietest twenty seconds
  of the music under the most important twenty seconds of the film:
  *"music is bad, it takes way too long for it to start."* Measured on the
  track that drew that, in 1s windows: -42.8 dB at 0s, -36.1 at 10s, -26.9 at
  25s, and then -10.0 at 30.6s. It was cued at 10.0s. **`tools/music_in.py`
  picks it**: 1s RMS windows to find the first second that is at body level
  AND STAYS there for the hook's length (a single hit is not an entry point),
  then 0.2s windows to sharpen the hit, and it prints the `in` and `fade_in`
  to paste. A build is a lovely thing in a four-minute track and the wrong
  shape for a sixty-second hook.

## The ending

The preview and the master build their endings in DIFFERENT FILES  - 
`project/finish.py` and `finish_master_clean.py` - and the constants have to
match or the two films end differently while each looks correct on its own
(lessons 184). `finish_master_clean.py` no longer carries its own copy - it
reads `HOLD, FADE` out of `$EDIT_ROOT/finish.py`, because a comment saying
"must match" is not a mechanism and a video needing a shorter ending is
exactly the case it breaks on. The project sets them; a cut with spare footage
after the last word is then TRIMMED rather than playing over a second of pure
black.

**THEY STILL DISAGREE BY UP TO `TAIL_PAD`, AND IT SHOWS UP AS A DURATION.**
The master computes `want_end = last_word + HOLD + FADE + TAIL_PAD` outright;
the preview computes `min(D, fade_start + FADE + TAIL_PAD)`, so when the
grafted tail runs out first the preview stops short. Measured on one film: the
preview delivered 969.20s and the master 969.30s off the same cut - five
frames, all of them pure black AFTER the fade had reached zero, with the fade
ramp frame-identical up to that point. Harmless in itself, but it means **the
master's duration can legitimately differ from the approved preview's**, so
check the DIFFERENCE rather than demanding equality: run `compare_builds.py`
(picture samples plus audio correlation) and measure the extra frames' luma.
Anything other than black tail frames is a real change and has to be found.

Every video ends with **one second of LIVE footage fading to black**. Not a
frozen frame - `tpad=stop_mode=clone` holds the last frame and reads as the
video hanging. The cut almost always ends before its source clip runs out, so
the tail is footage that was trimmed. `finish_master.py` does this for the
master; `verify_frames.py` knows the tail is deliberate. Lessons 116.

## Shared assets

`~/video-edit/assets/` is the permanent library - project folders are deleted
once the 4K is uploaded, so nothing reusable may live in one:

    assets/music/     hook tracks, with library.json naming each and its licence
    assets/sfx/       the sound palette (camera1, camera2, callout, key)

Copy from there into a new project rather than re-downloading.

**A VENDOR LOGO IN A ROW OF NAMES IS A SQUARE GLYPH IN PAPER WHITE, NOT A
WORDMARK.** This cost
a round twice over. First a component shipped without the marks at all, with a
comment explaining that "the OpenAI/Claude/Anthropic wordmarks are black-on-
black on this ground" - the right diagnosis and the wrong fix, because the presenter then
asked for them by name: *"add the GPT and Claude logos next to each relevant
model"*, and *"include the logos next to each name."*

Both halves of the diagnosis are real and both are fixed at the ASSET, not by
dropping the idea:

* **Measure the mark's luminance against the surface it will actually sit on,
  BOTH directions.** The PNGs that accumulate in `public/logos` are brand-kit
  downloads in whichever colour that kit shipped: `openai_trim.png` measures a
  mean luma of **0.0/255** over its own alpha, so on the film's ink ground it is
  a rectangle of nothing. The mirror of that shipped on the next film and the presenter
  caught it twice - *"you just put Ollama logo in white on white, why not make
  it black the logo?"* and, nine minutes later, *"here also why not put the
  black logo with its white background?"* One line of cv2 over the alpha-masked
  pixels, differenced against the BACKGROUND THAT COMPONENT DRAWS rather than
  against the film's ground, tells you before a render does. The same check is
  owed to TYPE: a caption set in ink on a dark lower half came back as *"you put
  black text at the bottom on black background, the text at the bottom needs to
  be white or a shade of white like the top box."* If two things touch, measure
  both.
* **A wordmark beside the product's name is redundant and the wrong shape.**
  `openai_trim.png` is 2905x800 - 3.6:1 - so a chip reading "OpenAI GPT-6
  Astra" says OpenAI twice and blows the row's width. What a chip wants is the
  GLYPH: the knot, the burst, the spark.

**AND WHEN THE MARK IS THE SUBJECT, IT GOES ON ITS BRAND PLATE.** The rule
above is about a glyph inside a row of model names, where the row's own surface
is the design. A mark dropped alone in the margin because the presenter NAMED the product
is a different object, and a bare monochrome silhouette there throws the brand
away: *"can we have the Claude Code logo more brought to life? Not just the
white part but also the orange part of the background too, with it."* A brand is
a mark ON SOMETHING - Claude's is a white starburst on clay, Ollama's a black
llama on white - and a silhouette is half of it. Draw the plate the brand
actually uses, put the mark on it in the colour it has there, and let the plate
carry the round and the shadow. `BrandDrop` is the component; `LogoDrop` stays
for the in-row glyph.

`simple-icons` ships exactly that, one monochrome path per brand in a 24x24
box, and jsdelivr serves it without an install:

    curl -s https://cdn.jsdelivr.net/npm/simple-icons@latest/icons/<name>.svg

Pull the `d` attribute, wrap it in a 512x512 `<svg>` with `fill="#FAFAFA"`, and
write it to `public/logos/m_<name>.svg`. Remotion renders in Chrome, so an
`<Img>` of an SVG needs no rasteriser - don't reach for `rsvg-convert`, which
is not installed. Names that work: `openai`, `claude`, `googlegemini`,
`deepseek`, `ollama`.

## The voice chain is a LEVEL, not an edit

**DO NOT PROCESS THE PRESENTER'S VOICE. LEVEL IT.** The default chain, resolved the same
way by `preview.py` and `assemble.py`, is:

    loudnorm=I=-14:TP=-1.0:LRA=9,alimiter=limit=0.97

plus the per-clip gain `levels.py` derives. Nothing else. No denoise, no
compressor, no de-esser, no EQ bells, no `adeclip`, no `highpass`.

**A FILM THAT GENUINELY NEEDS SOMETHING ELSE PINS IT IN THE PROJECT, NOT IN THE
SHARED TOOL.** `$EDIT_ROOT/voice_chain.json` - `{"chain": "...", "why": "the
measurement"}` - overrides the default for that film only. This exists because
two sessions edited two films on one afternoon and both reached for the same
constant in `preview.py`: one stripped it to level-only, the other needed an EQ,
and whoever wrote last silently changed the other film. Both tools read the
override, so they cannot disagree; a chain edited into the tool itself is a
change to every video that follows. And `why` is not optional - it is the only
record of what the file was answering.

This rule exists because it was learned twice, from two films, and both times
the processing was added for a measured reason and both times the presenter heard the
result as a defect:

* a compressor at 2.8:1 with makeup gain pulls the speech peaks down, so
  `loudnorm` applies more gain to reach -14 and that gain lifts the room with
  it - signal-to-noise 45.7 dB in the camera arriving as 34.8 dB in the
  delivered master. *"There's a hum noise, like static electricity the whole
  fucking time."*
* the denoise added to fix THAT, plus two bells and a conform EQ fitted to the
  camera's own band profile, came back as *"why does the audio sound like it's
  muffled, like coming from under a submarine"* and then, plainly:
  *"maybe remove all voice/audio editing, only audio level adjustment if any,
  but not muffling or whatever."*

The pattern is the lesson. Each filter was a correct response to a real
measurement, every gate passed on every build, and the film still sounded
processed - because a chain that fixes a 3 dB tilt also smears consonants,
lifts a floor, or dulls air, and the presenter is listening to the voice rather than to
the residual. **A measured defect in the AUDIO is a thing to report, not a
licence to build a chain.** Say what you measured, in bands, and let the presenter decide
whether to re-film. Two filters is the ceiling, and the one above is it.

**MEASURE ANYWAY, AND MEASURE EVERY SOURCE.** The measurements were never the
problem, and they are still how you find out what to tell the presenter:

* print speech p92, floor and SNR for every clip in `raw/clips` side by side at
  the START of a video; the worst one is where the note will come from
* **take the floor at p1, not p6.** A tight cut leaves very few quiet frames  - 
  8% against a source's 23% - so a 6th percentile lands on quiet SPEECH and
  reads a clean screen share as 34 dB when its p1 matches the source exactly.
  The denser the cut, the higher the percentile lies.
* **an SNR is a RATIO and a loudness is an AVERAGE, and neither can see a
  tilt.** Six screen shares sitting +9.6 to +13.0 dB at 60-120 Hz measured
  40-52 dB SNR and -14 LUFS, all green. Compare BANDS against the camera when
  the presenter says muffled, so that what you report is "+13 dB at 60-120 Hz on clips
  2, 4, 6, 7, 9 and 11" and not a shrug.

## A pickup filmed on a different day

A section re-filmed later arrives on a different mic, in a different container,
at a different level, and `levels.py` will tell you it is fine when it is not.

**THIS IS ONE CLIP THE PRESENTER RE-FILMED, AND NOTHING ELSE.** The method below was
generalised once to "any clip from a different capture path" and applied to the
six screen shares of a film - seven of its twelve minutes - on a measurement
that was perfectly real (+9.6 to +13.0 dB at 60-120 Hz against the camera). It
was the wrong call twice over: it is an EDIT to the presenter's voice, which "The voice
chain is a LEVEL" forbids, and the scale of it meant a fit error applied to
most of the film. The presenter's answer was to delete the whole idea: *"remove all
voice/audio editing, only audio level adjustment if any."* So: a conform is for
a single re-filmed pickup that the presenter knows is a pickup, it is never a response to
a note about the audio in general, and if more than one or two clips want one
the answer is to report the measurement and ask.

**MATCH THE SPECTRUM, NOT THE LEVEL.** One pickup was brought onto the camera's
speech p92 (-13.4 against -13.6), mixed to the same loudness (-14.1 LUFS
against -13.7 to -14.9), and measured BETTER than the camera on every gross
metric: higher signal-to-noise (43.8 dB against 35.7), the same syllabic
contrast, the same 2-8 Hz modulation, the same decay after speech offsets, more
high-frequency bandwidth. The review note on it was *"why is the audio so muffled and
unclear compared to the rest of the video?"*

Every one of those metrics is an AVERAGE or a RATIO, and none of them can see
a tilt. Measured in bands against the camera, the pickup was **-7.5 dB at
60-120 Hz** (no body), **+2.4 dB at 300-450** (boxy) and **+8 to +12 dB from
4 kHz up** (a brighter mic). Thin, boxy and hissy at once is what "muffled and
unclear" means from someone who is comparing it to a lav two seconds earlier.
A `highpass=f=75` in the conform chain was itself responsible for most of the
missing body.

The method, and it is quick:

1. Average the CAMERA's band energies over three widely separated 50s windows,
   so one moment does not define the target. A dozen bands from 60 Hz to
   14 kHz, each normalised against 700-1100 Hz, is enough resolution.
2. Measure the pickup the same way. The difference IS the correction.
3. Fit it. Two separate peaks plus a shelf, not one shelf: a need of +7.5 at
   60-120 with +4.2 at 200-300 and a dip between them is a shape no shelf can
   make, and fitting a shelf to the average asked for +13 dB of bass and would
   have raised every rumble in the room with it. Cap any one filter at about
   9 dB and let a coordinate search place them; mean residual under ~1 dB
   across the speech bands is the target.
4. **Re-derive the gain afterwards.** The EQ moves the level, so the number
   from before it is wrong.
5. Check it on the two ratios that describe the complaint, not on the residual:
   BODY (60-300 Hz) and PRESENCE-MINUS-MUD (2.6-4 kHz against 300-450 Hz).
   One film went from body -2.4 / ratio -24.8 to body +1.9 / ratio -23.5,
   against a camera at +3.7 / -23.1.

**AND DO NOT BUY BODY WITH BASS.** The first fit of that EQ asked for +9 dB at
85 Hz and dropped the chain's highpass from 75 to 45 to let it through. It
matched the camera's speech spectrum and came back as *"now the audio is even
worse in this segment"*: the delivered pickup ended up with MORE body than the
camera (+4.0 against +2.0) and still more mud (+8.0 against +6.1), which is
boomy, and boomy next to a lav reads as worse, not better. Keep the highpass at
70, put the body lift at 120-130 Hz where there is voice rather than room, and
cap it around 5 dB. A residual of 1.1 dB with the bass capped beats 0.95 dB
with it uncapped.

**AND CHECK IT IN THE DELIVERED FILE, AGAINST THE SAME TWO CAMERA WINDOWS.**
`body`, `mud`, `presence`, `air` and `presence-minus-mud` either land inside
the camera's own spread across the film or the fit is not done. Measuring the
conformed clip alone says nothing: the shared voice chain runs after it.

Keep the untouched original beside the conform, and put the whole filter chain
in the plan's docstring: it is the only record of why the file sounds the way
it does.

## Sound effects

    tools/make_sfx.py     -> sfx.json (auditable placement) + work/mix_with_sfx.wav

Needs `$EDIT_ROOT/sfx/*.wav`. Source them from the user's own licensed library
(`SearchSoundEffects` / `DownloadSoundEffect`, WAV), otherwise any licensed
library. Library files are often LONG - a "shutter" can be 15s containing four
separate clicks - so locate the transient and trim to it; there is a scipy
envelope scan in the lessons.

**A SOUND PER KIND OF EVENT, ONE FILE PER KIND.** The old palette was two camera
shutters for everything, and a chat reply landing on a shutter got *"the SFX
here is not that good... we can do a better job"* and *"expand your SFX
library, the goal is to make them super good."* The palette is now a set of
ROLES, each one file (`assets/sfx/README-glass.md`): `send` / `receive` for chat,
`pop` for a chip or tile landing, `select` for dense lists, `glasswhoosh` for a
panel entering, `whip` for a hand-off or a fast move, `shimmer` for a reveal,
`impact` for a number stamping, `success` / `error` for fixed / broken. Still
never variants within a role.

**A CUE IS A VISIBLE EVENT, NEVER A BEAT.** Firing one cue per measured beat put
two sounds where nothing changed (*"2 SFX in a row but nothing changes on
screen"*): beats also steer scrolls and timing. This is lessons 115 (cues on
removed elements) arriving again. Derive cues from each component's EVENT props
(`event_cues()` in `project/sound.glass.py`) and never from `animkeys`; a scroll
keyframe is never an event. `sfx_roles.json` re-voices or turns off the built-in
card/b-roll cues so they are not doubled, and the stutter guard is per role, so
a `send` and the `receive` half a second later both play.

Rules encoded in the tool: fired 2 frames ahead of picture; sidechained under
the voice; ONE file per role.

**Take the voice from the delivered cut**, not from a wav on disk. A stray
`pv_audio.wav` was 2.02s shorter than its cut and drifted the whole video out of
lip sync.


## The 4K master

    tools/render_pieces.py -> tools/assemble.py -> tools/finalize.py
    tools/finish_master.py     # hook captions + sound onto the master
    tools/make_captions.py     # SRT + chapters.txt for the upload

`run_all.py --yes-4k` runs all of it. **EXCEPT IN GLASS STYLE**, where the
project's `finish.py` composites every overlay and the behind-the presenter cut-outs
from the CLEAN picture, exactly as it made the approved preview. There the
master is: graphics at full scale (`unset RENDER_SCALE`, `render_remotion.py
--force` every id) -> `render_pieces.py` -> `assemble.py audio` ->
`MASTER_RAW=1 finalize.py` (picture + voice, no burn) -> `finish.py --master
out/<slug>_4K.mp4`. Running the classic path burned every graphic in
finalize and would have composited them a second time in finish, with the
cut-outs lifting the cards that sat over the presenter's face. Disk: the 4K graphics
alone were 23GB on a 12-minute glass film; the cut-outs are grey FFV1 masks
(17MB a span, against 2-5GB as RGBA qtrle, which filled the disk once). `finish_master.py` exists because the
master must match the APPROVED PREVIEW: picture and voice alone is not the
deliverable. It burns captions into the first 60s only and stream-copies the
rest, matches timebases before concatenating, and verifies duration before
replacing the master.

**It splits on a KEYFRAME, and counts frames across the join.** `-ss 60 -c copy`
cannot cut at 60s - a stream copy can only begin on a keyframe, so it snaps
backwards and the tail opens with picture the head already showed. That shipped
once: 8 duplicated frames, and every frame afterwards ran 160ms late against its
own audio for 19 of 20 minutes. head + tail must equal the master exactly.
Lessons 123, and read the coda - the first attempt at that check compared
pictures and failed a perfect join, because the shot at the seam was still.
