import React from "react";
import {AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig} from "remotion";
import {Bg, Grain, Eyebrow} from "./Bg";
import {C, FONT_BODY, FONT_HEAD} from "./theme";
import {safeX} from "./stillsafe";

/**
 * The deletion test. "Delete a paragraph. Run the skill again. If the output
 * did not change, that paragraph was doing nothing."
 *
 * The mechanism is a single move: one paragraph is pulled OUT of the file and
 * falls away, the file closes over the hole, and a comparator scans the two
 * outputs and finds nothing. The continuous quantity is the comparator's
 * position - the match count, the verdict's confidence and the saved-token
 * readout all derive from it, so the scene is still working between beats.
 *
 * Opaque full frame; nothing at x >= SAFE_X.
 */
export type DeleteTestProps = {
  eyebrow: string;
  /** which line of the file is pulled */
  pullIndex?: number;
  verdict: string;
  note: string;
  beats?: number[];
};

const W = 3840, H = 2160, SAFE_X = safeX(2600);
// The file runs 250..1330 and the two outputs 1420..2570: the stage is full
// left to right, and the rows are tall enough to read at a glance.
const FILE_L = 250, FILE_T = 470, FILE_W = 1080, ROW_H = 74, ROWS = 14;
const OUT_L = 1420, OUT_T = 470, OUT_W = 555, OUT_GAP = 40;
const ease = (x: number) => (x < 0.5 ? 4 * x ** 3 : 1 - Math.pow(-2 * x + 2, 3) / 2);

