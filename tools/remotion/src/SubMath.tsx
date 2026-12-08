// Fix 5: "Everybody says subagents save tokens. They do not. They move them."
//
// The screen recording already shows Anthropic's context-window simulation, so
// this does the ONE thing the footage cannot: the arithmetic. Two bars, the
// verdict, and then the condition that flips it - the saving is re-sent on
// every remaining turn, which is the only reason delegating ever wins.
//
// OPAQUE full-frame b-roll: no root fade, nothing past SAFE_X.
import React from "react";
import {AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig} from "remotion";
import {C, FONT_HEAD, FONT_BODY} from "./theme";
import {Bg, Grain, Eyebrow} from "./Bg";

const X0 = 380, MAXW = 1760;      // 2140 + the value label, clear of the bubble

export type SubMathProps = {
  /** seconds into the slot: saved bar, burned bar, the verdict, the multiplier */
  beats?: {saved: number; burned: number; verdict: number; turns: number};
  turns?: number;
};

const ease = (x: number) => (x < 0.5 ? 4 * x ** 3 : 1 - Math.pow(-2 * x + 2, 3) / 2);

const Bar: React.FC<{
  y: number; w: number; p: number; label: string; value: string; danger: boolean;
}> = ({y, w, p, label, value, danger}) => (
  <>
    <div style={{
      position: "absolute", left: X0, top: y - 54,
      fontFamily: FONT_BODY, fontSize: 34, fontWeight: 800, letterSpacing: ".16em",
      textTransform: "uppercase", color: danger ? C.accentLit : "rgba(250,250,250,.62)",
      opacity: Math.min(1, p * 2), textShadow: "0 3px 18px rgba(0,0,0,.9)",
    }}>{label}</div>
    <div style={{
      position: "absolute", left: X0, top: y, height: 132, width: Math.max(2, w * p),
      background: danger ? C.accent : "rgba(250,250,250,.14)",
      border: danger ? "none" : "2px solid rgba(250,250,250,.34)",
      boxShadow: danger ? `0 0 ${(46 * p).toFixed(0)}px ${C.accent}66` : "none",
    }} />
    <div style={{
      position: "absolute", left: X0 + Math.max(2, w * p) + 34, top: y + 20,
      fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 88, lineHeight: 1,
      color: danger ? C.paper : "rgba(250,250,250,.9)", opacity: Math.min(1, p * 1.6),
      fontVariantNumeric: "tabular-nums", textShadow: "0 3px 24px rgba(0,0,0,.9)",
      whiteSpace: "nowrap",
    }}>{value}</div>
  </>
);

export const SubMath: React.FC<SubMathProps> = ({
  beats = {saved: 0.8, burned: 2.6, verdict: 4.8, turns: 7.4}, turns = 10,
}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const t = frame / fps;
  const head = spring({frame, fps, config: {damping: 20, mass: 0.8, stiffness: 130}});
  const at = (b: number, d = 0.7) =>
    ease(interpolate(t, [b, b + d], [0, 1], {extrapolateLeft: "clamp", extrapolateRight: "clamp"}));

  const pSaved = at(beats.saved, 0.85);
  const pBurn = at(beats.burned, 0.95);
  const pVerd = at(beats.verdict, 0.6);
  const pTurn = at(beats.turns, 1.1);

  // The saving is re-sent on every remaining turn, so it multiplies. Clamping
  // the bar at the frame edge made 57,000 look barely longer than 9,800, which
  // is the opposite of the point - so the SCALE animates instead. Both bars
  // stay in true proportion and the red one visibly shrinks as the axis
  // rescales, which is the argument.
  const grownTotal = Math.round(5700 * (1 + (turns - 1) * pTurn));
  const axisMax = Math.max(9800, grownTotal);
  const px = MAXW / axisMax;
  const savedW = grownTotal * px;
  const burnW = 9800 * px;

  return (
    <AbsoluteFill>
      <Bg />

      <div style={{position: "absolute", left: X0 - 170, top: 206}}>
        <Eyebrow on={head}>Subagents do not save tokens</Eyebrow>
        <div style={{
          fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 112, lineHeight: 1.02,
          color: C.paper, letterSpacing: -2, marginTop: 24, opacity: head,
          transform: `translateY(${((1 - head) * 28).toFixed(1)}px)`,
          textShadow: "0 6px 40px rgba(0,0,0,.75)",
        }}>THEY <span style={{color: C.accentLit}}>MOVE</span> THEM</div>
      </div>

      <Bar y={812} w={savedW} p={pSaved}
           label="Saved in your context"
           value={grownTotal.toLocaleString("en-US")}
           danger={false} />

      <Bar y={1118} w={burnW} p={pBurn}
           label="Burned inside the subagent" value="9,800" danger />

      {/* the verdict */}
      {pVerd > 0.01 && (
        <div style={{
          position: "absolute", left: X0, top: 1402, opacity: pVerd,
          transform: `translateY(${((1 - pVerd) * 20).toFixed(1)}px)`,
        }}>
          <div style={{height: 3, width: 1900 * pVerd, background: `${C.accentLit}88`}} />
          <div style={{
            fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 76, color: C.paper,
            marginTop: 30, letterSpacing: -1, textShadow: "0 4px 26px rgba(0,0,0,.9)",
          }}>
            IN ISOLATION, <span style={{color: C.accentLit}}>YOU LOST</span>
          </div>
        </div>
      )}

      {/* the condition that flips it */}
      {pTurn > 0.01 && (
        <div style={{
          position: "absolute", left: X0, top: 1636, width: 2000, opacity: Math.min(1, pTurn * 2),
        }}>
          <div style={{
            fontFamily: FONT_BODY, fontSize: 52, fontWeight: 700, color: "rgba(250,250,250,.88)",
            textShadow: "0 3px 20px rgba(0,0,0,.9)",
          }}>
            …unless the session keeps going. That saving was going to be
            re-sent <span style={{color: C.accentLit, fontWeight: 900}}>every remaining turn</span>.
          </div>
        </div>
      )}

      <Grain />
    </AbsoluteFill>
  );
};
