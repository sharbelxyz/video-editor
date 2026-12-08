// Add-on overlays: they sit BESIDE or UNDER the presenter and never replace the presenter.
//
// The presenter's note, repeated on five different moments: "anywhere a concept
// is being introduced, visualize it - it makes the concept easier to understand"
// and "add-on, not full screen". A full-frame scene for a fifteen-second
// explainer throws the presenter's face away for the whole point (lessons 28).
//
// All of these are ALPHA, bottom-anchored, and carry per-element beats so the
// sound pass can fire a cue on the frame an element lands.
import React from "react";
import {AbsoluteFill, Img, interpolate, spring, staticFile,
        useCurrentFrame, useVideoConfig} from "remotion";
import {C, FONT_HEAD, FONT_BODY} from "./theme";

const MONO = 'ui-monospace, SFMono-Regular, Menlo, "Roboto Mono", monospace';
const ease = (x: number) => (x < 0.5 ? 4 * x ** 3 : 1 - Math.pow(-2 * x + 2, 3) / 2);

function useShell() {
  const frame = useCurrentFrame();
  const {fps, durationInFrames, width} = useVideoConfig();
  const K = width / 1920;
  const IN = spring({frame, fps, config: {damping: 21, mass: 0.8, stiffness: 150}});
  const OUT = 1 - ease(interpolate(frame, [durationInFrames - 20, durationInFrames - 7],
    [0, 1], {extrapolateLeft: "clamp", extrapolateRight: "clamp"}));
  return {frame, fps, K, IN, on: Math.min(IN * 1.35, OUT)};
}

const Eyebrow: React.FC<{children: React.ReactNode; on: number; K: number}> =
({children, on, K}) => (
  <div style={{
    fontFamily: FONT_BODY, fontSize: 26 * K, fontWeight: 800,
    letterSpacing: `${(0.26 + (1 - on) * 0.2).toFixed(3)}em`, textTransform: "uppercase",
    color: C.accentLit, marginBottom: 9 * K,
    // A TIGHT, NEAR-OPAQUE textShadow ON AN ALPHA LAYER PAINTS AN OUTLINE.
    // This was `0 3px 20px rgba(0,0,0,.95)` - 20px is under the 26px floor and
    // .95 is near-opaque, so the anti-aliased edge of every glyph gets filled
    // with black and each letter blends red -> BLACK -> footage (lessons 218).
    // It also was not lifting the lit red off a white shirt, which is exactly
    // where this eyebrow lands on a lower-third add-on. `drop-shadow` follows
    // the element's OWN alpha, so it is a halo rather than an edge; brand ink,
    // soft, and wide enough to read as a falloff.
    filter: `drop-shadow(0 ${3 * K}px ${30 * K}px rgba(4,3,3,.92)) `
          + `drop-shadow(0 0 ${14 * K}px rgba(4,3,3,.55))`,
  }}>{children}</div>
);

// ── rows of figure + label, landing one at a time ─────────────────────
export type StatRowsProps = {
  eyebrow: string;
  rows: {figure?: string; label: string}[];
  /** lay the rows in N columns, so five of them still fit the band */
  columns?: number;
  /** seconds into the slot at which each row lands */
  beats?: number[];
  step?: number;
  lead?: number;
};

export const StatRows: React.FC<StatRowsProps> = ({
  eyebrow, rows, beats, step = 0.9, lead = 0.35, columns = 1,
}) => {
  const {frame, fps, K, IN, on} = useShell();
  if (on <= 0.003) return null;
  const at = (i: number) => (beats && beats[i] !== undefined ? beats[i] : lead + i * step);
  return (
    <AbsoluteFill>
      <div style={{
        position: "absolute", left: 150 * K, bottom: 58 * K,
        // THE BLOCK HUGS ITS WIDEST CHILD, CAPPED AT THE OLD FIXED WIDTH.
        //
        // The per-row `fit-content` below handles ONE row. With two or more it
        // was left at a fixed 1240*K so they align into a table - which is
        // right for labels of ordinary length and wrong for short ones: "WHEN"
        // and "HOW" drew two plates running ~1000px past their own text, which
        // reads as an empty black slab, not a row. Shrinking the CONTAINER
        // keeps every row the same width (they still stretch to it, so the
        // table still aligns) while stopping it running past the content.
        width: "fit-content",
        maxWidth: (columns > 1 ? 1580 : 1240) * K,
        opacity: on, transform: `translateY(${((1 - IN) * 30 * K).toFixed(1)}px)`,
        display: "grid", gridTemplateColumns: `repeat(${columns}, 1fr)`,
        columnGap: 22 * K,
      }}>
        <div style={{gridColumn: `1 / span ${columns}`}}>
          <Eyebrow on={IN} K={K}>{eyebrow}</Eyebrow>
        </div>
        {rows.map((r, i) => {
          const p = spring({frame: frame - Math.round(at(i) * fps), fps,
                            config: {damping: 15, mass: 0.6, stiffness: 190}});
          if (p < 0.01) return null;
          return (
            <div key={i} style={{
              display: "flex", alignItems: "baseline", gap: 16 * K,
              // A LONE ROW SHRINKS TO ITS CONTENT; two or more stay aligned.
              // The grid cell is a fixed 1240*K, so a single short row drew a
              // black bar running 1500px past its own text - the "it isn't
              // taking up much space, leaving a lot of dark screen" note. With
              // several rows the full width is right: they align into a table
              // and a ragged right edge would read as broken instead.
              width: rows.length === 1 ? "fit-content" : undefined,
              marginBottom: 7 * K, padding: `${7 * K}px ${18 * K}px`,
              background: "rgba(8,6,6,.86)",
              borderLeft: `${6 * K}px solid ${C.accent}`,
              opacity: Math.min(1, p * 1.4),
              transform: `translateX(${((1 - Math.min(1, p)) * -30 * K).toFixed(1)}px)`,
            }}>
              {r.figure && (
                <span style={{
                  fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 40 * K,
                  color: C.accentLit, fontVariantNumeric: "tabular-nums",
                  whiteSpace: "nowrap",
                }}>{r.figure}</span>
              )}
              <span style={{
                fontFamily: FONT_BODY, fontSize: 32 * K, fontWeight: 600,
                color: "rgba(250,250,250,.93)", lineHeight: 1.2,
              }}>{r.label}</span>
            </div>
          );
        })}
      </div>
    </AbsoluteFill>
  );
};

