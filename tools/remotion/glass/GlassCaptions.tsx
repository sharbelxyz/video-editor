// HOOK CAPTIONS, reference style (user decision 2026-10-14: "Reference style").
//
// Measured off the reference: small lowercase sans, each word resolving from
// blur and rising a few px ON ITS OWN onset, one phrase per chunk lit in the
// accent hue with a soft glow, and the whole line leaving together through a
// blur. Placed on the chest below the chin, centred, as the reference does at
// 12-15s. Same captions.json the pipeline already writes (make_hook_captions),
// so suppression over b-roll and the hook boundary are unchanged.
import React from "react";
import {AbsoluteFill, useCurrentFrame, useVideoConfig, interpolate} from "remotion";
import caps from "./captions.json";
import {HUE, FONT_BODY, rgba} from "./glass";

type Word = {w: string; a: number};
type Chunk = {a: number; b: number; words: Word[]; hi: number};

export const GlassCaptions: React.FC = () => {
  const frame = useCurrentFrame();
  const {fps, width} = useVideoConfig();
  const K = width / 960;
  const t = frame / fps;
  const chunks = caps as Chunk[];
  let cur = -1;
  for (let i = 0; i < chunks.length; i++) if (t >= chunks[i].a - 0.12) cur = i;
  if (cur < 0) return null;
  const c = chunks[cur];
  const out = interpolate(t, [c.b + 0.05, c.b + 0.32], [1, 0], {extrapolateLeft: "clamp", extrapolateRight: "clamp"});
  if (out <= 0.01) return null;
  const chars = c.words.reduce((n, w) => n + w.w.trim().length + 1, 0);
  const size = Math.min(29, Math.floor((960 * 0.62) / (chars * 0.5)));
  const accent = HUE.hook;
  return (
    <AbsoluteFill>
      <div style={{position: "absolute", left: 0, right: 0, top: Math.round(392 * K),
        display: "flex", justifyContent: "center", flexWrap: "nowrap", gap: `${(size * K * 0.3).toFixed(1)}px`,
        opacity: out, filter: out < 1 ? `blur(${((1 - out) * 6 * K).toFixed(1)}px)` : undefined}}>
        {c.words.map((w, i) => {
          const p = interpolate(t, [w.a - 0.06, w.a + 0.22], [0, 1], {extrapolateLeft: "clamp", extrapolateRight: "clamp"});
          const hi = i === c.hi;
          return (
            <span key={i} style={{fontFamily: FONT_BODY, fontWeight: hi ? 700 : 600,
              fontSize: size * K, letterSpacing: "-0.01em", whiteSpace: "nowrap",
              color: hi ? "#E9E4FF" : "#F6F6FA", opacity: p,
              transform: `translateY(${((1 - p) * 7 * K).toFixed(1)}px)`,
              filter: p < 1 ? `blur(${((1 - p) * 5 * K).toFixed(1)}px)` : undefined,
              // legibility without a box: a wide soft ink shadow (>=26px blur,
              // lessons 218) plus the hue's glow on the lit word
              textShadow: hi
                ? `0 0 ${18 * K}px ${rgba(accent, 0.95)}, 0 0 ${40 * K}px ${rgba(accent, 0.6)}, 0 ${2 * K}px ${28 * K}px rgba(5,4,8,.55)`
                : `0 ${2 * K}px ${28 * K}px rgba(5,4,8,.6)`}}>
              {w.w.trim().toLowerCase()}
            </span>
          );
        })}
      </div>
    </AbsoluteFill>
  );
};
