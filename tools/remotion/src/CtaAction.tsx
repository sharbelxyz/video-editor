// Calls to action that PERFORM the action rather than labelling it.
//
// The previous pair - a bordered plate reading "Comment below" with a glyph  - 
// was rejected outright: "I hate these, I want animations of the actions being
// performed." So: a real comment types itself out with a caret, a like button
// gets pressed and fills, and a YouTube subscribe button gets pressed and flips
// to Subscribed. Each keystroke has a frame index the sound pass can read, the
// same contract Terminal.tsx uses.
//
// Alpha overlays over camera, anchored to the BOTTOM edge so they are correct
// at any shot size (lessons 102).
import React from "react";
import {AbsoluteFill, Img, interpolate, spring, staticFile,
        useCurrentFrame, useVideoConfig, Easing} from "remotion";
import {C, FONT_HEAD, FONT_BODY} from "./theme";

export type CtaActionProps = {
  kind: "comment" | "like" | "subscribe";
  /** the comment being typed, for kind="comment" */
  text?: string;
  handle?: string;
  /** seconds the typing pass should take */
  typeFor?: number;
};

/** Frame index of each character. Exported so make_sfx can fire a key click on
 *  exactly the frame the letter appears, instead of on a guessed interval. */
export function ctaKeyFrames(text: string, fps: number, typeFor: number, start = 10) {
  const total = typeFor * fps;
  const w: number[] = [];
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    let k = 1;
    if (ch === " ") k = 1.7;
    if (",.!?".includes(ch)) k = 2.2;
    // deterministic jitter: uneven like a human, identical every render
    k *= 0.78 + ((i * 2654435761) % 1000) / 2200;
    w.push(k);
  }
  const sum = w.reduce((a, b) => a + b, 0);
  let acc = 0;
  return w.map((x) => {
    acc += x;
    return Math.round(start + (acc / sum) * total);
  });
}

const ease = (x: number) => (x < 0.5 ? 4 * x ** 3 : 1 - Math.pow(-2 * x + 2, 3) / 2);

