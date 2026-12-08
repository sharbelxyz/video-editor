# video-editor

![Video Editor: an agent skill that cuts to the words you said, writes the captions, builds the graphics in your brand and checks its own render](docs/hero.png)

An agent skill that edits a filmed talking-head video end to end: it cuts the
footage, removes the dead air and the retakes, writes and burns captions,
builds motion graphics in your brand, masters the audio, and then checks its
own render before handing it to you.

It is a skill, not an app. You install it into Claude Code, point it at a
folder of footage, and talk to it.

![The pipeline: footage, transcribe, cut, place, render, verify, master. Every graphic is cued to a phrase, never to a timecode](docs/pipeline.png)

## What it actually does

- **Cuts to the words, not to timecodes.** It transcribes your footage, force-aligns the transcript to the audio, and makes every edit decision against phrases you actually said. Re-cut the video and the graphics follow, because they were never pinned to a clock.
- **Removes what you did not mean to keep.** Dead air between sentences, filler, stumbles, repeated takes, and the instructions you spoke to your editor ("let me say that again") all come out.
- **Writes captions that land on the word.** Word-synced from the forced alignment, not estimated from whisper's own timings, which drift.
- **Builds motion graphics.** Full-frame scenes and smaller overlays, composed in your palette and type, rendered with Remotion.
- **Blurs sensitive things on screen.** OCR per frame with motion tracking, so an email address stays covered while the window scrolls.
- **Masters the audio.** Loudness normalised for upload, with a limiter. It will not denoise or EQ your voice unless you ask.
- **Checks its own work.** A set of gates reads the delivered file and refuses it on black frames, frozen spans, duplicated audio, captions that print words the cut removed, graphics that never changed their own pixels, and blurring that did not reach the render. The gates read the output, not the plan, because a plan that is correct and a file that is correct are different claims.

![The gates read the delivered file, not the plan: black frames, frozen spans, duplicated audio, captions off the cut, inert graphics, unreached blur](docs/gates.png)

## Requirements

You do not have to install these yourself. On first run the skill checks what
is missing and installs it, asking before each one.

| what | why | how it installs |
|---|---|---|
| `ffmpeg` / `ffprobe` | every cut, render and measurement | `brew install ffmpeg` |
| `whisper-cpp` | transcription | `brew install whisper-cpp`, plus a model download |
| Node 18+ and `npx` | Remotion renders the graphics | `brew install node` |
| Python 3.10+ | the pipeline | usually already present |
| `numpy`, `scipy`, `opencv-python-headless` | frame analysis and the gates | `pip install` into a venv the skill creates |
| `torch`, `torchaudio` | forced alignment for captions | `pip install` |
| `playwright` | renders the HTML graphic templates | `pip install playwright && playwright install chromium` |
| `rembg`, `onnxruntime` | optional, for speaker cut-outs | `pip install`, skipped if you decline |

It ships no fonts, no logos, no music and no sound effects. Those are yours to
supply, and the setup tells you where to put them.

## Install

Paste this into Claude Code:

```
Install the skill at https://github.com/sharbelxyz/video-editor into ~/.claude/skills/video-editor, then run its first-run brand setup with me.
```

Or clone it yourself:

```bash
git clone https://github.com/sharbelxyz/video-editor.git ~/.claude/skills/video-editor
```

Either way the first thing it does is the brand setup. It will not edit a
video until that is done, because the alternative is a finished render in
somebody else's colours.

## Starter prompts

```
Edit the footage in ~/Videos/my-shoot into a finished video called "How I Back Up My Database". Stop at the preview so I can approve it before the full render.
```

```
The preview is good except for three things: at 2:14 the caption covers the terminal, at 5:30 you kept a shot of me saying nothing, and the section card at 7:02 is a second late. Fix all three and save each one as a rule.
```

```
Re-cut the approved edit as a 9:16 short, 45 seconds, built around the part where I explain the three methods.
```

## Brand

![First run: it will not edit a frame until it knows your brand. It stops on the placeholder, asks four things, then remembers every correction](docs/brand.png)

`brand/brand-guidelines.md` holds the colours, type, caption style and motion
rules that every graphic reads from. It ships as a clearly marked placeholder
with neutral defaults, and the skill refuses to edit until you have replaced
it. `brand/SETUP.md` is the two-minute interview that fills it in from your
site and a couple of reference videos.

## The review desk

`review-app/` holds a one-page workspace you can publish as an artifact: start
an edit by dropping in the takes and writing a brief, then watch the cut and
press `C` to pin a note to the exact frame. Notes come back to the skill as
data rather than as retyped timestamps, and each turns green as it is fixed.

The cut stays on your disk: the skill writes the file's path onto the edit so
the desk tells you exactly which file to open, and on Chromium it remembers
the handle so reopening is one click. It is optional, and it cannot start a
run: the buttons assemble a prompt for you to paste.
See [review-app/README.md](review-app/README.md).

## Learnings

`learnings.md` starts empty. Every time you correct the skill, it writes the
correction in as a dated rule before fixing it, and reads the file back at the
start of every run. After a few videos it stops making your particular
mistakes.

## Layout

```
SKILL.md                  the pipeline, the rules, the order of work
brand/
  brand-guidelines.md     colours, type, captions, motion  (placeholder)
  SETUP.md                the first-run interview
learnings.md              your corrections, dated  (starts empty)
review-app/
  index.html              the review desk, publish it as an artifact
  README.md               how to publish it and run the loop
references/
  lessons.md              the long-form reasoning behind the rules
  pipeline.md             data formats passed between stages
tools/                    the pipeline itself
  project/                per-video templates and a worked example
  remotion/               the graphics library
  overlay/                HTML graphic templates
```

## Licence

MIT. See [LICENSE](LICENSE).

The skill ships no third-party logos, no licensed music and no sound effects,
so what you clone is yours to use commercially. Anything you point it at
stays under its own licence.