// ── two quantities compared, as bars ──────────────────────────────────
export type RatioProps = {
  eyebrow: string;
  left: {label: string; value: string; units: number};
  right: {label: string; value: string; units: number};
  /** the headline multiple, e.g. "10x" */
  verdict?: string;
  beats?: [number, number, number];
};

export const Ratio: React.FC<RatioProps> = ({
  eyebrow, left, right, verdict, beats = [0.3, 1.3, 2.4],
}) => {
  const {frame, fps, K, IN, on} = useShell();
  if (on <= 0.003) return null;
  const t = frame / fps;
  const at = (b: number, d = 0.6) =>
    ease(interpolate(t, [b, b + d], [0, 1], {extrapolateLeft: "clamp", extrapolateRight: "clamp"}));
  const max = Math.max(left.units, right.units);
  const W = 560 * K;
  const Bar: React.FC<{r: typeof left; p: number; danger: boolean}> = ({r, p, danger}) => (
    <div style={{marginBottom: 2 * K}}>
      <div style={{
        display: "flex", justifyContent: "space-between", alignItems: "baseline",
        marginBottom: 2 * K,
      }}>
        <span style={{
          fontFamily: FONT_BODY, fontSize: 22 * K, fontWeight: 800, letterSpacing: ".1em",
          textTransform: "uppercase", color: danger ? C.accentLit : "rgba(250,250,250,.6)",
        }}>{r.label}</span>
        <span style={{
          fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 36 * K, color: C.paper,
          opacity: Math.min(1, p * 1.6), fontVariantNumeric: "tabular-nums",
        }}>{r.value}</span>
      </div>
      <div style={{
        height: 15 * K, width: Math.max(3 * K, (r.units / max) * W * p),
        background: danger ? C.accent : "rgba(250,250,250,.20)",
        border: danger ? "none" : `${2 * K}px solid rgba(250,250,250,.34)`,
        boxShadow: danger ? `0 0 ${34 * K}px ${C.accent}66` : "none",
      }} />
    </div>
  );
  return (
    <AbsoluteFill>
      <div style={{
        position: "absolute", left: 150 * K, bottom: 58 * K, width: 980 * K,
        opacity: on, transform: `translateY(${((1 - IN) * 30 * K).toFixed(1)}px)`,
        background: "rgba(8,6,6,.88)", padding: `${10 * K}px ${24 * K}px`,
        border: `${2 * K}px solid rgba(250,250,250,.13)`,
        boxShadow: `0 ${16 * K}px ${70 * K}px rgba(0,0,0,.8)`,
      }}>
        <Eyebrow on={IN} K={K}>{eyebrow}</Eyebrow>
        <Bar r={left} p={at(beats[0])} danger={false} />
        <Bar r={right} p={at(beats[1])} danger />
        {verdict && at(beats[2]) > 0.01 && (
          <div style={{
            marginTop: 4 * K, opacity: at(beats[2]),
            fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 30 * K,
            color: C.accentLit, letterSpacing: -1,
            textShadow: "0 3px 24px rgba(0,0,0,.95)",
          }}>{verdict}</div>
        )}
      </div>
    </AbsoluteFill>
  );
};

// ── one thing multiplying into many ───────────────────────────────────
export type StackProps = {
  eyebrow: string;
  unit: string;            // "3,000 tokens"
  times: number;           // 37
  note?: string;
  beats?: [number, number];
};

