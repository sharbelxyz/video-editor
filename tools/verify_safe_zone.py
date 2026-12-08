#!/usr/bin/env python3
"""Prove no full-frame scene draws into the camera bubble's no-draw zone.

Every opaque b-roll scene shares the frame with the live camera, which is
composited at DEFAULT_BUBBLE (2784, 298, 884, 1564) unless bubbles.json says
otherwise. Scene components are supposed to keep content left of SAFE_X = 2560,
but that is a convention held up by whoever wrote the component, and a headline
one word too long silently ends up behind the presenter's face.

This measures it. Content is BRIGHT - but NOT in luma. The brand's lit red
(#60A5FA) is luma 118, BELOW any threshold that clears the background's hottest
blob, so a luma test is blind to exactly the colour headlines are set in. This
first shipped reporting "clear of the bubble" for a headline that plainly
crossed it. Threshold the MAX CHANNEL instead: red text is 255 there, white is
250, and the background's hottest red blob reaches only ~74.

"Bright" alone assumes the ground is DARK, and it is not always: a scene on a
light ground (the vacation prints on warm paper, the hook on off-white) has
every background pixel above any absolute threshold, so the gate reported the
whole right-hand column as content and failed a scene whose real content stops
at x=2720. Content is what DIFFERS FROM THE SCENE'S OWN GROUND, so the ground is
measured per frame as the modal max-channel value of the frame's outer margin;
on a light ground content is
anything further than GROUND_MARGIN from it, in either direction, and on a dark
ground the original calibrated threshold is used unchanged, so no scene this
gate has already cleared can start failing for a new reason. A white card on
near-white paper (a deviation of 16) is correctly not content: it is not
readable either, and what this gate protects is readable material.

    python3 verify_safe_zone.py            # every scene in broll.json
    python3 verify_safe_zone.py compound   # just these

Exits non-zero if any scene paints inside the bubble rect.
"""
import json, os, subprocess, sys

import numpy as np
try:
    import cv2
except ImportError:
    sys.exit("needs opencv-python-headless in the venv")

ROOT = os.environ.get("EDIT_ROOT") or sys.exit("EDIT_ROOT not set")
ANIM = f"{ROOT}/work/anim"
DEFAULT_BUBBLE = (2784, 298, 884, 1564)
CHAN = 150          # max(R,G,B); background peaks near 74, type is 250+
# Distance from the scene's own ground at which a pixel counts as drawn. Above
# the dark ground's hottest blob (deviation 70) and far below type (219+ on
# paper, 246+ on ink).
GROUND_MARGIN = 110
PAD = 8             # ignore a stray antialiased pixel on the boundary
SAMPLES = 14


def bubble_for(name):
    """The rect, and whether this scene is EXPECTED to paint behind it.

    A shot with a bubbles.json entry is a real screen capture whose own recorded
    camera bubble sits in that rect - the live bubble is drawn there precisely
    to COVER it (lessons.md 40). Content behind the bubble is the whole point,
    so those are exempt. Only DESIGNED scenes, which own their whole canvas,
    must keep clear.
    """
    p = f"{ROOT}/bubbles.json"
    if os.path.exists(p):
        data = json.load(open(p))
        # AN EXPLICIT NULL MEANS NO BUBBLE IS COMPOSITED AT ALL, and it has to
        # be tested before the rect. This mirrors render_pieces.bubble_rect,
        # which returns "none" for it: a scene deliberately built without a
        # live cut of the presenter (a centred montage, or footage that already
        # contains the presenter's face) has nothing that could hide behind a bubble, so
        # reserving the column is meaningless. Reading null as "absent" made
        # the gate demand a third of the frame stay empty on a scene that draws
        # no bubble - the presenter's own "leaving a lot of dark screen" note,
        # arriving as a false failure instead.
        if name in data and not data[name]:
            return None, True
        r = data.get(name)
        if r:
            return tuple(r), True
    return DEFAULT_BUBBLE, False


