/**
 * "Claude Code is a harness where somebody else made every decision inside it
 *  and then closed those decisions. DeepSeek Harness ships the same job with
 *  every one of those decisions still open while it is running."
 *
 * The argument is not two lists, it is one thing happening to two identical
 * boards. Both start the same: the same six decisions, the same switches. Then
 * a pane of glass comes DOWN over the left board and seals; the right board
 * stays live and its switches keep throwing, one after another, for as long as
 * the scene runs.
 *
 * The one continuous quantity is the SEAL - how far the glass has fallen. The
 * left board's dimming, the lock's closing, the frost on the pane and the
 * right board's licence to keep switching are all derived from it. After the
 * seal lands, the right board is STILL moving, which is the entire point: one
 * of them is running and can still change.
 *
 * Opaque full frame: no root fade (lessons 109), nothing at x >= SAFE_X.
 */
import React from "react";
import {AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig} from "remotion";
import {Bg, Grain, Eyebrow} from "./Bg";
import {C, FONT_BODY, FONT_HEAD} from "./theme";
import {safeX} from "./stillsafe";

export type DecisionsProps = {
  eyebrow: string;
  rows: string[];
  leftTag: string;
  leftVerdict: string;
  rightTag: string;
  rightVerdict: string;
  /** [board arrives, seal falls, right board starts throwing] */
  beats?: number[];
};

const SAFE_X = safeX(2740), LX = 200;
const ease = (x: number) => (x < 0.5 ? 4 * x ** 3 : 1 - Math.pow(-2 * x + 2, 3) / 2);

const GAP = 90;
const BOARD_W = Math.floor((SAFE_X - LX - GAP) / 2);
const TOP = 560;
const ROW_H = 186;

