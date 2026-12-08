import React from "react";
import {AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig} from "remotion";
import {C, FONT_BODY, FONT_HEAD} from "./theme";
import {safeX} from "./stillsafe";

/**
 * Three options for the two-state contrast, used at four points in the film.
 *
 * All three have to carry a VERBAL claim ("Claude Code builds the machine /
 * Hermes runs it"), so the words cannot vanish entirely - the job is to make
 * the motion do the arguing and let the type sit second.
 */
export type ContrastOptProps = {
  eyebrow?: string;
  left: {tag: string; line: string};
  right: {tag: string; line: string};
  beats?: [number, number];
};

const W = 3840, H = 2160, SAFE_X = safeX(2560);
const ease = (x: number) => (x < 0.5 ? 4 * x ** 3 : 1 - Math.pow(-2 * x + 2, 3) / 2);

/* ───────────────────── A - COLLAPSE / LOCK ─────────────────────────
   Two columns of weight. The weak one cracks and drops out of frame; the
   strong one drives up and locks with a hard settle. Physical, and the meaning
   lands in the first half second. */
export const ContrastA: React.FC<ContrastOptProps> = ({
  eyebrow, left, right, beats = [0.3, 1.6],
}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const t = frame / fps;
  const pL = spring({frame: frame - Math.round(beats[0] * fps), fps,
                     config: {damping: 18, mass: 0.7, stiffness: 150}});
  const pR = spring({frame: frame - Math.round(beats[1] * fps), fps,
                     config: {damping: 11, mass: 0.7, stiffness: 210}});
  // the weak column collapses shortly after it arrives
  const fall = ease(interpolate(t, [beats[0] + 0.85, beats[0] + 1.7], [0, 1],
    {extrapolateLeft: "clamp", extrapolateRight: "clamp"}));
  const BASE = 1560;
  const hL = 300 * pL * (1 - fall * 0.86);
  const hR = 520 * pR;
  return (
    <AbsoluteFill>
      <AbsoluteFill style={{background:
        `radial-gradient(115% 92% at 44% 46%, #46201A 0%, #1C0C0A 46%, #070404 82%)`}} />
      {eyebrow ? (
        <div style={{position: "absolute", left: 230, top: 340,
                     fontFamily: FONT_BODY, fontSize: 36, fontWeight: 700,
                     letterSpacing: ".3em", textTransform: "uppercase",
                     color: C.accentLit, opacity: pL}}>{eyebrow}</div>
      ) : null}
      {/* the floor */}
      <div style={{position: "absolute", left: 200, top: BASE + 8, width: SAFE_X - 380, height: 4,
                   background: "rgba(255,255,255,.22)"}} />
      {/* weak column */}
      <div style={{position: "absolute", left: 260, top: BASE - hL, width: 760, height: hL,
                   background: "linear-gradient(180deg, rgba(255,255,255,.22), rgba(255,255,255,.05))",
                   border: "2px solid rgba(255,255,255,.20)",
                   transform: `translateY(${(fall * 240).toFixed(0)}px) rotate(${(fall * 5).toFixed(2)}deg)`,
                   opacity: 1 - fall * 0.75}} />
      {/* strong column */}
      <div style={{position: "absolute", left: 1320, top: BASE - hR, width: 960, height: hR,
                   background: `linear-gradient(180deg, ${C.accentLit}, ${C.accentDeep})`,
                   border: `2px solid #FF8A66`,
                   boxShadow: `0 0 70px ${C.accent}66`}} />
      <div style={{position: "absolute", left: 260, top: BASE + 60, width: 900, opacity: pL}}>
        <div style={{fontFamily: FONT_BODY, fontSize: 26, fontWeight: 800, letterSpacing: ".24em",
                     textTransform: "uppercase", color: "rgba(255,255,255,.45)"}}>{left.tag}</div>
        <div style={{fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 54, lineHeight: "62px",
                     color: "rgba(255,255,255,.6)", marginTop: 6}}>{left.line}</div>
      </div>
      <div style={{position: "absolute", left: 1320, top: BASE + 60, width: 1120, opacity: pR}}>
        <div style={{fontFamily: FONT_BODY, fontSize: 28, fontWeight: 800, letterSpacing: ".24em",
                     textTransform: "uppercase", color: "#FFB4A2"}}>{right.tag}</div>
        <div style={{fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 66, lineHeight: "76px",
                     color: C.paper, marginTop: 6}}>{right.line}</div>
      </div>
    </AbsoluteFill>
  );
};

