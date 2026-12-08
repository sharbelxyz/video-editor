#!/usr/bin/env python3
"""Cut the presenter OUT of a delivered picture, as an alpha layer.

    matte_fg.py <base.mp4> <t0> <dur> <out.mkv>   (grey mask, FFV1)

Used for graphics that sit BEHIND the presenter (the reference's signature move). The
graphic is composited over the picture as usual, then this layer - their own
pixels, at the same moment, with a matte - goes back on top.

WHY FROM THE DELIVERED PICTURE AND NOT THE SOURCE CLIP. A span can cross cuts
(lessons 269: matte_scene.py cannot matte a shot the cut split). Matting the
base the film is assembled from means the cut-out is the film, frame for frame,
whatever the piece table did underneath it.

Model: u2net_human_seg through ONNX Runtime's CoreML provider (~1s/frame on a
loaded machine vs ~4s on CPU). BiRefNet looked identical on the presenter's hair and
glasses and cost 30-200s a frame. Light temporal IIR + 1.5px feather: a
hard-edged key on a soft-focus subject reads as pasted on (matte_scene.py).
"""
import os, subprocess, sys, json
import numpy as np, cv2

base, t0, dur, out = sys.argv[1], float(sys.argv[2]), float(sys.argv[3]), sys.argv[4]
pr = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries",
                     "stream=width,height,r_frame_rate", "-of", "json", base], capture_output=True, text=True)
st = json.loads(pr.stdout)["streams"][0]
W, H = st["width"], st["height"]
num, den = map(int, st["r_frame_rate"].split("/")); fps = num / den
n = int(round(dur * fps))

import onnxruntime as ort
from rembg import new_session
from PIL import Image
sess = new_session("u2net_human_seg")
model = os.path.expanduser("~/.rembg/models/u2net_human_seg/u2net_human_seg.onnx")
sess.inner_session = ort.InferenceSession(model, providers=["CoreMLExecutionProvider", "CPUExecutionProvider"])

rd = subprocess.Popen(["ffmpeg", "-v", "error", "-ss", f"{t0:.4f}", "-i", base, "-frames:v", str(n),
                       "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], stdout=subprocess.PIPE)
# THE MASK ONLY, lossless grey (FFV1). Writing the presenter's pixels as RGBA qtrle cost
# ~14MB a frame at 3840: three 4K cut-outs took 9.4GB and the master stopped on
# a full disk. The colour is the base's own frame at the same moment, so
# finish.py lifts it from the base and alphamerges it with this mask.
wr = subprocess.Popen(["ffmpeg", "-v", "error", "-f", "rawvideo", "-pix_fmt", "gray", "-s", f"{W}x{H}",
                       "-r", f"{num}/{den}", "-i", "-", "-c:v", "ffv1", "-level", "3", "-y", out], stdin=subprocess.PIPE)
def _dark_mass(rgb, m):
    """Near-black regions that reach the BACKGROUND around the presenter: the chair.

    Dark pixels enclosed by the presenter's body (the neckline shadow, sweater folds) are
    their own, and punching them out shows the graphic THROUGH the presenter's chest. So a
    dark component counts only if it touches what the model already calls
    background.
    """
    h, w = rgb.shape[:2]
    k = w / 1920
    mx = cv2.GaussianBlur(rgb.max(axis=2).astype(np.float32), (0, 0), 2 * k)
    d = np.clip((50 - mx) / 8, 0, 1)
    d[: int(h * 0.40)] = 0                  # never the head: hair, glasses
    d[int(h * 0.78):] = 0                   # nor the presenter's sleeves at the bottom edge
    r = max(3, int(9 * k)) | 1
    d = cv2.morphologyEx(d, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (r, r)))
    db = (d > 0.5).astype(np.uint8)
    if not db.any():
        return d * 0
    n, lab = cv2.connectedComponents(db, connectivity=8)
    outside = cv2.dilate((m < 0.3).astype(np.uint8), np.ones((r, r), np.uint8)) > 0
    keep = np.zeros(n, bool)
    keep[np.unique(lab[outside & (db > 0)])] = True
    keep[0] = False
    d = d * keep[lab]
    return cv2.GaussianBlur(d, (0, 0), 3 * k)


prev = None
last_rgb = last_m = None
mw = min(W, 1920)
for i in range(n):
    buf = rd.stdout.read(W * H * 3)
    if len(buf) < W * H * 3:
        raise SystemExit(f"only {i}/{n} frames read from {base}")
    rgb = np.frombuffer(buf, np.uint8).reshape(H, W, 3)
    # the camera is 25p inside a 50p film, so every other frame repeats: reuse
    # its mask instead of running the model again (halves the matte time)
    if i and last_rgb is not None and np.abs(rgb[::8, ::8].astype(np.int16) - last_rgb[::8, ::8]).mean() < 0.6:
        m = last_m
    else:
        small = cv2.resize(rgb, (mw, int(mw * H / W))) if W > mw else rgb
        m = np.asarray(sess.predict(Image.fromarray(small))[0].convert("L"), np.float32) / 255
        m = cv2.resize(m, (W, H))
    last_rgb, last_m = rgb, m
    # KEEP THE CONFIDENT PERSON, DROP THE MAYBE. u2net_human_seg scores the presenter's
    # body at 0.95+ and the black chair back behind the presenter's shoulders at 0.15-0.8,
    # frame to frame; laid over a behind-the presenter graphic that half-chair flickered
    # in front of the cards ("my chair should not be included as a mask").
    # A ramp from 0.72 to 0.92 removes the chair and keeps hands and hair,
    # and the IIR + feather below still soften the edge.
    m = np.clip((m - 0.72) / 0.20, 0, 1)
    m = m * m * (3 - 2 * m)
    # ...and the model is sometimes CONFIDENT about the chair, so confidence
    # alone cannot drop it. The chair is near-black (max channel ~41) where the presenter's
    # sweater's darkest 5% is 53 and the presenter's beard 51: remove large near-black
    # regions below eye height. The opening keeps thin dark details (beard
    # shadow, sweater folds); only a solid dark mass is cut.
    m = m * (1 - _dark_mass(rgb, m))
    prev = m if prev is None else prev * 0.45 + m * 0.55
    k = cv2.GaussianBlur(prev, (0, 0), max(1.0, 1.5 * W / 1920))
    a = (np.clip(k, 0, 1) * 255).astype(np.uint8)
    wr.stdin.write(a.tobytes())
    if i % 50 == 0:
        print(f"  matte {i}/{n}", flush=True)
wr.stdin.close(); wr.wait(); rd.wait()
print(f"-> {out} {n} frames")
