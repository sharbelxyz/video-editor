// A slash command being TYPED into a Claude Code prompt, then run.
//
// STANDING RULE from the presenter: every command named out loud gets this
// treatment, with a key click on every keystroke. It is an add-on over camera,
// never full frame - the presenter is explaining, not demoing, so the presenter's face stays.
//
// `cmdKeyFrames` is exported for the same reason Terminal.keyFrames is: the
// sound pass fires a click on the exact frame a character appears, rather than
// on a guessed interval that drifts out of step within two words.
import React from "react";
import {AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig} from "remotion";
import {C, FONT_HEAD, FONT_BODY} from "./theme";

const MONO = 'ui-monospace, SFMono-Regular, Menlo, "Roboto Mono", monospace';

export type CommandProps = {
  /** the command, including the slash */
  cmd: string;
  /** what it does, one short line under the prompt */
  note?: string;
  /** lines printed after it runs */
  result?: string[];
  /** seconds the typing pass takes */
  typeFor?: number;
  /** seconds into the slot at which typing starts */
  startAt?: number;
  /** invert to a red FIELD for the destructive one. The accent already IS
   *  red, so danger cannot be signalled by adding red (theme rule). */
  warn?: boolean;
  /** the app named in the window chrome. Was hardcoded to Claude Code, which
   *  is wrong on a Codex video (lessons 19). */
  app?: string;
};

export function cmdKeyFrames(cmd: string, fps: number, typeFor: number, start: number) {
  const n = cmd.length;
  const w: number[] = [];
  for (let i = 0; i < n; i++) {
    let k = 1;
    if (cmd[i] === "/") k = 1.6;
    if (cmd[i] === " ") k = 1.8;
    k *= 0.8 + ((i * 2654435761) % 1000) / 2400;   // deterministic jitter
    w.push(k);
  }
  const sum = w.reduce((a, b) => a + b, 0);
  let acc = 0;
  return w.map((x) => {
    acc += x;
    return Math.round(start + (acc / sum) * typeFor * fps);
  });
}

const ease = (x: number) => (x < 0.5 ? 4 * x ** 3 : 1 - Math.pow(-2 * x + 2, 3) / 2);

export const Command: React.FC<CommandProps> = ({
  cmd, note, result = [], typeFor = 0.9, startAt = 0.35, warn = false, app = "claude code",
}) => {
  const frame = useCurrentFrame();
  const {fps, durationInFrames, width} = useVideoConfig();
  const K = width / 1920;

  const IN = spring({frame, fps, config: {damping: 21, mass: 0.8, stiffness: 155}});
  const OUT = 1 - ease(interpolate(frame, [durationInFrames - 20, durationInFrames - 7],
    [0, 1], {extrapolateLeft: "clamp", extrapolateRight: "clamp"}));
  const on = Math.min(IN * 1.35, OUT);
  if (on <= 0.003) return null;

  const keys = cmdKeyFrames(cmd, fps, typeFor, Math.round(startAt * fps));
  const shown = keys.filter((f) => frame >= f).length;
  const typed = cmd.slice(0, shown);
  const done = shown >= cmd.length;
  const doneAt = keys[keys.length - 1] ?? 0;
  // the return press, then the result
  const ranAt = doneAt + Math.round(fps * 0.30);
  const ran = frame >= ranAt;
  const caret = !done || Math.floor((frame - doneAt) / 13) % 2 === 0;

  return (
    <AbsoluteFill>
      {/* BOTTOM-ANCHORED, which is correct at any shot size - this camera
          changes framing inside a single take (lessons 23, 102). */}
      <div style={{
        // A COMPACT BOTTOM BAND. It was 707px tall at 4K, so its top sat at
        // y=1213 - inside the head region the placement gate protects. The
        // myth cards the presenter approved are ~370px and sit at y=1748; this matches
        // that budget instead of being a tall panel (lessons 102, 103).
        position: "absolute", left: 150 * K, bottom: 60 * K, width: 1180 * K,
        opacity: on,
        transform: `translateY(${((1 - IN) * 34 * K).toFixed(1)}px)`,
      }}>
        <div style={{
          background: warn ? "rgba(70,6,6,.95)" : "rgba(8,6,6,.94)",
          border: `${2 * K}px solid ${warn ? C.accent : "rgba(250,250,250,.16)"}`,
          boxShadow: `0 ${18 * K}px ${80 * K}px rgba(0,0,0,.82)`,
        }}>
          {/* window chrome, so it reads as a terminal and not a caption */}
          <div style={{
            display: "flex", alignItems: "center", gap: 10 * K,
            padding: `${9 * K}px ${18 * K}px`,
            borderBottom: `${2 * K}px solid rgba(250,250,250,.10)`,
          }}>
            {["#FF5F57", "#FEBC2E", "#28C840"].map((c) => (
              <div key={c} style={{
                width: 11 * K, height: 11 * K, borderRadius: "50%", background: c,
                opacity: 0.85,
              }} />
            ))}
            <span style={{
              marginLeft: 12 * K, fontFamily: FONT_BODY, fontSize: 18 * K,
              fontWeight: 700, letterSpacing: ".12em", textTransform: "uppercase",
              color: "rgba(250,250,250,.42)",
            }}>{app}</span>
          </div>

          <div style={{padding: `${16 * K}px ${22 * K}px`}}>
            <div style={{display: "flex", alignItems: "baseline", gap: 14 * K,
                          justifyContent: "space-between"}}>
              <div style={{display: "flex", alignItems: "baseline", gap: 14 * K}}>
              <span style={{
                fontFamily: MONO, fontSize: 40 * K, color: C.accentLit, fontWeight: 700,
              }}>&gt;</span>
              <span style={{
                fontFamily: MONO, fontSize: 44 * K, color: C.paper, fontWeight: 600,
                letterSpacing: -0.5,
              }}>
                {typed}
                <span style={{
                  opacity: caret ? 1 : 0, color: C.accentLit,
                  // a block caret, like the real prompt
                  borderBottom: `${4 * K}px solid ${C.accentLit}`,
                  paddingRight: 16 * K, marginLeft: 3 * K,
                }} />
              </span>
              </div>
              {ran && result.length > 0 && (
                <div style={{textAlign: "right"}}>
                {result.map((r, i) => {
                  const p = spring({frame: frame - ranAt - i * 5, fps,
                                    config: {damping: 18, mass: 0.6, stiffness: 200}});
                  if (p < 0.02) return null;
                  return (
                    <div key={i} style={{
                      fontFamily: MONO, fontSize: 26 * K, lineHeight: 1.34,
                      color: r.startsWith("!") ? C.accentLit : "rgba(250,250,250,.74)",
                      opacity: Math.min(1, p * 1.5),
                      transform: `translateX(${((1 - p) * 14 * K).toFixed(1)}px)`,
                      whiteSpace: "nowrap",
                    }}>{r.replace(/^!/, "")}</div>
                  );
                })}
                </div>
              )}
            </div>
          </div>
        </div>

        {note && (
          <div style={{
            marginTop: 10 * K,
            fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 34 * K,
            color: warn ? C.accentLit : C.paper, letterSpacing: -0.4,
            textShadow: "0 4px 30px rgba(5,4,4,.8)",
            opacity: ease(interpolate(frame, [ranAt, ranAt + 12], [0, 1],
              {extrapolateLeft: "clamp", extrapolateRight: "clamp"})),
          }}>{note}</div>
        )}
      </div>
    </AbsoluteFill>
  );
};
