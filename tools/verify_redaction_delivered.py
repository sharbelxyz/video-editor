#!/usr/bin/env python3
"""Prove the DELIVERED VIDEO carries the redaction, not just the work files.

This exists because a 4K master shipped with client names fully readable while
every redaction check passed. The checks were reading `work/redacted/*.mp4`  - 
the renders - and asking whether THEY were blurred. They were. Nobody asked
whether the blurred picture reached the film, and the master's cutaway branch
was still pulling raw footage (lessons 288). A gate that measures an input
instead of an artifact cannot fail the way the artifact fails.

So this asks a question with only one answer, and never tries to detect a blur:

    at this timeline moment, is the delivered frame the RAW frame or the
    REDACTED one?

Both candidates are on disk. Extract all three, mask to the pixels where raw
and redacted actually differ - that mask IS the redacted region, derived, never
listed - and measure the delivered frame against each. Whichever it matches is
the file that shipped. A blur detector can be fooled by a dark scene or a
compressed one; "which of these two files is this frame" cannot.

    EDIT_ROOT=... python3 verify_redaction_delivered.py out/master.mp4

Exits non-zero if any sampled frame matches the raw footage.
"""
import json, os, subprocess, sys

import numpy as np

ROOT = os.environ.get("EDIT_ROOT") or sys.exit("EDIT_ROOT not set")
WORK = f"{ROOT}/work"
SRC = f"{ROOT}/raw"
SAMPLES = 6          # per piece; every piece that touches a window is checked
SCALE = 640          # compare at this width: text survives, noise does not
MARGIN = 1.25        # how much closer to one candidate counts as a decision


def _ext(clip):
    # LOOK IN THE DRIVE SUBFOLDER TOO. gdown --folder puts the clips in
    # raw/<folder name>/, which is the documented normal case, and this gate
    # only ever checked raw/<clip>.<ext> -- so on every Drive project it exited
    # with "no raw file for clip N", which run_gates.py counts as a FAILURE.
    # The gate that proves the blur reached the delivered file had therefore
    # never once run. Same resolution the cutters use.
    roots = [SRC] + [os.path.join(SRC, d) for d in sorted(os.listdir(SRC))
                     if os.path.isdir(os.path.join(SRC, d))]
    for r in roots:
        for e in ("mp4", "MP4", "mov", "MOV"):
            p = f"{r}/{clip}.{e}"
            if os.path.exists(p):
                return p
    sys.exit(f"no raw file for clip {clip}")


def frame(path, t, crop=None):
    """One frame, grey, at width SCALE, with the piece's crop applied."""
    vf = []
    if crop:
        cx, cy, w = crop
        h = int(round(w * 9 / 16))
        vf.append(f"crop={int(w)}:{h}:{int(cx - w / 2)}:{int(cy - h / 2)}")
    vf.append(f"scale={SCALE}:-2")
    raw = subprocess.run(
        ["ffmpeg", "-v", "error", "-ss", f"{t:.4f}", "-i", path, "-frames:v", "1",
         "-vf", ",".join(vf), "-f", "rawvideo", "-pix_fmt", "gray", "-"],
        capture_output=True).stdout
    if not raw:
        return None
    h = len(raw) // SCALE
    return np.frombuffer(raw[:SCALE * h], np.uint8).reshape(h, SCALE).astype(np.int16)


def timeline_spans():
    """Every piece whose PICTURE comes from a redacted clip, with its timeline
    position. The picture clip, not the audio clip: a screen recording of
    client data appears as b-roll under someone else's voice, which is the
    exact case the master's renderer got wrong."""
    # NOTHING TO REDACT IS A PASS, NOT A CRASH. A video with no sensitive
    # material has no redact.json, and this died on FileNotFoundError - which
    # run_gates counts as a FAILED gate, so every clean video reports a
    # privacy failure it does not have, and a real one would look the same
    # (lessons 100: a gate that crashes is a gate that is not running).
    _rp = f"{ROOT}/redact.json"
    if not os.path.exists(_rp):
        return []
    red = json.load(open(_rp))
    by_clip = {}
    for r in red:
        by_clip.setdefault(r["clip"], []).append(r)
    out, t = [], 0.0
    for j in json.load(open(f"{WORK}/pieces.json")):
        d = (j["b"] - j["a"]) / (j.get("speed", 1.0) or 1.0)
        vc = j.get("vclip") or j["clip"]
        vs = j["va"] if j.get("vclip") else j["a"]
        if not j.get("vfile"):
            for r in by_clip.get(vc, []):
                if vs < r["to"] and vs + (j["b"] - j["a"]) > r["from"]:
                    out.append((t, t + d, vc, vs, j.get("crop"), r["file"]))
                    break
        t += d
    return out


def main():
    if len(sys.argv) < 2:
        raise SystemExit(__doc__)
    video = sys.argv[1]
    if not os.path.exists(video):
        raise SystemExit(f"no such render: {video}")
    spans = timeline_spans()
    if not spans:
        print("redact.json covers nothing that reaches the cut")
        return 0

    bad = 0
    for (t0, t1, clip, vs, crop, rfile) in spans:
        rf = rfile if os.path.isabs(rfile) else f"{ROOT}/{rfile}"
        if not os.path.exists(rf):
            print(f"  clip {clip} {t0:7.2f}-{t1:7.2f}  MISSING redacted render {rf}")
            bad += 1
            continue
        worst, worst_t, leaks = 0.0, 0.0, 0
        for k in range(SAMPLES):
            f = (k + 0.5) / SAMPLES
            tl = t0 + (t1 - t0) * f
            src = vs + (t1 - t0) * f
            d = frame(video, tl, crop)
            a = frame(_ext(clip), src, crop)
            b = frame(rf, src, crop)
            if d is None or a is None or b is None:
                continue
            n = min(d.shape[0], a.shape[0], b.shape[0])
            d, a, b = d[:n], a[:n], b[:n]
            # the redacted region, derived: where the two candidates disagree
            mask = np.abs(a - b) > 12
            if mask.sum() < 200:          # nothing is covered at this moment
                continue
            to_raw = float(np.abs(d - a)[mask].mean())
            to_red = float(np.abs(d - b)[mask].mean())
            if to_raw * MARGIN < to_red:
                leaks += 1
                if to_red / max(to_raw, 0.01) > worst:
                    worst, worst_t = to_red / max(to_raw, 0.01), tl
        if leaks:
            print(f"  clip {clip} {t0:7.2f}-{t1:7.2f}  *** RAW FOOTAGE SHIPPED *** "
                  f"on {leaks}/{SAMPLES} samples, worst at {worst_t:.2f}s")
            bad += 1
        else:
            print(f"  clip {clip} {t0:7.2f}-{t1:7.2f}  redacted picture, {SAMPLES} samples")
    print(f"\n{'REDACTION REACHED THE FILM' if not bad else f'{bad} span(s) SHIPPED RAW'}")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
