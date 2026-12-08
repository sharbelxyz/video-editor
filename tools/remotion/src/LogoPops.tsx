// "You connect Gmail. Then Notion. Then Slack."
//
// Each mark lands as the presenter says its name, in the LEFT margin beside the presenter - the review note
// was "next to my face, not on my face". Each tile carries its token cost, so
// the sequence makes the argument rather than just decorating it: three clicks,
// forty-seven thousand tokens, before you type anything.
//
// The marks are drawn, not fetched: an SVG is crisp at 4K, has no licence or
// provenance question attached, and cannot 404 on a re-render.
import React from "react";
import {AbsoluteFill, spring, interpolate, useCurrentFrame, useVideoConfig} from "remotion";
import {C, FONT_HEAD, FONT_BODY} from "./theme";

const ease = (x: number) => (x < 0.5 ? 4 * x ** 3 : 1 - Math.pow(-2 * x + 2, 3) / 2);

const MARKS: Record<string, (s: number) => React.ReactNode> = {
  gmail: (s) => (
    <svg width={s} height={s * 0.75} viewBox="0 0 48 36">
      <path d="M4 6h40a2 2 0 012 2v20a2 2 0 01-2 2H4a2 2 0 01-2-2V8a2 2 0 012-2z" fill="#fff" />
      <path d="M2 8l22 15L46 8" fill="none" stroke="#EA4335" strokeWidth="4" />
      <path d="M2 8v20a2 2 0 002 2h6V14z" fill="#C5221F" />
      <path d="M46 8v20a2 2 0 01-2 2h-6V14z" fill="#4285F4" />
    </svg>
  ),
  notion: (s) => (
    <svg width={s} height={s} viewBox="0 0 48 48">
      <rect x="4" y="3" width="40" height="42" rx="3" fill="#fff" />
      <path d="M14 13v22M14 13l20 22M34 13v22" stroke="#111" strokeWidth="4"
            fill="none" strokeLinecap="square" />
    </svg>
  ),
  slack: (s) => (
    <svg width={s} height={s} viewBox="0 0 48 48">
      <g strokeWidth="0">
        <rect x="18" y="4" width="7" height="19" rx="3.5" fill="#36C5F0" />
        <rect x="4" y="18" width="19" height="7" rx="3.5" fill="#2EB67D" />
        <rect x="23" y="25" width="7" height="19" rx="3.5" fill="#ECB22E" />
        <rect x="25" y="23" width="19" height="7" rx="3.5" fill="#E01E5A" />
      </g>
    </svg>
  ),
  chrome: (s) => (
    <svg width={s} height={s} viewBox="0 0 48 48">
      <circle cx="24" cy="24" r="21" fill="#fff" />
      <path d="M24 3a21 21 0 0118.2 10.5H24a10.5 10.5 0 00-9.1 15.8L6 13.8A21 21 0 0124 3z" fill="#EA4335" />
      <path d="M6 13.8l9.1 15.5A10.5 10.5 0 0024 34.5c1 0 2-.1 2.9-.4L18 45A21 21 0 016 13.8z" fill="#34A853" />
      <path d="M42.2 13.5A21 21 0 0118 45l8.9-10.9A10.5 10.5 0 0033 13.5z" fill="#FBBC05" />
      <circle cx="24" cy="24" r="8.6" fill="#4285F4" />
    </svg>
  ),
  firefox: (s) => (
    <svg width={s} height={s} viewBox="0 0 48 48">
      <circle cx="24" cy="25" r="19" fill="#FF7139" />
      <path d="M24 6c7 0 12 4 14 9-3-2-6-2-8-1 3 2 5 6 5 10a11 11 0 01-11 11c-7 0-12-5-12-12 0-5 3-9 6-11-1 3-1 6 1 8-1-6 2-11 5-14z" fill="#FFBD4F" />
      <path d="M24 14c5 0 9 4 9 9s-4 9-9 9-9-4-9-9c0-3 1-5 3-7-1 4 1 7 4 8-2-3-1-8 2-10z" fill="#FF4F5E" />
    </svg>
  ),
  vscode: (s) => (
    <svg width={s} height={s} viewBox="0 0 48 48">
      <path d="M34 4l10 5v30l-10 5-16-15-9 7-5-3V15l5-3 9 7z" fill="#0F7BC0" />
      <path d="M34 12v24L20 24z" fill="#fff" />
      <path d="M9 19l5-4 5 9-5 9-5-4z" fill="#0A5A8E" />
    </svg>
  ),
  obsidian: (s) => (
    <svg width={s} height={s} viewBox="0 0 48 48">
      <path d="M18 3l14 6 6 16-11 20-14-4L5 22z" fill="#7C3AED" />
      <path d="M18 3l14 6-6 12-13 4L5 22z" fill="#A78BFA" />
      <path d="M27 41L13 37l0-12 13-4z" fill="#5B21B6" />
    </svg>
  ),
  rust: (s) => (
    <svg width={s} height={s} viewBox="0 0 48 48">
      <circle cx="24" cy="24" r="19" fill="#DE4B25" />
      <circle cx="24" cy="24" r="12" fill="none" stroke="#fff" strokeWidth="3" />
      <path d="M18 18h9a4 4 0 010 8h-9zM18 26h6l5 6" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="square" />
    </svg>
  ),
  github: (s) => (
    <svg width={s} height={s} viewBox="0 0 24 24">
      <path fill="#fff" d="M12 .5C5.7.5.5 5.7.5 12c0 5.1 3.3 9.4 7.8 10.9.6.1.8-.2.8-.6v-2c-3.2.7-3.9-1.5-3.9-1.5-.5-1.3-1.3-1.7-1.3-1.7-1-.7.1-.7.1-.7 1.1.1 1.7 1.1 1.7 1.1 1 1.8 2.7 1.3 3.4 1 .1-.7.4-1.3.7-1.6-2.6-.3-5.3-1.3-5.3-5.8 0-1.3.5-2.3 1.2-3.1-.1-.3-.5-1.5.1-3.1 0 0 1-.3 3.2 1.2a11 11 0 015.8 0C17 4.6 18 4.9 18 4.9c.6 1.6.2 2.8.1 3.1.8.8 1.2 1.8 1.2 3.1 0 4.5-2.7 5.5-5.3 5.8.4.4.8 1.1.8 2.2v3.3c0 .4.2.7.8.6 4.5-1.5 7.8-5.8 7.8-10.9C23.5 5.7 18.3.5 12 .5z" />
    </svg>
  ),
};