export const DeleteTest: React.FC<DeleteTestProps> = ({
  eyebrow, pullIndex = 6, verdict, note, beats,
}) => {
  const frame = useCurrentFrame();
  const {fps, durationInFrames} = useVideoConfig();
  const t = frame / fps;
  const dur = durationInFrames / fps;
  const head = spring({frame, fps, config: {damping: 20, mass: 0.8, stiffness: 130}});

  const bPull = beats?.[0] ?? 1.2;
  const bRun = beats?.[1] ?? 3.0;
  const bSame = beats?.[2] ?? 4.6;

  // the pull, then the file closing over the hole
  const pull = ease(interpolate(t, [bPull, bPull + 0.9], [0, 1],
    {extrapolateLeft: "clamp", extrapolateRight: "clamp"}));
  const close = ease(interpolate(t, [bPull + 0.55, bPull + 1.5], [0, 1],
    {extrapolateLeft: "clamp", extrapolateRight: "clamp"}));

  // the comparator sweeps both outputs; everything after derives from it
  const scan = ease(interpolate(t, [bRun, Math.max(bRun + 1.4, bSame)], [0, 1],
    {extrapolateLeft: "clamp", extrapolateRight: "clamp"}));
  const OUT_H = ROWS * 62 + 40;
  const scanY = OUT_T + 20 + scan * OUT_H;
  const matched = Math.round(scan * ROWS);

  return (
    <AbsoluteFill>
      <Bg />

      <div style={{position: "absolute", left: FILE_L, top: 330}}>
        <Eyebrow on={head}>{eyebrow}</Eyebrow>
      </div>

      {/* ── the file ── */}
      <div style={{position: "absolute", left: FILE_L, top: FILE_T - 58, opacity: head,
                   fontFamily: FONT_BODY, fontSize: 28, fontWeight: 800, letterSpacing: ".24em",
                   textTransform: "uppercase", color: "rgba(250,250,250,.5)"}}>SKILL.md</div>
      <div style={{position: "absolute", left: FILE_L, top: FILE_T, width: FILE_W,
                   height: ROWS * ROW_H + 40,
                   background: "rgba(250,250,250,.05)",
                   border: "3px solid rgba(250,250,250,.22)",
                   opacity: head}} />

      {Array.from({length: ROWS}).map((_, i) => {
        const isPulled = i === pullIndex;
        // rows under the hole slide up as the file closes
        const shift = !isPulled && i > pullIndex ? -close * ROW_H : 0;
        const y = FILE_T + 20 + i * ROW_H + shift;
        const p = spring({frame: frame - Math.round((0.15 + i * 0.03) * fps), fps,
                          config: {damping: 17, mass: 0.6, stiffness: 190}});
        if (p < 0.005) return null;

        if (isPulled) {
          // the paragraph leaves the file to the left and falls away
          const x = FILE_L + 30 - pull * 300;
          return (
            <div key={i} style={{
              position: "absolute", left: x, top: y + pull * 240,
              width: FILE_W - 60, height: ROW_H - 14,
              background: `linear-gradient(90deg, ${C.accentLit}, ${C.accent})`,
              border: "2px solid #FF9A78",
              transform: `rotate(${(pull * -7).toFixed(2)}deg)`,
              opacity: (1 - pull * 0.85) * Math.min(1, p * 1.5),
              boxShadow: `0 0 ${(30 * (1 - pull)).toFixed(0)}px ${C.accent}aa`,
            }} />
          );
        }
        return (
          <div key={i} style={{
            position: "absolute", left: FILE_L + 30, top: y,
            width: (FILE_W - 60) - (i % 3) * 130, height: ROW_H - 22,
            background: `rgba(250,250,250,${(0.20 + (i % 2) * 0.06).toFixed(3)})`,
            opacity: Math.min(1, p * 1.5),
          }} />
        );
      })}

      {/* ── the two outputs ── */}
      {["before", "after"].map((tag, k) => {
        const x = OUT_L + k * (OUT_W + OUT_GAP);
        const shown = k === 0 ? head : ease(interpolate(t, [bRun - 0.4, bRun + 0.3], [0, 1],
          {extrapolateLeft: "clamp", extrapolateRight: "clamp"}));
        return (
          <React.Fragment key={tag}>
            <div style={{position: "absolute", left: x, top: OUT_T - 58, opacity: shown,
                         fontFamily: FONT_BODY, fontSize: 28, fontWeight: 800,
                         letterSpacing: ".24em", textTransform: "uppercase",
                         color: "rgba(250,250,250,.5)"}}>{tag}</div>
            <div style={{position: "absolute", left: x, top: OUT_T, width: OUT_W, height: OUT_H,
                         background: "rgba(250,250,250,.04)",
                         border: "3px solid rgba(250,250,250,.20)", opacity: shown}} />
            {Array.from({length: ROWS}).map((_, i) => (
              <div key={i} style={{
                position: "absolute", left: x + 24, top: OUT_T + 20 + i * 62,
                width: OUT_W - 48 - (i % 4) * 70, height: 28,
                background: i < matched
                  ? `rgba(255,255,255,.62)`
                  : `rgba(250,250,250,${(0.16 + shown * 0.08).toFixed(3)})`,
                opacity: shown,
              }} />
            ))}
          </React.Fragment>
        );
      })}

      {/* the comparator, the thing that is moving */}
      {scan > 0.001 && scan < 0.999 ? (
        <div style={{
          position: "absolute", left: OUT_L - 30, top: scanY - 3,
          width: OUT_W * 2 + OUT_GAP + 60, height: 6,
          background: `linear-gradient(90deg, transparent, ${C.accentLit}, transparent)`,
          boxShadow: `0 0 40px ${C.accent}`,
        }} />
      ) : null}

      {/* the readout: identical, derived from the scan */}
      <div style={{position: "absolute", left: OUT_L, top: OUT_T + OUT_H + 74,
                   width: OUT_W * 2 + OUT_GAP, opacity: head}}>
        <div style={{display: "flex", alignItems: "flex-end", gap: 24}}>
          <div style={{fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 220, lineHeight: "196px",
                       color: scan > 0.98 ? C.paper : "rgba(250,250,250,.55)",
                       textShadow: `0 0 50px ${C.accent}55`}}>{matched}</div>
          <div style={{paddingBottom: 18, fontFamily: FONT_BODY, fontSize: 30, fontWeight: 800,
                       letterSpacing: ".22em", textTransform: "uppercase",
                       color: "rgba(250,250,250,.5)", lineHeight: "38px"}}>
            lines<br />identical
          </div>
        </div>
      </div>

      <div style={{
        position: "absolute", left: FILE_L, top: FILE_T + ROWS * ROW_H + 110,
        width: SAFE_X - FILE_L - 60,
        opacity: ease(interpolate(t, [bSame, bSame + 0.7], [0, 1],
          {extrapolateLeft: "clamp", extrapolateRight: "clamp"})),
      }}>
        <div style={{fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 124, lineHeight: "132px",
                     color: C.accentLit, textShadow: "0 6px 30px rgba(0,0,0,.9)"}}>{verdict}</div>
        <div style={{fontFamily: FONT_BODY, fontSize: 46, fontWeight: 600, marginTop: 22,
                     color: "rgba(250,250,250,.7)"}}>{note}</div>
      </div>

      <Grain />
    </AbsoluteFill>
  );
};
