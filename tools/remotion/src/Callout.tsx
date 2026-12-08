import React from "react";
import {AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig} from "remotion";
import {C, FONT_HEAD} from "./theme";

/**
 * A pull-quote: one strong line, said once.
 *
 * Ported from the HTML renderer. That version was a dark plate with the text
 * faded in; the plate had to be opaque enough to carry the type, which meant a
 * hard-edged box sitting on the footage. Here the words carry themselves - a
 * red bar strikes in from the left, the line wipes in behind it, and the
 * accent words are in the lit brand tint rather than the fill red, which does
 * not hold as small text on near-black (lessons.md 21).
 *
 * THE SHADOW IS WIDE AND SOFT, NEVER TIGHT AND OPAQUE. This layer is composited
 * over the picture, so its PARTIALLY TRANSPARENT pixels are painted onto the
 * footage as they are. A tight, near-opaque shadow (the old
 * `0 2px 8px rgba(0,0,0,.92)`) fills the anti-aliased boundary of every glyph
 * with black, so the edge blends white -> BLACK -> footage and reads as an
 * outline drawn around the type. Reported three separate times on one video as
 * "a black border, the drop shadow is not clean". Measured in the 4K layer:
 * solid pixels RGB 230, edge pixels RGB 5.9, and 38% of the visible layer was
 * dark-and-opaque. Keep every blur radius >= 26px so the falloff is gentle and
 * the edge pixels carry mostly TEXT colour, and use the brand ink rather than
 * pure black so what does land reads as ground and not as a hole.
 *
 * To check a change here, measure the LAYER, not the composite: decode one
 * frame as straight RGBA and compare the mean RGB of pixels with alpha 0.12 to
 * 0.88 against those at alpha >= 0.97. If the edge mean is far below the solid
 * mean, the layer carries a ring and compositing will paint it.
 *
 * Bottom-anchored for the same reason as the section card: a close-up puts the
 * chin at y~1570, so a fixed lower-third position lands on the presenter's mouth.
 */
export type CalloutProps = {
  text: string;
  /** substring rendered in the accent tint */
  accent?: string;
  /** centre it under the presenter's face instead of hanging it off the left margin */
  center?: boolean;
};

export const Callout: React.FC<CalloutProps> = ({text, accent, center = false}) => {
  const frame = useCurrentFrame();
  const {fps, durationInFrames} = useVideoConfig();

  const ease = (x: number) => (x < 0.5 ? 4 * x ** 3 : 1 - Math.pow(-2 * x + 2, 3) / 2);
  const out = 1 - ease(interpolate(frame, [durationInFrames - 12, durationInFrames - 3],
    [0, 1], {extrapolateLeft: "clamp", extrapolateRight: "clamp"}));
  const bar = spring({frame, fps, config: {damping: 14, mass: 0.6, stiffness: 200}});
  const wipe = ease(interpolate(frame, [4, 22], [0, 1],
    {extrapolateLeft: "clamp", extrapolateRight: "clamp"}));

  // split so the accent words can be tinted without splitting the line box
  const i = accent ? text.toLowerCase().indexOf(accent.toLowerCase()) : -1;
  const parts = i >= 0
    ? [text.slice(0, i), text.slice(i, i + (accent as string).length), text.slice(i + (accent as string).length)]
    : [text, "", ""];

  // The scrim is sized to the MEASURED text, so a three-word line does not get
  // the same darkening as a full one.
  const wrap = React.useRef<HTMLDivElement>(null);
  const [box, setBox] = React.useState({w: 0, h: 0});
  React.useEffect(() => {
    if (wrap.current) {
      const r = wrap.current.getBoundingClientRect();
      if (Math.abs(r.width - box.w) > 1 || Math.abs(r.height - box.h) > 1) {
        setBox({w: r.width, h: r.height});
      }
    }
  });

  // How far the scrim reaches past the type. Generous, because the whole point
  // is that it has faded to nothing before anyone could see where it stops.
  const SX = 300;
  const SY = 120;

  return (
    <AbsoluteFill style={{opacity: out}}>
      <div style={{
        position: "absolute",
        // centred sits it UNDER THE PRESENTER'S FACE rather than hanging off the left
        // margin; the frame is 3840 wide and the plate is measured after
        // layout, so translateX(-50%) is the only honest way to centre it.
        ...(center ? {left: "50%", transform: "translateX(-50%)"} : {left: 190}),
        bottom: 150,
        display: "flex", alignItems: "stretch", gap: 34,
      }}>
        <div style={{
          width: 12, background: C.accent,
          transform: `scaleY(${bar.toFixed(3)})`, transformOrigin: "bottom",
          boxShadow: `0 0 26px ${C.accent}`,
        }} />
        <div style={{position: "relative"}}>
          {/* THE SCRIM. `ellipse 50% 50%` makes the gradient's 100% stop land
              exactly on the box edge at the centrelines, and the corners sit
              outside the ellipse entirely - so every pixel of this element's
              boundary is fully transparent and there is no rectangle to see. */}
          {box.w > 0 ? (
            <div style={{
              position: "absolute",
              left: -SX, top: -SY, width: box.w + SX * 2, height: box.h + SY * 2,
              background:
                "radial-gradient(ellipse 50% 50% at 50% 50%,"
                + " rgba(5,4,4,.70) 0%, rgba(5,4,4,.60) 34%,"
                + " rgba(5,4,4,.34) 62%, rgba(5,4,4,.12) 82%,"
                + " rgba(5,4,4,0) 100%)",
              opacity: wipe,
              pointerEvents: "none",
            }} />
          ) : null}
          <div ref={wrap} style={{
            position: "relative",
            // NEGATIVE INSETS on the three sides this is not wiping, or the
            // clip slices the shadow and leaves the straight edge that reads
            // as a box. The right edge runs past 100% so the wipe still starts
            // fully closed and ends fully open.
            clipPath: `inset(-${SY}px ${((1 - wipe) * 112 - 12).toFixed(1)}% `
                    + `-${SY}px -${SX}px)`,
          }}>
            <div style={{
              fontFamily: FONT_HEAD, fontWeight: 900,
              fontSize: 104, lineHeight: "118px", letterSpacing: "-.012em",
              color: C.paper, maxWidth: 2280,
              // modest, and deliberately so: at a 54px blur the shadows of
              // adjacent glyphs merge into one continuous band, which is a slab
              // however softly it is drawn. The scrim above does the lifting.
              textShadow: "0 2px 30px rgba(5,4,4,.52)",
            }}>
              {parts[0]}
              <span style={{color: C.accentLit}}>{parts[1]}</span>
              {parts[2]}
            </div>
          </div>
        </div>
      </div>
    </AbsoluteFill>
  );
};
