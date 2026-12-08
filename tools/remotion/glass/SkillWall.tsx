// "When I say 800 security skills, animate behind me ... tens of skill mockups
// in glass like ui motion design popping up behind me" (script, #8). Also used
// for #9's library of 177 research skills.
//
// Every tile carries a REAL skill name from the repo's own skills/ folder
// (pulled via the GitHub API 2026-10-14) - a placeholder bar reads as unfinished
// art and is the one thing on screen that is definitely not real. The counter
// fills fast, STOPS on the repo's own number and stamps (an instrument has to
// reach its number). The presenter is matted in front (behind: true).
import React from "react";
import {AbsoluteFill, useCurrentFrame, useVideoConfig, interpolate} from "remotion";
import {rgba, PAPER, MUTE, FONT_HEAD, FONT_BODY, backOut, easeOut, enter} from "./glass";
import names from "./skillnames.json";

const rnd = (i: number) => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

export const SkillWall: React.FC<{set: "cyber" | "sci"; total: number; label: string; hue: string; fillDur?: number}> =
  ({set, total, label, hue, fillDur = 2.4}) => {
  const f = useCurrentFrame();
  const {fps, width: W, height: H, durationInFrames} = useVideoConfig();
  const t = f / fps, D = durationInFrames / fps;
  const list = (names as Record<string, string[]>)[set];
  const out = interpolate(t, [D - 0.5, D], [0, 1], {extrapolateLeft: "clamp", extrapolateRight: "clamp"});
  // tiles on a jittered grid; arrival order = distance from frame centre, so the
  // wall grows OUT from behind the presenter
  const cols = 7, rows = 12;
  const tw = 470, th = 96, gx = (W - cols * tw) / (cols + 1), gy = 34;
  const tiles: React.ReactNode[] = [];
  let k = 0;
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const name = list[k % list.length]; const idx = k; k++;
    const x = gx + c * (tw + gx) + (r % 2 ? tw * 0.45 : 0) - tw * 0.2 + (rnd(idx) - 0.5) * 40;
    const y = 120 + r * (th + gy) + (rnd(idx + 9) - 0.5) * 16;
    if (y > H - 80) continue;
    const dist = Math.hypot((x + tw / 2 - W / 2) / W, (y - H * 0.45) / H);
    const at = 0.15 + dist * fillDur * 1.3 + rnd(idx + 3) * 0.35;
    const p = interpolate(t, [at, at + 0.4], [0, 1], {extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: backOut});
    if (p <= 0) continue;
    const depth = 0.55 + rnd(idx + 5) * 0.45;          // some tiles sit further back
    const drift = Math.sin(t * 0.7 + idx) * 6;
    tiles.push(
      <div key={idx} style={{position: "absolute", left: x, top: y + drift + (1 - p) * 30, width: tw, height: th,
        borderRadius: 26, opacity: p * depth * (1 - out),
        transform: `scale(${(0.82 + 0.18 * p) * (0.86 + depth * 0.14)})`,
        background: `linear-gradient(160deg, ${rgba("#2A2A36", 0.55)}, ${rgba("#101016", 0.7)})`,
        boxShadow: `0 0 40px ${rgba(hue, 0.22 * depth)}, inset 0 2px 0 ${rgba("#fff", 0.22)}, inset 0 0 0 2px ${rgba("#fff", 0.10)}, 0 0 0 1px ${rgba(hue, 0.3)}`,
        display: "flex", alignItems: "center", gap: 18, padding: "0 26px", overflow: "hidden"}}>
        <span style={{width: 16, height: 16, borderRadius: 8, flex: "none", background: hue, boxShadow: `0 0 14px ${hue}`}} />
        <span style={{fontFamily: FONT_BODY, fontWeight: 600, fontSize: 30, color: rgba("#F4F4F8", 0.9), whiteSpace: "nowrap",
          overflow: "hidden", textOverflow: "ellipsis"}}>{name}</span>
      </div>);
  }
  // counter: fills inside the first ~70% of the fill, stops, stamps
  const cp = interpolate(t, [0.2, fillDur * 0.9], [0, 1], {extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: easeOut});
  const stamp = enter(t, fillDur * 0.9, 0.28);
  return (
    <AbsoluteFill style={{opacity: 1 - out}}>
      {tiles}
      <div style={{position: "absolute", left: 170, top: H * 0.06, textAlign: "left"}}>
        <div style={{display: "inline-block", fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 300, lineHeight: 1, color: PAPER,
          letterSpacing: "-0.04em", transform: `scale(${1 + 0.08 * Math.sin(Math.PI * stamp)})`,
          textShadow: `0 0 ${60 + 60 * stamp}px ${rgba(hue, 0.85)}, 0 6px 40px rgba(0,0,0,.6)`}}>{Math.round(total * cp).toLocaleString("en-US")}</div>
        <div style={{fontFamily: FONT_BODY, fontWeight: 600, fontSize: 64, color: MUTE, letterSpacing: "0.16em", marginTop: 10,
          textTransform: "uppercase", opacity: enter(t, 0.4, 0.4)}}>{label}</div>
      </div>
    </AbsoluteFill>
  );
};
