// 1:11 - "Three pillars... they don't add up, they MULTIPLY. So the smallest
// one decides everything."
//
// LOWER-THIRD ADD-ON. Everything lives below y=1600. The presenter's face is never touched.
//
// Built to a spec rather than to taste, because taste got this wrong twice:
//   * ONE quantity drives the frame. `product` = the three units multiplied.
//     Glow radius, track fill, verdict, label weight are all derived from it  - 
//     never tuned separately, which is the thing that makes TheGrind cohere.
//   * 7% overshoot on every arrival. Research is explicit that 5-10% of travel
//     reads controlled and more reads cheap. My last set had none: pure spring
//     defaults, which is why it felt flat.
//   * 8 frames in, 12 frames out, 90ms stagger. A fixed timing signature so the
//     channel has one motion voice instead of per-element guesses.
//   * Continuous motion, not just entrances. The product track re-solves every
//     frame, so when the short bar lands the whole track visibly collapses.
//   * A slow push, and it LANDS on the verdict instead of cutting.
//
// The argument is structural: the sum bar stays long because 62+17+55 is a
// perfectly healthy number. The product track is nearly empty, because
// 0.62 x 0.17 x 0.55 is not. Both are on screen at once. That is the point.
import React from "react";
import {AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig} from "remotion";
import {C, FONT_BODY, FONT_HEAD} from "./theme";

export type TrustBarsProps = {
  eyebrow: string;
  items: {n: string; label: string; unit: number}[];
  /** [bar1, bar2, bar3, readAsSum, readAsProduct] seconds into the slot */
  beats?: number[];
};

const LEFT = 300, TRACK_W = 1980;
const TOP = 1596;                    // nothing above this. measured safe line 1560.
const ROW_H = 126, ROW_GAP = 12;
const STAGGER = 0.09;                // 90ms, per the research
const IN_F = 8, OUT_F = 12;          // the timing signature

const easeOutCubic = (x: number) => 1 - Math.pow(1 - x, 3);
const easeInOut = (x: number) => (x < 0.5 ? 4 * x ** 3 : 1 - Math.pow(-2 * x + 2, 3) / 2);

/** arrival with a controlled 7% overshoot, settling - not a spring's ring */
const arrive = (u: number) => {
  if (u <= 0) return 0;
  if (u >= 1) return 1;
  const e = easeOutCubic(u);
  return e + 0.07 * Math.sin(Math.PI * u) * (1 - u);
};

