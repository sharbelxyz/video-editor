import React from "react";
import {AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig} from "remotion";
import {Bg, Grain, Eyebrow} from "./Bg";
import {C, FONT_BODY, FONT_HEAD} from "./theme";
import {safeX} from "./stillsafe";

/**
 * "Anything the skill only needs SOMETIMES does not belong in the main file.
 *  It goes in a references folder, and the agent opens it only when it
 *  actually needs it."
 *
 * The review note at 8:09: make this one full screen so the concept can be seen.
 *
 * The mechanism, and it is one continuous move: the fat SKILL.md on the left
 * has its sometimes-used blocks pulled OUT one at a time; each one flies into
 * the references folder and leaves a thin pointer line behind; the file closes
 * up and its token counter falls as it goes. The single quantity is HOW MUCH
 * HAS MOVED - the file's height, the counter, the folder's fill and the glow
 * on the pointer all derive from it, so the scene is still working between
 * beats rather than playing entrances and sitting still (lessons 172).
 *
 * The last beat is the payoff: the agent reaches in and opens exactly ONE
 * reference, which is the whole argument for the split.
 *
 * Opaque full frame; nothing at x >= SAFE_X, where the live bubble is drawn.
 */
export type SplitRefsProps = {
  eyebrow: string;
  /** rows of the file; `ref` marks the ones that move out */
  rows: {label: string; ref?: boolean}[];
  before: string;
  after: string;
  verdict: string;
  beats?: number[];
};

const W = 3840, H = 2160, SAFE_X = safeX(2600);
// Scaled so the file runs 240..1300 and the folder 1420..2560, and the two
// of them plus the counter fill the stage top to bottom.
const FX = 240, FY = 430, FW = 1060, ROW_H = 132, PAD = 28;
const DX = 1420, DY = 430, DW = 1140;          // the references folder
const ease = (x: number) => (x < 0.5 ? 4 * x ** 3 : 1 - Math.pow(-2 * x + 2, 3) / 2);

