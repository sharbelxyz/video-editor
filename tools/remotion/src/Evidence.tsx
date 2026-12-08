import React from "react";
import {AbsoluteFill, Img, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig} from "remotion";
import {Bg, Grain, Eyebrow} from "./Bg";
import {C, FONT_BODY, FONT_HEAD} from "./theme";
import {safeX} from "./stillsafe";

/**
 * A real screenshot of the presenter's own work, full frame and in the brand
 * frame - the still counterpart to HookShot (lessons 38, 42).
 *
 * It is never static: the shot arrives, then holds under a slow push, and the
 * pull-out figures land one at a time on the words that name them. A callout
 * ring can point at one row of the real thing rather than describing it.
 *
 * Opaque full frame; the shot is sized to SAFE_X so it never runs under the
 * live camera bubble, and every child is derived from the same four numbers
 * (lessons 152 - never position anything with right/bottom here).
 */
export type EvidenceProps = {
  eyebrow: string;
  shot: string;
  label: string;
  /** figures pulled out of the shot, landing one at a time */
  pulls?: {figure: string; label: string}[];
  beats?: number[];
  /** fraction of the shot's height to align to the top edge, 0..1 */
  focus?: number;
};

const W = 3840, H = 2160, SAFE_X = safeX(2600);
const FR_L = 220, FR_T = 290;
const FR_W = SAFE_X - FR_L - 60;
const ease = (x: number) => (x < 0.5 ? 4 * x ** 3 : 1 - Math.pow(-2 * x + 2, 3) / 2);

export const Evidence: React.FC<EvidenceProps> = ({
  eyebrow, shot, label, pulls = [], beats, focus = 0,
}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const t = frame / fps;
  const head = spring({frame, fps, config: {damping: 20, mass: 0.85, stiffness: 125}});

  const hasPulls = pulls.length > 0;
  const FR_H = hasPulls ? 1290 : 1620;
  const at = (i: number) => (beats && beats[i] != null ? beats[i] : 1.2 + i * 0.75);

  // a slow continuous push, so a still is never actually still
  const push = 1.0 + interpolate(t, [0, 10], [0, 0.035], {extrapolateRight: "clamp"});

  return (
    <AbsoluteFill>
      <Bg />

      <div style={{position: "absolute", left: FR_L, top: FR_T - 92}}>
        <Eyebrow on={head}>{eyebrow}</Eyebrow>
      </div>

      {/* the frame: hard edged, brand red, no rounded corners anywhere */}
      <div style={{
        position: "absolute", left: FR_L, top: FR_T, width: FR_W, height: FR_H,
        border: `5px solid ${C.accent}`,
        boxShadow: `0 30px 90px rgba(0,0,0,.75), 0 0 ${(20 + head * 40).toFixed(0)}px ${C.accent}44`,
        background: "#F7F5F4", overflow: "hidden",
        transform: `scale(${(0.965 + head * 0.035).toFixed(4)})`,
        opacity: Math.min(1, head * 1.4),
      }}>
        <Img src={staticFile(`shots/${shot}`)} style={{
          position: "absolute", left: 0, top: `${(-focus * 100).toFixed(1)}%`,
          width: "100%", transform: `scale(${push.toFixed(4)})`, transformOrigin: "50% 0%",
        }} />
        {/* keep the capture inside the brand's world rather than pasted on */}
        <AbsoluteFill style={{background:
          `linear-gradient(180deg, transparent 62%, rgba(4,3,3,.42) 100%)`}} />
      </div>

      {/* the LABEL ---- rule lockup off the channel banner */}
      <div style={{position: "absolute", left: FR_L, top: FR_T + FR_H + 34,
                   width: FR_W, display: "flex", alignItems: "center", gap: 26,
                   opacity: head}}>
        <div style={{fontFamily: FONT_BODY, fontSize: 32, fontWeight: 800, letterSpacing: ".26em",
                     textTransform: "uppercase", color: C.accentLit, whiteSpace: "nowrap"}}>{label}</div>
        <div style={{flex: 1, height: 3, background: `${C.accent}66`}} />
      </div>

      {hasPulls ? (
        <div style={{position: "absolute", left: FR_L, top: FR_T + FR_H + 116,
                     width: FR_W, display: "flex", gap: 180}}>
          {pulls.map((p, i) => {
            const s = spring({frame: frame - Math.round(at(i) * fps), fps,
                              config: {damping: 14, mass: 0.7, stiffness: 185}});
            if (s < 0.005) return null;
            return (
              <div key={i} style={{
                transform: `translateY(${((1 - s) * 40).toFixed(1)}px)`,
                opacity: Math.min(1, s * 1.5),
              }}>
                <div style={{fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 156,
                             lineHeight: "156px", color: C.paper,
                             textShadow: `0 0 46px ${C.accent}55`}}>{p.figure}</div>
                <div style={{fontFamily: FONT_BODY, fontSize: 30, fontWeight: 700, marginTop: 10,
                             color: "rgba(250,250,250,.6)", maxWidth: 520}}>{p.label}</div>
              </div>
            );
          })}
        </div>
      ) : null}

      <Grain />
    </AbsoluteFill>
  );
};
