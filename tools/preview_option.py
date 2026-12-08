#!/usr/bin/env python3
"""Composite a design option against the REAL camera at its real timeline moment.

    preview_option.py <anim.mov> <timeline_start_s> <out.mp4>

Showing someone a bare composition asks them to imagine it in context, and they
will imagine it wrong - the right of frame is the camera bubble, and half of a
design decision is how it sits against a face. Rebuilding the whole preview per
option costs minutes each; this does the same compositing preview.py does, on
one animation, in seconds. It is how three rounds of "which of these three" got
answered honestly.

Rebuilding the whole preview for each option is minutes per option. This does
the same compositing preview.py does - same bubble geometry, same fractions  - 
directly onto one animation, so a design can be judged in context in seconds.

    preview_option.py <anim.mov> <timeline_start_s> <out.mp4>
"""
import json, os, subprocess, sys

# derive the tools directory from this file rather than from a fixed
# install path: the skill works whatever the user names the folder
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
ROOT = os.environ.get("EDIT_ROOT") or sys.exit("EDIT_ROOT not set")
import preview as P                      # reuses _bubble_filter + DEFAULT_BUBBLE

anim, t0, out = sys.argv[1], float(sys.argv[2]), sys.argv[3]

# which source clip is the camera at that timeline moment?
pieces = json.load(open(f"{ROOT}/work/pieces.json"))
t, cam_clip, cam_src = 0.0, None, 0.0
for p in pieces:
    d = (p["b"] - p["a"]) / (p.get("speed", 1.0) or 1.0)
    if t <= t0 < t + d and not p.get("vfile"):
        cam_clip, cam_src = p["clip"], p["a"] + (t0 - t)
        break
    if t <= t0 < t + d:
        cam_clip, cam_src = p["clip"], p["a"] + (t0 - t)
        break
    t += d
if cam_clip is None:
    raise SystemExit(f"no piece at {t0}s")

dur = float(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration",
                            "-of", "csv=p=0", anim], capture_output=True, text=True).stdout.strip())
vf = P._bubble_filter(f"fps={P.FPS},scale={P.W}:{P.H},setsar=1", None)
subprocess.run([
    "ffmpeg", "-v", "error", "-y",
    "-i", anim,
    "-ss", f"{cam_src:.3f}", "-i", f"{ROOT}/work/proxy/{cam_clip}.mp4",
    "-t", f"{dur:.3f}", "-filter_complex", vf,
    "-map", "[v]", "-map", "1:a:0",
    "-c:v", "libx264", "-crf", "18", "-preset", "fast",
    "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", out], check=True)
print(f"  {os.path.basename(out):<26} camera from clip {cam_clip} @ {cam_src:.1f}s")
