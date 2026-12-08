import React from "react";
import {AbsoluteFill, Img, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig} from "remotion";
import {C, FONT_HEAD} from "./theme";

/**
 * Provider logos arriving one at a time as they are named, AROUND the speaker.
 *
 * This used to be a centred strip in the lower third. Two things were wrong
 * with that: it sat exactly where the hook captions sit, so the two drew on top
 * of each other, and a row of small tiles along the bottom reads as a footer
 * rather than as part of what the presenter is saying.
 *
 * They now pop up beside the presenter - two at frame left, two at frame right, in the
 * dead space either side of a centred talking head. That keeps them clear of
 * the captions AND clear of the presenter's face, and the alternating sides match the
 * rhythm of the presenter naming them.
 *
 * `at` is a per-logo FRAME, so each mark lands on its own word rather than the
 * set animating in as a block.
 */
export type LogoStripProps = {
  /** `file` may be omitted; the tile then carries a monogram instead.
   *  `ar` is the mark's own width/height - pass it for any wordmark or the
   *  square box renders it at a fifth of its proper size. */
  logos: {file?: string; name: string; at: number; mono?: string; ar?: number}[];
  /** show the name under each mark. OFF when the presenter says the names out loud
   *  (lessons 273: a mark the presenter is naming needs nothing written under it). */
  labels?: boolean;
  /** MEASURED onsets in SECONDS from rebeat.py, one per logo. These win over
   *  each logo's `at`, which is frames and only a fallback: a mark has to
   *  arrive on the word that names it. */
  beats?: number[];
  title?: string;
};

// Four slots, alternating side to side. Kept out of x 1300..2560, which is
// where a centred close-up puts the presenter's head and shoulders.
const SLOTS = [
  {x: 250, y: 430, align: "left"},
  {x: 3590, y: 430, align: "right"},
  {x: 250, y: 1150, align: "left"},
  {x: 3590, y: 1150, align: "right"},
] as const;

// TILE WAS 260, which is 6.8% of a 3840 frame and reads as a sticker. The review note,
// given on two separate videos: "why is the logo so small, it can take up a lot
// more space in the frame".
const TILE = 520;
// THE WIDTH A MARK MAY FILL BEFORE IT REACHES THE PRESENTER'S HEAD.
//
// The slots sit at x=250 (left) and right-edge 3590, and the measured head
// region is x 1300..2560. So a left mark may run to 1300 (1050) and a right
// mark back to 2560 (1030). 1180 was picked from the frame edge rather than
// from the head region and pushed `crossharness` into it - verify_graphics
// failed it and was right.
const MAX_W = 1000;

/** The drawn box for one mark. A square icon fills the tile; a wordmark keeps
 *  a comparable INK HEIGHT and takes the width it needs, capped. */
const markBox = (ar?: number) => {
  const a = ar && ar > 0 ? ar : 1;
  if (a <= 1.3) return {w: TILE, h: TILE};
  const h = TILE * 0.54;                 // a wordmark reads at about half
  const w = Math.min(MAX_W, h * a);
  return {w, h: w / a};
};

export const LogoStrip: React.FC<LogoStripProps> = ({logos, beats, labels = true}) => {
  const frame = useCurrentFrame();
  const {fps, durationInFrames} = useVideoConfig();
  const out = 1 - interpolate(frame, [durationInFrames - 12, durationInFrames - 3], [0, 1],
    {extrapolateLeft: "clamp", extrapolateRight: "clamp"});

  return (
    <AbsoluteFill style={{opacity: out}}>
      {logos.slice(0, SLOTS.length).map((l, i) => {
        const s = SLOTS[i];
        const at = beats && beats.length === logos.length
          ? Math.round(beats[i] * fps) : l.at;
        const p = spring({frame: frame - at, fps, config: {damping: 13, mass: 0.6, stiffness: 190}});
        if (p < 0.01) return null;
        const right = s.align === "right";
        const box = markBox(l.ar);
        return (
          <div key={i} style={{
            position: "absolute",
            left: right ? undefined : s.x,
            right: right ? 3840 - s.x : undefined,
            top: s.y,
            display: "flex", flexDirection: "column",
            alignItems: right ? "flex-end" : "flex-start",
            gap: 16,
            opacity: Math.min(1, p * 1.4),
            transform: `translateX(${((1 - p) * (right ? 40 : -40)).toFixed(1)}px) `
                     + `scale(${(0.82 + p * 0.18).toFixed(3)})`,
          }}>
            {/* NO BORDER AND NO PLATE. The marks are app icons that carry their
                own ground; a box around them reads as a sticker and the presenter has asked
                for it gone twice ("remove the fucking border you placed, just
                leave the logo alone"). The drop shadow lifts it off the footage
                without drawing an edge. */}
            {/* THE SHADOW FOLLOWS THE MARK, NOT THE TILE. A box-shadow on the
                520px square drew a dark rectangle behind every rounded or
                transparent icon, which is the "why is the drop shadow so ugly"
                note. drop-shadow reads the image's own alpha. */}
            {/* A WIDE MARK IS SIZED BY WIDTH, NEVER BOXED IN A SQUARE.
                "Why is the logo so small" has come back on three videos, and
                the number had already been raised twice - because the raise
                was being thrown away: `objectFit: contain` into a 520px SQUARE
                renders a 3726x800 wordmark 520 wide and 112 TALL, about 5% of
                the frame height. Drive the WIDTH from the mark's own aspect
                and cap the height, so a square icon and a wordmark read at the
                same optical size (lessons 274, and the standing note). */}
            <div style={{
              width: box.w, height: box.h,
              filter: "drop-shadow(0 18px 40px rgba(5,4,4,.40))",
              display: "flex", alignItems: "center", justifyContent: "center",
            }}>
              {l.file ? (
                <Img src={staticFile(`logos/${l.file}`)}
                     style={{width: box.w, height: box.h, objectFit: "contain"}} />
              ) : (
                // No mark on disk. A missing Img renders an empty white tile
                // that reads as broken, so fall back to a monogram in the brand
                // face - same tile, same rhythm, nothing looks absent.
                <div style={{
                  fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 118,
                  color: C.ink, letterSpacing: "-.02em",
                }}>{l.mono ?? l.name.slice(0, 2).toUpperCase()}</div>
              )}
            </div>
            {labels ? <div style={{
              fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 44,
              textTransform: "uppercase", letterSpacing: ".03em",
              color: C.paper,
              textShadow: "0 3px 30px rgba(5,4,4,.72), 0 1px 14px rgba(5,4,4,.44)",
            }}>{l.name}</div> : null}
          </div>
        );
      })}
    </AbsoluteFill>
  );
};
