// "You type: install remotion for me. Your agent goes off and runs the actual
//  command, and eight hundred lines come back."
//
// A FULL-FRAME SCENE, redesigned. The first version was written as a lower-third
// overlay and then promoted to b-roll, which left it drawing a small terminal on
// a flat BLACK field with the whole upper half of the screen unused - and it
// showed the flood without showing what the flood costs.
//
// The point is not that a terminal prints a lot. It is that every one of those
// lines LANDS IN YOUR CONTEXT and is re-sent on every turn afterwards. So the
// frame has two halves and a pipe between them: output pours out of the
// terminal on the left and fills a context tank on the right, with the token
// counter climbing as it goes.
//
// Opaque, so the root never fades (lessons 109), and nothing crosses SAFE_X.
import React from "react";
import {AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig} from "remotion";
import {C, FONT_HEAD, FONT_BODY} from "./theme";
import {Bg, Grain, Eyebrow} from "./Bg";
import {cmdKeyFrames} from "./Command";

const MONO = 'ui-monospace, SFMono-Regular, Menlo, "Roboto Mono", monospace';
const ease = (x: number) => (x < 0.5 ? 4 * x ** 3 : 1 - Math.pow(-2 * x + 2, 3) / 2);

const TERM_X = 150, TERM_W = 1440;
const TANK_X = 1730, TANK_W = 660;
const TOP = 560, BODY_H = 1300;

const WORDS = ["@remotion/cli", "@remotion/renderer", "@remotion/player", "esbuild",
  "react-dom", "zod", "source-map", "@swc/core", "chokidar", "ws", "picocolors",
  "@remotion/bundler", "prettier", "typescript", "@types/node", "undici"];
function line(i: number) {
  const p = WORDS[i % WORDS.length];
  const maj = (i * 7919) % 9, min = (i * 104729) % 40, pat = (i * 1299709) % 30;
  const kind = i % 11;
  if (kind === 3) return `warn deprecated ${p}@${maj}.${min}.${pat}`;
  if (kind === 7) return `added ${p} ${maj}.${min}.${pat}`;
  if (kind === 9) return `  ${p} -> node_modules/${p}`;
  return `+ ${p}@${maj}.${min}.${pat}`;
}

export type NoisyInstallProps = {
  prompt?: string;
  lines?: number;
  /** seconds into the slot: typing, the flood, the verdict */
  beats?: [number, number, number];
  typeFor?: number;
};

