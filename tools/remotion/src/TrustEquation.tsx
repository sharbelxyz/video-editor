/**
 * The three pillars as an EQUATION.
 *
 * The review note at 1:11: three boxes pop up as the presenter names them and STAY on screen;
 * when the presenter says "these three numbers don't add up" a plus sign animates in
 * between each; and on "they multiply" the plus ROTATES into a multiply sign.
 * That single rotation is the whole argument - addition becoming multiplication
 * is why the smallest term decides everything.
 *
 * Bottom-anchored add-on, so the presenter's face is never covered (lessons 102).
 */
import React from "react";
import {AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig} from "remotion";
import {C, FONT_BODY, FONT_HEAD} from "./theme";

export type TrustEquationProps = {
  eyebrow: string;
  items: {n: string; label: string}[];
  /** [box1, box2, box3, plusSignsIn, rotateToMultiply] in seconds into the slot */
  beats?: number[];
};

const ease = (x: number) => (x < 0.5 ? 4 * x ** 3 : 1 - Math.pow(-2 * x + 2, 3) / 2);

const BOX_W = 640, BOX_H = 268, OP_W = 140;
const TOTAL = BOX_W * 3 + OP_W * 2;
const LEFT = (3840 - TOTAL) / 2;
const TOP = 1664;   // eyebrow sits at TOP-92; keep it below the 1560 safe line

export const TrustEquation: React.FC<TrustEquationProps> = ({eyebrow, items, beats}) => {
  const frame = useCurrentFrame();
  const {fps, durationInFrames} = useVideoConfig();
  const t = frame / fps;
  const B = beats && beats.length >= 5 ? beats : [0.4, 2.4, 4.4, 9.0, 11.0];

  const IN = spring({frame, fps, config: {damping: 21, mass: 0.8, stiffness: 150}});
  const OUT = 1 - ease(interpolate(frame, [durationInFrames - 20, durationInFrames - 7],
    [0, 1], {extrapolateLeft: "clamp", extrapolateRight: "clamp"}));
  const on = Math.min(IN * 1.35, OUT);
  if (on <= 0.004) return null;

  // the operators fade in on beat 3, then rotate 90deg into a multiply on beat 4
  const opIn = ease(interpolate(t, [B[3], B[3] + 0.45], [0, 1],
    {extrapolateLeft: "clamp", extrapolateRight: "clamp"}));
  const rot = ease(interpolate(t, [B[4], B[4] + 0.7], [0, 1],
    {extrapolateLeft: "clamp", extrapolateRight: "clamp"}));

  return (
    <AbsoluteFill style={{opacity: on}}>
      <div style={{
        position: "absolute", left: LEFT, top: TOP - 92, width: TOTAL,
        fontFamily: FONT_BODY, fontSize: 42, fontWeight: 800, color: C.accentLit,
        letterSpacing: ".26em", paddingLeft: ".26em", textTransform: "uppercase",
        opacity: IN,
      }}>{eyebrow}</div>

      {items.map((it, i) => {
        const p = spring({frame: frame - Math.round(B[i] * fps), fps,
                          config: {damping: 14, mass: 0.7, stiffness: 200}});
        if (p < 0.01) return null;
        const x = LEFT + i * (BOX_W + OP_W);
        return (
          <div key={i} style={{
            position: "absolute", left: x, top: TOP, width: BOX_W, height: BOX_H,
            background: "rgba(8,6,6,.9)", borderTop: `10px solid ${C.accent}`,
            padding: "30px 34px", boxSizing: "border-box",
            opacity: Math.min(1, p * 1.5),
            transform: `translateY(${((1 - Math.min(1, p)) * 46).toFixed(1)}px) `
                     + `scale(${(0.92 + 0.08 * Math.min(1, p)).toFixed(3)})`,
          }}>
            <div style={{fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 58,
                         color: C.accentLit, lineHeight: 1}}>{it.n}</div>
            <div style={{fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 52,
                         color: C.paper, lineHeight: 1.12, marginTop: 16}}>{it.label}</div>
          </div>
        );
      })}

      {/* the two operators, between the boxes */}
      {opIn > 0.01 && [0, 1].map((i) => {
        const cx = LEFT + BOX_W + i * (BOX_W + OP_W) + OP_W / 2;
        return (
          <div key={i} style={{
            position: "absolute", left: cx - OP_W / 2, top: TOP + BOX_H / 2 - OP_W / 2,
            width: OP_W, height: OP_W,
            display: "flex", alignItems: "center", justifyContent: "center",
            opacity: opIn,
            // 0deg is a plus; 45deg is the same glyph read as a multiply
            transform: `rotate(${(rot * 45).toFixed(2)}deg) scale(${(0.7 + 0.3 * opIn).toFixed(3)})`,
          }}>
            <svg width={OP_W} height={OP_W} viewBox="0 0 150 150">
              <rect x="63" y="18" width="24" height="114" rx="3"
                    fill={rot > 0.5 ? C.accentLit : C.paper} />
              <rect x="18" y="63" width="114" height="24" rx="3"
                    fill={rot > 0.5 ? C.accentLit : C.paper} />
            </svg>
          </div>
        );
      })}
    </AbsoluteFill>
  );
};
