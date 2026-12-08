import React from "react";
import {AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig} from "remotion";
import {C, FONT_BODY, FONT_HEAD} from "./theme";

/**
 * A command being typed into a terminal, in the channel's own palette.
 *
 * The typing is NOT linear. A real person types in bursts with pauses at
 * punctuation and word boundaries, so the character schedule is jittered
 * deterministically from the character index - same every render, never the
 * metronome that gives away a fake terminal.
 *
 * `keyFrames` is exported so the sound layer can put a keystroke on the exact
 * frame each character lands, rather than looping a typing bed underneath.
 */
export type TerminalProps = {
  command: string;
  /** optional lines printed after the command finishes */
  output?: string[];
  /** seconds the whole typing pass should take */
  typeFor?: number;
  title?: string;
};

/** Frame index for each character. Exported so audio can match it exactly. */
export function keyFrames(command: string, fps: number, typeFor: number, startFrame = 8) {
  const n = command.length;
  const total = typeFor * fps;
  const out: number[] = [];
  let acc = 0;
  const weights: number[] = [];
  for (let i = 0; i < n; i++) {
    const ch = command[i];
    // pauses where a human pauses: after punctuation, before a flag, at spaces
    let w = 1;
    if (ch === " ") w = 1.8;
    if ("-/.:".includes(ch)) w = 1.5;
    if (i > 0 && command[i - 1] === " ") w = 1.3;
    // deterministic jitter so the rhythm is uneven but reproducible
    w *= 0.75 + ((i * 2654435761) % 1000) / 2000;
    weights.push(w);
    acc += w;
  }
  let run = 0;
  for (let i = 0; i < n; i++) {
    run += weights[i];
    out.push(Math.round(startFrame + (run / acc) * total));
  }
  return out;
}

export const Terminal: React.FC<TerminalProps> = ({
  command, output = [], typeFor = 2.4, title = "terminal",
}) => {
  const frame = useCurrentFrame();
  const {fps, durationInFrames} = useVideoConfig();

  const keys = keyFrames(command, fps, typeFor);
  const shown = keys.filter((f) => frame >= f).length;
  const typed = command.slice(0, shown);
  const done = shown >= command.length;
  const doneAt = keys[keys.length - 1] ?? 0;

  const open = spring({frame, fps, config: {damping: 16, mass: 0.7, stiffness: 130}});
  const leave = interpolate(frame, [durationInFrames - 16, durationInFrames - 3], [0, 1],
    {extrapolateLeft: "clamp", extrapolateRight: "clamp"});
  const eased = leave < 0.5 ? 4 * leave ** 3 : 1 - Math.pow(-2 * leave + 2, 3) / 2;
  const out = 1 - eased;
  // block cursor, blinking only once typing has stopped
  const cursor = !done || Math.floor((frame - doneAt) / 14) % 2 === 0;

  // Sits low: at top 1180 the panel covered the speaker's face. The panel
  // is ~430px tall with two output lines, so 1420 leaves ~300px of margin
  // at the bottom of a 2160 frame.
  const W = 2180, PAD = 64;
  return (
    <AbsoluteFill style={{opacity: out}}>
      <div style={{
        position: "absolute", left: 150, top: 1420, width: W,
        transform: `translateY(${((1 - open) * 40 + eased * 26).toFixed(1)}px) scaleY(${(0.94 + open * 0.06).toFixed(3)})`,
        transformOrigin: "bottom left",
        background: "rgba(6,5,5,.95)", backdropFilter: "blur(18px)",
        border: `2px solid rgba(250,250,250,.14)`,
        boxShadow: "0 30px 90px rgba(0,0,0,.6)",
      }}>
        {/* title bar: three dots, no rounded corners anywhere in this brand */}
        <div style={{
          display: "flex", alignItems: "center", gap: 14,
          padding: "18px 24px", borderBottom: "2px solid rgba(250,250,250,.10)",
        }}>
          {[0, 1, 2].map((i) => (
            <div key={i} style={{
              width: 16, height: 16,
              background: i === 0 ? C.accent : "rgba(250,250,250,.22)",
            }} />
          ))}
          <div style={{
            fontFamily: FONT_BODY, fontSize: 22, letterSpacing: ".26em",
            textTransform: "uppercase", color: "rgba(250,250,250,.45)", marginLeft: 10,
          }}>{title}</div>
        </div>

        <div style={{padding: `${PAD}px ${PAD}px ${PAD + 8}px`}}>
          <div style={{
            fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
            fontSize: 54, lineHeight: "76px", color: C.paper, whiteSpace: "pre-wrap",
            wordBreak: "break-word",
          }}>
            <span style={{color: C.accentLit}}>$&nbsp;</span>
            {typed}
            <span style={{
              display: "inline-block", width: 26, height: 54, marginLeft: 4,
              background: cursor ? C.paper : "transparent",
              transform: "translateY(8px)",
            }} />
          </div>
          {output.map((line, i) => {
            const at = doneAt + 10 + i * 7;
            const p = spring({frame: frame - at, fps, config: {damping: 20, mass: 0.5, stiffness: 180}});
            if (p < 0.01) return null;
            return (
              <div key={i} style={{
                fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
                fontSize: 44, lineHeight: "64px",
                color: "rgba(250,250,250,.62)",
                opacity: p, transform: `translateY(${((1 - p) * 10).toFixed(1)}px)`,
              }}>{line}</div>
            );
          })}
        </div>
      </div>
    </AbsoluteFill>
  );
};
