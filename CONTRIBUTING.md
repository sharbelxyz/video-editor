# Contributing

The most useful thing you can send is not a feature. It is one of these two.

**The thing that broke on your machine.** This skill was built and run on one
person's macOS setup, so every assumption it makes about paths, Homebrew,
fonts and GPU acceleration is untested everywhere else. Paste the output of
`python3 tools/check_setup.py` with the error and that is already a good bug
report.

**The correction you had to give it twice.** The whole design of this thing is
that `learnings.md` accumulates corrections so the next edit does not repeat
them. A rule that was obvious to you and not to the skill is worth more than a
patch, because it generalises. Open an issue titled with the rule as you would
say it out loud.

## Working on it

There is no build step. It is Python, a Remotion project and one HTML page.

```bash
git clone https://github.com/sharbelxyz/video-editor.git
cd video-editor
python3 tools/check_setup.py        # tells you what you are missing
```

Before a PR:

- `python3 -m compileall tools` must pass. Several tools are invoked by name
  from SKILL.md, so a syntax error surfaces as a missing output file rather
  than as a traceback.
- Run the change on a real clip. A pipeline stage that is correct on paper and
  wrong on a file is the failure mode this repo exists to prevent, which is
  why the gates read the delivered render instead of the plan.
- Keep the reasoning in the code. Most comments here say why a thing is the
  way it is, usually because the obvious version was tried and failed in a
  specific way. If you change one of those, change its comment too.

## What is deliberately out of scope

- **Shipping fonts, music or sound effects.** Licensing. They stay yours.
- **A hosted version.** Everything runs locally and reads your footage; that
  is the point.
- **A button that starts a run from the browser.** The review desk assembles a
  prompt and you paste it. A page cannot execute anything on your machine, and
  a button that pretended otherwise would be lying.

## Code of conduct

Be decent. Assume the other person has a reason.