export type LogoPopsProps = {
  items: {mark: keyof typeof MARKS; name: string; cost?: string}[];
  /** seconds into the slot at which each lands */
  beats?: number[];
  step?: number;
  lead?: number;
  total?: string;
  totalAt?: number;
};

export const LogoPops: React.FC<LogoPopsProps> = ({
  items, beats, step = 0.85, lead = 0.3, total, totalAt,
}) => {
  const frame = useCurrentFrame();
  const {fps, durationInFrames, width} = useVideoConfig();
  const K = width / 1920;
  const IN = spring({frame, fps, config: {damping: 21, mass: 0.8, stiffness: 150}});
  const OUT = 1 - ease(interpolate(frame, [durationInFrames - 20, durationInFrames - 7],
    [0, 1], {extrapolateLeft: "clamp", extrapolateRight: "clamp"}));
  const on = Math.min(IN * 1.35, OUT);
  if (on <= 0.003) return null;
  const at = (i: number) => (beats && beats[i] !== undefined ? beats[i] : lead + i * step);
  const tAt = totalAt ?? at(items.length - 1) + 1.0;
  const tp = ease(interpolate(frame / fps, [tAt, tAt + 0.5], [0, 1],
    {extrapolateLeft: "clamp", extrapolateRight: "clamp"}));

  return (
    <AbsoluteFill style={{opacity: on}}>
      {/* RIGHT margin. The section card owns the bottom band at this moment,
          and the head region is x 1280..2600 (lessons 103), so the lamp side
          is where a tile can land without covering the presenter or the card. */}
      <div style={{position: "absolute", right: 96 * K, top: 240 * K, width: 470 * K}}>
        {items.map((it, i) => {
          const p = spring({frame: frame - Math.round(at(i) * fps), fps,
                            config: {damping: 13, mass: 0.6, stiffness: 200}});
          if (p < 0.01) return null;
          const pp = Math.min(1, p);
          return (
            <div key={i} style={{
              display: "flex", alignItems: "center", gap: 20 * K, marginBottom: 18 * K,
              padding: `${14 * K}px ${20 * K}px`,
              background: "rgba(8,6,6,.90)",
              border: `${2 * K}px solid rgba(250,250,250,.14)`,
              boxShadow: `0 ${10 * K}px ${44 * K}px rgba(0,0,0,.75)`,
              opacity: Math.min(1, p * 1.4),
              transform: `translateX(${((1 - pp) * 44 * K).toFixed(1)}px) `
                       + `scale(${(0.86 + pp * 0.14).toFixed(3)})`,
              transformOrigin: "right center",
            }}>
              <div style={{flexShrink: 0, display: "flex", alignItems: "center"}}>
                {MARKS[it.mark](46 * K)}
              </div>
              <div>
                <div style={{
                  fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 36 * K, color: C.paper,
                }}>{it.name}</div>
                {it.cost && (
                  <div style={{
                    fontFamily: FONT_BODY, fontSize: 26 * K, fontWeight: 700,
                    color: C.accentLit, fontVariantNumeric: "tabular-nums",
                  }}>{it.cost}</div>
                )}
              </div>
            </div>
          );
        })}
        {total && tp > 0.01 && (
          <div style={{
            marginTop: 6 * K, paddingTop: 16 * K,
            borderTop: `${3 * K}px solid ${C.accent}`, opacity: tp,
            transform: `translateY(${((1 - tp) * 12 * K).toFixed(1)}px)`,
          }}>
            <div style={{
              fontFamily: FONT_BODY, fontSize: 24 * K, fontWeight: 800,
              letterSpacing: ".18em", textTransform: "uppercase", color: "rgba(250,250,250,.6)",
            }}>Before you type a word</div>
            <div style={{
              fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 62 * K, color: C.accentLit,
              fontVariantNumeric: "tabular-nums", lineHeight: 1.1,
              textShadow: "0 3px 24px rgba(0,0,0,.95)",
            }}>{total}</div>
          </div>
        )}
      </div>
    </AbsoluteFill>
  );
};
