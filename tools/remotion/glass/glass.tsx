// THE GLASS SYSTEM for "10 New Hermes Agent Skills".
//
// Measured off the reference the presenter pointed at (REFERENCE.md in the project): a
// charcoal room, never pure black; ONE ambient hue per moment; glass = a
// translucent fill, a 1-2px light rim brighter along the top edge, coloured
// light blobs INSIDE the pane and a soft outer glow of the same hue. No drop
// shadows: depth comes from glow, layering and slow drift.
//
// Two render-cost rules from lessons 244 are built in rather than remembered:
// no backdrop-filter anywhere (20x slower at 4K), and glows are radial
// gradients or a single CSS box-shadow on a plain div, never an SVG filter.
import React from "react";
import {interpolate, Easing, useCurrentFrame} from "remotion";

export const INK = "#0B0B0F";         // the room: charcoal with a cold cast
export const INK2 = "#121218";
export const PAPER = "#F4F4F8";
export const MUTE = "rgba(244,244,248,.58)";
export const BRAND_ACCENT = "#3B82F6";   // countdown numbers + CTAs only
export const RED_LIT = "#60A5FA";

// One ambient hue per skill (user decision 2026-10-14). Picked against each
// skill's own artwork so the glow agrees with the demo it frames.
export const HUE: Record<string, string> = {
  hook: "#8B7BFF",
  s10: "#FF7A4D",   // Diagram Design: its own coral accent
  s9: "#38D5F2",    // Scientific: data cyan
  s8: "#3CFF9A",    // Cybersecurity: terminal green
  s7: "#FF5FA8",    // Taste: rose
  s6: "#FFB12E",    // Hyperframes: its amber/red demo
  s5: "#4F86FF",    // Agent Reach: electric blue
  s4: "#A07BFF",    // Gbrain: violet
  s3: "#FF8FC8",    // I Have ADHD: its pink brain
  s2: "#2FE3C4",    // Planning With Files: teal
  s1: "#8EC5FF",    // Ponytail: its blue->violet gradient
  hm: "#3B82F6",
};

export const FONT_HEAD = '"Inter", "Inter", sans-serif';
export const FONT_BODY = 'Inter, -apple-system, "Helvetica Neue", sans-serif';
export const FONT_MONO = '"SF Mono", "JetBrains Mono", Menlo, monospace';

export const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
export const easeOut = Easing.bezier(0.16, 1, 0.3, 1);       // fast in, long settle
export const easeInOut = Easing.bezier(0.65, 0, 0.35, 1);
export const backOut = Easing.bezier(0.34, 1.45, 0.64, 1);   // the poster's small overshoot

/** progress 0..1 of an element entering at `at` seconds over `dur`. */
export const enter = (t: number, at: number, dur = 0.45, ease = easeOut) =>
  interpolate(t, [at, at + dur], [0, 1], {extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: ease});

