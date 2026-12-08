// THE RUNNING BILL.
//
// The film's spine device. The hook promises a number ("all ten together will
// save you over a hundred and eighty dollars a month") and every section is one
// instalment of it, so the counter is not decoration - it is the promise being
// paid off in front of the viewer. It fires on the closing line of each
// section, adds that section's subscription, and lands on the total.
//
// ONE CONTINUOUS QUANTITY, and everything is derived from it (lessons 172): the
// total drives the odometer, the bar length, the tick marks already passed, and
// how hot the bar glows. Nothing here animates an entrance and then sits still.
//
// ADD-ON, not a scene: it composites over the presenter's face at the bottom of the frame,
// so it is bottom-anchored and never draws above the safe line (lessons 102).
// Its first build measured 3.97% of the head region because the plate was tall
// enough to reach y=1498; the type and the paddings below are sized so the top
// edge lands BELOW 1570 at every frame width. Check that, not the look, when
// changing anything here.
import React from "react";
import {AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig} from "remotion";
import {C, FONT_HEAD, FONT_BODY} from "./theme";

const ease = (x: number) => (x < 0.5 ? 4 * x ** 3 : 1 - Math.pow(-2 * x + 2, 3) / 2);

export type MoneyCounterProps = {
  /** the repo doing the killing, e.g. "COMFYUI" */
  repo: string;
  /** what it kills, e.g. "MIDJOURNEY" */
  kills: string;
  /** the running total before and after this section, in dollars a month */
  from: number;
  to: number;
  /** the total the counter is climbing towards, for the bar's scale */
  target: number;
  /** which instalment this is, and of how many */
  index: number;
  total: number;
  /** seconds into the slot at which the number starts moving */
  at?: number;
  /** hold the landed total and say so - the last instalment only */
  landed?: string;
};