/* ───────────────────── B - THE HARD WIPE ───────────────────────────
   One statement occupies the whole stage, then a brand-red wipe drives across
   and REPLACES it with the other. No two-up comparison at all: the screen
   itself changes its mind, which is the most direct way to show a shift. */
export const ContrastB: React.FC<ContrastOptProps> = ({
  eyebrow, left, right, beats = [0.3, 1.6],
}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const t = frame / fps;
  const inL = spring({frame: frame - Math.round(beats[0] * fps), fps,
                      config: {damping: 20, mass: 0.8, stiffness: 140}});
  const wipe = ease(interpolate(t, [beats[1], beats[1] + 0.7], [0, 1],
    {extrapolateLeft: "clamp", extrapolateRight: "clamp"}));
  const edge = wipe * (SAFE_X + 400);
  return (
    <AbsoluteFill>
      <AbsoluteFill style={{background:
        `radial-gradient(110% 90% at 40% 46%, #2A1412 0%, #150A09 48%, #060303 84%)`}} />
      {/* the OLD statement */}
      <div style={{position: "absolute", left: 240, top: 830, width: SAFE_X - 460, opacity: inL}}>
        <div style={{fontFamily: FONT_BODY, fontSize: 30, fontWeight: 800, letterSpacing: ".26em",
                     textTransform: "uppercase", color: "rgba(255,255,255,.45)"}}>{left.tag}</div>
        <div style={{fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 96, lineHeight: "108px",
                     color: "rgba(255,255,255,.62)", marginTop: 12}}>{left.line}</div>
      </div>
      {/* the wipe, and the NEW statement revealed behind its leading edge */}
      <div style={{position: "absolute", inset: 0, clipPath: `inset(0 ${(100 - wipe * 100).toFixed(2)}% 0 0)`}}>
        <AbsoluteFill style={{background:
          `linear-gradient(120deg, ${C.accentDeep} 0%, ${C.accent} 55%, #FF6A4A 100%)`}} />
        <div style={{position: "absolute", left: 240, top: 830, width: SAFE_X - 460}}>
          <div style={{fontFamily: FONT_BODY, fontSize: 30, fontWeight: 800, letterSpacing: ".26em",
                       textTransform: "uppercase", color: "rgba(255,255,255,.8)"}}>{right.tag}</div>
          <div style={{fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 104, lineHeight: "116px",
                       color: C.paper, marginTop: 12}}>{right.line}</div>
        </div>
      </div>
      {/* the wipe's leading edge, a hard bright bar */}
      {wipe > 0 && wipe < 1 && (
        <div style={{position: "absolute", left: edge - 10, top: 0, width: 12, height: H,
                     background: "#FFE9E2", boxShadow: "0 0 60px #FF8A66"}} />
      )}
      {eyebrow ? (
        <div style={{position: "absolute", left: 240, top: 700,
                     fontFamily: FONT_BODY, fontSize: 34, fontWeight: 700,
                     letterSpacing: ".3em", textTransform: "uppercase",
                     color: wipe > 0.5 ? "rgba(255,255,255,.85)" : C.accentLit, opacity: inL}}>{eyebrow}</div>
      ) : null}
    </AbsoluteFill>
  );
};

/* ───────────────────── C - THE STACK ───────────────────────────────
   Accumulation as the argument. The weak side drops ONE chip that lands and
   goes dark. The strong side stacks chip after chip into a tower that keeps
   growing past the top of the panel. Nothing to read to get it. */
