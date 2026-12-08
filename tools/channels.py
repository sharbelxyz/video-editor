#!/usr/bin/env python3
"""
Detect which clips recorded the mic to a single channel, and cache the answer.

Cameras do this silently and it ruins the master by playing hard left or right.
It was hardcoded per video once; that is exactly the kind of assumption that
breaks on the next shoot, so it is measured now.
"""
import json, os, re, subprocess, sys

ROOT = os.environ.get("EDIT_ROOT") or sys.exit("EDIT_ROOT not set")
SRC = next((os.path.join(ROOT, "raw", d) for d in sorted(os.listdir(f"{ROOT}/raw"))
            if os.path.isdir(os.path.join(ROOT, "raw", d))), f"{ROOT}/raw")


def nchannels(path):
    """How many audio channels the stream actually HAS.

    Without this, a MONO source is measured by probing c0 and c1, and c1 simply
    does not exist - ffmpeg returns silence for it rather than erroring, so the
    clip is labelled "left" and the label is a fiction. It happens to produce
    the correct fold today (`c0=c0|c1=c0` duplicates the only channel), which is
    exactly what makes it dangerous: the value is wrong and the output is right,
    so nothing surfaces it until someone edits _fold. Screen Studio records
    mono, so this is not hypothetical. See lessons.md 6 and 87.
    """
    r = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "a:0",
                        "-show_entries", "stream=channels", "-of", "csv=p=0", path],
                       capture_output=True, text=True)
    try:
        return int(r.stdout.strip().split(",")[0])
    except (ValueError, IndexError):
        return 0


def mean_db(path, ch):
    r = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-i", path, "-t", "20",
                        "-af", f"pan=mono|c0=c{ch},volumedetect", "-f", "null", "-"],
                       capture_output=True, text=True).stderr
    m = re.search(r"mean_volume: (-?[\d.]+)", r)
    return float(m.group(1)) if m else 0.0


def main():
    out = {}
    for f in sorted(os.listdir(SRC)):
        stem = os.path.splitext(f)[0]
        if not stem.isdigit():
            continue
        p = os.path.join(SRC, f)
        nch = nchannels(p)
        if nch == 1:
            # Not a side at all. Say so, rather than letting the c1 probe come
            # back as silence and calling a mono file "left".
            side = "mono"
            l = mean_db(p, 0)
            print(f"  clip {stem:>2}: M {l:7.1f}            -> {side}")
        else:
            l, r = mean_db(p, 0), mean_db(p, 1)
            if l - r < -25:
                side = "right"
            elif r - l < -25:
                side = "left"
            else:
                side = "both"
            print(f"  clip {stem:>2}: L {l:7.1f}  R {r:7.1f}   -> {side}")
        out[stem] = side
    json.dump(out, open(f"{ROOT}/channels.json", "w"), indent=1)
    single = [k for k, v in out.items() if v not in ("both", "mono")]
    print(f"\nwrote {ROOT}/channels.json"
          + (f"\n{len(single)} clip(s) need folding: {', '.join(sorted(single, key=int))}"
             if single else "\nall clips are already centred"))


if __name__ == "__main__":
    main()
