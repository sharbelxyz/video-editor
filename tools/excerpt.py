#!/usr/bin/env python3
"""
Render a short window of the CURRENT cut so a fix can be heard before committing
to a full build.

A 4K master is ~20 minutes and a 540p preview ~12. Neither is a sensible way to
answer "did that one fix work?", and asking someone to re-watch a whole film to
check two seconds is how review rounds get wasted. This cuts only the pieces that
touch the window and concatenates them, which takes about a minute.

It reads work/pieces.json, so it always reflects the cut as it stands right now,
including b-roll and animation pieces. Audio is the raw folded source rather than
the mastered track: fine for judging an edit, and arguably clearer for hearing a
duplicated word.

Usage:  excerpt.py 6:51 16:38            one clip per mark, ±7s
        excerpt.py 6:51 --pad 12         wider window
"""
import glob, json, os, subprocess, sys

ROOT = os.environ.get("EDIT_ROOT") or sys.exit("EDIT_ROOT not set")
WORK = f"{ROOT}/work"
OUT = f"{ROOT}/out"
W, H, FPS = 1920, 1080, 50
_REDACT = []
_LEVELS = {}


def secs(s):
    if ":" in s:
        m, x = s.split(":")
        return int(m) * 60 + float(x)
    return float(s)


def fold(channels, clip):
    side = channels.get(str(clip), "both")
    if side == "right":
        return "pan=stereo|c0=c1|c1=c1"
    if side == "left":
        return "pan=stereo|c0=c0|c1=c0"
    return "pan=stereo|c0=0.5*c0+0.5*c1|c1=0.5*c0+0.5*c1"


def main():
    # `--pad 12` filtered out the FLAG but left its VALUE in the list, so "12"
    # became a second mark and the tool silently rendered an extra excerpt from
    # 0:12 - the documented usage was broken. Consume the value with the flag.
    argv = sys.argv[1:]
    pad = 7.0
    marks = []
    i = 0
    while i < len(argv):
        a = argv[i]
        if a == "--pad" and i + 1 < len(argv):
            pad = float(argv[i + 1]); i += 2; continue
        if a.startswith("--"):
            i += 1; continue
        marks.append(a); i += 1
    if not marks:
        raise SystemExit("usage: excerpt.py 6:51 [16:38 ...] [--pad 7]")

    # raw/ may be flat; [0] on an empty glob is an IndexError, not a fallback
    _dirs = glob.glob(f"{ROOT}/raw/*/")
    src_dir = _dirs[0] if _dirs else f"{ROOT}/raw/"
    ext = {int(os.path.splitext(f)[0]): f for f in os.listdir(src_dir)
           if f.lower().endswith(".mp4") and os.path.splitext(f)[0].isdigit()}
    channels = json.load(open(f"{ROOT}/channels.json")) if os.path.exists(f"{ROOT}/channels.json") else {}
    global _REDACT
    _REDACT = (json.load(open(f"{ROOT}/redact.json"))
               if os.path.exists(f"{ROOT}/redact.json") else [])
    global _LEVELS
    _LEVELS = (json.load(open(f"{ROOT}/levels.json"))
               if os.path.exists(f"{ROOT}/levels.json") else {})
    if _REDACT:
        print(f"  redaction: {len(_REDACT)} range(s) will be substituted")

    rows, t = [], 0.0
    for x in json.load(open(f"{WORK}/pieces.json")):
        d = (x["b"] - x["a"]) / (x.get("speed", 1.0) or 1.0)
        rows.append((t, t + d, x))
        t += d

    tmp = f"{WORK}/excerpt"
    os.makedirs(tmp, exist_ok=True)
    os.makedirs(OUT, exist_ok=True)

    for n, mark in enumerate(marks, 1):
        c = secs(mark)
        lo, hi = max(0, c - pad), min(t, c + pad)
        parts = []
        for k, (a, b, x) in enumerate([r for r in rows if r[1] > lo and r[0] < hi]):
            va = x["a"] + max(0.0, lo - a)
            vb = x["b"] - max(0.0, b - hi)
            if vb - va < 1.5 / FPS:
                continue
            f = f"{tmp}/{n}_{k:03d}.mp4"
            cmd = ["ffmpeg", "-v", "error", "-y"]
            if x.get("vfile"):
                cmd += ["-ss", f"{x.get('vo', 0.0) + max(0.0, lo - a):.4f}", "-i", x["vfile"],
                        "-ss", f"{va:.4f}", "-i", f"{src_dir}{ext[x['clip']]}",
                        "-map", "0:v:0", "-map", "1:a:0"]
                vf = f"fps={FPS},scale={W}:{H},setsar=1"
            else:
                # HONOUR redact.json. Without this a review clip shows the raw
                # footage, so the one tool used to check a fix would display the
                # very PII the fix exists to hide - and it would look approved.
                # Same containment rule as the cutters: the piece must fall
                # wholly inside the redacted range.
                rsrc = f"{src_dir}{ext[x['clip']]}"
                for r in _REDACT:
                    if r.get("clip") == x["clip"] and r["from"] <= x["a"] and x["b"] <= r["to"]:
                        cand = os.path.join(ROOT, r["file"])
                        prox = os.path.splitext(cand)[0] + "_proxy.mp4"
                        if os.path.exists(prox):
                            rsrc = prox
                        elif os.path.exists(cand):
                            rsrc = cand
                        break
                cmd += ["-ss", f"{va:.4f}", "-i", rsrc,
                        "-map", "0:v:0", "-map", "0:a:0"]
                vf = f"fps={FPS},scale={W}:-2,crop={W}:{H},setsar=1"
            cmd += ["-t", f"{vb-va:.4f}", "-vf", vf, "-fps_mode", "cfr",
                    # APPLY levels.json. Folding the channels but not the per-clip
                    # gain means every review clip plays at RAW source balance, not
                    # the film's - so a presenter judging "is this insert too quiet?"
                    # is judging audio the finished video will never contain. The
                    # cutters apply this gain; a preview that does not is lying.
                    "-af", fold(channels, x["clip"])
                           + f",volume={_LEVELS.get(str(x['clip']), 0.0):.2f}dB"
                           + ",aresample=48000:async=1,apad",
                    "-c:v", "libx264", "-crf", "18", "-preset", "veryfast", "-pix_fmt", "yuv420p",
                    "-c:a", "pcm_s16le", "-ar", "48000", "-ac", "2",
                    "-video_track_timescale", str(FPS * 1000), f]
            subprocess.run(cmd, check=True)
            parts.append(f)

        lst = f"{tmp}/list{n}.txt"
        open(lst, "w").write("".join(f"file '{p}'\n" for p in parts))
        dst = f"{OUT}/EXCERPT_{n}.mp4"
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", lst,
                        "-c:v", "copy", "-c:a", "aac", "-b:a", "256k",
                        "-movflags", "+faststart", dst], check=True)
        dur = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration",
                              "-of", "csv=p=0", dst], capture_output=True, text=True).stdout.strip()
        m, s = divmod(lo, 60)
        print(f"  EXCERPT_{n}.mp4   {float(dur):.1f}s   from {int(m)}:{s:05.2f}   ({len(parts)} pieces)")


if __name__ == "__main__":
    main()
