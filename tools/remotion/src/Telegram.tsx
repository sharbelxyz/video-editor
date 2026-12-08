import React from "react";
import {AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig} from "remotion";
import {C, FONT_BODY} from "./theme";
import {keyFrames} from "./Terminal";

/**
 * A prompt being typed into a chat, then sent.
 *
 * Deliberately NOT a pixel copy of Telegram: an imitation of someone else's UI
 * ages badly and pulls the video's look away from the channel's. This is the
 * SHAPE of a chat - outgoing bubble, composing indicator, tick on send - in the
 * channel's own palette and type.
 *
 * Reuses `keyFrames` from Terminal so the typing rhythm and the keystroke sound
 * are identical everywhere they appear in the video.
 */
export type TelegramProps = {
  message: string;
  typeFor?: number;
  /** what the agent starts doing once the prompt is sent */
  reply?: string;
};

export const Telegram: React.FC<TelegramProps> = ({message, typeFor = 4.0, reply}) => {
  const frame = useCurrentFrame();
  const {fps, durationInFrames} = useVideoConfig();

  const keys = keyFrames(message, fps, typeFor, 10);
  const shown = keys.filter((f) => frame >= f).length;
  const typed = message.slice(0, shown);
  const doneAt = keys[keys.length - 1] ?? 0;
  const sent = frame > doneAt + 8;

  const open = spring({frame, fps, config: {damping: 17, mass: 0.7, stiffness: 130}});
  const send = spring({frame: frame - doneAt - 8, fps, config: {damping: 12, mass: 0.6, stiffness: 170}});
  // Leaves the way it arrived. A hard cut on the last frame reads as a glitch,
  // and a fade alone reads as an afterthought - it lifts as it goes.
  const leave = interpolate(frame, [durationInFrames - 18, durationInFrames - 3], [0, 1],
    {extrapolateLeft: "clamp", extrapolateRight: "clamp"});
  const eased = leave < 0.5 ? 4 * leave ** 3 : 1 - Math.pow(-2 * leave + 2, 3) / 2;
  const out = 1 - eased;

  const W = 1560;
  return (
    <AbsoluteFill style={{opacity: out}}>
      <div style={{
        position: "absolute", right: 150, top: 470, width: W,
        transform: `translateY(${((1 - open) * 44 - eased * 34).toFixed(1)}px)`,
      }}>
        {/* the outgoing message */}
        <div style={{
          marginLeft: "auto", maxWidth: W,
          background: sent ? C.accentDeep : "rgba(6,5,5,.92)",
          border: `2px solid ${sent ? C.accent : "rgba(250,250,250,.16)"}`,
          backdropFilter: "blur(18px)",
          padding: "36px 42px 30px",
          boxShadow: "0 26px 80px rgba(0,0,0,.55)",
          transform: `scale(${(0.985 + send * 0.015).toFixed(3)})`,
          transformOrigin: "right bottom",
        }}>
          <div style={{
            fontFamily: FONT_BODY, fontSize: 44, lineHeight: "62px",
            color: C.paper, whiteSpace: "pre-wrap", wordBreak: "break-word",
          }}>
            {typed}
            {!sent && (
              <span style={{
                display: "inline-block", width: 4, height: 44, marginLeft: 6,
                background: C.accentLit, transform: "translateY(6px)",
                opacity: Math.floor(frame / 12) % 2 ? 0.25 : 1,
              }} />
            )}
          </div>
          {/* delivery tick, only once sent */}
          <div style={{
            display: "flex", justifyContent: "flex-end", alignItems: "center",
            gap: 10, marginTop: 14, opacity: send,
          }}>
            <span style={{
              fontFamily: FONT_BODY, fontSize: 22, letterSpacing: ".2em",
              color: "rgba(250,250,250,.5)", textTransform: "uppercase",
            }}>sent</span>
            <svg width="34" height="22" viewBox="0 0 34 22">
              <path d="M2 12 L9 19 L21 4" fill="none" stroke={C.paper} strokeWidth={3.4}
                    strokeLinecap="round" strokeLinejoin="round"
                    strokeDasharray={40} strokeDashoffset={40 * (1 - send)} />
              <path d="M14 12 L21 19 L33 4" fill="none" stroke={C.paper} strokeWidth={3.4}
                    strokeLinecap="round" strokeLinejoin="round" opacity={0.75}
                    strokeDasharray={40} strokeDashoffset={40 * (1 - Math.max(0, send - 0.2) / 0.8)} />
            </svg>
          </div>
        </div>

        {/* the agent starting work: three dots, then the line */}
        {reply && sent && (
          <div style={{marginTop: 26, display: "flex", alignItems: "center", gap: 16}}>
            <div style={{display: "flex", gap: 8}}>
              {[0, 1, 2].map((i) => {
                const t = ((frame - doneAt) / fps) * 2.2 + i * 0.33;
                const a = 0.3 + 0.7 * Math.max(0, Math.sin(t * Math.PI * 2));
                return <div key={i} style={{width: 12, height: 12, background: C.accentLit, opacity: a}} />;
              })}
            </div>
            <div style={{
              fontFamily: FONT_BODY, fontSize: 30, letterSpacing: ".04em",
              color: "rgba(250,250,250,.62)",
              opacity: spring({frame: frame - doneAt - 20, fps, config: {damping: 22, mass: 0.6, stiffness: 120}}),
            }}>{reply}</div>
          </div>
        )}
      </div>
    </AbsoluteFill>
  );
};
