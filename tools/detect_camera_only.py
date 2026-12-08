#!/usr/bin/env python3
"""
Find the stretches INSIDE a screen recording where the picture is just the face.

Screen Studio lets the presenter cut to a full-frame camera shot without
stopping the recording, so a single 3472-wide file alternates between slides and
talking head - one clip measured here switches to a slide for 3.4 seconds and
straight back. Classifying footage by SOURCE RESOLUTION (lessons.md 72) is
therefore per-FILE and cannot see this: it marks the whole clip "screen" and
suppresses captions and overlays across minutes of plain talking head.

That matters for two decisions:

  * captions belong over the presenter and not over a screen share
  * cards, callouts and panels belong over camera, never over a slide that is
    already carrying a graphic (lessons.md 33)

WHAT SEPARATES THEM, measured on this footage rather than guessed:

    feature                  camera        screen capture
    warm  (mean r - b)       +43 .. +72    -16 .. +18
    hedge (longest edge)     0.13 .. 0.33   0.5 .. 1.0

`warm` is the room: a lit face against an olive wall is warm, while a slide is
near-black or a desktop is blue-grey. `hedge` is the longest full-width run of
strong horizontal gradient - UI chrome and slide panels have one, a room does
not. Either alone misfires (a warm-toned slide, a dark camera frame); together
they separated all 12 hand-checked frames with a wide margin.

Dissolves land between the two states, so a single sample is never trusted: the
verdict is median-filtered and runs shorter than MIN_RUN are absorbed into their
neighbour.

    python3 detect_camera_only.py            # report
    python3 detect_camera_only.py --write    # -> camera_spans.json
    python3 detect_camera_only.py --sheet 2  # contact sheet to check by eye

Writes $EDIT_ROOT/camera_spans.json: {"2": [[a, b], ...]} in SOURCE seconds,
listing the spans of each clip whose picture is the presenter. A clip shot on
the camera body is one span covering the whole file.
"""
import json, os, re, subprocess, sys

import numpy as np
try:
    import cv2
except ImportError:
    sys.exit("needs opencv-python-headless in the venv")

ROOT = os.environ.get("EDIT_ROOT") or sys.exit("EDIT_ROOT not set")
WORK = f"{ROOT}/work"
PROXY = f"{WORK}/proxy"

STEP = 0.25        # a 3.4s slide must not be missed
WARM_MIN = 30.0    # camera measured 43+, screen 18-
HEDGE_MAX = 0.40   # camera measured 0.33-, screen 0.5+
MIN_RUN = 1.0      # shorter than this is a dissolve, not a shot
MEDIAN = 3         # samples


def clips():
    """Every clip, with its measured width, from the proxies."""
    out = {}
    for f in sorted(os.listdir(PROXY)):
        m = re.match(r"(\d+)\.mp4$", f)
        if m:
            out[int(m.group(1))] = os.path.join(PROXY, f)
    if not out:
        raise SystemExit(f"no proxies in {PROXY}; run make_proxies.py first")
    return out


def source_width(clip):
    src = next((os.path.join(ROOT, "raw", d) for d in sorted(os.listdir(f"{ROOT}/raw"))
                if os.path.isdir(os.path.join(ROOT, "raw", d))), f"{ROOT}/raw")
    for f in os.listdir(src):
        if re.match(rf"{clip}\.(mp4|MP4)$", f):
            r = subprocess.run(
                ["ffprobe", "-v", "error", "-select_streams", "v:0",
                 "-show_entries", "stream=width", "-of", "csv=p=0",
                 os.path.join(src, f)], capture_output=True, text=True)
            return int(r.stdout.strip() or 0)
    return 0


