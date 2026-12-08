#!/usr/bin/env python3
"""
One-time 540p proxies of every source clip.

Builds are slow because decoding 4K dominates, not encoding. With proxies a
preview of the whole cut renders in a couple of minutes instead of fifteen,
which makes the review loop usable: watch, flag a timestamp, re-cut, watch
again, without waiting on a master each time.

The final master always renders from the originals. Proxies are only ever used
for preview.
"""
import os, subprocess, sys

ROOT = os.environ.get("EDIT_ROOT") or sys.exit(
    "EDIT_ROOT not set. Refusing to guess: a silent default here operates on\n"
    "the WRONG PROJECT, and ~/video-edit/current has never existed.")
if not os.path.isdir(ROOT):
    raise SystemExit(f"EDIT_ROOT not set or missing: {ROOT}")
SRC = next((os.path.join(ROOT, "raw", d) for d in sorted(os.listdir(f"{ROOT}/raw"))
            if os.path.isdir(os.path.join(ROOT, "raw", d))), f"{ROOT}/raw")
OUT = f"{ROOT}/work/proxy"


def main():
    os.makedirs(OUT, exist_ok=True)
    files = sorted((f for f in os.listdir(SRC)
                    if os.path.splitext(f)[0].isdigit()),
                   key=lambda f: int(os.path.splitext(f)[0]))
    for n, f in enumerate(files, 1):
        stem = os.path.splitext(f)[0]
        dst = f"{OUT}/{stem}.mp4"
        if os.path.exists(dst) and os.path.getsize(dst) > 100_000:
            print(f"  {stem} exists")
            continue
        r = subprocess.run([
            "ffmpeg", "-v", "error", "-y", "-i", f"{SRC}/{f}",
            "-vf", "scale=960:-2", "-r", "25",
            "-c:v", "h264_videotoolbox", "-b:v", "3M",
            "-c:a", "pcm_s16le", "-ar", "48000", "-ac", "2",
            dst])
        if r.returncode:
            sys.exit(f"failed on {f}")
        mb = os.path.getsize(dst) / 1e6
        print(f"  {stem}: {mb:.0f} MB  ({n}/{len(files)})", flush=True)
    total = sum(os.path.getsize(f"{OUT}/{x}") for x in os.listdir(OUT)) / 1e9
    print(f"proxies ready, {total:.2f} GB total -> {OUT}")


if __name__ == "__main__":
    main()
