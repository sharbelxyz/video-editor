// "These models have no memory. None. So every time you hit enter, your entire
//  conversation gets wrapped up and sent again from the top."
//
// The hero animation of the video: the mechanism the whole argument rests on.
// The presenter says "the thing you just wrote is that SLIVER BOX at the top", so the
// graphic has to actually produce a sliver - not a diagram of one. Each column
// is one turn, and its height is everything sent on that turn. The bright band
// is what the presenter typed; every dim band beneath it was paid for on an earlier turn
// and is being paid for again.
//
// OPAQUE, full-frame b-roll: it REPLACES the picture, so the root never fades
// (lessons 109) and nothing may be drawn at x >= SAFE_X, which is where the
// live camera bubble sits.
import React from "react";
import {AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig} from "remotion";
import {C, FONT_HEAD, FONT_BODY} from "./theme";
import {Bg, Grain, Eyebrow} from "./Bg";
import {safeX} from "./stillsafe";

const SAFE_X = safeX(2560);
const N = 20;                    // "by message twenty"
const LEFT = 210, RIGHT = 2430;
const BASE = 1742;               // the floor the columns stand on
const GAP = 16;
const COL = Math.floor((RIGHT - LEFT - GAP * (N - 1)) / N);
const MSG = 15;                  // what you typed this turn
const ANS = 43;                  // the reply, which becomes history
const EX = MSG + ANS;
const TOK_EX = 3000;             // tokens in one exchange, for the counter
const TOK_MSG = 100;

export type CompoundProps = {
  /** seconds into the slot for: axis, turn 1, turn 2, the run to 20, the brace */
  beats?: {axis: number; one: number; two: number; run: number; under: number};
};

const ease = (x: number) => (x < 0.5 ? 4 * x ** 3 : 1 - Math.pow(-2 * x + 2, 3) / 2);