def draws_a_bubble(name):
    """Does a live camera bubble actually get composited over this scene?

    The no-draw zone exists because the cutters cut a circular piece of the LIVE
    CAMERA into it. They can only do that where the underlying piece IS camera:
    a scene that replaces a stretch of screen recording has no face rolling at
    that moment, so no bubble is drawn and nothing can be hidden behind one.

    Reserving the column anyway costs a third of the frame - measured on one
    such scene, ink stopped at x=2195 of 3840 and the right of the frame was
    simply empty, which is the presenter's "leaving a lot of dark screen" note.

    So ask the real question instead of the proxy, and ask it of the MEASURED
    artifact: the cam flag derive_punch.py wrote into the piece table from
    camera_spans.json (lessons 154, 158).
    """
    # ASK camera_spans, NOT THE `cam` FLAG.
    #
    # This used to read j["cam"], and `cam` cannot answer this question:
    # derive_punch.py computes it as `(not borrowed) and is_camera(...)`, where
    # "borrowed" means the piece carries a vfile. Every animation piece IS
    # borrowed, so `cam` is False on all of them BY CONSTRUCTION - and this gate
    # therefore exempted EVERY scene in the film and never once ran, while the
    # cutters were happily compositing a live bubble over all of them.
    #
    # `cam` answers "should this piece be punched"; the bubble needs "is the
    # UNDERLYING CLIP the presenter's face at this moment", which is what render_pieces.
    # _picture_is_face and preview._picture_is_face both ask. Ask the same
    # thing, of the same measured artifact, or the gate is checking a different
    # film from the one being rendered (lessons 100, 154, 158).
    p = f"{ROOT}/work/pieces.json"
    if not os.path.exists(p):
        return True                      # cannot prove otherwise: keep the rule
    pieces = [j for j in json.load(open(p))
              if os.path.basename(str(j.get("vfile") or "")) == f"{name}.mov"]
    if not pieces:
        return True
    cs = f"{ROOT}/camera_spans.json"
    if not os.path.exists(cs):
        return True                      # unmeasured: keep the rule
    spans = json.load(open(cs))
    if not spans:
        return True
    for j in pieces:
        mid = (j["a"] + j["b"]) / 2.0
        if any(a <= mid <= b for a, b in spans.get(str(j.get("clip")), [])):
            return True
        # a scene over a screen recording still gets a bubble when
        # source_bubbles.json names that clip: the cutters crop their own
        # Screen Studio bubble out of it rather than drawing nothing
        sb = f"{ROOT}/source_bubbles.json"
        if os.path.exists(sb) and str(j.get("clip")) in json.load(open(sb)):
            return True
    return False


def scenes():
    p = f"{ROOT}/broll.json"
    if not os.path.exists(p):
        return []
    out = []
    for r in json.load(open(p)):
        if isinstance(r, list) and len(r) >= 3 and str(r[2]).startswith("ANIM:"):
            n = str(r[2])[5:]
            if n not in out:
                out.append(n)
    return out


def frames(path, n):
    d = subprocess.run(["ffprobe", "-v", "error", "-show_entries",
                        "format=duration", "-of", "csv=p=0", path],
                       capture_output=True, text=True).stdout.strip()
    dur = float(d or 0)
    for i in range(n):
        t = dur * (i + 0.5) / n
        raw = subprocess.run(
            ["ffmpeg", "-v", "error", "-ss", f"{t:.3f}", "-i", path,
             "-frames:v", "1", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"],
            capture_output=True).stdout
        if not raw:
            continue
        # geometry from the stream, never computed (lessons.md 131)
        wh = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0",
                             "-show_entries", "stream=width,height", "-of",
                             "csv=p=0", path], capture_output=True,
                            text=True).stdout.strip().split(",")
        w, h = int(wh[0]), int(wh[1])
        if len(raw) < w * h * 3:
            continue
        rgb = np.frombuffer(raw[:w * h * 3], np.uint8).reshape(h, w, 3)
        yield t, rgb.max(axis=2)          # max channel, never luma


