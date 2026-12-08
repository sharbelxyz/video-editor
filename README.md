# video-editor

**An agent skill that edits your filmed video end to end, then refuses its own render if anything is broken.**

Point Claude Code at a folder of footage. It transcribes it, cuts to the words
you actually said, strips the dead air and the retakes, writes word-synced
captions, builds motion graphics in *your* brand, masters the audio, and then
reads the delivered file back and rejects it on black frames, frozen spans,
duplicated audio or captions that print words the cut removed.

It is a skill, not an app. You install it into Claude Code and talk to it.

```
Install the skill at https://github.com/sharbelxyz/video-editor into ~/.claude/skills/video-editor, then run its first-run setup with me.
```

<!-- the review desk, briefing a run: name it, drop the footage, tag the roles,
     write the brief, and it assembles the prompt -->
![The review desk: naming an edit, dropping in the takes, tagging each one, writing the brief, and the assembled prompt it hands to Claude](docs/demo.gif)

MIT. No tracking, no account, no hosted service. Everything runs on your machine.

---

## What it actually does

- **Cuts to the words, not to timecodes.** It force-aligns the transcript to the audio and makes every edit decision against phrases you actually said. Re-cut the video and the graphics follow, because they were never pinned to a clock.
- **Removes what you did not mean to keep.** Dead air between sentences, filler, stumbles, repeated takes, and the instructions you spoke to your editor ("let me say that again") all come out.
- **Writes captions that land on the word.** Word-synced from the forced alignment, not estimated from whisper's own token offsets, which drift by whole seconds.
- **Builds motion graphics.** Full-frame scenes and smaller add-ons that sit beside you, composed in your palette and type, rendered with Remotion.
- **Blurs sensitive things on screen.** OCR per frame with motion tracking, so an email address stays covered while the window scrolls.
- **Masters the audio.** Loudness normalised for upload, with a limiter. It will not denoise or EQ your voice unless you ask.
- **Checks its own work.** The gates read the output, not the plan, because a plan that is correct and a file that is correct are different claims.

![The pipeline: footage, transcribe, cut, place, render, verify, master. Every graphic is cued to a phrase, never to a timecode](docs/pipeline.png)

![The gates read the delivered file, not the plan: black frames, frozen spans, duplicated audio, captions off the cut, inert graphics, unreached blur](docs/gates.png)

## Install

Paste the line at the top of this README into Claude Code, or clone it yourself:

```bash
git clone https://github.com/sharbelxyz/video-editor.git ~/.claude/skills/video-editor
```

Either way, the first thing it does is check the machine and then set up your
brand. It will not edit a video until the brand is done, because the
alternative is a finished render in somebody else's colours.

```bash
python3 ~/.claude/skills/video-editor/tools/check_setup.py
```

That prints what is missing and the exact command for each. It installs
nothing by itself: the agent offers them one at a time and waits for you.

## Requirements

`check_setup.py` probes every one of these. You do not have to read the table
unless something fails.

| what | why | how it installs |
|---|---|---|
| `ffmpeg` / `ffprobe` | every cut, render and measurement | `brew install ffmpeg` |
| `whisper-cpp` + a model | transcription | `brew install whisper-cpp`, plus a 1.5GB model download |
| Node 18+ and `npx` | Remotion renders the graphics | `brew install node` |
| Python 3.10+ | the pipeline | usually already present |
| `numpy`, `scipy`, `opencv-python-headless` | frame analysis and the gates | `pip install` into a venv |
| `torch`, `torchaudio` | forced alignment for captions | `pip install` |
| `playwright` + chromium | renders the HTML graphic templates | `pip install playwright && playwright install chromium` |
| `rembg`, `onnxruntime` | optional, for speaker cut-outs | `pip install`, skipped if you decline |

It ships no fonts, no logos, no music and no sound effects. Those are yours to
supply, and the setup tells you where to put them.

**Platform.** Built and run on macOS, and the install column above assumes
Homebrew. The pipeline itself is ordinary Python, ffmpeg and Node, so it should
port, but nobody has run it on Linux or Windows yet and `check_setup.py` will
still print `brew` lines. If you get it working elsewhere, a PR correcting that
column is welcome.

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

`review-app/index.html` is the one-page workspace in the demo above: start an
edit by dropping in the takes and writing a brief, then watch the cut and press
`C` to pin a note to the exact frame. Notes come back to the skill as data
rather than as retyped timestamps, and each turns green as it is fixed.

It is optional, and it cannot start a run: no page can execute anything on your
machine, so both buttons assemble a prompt for you to paste. The cut can live
on your disk or be attached to the page at any size.
See [review-app/README.md](review-app/README.md).

## Learnings

`learnings.md` starts empty. Every time you correct the skill, it writes the
correction in as a dated rule before fixing it, and reads the file back at the
start of every run. After a few videos it stops making your particular
mistakes.

## When something breaks

Run `python3 tools/check_setup.py` first. It catches most of it. The three that
it cannot:

**The render comes out with blank graphics.** Chromium is missing from the
playwright install, which is a separate download from the pip package.
`~/.video-edit-venv/bin/playwright install chromium`.

**Transcription produces nothing, or a JSON goes missing five stages later.**
The whisper model is absent or was truncated mid-download. It must be about
1.5GB; delete and re-fetch anything smaller.

**Every card changes shape, or the type falls back to something generic.** The
face named in your `brand/brand-guidelines.md` is not installed on this
machine. Install it, or change the brand file to a face you have. The repo
cannot ship fonts.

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
tools/
  check_setup.py          what this machine is missing, and how to fix it
  project/                per-video templates and a worked example
  remotion/               the graphics library
  overlay/                HTML graphic templates
```

## Contributing

Issues and PRs welcome. See [CONTRIBUTING.md](CONTRIBUTING.md) for what is
most useful, which is mostly: the thing that broke on your machine, and the
correction you had to give it twice.

## Licence

MIT. See [LICENSE](LICENSE).

The skill ships no third-party logos, no licensed music and no sound effects,
so what you clone is yours to use commercially. Anything you point it at stays
under its own licence.
