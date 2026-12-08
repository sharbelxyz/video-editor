import React from "react";
import {AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig} from "remotion";
import {C, FONT_BODY, FONT_HEAD} from "./theme";
import {safeX} from "./stillsafe";

/**
 * Three options for "what this video covers".
 *
 * The brief every one of them has to satisfy: BRIGHT, mostly unreadable, a few
 * legible, never the last one (that is the payoff). The viewer should see that
 * there is a plan and how big it is without being handed it.
 */
export type AgendaOptProps = {items: string[]; reveal?: number[]; eyebrow?: string};

const W = 3840, H = 2160, SAFE_X = safeX(2560);
const ease = (x: number) => (x < 0.5 ? 4 * x ** 3 : 1 - Math.pow(-2 * x + 2, 3) / 2);

const Eyebrow: React.FC<{text: string; o: number; top?: number}> = ({text, o, top = 250}) => (
  <div style={{position: "absolute", left: 210, top,
               fontFamily: FONT_BODY, fontSize: 38, fontWeight: 700,
               letterSpacing: ".32em", textTransform: "uppercase",
               color: C.accentLit, opacity: o}}>{text}</div>
);

/* ───────────────────────── A - THE DOSSIER ─────────────────────────
   Classified file. Every line is a record; most are REDACTED behind a hard
   black bar that slams across it. Two survive. Reads instantly as "there is
   something here you are not being told yet". */
export const AgendaA: React.FC<AgendaOptProps> = ({
  items, reveal = [0, 6], eyebrow = "What this video covers",
}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const t = frame / fps;
  const head = spring({frame, fps, config: {damping: 20, mass: 0.8, stiffness: 130}});
  const ROW = 150, TOP = 430;
  return (
    <AbsoluteFill>
      <AbsoluteFill style={{background:
        `radial-gradient(110% 90% at 34% 42%, #4A2119 0%, #1E0D0B 46%, #080404 82%)`}} />
      <Eyebrow text={eyebrow} o={head} />
      {items.map((label, i) => {
        const b = 0.30 + i * 0.26;
        const p = spring({frame: frame - Math.round(b * fps), fps,
                          config: {damping: 15, mass: 0.6, stiffness: 180}});
        if (p < 0.01) return null;
        const open = reveal.includes(i);
        // the redaction bar slams in a beat after the line lands
        const bar = ease(interpolate(t, [b + 0.16, b + 0.36], [0, 1],
          {extrapolateLeft: "clamp", extrapolateRight: "clamp"}));
        return (
          <div key={i} style={{
            position: "absolute", left: 210, top: TOP + i * ROW,
            width: SAFE_X - 420, display: "flex", alignItems: "center", gap: 30,
            opacity: Math.min(1, p * 1.5),
            transform: `translateX(${((1 - p) * -36).toFixed(1)}px)`,
          }}>
            <div style={{fontFamily: FONT_BODY, fontSize: 30, fontWeight: 800,
                         letterSpacing: ".2em", color: "rgba(255,255,255,.45)", width: 70}}>
              {String(i + 1).padStart(2, "0")}
            </div>
            <div style={{position: "relative", flex: 1}}>
              <div style={{fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 72,
                           color: open ? C.paper : "rgba(255,255,255,.9)",
                           whiteSpace: "nowrap"}}>{label}</div>
              {!open && (
                <div style={{
                  position: "absolute", left: -14, top: 4, height: 84,
                  width: `${(bar * 100).toFixed(1)}%`,
                  background: C.accentLit,
                  boxShadow: `0 0 40px ${C.accent}`,
                }} />
              )}
            </div>
          </div>
        );
      })}
    </AbsoluteFill>
  );
};

/* ───────────────────────── B - THE DEPTH STACK ─────────────────────
   Cards receding into space on a slow dolly. The two at the front are sharp;
   everything behind is progressively blurred and dimmer. Cinematic, and the
   blur is justified by DEPTH rather than applied as an effect. */
