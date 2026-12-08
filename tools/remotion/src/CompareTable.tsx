/**
 * "Here is the comparison between Claude Code and DeepSeek Harness in one
 *  table. Yep, read that last row twice."
 *
 * The production note is explicit: "Build this as a slide and hold it. This is
 * the screenshot people will share." So it is the one graphic in the film
 * designed to be PAUSED - every row legible at a glance, the whole argument in
 * one frame, and it holds rather than playing itself off.
 *
 * Still a mechanism rather than a static card (lessons 172): the one
 * continuous quantity is the SCAN - a line that walks down the table, and each
 * row resolves as it passes. Its left cell arrives grey, its right cell lands
 * in brand red, and a tally at the foot counts the rows already decided. Once
 * the scan reaches the bottom the table HOLDS, and the last row - the MIT
 * licence, which is the one the presenter tells you to read twice - takes the frame's
 * only glow.
 *
 * Opaque full frame: no root fade (lessons 109), nothing at x >= SAFE_X.
 */
import React from "react";
import {AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig} from "remotion";
import {Bg, Grain, Eyebrow} from "./Bg";
import {C, FONT_BODY, FONT_HEAD} from "./theme";
import {safeX} from "./stillsafe";

export type CompareTableProps = {
  eyebrow: string;
  leftName: string;
  rightName: string;
  rows: {label: string; left: string; right: string}[];
  /** [scan starts, scan ends, the last row is called out] */
  beats?: number[];
};

const SAFE_X = safeX(2740), LX = 150;
const ease = (x: number) => (x < 0.5 ? 4 * x ** 3 : 1 - Math.pow(-2 * x + 2, 3) / 2);

