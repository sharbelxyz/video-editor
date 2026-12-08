/**
 * A small notice at the bottom of the frame where the recording hiccups.
 *
 * The review note, twice, at the same moment: "the audio and visual starts cutting,
 * should we put something at the bottom of the screen excusing ourselves?"  - 
 * then the presenter sent a reference image of exactly what the presenter wanted: a small dark plate
 * with a warning triangle and "Sorry, recording hiccup here". So this is that,
 * not my own idea of it.
 *
 * WHY IT IS NOT IN THE USUAL BRAND SHAPE. The channel's rule is no rounded
 * corners anywhere (lessons 21), and this has them. That is deliberate: the presenter
 * picked the shape, and the thing it has to read as is a SYSTEM NOTICE - an
 * apology from the edit, not a graphic in the film. Making it look like the
 * rest of the design would put it inside the story instead of beside it. It
 * also stays deliberately small and monochrome so it never competes with the
 * UI the presenter is demonstrating underneath.
 *
 * THE ONE EXCEPTION TO "OVERLAYS ONLY OVER THE PRESENTER'S FACE". Every other add-on sits
 * over camera, because a card on top of a screen share is double-reading. This
 * one is chrome ABOUT the edit, so it belongs precisely where the edit shows.
 * plan.CHROME names it, and place.py skips the camera test for that list alone.
 */
import React from "react";
import {AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig} from "remotion";
import {FONT_BODY} from "./theme";

export type PaceNoteProps = {
  text: string;
};

const ease = (x: number) => (x < 0.5 ? 4 * x ** 3 : 1 - Math.pow(-2 * x + 2, 3) / 2);

export const PaceNote: React.FC<PaceNoteProps> = ({text}) => {
  const frame = useCurrentFrame();
  const {fps, durationInFrames, width} = useVideoConfig();
  const K = width / 3840;

  // it slides up the way a toast does, rather than fading like a title
  const IN = spring({frame, fps, config: {damping: 26, mass: 0.9, stiffness: 140}});
  const OUT = 1 - ease(interpolate(frame, [durationInFrames - 22, durationInFrames - 6],
    [0, 1], {extrapolateLeft: "clamp", extrapolateRight: "clamp"}));
  const on = Math.min(IN * 1.4, OUT);
  if (on <= 0.004) return null;

  return (
    <AbsoluteFill>
      <div style={{
        position: "absolute", left: 150 * K, bottom: 110 * K,
        opacity: on,
        transform: `translateY(${(1 - IN) * 40 * K}px)`,
        display: "flex", alignItems: "center", gap: 26 * K,
        padding: `${26 * K}px ${44 * K}px`,
        background: "#171717",
        border: `${3 * K}px solid rgba(255,255,255,.22)`,
        borderRadius: 14 * K,
        boxShadow: `0 ${14 * K}px ${52 * K}px rgba(0,0,0,.75)`,
      }}>
        {/* the warning triangle, drawn rather than an emoji so it stays crisp */}
        <svg width={54 * K} height={54 * K} viewBox="0 0 24 24" style={{flex: "0 0 auto"}}>
          <path d="M12 3.2 L22 20.4 L2 20.4 Z" fill="none"
                stroke="rgba(250,250,250,.92)" strokeWidth={1.7}
                strokeLinejoin="round" />
          <path d="M12 9.4 v4.6" stroke="rgba(250,250,250,.92)"
                strokeWidth={1.9} strokeLinecap="round" />
          <circle cx={12} cy={17.1} r={1.05} fill="rgba(250,250,250,.92)" />
        </svg>
        <div style={{
          fontFamily: FONT_BODY, fontSize: 54 * K, fontWeight: 700,
          letterSpacing: -0.2, color: "#FAFAFA", whiteSpace: "nowrap",
        }}>{text}</div>
      </div>
    </AbsoluteFill>
  );
};
