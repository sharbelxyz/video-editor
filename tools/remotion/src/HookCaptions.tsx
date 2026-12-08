import React from "react";
import {AbsoluteFill, spring, useCurrentFrame, useVideoConfig} from "remotion";
import {C, FONT_HEAD} from "./theme";
import caps from "./captions.json";

type Word = {w: string; a: number};
type Chunk = {a: number; b: number; words: Word[]; hi: number};

/**
 * Hook captions.
 *
 * What keeps these from looking like a template: each word lands on its OWN
 * onset rather than the chunk's, one word per chunk carries the meaning and is
 * emphasised, and the motion is an 18px rise with a spring - no bounce, no
 * karaoke sweep, no per-word colour cycling. The chunk leaves as one object.
 */
export const HookCaptions: React.FC = () => {
  const frame = useCurrentFrame();
  const {fps, width, height} = useVideoConfig();
  // everything below is authored against a 960-wide stage and scaled,
  // so the same component renders identically at preview and master size
  const K = width / 960;
  const t = frame / fps;
  const chunks = caps as Chunk[];

  // EXACTLY ONE chunk on screen. The in/out windows extend past each chunk's
  // own span, so filtering by window put two chunks up at once, stacked.
  let cur = -1;
  for (let i = 0; i < chunks.length; i++) {
    if (t >= chunks[i].a - 0.18) cur = i;
  }
  const active = cur >= 0 && t <= chunks[cur].b + 0.30 ? [chunks[cur]] : [];

  return (
    <AbsoluteFill>
      {active.map((c, ci) => {
        const inP = spring({frame: frame - Math.round(c.a * fps), fps,
                            config: {damping: 18, mass: 0.6, stiffness: 150}});
        // the whole chunk leaves together - fading word by word reads as a bug
        const outP = 1 - spring({frame: frame - Math.round(c.b * fps), fps,
                                 config: {damping: 30, mass: 0.5, stiffness: 190}});
        const op = Math.min(inP, outP);
        if (op < 0.01) return null;
        // Auto-fit: a caption that runs off the frame is worse than a small
        // one. Estimate the set width from character count and shrink to the
        // safe width rather than wrapping or clipping.
        const chars = c.words.reduce((n, w) => n + w.w.trim().length, 0) + c.words.length;
        const SAFE = 960 * 0.86;   // stage units, scaled by K at use
        const BASE = 40;
        const size = Math.min(BASE, Math.floor(SAFE / (chars * 0.78)));
        return (
          <div
            key={ci}
            style={{
              position: "absolute", left: 0, right: 0, bottom: Math.round(62 * K),
              display: "flex", justifyContent: "center",
              gap: `${(size * K * 0.38).toFixed(1)}px`,
              padding: "0 7%", flexWrap: "nowrap",
              opacity: op,
              transform: `translateY(${((1 - inP) * 18 * K).toFixed(1)}px)`,
            }}
          >
            {c.words.map((w, i) => {
              // each word arrives on its own onset frame
              const p = spring({frame: frame - Math.round(w.a * fps), fps,
                                config: {damping: 20, mass: 0.5, stiffness: 200}});
              const hi = i === c.hi;
              return (
                <span
                  key={i}
                  style={{
                    fontFamily: FONT_HEAD, fontWeight: 900,
                    fontSize: (hi ? size * 1.10 : size) * K,
                    lineHeight: `${Math.round(size * 1.25 * K)}px`,
                    textTransform: "uppercase",
                    letterSpacing: "0.014em",
                    // the emphasised word is the only colour on screen
                    color: hi ? C.accentLit : C.paper,
                    opacity: 0.15 + p * 0.85,
                    transform: `translateY(${((1 - p) * 7 * K).toFixed(2)}px)`,
                    textShadow: `0 ${3*K}px ${22*K}px rgba(0,0,0,.95), 0 ${1*K}px ${4*K}px rgba(0,0,0,.9)`,
                    whiteSpace: "pre",
                  }}
                >
                  {w.w.trim().replace(/[.,]$/, "")}
                </span>
              );
            })}
          </div>
        );
      })}
    </AbsoluteFill>
  );
};
