// ============================================================================
// DEPRECATED - DO NOT USE ON A NEW VIDEO.
//
// The presenter rejected this treatment outright: "I hate these comment, like
// and subscribe animations, please never use these ones again." What the user wants
// instead is the ACTION being performed - a comment being typed with a
// keystroke per character, a like button being pressed, a real YouTube
// subscribe button being pressed - with the presenter's actual channel avatar, never a
// lettermark. That is `CtaAction.tsx`.
//
// Kept only so older projects still resolve. New work: CtaAction.
// ============================================================================
import React from "react";
import {AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig} from "remotion";
import {C, FONT_BODY, FONT_HEAD} from "./theme";
import {keyFrames} from "./Terminal";

/**
 * The two end-card asks.
 *
 * "subscribe" - the button being pressed, not a button sitting there. The press
 * is the whole point: a static button is a graphic, a pressed one is an
 * instruction.
 *
 * "comment" - a word being typed into a comment box and posted. Same typing
 * rhythm as the terminal and the chat, so all three read as one system.
 */
export type CtaProps = {
  kind: "subscribe" | "comment";
  /** the word to type, for the comment variant */
  word?: string;
  handle?: string;
};

export const Cta: React.FC<CtaProps> = ({kind, word = "the tool", handle = "@yourhandle"   // set from brand/brand-guidelines.md}) => {
  const frame = useCurrentFrame();
  const {fps, durationInFrames} = useVideoConfig();
  const inP = spring({frame, fps, config: {damping: 16, mass: 0.7, stiffness: 140}});
  const out = 1 - interpolate(frame, [durationInFrames - 12, durationInFrames - 3], [0, 1],
    {extrapolateLeft: "clamp", extrapolateRight: "clamp"});

  if (kind === "subscribe") {
    // the press: down fast, back slower, with the fill committing on the way down
    const pressAt = Math.round(fps * 1.1);
    const press = spring({frame: frame - pressAt, fps, config: {damping: 11, mass: 0.5, stiffness: 260}});
    const depth = Math.sin(Math.min(1, press) * Math.PI) * 8;
    const done = frame > pressAt + 6;
    return (
      <AbsoluteFill style={{opacity: out, alignItems: "center", justifyContent: "flex-end"}}>
        <div style={{
          marginBottom: 300, display: "flex", alignItems: "center", gap: 34,
          transform: `translateY(${((1 - inP) * 50 + depth).toFixed(1)}px)`,
        }}>
          <div style={{
            padding: "30px 62px",
            background: done ? "rgba(6,5,5,.9)" : C.accent,
            border: `3px solid ${done ? "rgba(250,250,250,.28)" : C.accent}`,
            fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 58,
            textTransform: "uppercase", letterSpacing: ".02em",
            color: C.paper, boxShadow: done ? "none" : `0 0 60px ${C.accent}66`,
          }}>{done ? "Subscribed" : "Subscribe"}</div>
          {done && (
            <div style={{
              width: 78, height: 78, border: `3px solid rgba(250,250,250,.28)`,
              display: "flex", alignItems: "center", justifyContent: "center",
              background: "rgba(6,5,5,.9)",
              transform: `scale(${spring({frame: frame - pressAt - 6, fps, config: {damping: 10, mass: 0.5, stiffness: 220}}).toFixed(3)})`,
            }}>
              {/* bell */}
              <svg width="40" height="42" viewBox="0 0 40 42">
                <path d="M20 3 C12 3 9 9 9 16 v8 l-4 6 h30 l-4-6 v-8 C31 9 28 3 20 3 Z"
                      fill="none" stroke={C.paper} strokeWidth={3} strokeLinejoin="round" />
                <path d="M16 34 a4 4 0 0 0 8 0" fill="none" stroke={C.paper} strokeWidth={3} strokeLinecap="round" />
              </svg>
            </div>
          )}
        </div>
      </AbsoluteFill>
    );
  }

  // comment
  const keys = keyFrames(word, fps, 1.1, 14);
  const shown = keys.filter((f) => frame >= f).length;
  const doneAt = keys[keys.length - 1] ?? 0;
  const posted = frame > doneAt + 12;
  const postP = spring({frame: frame - doneAt - 12, fps, config: {damping: 13, mass: 0.6, stiffness: 190}});

  return (
    <AbsoluteFill style={{opacity: out, alignItems: "center", justifyContent: "flex-end"}}>
      <div style={{
        marginBottom: 280, width: 1500,
        transform: `translateY(${((1 - inP) * 50).toFixed(1)}px)`,
      }}>
        <div style={{
          display: "flex", alignItems: "center", gap: 26,
          background: "rgba(6,5,5,.92)", backdropFilter: "blur(16px)",
          border: `2px solid rgba(250,250,250,.16)`, padding: "28px 34px",
        }}>
          <div style={{
            width: 66, height: 66, background: C.accent, flexShrink: 0,
            display: "flex", alignItems: "center", justifyContent: "center",
            fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 32, color: C.paper,
          }}>S</div>
          <div style={{flex: 1}}>
            <div style={{
              fontFamily: FONT_BODY, fontSize: 22, letterSpacing: ".2em",
              textTransform: "uppercase", color: "rgba(250,250,250,.42)", marginBottom: 8,
            }}>{handle}</div>
            <div style={{fontFamily: FONT_BODY, fontSize: 46, color: C.paper}}>
              {word.slice(0, shown)}
              {!posted && (
                <span style={{
                  display: "inline-block", width: 4, height: 46, marginLeft: 5,
                  background: C.accentLit, transform: "translateY(6px)",
                  opacity: Math.floor(frame / 12) % 2 ? 0.3 : 1,
                }} />
              )}
            </div>
          </div>
          <div style={{
            padding: "16px 34px",
            background: posted ? C.accent : "transparent",
            border: `2px solid ${posted ? C.accent : "rgba(250,250,250,.22)"}`,
            fontFamily: FONT_BODY, fontSize: 26, fontWeight: 700,
            letterSpacing: ".18em", textTransform: "uppercase",
            color: posted ? C.paper : "rgba(250,250,250,.5)",
            transform: `scale(${(0.96 + (posted ? postP : 0) * 0.04).toFixed(3)})`,
          }}>comment</div>
        </div>
      </div>
    </AbsoluteFill>
  );
};
