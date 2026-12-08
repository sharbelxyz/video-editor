// "What Does Not Work" - one card per myth, as an ALPHA overlay over camera.
//
// Deliberately not a full-frame scene. The presenter argues these four to camera for two
// and a half minutes, and replacing the presenter's face for that long reads as a different
// video spliced in (lessons 28). The card sits under the presenter, strikes the myth out
// as the presenter names it, and puts the measured number where the claim was.
//
// ANCHORED TO THE BOTTOM EDGE, never positioned from the top: the safe line is
// ~1560 in a wide shot but the presenter's chin reaches y~1574 in a close-up, and this
// camera changes shot size inside a single take (lessons 23, 102).
import React from "react";
import {AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig} from "remotion";
import {C, FONT_HEAD, FONT_BODY} from "./theme";

export type MythCardProps = {
  n: number;
  total: number;
  /** the claim, which gets struck out */
  myth: string;
  /** what is actually true, with the measured number */
  truth: string;
  /** the number itself, rendered large */
  figure?: string;
  /** seconds into the slot at which the strike lands */
  strikeAt?: number;
  /** the label beside the counter. "Does not work" was HARDCODED here from the
   *  video this component was written for, so every myth on every later video
   *  inherited that framing whether it fitted or not (lessons 19). */
  eyebrow?: string;
};

const ease = (x: number) => (x < 0.5 ? 4 * x ** 3 : 1 - Math.pow(-2 * x + 2, 3) / 2);

export const MythCard: React.FC<MythCardProps> = ({
  n, total, myth, truth, figure, strikeAt = 1.1, eyebrow = "Does not work",
}) => {
  const frame = useCurrentFrame();
  const {fps, durationInFrames} = useVideoConfig();
  const t = frame / fps;

  const inP = spring({frame, fps, config: {damping: 20, mass: 0.8, stiffness: 130}});
  // A transparent overlay DOES fade out - it has picture underneath to dissolve
  // into. Only opaque b-roll scenes must not (lessons 109).
  const out = 1 - ease(interpolate(frame, [durationInFrames - 16, durationInFrames - 4],
    [0, 1], {extrapolateLeft: "clamp", extrapolateRight: "clamp"}));
  const strike = ease(interpolate(t, [strikeAt, strikeAt + 0.42], [0, 1],
    {extrapolateLeft: "clamp", extrapolateRight: "clamp"}));
  const truthOn = ease(interpolate(t, [strikeAt + 0.30, strikeAt + 0.95], [0, 1],
    {extrapolateLeft: "clamp", extrapolateRight: "clamp"}));

  return (
    <AbsoluteFill style={{opacity: Math.min(inP * 1.4, out)}}>
      <div style={{position: "absolute", left: 190, bottom: 72, width: 2760}}>

        {/* counter + eyebrow on one rule, the LABEL ---- LABEL lockup */}
        <div style={{display: "flex", alignItems: "center", gap: 26, marginBottom: 26}}>
          {/* A lone card is not "1 of 1" - the counter earns its place only
              when there is a run of them to count through. */}
          {total > 1 ? (
            <div style={{
              fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 46, color: C.paper,
              background: C.accent, padding: "10px 26px", letterSpacing: ".02em",
              transform: `translateX(${((1 - inP) * -30).toFixed(1)}px)`,
            }}>{n} / {total}</div>
          ) : null}
          <div style={{
            fontFamily: FONT_BODY, fontSize: 38, fontWeight: 800,
            letterSpacing: `${(0.28 + (1 - inP) * 0.25).toFixed(3)}em`,
            textTransform: "uppercase", color: C.accentLit,
            textShadow: "0 3px 22px rgba(0,0,0,.95)",
          }}>{eyebrow}</div>
          <div style={{
            flex: 1, height: 2,
            background: `linear-gradient(90deg, ${C.accentLit}77, transparent)`,
            transform: `scaleX(${inP.toFixed(3)})`, transformOrigin: "left",
          }} />
        </div>

        {/* the myth, struck through as the presenter names it */}
        <div style={{position: "relative", display: "inline-block"}}>
          <div style={{
            fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 106, lineHeight: 1.05,
            color: strike > 0.5 ? "rgba(250,250,250,.42)" : C.paper,
            letterSpacing: -1.6, textShadow: "0 4px 30px rgba(0,0,0,.95)",
            transform: `translateY(${((1 - inP) * 26).toFixed(1)}px)`,
          }}>{myth}</div>
          <div style={{
            position: "absolute", left: -8, top: "52%", height: 8,
            width: `calc(${(strike * 100).toFixed(1)}% + 16px)`,
            background: C.accent, boxShadow: `0 0 26px ${C.accent}cc`,
          }} />
        </div>

        {/* what is actually true */}
        {truthOn > 0.01 && (
          <div style={{
            display: "flex", alignItems: "baseline", gap: 30, marginTop: 26,
            opacity: truthOn, transform: `translateY(${((1 - truthOn) * 18).toFixed(1)}px)`,
          }}>
            {figure && (
              <div style={{
                fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 98, color: C.accentLit,
                fontVariantNumeric: "tabular-nums", letterSpacing: -1.5,
                textShadow: "0 3px 26px rgba(0,0,0,.95)", whiteSpace: "nowrap",
              }}>{figure}</div>
            )}
            <div style={{
              fontFamily: FONT_BODY, fontSize: 58, fontWeight: 600,
              color: "rgba(250,250,250,.90)", lineHeight: 1.3, maxWidth: 2100,
              textShadow: "0 3px 22px rgba(0,0,0,.95)",
            }}>{truth}</div>
          </div>
        )}
      </div>
    </AbsoluteFill>
  );
};
