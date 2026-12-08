/**
 * The five commands the presenter actually ran, typed.
 *
 * Read straight off their own terminal at clip 2 source 43.5s - git clone, cd,
 * pnpm install, pnpm run build, pnpm dsh web - so the animation and the
 * footage the presenter cuts to eight seconds later are the same commands (lessons 38).
 * The presenter's terminal text is ~12px on the delivered frame and scrolls away; this is
 * the version a viewer can pause and copy.
 *
 * The one continuous quantity is the TYPE-IN: how many characters of the whole
 * block have landed. The caret's line, each line's brightness, the progress
 * rule and the moment the served URL is allowed to appear all derive from it.
 *
 * Like `Command` and `TypedPrompt`, it EXPORTS the frame each character lands
 * on, so sound.py can fire a keystroke cue on the exact frame rather than on a
 * guessed interval.
 *
 * Opaque full frame: no root fade (lessons 109), nothing at x >= SAFE_X.
 */
import React from "react";
import {AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig} from "remotion";
import {Bg, Grain, Eyebrow} from "./Bg";
import {C, FONT_BODY, FONT_HEAD} from "./theme";
import {safeX} from "./stillsafe";

export type InstallCommandsProps = {
  eyebrow: string;
  title: string;
  lines: string[];
  /** what the last command serves, shown once the block is typed */
  serves?: string;
  typeFor?: number;
  startAt?: number;
};

/** Seconds from the animation's start, one per character across the whole
 *  block. sound.py mirrors this exactly. */
export function installKeyOffsets(lines: string[], typeFor: number, startAt: number) {
  const n = lines.join("\n").length;
  return Array.from({length: n}, (_, i) => startAt + (typeFor * (i + 1)) / n);
}

const SAFE_X = safeX(2740), LX = 200;
const ease = (x: number) => (x < 0.5 ? 4 * x ** 3 : 1 - Math.pow(-2 * x + 2, 3) / 2);

export const InstallCommands: React.FC<InstallCommandsProps> = ({
  eyebrow, title, lines, serves, typeFor = 4.6, startAt = 0.9,
}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const t = frame / fps;

  const head = spring({frame, fps, config: {damping: 22, mass: 0.9, stiffness: 120}});

  // THE ONE CONTINUOUS QUANTITY: characters landed, across the whole block.
  const total = lines.join("\n").length;
  const typed = Math.max(0, Math.min(total, Math.floor(
    interpolate(t, [startAt, startAt + typeFor], [0, total],
      {extrapolateLeft: "clamp", extrapolateRight: "clamp"}))));
  const done = typed >= total;

  // how much of each line has landed, derived from `typed`
  let used = 0;
  const shown = lines.map((ln) => {
    const take = Math.max(0, Math.min(ln.length, typed - used));
    used += ln.length + 1;                       // +1 for the newline
    return take;
  });
  const activeLine = shown.findIndex((s, i) => s > 0 && s < lines[i].length);
  const progress = typed / total;

  const servesOn = done
    ? ease(interpolate(t, [startAt + typeFor + 0.25, startAt + typeFor + 0.95], [0, 1],
        {extrapolateLeft: "clamp", extrapolateRight: "clamp"}))
    : 0;

  const STAGE_W = SAFE_X - LX;
  const MONO = "ui-monospace, SFMono-Regular, Menlo, monospace";
  const ROW = 196;
  const BOX_T = 520;
  const BOX_H = lines.length * ROW + 120;

  return (
    <AbsoluteFill>
      <Bg />

      <div style={{position: "absolute", left: LX, top: 250}}>
        <Eyebrow on={head}>{eyebrow}</Eyebrow>
      </div>
      <div style={{
        position: "absolute", left: LX, top: 320, width: STAGE_W,
        opacity: head, transform: `translateY(${((1 - head) * 26).toFixed(1)}px)`,
        fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 128, letterSpacing: -2,
        color: C.paper, textShadow: "0 6px 34px rgba(0,0,0,.9)",
      }}>{title}</div>

      {/* the terminal */}
      <div style={{
        position: "absolute", left: LX, top: BOX_T, width: STAGE_W, height: BOX_H,
        background: "#0B0808",
        border: `4px solid ${done ? C.accentLit : "rgba(250,250,250,.22)"}`,
        boxShadow: done ? `0 0 70px ${C.accent}44, 0 30px 90px rgba(0,0,0,.75)`
                        : "0 30px 90px rgba(0,0,0,.75)",
        opacity: head,
      }} />

      {lines.map((ln, i) => {
        const take = shown[i];
        if (take <= 0) return null;
        const isActive = i === activeLine;
        return (
          <div key={ln} style={{
            position: "absolute", left: LX + 56, top: BOX_T + 58 + i * ROW,
            width: STAGE_W - 112, height: ROW - 22,
            display: "flex", alignItems: "center",
            fontFamily: MONO, fontSize: 64, whiteSpace: "pre",
            color: isActive || !done ? C.paper : "rgba(250,250,250,.80)",
          }}>
            <span style={{color: C.accentLit, marginRight: 24}}>$</span>
            {ln.slice(0, take)}
            {isActive ? (
              <span style={{
                color: C.accentLit,
                opacity: Math.floor(t * 2.4) % 2 ? 1 : 0.2,
              }}>▍</span>
            ) : null}
          </div>
        );
      })}

      {/* the progress rule: the same quantity, drawn */}
      <div style={{
        position: "absolute", left: LX, top: BOX_T + BOX_H + 48, 
        width: STAGE_W * progress, height: 12, background: C.accent,
        boxShadow: `0 0 ${26 + progress * 34}px ${C.accent}`,
      }} />

      {/* what it serves, once it is all in */}
      {serves ? (
        <div style={{
          position: "absolute", left: LX, top: BOX_T + BOX_H + 122, width: STAGE_W,
          opacity: servesOn,
          transform: `translateY(${((1 - servesOn) * 26).toFixed(1)}px)`,
          display: "flex", alignItems: "center", gap: 30,
        }}>
          <div style={{width: 30, height: 30, background: C.accentLit,
                       boxShadow: `0 0 26px ${C.accent}`}} />
          <div style={{
            fontFamily: FONT_BODY, fontSize: 66, fontWeight: 700,
            color: "rgba(250,250,250,.82)",
          }}>{serves}</div>
        </div>
      ) : null}

      <Grain />
    </AbsoluteFill>
  );
};