export const AgendaB: React.FC<AgendaOptProps> = ({
  items, reveal = [0, 4], eyebrow = "What this video covers",
}) => {
  const frame = useCurrentFrame();
  const {fps, durationInFrames} = useVideoConfig();
  const t = frame / fps;
  const head = spring({frame, fps, config: {damping: 20, mass: 0.8, stiffness: 130}});
  const dolly = interpolate(frame, [0, durationInFrames], [0, 1]);
  return (
    <AbsoluteFill>
      <AbsoluteFill style={{background:
        `radial-gradient(100% 85% at 40% 46%, #542619 0%, #200F0C 44%, #070403 82%)`}} />
      <Eyebrow text={eyebrow} o={head} top={220} />
      {items.map((label, i) => {
        const b = 0.18 + i * 0.20;
        const p = spring({frame: frame - Math.round(b * fps), fps,
                          config: {damping: 16, mass: 0.6, stiffness: 170}});
        if (p < 0.01) return null;
        const depth = i - dolly * 2.2;              // cards travel toward camera
        const s = Math.max(0.32, 1 - depth * 0.11);
        const blur = Math.max(0, depth) * 3.4;
        const open = reveal.includes(i);
        return (
          <div key={i} style={{
            position: "absolute",
            left: 250 + depth * 92, top: 620 + depth * 78,
            width: 1500 * s, height: 210 * s,
            background: open ? C.accentLit : (i % 2 ? "rgba(250,250,250,.95)" : C.accent),
            filter: `blur(${blur.toFixed(1)}px)`,
            opacity: Math.min(1, p * 1.4) * Math.max(0.18, 1 - depth * 0.13),
            boxShadow: `0 ${30 * s}px ${90 * s}px rgba(0,0,0,.6)`,
            display: "flex", alignItems: "center", padding: `0 ${44 * s}px`,
            zIndex: 100 - i,
          }}>
            <div style={{fontFamily: FONT_HEAD, fontWeight: 900,
                         fontSize: 62 * s, whiteSpace: "nowrap",
                         color: i % 2 && !open ? C.ink : C.paper}}>{label}</div>
          </div>
        );
      })}
    </AbsoluteFill>
  );
};

/* ───────────────────────── C - THE SCAN ────────────────────────────
   A grid of frosted panels. A scan line sweeps across; each panel it touches
   FLARES bright, and settles back to frosted - except the two that stay legible.
   The motion is the sweep, so the eye has one thing to follow. */
export const AgendaC: React.FC<AgendaOptProps> = ({
  items, reveal = [0, 6], eyebrow = "What this video covers",
}) => {
  const frame = useCurrentFrame();
  const {fps, durationInFrames} = useVideoConfig();
  const t = frame / fps;
  const head = spring({frame, fps, config: {damping: 20, mass: 0.8, stiffness: 130}});
  const COLS = 2, BW = 1080, BH = 200, GX = 60, GY = 40, LEFT = 220, TOP = 400;
  const pos = (i: number) => ({
    x: LEFT + (i % COLS) * (BW + GX),
    y: TOP + Math.floor(i / COLS) * (BH + GY),
  });
  // the scan sweeps left to right across the whole block, twice
  const sweepX = interpolate((t * 0.42) % 1, [0, 1], [LEFT - 300, LEFT + COLS * (BW + GX) + 300]);
  return (
    <AbsoluteFill>
      <AbsoluteFill style={{background:
        `radial-gradient(105% 88% at 36% 44%, #46201A 0%, #1C0C0A 46%, #070404 82%)`}} />
      <Eyebrow text={eyebrow} o={head} top={250} />
      {items.map((label, i) => {
        const b = 0.2 + i * 0.16;
        const p = spring({frame: frame - Math.round(b * fps), fps,
                          config: {damping: 16, mass: 0.6, stiffness: 175}});
        if (p < 0.01) return null;
        const {x, y} = pos(i);
        const open = reveal.includes(i);
        const d = Math.abs(sweepX - (x + BW / 2));
        const flare = Math.max(0, 1 - d / 420);
        return (
          <div key={i} style={{
            position: "absolute", left: x, top: y, width: BW, height: BH,
            background: open
              ? C.accentLit
              : `rgba(255,${120 + flare * 90},${90 + flare * 90},${0.30 + flare * 0.55})`,
            filter: open ? "none" : `blur(${(14 - flare * 9).toFixed(1)}px)`,
            border: `2px solid rgba(255,255,255,${open ? 0.3 : 0.10 + flare * 0.4})`,
            boxShadow: `0 0 ${(40 + flare * 90).toFixed(0)}px rgba(255,90,60,${0.18 + flare * 0.4})`,
            opacity: Math.min(1, p * 1.4),
            transform: `translateY(${((1 - p) * 22).toFixed(1)}px)`,
            display: "flex", alignItems: "center", padding: "0 40px",
          }}>
            <div style={{fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 56,
                         color: C.paper, whiteSpace: "nowrap"}}>{label}</div>
          </div>
        );
      })}
      {/* the scan line itself */}
      <div style={{position: "absolute", left: sweepX, top: 340, width: 5,
                   height: Math.ceil(items.length / COLS) * (BH + GY) + 80,
                   background: "#FFE9E2", boxShadow: "0 0 50px #FF8A66", opacity: 0.9 * head}} />
    </AbsoluteFill>
  );
};