export const Stack: React.FC<StackProps> = ({
  eyebrow, unit, times, note, beats = [0.35, 1.3],
}) => {
  const {frame, fps, K, IN, on} = useShell();
  if (on <= 0.003) return null;
  const t = frame / fps;
  const one = ease(interpolate(t, [beats[0], beats[0] + 0.5], [0, 1],
    {extrapolateLeft: "clamp", extrapolateRight: "clamp"}));
  const many = ease(interpolate(t, [beats[1], beats[1] + 1.5], [0, 1],
    {extrapolateLeft: "clamp", extrapolateRight: "clamp"}));
  const shown = Math.round(many * (times - 1));
  const BW = 54 * K, BH = 14 * K, GX = 5 * K, GY = 5 * K;
  return (
    <AbsoluteFill>
      <div style={{
        position: "absolute", left: 150 * K, bottom: 58 * K, width: 1240 * K,
        opacity: on, transform: `translateY(${((1 - IN) * 30 * K).toFixed(1)}px)`,
        background: "rgba(8,6,6,.88)", padding: `${16 * K}px ${24 * K}px`,
        border: `${2 * K}px solid rgba(250,250,250,.13)`,
        boxShadow: `0 ${16 * K}px ${70 * K}px rgba(0,0,0,.8)`,
      }}>
        <Eyebrow on={IN} K={K}>{eyebrow}</Eyebrow>
        <div style={{display: "flex", flexWrap: "wrap", gap: `${GY}px ${GX}px`, marginBottom: 7 * K}}>
          {/* the one you paid for */}
          <div style={{
            width: BW, height: BH, background: C.accentLit, opacity: one,
            boxShadow: `0 0 ${18 * K}px ${C.accentLit}aa`,
            transform: `scaleX(${one.toFixed(3)})`, transformOrigin: "left",
          }} />
          {/* and every time it is sent again */}
          {Array.from({length: shown}, (_, i) => (
            <div key={i} style={{
              width: BW, height: BH,
              background: `rgba(198,12,12,${0.30 + 0.5 * (i / times)})`,
            }} />
          ))}
        </div>
        <div style={{display: "flex", alignItems: "baseline", gap: 16 * K}}>
          <span style={{
            fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 50 * K, color: C.paper,
            fontVariantNumeric: "tabular-nums",
          }}>{unit}</span>
          <span style={{
            fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 50 * K, color: C.accentLit,
            opacity: Math.min(1, many * 2),
          }}>x {1 + shown}</span>
        </div>
        {note && (
          <div style={{
            marginTop: 4 * K, fontFamily: FONT_BODY, fontSize: 28 * K, fontWeight: 600,
            color: "rgba(250,250,250,.8)", opacity: Math.min(1, many * 1.6),
          }}>{note}</div>
        )}
      </div>
    </AbsoluteFill>
  );
};

// ── the real usage panel, as proof ────────────────────────────────────
export const UsageProof: React.FC<{src?: string; caption?: string}> = ({
  src = "usage_proof.png", caption,
}) => {
  const {frame, fps, K, IN, on} = useShell();
  if (on <= 0.003) return null;
  // RIGHT margin, clear of a centred head. The presenter's own screenshot, not a redraw:
  // it is evidence, and a redraw would not be.
  //
  // The x range is MEASURED against the head region the placement gate
  // protects (1280..2600 of 3840): a 60-unit right margin and a 500-unit width
  // put the plate at 2720..3720, and the 34-unit shadow reaches back only to
  // 2652. At 560 wide it started at 2439 and painted 9.9% of the head region.
  const W = 500 * K;
  return (
    <AbsoluteFill>
      <div style={{
        position: "absolute", right: 60 * K, top: 190 * K, width: W,
        opacity: on,
        transform: `translateX(${((1 - IN) * 50 * K).toFixed(1)}px) `
                 + `scale(${(0.94 + IN * 0.06).toFixed(3)})`,
        transformOrigin: "top right",
      }}>
        <div style={{
          border: `${3 * K}px solid ${C.accent}`,
          // a tight shadow: an 80-unit spread reached 160px back into the
          // head region and failed the placement gate on its own
          boxShadow: `0 ${10 * K}px ${34 * K}px rgba(0,0,0,.85)`,
          background: "#1b1b1b",
        }}>
          <Img src={staticFile(src)} style={{width: "100%", display: "block"}} />
        </div>
        {/* no caption. The screenshot is the evidence; labelling it "my own
            account" was telling the viewer what they can already see. */}
        {caption ? (
          <div style={{
            marginTop: 12 * K, textAlign: "right",
            fontFamily: FONT_BODY, fontSize: 24 * K, fontWeight: 700,
            letterSpacing: ".08em", textTransform: "uppercase", color: C.accentLit,
            textShadow: "0 3px 20px rgba(0,0,0,.95)",
          }}>{caption}</div>
        ) : null}
      </div>
    </AbsoluteFill>
  );
};