/** hex -> rgba */
export const rgba = (hex: string, a: number) => {
  const h = hex.replace("#", "");
  const n = parseInt(h.length === 3 ? h.split("").map((c) => c + c).join("") : h, 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
};

/**
 * A glass pane. Children sit inside. `glow` scales the outer halo; `lit` the
 * inner light blobs. Everything is one div tree, no filters.
 */
export const Glass: React.FC<{
  hue: string; w: number; h: number; r?: number; glow?: number; lit?: number;
  tint?: number; style?: React.CSSProperties; children?: React.ReactNode;
}> = ({hue, w, h, r = 36, glow = 1, lit = 1, tint = 0.46, style, children}) => {
  const fr = useCurrentFrame(); const tt = fr / 50;
  const bx = Math.sin(tt * 0.6 + w * 0.001) * w * 0.12, by = Math.cos(tt * 0.45 + h * 0.001) * h * 0.1;
  return (
  <div style={{
    position: "absolute", width: w, height: h, borderRadius: r, overflow: "hidden",
    background: `linear-gradient(160deg, ${rgba("#2A2A36", tint)} 0%, ${rgba("#101016", tint + 0.12)} 100%)`,
    boxShadow: [
      `0 0 ${90 * glow}px ${rgba(hue, 0.28 * glow)}`,          // outer ambient glow
      `inset 0 3px 0 ${rgba("#FFFFFF", 0.30)}`,                 // lit top rim
      `inset 0 0 0 2px ${rgba("#FFFFFF", 0.16)}`,               // hairline rim
      `0 0 0 1px ${rgba(hue, 0.35)}`,                           // tinted outer edge
      `inset 0 -${h * 0.35}px ${h * 0.4}px -${h * 0.3}px ${rgba(hue, 0.18 * lit)}`, // floor bounce
    ].join(","),
    ...style,
  }}>
    {/* light blobs inside the pane */}
    <div style={{position: "absolute", left: -w * 0.25 + bx, top: -h * 0.3 + by, width: w * 0.9, height: w * 0.9,
      borderRadius: "50%", background: `radial-gradient(circle, ${rgba(hue, 0.30 * lit)} 0%, ${rgba(hue, 0)} 65%)`}} />
    <div style={{position: "absolute", right: -w * 0.3 + bx * 0.7, bottom: -h * 0.25 - by, width: w * 0.8, height: w * 0.8,
      borderRadius: "50%", background: `radial-gradient(circle, ${rgba(hue, 0.16 * lit)} 0%, ${rgba(hue, 0)} 65%)`}} />
    {/* specular sheen across the top third */}
    <div style={{position: "absolute", inset: 0,
      background: `linear-gradient(180deg, ${rgba("#FFFFFF", 0.08)} 0%, ${rgba("#FFFFFF", 0)} 38%)`}} />
    <div style={{position: "absolute", inset: 0}}>{children}</div>
  </div>
  );
};

/**
 * Word-by-word reveal, the reference's caption move: each word rises ~10px and
 * resolves from blur on its OWN beat (seconds). Words without a beat use the
 * previous one plus `step`.
 */
export const Words: React.FC<{
  text: string; t: number; beats?: number[]; start?: number; step?: number;
  size: number; color?: string; weight?: number; font?: string; accent?: string[];
  accentColor?: string; glow?: string; spacing?: number; lineHeight?: number; align?: "left" | "center" | "right";
  maxWidth?: number; upper?: boolean;
}> = ({text, t, beats, start = 0, step = 0.12, size, color = PAPER, weight = 600, font = FONT_HEAD,
       accent = [], accentColor, glow, spacing = -0.01, lineHeight = 1.08, align = "left", maxWidth, upper}) => {
  const words = text.split(" ");
  return (
    <div style={{fontFamily: font, fontSize: size, fontWeight: weight, color, lineHeight,
      letterSpacing: `${spacing}em`, textAlign: align, maxWidth, textTransform: upper ? "uppercase" : undefined}}>
      {words.map((wd, i) => {
        const at = beats && beats[i] !== undefined ? beats[i] : start + i * step;
        const p = enter(t, at, 0.38);
        const isAcc = accent.includes(wd.replace(/[^\w']/g, "").toLowerCase());
        const col = isAcc && accentColor ? accentColor : color;
        return (
          <span key={i} style={{display: "inline-block", marginRight: "0.26em", opacity: p,
            transform: `translateY(${(1 - p) * size * 0.22}px)`, filter: p < 1 ? `blur(${(1 - p) * size * 0.12}px)` : undefined,
            color: col, textShadow: isAcc && glow ? `0 0 ${size * 0.5}px ${rgba(glow, 0.7)}` : undefined}}>{wd}</span>
        );
      })}
    </div>
  );
};

/** The full-scene room: charcoal, two slow ambient blobs of the hue, a floor arc of light, grain. */
export const Room: React.FC<{hue: string; t: number; W: number; H: number; floor?: number; hue2?: string}> =
  ({hue, t, W, H, floor = 1, hue2}) => {
  const dx = Math.sin(t * 0.21) * W * 0.04, dy = Math.cos(t * 0.17) * H * 0.04;
  return (
    <div style={{position: "absolute", inset: 0, background: `radial-gradient(120% 90% at 50% 40%, ${INK2} 0%, ${INK} 70%)`, overflow: "hidden"}}>
      <div style={{position: "absolute", left: W * 0.08 + dx, top: H * 0.05 + dy, width: W * 0.55, height: W * 0.55, borderRadius: "50%",
        background: `radial-gradient(circle, ${rgba(hue, 0.13)} 0%, ${rgba(hue, 0)} 62%)`}} />
      <div style={{position: "absolute", right: W * 0.02 - dx, top: H * 0.25 - dy, width: W * 0.45, height: W * 0.45, borderRadius: "50%",
        background: `radial-gradient(circle, ${rgba(hue2 || hue, 0.09)} 0%, ${rgba(hue2 || hue, 0)} 62%)`}} />
      {/* floor: an arc of light rising from the bottom edge, as in the reference */}
      <div style={{position: "absolute", left: -W * 0.2, right: -W * 0.2, bottom: -H * 0.62, height: H * 0.8, borderRadius: "50%",
        boxShadow: `0 -${H * 0.02}px ${H * 0.08}px ${rgba(hue, 0.55 * floor)}, inset 0 ${H * 0.01}px ${H * 0.03}px ${rgba(hue, 0.6 * floor)}`,
        background: `radial-gradient(60% 40% at 50% 0%, ${rgba(hue, 0.35 * floor)} 0%, ${rgba(hue, 0)} 70%)`}} />
      <Grain t={t} />
    </div>
  );
};

/** deterministic film grain: a tiled noise svg shifted per frame */
export const Grain: React.FC<{t: number; o?: number}> = ({t, o = 0.05}) => {
  const k = Math.floor(t * 25) % 7;
  return <div style={{position: "absolute", inset: -40, opacity: o, mixBlendMode: "overlay",
    transform: `translate(${(k * 37) % 40 - 20}px, ${(k * 53) % 40 - 20}px)`,
    backgroundImage: `url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='256' height='256'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='2' seed='${k}'/></filter><rect width='256' height='256' filter='url(%23n)'/></svg>")`}} />;
};
