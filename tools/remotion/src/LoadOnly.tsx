import React from "react";
import {AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig} from "remotion";
import {Bg, Grain, Eyebrow} from "./Bg";
import {C, FONT_BODY, FONT_HEAD} from "./theme";
import {safeX} from "./stillsafe";

/**
 * "It loads the NAME and the DESCRIPTION of each skill and nothing else."
 *
 * The mechanism: three tall skill files stand on the left. At startup a thin
 * top slice is CUT off each one and flies into the startup buffer on the
 * right; the bodies stay behind and go cold. The one continuous quantity is
 * the lift - the slice's travel, the body's dimming and the buffer's fill are
 * all derived from it.
 *
 * This is the argument the whole section rests on, so it earns a full frame.
 * Opaque: no root fade, nothing at x >= SAFE_X.
 */
export type LoadOnlyProps = {
  eyebrow: string;
  files: {name: string; desc: string}[];
  /** the label on the buffer */
  bufferLabel: string;
  /** the line that lands last */
  verdict: string;
  beats?: number[];
};

const W = 3840, H = 2160, SAFE_X = safeX(2600);
// files 250..1810, buffer 1900..2560: the stage is full and the verdict sits
// under the files rather than in a dead bottom band.
const FX = 250, FY = 470;
const FW = 500, FH = 1180, FGAP = 30;
const SLICE_H = 172;
const BUF_L = 1900, BUF_T = 520, BUF_W = 660;
const ease = (x: number) => (x < 0.5 ? 4 * x ** 3 : 1 - Math.pow(-2 * x + 2, 3) / 2);

export const LoadOnly: React.FC<LoadOnlyProps> = ({
  eyebrow, files, bufferLabel, verdict, beats,
}) => {
  const frame = useCurrentFrame();
  const {fps, durationInFrames} = useVideoConfig();
  const t = frame / fps;
  const head = spring({frame, fps, config: {damping: 20, mass: 0.8, stiffness: 130}});
  const dur = durationInFrames / fps;

  const at = (i: number) => (beats && beats[i] != null ? beats[i] : 1.0 + i * 0.85);

  return (
    <AbsoluteFill>
      <Bg />

      <div style={{position: "absolute", left: FX, top: 300}}>
        <Eyebrow on={head}>{eyebrow}</Eyebrow>
      </div>

      {/* the buffer everything is lifted into: small, and that is the point */}
      <div style={{
        position: "absolute", left: BUF_L, top: BUF_T, width: BUF_W,
        height: files.length * (SLICE_H + 20) + 44,
        border: "4px dashed rgba(250,250,250,.28)", opacity: head,
      }} />
      <div style={{position: "absolute", left: BUF_L, top: BUF_T - 62, opacity: head,
                   fontFamily: FONT_BODY, fontSize: 30, fontWeight: 800, letterSpacing: ".24em",
                   textTransform: "uppercase", color: "rgba(250,250,250,.5)"}}>{bufferLabel}</div>

      {files.map((f, i) => {
        const x = FX + i * (FW + FGAP);
        const t0 = at(i);
        const lift = ease(interpolate(t, [t0, t0 + 1.15], [0, 1],
          {extrapolateLeft: "clamp", extrapolateRight: "clamp"}));
        const arrive = spring({frame, fps, config: {damping: 18, mass: 0.7, stiffness: 150},
                               delay: Math.round((t0 - 0.7) * fps)});
        if (arrive < 0.004) return null;

        // where the slice ends up inside the buffer
        const tx = BUF_L + 20 - x;
        const ty = BUF_T + 22 + i * (SLICE_H + 20) - FY;

        return (
          <React.Fragment key={f.name}>
            {/* the body that STAYS on disk and goes cold */}
            <div style={{
              position: "absolute", left: x, top: FY + SLICE_H, width: FW, height: FH - SLICE_H,
              background: `rgba(250,250,250,${(0.055 - lift * 0.03).toFixed(3)})`,
              border: `2px solid rgba(250,250,250,${(0.20 - lift * 0.13).toFixed(3)})`,
              transform: `translateY(${((1 - arrive) * 60).toFixed(1)}px)`,
              opacity: Math.min(1, arrive * 1.5),
              filter: `saturate(${(1 - lift * 0.8).toFixed(2)})`,
            }}>
              {Array.from({length: 18}).map((_, k) => (
                <div key={k} style={{
                  position: "absolute", left: 34, top: 44 + k * 58,
                  width: FW - 68 - (k % 4) * 60, height: 10,
                  background: `rgba(250,250,250,${(0.26 - lift * 0.19).toFixed(3)})`,
                }} />
              ))}
              <div style={{position: "absolute", left: 34, bottom: 30,
                           fontFamily: FONT_BODY, fontSize: 26, fontWeight: 800,
                           letterSpacing: ".2em", textTransform: "uppercase",
                           color: `rgba(250,250,250,${(0.42 - lift * 0.24).toFixed(3)})`}}>
                the body - stays on disk
              </div>
            </div>

            {/* the slice that IS loaded: name + description, and nothing else */}
            <div style={{
              position: "absolute", left: x, top: FY, width: FW, height: SLICE_H,
              transform: `translate(${(tx * lift).toFixed(1)}px, ${(ty * lift).toFixed(1)}px) ` +
                         `translateY(${((1 - arrive) * 60).toFixed(1)}px) ` +
                         `scale(${(1 + lift * 0.02).toFixed(3)})`,
              background: `linear-gradient(140deg, ${C.accentLit} 0%, ${C.accent} 100%)`,
              border: "3px solid #FF9A78",
              boxShadow: `0 0 ${(20 + lift * 46).toFixed(0)}px ${C.accent}99`,
              opacity: Math.min(1, arrive * 1.5),
              zIndex: 5,
            }}>
              <div style={{position: "absolute", left: 26, top: 24,
                           fontFamily: FONT_BODY, fontSize: 36, fontWeight: 900,
                           color: C.paper, letterSpacing: ".02em"}}>{f.name}</div>
              <div style={{position: "absolute", left: 26, top: 74, width: FW - 52,
                           fontFamily: FONT_BODY, fontSize: 24, fontWeight: 600,
                           lineHeight: "30px", color: "rgba(255,255,255,.86)"}}>{f.desc}</div>
            </div>
          </React.Fragment>
        );
      })}

      <div style={{
        position: "absolute", left: FX, top: FY + FH + 120, width: SAFE_X - FX - 60,
        opacity: ease(interpolate(t, [dur - 3.2, dur - 2.3], [0, 1],
          {extrapolateLeft: "clamp", extrapolateRight: "clamp"})),
        fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 124, lineHeight: "132px",
        color: C.paper, textShadow: "0 6px 30px rgba(0,0,0,.9)",
      }}>{verdict}</div>

      <Grain />
    </AbsoluteFill>
  );
};
