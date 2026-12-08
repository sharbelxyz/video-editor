import React from "react";
import {AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig} from "remotion";
import {Bg, Grain, Eyebrow} from "./Bg";
import {C, FONT_BODY, FONT_HEAD} from "./theme";
import {safeX} from "./stillsafe";

/**
 * "Those tokens did not come off my card. They came off my LIMITS. That is the
 *  five hour wall, and that is the part you actually feel."
 *
 * The mechanism: a five-hour window runs left to right and a wall stands at its
 * end. The bar advances continuously; the oversized skill takes a bite out of
 * it on every turn, so the bar reaches the wall long before the window does.
 * The one continuous quantity is the burn - the bar, the counter, the heat on
 * the wall and the moment of impact all come off it.
 *
 * Opaque full frame; nothing at x >= SAFE_X.
 */
export type WallProps = {
  eyebrow: string;
  /** the big number that lands, already formatted */
  figure: string;
  figureLabel: string;
  wallLabel: string;
  verdict: string;
  /** fraction of the window at which the bar hits the wall */
  hitAt?: number;
  beats?: number[];
};

const W = 3840, H = 2160, SAFE_X = safeX(2600);
const LX = 260;
const BAR_T = 1000, BAR_H = 380;
const BAR_W = SAFE_X - LX - 260;
const WALL_W = 40;
const ease = (x: number) => (x < 0.5 ? 4 * x ** 3 : 1 - Math.pow(-2 * x + 2, 3) / 2);

export const Wall: React.FC<WallProps> = ({
  eyebrow, figure, figureLabel, wallLabel, verdict, hitAt = 0.72, beats,
}) => {
  const frame = useCurrentFrame();
  const {fps, durationInFrames} = useVideoConfig();
  const t = frame / fps;
  const dur = durationInFrames / fps;
  const head = spring({frame, fps, config: {damping: 20, mass: 0.8, stiffness: 130}});

  const bBurn = beats?.[0] ?? 0.9;
  const bHit = beats?.[1] ?? Math.max(bBurn + 1.8, dur - 3.4);

  // THE quantity: how much of the window has been burned, 0..1
  const burn = ease(interpolate(t, [bBurn, bHit], [0, 1],
    {extrapolateLeft: "clamp", extrapolateRight: "clamp"}));

  const wallX = LX + BAR_W * hitAt;
  const fillW = BAR_W * hitAt * burn;

  // the impact: a short shake and a flare, derived from crossing 1.0
  const since = t - bHit;
  const impact = since >= 0 && since < 0.55
    ? Math.exp(-since * 9) * Math.sin(since * 58) : 0;

  return (
    <AbsoluteFill>
      <Bg />

      <div style={{position: "absolute", left: LX, top: 380}}>
        <Eyebrow on={head}>{eyebrow}</Eyebrow>
      </div>

      {/* the figure that caused it */}
      <div style={{position: "absolute", left: LX, top: 470, opacity: head}}>
        <div style={{display: "flex", alignItems: "flex-end", gap: 30}}>
          <div style={{fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 300, lineHeight: "262px",
                       color: C.accentLit, textShadow: `0 0 60px ${C.accent}66`}}>{figure}</div>
          <div style={{paddingBottom: 40, maxWidth: 1100,
                       fontFamily: FONT_BODY, fontSize: 46, fontWeight: 700,
                       lineHeight: "56px", color: "rgba(250,250,250,.66)"}}>{figureLabel}</div>
        </div>
      </div>

      {/* the five hour window */}
      <div style={{position: "absolute", left: LX + impact * 14, top: BAR_T, width: BAR_W,
                   height: BAR_H, border: "4px solid rgba(250,250,250,.26)", opacity: head}} />

      {/* the burn */}
      <div style={{
        position: "absolute", left: LX + 4 + impact * 14, top: BAR_T + 4,
        width: Math.max(0, fillW - 8), height: BAR_H - 8,
        background: `linear-gradient(90deg, ${C.accentDeep} 0%, ${C.accentLit} 100%)`,
        boxShadow: `0 0 ${(30 + burn * 60).toFixed(0)}px ${C.accent}aa`,
      }} />

      {/* the hour ticks, drawn ON TOP of the fill: under it, only the hours the presenter
          never gets to use were legible, which is the opposite of the point */}
      {Array.from({length: 4}).map((_, i) => (
        <div key={i} style={{
          position: "absolute", left: LX + (BAR_W / 5) * (i + 1) + impact * 14, top: BAR_T,
          width: 3, height: BAR_H, background: "rgba(250,250,250,.30)", opacity: head,
          zIndex: 4,
        }} />
      ))}

      {/* the wall */}
      <div style={{
        position: "absolute", left: wallX + impact * 26, top: BAR_T - 60,
        width: WALL_W, height: BAR_H + 120,
        background: C.paper,
        boxShadow: `0 0 ${(20 + burn * 90).toFixed(0)}px rgba(255,255,255,${(0.2 + burn * 0.5).toFixed(2)})`,
        opacity: head,
      }} />
      <div style={{
        position: "absolute", left: wallX - 250, top: BAR_T + BAR_H + 118, width: 620,
        textAlign: "center", opacity: head,
        fontFamily: FONT_BODY, fontSize: 34, fontWeight: 800, letterSpacing: ".22em", whiteSpace: "nowrap",
        textTransform: "uppercase", color: burn > 0.95 ? C.accentLit : "rgba(250,250,250,.55)",
      }}>{wallLabel}</div>

      {/* what is left of the window, greyed: the part you never get to use */}
      <div style={{
        position: "absolute", left: wallX + WALL_W, top: BAR_T + 4,
        width: LX + BAR_W - wallX - WALL_W - 4, height: BAR_H - 8,
        background: `repeating-linear-gradient(58deg, rgba(250,250,250,.07) 0 3px, transparent 3px 22px)`,
        opacity: head,
      }} />

      <div style={{position: "absolute", left: LX + BAR_W + 30, top: BAR_T - 56, opacity: head,
                   fontFamily: FONT_BODY, fontSize: 28, fontWeight: 800, letterSpacing: ".2em",
                   textTransform: "uppercase", color: "rgba(250,250,250,.4)"}}>5 hrs</div>

      <div style={{
        position: "absolute", left: LX, top: BAR_T + BAR_H + 330, width: SAFE_X - LX - 60,
        opacity: ease(interpolate(t, [bHit + 0.1, bHit + 0.8], [0, 1],
          {extrapolateLeft: "clamp", extrapolateRight: "clamp"})),
        fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 124, lineHeight: "132px",
        color: C.paper, textShadow: "0 6px 30px rgba(0,0,0,.9)",
      }}>{verdict}</div>

      <Grain />
    </AbsoluteFill>
  );
};
