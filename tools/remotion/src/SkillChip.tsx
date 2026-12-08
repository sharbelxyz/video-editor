import React from "react";
import {AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig} from "remotion";
import {C, FONT_BODY, FONT_HEAD} from "./theme";

/**
 * A named thing, shown as a chip the moment the presenter says it.
 *
 * "I have a skill called youtube-edit" - the name is the payload of that
 * sentence and it goes past in half a second, so it gets set the way it is
 * actually written: monospace, lowercase, hyphenated, like something you would
 * type. A cursor blinks after it for a beat, then the chip settles.
 *
 * Transparent overlay, bottom-anchored below the safe line, so it can never
 * cross the presenter's face at any shot size (lessons.md 102).
 */
export type SkillChipProps = {
  label: string;
  kicker?: string;
};

export const SkillChip: React.FC<SkillChipProps> = ({label, kicker = "the skill this loop runs"}) => {
  const frame = useCurrentFrame();
  const {fps, durationInFrames} = useVideoConfig();
  const ease = (x: number) => (x < 0.5 ? 4 * x ** 3 : 1 - Math.pow(-2 * x + 2, 3) / 2);

  const inP = spring({frame, fps, config: {damping: 14, mass: 0.6, stiffness: 200}});
  const out = 1 - ease(interpolate(frame, [durationInFrames - 13, durationInFrames - 3], [0, 1],
    {extrapolateLeft: "clamp", extrapolateRight: "clamp"}));
  // the name types itself in, which is what makes it read as a thing you run
  const shown = Math.min(label.length, Math.max(0, Math.round((frame - 4) / 1.6)));
  const typed = label.slice(0, shown);
  const done = shown >= label.length;
  const caret = !done || Math.floor(frame / 13) % 2 === 0;

  return (
    <AbsoluteFill style={{opacity: out}}>
      <div style={{
        position: "absolute", left: 200, bottom: 150,
        transform: `translateY(${((1 - inP) * 26).toFixed(1)}px)`,
        opacity: Math.min(1, inP * 1.5),
      }}>
        <div style={{
          fontFamily: FONT_BODY, fontSize: 30, fontWeight: 800,
          letterSpacing: ".26em", textTransform: "uppercase",
          color: "#FFB4A2", marginBottom: 16,
          textShadow: "0 3px 22px rgba(0,0,0,.9)",
        }}>{kicker}</div>
        <div style={{
          display: "inline-flex", alignItems: "center",
          background: "linear-gradient(155deg, rgba(255,120,90,.20), rgba(255,255,255,.05))",
          backdropFilter: "blur(22px)",
          border: `3px solid ${C.accentLit}`,
          boxShadow: `0 24px 70px rgba(0,0,0,.6), 0 0 46px ${C.accent}44,
                      inset 0 2px 0 rgba(255,255,255,.28)`,
          padding: "26px 40px",
        }}>
          <span style={{
            fontFamily: 'ui-monospace, SFMono-Regular, Menlo, "Roboto Mono", monospace',
            fontSize: 96, lineHeight: "104px", color: C.paper, letterSpacing: "-.01em",
            textShadow: "0 4px 30px rgba(0,0,0,.8)",
          }}>{typed}</span>
          <span style={{
            display: "inline-block", width: 12, height: 84, marginLeft: 14,
            background: caret ? C.accentLit : "transparent",
            transform: "translateY(10px)",
          }} />
        </div>
      </div>
    </AbsoluteFill>
  );
};
