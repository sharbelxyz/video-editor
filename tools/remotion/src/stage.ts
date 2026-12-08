import {safeX} from "./stillsafe";

/**
 * THE STAGE EVERY FULL-FRAME SCENE ON THIS VIDEO COMPOSES INTO.
 *
 * Two standing notes meet here and both were failed by the first pass of these
 * animations, which is exactly what rendering a still and looking at it is for:
 *
 *   * "Fill the frame." The presenter has flagged "it isn't taking up much space, leaving
 *     a lot of dark screen" on three separate animations. Laying content out
 *     from the top of a 3840x2160 canvas leaves the bottom 40% dead.
 *   * "Derive a diagram's geometry from the stage lines, never from offsets
 *     that look right in your head" (lessons 298). Typed offsets are how a
 *     label ends up struck through by the heading under it and how a closing
 *     line ends up drawn over a grid.
 *
 * So: RESERVE first, FIT second. The eyebrow owns the top band, the camera
 * bubble owns the right, and everything else divides what is left.
 */
export const SAFE_X = safeX(2784);

/** left margin of the stage */
export const LX = 200;
/** right edge of the stage: clear of the camera bubble at 2784 */
export const RX = SAFE_X - 120;
export const STAGE_W = RX - LX;

/** below the eyebrow, which sits at y 110 and is ~46 tall */
export const TOP = 380;
/** above the bottom margin. Nothing is drawn past this. */
export const BOT = 1950;
export const STAGE_H = BOT - TOP;

export const CX = (LX + RX) / 2;
export const CY = (TOP + BOT) / 2;

/** Split the stage into two columns with a gutter. */
export const cols = (leftFrac: number, gutter = 140) => {
  const lw = Math.round((STAGE_W - gutter) * leftFrac);
  return {
    lx: LX, lw,
    rx: LX + lw + gutter, rw: STAGE_W - gutter - lw,
  };
};

/** A band inside the stage, as a fraction of its height. */
export const band = (fromFrac: number, toFrac: number) => ({
  top: Math.round(TOP + STAGE_H * fromFrac),
  height: Math.round(STAGE_H * (toFrac - fromFrac)),
});

export const ease = (x: number) => 1 - Math.pow(1 - x, 3);

/**
 * Read a measured beat DEFENSIVELY.
 *
 * `undefined` reaching interpolate kills the RENDER, not the frame - and with
 * it every composition queued behind it in the same batch, which is how one
 * missing beat cost four scenes. A short measured array is normal: rebeat
 * writes as many beats as it could resolve.
 */
export const beatAt = (beats: number[] | undefined, i: number, fallback: number) =>
  Array.isArray(beats) && beats.length > i && typeof beats[i] === "number"
    ? beats[i]
    : fallback;

/**
 * RESERVE WHAT MUST STAY VISIBLE, THEN FIT THE PICTURE INTO WHAT IS LEFT.
 *
 * THE ONLY SANCTIONED WAY TO SIZE A PANEL FROM A CLIP'S ASPECT. Writing
 * `h = w / ar` and then positioning furniture below it is the bug, and it has
 * shipped TWICE for the same component: a roadmap panel took its width from
 * the stage and its height from the clip, the recordings were cropped
 * near-square, so the panel came out 1893px tall from y=300 and the three
 * station titles under it landed at y=2211 on a 2160 frame. Both rounds of
 * notes are the same sentence - "the B-roll is out of the screen, like at the
 * bottom, it continues... we can't really see the mini titles, you know how
 * there are 3 at the bottom?", and then "there's no roadmap at the bottom".
 *
 * A prose rule did not stop the second one. This is the rule as arithmetic:
 * the reserved band comes off the box FIRST, the picture is fitted into the
 * remainder and centred, and `below` - where the furniture goes - is inside
 * the frame by construction. A wide filmstrip and a near-square capture then
 * sit in the same place and the furniture never moves.
 *
 *   const {x, y, w, h, below} = fitBox(ar, {reserve: 230 + 96});
 */
export const fitBox = (
  ar: number,
  opts: {
    /** height to keep free UNDER the picture: rail, labels, caption */
    reserve?: number;
    /** top of the box; defaults to the stage's TOP */
    top?: number;
    /** bottom of the box; defaults to the frame's own bottom margin */
    bottom?: number;
    /** left edge and width of the box; defaults to the stage */
    left?: number;
    width?: number;
  } = {},
) => {
  const top = opts.top ?? TOP;
  const bottom = opts.bottom ?? 2160 - 90;
  const left = opts.left ?? LX;
  const width = opts.width ?? STAGE_W;
  const a = ar && ar > 0 ? ar : 16 / 9;

  const boxH = Math.max(1, bottom - (opts.reserve ?? 0) - top);
  const h = Math.min(boxH, Math.round(width / a));
  const w = Math.min(width, Math.round(h * a));
  return {
    x: left + Math.round((width - w) / 2),
    y: top,
    w, h,
    /** first free y under the picture - always inside the frame */
    below: top + h,
  };
};