export const NoisyInstall: React.FC<NoisyInstallProps> = ({
  prompt = "install remotion for me", lines = 800,
  beats = [0.4, 2.2, 12.0], typeFor = 1.3,
}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const t = frame / fps;
  const head = spring({frame, fps, config: {damping: 20, mass: 0.8, stiffness: 130}});

  const keys = cmdKeyFrames(prompt, fps, typeFor, Math.round(beats[0] * fps));
  const shown = keys.filter((f) => frame >= f).length;
  const typed = prompt.slice(0, shown);
  const done = shown >= prompt.length;

  const flow = Math.max(0, t - beats[1]);
  // 82 lines a second, so the tank reaches full right as the verdict lands
  // rather than topping out a third of the way through the scene
  const count = Math.min(lines, Math.round(flow * 82));
  const full = count / lines;
  const rows = 17;
  const first = Math.max(0, count - rows);
  const verdict = ease(interpolate(t, [beats[2], beats[2] + 0.7], [0, 1],
    {extrapolateLeft: "clamp", extrapolateRight: "clamp"}));
  const tokens = Math.round(count * 14.6);       // ~14.6 tokens a line

  return (
    <AbsoluteFill>
      <Bg />

      {/* ── heading ─────────────────────────────────────────────── */}
      <div style={{position: "absolute", left: TERM_X, top: 180}}>
        <Eyebrow on={head}>You asked for one thing</Eyebrow>
        <div style={{
          fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 104, lineHeight: 1.02,
          color: C.paper, letterSpacing: -2, marginTop: 22,
          opacity: head, transform: `translateY(${((1 - head) * 26).toFixed(1)}px)`,
          textShadow: "0 6px 40px rgba(0,0,0,.75)",
        }}>
          <span style={{color: C.accentLit}}>{count || 800} LINES</span> CAME BACK
        </div>
      </div>

      {/* ── the terminal, flooding ──────────────────────────────── */}
      <div style={{
        position: "absolute", left: TERM_X, top: TOP, width: TERM_W, height: BODY_H,
        background: "rgba(8,6,6,.94)",
        border: "2px solid rgba(250,250,250,.16)",
        boxShadow: "0 26px 90px rgba(0,0,0,.8)",
        opacity: head,
      }}>
        <div style={{
          display: "flex", alignItems: "center", gap: 12,
          padding: "16px 24px", borderBottom: "2px solid rgba(250,250,250,.10)",
        }}>
          {["#FF5F57", "#FEBC2E", "#28C840"].map((c) => (
            <div key={c} style={{width: 15, height: 15, borderRadius: "50%",
                                 background: c, opacity: 0.85}} />
          ))}
          <span style={{
            marginLeft: 14, fontFamily: FONT_BODY, fontSize: 24, fontWeight: 700,
            letterSpacing: ".12em", textTransform: "uppercase",
            color: "rgba(250,250,250,.42)",
          }}>claude code</span>
        </div>
        <div style={{padding: "24px 28px"}}>
          <div style={{display: "flex", alignItems: "baseline", gap: 14}}>
            <span style={{fontFamily: MONO, fontSize: 44, color: C.accentLit,
                          fontWeight: 700}}>&gt;</span>
            <span style={{fontFamily: MONO, fontSize: 46, color: C.paper,
                          fontWeight: 600}}>
              {typed}{!done && <span style={{color: C.accentLit}}>▌</span>}
            </span>
          </div>
          {count > 0 && (
            <div style={{
              marginTop: 22, height: rows * 42, overflow: "hidden", position: "relative",
              maskImage: "linear-gradient(180deg, transparent 0%, #000 14%, #000 100%)",
              WebkitMaskImage: "linear-gradient(180deg, transparent 0%, #000 14%, #000 100%)",
            }}>
              {Array.from({length: Math.min(rows, count)}, (_, i) => {
                const idx = first + i;
                const s = line(idx);
                return (
                  <div key={idx} style={{
                    fontFamily: MONO, fontSize: 30, lineHeight: "42px",
                    color: s.startsWith("warn") ? "#E8B44A" : "rgba(250,250,250,.60)",
                    whiteSpace: "nowrap",
                  }}>{s}</div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* ── the pipe: output does not evaporate, it goes somewhere ── */}
      {count > 0 && (
        <svg width={2560} height={2160} style={{position: "absolute", left: 0, top: 0}}>
          {Array.from({length: 5}, (_, i) => {
            const ph = (t * 1.6 + i * 0.2) % 1;
            const x = TERM_X + TERM_W + 12 + ph * (TANK_X - TERM_X - TERM_W - 24);
            return (
              <rect key={i} x={x} y={TOP + BODY_H / 2 - 5} width={34} height={10}
                    fill={C.accentLit} opacity={0.20 + 0.55 * Math.sin(ph * Math.PI)} />
            );
          })}
        </svg>
      )}

      {/* ── your context, filling ───────────────────────────────── */}
      <div style={{
        position: "absolute", left: TANK_X, top: TOP, width: TANK_W, height: BODY_H,
        border: `3px solid rgba(250,250,250,.22)`, opacity: head,
        background: "rgba(8,6,6,.55)", overflow: "hidden",
      }}>
        {/* the fill rises from the bottom */}
        <div style={{
          position: "absolute", left: 0, bottom: 0, width: "100%",
          height: `${(full * 100).toFixed(1)}%`,
          background: `linear-gradient(180deg, ${C.accent}dd, ${C.accentDeep}ee)`,
          boxShadow: `0 0 70px ${C.accent}77`,
        }} />
        {/* hatch over the filled part, so it reads as substance not a bar */}
        <div style={{
          position: "absolute", left: 0, bottom: 0, width: "100%",
          height: `${(full * 100).toFixed(1)}%`,
          backgroundImage: `repeating-linear-gradient(58deg, rgba(0,0,0,.22) 0px,
            rgba(0,0,0,.22) 4px, transparent 4px, transparent 26px)`,
        }} />
        <div style={{position: "absolute", left: 0, top: 26, width: "100%", textAlign: "center"}}>
          <div style={{
            fontFamily: FONT_BODY, fontSize: 26, fontWeight: 800, letterSpacing: ".2em",
            textTransform: "uppercase", color: "rgba(250,250,250,.72)",
          }}>Your context</div>
        </div>
        <div style={{position: "absolute", left: 0, bottom: 30, width: "100%", textAlign: "center"}}>
          <div style={{
            fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 74, color: C.paper,
            fontVariantNumeric: "tabular-nums", lineHeight: 1,
            textShadow: "0 4px 26px rgba(0,0,0,.9)",
          }}>{tokens.toLocaleString("en-US")}</div>
          <div style={{
            fontFamily: FONT_BODY, fontSize: 26, fontWeight: 700,
            color: "rgba(250,250,250,.8)", marginTop: 6,
          }}>tokens</div>
        </div>
      </div>

      {/* ── the cost ─────────────────────────────────────────────── */}
      {verdict > 0.01 && (
        <div style={{
          position: "absolute", left: TERM_X, top: TOP + BODY_H + 60, width: 2240,
          opacity: verdict, transform: `translateY(${((1 - verdict) * 16).toFixed(1)}px)`,
        }}>
          <div style={{height: 3, width: `${(verdict * 100).toFixed(0)}%`,
                       background: `linear-gradient(90deg, ${C.accentLit}, transparent)`}} />
          <div style={{
            marginTop: 22,
            fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 66, color: C.paper,
            letterSpacing: -1, textShadow: "0 4px 26px rgba(0,0,0,.9)",
          }}>
            YOU READ NONE OF IT - AND PAY FOR IT{" "}
            <span style={{color: C.accentLit}}>ON EVERY TURN AFTER THIS</span>
          </div>
        </div>
      )}

      <Grain />
    </AbsoluteFill>
  );
};