export const CtaAction: React.FC<CtaActionProps> = ({
  kind, text = "Tell me what you would build with it", handle = "@yourhandle"   // set from brand/brand-guidelines.md,
  typeFor = 1.6,
}) => {
  const frame = useCurrentFrame();
  const {fps, durationInFrames, width} = useVideoConfig();
  const K = width / 1920;

  const IN = spring({frame, fps, config: {damping: 20, mass: 0.8, stiffness: 150}});
  const OUT = 1 - ease(interpolate(frame, [durationInFrames - 22, durationInFrames - 8],
    [0, 1], {extrapolateLeft: "clamp", extrapolateRight: "clamp"}));
  const on = Math.min(IN * 1.3, OUT);
  if (on <= 0.003) return null;

  const shell: React.CSSProperties = {
    position: "absolute", left: "50%", bottom: 60 * K,
    transform: `translateX(-50%) translateY(${((1 - IN) * 46 * K).toFixed(1)}px)`,
    opacity: on,
  };

  // ── a comment being written ─────────────────────────────────────────
  if (kind === "comment") {
    const keys = ctaKeyFrames(text, fps, typeFor);
    const shown = keys.filter((f) => frame >= f).length;
    const done = shown >= text.length;
    const doneAt = keys[keys.length - 1] ?? 0;
    const caret = !done || Math.floor((frame - doneAt) / 14) % 2 === 0;
    // the Comment button commits once the text is there
    const post = spring({frame: frame - doneAt - 8, fps,
                         config: {damping: 12, mass: 0.5, stiffness: 240}});
    return (
      <AbsoluteFill>
        <div style={{...shell, width: 1520 * K}}>
          <div style={{
            background: "rgba(8,6,6,.93)", border: `${2 * K}px solid rgba(250,250,250,.16)`,
            padding: `${18 * K}px ${26 * K}px`,
            boxShadow: `0 ${18 * K}px ${80 * K}px rgba(0,0,0,.8)`,
          }}>
            <div style={{display: "flex", alignItems: "flex-start", gap: 22 * K}}>
              {/* the presenter's REAL channel avatar, not a monogram: this is the presenter's comment
                  section, and a lettermark reads as a placeholder */}
              <Img src={staticFile("avatar.svg")} style={{
                width: 52 * K, height: 52 * K, borderRadius: "50%", flexShrink: 0,
                objectFit: "cover", display: "block",
              }} />
              <div style={{flex: 1}}>
                <div style={{
                  fontFamily: FONT_BODY, fontSize: 26 * K, fontWeight: 700,
                  color: "rgba(250,250,250,.52)", marginBottom: 8 * K,
                }}>{handle}</div>
                <div style={{
                  fontFamily: FONT_BODY, fontSize: 36 * K, fontWeight: 600,
                  color: C.paper, minHeight: 44 * K, lineHeight: 1.2,
                }}>
                  {text.slice(0, shown)}
                  <span style={{
                    opacity: caret ? 1 : 0, color: C.accentLit, fontWeight: 400,
                  }}>|</span>
                </div>
                <div style={{
                  height: 2 * K, background: `rgba(250,250,250,${done ? 0.10 : 0.30})`,
                  marginTop: 14 * K,
                }} />
              </div>
            </div>
            <div style={{
              display: "flex", justifyContent: "flex-end", marginTop: 10 * K,
            }}>
              <div style={{
                padding: `${12 * K}px ${34 * K}px`,
                background: done ? C.accent : "rgba(250,250,250,.10)",
                fontFamily: FONT_BODY, fontWeight: 800, fontSize: 28 * K,
                color: done ? C.paper : "rgba(250,250,250,.40)",
                transform: `scale(${1 - Math.sin(Math.min(1, Math.max(0, post)) * Math.PI) * 0.06})`,
              }}>Comment</div>
            </div>
          </div>
        </div>
      </AbsoluteFill>
    );
  }

  // ── a like being pressed ────────────────────────────────────────────
  if (kind === "like") {
    const pressAt = Math.round(fps * 0.55);
    const press = spring({frame: frame - pressAt, fps,
                          config: {damping: 11, mass: 0.5, stiffness: 260}});
    const p = Math.min(1, Math.max(0, press));
    const pressed = frame > pressAt + 4;
    const dip = Math.sin(p * Math.PI) * 10 * K;
    return (
      <AbsoluteFill>
        <div style={{...shell, display: "flex", alignItems: "center", gap: 24 * K}}>
          <div style={{
            display: "flex", alignItems: "center", gap: 20 * K,
            padding: `${22 * K}px ${44 * K}px`, borderRadius: 999,
            background: pressed ? C.accent : "rgba(8,6,6,.92)",
            border: `${2 * K}px solid ${pressed ? C.accent : "rgba(250,250,250,.22)"}`,
            transform: `translateY(${dip}px)`,
            boxShadow: pressed
              ? `0 0 ${70 * K}px ${C.accent}77` : `0 ${14 * K}px ${50 * K}px rgba(0,0,0,.7)`,
          }}>
            <svg width={58 * K} height={58 * K} viewBox="0 0 24 24"
                 style={{transform: `scale(${1 + Math.sin(p * Math.PI) * 0.22})`}}>
              <path d="M2 21h2.5V9H2v12zM22.5 10.5c0-.9-.7-1.6-1.6-1.6h-5.1l.8-3.7v-.3c0-.4-.2-.7-.4-1L15.3 3 9.4 8.9c-.3.3-.5.7-.5 1.2v9.3c0 .9.7 1.6 1.6 1.6h7.2c.7 0 1.3-.4 1.5-1l2.4-5.7c.1-.2.1-.4.1-.6v-2.2z"
                    fill={pressed ? C.paper : "none"}
                    stroke={pressed ? C.paper : "rgba(250,250,250,.9)"}
                    strokeWidth={pressed ? 0 : 1.6} />
            </svg>
            <span style={{
              fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 52 * K,
              color: C.paper, letterSpacing: -0.5,
            }}>{pressed ? "Liked" : "Like"}</span>
          </div>
        </div>
      </AbsoluteFill>
    );
  }

  // ── a YouTube subscribe button being pressed ────────────────────────
  const pressAt = Math.round(fps * 0.85);
  const press = spring({frame: frame - pressAt, fps,
                        config: {damping: 11, mass: 0.5, stiffness: 260}});
  const p = Math.min(1, Math.max(0, press));
  const subbed = frame > pressAt + 5;
  const dip = Math.sin(p * Math.PI) * 11 * K;
  return (
    <AbsoluteFill>
      <div style={{...shell, display: "flex", alignItems: "center", gap: 26 * K}}>
        {/* the channel lockup, so it reads as YouTube and not a generic button */}
        <div style={{
          display: "flex", alignItems: "center", gap: 20 * K,
          padding: `${18 * K}px ${28 * K}px`,
          background: "rgba(8,6,6,.92)",
          border: `${2 * K}px solid rgba(250,250,250,.14)`,
          boxShadow: `0 ${14 * K}px ${60 * K}px rgba(0,0,0,.75)`,
        }}>
          <Img src={staticFile("avatar.svg")} style={{
            width: 66 * K, height: 66 * K, borderRadius: "50%",
            objectFit: "cover", display: "block",
          }} />
          <div>
            <div style={{
              fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 40 * K, color: C.paper,
            }}>{handle}</div>
            <div style={{
              fontFamily: FONT_BODY, fontSize: 24 * K, color: "rgba(250,250,250,.5)",
            }}>{subbed ? "Subscribed" : "Subscribe for more"}</div>
          </div>
          <div style={{
            marginLeft: 18 * K,
            padding: `${16 * K}px ${40 * K}px`, borderRadius: 999,
            background: subbed ? "rgba(250,250,250,.14)" : C.paper,
            transform: `translateY(${dip}px)`,
            display: "flex", alignItems: "center", gap: 12 * K,
          }}>
            {subbed && (
              <svg width={28 * K} height={28 * K} viewBox="0 0 24 24">
                <path d="M9 16.2L4.8 12l-1.4 1.4L9 19 21 7l-1.4-1.4z" fill={C.paper} />
              </svg>
            )}
            <span style={{
              fontFamily: FONT_BODY, fontWeight: 800, fontSize: 34 * K,
              color: subbed ? C.paper : "#0b0b0b", letterSpacing: -0.2,
            }}>{subbed ? "Subscribed" : "Subscribe"}</span>
          </div>
        </div>
      </div>
    </AbsoluteFill>
  );
};