export const Compound: React.FC<CompoundProps> = ({
  beats = {axis: 0.2, one: 1.4, two: 2.9, run: 5.2, under: 11.0},
}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const t = frame / fps;
  const at = (b: number, d = 0.5) =>
    ease(interpolate(t, [b, b + d], [0, 1], {extrapolateLeft: "clamp", extrapolateRight: "clamp"}));

  const head = spring({frame, fps, config: {damping: 20, mass: 0.8, stiffness: 130}});
  const axis = at(beats.axis, 0.7);

  // When each column lands. 1 and 2 are called out individually because the presenter
  // narrates them; 3..20 run fast, because the POINT is the acceleration.
  const RUN_STEP = 0.17;
  const colAt = (i: number) =>
    i === 0 ? beats.one : i === 1 ? beats.two : beats.run + (i - 2) * RUN_STEP;

  const landed = (i: number) =>
    spring({frame: frame - Math.round(colAt(i) * fps), fps,
            config: {damping: 15, mass: 0.62, stiffness: 200}});

  // how many turns are fully up, for the counter and the labels
  let shown = 0;
  for (let i = 0; i < N; i++) if (t >= colAt(i) + 0.16) shown = i + 1;

  let sent = 0;
  for (let i = 0; i < shown; i++) sent += i * TOK_EX + TOK_MSG;

  const under = at(beats.under, 0.8);
  const sliverCall = at(beats.run + (N - 3) * RUN_STEP + 0.5, 0.6);

  const colX = (i: number) => LEFT + i * (COL + GAP);
  const colH = (i: number) => i * EX + MSG;          // (i) past exchanges + your message

  return (
    <AbsoluteFill>
      <Bg />

      {/* ── heading ─────────────────────────────────────────────── */}
      <div style={{position: "absolute", left: 210, top: 190}}>
        <Eyebrow on={head}>The model has no memory</Eyebrow>
        <div style={{
          fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 92, lineHeight: 1.04,
          color: C.paper, letterSpacing: -2, marginTop: 26,
          opacity: head, transform: `translateY(${((1 - head) * 30).toFixed(1)}px)`,
          textShadow: "0 6px 40px rgba(0,0,0,.75)",
        }}>
          EVERY TURN RE-SENDS<br />
          <span style={{color: C.accentLit}}>THE WHOLE CONVERSATION</span>
        </div>
      </div>

      {/* ── the running total, kept clear of the bubble AND of the
             headline, which at 108px ran under it ───────────────── */}
      <div style={{
        position: "absolute", left: 1830, top: 208, width: 600, textAlign: "right",
        opacity: axis,
      }}>
        <div style={{
          fontFamily: FONT_BODY, fontSize: 30, fontWeight: 800, letterSpacing: ".22em",
          textTransform: "uppercase", color: C.mute,
        }}>Tokens sent so far</div>
        <div style={{
          fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 128, lineHeight: 1,
          color: C.paper, marginTop: 8, fontVariantNumeric: "tabular-nums",
          textShadow: `0 0 60px ${C.accent}55`,
        }}>{sent.toLocaleString("en-US")}</div>
        <div style={{
          fontFamily: FONT_BODY, fontSize: 34, fontWeight: 700, color: C.accentLit, marginTop: 4,
        }}>{shown > 0 ? `turn ${shown} of ${N}` : " "}</div>
      </div>

      {/* ── baseline ────────────────────────────────────────────── */}
      <div style={{
        position: "absolute", left: LEFT, top: BASE, height: 4,
        width: (RIGHT - LEFT) * axis, background: `${C.paper}3a`,
      }} />

      {/* ── the columns ─────────────────────────────────────────── */}
      {Array.from({length: N}, (_, i) => {
        const p = Math.min(1, Math.max(0, landed(i)));
        if (p <= 0.001) return null;
        const h = colH(i);
        const x = colX(i);
        // dim history: (i) exchanges, oldest at the bottom
        return (
          <div key={i} style={{
            position: "absolute", left: x, top: BASE - h * p, width: COL, height: h * p,
            display: "flex", flexDirection: "column", justifyContent: "flex-end",
            transformOrigin: "bottom",
          }}>
            {/* your new message: the sliver, always on top, always bright */}
            <div style={{
              position: "absolute", left: 0, top: 0, width: COL, height: Math.max(2, MSG * p),
              background: C.accentLit, boxShadow: `0 0 ${18 * p}px ${C.accentLit}aa`,
            }} />
            {/* everything already paid for */}
            {Array.from({length: i}, (_, k) => (
              <div key={k} style={{
                position: "absolute", left: 0,
                top: MSG + k * EX * 1, width: COL, height: EX - 3,
                background: `rgba(250,250,250,${0.055 + under * 0.05})`,
                borderTop: `1px solid rgba(250,250,250,${0.10 + under * 0.10})`,
                opacity: p,
              }} />
            ))}
          </div>
        );
      })}

      {/* ── turn 1 and turn 2, named as the presenter names them ───────────── */}
      {[0, 1].map((i) => {
        const on = Math.min(1, landed(i)) * (1 - at(beats.run - 0.2, 0.4));
        if (on <= 0.01) return null;
        return (
          <div key={i} style={{
            position: "absolute", left: colX(i) - 40, top: BASE - colH(i) - 108,
            width: 460, opacity: on, transform: `translateY(${((1 - on) * 14).toFixed(1)}px)`,
          }}>
            <div style={{
              fontFamily: FONT_BODY, fontSize: 34, fontWeight: 800, color: C.paper,
              textShadow: "0 3px 20px rgba(0,0,0,.9)",
            }}>{i === 0 ? "just what you typed" : "yours + the answer + the first"}</div>
          </div>
        );
      })}

      {/* ── the callout on the last column's sliver ─────────────── */}
      {/* The leader runs LEFT along the sliver's own height, into the empty
          wedge the staircase leaves above the short columns. Pointing it up
          instead put the label under the headline and the two collided. */}
      {sliverCall > 0.01 && (() => {
        const x = colX(N - 1) + COL / 2;
        const yTop = BASE - colH(N - 1);
        const yRun = yTop - 78;
        const xEnd = 1210;
        return (
          <div style={{position: "absolute", left: 0, top: 0, opacity: sliverCall}}>
            <svg width={SAFE_X} height={2160} style={{position: "absolute", left: 0, top: 0}}>
              <path d={`M ${x} ${yTop - 14} L ${x} ${yRun} L ${xEnd} ${yRun}`}
                    stroke={C.accentLit} strokeWidth={4} fill="none" />
              <circle cx={x} cy={yTop - 8} r={10} fill={C.accentLit} />
            </svg>
            <div style={{
              position: "absolute", left: xEnd - 780, top: yRun - 62,
              width: 760, textAlign: "right",
              fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 58, color: C.accentLit,
              letterSpacing: -0.5, lineHeight: 1.04,
              textShadow: "0 3px 22px rgba(0,0,0,.95)",
            }}>WHAT YOU JUST TYPED</div>
          </div>
        );
      })()}

      {/* ── the brace under the history ─────────────────────────── */}
      {under > 0.01 && (
        <div style={{
          position: "absolute", left: LEFT, top: BASE + 44, width: RIGHT - LEFT, opacity: under,
        }}>
          <div style={{
            height: 3, width: `${(under * 100).toFixed(0)}%`,
            background: `linear-gradient(90deg, transparent, ${C.accentLit}, transparent)`,
          }} />
          <div style={{
            fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 62, color: C.paper,
            marginTop: 26, letterSpacing: -1, textAlign: "center",
            transform: `translateY(${((1 - under) * 18).toFixed(1)}px)`,
            textShadow: "0 4px 26px rgba(0,0,0,.9)",
          }}>
            EVERYTHING UNDER IT IS <span style={{color: C.accentLit}}>ALREADY PAID FOR</span>
          </div>
        </div>
      )}

      <Grain />
    </AbsoluteFill>
  );
};
