/**
 * 11:44 - "What I Would Not Do", as a running count.
 *
 * The review note: "as I'm listing them number 1 to 4, animate the number we're on and
 * keep that number until the next number comes on, and animate the title of
 * that number for the first few seconds."
 *
 * So exactly that: one big numeral that swaps on each "number two / number
 * three / and finally four", holds until the next one, and a title that writes
 * in beside it and then recedes to a dim line so the numeral owns the frame
 * between beats. Four separate MythCards could not do this - the count has to
 * be continuous to read as a count.
 *
 * Bottom-anchored add-on: the presenter's face stays (lessons 102).
 */
import React from "react";
import {AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig} from "remotion";
import {C, FONT_BODY, FONT_HEAD} from "./theme";

export type CountListProps = {
  eyebrow: string;
  items: string[];
  /** seconds into the slot at which each number takes over */
  beats?: number[];
  /** how long the title stays lit before it recedes */
  titleHold?: number;
  step?: number;
  lead?: number;
};

const ease = (x: number) => (x < 0.5 ? 4 * x ** 3 : 1 - Math.pow(-2 * x + 2, 3) / 2);

export const CountList: React.FC<CountListProps> = ({
  eyebrow, items, beats, titleHold = 3.2, step = 9, lead = 0.4,
}) => {
  const frame = useCurrentFrame();
  const {fps, durationInFrames} = useVideoConfig();
  const t = frame / fps;
  const at = (i: number) => (beats && beats[i] !== undefined ? beats[i] : lead + i * step);

  const IN = spring({frame, fps, config: {damping: 21, mass: 0.8, stiffness: 150}});
  const OUT = 1 - ease(interpolate(frame, [durationInFrames - 22, durationInFrames - 8],
    [0, 1], {extrapolateLeft: "clamp", extrapolateRight: "clamp"}));
  const on = Math.min(IN * 1.35, OUT);
  if (on <= 0.004) return null;

  // which item we are on: the last beat that has passed
  let cur = -1;
  for (let i = 0; i < items.length; i++) if (t >= at(i)) cur = i;
  if (cur < 0) return null;

  const since = t - at(cur);
  const swap = ease(interpolate(since, [0, 0.42], [0, 1],
    {extrapolateLeft: "clamp", extrapolateRight: "clamp"}));
  // the title is lit while it is being spoken, then recedes
  const lit = ease(interpolate(since, [titleHold, titleHold + 0.8], [1, 0.34],
    {extrapolateLeft: "clamp", extrapolateRight: "clamp"}));

  const BASE = 2070;

  return (
    <AbsoluteFill style={{opacity: on}}>
      <div style={{
        position: "absolute", left: 300, bottom: 3840 - BASE - 1470,
        display: "flex", alignItems: "flex-end", gap: 56,
      }}>
        {/* the numeral, swapping and holding */}
        <div style={{
          width: 300, height: 330, position: "relative", flex: "0 0 auto",
          borderBottom: `12px solid ${C.accent}`,
        }}>
          <div key={cur} style={{
            position: "absolute", left: 0, bottom: 26, width: "100%",
            textAlign: "center",
            fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 300, lineHeight: 0.9,
            color: C.paper,
            opacity: swap,
            transform: `translateY(${((1 - swap) * 44).toFixed(1)}px)`,
          }}>{cur + 1}</div>
          <div style={{
            position: "absolute", left: 0, top: 8,
            fontFamily: FONT_BODY, fontSize: 30, fontWeight: 800, color: C.mute,
            letterSpacing: ".22em",
          }}>OF {items.length}</div>
        </div>

        {/* the title, written in then dimmed */}
        <div style={{maxWidth: 1900, paddingBottom: 30}}>
          <div style={{
            fontFamily: FONT_BODY, fontSize: 36, fontWeight: 800, color: C.accentLit,
            letterSpacing: ".26em", paddingLeft: ".26em", marginBottom: 18,
            opacity: IN,
          }}>{eyebrow}</div>
          <div key={cur} style={{
            fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 88, lineHeight: 1.1,
            color: C.paper, opacity: Math.min(1, swap) * lit,
            transform: `translateX(${((1 - swap) * 40).toFixed(1)}px)`,
          }}>{items[cur]}</div>
        </div>
      </div>
    </AbsoluteFill>
  );
};