export const SplitRefs: React.FC<SplitRefsProps> = ({
  eyebrow, rows, before, after, verdict, beats,
}) => {
  const frame = useCurrentFrame();
  const {fps, durationInFrames} = useVideoConfig();
  const t = frame / fps;
  const dur = durationInFrames / fps;
  const head = spring({frame, fps, config: {damping: 20, mass: 0.8, stiffness: 130}});

  const moving = rows.map((r, i) => ({...r, i})).filter((r) => r.ref);
  const at = (k: number) => beats?.[k] ?? 1.1 + k * 1.0;
  // the OPEN beat is the last one: the agent reaching for a single reference
  const openAt = beats?.[moving.length] ?? at(moving.length - 1) + 1.4;

  // how far each moving row has travelled, 0..1
  const prog = (k: number) =>
    ease(interpolate(t, [at(k), at(k) + 0.95], [0, 1],
      {extrapolateLeft: "clamp", extrapolateRight: "clamp"}));

  // THE quantity: total fraction moved out. Everything below derives from it.
  const movedF = moving.reduce((a, _, k) => a + prog(k), 0) / Math.max(1, moving.length);

  // the counter falls as the blocks leave
  const nBefore = parseInt(before.replace(/[^0-9]/g, ""), 10) || 0;
  const nAfter = parseInt(after.replace(/[^0-9]/g, ""), 10) || 0;
  const count = Math.round(nBefore + (nAfter - nBefore) * movedF);

  // where a row sits once the ones above it have gone
  const yOf = (idx: number) => {
    let y = FY + PAD;
    for (let j = 0; j < idx; j++) {
      const k = moving.findIndex((m) => m.i === j);
      y += k >= 0 ? ROW_H * (1 - prog(k) * 0.62) : ROW_H;   // a pointer is thinner
    }
    return y;
  };
  const fileH = yOf(rows.length) - FY + PAD;

  const opened = ease(interpolate(t, [openAt, openAt + 0.8], [0, 1],
    {extrapolateLeft: "clamp", extrapolateRight: "clamp"}));

  return (
    <AbsoluteFill>
      <Bg />
      <div style={{position: "absolute", left: FX, top: 340}}>
        <Eyebrow on={head}>{eyebrow}</Eyebrow>
      </div>

      {/* ── the file ── */}
      <div style={{position: "absolute", left: FX, top: FY - 56, opacity: head,
                   fontFamily: FONT_BODY, fontSize: 30, fontWeight: 800,
                   letterSpacing: ".24em", textTransform: "uppercase",
                   color: "rgba(250,250,250,.5)"}}>SKILL.md</div>
      <div style={{position: "absolute", left: FX, top: FY, width: FW, height: fileH,
                   background: "rgba(250,250,250,.05)",
                   border: "3px solid rgba(250,250,250,.24)", opacity: head}} />

      {rows.map((r, idx) => {
        const k = moving.findIndex((m) => m.i === idx);
        const p = k >= 0 ? prog(k) : 0;
        const y = yOf(idx);
        const arrive = spring({frame: frame - Math.round((0.1 + idx * 0.05) * fps), fps,
                               config: {damping: 17, mass: 0.6, stiffness: 190}});
        if (arrive < 0.005) return null;
        // a reference that has moved leaves a thin lit POINTER behind
        const h = k >= 0 ? ROW_H * (1 - p * 0.62) - 14 : ROW_H - 14;
        return (
          <div key={idx} style={{
            position: "absolute", left: FX + PAD, top: y, width: FW - PAD * 2, height: Math.max(10, h),
            background: k >= 0
              ? (p > 0.6 ? `rgba(255,61,51,${(0.10 + p * 0.20).toFixed(3)})`
                         : `linear-gradient(90deg, ${C.accentLit}, ${C.accent})`)
              : "rgba(250,250,250,.20)",
            border: k >= 0 && p > 0.6 ? `2px dashed rgba(255,61,51,${p.toFixed(2)})` : "none",
            opacity: Math.min(1, arrive * 1.5),
            display: "flex", alignItems: "center",
            overflow: "hidden",
          }}>
            <div style={{fontFamily: FONT_BODY, fontSize: 40, fontWeight: 700,
                         color: k >= 0 && p > 0.6 ? "#FFB4A2" : "rgba(255,255,255,.85)",
                         paddingLeft: 22, whiteSpace: "nowrap"}}>
              {k >= 0 && p > 0.6 ? `see references/ ${r.label}` : r.label}
            </div>
          </div>
        );
      })}

      {/* the counter, derived from how much has moved */}
      <div style={{position: "absolute", left: FX, top: FY + fileH + 90, opacity: head}}>
        <div style={{display: "flex", alignItems: "flex-end", gap: 22}}>
          <div style={{fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 210, lineHeight: "184px",
                       color: movedF > 0.9 ? C.paper : C.accentLit,
                       textShadow: `0 0 46px ${C.accent}55`}}>{count.toLocaleString()}</div>
          <div style={{paddingBottom: 14, fontFamily: FONT_BODY, fontSize: 30, fontWeight: 800,
                       letterSpacing: ".22em", textTransform: "uppercase",
                       color: "rgba(250,250,250,.5)"}}>tokens loaded<br />every message</div>
        </div>
      </div>

      {/* ── the references folder ── */}
      <div style={{position: "absolute", left: DX, top: DY - 56, opacity: head,
                   fontFamily: FONT_BODY, fontSize: 30, fontWeight: 800,
                   letterSpacing: ".24em", textTransform: "uppercase",
                   color: "rgba(250,250,250,.5)"}}>references/</div>
      <div style={{position: "absolute", left: DX, top: DY, width: DW,
                   height: moving.length * (ROW_H + 24) + 48,
                   border: "4px dashed rgba(250,250,250,.26)", opacity: head}} />

      {moving.map((m, k) => {
        const p = prog(k);
        if (p < 0.02) return null;
        const y = DY + 24 + k * (ROW_H + 24);
        // it flies from its row to the folder
        const x = FX + PAD + (DX + 20 - FX - PAD) * p;
        const yy = yOf(m.i) + (y - yOf(m.i)) * p;
        // the one the agent opens at the end
        const isOpen = k === 0 && opened > 0.01;
        return (
          <div key={k} style={{
            position: "absolute", left: x, top: yy,
            width: (FW - PAD * 2) + ((DW - 40) - (FW - PAD * 2)) * p,
            height: ROW_H,
            background: isOpen
              ? `linear-gradient(90deg, ${C.accentLit}, ${C.accent})`
              : `rgba(198,12,12,${(0.18 + p * 0.22).toFixed(3)})`,
            border: `3px solid rgba(255,61,51,${(0.4 + p * 0.5).toFixed(2)})`,
            boxShadow: isOpen ? `0 0 ${(30 + opened * 70).toFixed(0)}px ${C.accent}` : "none",
            display: "flex", alignItems: "center", overflow: "hidden",
            transform: `scale(${(1 + (isOpen ? opened * 0.04 : 0)).toFixed(3)})`,
          }}>
            <div style={{fontFamily: FONT_BODY, fontSize: 40, fontWeight: 700,
                         color: C.paper, paddingLeft: 26, whiteSpace: "nowrap"}}>{m.label}</div>
          </div>
        );
      })}

      {/* the payoff: opened only when it is actually needed */}
      {opened > 0.02 ? (
        <div style={{position: "absolute", left: DX, top: DY + moving.length * (ROW_H + 24) + 96,
                     width: DW, opacity: opened,
                     fontFamily: FONT_BODY, fontSize: 40, fontWeight: 800,
                     letterSpacing: ".16em", textTransform: "uppercase", color: C.accentLit}}>
          opened only when needed
        </div>
      ) : null}

      <div style={{
        position: "absolute", left: FX, top: 1780, width: SAFE_X - FX - 60,
        opacity: ease(interpolate(t, [openAt + 0.4, openAt + 1.1], [0, 1],
          {extrapolateLeft: "clamp", extrapolateRight: "clamp"})),
        fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 104, lineHeight: "112px",
        color: C.paper, textShadow: "0 6px 30px rgba(0,0,0,.9)",
      }}>{verdict}</div>

      <Grain />
    </AbsoluteFill>
  );
};