def duration(path):
    """Length of a clip, with fallbacks, and NEVER a silent zero.

    A proxy left truncated by a killed render has no moov atom, so
    `format=duration` comes back EMPTY and `float(... or 0)` turned that into
    0.0 - which main() then wrote out as the span [0.0, 0.0] for a 13-minute
    camera clip. Nothing errored, and `timeline.py` fails any overlay under 60%
    over camera, so every graphic on the spine would have been refused with a
    placement error that has nothing to do with placement.

    lessons 86 (a duration can come back empty for a file just written) and
    lessons 131 (a measurement pass must assert it measured something).
    """
    for args in (["-show_entries", "format=duration"],
                 ["-select_streams", "v:0", "-show_entries", "stream=duration"]):
        r = subprocess.run(["ffprobe", "-v", "error", *args, "-of", "csv=p=0", path],
                           capture_output=True, text=True)
        v = r.stdout.strip().split(",")[0]
        if v and v != "N/A":
            try:
                if float(v) > 0:
                    return float(v)
            except ValueError:
                pass
    r = subprocess.run(
        ["ffprobe", "-v", "error", "-select_streams", "v:0", "-count_packets",
         "-show_entries", "stream=nb_read_packets,r_frame_rate", "-of", "csv=p=0",
         path], capture_output=True, text=True)
    try:
        fps_raw, packets = r.stdout.strip().split(",")
        num, den = fps_raw.split("/")
        d = int(packets) / (int(num) / int(den))
        if d > 0:
            return d
    except Exception:
        pass
    raise SystemExit(
        f"cannot measure the duration of {path}. It is most likely TRUNCATED "
        f"(a killed render leaves an mp4 with no moov atom). Delete it and "
        f"re-run make_proxies.py; do not let a zero reach camera_spans.json.")


def scan(path):
    """Decode once at STEP and return (t, is_camera) for the whole clip.

    One pass with fps filtering, not one ffmpeg per sample: a 6-minute clip at
    0.25s is 1400 samples and spawning that many processes takes minutes.
    """
    w = 240
    # ASK ffmpeg what it emits; do not compute it. The height was derived as
    # round(w*sh/sw) rounded UP to even, and `scale=240:-1` does not round up:
    # a 960x540 proxy gives 135 rows while the arithmetic said 136, so the very
    # first read came up short, the loop broke immediately, and scan() returned
    # an EMPTY list. Every screen clip then reported 0% camera with no error and
    # a tidy-looking table - captions and overlays would have been suppressed
    # across two clips that are almost entirely full-frame face. lessons.md 90.
    one = subprocess.run(
        ["ffmpeg", "-v", "error", "-i", path, "-frames:v", "1",
         "-vf", f"scale={w}:-1", "-f", "rawvideo", "-pix_fmt", "bgr24", "-"],
        capture_output=True).stdout
    if not one or len(one) % (w * 3):
        raise SystemExit(f"cannot determine frame geometry for {path}")
    h = len(one) // (w * 3)
    frame_bytes = w * h * 3

    p = subprocess.Popen(
        ["ffmpeg", "-v", "error", "-i", path, "-vf", f"fps=1/{STEP},scale={w}:-1",
         "-f", "rawvideo", "-pix_fmt", "bgr24", "-"],
        stdout=subprocess.PIPE)

    out, i = [], 0
    while True:
        buf = p.stdout.read(frame_bytes)
        if len(buf) < frame_bytes:
            break
        im = np.frombuffer(buf, np.uint8).reshape(h, w, 3)
        b = im[:, :, 0].astype(np.float32)
        rr = im[:, :, 2].astype(np.float32)
        gray = cv2.cvtColor(im, cv2.COLOR_BGR2GRAY)
        gy = np.abs(cv2.Sobel(gray, cv2.CV_32F, 0, 1, ksize=3))
        hedge = float((gy > 60).mean(axis=1).max())
        warm = float((rr - b).mean())
        out.append((i * STEP, warm > WARM_MIN and hedge < HEDGE_MAX))
        i += 1
    p.stdout.close()
    p.wait()
    # A scan that measured nothing must not be reported as "0% camera". That is
    # a config reader silently disabling its own rule (lessons.md 90) and it is
    # exactly how the geometry bug above stayed invisible.
    expect = max(1, int(duration(path) / STEP) - 2)
    if len(out) < expect * 0.5:
        raise SystemExit(
            f"scan of {os.path.basename(path)} produced {len(out)} samples, "
            f"expected about {expect}. Refusing to report camera spans from a "
            f"scan that did not run.")
    return out


