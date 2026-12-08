#!/usr/bin/env python3
"""Find spoken self-corrections that survived the cut, by listening in SHORT windows.

    python3 scan_retakes.py out/PREVIEW.mp4            # scan a render
    python3 scan_retakes.py --wav work/wav/4.wav 780 820   # scan a source span

WHY THIS EXISTS. On one video the presenter said "so your ow-... let me repeat
that... so your audio never leaves your machine". Whisper over the 16-minute
take collapsed all of it into one clean sentence (lessons 2), the force-aligner
had nothing to align the aside to, and the retake shipped to review. The review note:
"I'm literally saying 'let me repeat that' here, I'm obviously telling you I'm
repeating a sentence". Transcribed ALONE, the same seven seconds read "so your
own let me repeat that so you're also". Whisper is honest over a few seconds and
lossy over minutes, so the fix is to ask it the question over short windows.

Windows are 20s with a 5s overlap, so a phrase is never split across a boundary
without appearing whole in its neighbour. Flags phrases the presenter uses to restart, and
a sentence opening that repeats within the same window.

Exit status is the number of findings, so run_gates can fail on it.
"""
import json, os, re, subprocess, sys, tempfile

MODEL = os.environ.get("WHISPER_MODEL",
                       os.path.expanduser("~/video-edit/models/ggml-large-v3-turbo.bin"))
WIN, HOP = 20.0, 15.0

# The phrases the presenter actually uses when a take goes wrong. Matched loosely: whisper
# writes "let me repeat that" as "let me repeat that part", "again", "actually".
RESTART = [
    r"\blet me (repeat|redo|say) (that|this|it)\b",
    r"\blet me (start|try) (that )?again\b",
    r"\bone more time\b",
    r"\bsorry,? let me\b",
    r"\bscratch that\b",
    r"\bfrom the top\b",
]


def duration(path):
    out = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration",
                          "-of", "csv=p=0", path], capture_output=True, text=True).stdout
    return float(out.strip())


def transcribe(src, ss, dur, tmp):
    wav = os.path.join(tmp, "w.wav")
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-ss", f"{ss:.2f}", "-t", f"{dur:.2f}",
                    "-i", src, "-vn", "-ac", "1", "-ar", "16000", wav], check=True)
    r = subprocess.run(["whisper-cli", "-m", MODEL, "-f", wav, "-l", "en", "-t", "8",
                        "-np", "-nt"], capture_output=True, text=True)
    return " ".join(r.stdout.split())


def mmss(t):
    return f"{int(t // 60)}:{t % 60:05.2f}"


def main():
    args = sys.argv[1:]
    if not args:
        raise SystemExit(__doc__)
    if args[0] == "--wav":
        src, a, b = args[1], float(args[2]), float(args[3])
    else:
        src, a, b = args[0], 0.0, None
    b = b if b is not None else duration(src)

    findings, advisory = [], []
    with tempfile.TemporaryDirectory() as tmp:
        t = a
        while t < b - 1.0:
            text = transcribe(src, t, min(WIN, b - t), tmp)
            low = text.lower()
            for pat in RESTART:
                for m in re.finditer(pat, low):
                    findings.append((t, m.group(0), text))
            # a sentence opening of 3+ words said twice inside one window
            words = re.findall(r"[a-z']+", low)
            seen = {}
            for i in range(len(words) - 2):
                key = " ".join(words[i:i + 3])
                if key in seen and i - seen[key] <= 14 and key not in ("i don t", "you can see"):
                    # ADVISORY, never a failure. On one preview all five
                    # repeated openings were deliberate: parallel phrasing ("the
                    # thing I wanted... the thing I actually work in", "$30 a month
                    # if... $12 a month if"), a tool reading the presenter's words back in a
                    # screen share, and a restatement while clicking. A restart
                    # PHRASE is evidence; a repeated trigram is a hint.
                    advisory.append((t, f"repeated opening '{key}'", text))
                    break
                seen.setdefault(key, i)
            t += HOP

    uniq, printed = [], set()
    for t, what, text in findings:
        k = (round(t / HOP), what)
        if k in printed:
            continue
        printed.add(k)
        uniq.append((t, what, text))
    for t, what, text in uniq:
        print(f"  RETAKE  {mmss(t)}-{mmss(t + WIN)}  {what}\n      \"{text[:160]}\"")
    for t, what, text in advisory:
        print(f"  advisory  {mmss(t)}-{mmss(t + WIN)}  {what}\n      \"{text[:160]}\"")
    print(f"\n{len(uniq)} restart phrase(s), {len(advisory)} advisory repeat(s) in {src}")
    print("Confirm each with locate.py before writing a kill: a repeated opening can be deliberate.")
    return len(uniq)


if __name__ == "__main__":
    sys.exit(main())
