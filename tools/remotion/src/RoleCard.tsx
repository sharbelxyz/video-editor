import React from "react";
import {AbsoluteFill, Img, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig} from "remotion";
import {C, FONT_BODY, FONT_HEAD} from "./theme";

/**
 * "Claude Code is a builder. It sits with you at your keyboard, and it works in
 *  bursts."  /  "Hermes is an operator. It lives on a server, it runs on a
 *  schedule, and it works in the background, forever."
 *
 * An ADD-ON, deliberately. The presenter is defining the two roles straight to camera and
 * this is the moment the presenter's face carries the most: a full-frame scene here would
 * throw it away for the whole definition ("add-on, not full screen" is the
 * standing note, and it is why `Handoff` -- the full-frame one -- is saved for
 * the payoff two minutes later).
 *
 * The mark is LARGE and carries its own ground. It used to sit on a white tile
 * at 260px, which reads as a sticker: "why is the logo so small, also why the
 * white borders" (lessons 220, and the second video the presenter has said it on).
 *
 * Each property lands on its own beat rather than all at once, so the card is
 * still arriving while the presenter is still listing.
 */
export type RoleCardProps = {
  logo: string;
  name: string;
  role: string;
  props: string[];
  /** measured onsets, seconds into the slot, one per property */
  beats?: number[];
  accent?: boolean;
};

const ease = (x: number) => (x < 0.5 ? 4 * x ** 3 : 1 - Math.pow(-2 * x + 2, 3) / 2);
const MARK = 340;
const LEFT = 190;
const ROW_H = 66;
// FLOW, NOT FIXED OFFSETS. The properties used to be placed at TOP + 210,
// which lands inside a 118px role line: the first one sat on the title
// ("why is the first line text so close to the title"). Laying the block out
// in normal flow makes the spacing a consequence of the type sizes rather
// than a number that has to be kept in sync with them.
const GAP_AFTER_ROLE = 26;

export const RoleCard: React.FC<RoleCardProps> = ({
  logo, name, role, props, beats, accent = false,
}) => {
  const frame = useCurrentFrame();
  const {fps, durationInFrames} = useVideoConfig();
  const t = frame / fps;
  const inS = spring({frame, fps, config: {damping: 17, mass: 0.7, stiffness: 180}});
  const out = 1 - ease(interpolate(frame, [durationInFrames - 14, durationInFrames - 4],
    [0, 1], {extrapolateLeft: "clamp", extrapolateRight: "clamp"}));

  const blockH = 42 + 124 + GAP_AFTER_ROLE + props.length * ROW_H;
  const top = 2160 - 150 - blockH;

  return (
    <AbsoluteFill style={{opacity: out}}>
      <div style={{
        position: "absolute", left: LEFT, top,
        display: "flex", alignItems: "flex-start", gap: 44,
        opacity: Math.min(1, inS * 1.4),
        transform: `translateX(${((1 - inS) * -40).toFixed(1)}px)`,
      }}>
        {/* the mark, its own ground, no plate and no border */}
        <Img src={staticFile(`logos/${logo}`)}
             style={{width: MARK, height: MARK, objectFit: "contain",
                     boxShadow: "0 18px 60px rgba(0,0,0,.55)", flexShrink: 0}} />

        <div>
          <div style={{
            fontFamily: FONT_BODY, fontWeight: 800, fontSize: 32,
            lineHeight: "42px", letterSpacing: ".24em", textTransform: "uppercase",
            color: C.mute,
          }}>{name}</div>
          <div style={{
            fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 112,
            lineHeight: "124px", letterSpacing: "-.028em",
            color: accent ? C.accentLit : C.paper,
            textShadow: "0 6px 54px rgba(5,4,4,.62), 0 2px 26px rgba(5,4,4,.40)",
          }}>{role}</div>

          <div style={{marginTop: GAP_AFTER_ROLE}}>
            {props.map((pr, i) => {
              const at = beats?.[i] ?? 0.9 + i * 0.9;
              const on = ease(interpolate(t, [at, at + 0.34], [0, 1],
                {extrapolateLeft: "clamp", extrapolateRight: "clamp"}));
              if (on <= 0.01) return null;
              return (
                <div key={pr} style={{
                  height: ROW_H, display: "flex", alignItems: "center", gap: 20,
                  opacity: on, transform: `translateX(${((1 - on) * -22).toFixed(1)}px)`,
                }}>
                  <div style={{width: 16, height: 16, background: C.accent,
                               boxShadow: `0 0 18px ${C.accent}`, flexShrink: 0}} />
                  <div style={{
                    fontFamily: FONT_BODY, fontWeight: 700, fontSize: 44,
                    color: C.paper,
                    textShadow: "0 6px 54px rgba(5,4,4,.62), 0 2px 26px rgba(5,4,4,.40)",
                  }}>{pr}</div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </AbsoluteFill>
  );
};