export const CompareTable: React.FC<CompareTableProps> = ({
  eyebrow, leftName, rightName, rows, beats,
}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const t = frame / fps;
  const at = (i: number, d: number) => (beats && beats[i] !== undefined ? beats[i] : d);

  const head = spring({frame, fps, config: {damping: 22, mass: 0.9, stiffness: 120}});

  // Geometry is DERIVED from the row count so the table fills the stage
  // whatever it is given - a fixed row height was right for one video's seven
  // rows and wrong for the next (lessons 32).
  const STAGE_W = SAFE_X - LX;
  const TOP = 470;
  const BOTTOM = 1930;
  const HEADER_H = 116;
  const ROW_H = Math.min(190, Math.floor((BOTTOM - TOP - HEADER_H) / rows.length));
  const COL_L = Math.round(STAGE_W * 0.30);
  const COL_W = Math.round((STAGE_W - COL_L) / 2);

  // THE ONE CONTINUOUS QUANTITY: how far the scan has walked down the table.
  const SCAN_FROM = at(0, 0.55), SCAN_TO = at(1, 5.6);
  const scan = ease(interpolate(t, [SCAN_FROM, SCAN_TO], [0, 1],
    {extrapolateLeft: "clamp", extrapolateRight: "clamp"}));
  const scanY = TOP + HEADER_H + (rows.length * ROW_H) * scan;
  const settled = scan >= 0.999;

  // a row is resolved once the scan has passed its middle
  const resolveOf = (i: number) => {
    const mid = (i + 0.55) / rows.length;
    return ease(interpolate(scan, [mid - 0.10, mid + 0.06], [0, 1],
      {extrapolateLeft: "clamp", extrapolateRight: "clamp"}));
  };
  const decided = rows.filter((_, i) => resolveOf(i) > 0.5).length;

  // "read that last row twice"
  const LAST = at(2, SCAN_TO + 0.9);
  const lastCall = ease(interpolate(t, [LAST, LAST + 0.5], [0, 1],
    {extrapolateLeft: "clamp", extrapolateRight: "clamp"}));
  const lastPulse = lastCall * (0.55 + 0.45 * Math.abs(Math.sin((t - LAST) * 3.1)));

  return (
    <AbsoluteFill>
      <Bg />

      <div style={{position: "absolute", left: LX, top: 210}}>
        <Eyebrow on={head}>{eyebrow}</Eyebrow>
      </div>

      {/* column heads */}
      <div style={{
        position: "absolute", left: LX + COL_L, top: TOP, width: COL_W, height: HEADER_H,
        opacity: head, display: "flex", alignItems: "center",
        fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 74, letterSpacing: -1,
        color: "rgba(250,250,250,.60)",
      }}>{leftName}</div>
      <div style={{
        position: "absolute", left: LX + COL_L + COL_W, top: TOP, width: COL_W, height: HEADER_H,
        opacity: head, display: "flex", alignItems: "center",
        fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 74, letterSpacing: -1,
        color: C.paper, textShadow: `0 0 40px ${C.accent}55`,
      }}>{rightName}</div>

      {/* the winning column sits in its own field, so the eye knows where to go */}
      <div style={{
        position: "absolute", left: LX + COL_L + COL_W - 26, top: TOP - 26,
        width: COL_W + 26, height: HEADER_H + rows.length * ROW_H + 40,
        background: "rgba(198,12,12,.10)",
        border: `3px solid ${C.accent}66`, opacity: head,
      }} />

      <div style={{
        position: "absolute", left: LX, top: TOP + HEADER_H - 4,
        width: STAGE_W, height: 5, background: "rgba(250,250,250,.24)", opacity: head,
      }} />

      {rows.map((r, i) => {
        const y = TOP + HEADER_H + i * ROW_H;
        const res = resolveOf(i);
        const isLast = i === rows.length - 1;
        const glow = isLast ? lastPulse : 0;
        return (
          <React.Fragment key={r.label}>
            <div style={{
              position: "absolute", left: LX, top: y, width: STAGE_W, height: ROW_H,
              borderBottom: "2px solid rgba(250,250,250,.09)",
              background: isLast && lastCall > 0.02
                ? `rgba(198,12,12,${0.10 + glow * 0.14})` : "transparent",
              opacity: head,
            }} />
            {/* what is being compared */}
            <div style={{
              position: "absolute", left: LX, top: y, width: COL_L - 40, height: ROW_H,
              display: "flex", alignItems: "center",
              opacity: head * (0.30 + res * 0.70),
              fontFamily: FONT_BODY, fontSize: 46, fontWeight: 800,
              letterSpacing: ".08em", textTransform: "uppercase",
              color: isLast && lastCall > 0.3 ? C.accentLit : "rgba(250,250,250,.62)",
            }}>{r.label}</div>
            {/* the closed answer */}
            <div style={{
              position: "absolute", left: LX + COL_L, top: y, width: COL_W - 40, height: ROW_H,
              display: "flex", alignItems: "center",
              opacity: res * 0.92,
              transform: `translateX(${((1 - res) * -26).toFixed(1)}px)`,
              fontFamily: FONT_BODY, fontSize: 52, fontWeight: 600, lineHeight: "60px",
              color: "rgba(250,250,250,.52)",
            }}>{r.left}</div>
            {/* the open answer */}
            <div style={{
              position: "absolute", left: LX + COL_L + COL_W, top: y, width: COL_W - 40, height: ROW_H,
              display: "flex", alignItems: "center", gap: 22,
              opacity: res,
              transform: `translateX(${((1 - res) * 26).toFixed(1)}px)`,
            }}>
              <div style={{
                width: 18, height: 18, flex: "0 0 auto", background: C.accentLit,
                boxShadow: `0 0 ${14 + glow * 30}px ${C.accent}`,
              }} />
              <span style={{
                fontFamily: FONT_BODY, fontSize: 52, fontWeight: 700, lineHeight: "60px",
                color: C.paper,
                textShadow: glow > 0.05 ? `0 0 ${24 + glow * 46}px ${C.accent}` : "none",
              }}>{r.right}</span>
            </div>
          </React.Fragment>
        );
      })}

      {/* the scan line: the quantity, drawn. It parks at the foot when done. */}
      <div style={{
        position: "absolute", left: LX, top: scanY - 3, width: STAGE_W, height: 6,
        background: settled ? "rgba(198,12,12,.35)" : C.accentLit,
        boxShadow: settled ? "none" : `0 0 44px ${C.accent}`,
        opacity: head,
      }} />

      {/* the tally, derived from the same scan */}
      <div style={{
        position: "absolute", left: LX, top: TOP + HEADER_H + rows.length * ROW_H + 46,
        display: "flex", alignItems: "center", gap: 26, opacity: head,
      }}>
        <div style={{display: "flex", gap: 9}}>
          {rows.map((_, i) => (
            <div key={i} style={{
              width: 46, height: 10,
              background: i < decided ? C.accent : "rgba(250,250,250,.16)",
              boxShadow: i < decided ? `0 0 14px ${C.accent}88` : "none",
            }} />
          ))}
        </div>
        <div style={{
          fontFamily: FONT_BODY, fontSize: 36, fontWeight: 800,
          letterSpacing: ".18em", textTransform: "uppercase", color: C.accentLit,
        }}>{decided} / {rows.length}</div>
      </div>

      <Grain />
    </AbsoluteFill>
  );
};
