#!/usr/bin/env python3
"""
Prove the CUT kept what it had to keep and dropped what it had to drop.

The audio gates measure the waveform; this reads the finished words. Two failures
it catches that nothing else does:

  * a phrase clipped at a cut boundary, so a sentence loses its last word
  * a spoken slate ("here, let's do why your AI is still blind") surviving into
    the film, which reads as the presenter talking to an editor

Both need to know what THIS video said, so they come from $EDIT_ROOT/checks.json:

  {"must_keep": ["clean blog post from 2006", "becomes a completely different thing"],
   "must_go":   ["here lets do why your ai", "hold on let me just restart"]}

Compared against a word-level transcript of the finished audio (work/words.json,
or pass a path). Phrases are matched on normalised text, so punctuation and case
do not matter.

Usage: verify_cut.py [transcript.json]
"""
import json, os, re, sys

ROOT = os.environ.get("EDIT_ROOT") or sys.exit("EDIT_ROOT not set")
WORK = f"{ROOT}/work"


def norm(s):
    # Drop apostrophes rather than splitting on them, so "I'll see you there"
    # normalises to "ill see you there" and a check phrase can be written the
    # way a person would type it.
    s = re.sub(r"[\u2019\u02bc'`]", "", s.lower())
    return re.sub(r"\s+", " ", re.sub(r"[^a-z0-9 ]", " ", s)).strip()


def main():
    cp = f"{ROOT}/checks.json"
    if not os.path.exists(cp):
        print("no checks.json; nothing to verify.\n"
              "Write one with the phrases this video must keep and must lose.")
        return 0
    cfg = json.load(open(cp))

    tj = sys.argv[1] if len(sys.argv) > 1 else f"{WORK}/words.json"
    if not os.path.exists(tj):
        raise SystemExit(f"no transcript at {tj}; transcribe the finished audio first")
    # This gate reads a TRANSCRIPT OF THE RENDER, not the render. Handing it a
    # video failed with a UnicodeDecodeError forty lines later, which reads as a
    # corrupt transcript rather than the wrong argument. lessons.md 2: the only
    # ground truth for what the cut actually says is the rendered audio.
    if os.path.splitext(tj)[1].lower() != ".json":
        raise SystemExit(
            f"{tj} is not a transcript.\n"
            "  verify_cut takes the whisper JSON of the RENDERED audio:\n"
            "    ffmpeg -i <render> -vn -ac 1 -ar 16000 out.wav\n"
            "    whisper-cli -m <model> -f out.wav -oj -of out\n"
            "  or just run run_gates.py <render>, which does this for you.")
    text = norm(" ".join(s["text"] for s in json.load(open(tj))["transcription"]))

    # Whisper writes product names both ways - "AgentReach" and "agent reach" -
    # so match on the space-stripped form too. Otherwise the gate fails on its
    # own phrasing rather than on anything wrong with the film.
    tight = text.replace(" ", "")

    def present(ph):
        n = norm(ph)
        return n in text or n.replace(" ", "") in tight

    bad = 0
    keep = cfg.get("must_keep", [])
    print(f"phrase integrity ({len(keep)} phrases that must survive the cut)")
    for ph in keep:
        ok = present(ph)
        bad += not ok
        print(f"  {'OK  ' if ok else '*** CLIPPED ***'}  {ph}")

    go = cfg.get("must_go", [])
    print(f"\nslates and retakes ({len(go)} that must be gone)")
    for ph in go:
        gone = not present(ph)
        bad += not gone
        print(f"  {'gone' if gone else '*** STILL PRESENT ***'}  {ph}")

    print(f"\n{'CUT OK' if not bad else f'{bad} PROBLEM(S)'}")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
