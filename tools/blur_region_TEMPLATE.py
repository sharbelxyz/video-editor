#!/usr/bin/env python3
"""
TEMPLATE - copy into the project and edit the four constants below.
The tracking logic is reusable; the clip, time range and rectangles are not.

Template: redact a moving region of a screen recording (ORB-tracked).

The Screen Studio zoom moves and scales the dashboard, so a fixed blur box
would slide off the text. Instead we lock onto the dashboard itself: ORB
features are matched back to a reference frame every frame, which gives a
similarity transform, and the redaction rectangle is carried through it.

The camera bubble is a Screen Studio overlay fixed in output space, so it is
composited back on top afterwards through a squircle mask and stays sharp.
"""
import cv2, numpy as np, subprocess, sys, os

SRC = (os.environ["EDIT_ROOT"] + "/raw/"
       "How To Build a PREMIUM Hermes Agent Mission Control Dashboard/10.mp4")
OUT = os.environ["EDIT_ROOT"] + "/work/blur/redacted.mov"

START, END = 95.5, 119.8          # seconds in clip 10
REF_T = 99.0                       # reference frame for tracking

Q = 4                              # tracking works at 1/4 res
# Redaction rect in reference quarter-res coords: the client card grid.
# Header, KPI row, sidebar and page title stay sharp on purpose.
CARDS = (172, 196, 800, 492)       # x1, y1, x2, y2
STATUS = (56, 470, 168, 486)       # browser status bar showing the app URL
RECTS = (CARDS, STATUS)

# Camera bubble in quarter-res output coords (fixed, does not track).
BUBBLE = (590, 270, 812, 517)
BUBBLE_R = 56                      # corner radius, quarter-res


def squircle_mask(shape_hw, rect, radius, feather=6):
    m = np.zeros(shape_hw, np.uint8)
    x1, y1, x2, y2 = rect
    cv2.rectangle(m, (x1 + radius, y1), (x2 - radius, y2), 255, -1)
    cv2.rectangle(m, (x1, y1 + radius), (x2, y2 - radius), 255, -1)
    for cx, cy in ((x1 + radius, y1 + radius), (x2 - radius, y1 + radius),
                   (x1 + radius, y2 - radius), (x2 - radius, y2 - radius)):
        cv2.circle(m, (cx, cy), radius, 255, -1)
    if feather:
        m = cv2.GaussianBlur(m, (feather * 2 + 1, feather * 2 + 1), 0)
    return m


def main():
    cap = cv2.VideoCapture(SRC)
    fps = cap.get(cv2.CAP_PROP_FPS)
    W = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH))
    H = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))

    cap.set(cv2.CAP_PROP_POS_MSEC, REF_T * 1000)
    ok, ref_full = cap.read()
    if not ok:
        sys.exit("cannot read reference frame")
    ref = cv2.cvtColor(cv2.resize(ref_full, (W // Q, H // Q)), cv2.COLOR_BGR2GRAY)

    orb = cv2.ORB_create(nfeatures=2500, fastThreshold=7)
    kp_r, des_r = orb.detectAndCompute(ref, None)
    matcher = cv2.BFMatcher(cv2.NORM_HAMMING, crossCheck=True)
    print(f"reference keypoints: {len(kp_r)}")

    # full-res bubble mask, built once
    bx1, by1, bx2, by2 = [v * Q for v in BUBBLE]
    bmask = squircle_mask((H, W), (bx1, by1, bx2, by2), BUBBLE_R * Q, feather=10)
    bmask3 = cv2.merge([bmask] * 3).astype(np.float32) / 255.0

    ff = subprocess.Popen([
        "ffmpeg", "-v", "error", "-y",
        "-f", "rawvideo", "-pix_fmt", "bgr24", "-s", f"{W}x{H}", "-r", str(fps),
        "-i", "-", "-an", "-c:v", "prores_ks", "-profile:v", "1", OUT,
    ], stdin=subprocess.PIPE)

    cap.set(cv2.CAP_PROP_POS_MSEC, START * 1000)
    n_total = int((END - START) * fps)
    last_M = np.array([[1, 0, 0], [0, 1, 0]], np.float32)
    tracked = 0

    for i in range(n_total):
        ok, frame = cap.read()
        if not ok:
            break
        small = cv2.cvtColor(cv2.resize(frame, (W // Q, H // Q)), cv2.COLOR_BGR2GRAY)

        M = None
        kp_f, des_f = orb.detectAndCompute(small, None)
        if des_f is not None and des_r is not None and len(kp_f) > 30:
            matches = matcher.match(des_r, des_f)
            if len(matches) >= 25:
                matches = sorted(matches, key=lambda m: m.distance)[:400]
                src = np.float32([kp_r[m.queryIdx].pt for m in matches]).reshape(-1, 1, 2)
                dst = np.float32([kp_f[m.trainIdx].pt for m in matches]).reshape(-1, 1, 2)
                est, inl = cv2.estimateAffinePartial2D(
                    src, dst, method=cv2.RANSAC, ransacReprojThreshold=3.0)
                if est is not None and inl is not None and int(inl.sum()) >= 18:
                    scale = np.hypot(est[0, 0], est[0, 1])
                    if 0.25 < scale < 6.0:
                        M = est.astype(np.float32)
                        tracked += 1

        if M is None:
            M = last_M
        else:
            last_M = 0.5 * M + 0.5 * last_M if i else M   # light temporal smoothing

        # carry each rect through the transform, then take its bounding box
        out = frame.copy()
        painted = False
        for x1, y1, x2, y2 in RECTS:
            pts = np.float32([[x1, y1], [x2, y1], [x2, y2], [x1, y2]]).reshape(-1, 1, 2)
            warped = cv2.transform(pts, last_M).reshape(-1, 2) * Q
            rx1 = max(0, int(warped[:, 0].min()) - 6)
            ry1 = max(0, int(warped[:, 1].min()) - 6)
            rx2 = min(W, int(warped[:, 0].max()) + 6)
            ry2 = min(H, int(warped[:, 1].max()) + 6)
            if rx2 - rx1 < 20 or ry2 - ry1 < 12:
                continue
            roi = out[ry1:ry2, rx1:rx2]
            small_roi = cv2.resize(roi, (max(3, roi.shape[1] // 26),
                                         max(3, roi.shape[0] // 26)),
                                   interpolation=cv2.INTER_AREA)
            blurred = cv2.resize(small_roi, (roi.shape[1], roi.shape[0]),
                                 interpolation=cv2.INTER_LINEAR)
            blurred = cv2.GaussianBlur(blurred, (31, 31), 0)
            out[ry1:ry2, rx1:rx2] = blurred
            painted = True

        if painted:
            # bubble goes back on top, sharp
            out = (out.astype(np.float32) * (1 - bmask3)
                   + frame.astype(np.float32) * bmask3).astype(np.uint8)

        ff.stdin.write(out.tobytes())
        if i % 120 == 0:
            print(f"  frame {i}/{n_total}  tracked={tracked}", flush=True)

    ff.stdin.close()
    ff.wait()
    cap.release()
    print(f"done. {tracked}/{n_total} frames tracked -> {OUT}")


if __name__ == "__main__":
    main()