def smooth(samples):
    """Median filter, then absorb runs shorter than MIN_RUN."""
    v = np.array([1 if c else 0 for _, c in samples])
    if len(v) >= MEDIAN:
        k = MEDIAN // 2
        pad = np.pad(v, k, mode="edge")
        v = np.array([np.median(pad[i:i + MEDIAN]) for i in range(len(v))]).astype(int)

    runs, start = [], 0
    for i in range(1, len(v) + 1):
        if i == len(v) or v[i] != v[start]:
            runs.append([start, i, int(v[start])])
            start = i
    changed = True
    while changed and len(runs) > 1:
        changed = False
        for i, (a, b, s) in enumerate(runs):
            if (b - a) * STEP < MIN_RUN:
                # absorb into the longer neighbour
                left = runs[i - 1] if i > 0 else None
                right = runs[i + 1] if i + 1 < len(runs) else None
                tgt = left if (right is None or
                               (left is not None and (left[1] - left[0]) >= (right[1] - right[0]))) else right
                if tgt is None:
                    continue
                tgt[0], tgt[1] = min(tgt[0], a), max(tgt[1], b)
                runs.pop(i)
                changed = True
                break

    # Coalesce. Absorbing a short run leaves its two neighbours adjacent and in
    # the same state, which would otherwise be reported as two spans meeting at
    # a point ("32.8-45.0, 45.0-56.5") and read as a cut that is not there.
    merged = [runs[0]]
    for a, b, s in runs[1:]:
        if s == merged[-1][2] and a <= merged[-1][1]:
            merged[-1][1] = max(merged[-1][1], b)
        else:
            merged.append([a, b, s])
    return merged


def main():
    write = "--write" in sys.argv
    spans, report = {}, []
    for c, path in sorted(clips().items()):
        dur = duration(path)
        # DO NOT CLASSIFY BY WIDTH.
        #
        # This used to be `w >= 3840 -> the whole file is camera`, on the
        # reasoning that a camera body shoots 3840 and Screen Studio captures
        # come out narrower (3472, 3836). That is a property of one shoot, not
        # of the world: this video carries a screen recording exported at
        # EXACTLY 3840, which the rule declared 100% camera - so overlays and
        # captions would have been allowed over a screen share, and
        # derive_punch would have zoomed it (lessons 158's standing rule:
        # NEVER punch a screen recording).
        #
        # The measured features (`warm`, `hedge`) already answer the question
        # for every clip, so ask them for every clip and keep the width only as
        # a PRIOR that is printed, never as the verdict. lessons 25 ("nothing in
        # the engine may name a clip number" - a resolution is the same kind of
        # constant), 120 and 158.
        samples = scan(path)
        runs = smooth(samples)
        keep = []
        for a, b, st in runs:
            if st:
                keep.append([round(a * STEP, 2), round(min(b * STEP, dur), 2)])
        tot = sum(b - a for a, b in keep)
        # A clip that measures camera essentially throughout IS a camera take:
        # collapse it to one whole-file span so a stray sub-threshold sample in
        # the middle of a 13-minute talking head cannot punch a hole in it.
        if dur and tot >= 0.95 * dur:
            keep = [[0.0, round(dur, 2)]]
            tot = dur
        spans[str(c)] = keep
        kind = "camera clip" if (dur and tot >= 0.95 * dur) else "screen clip"
        report.append((c, kind, dur, tot, len(keep)))

    print(f"{'clip':>5}  {'kind':<12} {'dur':>8} {'camera':>8} {'%':>5}  spans")
    for c, kind, dur, tot, n in report:
        print(f"{c:5}  {kind:<12} {dur:8.1f} {tot:8.1f} {100*tot/dur if dur else 0:5.1f}  {n}")

    for c in sorted(spans, key=int):
        if len(spans[c]) > 1 or (spans[c] and spans[c][0][0] > 0):
            pretty = ", ".join(f"{a:.1f}-{b:.1f}" for a, b in spans[c][:14])
            more = "" if len(spans[c]) <= 14 else f" (+{len(spans[c])-14} more)"
            print(f"  clip {c}: {pretty}{more}")

    if write:
        p = f"{ROOT}/camera_spans.json"
        json.dump(spans, open(p, "w"), indent=1)
        print(f"\n-> {p}")
    else:
        print("\n(dry run; --write to save)")


if __name__ == "__main__":
    main()