export const ContrastC: React.FC<ContrastOptProps> = ({
  eyebrow, left, right, beats = [0.3, 1.6],
}) => {
  const frame = useCurrentFrame();
  const {fps, durationInFrames} = useVideoConfig();
  const t = frame / fps;
  const head = spring({frame, fps, config: {damping: 20, mass: 0.8, stiffness: 130}});
  const BASE = 1600, CH = 74, CW = 620;
  const N = 9;
  const chipT = (i: number) => beats[1] + 0.25 + i * 0.32;
  const stacked = Array.from({length: N}).filter((_, i) => t >= chipT(i)).length;
  const oneT = beats[0] + 0.35;
  const oneP = spring({frame: frame - Math.round(oneT * fps), fps,
                       config: {damping: 12, mass: 0.7, stiffness: 190}});
  const oneDead = ease(interpolate(t, [oneT + 0.5, oneT + 1.1], [0, 1],
    {extrapolateLeft: "clamp", extrapolateRight: "clamp"}));
  return (
    <AbsoluteFill>
      <AbsoluteFill style={{background:
        `radial-gradient(115% 92% at 46% 46%, #48211A 0%, #1D0D0B 46%, #070404 82%)`}} />
      {eyebrow ? (
        <div style={{position: "absolute", left: 230, top: 320,
                     fontFamily: FONT_BODY, fontSize: 36, fontWeight: 700,
                     letterSpacing: ".3em", textTransform: "uppercase",
                     color: C.accentLit, opacity: head}}>{eyebrow}</div>
      ) : null}
      <div style={{position: "absolute", left: 200, top: BASE + 10, width: SAFE_X - 380, height: 4,
                   background: "rgba(255,255,255,.22)"}} />

      {/* weak: one chip, lands, goes dark */}
      <div style={{position: "absolute", left: 300, top: BASE - CH - (1 - oneP) * 420,
                   width: CW, height: CH,
                   background: oneDead > 0.5 ? "rgba(255,255,255,.10)" : "rgba(255,255,255,.34)",
                   border: "2px solid rgba(255,255,255,.22)",
                   opacity: Math.min(1, oneP * 1.4)}} />

      {/* strong: chips stack up and keep going */}
      {Array.from({length: N}).map((_, i) => {
        if (t < chipT(i)) return null;
        const p = spring({frame: frame - Math.round(chipT(i) * fps), fps,
                          config: {damping: 12, mass: 0.6, stiffness: 210}});
        return (
          <div key={i} style={{
            position: "absolute", left: 1360, top: BASE - (i + 1) * (CH + 8) - (1 - p) * 380,
            width: CW + 220, height: CH,
            background: `linear-gradient(90deg, ${C.accentLit}, ${C.accent})`,
            border: "2px solid #FF8A66",
            boxShadow: `0 0 ${28 + i * 4}px ${C.accent}55`,
            opacity: Math.min(1, p * 1.5),
          }} />
        );
      })}

      <div style={{position: "absolute", left: 300, top: BASE + 60, width: 900, opacity: head}}>
        <div style={{fontFamily: FONT_BODY, fontSize: 26, fontWeight: 800, letterSpacing: ".24em",
                     textTransform: "uppercase", color: "rgba(255,255,255,.45)"}}>{left.tag}</div>
        <div style={{fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 54, lineHeight: "62px",
                     color: "rgba(255,255,255,.6)", marginTop: 6}}>{left.line}</div>
      </div>
      <div style={{position: "absolute", left: 1360, top: BASE + 60, width: 1100, opacity: head}}>
        <div style={{fontFamily: FONT_BODY, fontSize: 28, fontWeight: 800, letterSpacing: ".24em",
                     textTransform: "uppercase", color: "#FFB4A2"}}>{right.tag}</div>
        <div style={{fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 66, lineHeight: "76px",
                     color: C.paper, marginTop: 6}}>{right.line}</div>
      </div>
    </AbsoluteFill>
  );
};
