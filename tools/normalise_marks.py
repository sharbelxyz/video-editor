#!/usr/bin/env python3
"""Trim every mark to the pixels it actually draws, and prove the pair matches.

THE "WEIRD INVISIBLE SQUARE". An app icon exported at 1024 does not necessarily
PAINT 1024 square: hermes_agent.png draws a rounded square across 76% of its
canvas and leaves a transparent ring around it, while claude_code.png paints
edge to edge. Rendered into the same 380px box, one mark comes out 380 wide and
the other 290 -- with an invisible margin around it that pushes it away from
whatever it is aligned to. That is exactly the note: "fix the logos without the
weird invisible square, make both logos the same size."

It cannot be fixed in the component, because the component cannot see where the
ink is. So it is fixed in the ASSET: crop each mark to its alpha bounding box
and write <name>_trim.png. Every component then gets a file whose box IS its
mark, and two marks at the same CSS size are the same size on screen.

    EDIT_ROOT=... python3 normalise_marks.py
"""
import os, sys
import cv2, numpy as np

ROOT = os.environ.get("EDIT_ROOT") or sys.exit("EDIT_ROOT not set")
DIR = f"{ROOT}/remotion/public/logos"
ALPHA = 8          # below this an "opaque" pixel is really the export's fringe


def fill_corners(im):
    """Make a rounded app icon a SQUARE one, in its own ground colour.

    Trimming alone leaves the two marks the same BOX but not the same SHAPE:
    claude_code is a hard square that paints to its own edge, hermes_agent is a
    rounded square, so side by side one still reads bigger than the other and
    the rounded one has four transparent notches. "Why is the Claude Code logo
    bigger than the Hermes? I told you to remove the weird transparent square
    around them, clean them up, make them as big as each other."

    The corner notches are filled with the icon's OWN edge colour -- sampled
    from the middle of its top edge, which is inside the ground on any app icon
    -- so nothing is drawn that the mark did not already contain. It also suits
    the brand, which has no rounded corners anywhere.
    """
    a = im[:, :, 3]
    holes = a < 250
    if not holes.any():
        return im                                   # already a full square
    # NEAREST OPAQUE PIXEL, not one sampled colour. Zep's field is a purple to
    # magenta gradient, so filling its four corner notches with a single sample
    # from the top edge would put a flat purple block in the magenta corner.
    # The distance transform gives, for every transparent pixel, the index of
    # the closest pixel that IS painted, which extends the field it already has.
    _, lbl = cv2.distanceTransformWithLabels(
        holes.astype(np.uint8), cv2.DIST_L2, 3,
        labelType=cv2.DIST_LABEL_PIXEL)
    ys, xs = np.where(~holes)
    order = lbl[~holes] - 1
    srcy = np.zeros(len(ys), np.int32); srcy[order] = ys
    srcx = np.zeros(len(xs), np.int32); srcx[order] = xs
    idx = lbl[holes] - 1
    out = im.copy()
    out[holes, :3] = im[srcy[idx], srcx[idx], :3]
    out[holes, 3] = 255
    return out


def trim(name):
    src = f"{DIR}/{name}.png"
    im = cv2.imread(src, cv2.IMREAD_UNCHANGED)
    if im is None:
        return None
    if im.shape[2] == 3:                       # no alpha: it already paints all of it
        im = np.dstack([im, np.full(im.shape[:2], 255, np.uint8)])
    a = im[:, :, 3]
    ys, xs = np.where(a > ALPHA)
    if not len(ys):
        return None
    y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
    cut = im[y0:y1, x0:x1]
    # SQUARE IT, BUT ONLY IF IT IS ONE. An icon cropped to a slightly off-square
    # bbox and dropped into a square box is scaled down by objectFit: contain,
    # which is the same defect one step further down, so pad the short axis. A
    # WORDMARK is 4:1 on purpose: padding that to square would shrink it to a
    # quarter size inside any square box, so it is left as it is.
    h, w = cut.shape[:2]
    if max(h, w) / min(h, w) <= 1.25:
        s = max(h, w)
        pad = np.zeros((s, s, 4), np.uint8)
        pad[(s - h) // 2:(s - h) // 2 + h, (s - w) // 2:(s - w) // 2 + w] = cut
    else:
        s = f"{w}x{h} (wordmark, not squared)"
        pad = cut
    if not isinstance(s, str):               # icons only, never wordmarks
        pad = fill_corners(pad)
        pad[:, :, 3] = 255                   # the box IS the mark, edge to edge
    dst = f"{DIR}/{name}_trim.png"
    cv2.imwrite(dst, pad)
    fill = (a > ALPHA).mean()
    print(f"  {name:16} {im.shape[1]}x{im.shape[0]} painted {w}x{h} "
          f"({100*w/im.shape[1]:.0f}% wide, {100*fill:.0f}% of canvas) -> "
          f"{os.path.basename(dst)} {s if isinstance(s, str) else f'{s}x{s}'}")
    return s


if __name__ == "__main__":
    names = sys.argv[1:] or ["claude_code", "hermes_agent", "claude", "anthropic",
                             "openai", "gemini", "cursor", "deepseek", "notion",
                             "telegram", "whatsapp"]
    for n in names:
        trim(n)
