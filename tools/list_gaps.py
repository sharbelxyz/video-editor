#!/usr/bin/env python3
"""Every silence in the DELIVERED cut, with the words either side.

"You keep a bit of silence before I start talking again" is a note that keeps
coming back, and it comes back because nothing looks for it: the dead-air cap
snaps to the speech map, the speech map measures LEVEL, and an audible breath
reads as speech, so the cap refuses to snap through it. What survives is a
pause nobody chose. `trim_holds` only owns clip-run heads and tails, so a gap
in the middle of the main take is nobody's job until it is a note.

THE HOOK HAS ITS OWN, TIGHTER NUMBER. A 0.60s threshold let one through at
0.56s and the presenter named it anyway: "you keep a bit of silence, a few more
milliseconds of silence before I start talking again. It's a few milliseconds,
it's not that much, but it's still noticeable when you're watching, especially
in the hook." Under a minute of talking, with the music under it and nothing
else to look at, a pause that passes unnoticed in the body is the loudest
thing in the cut.

    EDIT_ROOT=... python3 list_gaps.py [out/<name>.srt] [--hook-end 58.4]

MEASURE THE WORDS, NOT THE CAPTION CUES. `work/words.aligned.json` (the forced
alignment of the DELIVERED audio) is used when it is there, and an SRT only as
a fallback: a caption cue's END is padded past its last word, so the same
0.56s silence that drew the note measures 0.00s between two cues and never
appears. Cue boundaries answer a question about captions; word boundaries
answer the question the presenter is asking.

`--hook-end` is the first section card's position, which `overlays.json`
already knows - the hook ends where that card lands and never at a constant
(the same mistake that put hook captions sixteen seconds into section 1). It
is read from there when not given.

Prints one line per gap. Each one is either an explicit kill in
`kills_spec.json` or a decision someone made out loud.
"""
import json, os, re, sys

E = os.environ.get("EDIT_ROOT") or sys.exit("EDIT_ROOT not set")

HOOK_GAP = 0.45
BODY_GAP = 0.60

TS = re.compile(r"(\d\d):(\d\d):(\d\d)[,.](\d\d\d)\s*-->\s*"
                r"(\d\d):(\d\d):(\d\d)[,.](\d\d\d)")


def secs(h, m, s, ms):
    return int(h) * 3600 + int(m) * 60 + int(s) + int(ms) / 1000


def words():
    """(end, start, text) triples from the delivered forced alignment."""
    p = f"{E}/work/words.aligned.json"
    if not os.path.exists(p):
        return None
    w = json.load(open(p))["transcription"]
    # SORT BY ONSET. A forced alignment comes back OUT OF TIME ORDER, and read
    # in list order it reports the same silence three times with three
    # different lengths (lessons 167).
    return sorted(((x["offsets"]["from"] / 1000, x["offsets"]["to"] / 1000,
                    x["text"]) for x in w), key=lambda r: r[0])


def cues(path):
    out, text = [], []
    a = b = None
    for line in open(path, encoding="utf-8"):
        m = TS.search(line)
        if m:
            if a is not None:
                out.append((a, b, " ".join(text).strip()))
            a, b = secs(*m.groups()[:4]), secs(*m.groups()[4:])
            text = []
        elif line.strip() and not line.strip().isdigit():
            text.append(line.strip())
    if a is not None:
        out.append((a, b, " ".join(text).strip()))
    return out


def hook_end():
    p = f"{E}/overlays.json"
    if not os.path.exists(p):
        return 0.0
    ov = json.load(open(p))
    firsts = [o["t"] for o in ov if str(o.get("id", "")).startswith("sec")]
    return min(firsts) if firsts else 0.0


def mmss(t):
    return f"{int(t // 60)}:{t % 60:05.2f}"


def main():
    hook_e = (float(sys.argv[sys.argv.index("--hook-end") + 1])
          if "--hook-end" in sys.argv else hook_end())
    c = words()
    src = "words.aligned.json"
    if c is None:
        args = [a for a in sys.argv[1:] if not a.startswith("--")]
        if not args:
            sys.exit("!! no work/words.aligned.json and no SRT given")
        c, src = cues(args[0]), args[0]
    if len(c) < 2:
        sys.exit(f"!! {src}: under two entries, nothing to measure")
    print(f"{src}   hook ends {mmss(hook_e)}   "
          f"thresholds: hook {HOOK_GAP}s, body {BODY_GAP}s\n")
    n = 0
    end, before = c[0][1], c[0][2]
    for a1, b1, t1 in c[1:]:
        gap = a1 - end
        lim = HOOK_GAP if end < hook_e else BODY_GAP
        if gap > lim:
            n += 1
            where = "HOOK" if end < hook_e else "body"
            print(f"  {mmss(end)} -> {mmss(a1)}   {gap:4.2f}s  [{where}]")
            print(f"      ...{before}   ||   {t1}...")
        # THE RUNNING MAXIMUM, not the previous row's end. The aligner
        # stretches a final word over the pause behind it (2.2s for "it",
        # 5.5s for "you"), so one long entry hides the silence after it and a
        # short one that follows invents a new one.
        if b1 > end:
            end, before = b1, t1
    print(f"\n{n} gap(s) over the threshold" if n else
          "\nno gap over the threshold")
    return 1 if n else 0


if __name__ == "__main__":
    sys.exit(main())