export const Decisions: React.FC<DecisionsProps> = ({
  eyebrow, rows, leftTag, leftVerdict, rightTag, rightVerdict, beats,
}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const t = frame / fps;
  const at = (i: number, d: number) => (beats && beats[i] !== undefined ? beats[i] : d);

  const head = spring({frame, fps, config: {damping: 22, mass: 0.9, stiffness: 120}});
  const arrive = ease(interpolate(t, [at(0, 0.35), at(0, 0.35) + 0.75], [0, 1],
    {extrapolateLeft: "clamp", extrapolateRight: "clamp"}));

  // THE ONE CONTINUOUS QUANTITY: how far the glass has fallen over the left board.
  const SEAL_AT = at(1, 3.2);
  const seal = ease(interpolate(t, [SEAL_AT, SEAL_AT + 1.05], [0, 1],
    {extrapolateLeft: "clamp", extrapolateRight: "clamp"}));

  // the right board keeps throwing switches for the whole scene, on its own
  // clock, so that between beats something is genuinely moving
  const LIVE_AT = at(2, SEAL_AT + 0.6);
  const livePhase = Math.max(0, t - LIVE_AT);
  const throwOf = (i: number) => {
    // each row toggles on its own period, staggered, never all at once
    const period = 2.1 + (i % 3) * 0.55;
    const off = i * 0.42;
    const x = (livePhase - off) / period;
    if (x <= 0) return 0;
    const cyc = x - Math.floor(x);
    return ease(cyc < 0.5 ? cyc * 2 : (1 - cyc) * 2);
  };

  const BOARD_H = rows.length * ROW_H + 60;

  const Board: React.FC<{x: number; live: boolean}> = ({x, live}) => (
    <>
      <div style={{
        position: "absolute", left: x, top: TOP, width: BOARD_W, height: BOARD_H,
        background: "rgba(250,250,250,.045)",
        border: `3px solid ${live ? C.accent : "rgba(250,250,250,.16)"}`,
        boxShadow: live ? `0 0 60px ${C.accent}33, 0 30px 90px rgba(0,0,0,.7)`
                        : "0 30px 90px rgba(0,0,0,.7)",
        opacity: arrive,
        transform: `translateY(${((1 - arrive) * 40).toFixed(1)}px)`,
      }} />
      {rows.map((r, i) => {
        const th = live ? throwOf(i) : 0;
        const dim = live ? 1 : 1 - seal * 0.62;
        return (
          <div key={r} style={{
            position: "absolute", left: x + 34, top: TOP + 30 + i * ROW_H,
            width: BOARD_W - 68, height: ROW_H - 14,
            display: "flex", alignItems: "center", gap: 28,
            opacity: arrive * dim,
            borderTop: i ? "2px solid rgba(250,250,250,.09)" : "none",
          }}>
            {/* the switch. On the sealed board it never moves again. */}
            <div style={{
              width: 146, height: 68, flex: "0 0 auto",
              background: live ? `rgba(198,12,12,${0.20 + th * 0.55})` : "rgba(250,250,250,.07)",
              border: `3px solid ${live ? C.accentLit : "rgba(250,250,250,.20)"}`,
              position: "relative",
              boxShadow: live && th > 0.5 ? `0 0 ${18 + th * 30}px ${C.accent}` : "none",
            }}>
              <div style={{
                position: "absolute", top: 7, left: 7 + (live ? th * 72 : 0),
                width: 58, height: 46,
                background: live ? C.accentLit : "rgba(250,250,250,.34)",
              }} />
            </div>
            <div style={{
              fontFamily: FONT_BODY, fontSize: 60, fontWeight: 700,
              color: live ? C.paper : "rgba(250,250,250,.62)", whiteSpace: "nowrap",
            }}>{r}</div>
          </div>
        );
      })}
    </>
  );

  const LEFT_X = LX, RIGHT_X = LX + BOARD_W + GAP;

  return (
    <AbsoluteFill>
      <Bg />

      <div style={{position: "absolute", left: LX, top: 300}}>
        <Eyebrow on={head}>{eyebrow}</Eyebrow>
      </div>

      {/* the two column tags */}
      {[[LEFT_X, leftTag, false], [RIGHT_X, rightTag, true]].map(([x, tag, live]) => (
        <div key={String(tag)} style={{
          position: "absolute", left: x as number, top: 386, width: BOARD_W,
          opacity: arrive,
          fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 88, letterSpacing: -1,
          color: live ? C.paper : "rgba(250,250,250,.58)",
          textShadow: "0 4px 26px rgba(0,0,0,.85)",
        }}>{tag as string}</div>
      ))}

      <Board x={LEFT_X} live={false} />
      <Board x={RIGHT_X} live={true} />

      {/* THE GLASS falling over the left board. This is the quantity. */}
      <div style={{
        position: "absolute", left: LEFT_X - 12, top: TOP - 12,
        width: BOARD_W + 24, height: (BOARD_H + 24) * seal,
        background: "linear-gradient(180deg, rgba(140,150,165,.30) 0%, rgba(90,100,115,.20) 70%, rgba(200,210,225,.42) 100%)",
        borderBottom: seal > 0.02 && seal < 0.999
          ? "6px solid rgba(220,230,245,.75)" : "none",
        boxShadow: seal > 0.02 ? "0 14px 60px rgba(0,0,0,.6)" : "none",
        // NO backdrop-filter. At 3840x2160 a blurred backdrop costs Chromium
        // several seconds PER FRAME - this composition alone was pulling a
        // 12-core machine to a load average of 41 and would have taken well
        // over an hour on its own. The pane reads as glass from the gradient,
        // the frost lines and the fact that the rows underneath dim as it
        // falls; the blur was adding almost nothing at this scale. It is also
        // the element lessons 49 and 58 warn about, because the filter clamps
        // at the element box and leaves a hard edge the mask cannot hide.
        overflow: "hidden",
      }}>
        {/* frost, so the pane reads as glass rather than a grey rectangle */}
        <div style={{
          position: "absolute", inset: 0, opacity: 0.5,
          backgroundImage: `repeating-linear-gradient(58deg, rgba(255,255,255,.10) 0px, rgba(255,255,255,.10) 2px, transparent 2px, transparent 34px)`,
        }} />
      </div>

      {/* the lock, closing as the pane lands */}
      {seal > 0.35 ? (
        <div style={{
          position: "absolute", left: LEFT_X + BOARD_W / 2 - 100, top: TOP + BOARD_H / 2 - 120,
          opacity: (seal - 0.35) / 0.65,
          transform: `scale(${(0.7 + ((seal - 0.35) / 0.65) * 0.3).toFixed(3)})`,
        }}>
          <svg width={200} height={240} viewBox="0 0 70 84">
            <path d={`M20 ${36 - (1 - seal) * 8} v-12 a15 15 0 0 1 30 0 v${12 + (1 - seal) * 8}`}
                  fill="none" stroke="rgba(235,242,255,.92)" strokeWidth={7} />
            <rect x={8} y={36} width={54} height={44} fill="rgba(235,242,255,.92)" />
          </svg>
        </div>
      ) : null}

      {/* the two verdicts */}
      {[[LEFT_X, leftVerdict, false], [RIGHT_X, rightVerdict, true]].map(([x, v, live]) => (
        <div key={String(v)} style={{
          position: "absolute", left: x as number, top: TOP + BOARD_H + 66, width: BOARD_W,
          opacity: live ? Math.min(1, seal * 1.4) : Math.min(1, seal * 1.4),
          fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 104, lineHeight: "112px",
          letterSpacing: -1,
          color: live ? C.accentLit : "rgba(250,250,250,.55)",
          textShadow: live ? `0 0 46px ${C.accent}66` : "none",
        }}>{v as string}</div>
      ))}

      <Grain />
    </AbsoluteFill>
  );
};