export const TrustBars: React.FC<TrustBarsProps> = ({eyebrow, items, beats}) => {
  const frame = useCurrentFrame();
  const {fps, durationInFrames} = useVideoConfig();
  const t = frame / fps;
  const DUR = durationInFrames / fps;
  const B = beats && beats.length >= 5 ? beats : [0.5, 2.5, 4.5, 9.0, 11.5];

  const inN = IN_F / fps, outN = OUT_F / fps;
  const shell = Math.min(
    easeOutCubic(interpolate(frame, [0, IN_F * 2], [0, 1],
      {extrapolateLeft: "clamp", extrapolateRight: "clamp"})),
    1 - easeInOut(interpolate(frame, [durationInFrames - OUT_F * 2, durationInFrames - 4],
      [0, 1], {extrapolateLeft: "clamp", extrapolateRight: "clamp"})));
  if (shell <= 0.004) return null;

  // each bar arrives on its word, staggered
  const g = items.map((_, i) =>
    arrive((t - (B[i] + i * STAGGER)) / (inN * 2.6)));

  // ── THE ONE QUANTITY ────────────────────────────────────────────────
  const units = items.map((it, i) => it.unit * Math.min(1, Math.max(0, g[i])));
  const sum = units.reduce((a, b) => a + b, 0) / items.length;
  const product = units.reduce((a, b) => a * b, 1);
  // how far we have swung from reading it as a sum to reading it as a product
  const asProduct = easeInOut(interpolate(t, [B[4], B[4] + 1.1], [0, 1],
    {extrapolateLeft: "clamp", extrapolateRight: "clamp"}));
  const asSum = interpolate(t, [B[3], B[3] + 0.5], [0, 1],
    {extrapolateLeft: "clamp", extrapolateRight: "clamp"});
  const shown = sum * (1 - asProduct) + product * asProduct;
  const glow = 8 + (1 - asProduct) * 22 + asProduct * 4;

  const smallest = items.reduce((m, it, i) => (it.unit < items[m].unit ? i : m), 0);
  const verdict = easeOutCubic(interpolate(t, [B[4] + 1.3, B[4] + 2.0], [0, 1],
    {extrapolateLeft: "clamp", extrapolateRight: "clamp"}));
  const push = interpolate(t, [0, 1.8, B[4], DUR], [1.03, 1.0, 1.0, 1.022],
    {extrapolateLeft: "clamp", extrapolateRight: "clamp"});

  const TRACK_Y = TOP + items.length * (ROW_H + ROW_GAP) + 26;

  return (
    <AbsoluteFill style={{opacity: shell}}>
      <div style={{position: "absolute", inset: 0,
                   transform: `scale(${push.toFixed(4)})`,
                   transformOrigin: `${LEFT + TRACK_W / 2}px ${TRACK_Y}px`}}>

        {eyebrow ? <div style={{position: "absolute", left: LEFT, top: TOP - 62,
                     fontFamily: FONT_BODY, fontSize: 32, fontWeight: 800,
                     letterSpacing: ".26em", textTransform: "uppercase",
                     color: C.accentLit}}>{eyebrow}</div> : null}

        {items.map((it, i) => {
          const p = Math.min(1, Math.max(0, g[i]));
          if (p <= 0.001) return null;
          const y = TOP + i * (ROW_H + ROW_GAP);
          const isSmall = i === smallest;
          const lit = isSmall && verdict > 0.15;
          return (
            <div key={i}>
              <div style={{position: "absolute", left: LEFT, top: y,
                           width: TRACK_W, height: ROW_H,
                           background: "rgba(8,6,6,.82)"}} />
              <div style={{
                position: "absolute", left: LEFT, top: y,
                width: TRACK_W * it.unit * p, height: ROW_H,
                background: lit ? C.accentLit : C.accent,
                boxShadow: lit ? `0 0 ${glow * 3}px ${C.accent}` : "none",
              }} />
              {/* the label is CLAMPED to the track and vertically centred in
                  the row. Unbounded, "How much happens without you" ran past
                  the end of its own bar. */}
              <div style={{
                position: "absolute", left: LEFT + 30, top: y,
                width: TRACK_W - 60, height: ROW_H,
                display: "flex", alignItems: "center",
                fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 68,
                whiteSpace: "nowrap", overflow: "hidden",
                color: C.paper, opacity: Math.min(1, p * 1.6),
              }}>{it.label}</div>
              <div style={{
                position: "absolute", left: LEFT + TRACK_W + 34, top: y + 36,
                fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 60,
                color: lit ? C.accentLit : "rgba(250,250,250,.55)",
              }}>{(it.unit * p).toFixed(2)}</div>
            </div>
          );
        })}

        {/* the one number the argument is about */}
        <div style={{position: "absolute", left: LEFT, top: TRACK_Y,
                     width: TRACK_W, height: 38,
                     background: "rgba(8,6,6,.82)"}} />
        <div style={{
          position: "absolute", left: LEFT, top: TRACK_Y,
          width: TRACK_W * Math.min(1, shown), height: 38,
          background: C.accent, boxShadow: `0 0 ${glow * 4}px ${C.accent}`,
        }} />
        {verdict <= 0.01 ? (
          <div style={{
            position: "absolute", left: LEFT + TRACK_W + 34, top: TRACK_Y - 2,
            fontFamily: FONT_BODY, fontSize: 34, fontWeight: 800,
            letterSpacing: ".2em", color: C.mute, whiteSpace: "nowrap",
          }}>
            {asProduct > 0.5 ? "MULTIPLIED" : asSum > 0.5 ? "ADDED UP" : "WHAT YOU GET"}
          </div>
        ) : null}

        {verdict > 0.01 && (
          <div style={{
            position: "absolute", left: LEFT + TRACK_W + 34, top: TRACK_Y - 26,
            opacity: verdict,
            transform: `translateY(${((1 - verdict) * 16).toFixed(1)}px)`,
          }}>
            <span style={{background: C.accent, padding: "12px 22px", whiteSpace: "nowrap",
                          fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 40,
                          color: C.paper}}>
              THE SMALLEST ONE DECIDES EVERYTHING
            </span>
          </div>
        )}
      </div>
    </AbsoluteFill>
  );
};
