#!/usr/bin/env python3
"""Prove every graphic is wired as the KIND it was designed to be.

A full-frame component wired as an alpha overlay paints out the presenter's face; a
lower-third component wired as opaque b-roll renders a strip on black with the presenter
deleted from their own video. Both shipped on one video and neither is visible in
the code (lessons 173).

TWO MEASUREMENTS, and the first one has to be right about the palette:

  OPAQUE SCENES   the defect is CONTENT IN ONE BAND - a lower-third strip with
                  an empty frame above it - not darkness. A luma threshold
                  cannot see this channel's own colours: the field IS ink
                  #0E0E10 and the headline tint #60A5FA is luma 118, so a
                  "is it near-black" test failed nine correct scenes
                  (lessons 186). Threshold the MAX CHANNEL and ask WHERE the
                  marks are: a real scene has ink in the upper half too.

  ALPHA ADD-ONS   alphaextract and fail if the clip is ~100% opaque, which is
                  what a full-frame design wired as an overlay looks like.

Sample the MIDDLE of the clip, never frame 1: everything eases in, and a
prompt that types itself has two characters on screen at t=1.0s.

    EDIT_ROOT=... python3 check_wiring.py
"""
import json, os, subprocess, sys
import numpy as np

ROOT = os.environ["EDIT_ROOT"]
ANIM = f"{ROOT}/work/anim"
MARK = 96            # max-channel value that counts as a mark
TOP_MIN = 0.02       # a scene must put at least this share of its marks up top
OPAQUE_MAX = 0.985   # an add-on may not be this opaque


def opaque_names():
    out = set()
    for r in json.load(open(f"{ROOT}/broll.json")):
        if str(r[2]).startswith("ANIM:"):
            out.add(str(r[2])[5:])
    return out


def mid(path):
    d = float(subprocess.run(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration",
         "-of", "csv=p=0", path], capture_output=True, text=True).stdout.strip())
    return d * 0.55


def frame(path, t, alpha=False):
    # alphaextract FIRST, then scale. Putting scale in front drops the alpha
    # plane on its way to yuv, so alphaextract sees nothing and ffmpeg emits
    # zero bytes - which reads as "this file has no alpha channel" when the
    # file is a perfectly good qtrle argb. The check was wrong, not the render.
    vf = ("alphaextract,scale=480:-2" if alpha else "scale=480:-2,format=rgb24")
    r = subprocess.run(
        ["ffmpeg", "-v", "error", "-ss", f"{t:.3f}", "-i", path, "-frames:v", "1",
         "-vf", vf, "-f", "rawvideo",
         "-pix_fmt", "gray" if alpha else "rgb24", "-"],
        capture_output=True).stdout
    ch = 1 if alpha else 3
    h = len(r) // (480 * ch)
    if h == 0:
        return None
    return np.frombuffer(r, np.uint8).reshape(h, 480, ch)


def main():
    op = opaque_names()
    names = sorted(n[:-4] for n in os.listdir(ANIM) if n.endswith(".mov"))
    bad = 0
    for n in names:
        p = f"{ANIM}/{n}.mov"
        t = mid(p)
        if n in op:
            f = frame(p, t)
            if f is None:
                print(f"  {n:<14} NO FRAME"); bad += 1; continue
            marks = f.max(axis=2) > MARK
            h = marks.shape[0]
            top = marks[: int(h * 0.55)].sum() / max(1, marks.sum())
            ok = marks.mean() > 0.004 and top >= TOP_MIN
            print(f"  {n:<14} scene   marks {marks.mean()*100:5.1f}%  "
                  f"upper {top*100:5.1f}%  {'ok' if ok else '*** LOOKS LIKE A BAND ON BLACK ***'}")
            bad += 0 if ok else 1
        else:
            f = frame(p, t, alpha=True)
            if f is None:
                print(f"  {n:<14} NO ALPHA - wired as an add-on but has no alpha channel")
                bad += 1
                continue
            a = f[:, :, 0] / 255.0
            ok = a.mean() < OPAQUE_MAX
            print(f"  {n:<14} add-on  opaque {a.mean()*100:5.1f}%  "
                  f"{'ok' if ok else '*** FULL FRAME, IT WOULD PAINT OUT THE FACE ***'}")
            bad += 0 if ok else 1
    print("\nWIRING OK" if not bad else f"\n{bad} PROBLEM(S)")
    sys.exit(1 if bad else 0)


if __name__ == "__main__":
    main()