def main():
    want = [a for a in sys.argv[1:] if not a.startswith("--")] or scenes()
    if not want:
        # NOTHING TO PROVE IS NOT A FAILURE. This used to sys.exit with a
        # message, which exits 1, so run_gates failed a build whose only
        # offence was having no full-frame scenes - true of any section cut on
        # its own, and of any film carried entirely by framed cutaways. The
        # gate asks "does a scene paint behind the presenter"; with no scenes
        # the answer is no.
        print("no scenes in broll.json - nothing to check")
        return 0
    bad = 0
    for name in want:
        path = f"{ANIM}/{name}.mov"
        if not os.path.exists(path):
            print(f"  {name:<18} NO .mov")
            bad += 1
            continue
        rect, covers_recorded = bubble_for(name)
        if rect is None:
            print(f"  {name:<18} exempt: bubbles.json declares no bubble, so no "
                  f"live cut is composited and the column is not reserved")
            continue
        (bx, by, bw, bh) = rect
        if not draws_a_bubble(name):
            print(f"  {name:<18} exempt: every piece is a screen recording, so no "
                  f"live bubble is drawn and the column is not reserved")
            continue
        if covers_recorded:
            print(f"  {name:<18} exempt: a real capture whose recorded bubble "
                  f"the live one covers")
            continue
        worst, worst_t, hits = 0, 0.0, 0
        for t, g in frames(path, SAMPLES):
            sy = g.shape[0] / 2160.0
            sx = g.shape[1] / 3840.0
            y0, y1 = int((by + PAD) * sy), int((by + bh - PAD) * sy)
            x0 = int((bx + PAD) * sx)
            # THE SCENE'S OWN GROUND. Not the modal value of the whole frame:
            # a scene whose shot is one large flat light rectangle (introshots)
            # makes the SHOT the mode, and then its genuinely dark background
            # reads as content. The ground is measured on the frame's outer
            # margin instead, which is background by construction in a
            # full-frame scene - the left edge and the top edge, with the
            # protected right-hand column excluded so content sitting there
            # cannot define the ground that is supposed to reveal it.
            xr = int(2784 * sx)
            ring = np.concatenate([g[:, :max(1, int(8 * sx))].reshape(-1),
                                   g[:max(1, int(8 * sy)), :xr].reshape(-1),
                                   g[-max(1, int(8 * sy)):, :xr].reshape(-1)])
            ground = int(np.bincount(ring, minlength=256).argmax())
            box = g[y0:y1, x0:].astype(np.int16)
            # THE BUBBLE IS A ROUNDED RECT, NOT A RECT. The cutter draws the
            # live face with a ~260px corner (at 884 wide; preview._bubble_filter),
            # so the four corner wedges of the rect are VISIBLE frame, not hidden
            # by the face. A glass ring hugging the bubble paints exactly there
            # and was reported as hidden content on every scene. Test only the
            # pixels the face actually covers.
            rad = 260.0 * bw / 884.0
            yy, xx = np.mgrid[y0:y1, x0:x0 + box.shape[1]]
            fx, fy = xx / sx, yy / sy
            dx = np.maximum(0, np.maximum(bx + rad - fx, fx - (bx + bw - rad)))
            dy = np.maximum(0, np.maximum(by + rad - fy, fy - (by + bh - rad)))
            inside = (dx ** 2 + dy ** 2) <= rad ** 2
            # the face covers [bx, bx+bw): the right edge gets the same PAD as
            # the other three. Without it, a ring stroke whose first pixel
            # STARTS at bx+bw (outside the face) read as hidden content at
            # proxy scale, where one pixel spans four.
            inside &= (fx < bx + bw - PAD)
            box = np.where(inside, box, ground)
            if ground <= 128:
                # DARK ground: the original, calibrated test, unchanged. Its
                # threshold sits between the background's hottest blob (74) and
                # type (250+), and loosening it here would only invent failures
                # on scenes this gate has already cleared.
                drawn = box > CHAN
            else:
                # LIGHT ground: brightness says nothing, distance from the
                # ground says everything, in either direction.
                drawn = np.abs(box - ground) > GROUND_MARGIN
            n = int(drawn.sum())
            if n:
                hits += 1
                cols = np.where(drawn.any(axis=0))[0]
                edge = int((x0 + cols.max()) / sx)
                if edge > worst:
                    worst, worst_t = edge, t
        if hits:
            print(f"  {name:<18} DRAWS INTO THE BUBBLE on {hits}/{SAMPLES} frames, "
                  f"rightmost content x={worst} (bubble starts {bx}) at {worst_t:.2f}s")
            bad += 1
        else:
            print(f"  {name:<18} clear of the bubble ({bx},{by},{bw},{bh})")
    print(f"\n{bad} scene(s) with content behind the camera")
    sys.exit(1 if bad else 0)


if __name__ == "__main__":
    main()
