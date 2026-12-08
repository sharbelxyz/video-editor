#!/usr/bin/env python3
"""Put the presenter IN FRONT OF a full-frame scene, matted frame by frame.

The pipeline's normal answer to "show a scene and keep the presenter in it" is the camera
bubble: the scene replaces the picture and a cut of the presenter's face is drawn into a
reserved panel. That is right for a diagram, and wrong when the scene is meant
to be BEHIND the presenter - money falling, a room, weather. A bubble puts the presenter in a box
floating on top of it; what is wanted is the presenter standing in it.

So: matte the presenter out of the real footage, composite the scene behind, and hand the
result back as an ordinary `ANIM:` clip. The cutter then needs `bubbles.json`
to carry an explicit null for that name, because the picture already contains
the presenter's face and a second one would be two of the presenter.

    matte_scene.py <name> <clip> <src_from> <src_to> [--width 1920]

`name` must match a rendered work/anim/<name>.mov (the BACKGROUND) and becomes
work/anim/<name>_matted.mov, which is what broll.json should point at.

WHY THE MATTE IS COMPUTED AT 1080 AND USED AT 4K. u2net is a 320x320 model; its
output carries no more real edge detail at 3840 than at 1920, and running it on
4K frames costs four times as much for an identical matte. The alpha is scaled
back up with a light blur, which is what a matte wants anyway: a hard-edged key
on a soft-focus subject is what makes a composite read as pasted on.
"""
import os
import subprocess
import sys

ROOT = os.environ.get("EDIT_ROOT") or sys.exit("EDIT_ROOT not set")
WORK = f"{ROOT}/work"
FPS = 50
W4, H4 = 3840, 2160


def find_clip(n):
    import glob
    for pat in (f"{ROOT}/raw/*/{n}.*", f"{ROOT}/raw/{n}.*"):
        hits = [h for h in glob.glob(pat) if not h.endswith(".json")]
        if hits:
            return hits[0]
    raise SystemExit(f"clip {n} not found under {ROOT}/raw")


def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    if len(args) < 4:
        raise SystemExit(__doc__)
    name, clip, a, b = args[0], int(args[1]), float(args[2]), float(args[3])
    mw = 1920
    if "--width" in sys.argv:
        mw = int(sys.argv[sys.argv.index("--width") + 1])
    mh = int(round(mw * H4 / W4 / 2)) * 2

    bg = f"{WORK}/anim/{name}.mov"
    if not os.path.exists(bg):
        raise SystemExit(f"background not rendered: {bg}")
    src = find_clip(clip)
    dur = b - a
    n = int(round(dur * FPS))
    print(f"{name}: {n} frames from clip {clip} {a:.2f}-{b:.2f}s")

    fg_dir, mask_dir = f"{WORK}/_matte_fg", f"{WORK}/_matte_a"
    for d in (fg_dir, mask_dir):
        subprocess.run(["rm", "-rf", d]); os.makedirs(d)

    # 1. the foreground plate, at matte resolution
    subprocess.run(["ffmpeg", "-v", "error", "-ss", str(a), "-i", src,
                    "-frames:v", str(n), "-vf", f"scale={mw}:{mh},fps={FPS}",
                    f"{fg_dir}/%05d.png"], check=True)
    got = len(os.listdir(fg_dir))
    if got < n:
        raise SystemExit(f"only {got}/{n} frames extracted; the window runs past the clip")

    # 2. the matte. A SESSION is reused across frames: creating one per frame
    #    reloads a 176 MB model every time and is the whole runtime.
    from rembg import new_session, remove          # noqa: E402
    import numpy as np                             # noqa: E402
    import cv2                                     # noqa: E402
    sess = new_session("u2net_human_seg")
    names = sorted(os.listdir(fg_dir))
    prev = None
    for i, f in enumerate(names):
        img = cv2.imread(f"{fg_dir}/{f}", cv2.IMREAD_COLOR)
        out = remove(cv2.cvtColor(img, cv2.COLOR_BGR2RGB), session=sess,
                     only_mask=True, post_process_mask=True)
        m = np.asarray(out, dtype=np.float32) / 255.0
        # TEMPORAL SMOOTHING. Per-frame segmentation jitters by a pixel or two
        # around the shoulders, and on a static shot that jitter is the single
        # thing that reads as "this was cut out". A light IIR across frames
        # removes it without smearing real movement.
        prev = m if prev is None else prev * 0.55 + m * 0.45
        k = cv2.GaussianBlur(prev, (0, 0), 1.6)
        cv2.imwrite(f"{mask_dir}/{f}", (np.clip(k, 0, 1) * 255).astype(np.uint8))
        if i % 25 == 0:
            print(f"  matte {i}/{len(names)}", flush=True)

    # 3. composite at full resolution: background, then the presenter through the matte
    out = f"{WORK}/anim/{name}_matted.mov"
    subprocess.run([
        "ffmpeg", "-v", "error",
        "-i", bg,
        "-ss", str(a), "-i", src,
        "-framerate", str(FPS), "-i", f"{mask_dir}/%05d.png",
        "-filter_complex",
        f"[0:v]scale={W4}:{H4},fps={FPS},trim=end_frame={n},setpts=PTS-STARTPTS[bg];"
        f"[1:v]scale={W4}:{H4},fps={FPS},trim=end_frame={n},setpts=PTS-STARTPTS[fg];"
        f"[2:v]scale={W4}:{H4},format=gray,fps={FPS},setpts=PTS-STARTPTS[mk];"
        f"[fg][mk]alphamerge[fga];[bg][fga]overlay=0:0:shortest=1,format=yuv420p[v]",
        "-map", "[v]", "-frames:v", str(n),
        "-c:v", "libx264", "-crf", "14", "-preset", "medium",
        "-tune", "film", "-x264-params", "aq-mode=3", "-y", out], check=True)

    got = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0",
                          "-count_packets", "-show_entries", "stream=nb_read_packets",
                          "-of", "csv=p=0", out], capture_output=True, text=True).stdout.strip()
    print(f"  -> {out}  {got} frames ({int(got)/FPS:.2f}s)")
    if int(got) != n:
        raise SystemExit(f"!! expected {n} frames, got {got}")
    for d in (fg_dir, mask_dir):
        subprocess.run(["rm", "-rf", d])


if __name__ == "__main__":
    main()
