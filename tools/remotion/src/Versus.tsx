import React from "react";
import {AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig} from "remotion";
import {C, FONT_BODY, FONT_HEAD} from "./theme";

/**
 * A two-sided contrast as an ADD-ON: two panels that arrive on the words that
 * name them, sitting under the speaker rather than replacing the presenter.
 *
 * WHY THIS EXISTS. `Contrast` looks like the right component for "two honest
 * places to get it" and it is not: it draws a full-frame opaque field, so
 * wiring it as an alpha overlay paints out the presenter's face for the whole span while
 * every log line calls it an add-on. Measured before rendering: 100% opaque.
 * DECIDE SCENE OR ADD-ON FIRST (lessons 172) - for a short explainer the add-on
 * is the right trade, because a full-frame scene throws the presenter's face away.
 *
 * LAYOUT, and this is the part that took three rounds. Everything lives in ONE
 * bottom-anchored column: eyebrow, then the panel row, in NORMAL FLOW. Giving
 * the eyebrow its own `bottom:` cannot work, because the panels change height
 * with their own copy - a one-line panel left a 106px hole beneath the eyebrow
 * and a two-line panel nearly touched it, so no single constant is right for
 * both instances. The presenter flagged that gap three times. As a MARGIN the spacing is
 * identical on every instance whatever the text does.
 *
 * Bottom-anchored, never positioned from the top: the safe line is a property
 * of the shot size, and this camera pushes in until the chin sits at y~1574
 * (lessons 102). The column stops at x=2560 so nothing enters the head region.
 */
export type VersusProps = {
  eyebrow: string;
  left: {tag: string; line: string};
  right: {tag: string; line: string};
  /** MEASURED onsets, seconds into the slot, one per side (rebeat.py) */
  beats?: number[];
};

const LX = 200, PANEL_W = 1140, GAP = 80, BOTTOM = 90, EYEBROW_GAP = 20;
const ease = (x: number) => (x < 0.5 ? 4 * x ** 3 : 1 - Math.pow(-2 * x + 2, 3) / 2);

export const Versus: React.FC<VersusProps> = ({eyebrow, left, right, beats}) => {
  const frame = useCurrentFrame();
  const {fps, durationInFrames} = useVideoConfig();

  const head = spring({frame, fps, config: {damping: 20, mass: 0.8, stiffness: 130}});
  const out = 1 - ease(interpolate(frame, [durationInFrames - 18, durationInFrames - 4],
    [0, 1], {extrapolateLeft: "clamp", extrapolateRight: "clamp"}));
  const on = Math.min(head * 1.3, out);
  if (on <= 0.004) return null;

  const at = (i: number) => (beats && beats[i] != null ? beats[i] : 0.4 + i * 2.2);
  const sides = [{d: left, hot: false}, {d: right, hot: true}];

  return (
    <AbsoluteFill style={{opacity: out}}>
      <div style={{
        position: "absolute", left: LX, bottom: BOTTOM, width: 2560 - LX,
        display: "flex", flexDirection: "column", alignItems: "flex-start",
      }}>
        <div style={{
          marginBottom: EYEBROW_GAP,
          fontFamily: FONT_BODY, fontSize: 36, fontWeight: 700,
          letterSpacing: `${(0.3 + (1 - head) * 0.3).toFixed(3)}em`,
          textTransform: "uppercase", color: C.accentLit, opacity: head,
          textShadow: "0 3px 24px rgba(0,0,0,.9)",
        }}>{eyebrow}</div>

        <div style={{display: "flex", gap: GAP, alignItems: "flex-end"}}>
          {sides.map(({d, hot}, i) => {
            const p = Math.max(0, spring({
              frame: frame - Math.round(at(i) * fps), fps,
              config: {damping: 15, mass: 0.7, stiffness: 175},
            }));
            return (
              <div key={d.tag} style={{
                width: PANEL_W,
                transform: `translateY(${((1 - p) * 54).toFixed(1)}px)`,
                opacity: Math.min(1, p * 1.5),
                // a plate, not a wash: it has to sit ON the footage legibly
                // without hiding it, so the fill is dark and the edge is lit
                background: hot ? "rgba(145,4,4,.80)" : "rgba(9,7,7,.80)",
                border: `3px solid ${hot ? C.accentLit : "rgba(250,250,250,.26)"}`,
                boxShadow: hot
                  ? `0 18px 60px rgba(0,0,0,.85), 0 0 46px ${C.accent}55`
                  : "0 18px 60px rgba(0,0,0,.85)",
                padding: "38px 44px 46px",
              }}>
                <div style={{fontFamily: FONT_BODY, fontSize: 32, fontWeight: 800,
                             letterSpacing: ".22em", textTransform: "uppercase",
                             color: hot ? "#FFB4A2" : "rgba(250,250,250,.5)"}}>{d.tag}</div>
                <div style={{fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 82,
                             lineHeight: "92px", color: C.paper, marginTop: 14,
                             textShadow: "0 4px 26px rgba(0,0,0,.9)"}}>{d.line}</div>
              </div>
            );
          })}
        </div>
      </div>
    </AbsoluteFill>
  );
};
