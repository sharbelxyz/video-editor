// The branded field every full-frame scene draws into.
//
// Standalone rather than imported from Slides.tsx, because that file pulls in
// `slidedata` from a previous video. Same drawing, no dependency.
import React from "react";
import {AbsoluteFill, useCurrentFrame} from "remotion";
import {C} from "./theme";

export const Bg: React.FC = () => {
  const frame = useCurrentFrame();
  // Never a plain black field: three large drifting blobs carry red across the
  // WHOLE frame, plus the diagonal hatch motif off the channel banner.
  const d = frame / 110;
  const bx = Math.sin(d) * 3, by = Math.cos(d * 0.8) * 2.5;
  return (
    <AbsoluteFill style={{background: C.ink}}>
      <AbsoluteFill style={{
        background: `
          radial-gradient(85% 70% at ${16 + bx}% ${10 + by}%, ${C.accent}5c 0%, transparent 64%),
          radial-gradient(70% 62% at ${88 - bx}% ${28 + by}%, ${C.accentDeep}72 0%, transparent 66%),
          radial-gradient(95% 80% at ${52 + bx * 1.4}% ${104 - by}%, ${C.accentHatch}66 0%, transparent 70%)`,
      }} />
      <AbsoluteFill style={{
        backgroundImage: `repeating-linear-gradient(58deg,
          ${C.accent}18 0px, ${C.accent}18 3px, transparent 3px, transparent 46px)`,
        opacity: 0.55,
      }} />
      <AbsoluteFill style={{
        background: `radial-gradient(120% 100% at 50% 50%, transparent 52%, ${C.ink}88 100%)`,
      }} />
    </AbsoluteFill>
  );
};

/** Grain, matching the grain on the hook shots so captures and drawings share
 *  one surface (lessons 42). Drawn as an SVG turbulence so it costs nothing. */
export const Grain: React.FC<{opacity?: number}> = ({opacity = 0.055}) => (
  <AbsoluteFill style={{opacity, mixBlendMode: "overlay", pointerEvents: "none"}}>
    <svg width="100%" height="100%">
      <filter id="gr">
        <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves={3} stitchTiles="stitch" />
      </filter>
      <rect width="100%" height="100%" filter="url(#gr)" />
    </svg>
  </AbsoluteFill>
);

/** The eyebrow every scene opens with: small, lit red, wide-tracked. */
export const Eyebrow: React.FC<{children: React.ReactNode; on: number}> = ({children, on}) => (
  <div style={{
    fontFamily: "Inter, sans-serif", fontSize: 38, fontWeight: 800,
    letterSpacing: `${(0.30 + (1 - on) * 0.28).toFixed(3)}em`,
    textTransform: "uppercase", color: C.accentLit, opacity: on,
    textShadow: "0 3px 24px rgba(0,0,0,.9)",
  }}>{children}</div>
);
