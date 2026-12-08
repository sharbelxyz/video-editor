#!/usr/bin/env python3
"""Blur the tracked string PER FRAME, via a mask, never as a standing box.

    python3 apply_redaction.py <clip> [<clip> ...]

WHY A MASK AND NOT A FILTER CHAIN. One split/crop/blur/overlay pass per run is
O(runs) full-frame passes: at 711 runs it never finishes, and a 43-run graph
already failed to produce a frame in thirty minutes. So the first version
collapsed the runs into a handful of static regions covering the whole clip.

THAT WAS THE WRONG TRADE AND IT SHOWED ON SCREEN. The review note: "wtf are you
blurring? You're over blurring and your blur is on places that aren't the ip,
don't just blur randomly, frame by frame bro." A standing box sits on blank
sidebar for most of a clip and slides off the string the moment the layout
moves. Over-covering is only invisible when it is SMALL and BRIEF; a permanent
grey slab in the corner of a shot is just damage.

A MASK COSTS ONE PASS NO MATTER HOW MANY RECTS. Build a black-and-white video
the same size and rate as the source, white exactly where the track says the
string is on that frame, and composite:

    blur the whole frame once  ->  alphamerge it with the mask  ->  overlay

Two calibration notes, both of which cost real time elsewhere:

  * A PIPED GRAY RAWVIDEO MASK ARRIVES TAGGED LIMITED RANGE, so 255 lands as
    ~235 and the merge never reaches full opacity - the region looks blurred
    and the text under it stays readable. `setrange=full` before the merge
    (lessons 213).
  * THE SOURCE IS 60fps AND THE FILM IS 50. The mask has to be built at the
    SOURCE rate or every rect lands on the wrong frame (lessons 235).
"""
import json
import os
import subprocess
import sys

import numpy as np

E = os.environ["EDIT_ROOT"]
RED = f"{E}/work/redact"
OUT = f"{E}/work/redacted"
MASK_W = 960          # the mask is upscaled to the source; a soft edge is fine


def src_path(clip):
    import glob
    for pat in (f"{E}/raw/clips/{clip}.*", f"{E}/raw/*/{clip}.*", f"{E}/raw/{clip}.*"):
        hits = sorted(glob.glob(pat))
        if hits:
            return hits[0]
    raise SystemExit(f"clip {clip} not found under {E}/raw")


def probe(path):
    r = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0",
                        "-show_entries", "stream=width,height,r_frame_rate,nb_frames",
                        "-of", "csv=p=0", path], capture_output=True, text=True).stdout.strip()
    w, h, rate, nb = (r.split(",") + [""])[:4]
    nu, de = rate.split("/")
    return int(w), int(h), int(nu) / int(de), int(nb) if nb.isdigit() else 0


def apply(clip):
    os.makedirs(OUT, exist_ok=True)
    src = src_path(clip)
    SW, SH, fps, nb = probe(src)
    tp = f"{RED}/track_{clip}.json"
    if not os.path.exists(tp):
        print(f"clip {clip}: no track, nothing to redact")
        return
    d = json.load(open(tp))
    per = {}
    for k, v in d["rects"].items():
        per[int(k)] = [tuple(r) for r in (v if v and isinstance(v[0], list) else [v])]
    if not per:
        print(f"clip {clip}: track is empty, nothing to redact")
        return
    total = nb or d.get("frames") or (max(per) + 1)

    mw = MASK_W
    mh = int(round(SH * mw / SW)) // 2 * 2
    sx, sy = mw / SW, mh / SH

    dst = f"{OUT}/{clip}.mp4"
    graph = (
        "[0:v]split=2[keep][blurme];"
        f"[blurme]boxblur=28:5:28:5,boxblur=28:5:28:5[blurred];"
        f"[1:v]scale={SW}:{SH}:flags=bilinear,setrange=full,format=gray[mask];"
        "[blurred][mask]alphamerge[masked];"
        "[keep][masked]overlay=0:0:format=auto[v]")
    cmd = ["ffmpeg", "-v", "error", "-y", "-i", src,
           "-f", "rawvideo", "-pix_fmt", "gray", "-s", f"{mw}x{mh}",
           "-r", f"{fps:.6f}", "-i", "-",
           "-filter_complex", graph, "-map", "[v]"]
    if subprocess.run(["ffprobe", "-v", "error", "-select_streams", "a",
                       "-show_entries", "stream=index", "-of", "csv=p=0", src],
                      capture_output=True, text=True).stdout.strip():
        cmd += ["-map", "0:a", "-c:a", "copy"]
    cmd += ["-c:v", "libx264", "-preset", "medium", "-crf", "16", "-tune", "film",
            "-frames:v", str(total), dst]

    p = subprocess.Popen(cmd, stdin=subprocess.PIPE)
    blank = np.zeros((mh, mw), np.uint8)
    painted = 0
    PAD = 6                       # mask-space padding, ~24px at source
    for n in range(total):
        rects = per.get(n)
        if not rects:
            p.stdin.write(blank.tobytes())
            continue
        m = np.zeros((mh, mw), np.uint8)
        for x, y, w, h in rects:
            x0 = max(0, int(x * sx) - PAD); y0 = max(0, int(y * sy) - PAD)
            x1 = min(mw, int((x + w) * sx) + PAD); y1 = min(mh, int((y + h) * sy) + PAD)
            if x1 > x0 and y1 > y0:
                m[y0:y1, x0:x1] = 255
        p.stdin.write(m.tobytes())
        painted += 1
    p.stdin.close()
    if p.wait():
        raise SystemExit(f"clip {clip}: ffmpeg failed")
    print(f"clip {clip}: {total} frames, {painted} carry a blur "
          f"({100.0*painted/total:.1f}%), per-frame mask at {mw}x{mh}")


if __name__ == "__main__":
    for c in (int(a) for a in sys.argv[1:]):
        apply(c)