export const MoneyCounter: React.FC<MoneyCounterProps> = ({
  repo, kills, from, to, target, index, total, at = 0.55, landed,
}) => {
  const frame = useCurrentFrame();
  const {fps, durationInFrames, width} = useVideoConfig();
  const K = width / 1920;
  const t = frame / fps;

  const IN = spring({frame, fps, config: {damping: 21, mass: 0.8, stiffness: 150}});
  const OUT = 1 - ease(interpolate(frame, [durationInFrames - 20, durationInFrames - 7],
    [0, 1], {extrapolateLeft: "clamp", extrapolateRight: "clamp"}));
  const on = Math.min(IN * 1.35, OUT);
  if (on <= 0.003) return null;

  // THE quantity. Everything below reads this and nothing else.
  const roll = ease(interpolate(t, [at, at + 1.05], [0, 1],
    {extrapolateLeft: "clamp", extrapolateRight: "clamp"}));
  const value = from + (to - from) * roll;
  const frac = Math.min(1, value / target);

  // the chip that flies in and is absorbed by the number
  const chipIn = ease(interpolate(t, [at - 0.32, at + 0.06], [0, 1],
    {extrapolateLeft: "clamp", extrapolateRight: "clamp"}));
  const chipGone = ease(interpolate(t, [at + 0.14, at + 0.52], [0, 1],
    {extrapolateLeft: "clamp", extrapolateRight: "clamp"}));

  const BAR_W = 1330 * K;
  const landAt = at + 1.2;
  const landP = landed
    ? ease(interpolate(t, [landAt, landAt + 0.5], [0, 1],
      {extrapolateLeft: "clamp", extrapolateRight: "clamp"}))
    : 0;

  return (
    <AbsoluteFill>
      <div style={{
        position: "absolute", left: 150 * K, bottom: 44 * K, width: 1430 * K,
        opacity: on, transform: `translateY(${((1 - IN) * 30 * K).toFixed(1)}px)`,
        background: "rgba(8,6,6,.88)", padding: `${11 * K}px ${28 * K}px ${13 * K}px`,
        border: `${2 * K}px solid rgba(250,250,250,.13)`,
        boxShadow: `0 ${16 * K}px ${70 * K}px rgba(0,0,0,.8)`,
      }}>
        {/* eyebrow: what just got killed, and where we are in the ten */}
        <div style={{
          display: "flex", justifyContent: "space-between", alignItems: "baseline",
          marginBottom: 7 * K,
        }}>
          <span style={{
            fontFamily: FONT_BODY, fontSize: 26 * K, fontWeight: 800,
            letterSpacing: `${(0.26 + (1 - IN) * 0.2).toFixed(3)}em`,
            textTransform: "uppercase", color: C.accentLit,
            textShadow: "0 3px 20px rgba(0,0,0,.95)",
          }}>Cancelled so far</span>
          <span style={{
            fontFamily: FONT_BODY, fontSize: 24 * K, fontWeight: 800,
            letterSpacing: ".2em", color: "rgba(250,250,250,.42)",
            fontVariantNumeric: "tabular-nums",
          }}>{String(index).padStart(2, "0")} / {String(total).padStart(2, "0")}</span>
        </div>

        {/* the number, and the instalment being absorbed into it */}
        <div style={{display: "flex", alignItems: "flex-end", gap: 22 * K, marginBottom: 9 * K}}>
          <div style={{
            fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 98 * K,
            lineHeight: `${92 * K}px`, color: C.paper, letterSpacing: "-0.03em",
            fontVariantNumeric: "tabular-nums",
            textShadow: `0 4px ${34 * K}px rgba(0,0,0,.95)`,
          }}>
            ${Math.round(value)}
          </div>
          <div style={{
            fontFamily: FONT_BODY, fontSize: 28 * K, fontWeight: 800,
            letterSpacing: ".16em", textTransform: "uppercase",
            color: "rgba(250,250,250,.52)", paddingBottom: 14 * K,
          }}>a month</div>
          {chipIn > 0.01 && chipGone < 0.995 && (
            <div style={{
              marginLeft: "auto", paddingBottom: 16 * K,
              opacity: chipIn * (1 - chipGone),
              transform: `translateX(${((1 - chipIn) * 70 * K).toFixed(1)}px) `
                + `scale(${(1 - chipGone * 0.22).toFixed(3)})`,
              fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 54 * K,
              color: C.accentLit, letterSpacing: "-0.02em",
              fontVariantNumeric: "tabular-nums",
              textShadow: `0 0 ${30 * K}px ${C.accent}88`,
            }}>+${to - from}</div>
          )}
        </div>

        {/* the bar: length, glow and passed ticks are all read off `frac` */}
        <div style={{position: "relative", height: 15 * K, width: BAR_W,
                     background: "rgba(250,250,250,.09)",
                     border: `${2 * K}px solid rgba(250,250,250,.16)`}}>
          <div style={{
            position: "absolute", left: 0, top: 0, bottom: 0,
            width: Math.max(3 * K, frac * BAR_W),
            background: C.accent,
            boxShadow: `0 0 ${26 + 30 * frac}px ${C.accent}${frac > 0.85 ? "cc" : "77"}`,
          }} />
        </div>

        <div style={{
          display: "flex", justifyContent: "space-between", marginTop: 6 * K,
          fontFamily: FONT_BODY, fontSize: 23 * K, fontWeight: 700,
          letterSpacing: ".14em", textTransform: "uppercase",
        }}>
          <span style={{color: "rgba(250,250,250,.72)"}}>
            {repo} <span style={{color: "rgba(250,250,250,.34)"}}>vs</span> {kills}
          </span>
          <span style={{
            color: landP > 0.5 ? C.accentLit : "rgba(250,250,250,.34)",
            fontVariantNumeric: "tabular-nums",
          }}>{landed && landP > 0.02 ? landed : `target $${target}`}</span>
        </div>
      </div>
    </AbsoluteFill>
  );
};
