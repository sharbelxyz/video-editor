import React from "react";
import {AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig} from "remotion";
import {C, FONT_BODY, FONT_HEAD} from "./theme";
import {safeX} from "./stillsafe";

/**
 * The two-state contrast, as ACCUMULATION. (Option C, refined.)
 *
 * One chip drops on the left, lands, and goes cold - that is a prompt: it
 * happens once and nothing is left behind. On the right, chips keep arriving
 * and stack into a tower that runs past the top of frame - that is a loop.
 *
 * WHAT WAS WRONG BEFORE, and it was a code smell not a taste call: the left
 * chip's fill was `dead > 0.5 ? cold : warm` - a hard boolean flip, so it
 * changed colour in a single frame and read as a glitch ("dims instantly which
 * looks off"). Every state change here is now an eased interpolation with its
 * own duration: the chip lands, holds for a beat, and DRAINS over 0.8s.
 *
 * Right of x=2560 belongs to the camera bubble.
 */
export type ContrastProps = {
  eyebrow?: string;
  left: {tag: string; line: string};
  right: {tag: string; line: string};
  /** seconds into the slot at which each side begins */
  beats?: [number, number];
};

const W = 3840, H = 2160, SAFE_X = safeX(2560);
const BASE = 1560;          // the floor both sides sit on
const CH = 76, GAP = 9;
const LX = 300, LW = 640;
const RX = 1300, RW = 900;
// The rule underlines the two columns, so it has to span THEM. Spanning the
// safe area instead only ever looked right because the camera bubble happened
// to start where the content ended. Rendered as a still with the safe area
// retired, it stretched to 3440px and held a third of an empty frame open.
const RULE_X = 220, RULE_W = RX + RW - RULE_X + 180;
const N = 9;                // chips in the tower
const ease = (x: number) => (x < 0.5 ? 4 * x ** 3 : 1 - Math.pow(-2 * x + 2, 3) / 2);

export const Contrast: React.FC<ContrastProps> = ({
  eyebrow, left, right, beats = [0.3, 1.6],
}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const t = frame / fps;
  const head = spring({frame, fps, config: {damping: 20, mass: 0.8, stiffness: 130}});

  // ── the single chip ────────────────────────────────────────────────
  const oneT = beats[0] + 0.35;
  const drop = spring({frame: frame - Math.round(oneT * fps), fps,
                       config: {damping: 13, mass: 0.7, stiffness: 200}});
  // eased drain, not a threshold flip
  const drain = ease(interpolate(t, [oneT + 0.75, oneT + 1.55], [0, 1],
    {extrapolateLeft: "clamp", extrapolateRight: "clamp"}));
  const chipAlpha = 0.36 - drain * 0.26;
  const chipBorder = 0.30 - drain * 0.20;
  const chipGlow = (1 - drain) * 26;

  // ── the tower ──────────────────────────────────────────────────────
  const chipT = (i: number) => beats[1] + 0.25 + i * 0.30;

  return (
    <AbsoluteFill>
      {/* branded lit field */}
      <AbsoluteFill style={{background:
        `radial-gradient(120% 92% at 52% 42%, #4A2019 0%, #1E0D0B 44%, #070404 82%),` +
        `radial-gradient(46% 40% at 8% 12%, rgba(90,120,160,.12) 0%, transparent 62%)`}} />
      <AbsoluteFill style={{opacity: 0.05}}>
        <svg viewBox={`0 0 ${W} ${H}`} style={{width: "100%", height: "100%"}}>
          <defs><pattern id="xh" width="26" height="26" patternUnits="userSpaceOnUse"
                         patternTransform="rotate(45)">
            <line x1="0" y1="0" x2="0" y2="26" stroke={C.paper} strokeWidth="3" />
          </pattern></defs>
          <rect width={W} height={H} fill="url(#xh)" />
        </svg>
      </AbsoluteFill>
      {/* a pool of light under the tower, so the strong side is literally brighter */}
      <div style={{position: "absolute", left: RX - 240, top: BASE - 900, width: RW + 480, height: 1100,
                   background: `radial-gradient(50% 50% at 50% 78%, ${C.accent}44 0%, transparent 70%)`,
                   opacity: head}} />

      {eyebrow ? (
        <div style={{position: "absolute", left: LX, top: 330,
                     fontFamily: FONT_BODY, fontSize: 36, fontWeight: 700,
                     letterSpacing: ".3em", textTransform: "uppercase",
                     color: C.accentLit, opacity: head}}>{eyebrow}</div>
      ) : null}

      {/* the floor */}
      <div style={{position: "absolute", left: RULE_X, top: BASE + 10, width: RULE_W, height: 3,
                   background: "rgba(255,255,255,.20)", opacity: head}} />

      {/* ── left: one chip, lands, drains ── */}
      {drop > 0.01 && (
        <div style={{
          position: "absolute", left: LX, width: LW, height: CH,
          top: BASE - CH - (1 - drop) * 430,
          background: `rgba(255,255,255,${chipAlpha.toFixed(3)})`,
          border: `2px solid rgba(255,255,255,${chipBorder.toFixed(3)})`,
          boxShadow: chipGlow > 0.5 ? `0 0 ${chipGlow.toFixed(0)}px rgba(255,255,255,.18)` : "none",
          opacity: Math.min(1, drop * 1.4),
        }} />
      )}

      {/* ── right: the tower ── */}
      {Array.from({length: N}).map((_, i) => {
        if (t < chipT(i)) return null;
        const p = spring({frame: frame - Math.round(chipT(i) * fps), fps,
                          config: {damping: 13, mass: 0.6, stiffness: 205}});
        const y = BASE - (i + 1) * (CH + GAP) - (1 - p) * 380;
        return (
          <div key={i} style={{
            position: "absolute", left: RX, width: RW, height: CH, top: y,
            background: `linear-gradient(90deg, ${C.accentLit} 0%, ${C.accent} 100%)`,
            border: "2px solid #FF9A78",
            boxShadow: `0 0 ${(24 + i * 5).toFixed(0)}px ${C.accent}55, inset 0 2px 0 rgba(255,255,255,.3)`,
            opacity: Math.min(1, p * 1.5),
          }} />
        );
      })}

      {/* type: small, under each side */}
      <div style={{position: "absolute", left: LX, top: BASE + 70, width: 880, opacity: head}}>
        <div style={{fontFamily: FONT_BODY, fontSize: 27, fontWeight: 800, letterSpacing: ".24em",
                     textTransform: "uppercase", color: "rgba(255,255,255,.44)"}}>{left.tag}</div>
        <div style={{fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 56, lineHeight: "64px",
                     color: "rgba(255,255,255,.6)", marginTop: 8,
                     textShadow: "0 4px 26px rgba(0,0,0,.85)"}}>{left.line}</div>
      </div>
      <div style={{position: "absolute", left: RX, top: BASE + 70, width: 1180, opacity: head}}>
        <div style={{fontFamily: FONT_BODY, fontSize: 29, fontWeight: 800, letterSpacing: ".24em",
                     textTransform: "uppercase", color: "#FFB4A2"}}>{right.tag}</div>
        <div style={{fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 70, lineHeight: "80px",
                     color: C.paper, marginTop: 8,
                     textShadow: "0 5px 34px rgba(0,0,0,.9)"}}>{right.line}</div>
      </div>
    </AbsoluteFill>
  );
};
