// Glass soft boxes arriving BESIDE the presenter, one per spoken word ("animating X,
// Reddit, and GitHub when I mention them, also in a glass like subtly glowing
// motion design soft boxes"). Each box carries the REAL mark (simple-icons /
// app bundle) on its brand plate when there is one, else a short label.
// Column in the empty side margin, clear of the head region (1280..2600).
import React from "react";
import {AbsoluteFill, Img, staticFile, useCurrentFrame, useVideoConfig, interpolate, spring} from "remotion";
import {Glass, rgba, PAPER, MUTE, FONT_HEAD, FONT_BODY, backOut} from "./glass";

export type Chip = {at: number; text?: string; sub?: string; logo?: string; plate?: string; hue?: string};

export const Chips: React.FC<{items: Chip[]; hue: string; side?: "left" | "right" | "both"; size?: number; outAt?: number}> =
  ({items, hue, side = "left", size = 340, outAt}) => {
  const f = useCurrentFrame();
  const {fps, width: W, height: H, durationInFrames} = useVideoConfig();
  const t = f / fps, D = durationInFrames / fps;
  const out = interpolate(t, [(outAt ?? D) - 0.35, outAt ?? D], [0, 1], {extrapolateLeft: "clamp", extrapolateRight: "clamp"});
  const n = items.length;
  const ch = size;
  // SIZE EACH CHIP TO ITS OWN TEXT. A fixed 2.4x-height width put "Content
  // creators" through its right edge. Inter ExtraBold measures
  // ~0.66em per character; pad both sides and never go below the square.
  const widthOf = (it: Chip) => {
    const fs = ch * 0.24, pad = Math.round(ch * 0.16);
    const textW = it.text ? Math.max(it.text.length, (it.sub || "").length * 0.5) * fs * 0.66 : 0;
    const logoW = it.logo ? ch * 0.58 + (it.text ? 40 : 0) : 0;
    return Math.max(ch, Math.round(textW + logoW + 2 * pad));
  };
  const gap = 60;
  // ONE COLUMN WIDTH: ragged pills pinned to the margin read as a list of
  // separate toys; a shared width reads as one designed stack
  const colW = Math.max(...items.map(widthOf));
  // stack vertically, centred on the frame's vertical middle
  const perCol = side === "both" ? Math.ceil(n / 2) : n;
  const colH = perCol * ch + (perCol - 1) * gap;
  // THE STACK FLOATS AS ONE BODY. Each chip bobbing and tilting on its own
  // sine read as robotic twice ("the flow of their movement doesn't look
  // natural"); one slow shared drift is how the reference's panes breathe.
  const gx = Math.sin(t * 0.42) * 6, gy = Math.sin(t * 0.31 + 1.1) * 8;
  return (
    <AbsoluteFill style={{opacity: 1 - out, transform: `translate(${gx}px, ${gy}px)`}}>
      {items.map((it, i) => {
        const col = side === "both" ? (i % 2 === 0 ? "left" : "right") : side;
        const row = side === "both" ? Math.floor(i / 2) : i;
        const cw = side === "both" ? widthOf(it) : colW;
        const x = col === "left" ? 200 : W - 200 - cw;
        const y = Math.round((H - colH) / 2 + row * (ch + gap));
        // arrival: rises a short way out of blur and settles with NO overshoot
        // (a critically damped spring); position is final at mount, so only
        // clarity and a short rise change
        const p = spring({frame: f - Math.round(it.at * fps), fps, config: {damping: 26, mass: 1, stiffness: 140}});
        if (t < it.at) return null;
        const h2 = it.hue || hue;
        return (
          <div key={i} style={{position: "absolute", left: x + (col === "left" ? -1 : 1) * (1 - p) * 40, top: y + (1 - p) * 36,
            width: cw, height: ch, opacity: Math.min(1, p * 1.4), transform: `scale(${0.96 + 0.04 * p})`,
            filter: p < 0.95 ? `blur(${((0.95 - p) * 16).toFixed(1)}px)` : undefined}}>
            <Glass hue={h2} w={cw} h={ch} r={Math.round(ch * 0.22)} glow={1.3} lit={1.2}>
              <div style={{position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: it.logo && !it.text ? "center" : "flex-start",
                gap: 40, padding: `0 ${Math.round(ch * 0.16)}px`}}>
                {it.logo && <div style={{width: ch * 0.58, height: ch * 0.58, borderRadius: ch * 0.14, flex: "none",
                  background: it.plate || "transparent", display: "flex", alignItems: "center", justifyContent: "center"}}>
                  <Img src={staticFile(it.logo)} style={{width: it.plate ? "64%" : "100%", height: it.plate ? "64%" : "100%", objectFit: "contain"}} />
                </div>}
                {it.text && <div>
                  <div style={{fontFamily: FONT_HEAD, fontWeight: 800, fontSize: ch * 0.24, color: PAPER, lineHeight: 1.05, whiteSpace: "nowrap"}}>{it.text}</div>
                  {it.sub && <div style={{fontFamily: FONT_BODY, fontSize: ch * 0.12, color: MUTE, marginTop: 10, whiteSpace: "nowrap"}}>{it.sub}</div>}
                </div>}
              </div>
            </Glass>
          </div>
        );
      })}
    </AbsoluteFill>
  );
};
