import React from "react";
import {AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig} from "remotion";
import {C, FONT_BODY, FONT_HEAD} from "./theme";

/**
 * A numbered list that builds one row per spoken item.
 *
 * `at` is seconds from the start of the slot, taken from the cut's own word
 * timings, so each row lands on the word that names it. A fixed stagger drifts
 * out of step within two items and then reads as lag.
 *
 * Lives in the LEFT of frame and stops well clear of the camera bubble's
 * reserved rect on the right (lessons.md 28). Rows are struck through as the
 * list completes, because the point of this enumeration is that it is the work
 * the presenter does NOT want to do by hand.
 */
export type TaskListProps = {
  eyebrow: string;
  items: {n: number; label: string; at: number}[];
  /** MEASURED onsets from rebeat.py, one per item. These WIN over each item's
   *  own `at`, which is only the hand-written fallback: a component that reads
   *  `at` while Root passes `beats` ignores the measurement silently and every
   *  log line still says the beats were written (lessons 140, 141). */
  beats?: number[];
  /** seconds into the slot at which the whole list gets struck through */
  strikeAt?: number;
};

export const TaskList: React.FC<TaskListProps> = ({eyebrow, items: rawItems, beats, strikeAt}) => {
  const items = rawItems.map((it, i) => ({...it, at: beats?.[i] ?? it.at}));
  const frame = useCurrentFrame();
  const {fps, durationInFrames} = useVideoConfig();
  const t = frame / fps;

  const ease = (x: number) => (x < 0.5 ? 4 * x ** 3 : 1 - Math.pow(-2 * x + 2, 3) / 2);
  const head = spring({frame, fps, config: {damping: 20, mass: 0.8, stiffness: 130}});
  const out = 1 - ease(interpolate(frame, [durationInFrames - 15, durationInFrames - 3], [0, 1],
    {extrapolateLeft: "clamp", extrapolateRight: "clamp"}));

  return (
    <AbsoluteFill style={{opacity: out}}>
      {/* ANCHORED TO THE BOTTOM EDGE, in two columns.
          y=1180 was chosen against the old "lower third is safe" rule, and the
          presenter reported it "literally covers my face" - that rule was
          derived from WIDE shots, and in a close-up the presenter's chin reaches y~1570
          and the presenter's collar y~1700. Bottom-anchoring is correct at any shot size
          because the very bottom of frame is chest in a close-up and empty in
          a wide. lessons.md 23 and 102. */}
      <div style={{position: "absolute", left: 190, bottom: 60, width: 2560}}>
        <div style={{
          fontFamily: FONT_BODY, fontSize: 36, fontWeight: 700,
          letterSpacing: `${(0.3 + (1 - head) * 0.3).toFixed(3)}em`,
          textTransform: "uppercase", color: C.accentLit, opacity: head,
          textShadow: "0 3px 24px rgba(0,0,0,.9)", marginBottom: 22,
        }}>{eyebrow}</div>

        <div style={{
          display: "grid",
          gridTemplateColumns: "1fr 1fr",
          columnGap: 80, rowGap: 12,
        }}>
        {items.map((it) => {
          const p = spring({
            frame: frame - Math.round(it.at * fps), fps,
            config: {damping: 14, mass: 0.6, stiffness: 180},
          });
          if (p < 0.01) return null;
          const strike = strikeAt === undefined ? 0
            : ease(interpolate(t, [strikeAt, strikeAt + 0.7], [0, 1],
                {extrapolateLeft: "clamp", extrapolateRight: "clamp"}));
          return (
            <div key={it.n} style={{
              display: "flex", alignItems: "center", gap: 26,
              opacity: Math.min(1, p * 1.5) * (1 - strike * 0.45),
              transform: `translateX(${((1 - p) * -34).toFixed(1)}px)`,
            }}>
              <div style={{
                width: 86, height: 86, flexShrink: 0,
                background: C.accentDeep, border: `3px solid ${C.accent}`,
                display: "flex", alignItems: "center", justifyContent: "center",
                fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 46, color: C.paper,
              }}>{it.n}</div>
              <div style={{position: "relative"}}>
                <div style={{
                  fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 78,
                  color: C.paper, letterSpacing: "-.01em",
                  textShadow: "0 4px 30px rgba(0,0,0,.95)",
                }}>{it.label}</div>
                {/* the strike grows left to right rather than appearing */}
                <div style={{
                  position: "absolute", left: 0, top: "54%", height: 7,
                  width: `${(strike * 100).toFixed(1)}%`,
                  background: C.accentLit, boxShadow: `0 0 22px ${C.accentLit}`,
                }} />
              </div>
            </div>
          );
        })}
        </div>
      </div>
    </AbsoluteFill>
  );
};
