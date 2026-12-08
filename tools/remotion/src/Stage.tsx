// Shared primitives for this video's full-frame scenes.
//
// Every scene here is authored directly in 3840x2160 and keeps its content left
// of SAFE_X, because the live camera bubble is composited into the right of the
// frame by the cutter. A scene that draws past SAFE_X puts its content under
// the presenter's face.
//
// Three things are deliberately absent and must stay absent (lessons 180):
//   * backdrop-filter - 20x slower at 3840x2160 and invisible in a frame
//   * filter: drop-shadow inside a full-frame <svg> - draw the glow as a wider,
//     fainter stroke instead
//   * any root fade-out on an OPAQUE scene - it replaces the picture, so fading
//     the root renders as a fade to BLACK (lessons 109). The cut is the
//     transition.
import React from "react";
import {AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig} from "remotion";
import {C, FONT_BODY, FONT_HEAD} from "./theme";
import {safeX} from "./stillsafe";

export const SAFE_X = safeX(2740);
export const STAGE_L = 190;
export const STAGE_CX = (STAGE_L + SAFE_X) / 2;
export const STAGE_W = SAFE_X - STAGE_L;

export const ease = (x: number) =>
  x < 0.5 ? 4 * x ** 3 : 1 - Math.pow(-2 * x + 2, 3) / 2;

/** 0..1 ramp over `dur` seconds starting at `at` seconds. */
export function at(frame: number, fps: number, atSec: number, dur = 0.5) {
  return ease(interpolate(frame, [atSec * fps, (atSec + dur) * fps], [0, 1], {
    extrapolateLeft: "clamp", extrapolateRight: "clamp",
  }));
}

/** Spring that fires at `atSec` seconds rather than at frame 0. */
export function pop(frame: number, fps: number, atSec: number,
                    cfg = {damping: 14, mass: 0.7, stiffness: 180}) {
  return spring({frame: Math.max(0, frame - atSec * fps), fps, config: cfg});
}

/** Beat `i` in seconds, from rebeat's measured list or an even fallback. */
export function beatAt(beats: number[] | undefined, i: number,
                       lead = 0.35, step = 0.9) {
  const b = beats?.[i];
  return typeof b === "number" ? b : lead + i * step;
}

/**
 * The ground every opaque scene sits on: brand ink, a faint diagonal hatch from
 * the channel banner, and a soft red bloom off to the left so the frame is
 * never a flat black rectangle. Drawn once, behind everything.
 */
export const Ground: React.FC<{bloom?: number}> = ({bloom = 1}) => (
  <AbsoluteFill style={{background: C.ink}}>
    <svg width={3840} height={2160} viewBox="0 0 3840 2160"
         style={{position: "absolute", inset: 0}}>
      <defs>
        <pattern id="hatch" width="46" height="46" patternUnits="userSpaceOnUse"
                 patternTransform="rotate(45)">
          <line x1="0" y1="0" x2="0" y2="46" stroke={C.accentHatch} strokeWidth="7" />
        </pattern>
        <radialGradient id="bloom" cx="0.22" cy="0.62" r="0.62">
          <stop offset="0%" stopColor={C.accent} stopOpacity={0.30 * bloom} />
          <stop offset="100%" stopColor={C.accent} stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="3840" height="2160" fill="url(#hatch)" opacity="0.16" />
      <rect width="3840" height="2160" fill="url(#bloom)" />
    </svg>
  </AbsoluteFill>
);

/**
 * The scene's headline, top left, with the brand's LABEL ---- LABEL rule.
 * Square corners everywhere: the channel has none.
 */
export const Title: React.FC<{
  text: string; sub?: string; show?: number; y?: number;
}> = ({text, sub, show = 1, y = 150}) => (
  <div style={{
    position: "absolute", left: STAGE_L, top: y, width: STAGE_W,
    opacity: show, transform: `translateY(${(1 - show) * 26}px)`,
  }}>
    <div style={{display: "flex", alignItems: "center", gap: 26}}>
      <div style={{width: 26, height: 26, background: C.accent}} />
      <div style={{
        font: `700 40px ${FONT_BODY}`, letterSpacing: 10,
        color: C.accentLit, textTransform: "uppercase",
      }}>{sub ?? "Hermes"}</div>
      <div style={{flex: 1, height: 5, background: "rgba(250,250,250,.14)"}} />
    </div>
    <div style={{
      font: `900 108px ${FONT_HEAD}`, color: C.paper, marginTop: 26,
      letterSpacing: -1.5, lineHeight: 1.02,
    }}>{text}</div>
  </div>
);

/** A hard-edged panel. No rounded corners, ever. */
export const Panel: React.FC<{
  x: number; y: number; w: number; h: number; show?: number;
  fill?: string; stroke?: string; children?: React.ReactNode; lift?: number;
}> = ({x, y, w, h, show = 1, fill = C.surface, stroke = "rgba(250,250,250,.13)",
       children, lift = 34}) => (
  <div style={{
    position: "absolute", left: x, top: y, width: w, height: h,
    background: fill, border: `4px solid ${stroke}`,
    opacity: show, transform: `translateY(${(1 - show) * lift}px)`,
    boxSizing: "border-box",
  }}>{children}</div>
);

/** A red spine down the left edge of a panel - the channel's own lockup. */
export const Spine: React.FC<{h: number; show?: number; colour?: string}> =
  ({h, show = 1, colour = C.accent}) => (
  <div style={{
    position: "absolute", left: -4, top: 0, width: 14, height: h * show,
    background: colour,
  }} />
);
