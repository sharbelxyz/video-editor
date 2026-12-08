import React from "react";
import {AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig} from "remotion";
import {Bg, Grain, Eyebrow} from "./Bg";
import {C, FONT_BODY} from "./theme";
import {safeX} from "./stillsafe";

/**
 * A prompt TYPED into the agent, character by character, with a keystroke cue
 * on every character.
 *
 * The review note at 2:03: "it would be nice to animate it as though someone is
 * typing a prompt with typing sound effect for every keystroke". This is the
 * same contract `Command` uses for slash commands - the component owns the
 * timing and EXPORTS the frame each character lands on, so sound.py fires on
 * the exact frame rather than on a guessed interval. A cue placed without one
 * of these drifts out of step within two items and reads as lag.
 *
 * Opaque full frame; nothing at x >= SAFE_X.
 */
export type TypedPromptProps = {
  eyebrow: string;
  /** the prompt, already wrapped to lines of ~42 characters */
  lines: string[];
  /** seconds before typing starts */
  startAt?: number;
  /** seconds the whole prompt takes to type */
  typeFor?: number;
  /** the line that lands once it is typed */
  verdict?: string;
};

const W = 3840, H = 2160, SAFE_X = safeX(2740);
const LX = 210, BOX_T = 560;
const BOX_W = SAFE_X - LX - 60;
const ease = (x: number) => (x < 0.5 ? 4 * x ** 3 : 1 - Math.pow(-2 * x + 2, 3) / 2);

/** Frames at which each character lands. sound.py reads this so a keystroke
 *  cue can never drift from the picture. Exported, not recomputed. */
export const promptKeyFrames = (
  lines: string[], fps: number, startAt = 0.6, typeFor = 4.2,
): number[] => {
  const n = lines.join(" ").length;
  return Array.from({length: n}, (_, i) =>
    Math.round((startAt + (typeFor * (i + 1)) / n) * fps));
};

export const TypedPrompt: React.FC<TypedPromptProps> = ({
  eyebrow, lines, startAt = 0.6, typeFor = 4.2, verdict,
}) => {
  const frame = useCurrentFrame();
  const {fps, durationInFrames} = useVideoConfig();
  const t = frame / fps;
  const head = spring({frame, fps, config: {damping: 20, mass: 0.8, stiffness: 130}});

  const total = lines.join("").length;
  // THE quantity: how much of the prompt has been typed, 0..1. Linear on
  // purpose - a human typing does not ease.
  const typed = Math.floor(interpolate(t, [startAt, startAt + typeFor], [0, total],
    {extrapolateLeft: "clamp", extrapolateRight: "clamp"}));

  // slice the typed count back across the wrapped lines
  const shown: string[] = [];
  let left = typed;
  for (const ln of lines) {
    shown.push(ln.slice(0, Math.max(0, Math.min(ln.length, left))));
    left -= ln.length;
  }
  const done = typed >= total;
  const caretLine = Math.max(0, shown.findIndex((s, i) => s.length < lines[i].length));
  const caretOn = done ? Math.floor(t * 2) % 2 === 0 : true;

  const boxH = lines.length * 136 + 250;

  return (
    <AbsoluteFill>
      <Bg />
      <div style={{position: "absolute", left: LX, top: 320}}>
        <Eyebrow on={head}>{eyebrow}</Eyebrow>
      </div>

      {/* the composer the presenter is typing into */}
      <div style={{
        position: "absolute", left: LX, top: BOX_T, width: BOX_W, height: boxH,
        background: "#0B0808",
        border: `3px solid ${done ? C.accentLit : "rgba(250,250,250,.26)"}`,
        boxShadow: done ? `0 0 60px ${C.accent}44` : "none",
        opacity: head,
        transform: `scale(${(0.97 + head * 0.03).toFixed(3)})`,
      }}>
        <div style={{position: "absolute", left: 56, top: 40,
                     fontFamily: FONT_BODY, fontSize: 38, fontWeight: 800,
                     letterSpacing: ".24em", textTransform: "uppercase",
                     color: "rgba(250,250,250,.34)"}}>ask your agent</div>
        {lines.map((_, i) => (
          <div key={i} style={{
            position: "absolute", left: 56, top: 156 + i * 136, width: BOX_W - 112,
            fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
            fontSize: 92, lineHeight: "122px", color: C.paper, whiteSpace: "pre",
          }}>
            {shown[i]}
            {i === caretLine && caretOn ? (
              <span style={{color: C.accentLit}}>▍</span>
            ) : null}
          </div>
        ))}
      </div>

      {/* the send key lights the instant it is finished */}
      <div style={{
        position: "absolute", left: LX, top: BOX_T + boxH + 66,
        padding: "28px 68px",
        background: done ? C.accent : "rgba(250,250,250,.08)",
        border: `3px solid ${done ? "#FF9A78" : "rgba(250,250,250,.2)"}`,
        boxShadow: done ? `0 0 ${(30 + Math.min(1, (t - startAt - typeFor) * 3) * 40).toFixed(0)}px ${C.accent}` : "none",
        opacity: head,
        fontFamily: FONT_BODY, fontSize: 50, fontWeight: 900, letterSpacing: ".2em",
        textTransform: "uppercase", color: done ? C.paper : "rgba(250,250,250,.4)",
      }}>send</div>

      {verdict ? (
        <div style={{
          position: "absolute", left: LX, top: 1810, width: SAFE_X - LX - 60,
          opacity: ease(interpolate(t, [startAt + typeFor + 0.3, startAt + typeFor + 1.0],
            [0, 1], {extrapolateLeft: "clamp", extrapolateRight: "clamp"})),
          fontFamily: FONT_BODY, fontSize: 68, fontWeight: 700,
          color: "rgba(250,250,250,.78)",
        }}>{verdict}</div>
      ) : null}

      <Grain />
    </AbsoluteFill>
  );
};
