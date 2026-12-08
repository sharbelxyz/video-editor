/**
 * A precondition checklist that TICKS as the presenter says each line.
 *
 * The review note at 6:01: the rows were popping up before the presenter said them, and "since
 * this is a checklist, it would be helpful to animate it as such". The first
 * half is a beat problem (the plan entry now word-locks it through rebeat);
 * this component is the second half - each row arrives greyed with an empty
 * box, then the box fills and ticks on its own beat.
 *
 * Lower-third add-on: it sits over the presenter's face, so it is anchored to the BOTTOM
 * edge rather than positioned from the top, which is correct at every shot
 * size (lessons 102).
 */
import React from "react";
import {AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig} from "remotion";
import {C, FONT_BODY, FONT_HEAD} from "./theme";

export type ChecklistProps = {
  eyebrow: string;
  items: string[];
  /** seconds into the slot at which each row ticks */
  beats?: number[];
  step?: number;
  lead?: number;
};

const ease = (x: number) => (x < 0.5 ? 4 * x ** 3 : 1 - Math.pow(-2 * x + 2, 3) / 2);

export const Checklist: React.FC<ChecklistProps> = ({
  eyebrow, items, beats, step = 1.6, lead = 0.35,
}) => {
  const frame = useCurrentFrame();
  const {fps, durationInFrames} = useVideoConfig();
  const at = (i: number) => (beats && beats[i] !== undefined ? beats[i] : lead + i * step);

  const IN = spring({frame, fps, config: {damping: 21, mass: 0.8, stiffness: 150}});
  const OUT = 1 - ease(interpolate(frame, [durationInFrames - 20, durationInFrames - 7],
    [0, 1], {extrapolateLeft: "clamp", extrapolateRight: "clamp"}));
  const on = Math.min(IN * 1.35, OUT);
  if (on <= 0.004) return null;

  const ROW_H = 108, GAP = 16;
  const H = items.length * ROW_H + (items.length - 1) * GAP;

  return (
    <AbsoluteFill>
      <div style={{
        position: "absolute", left: 300, bottom: 120, width: 2180, opacity: on,
        transform: `translateY(${((1 - IN) * 34).toFixed(1)}px)`,
      }}>
        <div style={{
          fontFamily: FONT_BODY, fontSize: 40, fontWeight: 800, color: C.accentLit,
          letterSpacing: ".26em", paddingLeft: ".26em", textTransform: "uppercase",
          marginBottom: 26,
        }}>{eyebrow}</div>

        <div style={{height: H, position: "relative"}}>
          {items.map((label, i) => {
            const t = frame / fps;
            const p = spring({frame: frame - Math.round(at(i) * fps), fps,
                              config: {damping: 16, mass: 0.7, stiffness: 180}});
            if (p < 0.01) return null;
            // the tick draws just after the row lands
            const tick = ease(interpolate(t, [at(i) + 0.18, at(i) + 0.52], [0, 1],
              {extrapolateLeft: "clamp", extrapolateRight: "clamp"}));
            return (
              <div key={i} style={{
                position: "absolute", top: i * (ROW_H + GAP), left: 0, right: 0,
                height: ROW_H, display: "flex", alignItems: "center", gap: 34,
                background: "rgba(8,6,6,.88)",
                borderLeft: `10px solid ${tick > 0.5 ? C.accent : "rgba(250,250,250,.22)"}`,
                padding: "0 34px",
                opacity: Math.min(1, p * 1.4),
                transform: `translateX(${((1 - Math.min(1, p)) * -34).toFixed(1)}px)`,
              }}>
                {/* the box, then the tick drawn into it */}
                <div style={{
                  width: 56, height: 56, flex: "0 0 auto", position: "relative",
                  border: `4px solid ${tick > 0.02 ? C.accent : "rgba(250,250,250,.35)"}`,
                  background: tick > 0.5 ? C.accent : "transparent",
                }}>
                  <svg width="56" height="56" viewBox="0 0 56 56"
                       style={{position: "absolute", left: -4, top: -4}}>
                    <path d="M12 29 L23 40 L44 17" fill="none" stroke={C.paper}
                          strokeWidth={7} strokeLinecap="square"
                          strokeDasharray={70} strokeDashoffset={70 - 70 * tick} />
                  </svg>
                </div>
                <div style={{
                  fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 62,
                  color: tick > 0.5 ? C.paper : "rgba(250,250,250,.62)",
                }}>{label}</div>
              </div>
            );
          })}
        </div>
      </div>
    </AbsoluteFill>
  );
};
