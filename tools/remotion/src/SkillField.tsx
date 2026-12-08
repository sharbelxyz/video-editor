import React from "react";
import {AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig} from "remotion";
import {Bg, Grain, Eyebrow} from "./Bg";
import {C, FONT_BODY, FONT_HEAD} from "./theme";
import {safeX} from "./stillsafe";

/**
 * The installed-skills field, as an OBJECT BEHAVING (lessons 172).
 *
 * One renderer, two named instances (lessons 36):
 *
 *   mode "audit"  a scan line sweeps the field left to right. Every tile it
 *                 passes that cannot say WHEN goes dark and takes a strike.
 *                 The continuous quantity is the SCAN POSITION: the counter,
 *                 the glow and every tile's state are derived from it, so
 *                 something is moving between the beats rather than a set of
 *                 entrances playing and then sitting still.
 *
 *   mode "mine"   the same field, but the power drains out of it left to
 *                 right until only the named tiles are still lit, and those
 *                 lift forward and take their labels.
 *
 * OPAQUE full-frame b-roll: no root fade (lessons 109), nothing at x >= SAFE_X
 * where the live camera bubble is drawn (lessons 51).
 */
export type SkillFieldProps = {
  mode: "audit" | "mine";
  /** how many tiles the field holds */
  total: number;
  /** audit: how many of them fail. Deterministic which ones, never random. */
  flagged?: number;
  eyebrow: string;
  /** the big readout under the field, e.g. "CANNOT SAY WHEN" */
  caption: string;
  /** mine: the tiles that stay lit, in field order */
  keep?: string[];
  /** MEASURED [start, end] of the sweep, seconds into the slot. The scan is one
   *  continuous quantity, so word-locking it means locking its two ENDS rather
   *  than giving each tile a beat - the count then lands exactly on the word
   *  that names it. */
  beats?: number[];
};

const W = 3840, H = 2160, SAFE_X = safeX(2600);
const COLS = 10;
// Sized so the field runs 260..2554 and 430..1480: it FILLS the usable stage
// rather than sitting in a band with the bottom third dead (the presenter's standing note).
const TW = 206, TH = 150, GX = 26, GY = 30;
const FX = 260;                     // field origin
const FY = 430;

const ease = (x: number) => (x < 0.5 ? 4 * x ** 3 : 1 - Math.pow(-2 * x + 2, 3) / 2);

/** Deterministic pseudo-random in [0,1) from an integer. No Math.random: a
 *  render must be reproducible frame by frame and run to run. */
const rnd = (i: number) => {
  const x = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

export const SkillField: React.FC<SkillFieldProps> = ({
  mode, total, flagged = 0, eyebrow, caption, keep = [], beats,
}) => {
  const frame = useCurrentFrame();
  const {fps, durationInFrames} = useVideoConfig();
  const t = frame / fps;
  const head = spring({frame, fps, config: {damping: 20, mass: 0.8, stiffness: 130}});

  const rows = Math.ceil(total / COLS);
  const fieldW = COLS * TW + (COLS - 1) * GX;
  const fieldH = rows * TH + (rows - 1) * GY;

  // Which tiles fail, chosen once and deterministically so the same render
  // always produces the same picture.
  const failSet = React.useMemo(() => {
    const order = Array.from({length: total}, (_, i) => i)
      .sort((a, b) => rnd(a) - rnd(b));
    return new Set(order.slice(0, flagged));
  }, [total, flagged]);

  const keepSet = React.useMemo(() => {
    // spread the survivors across the field rather than clustering them
    const step = Math.floor(total / Math.max(1, keep.length + 1));
    return keep.map((_, i) => Math.min(total - 1, step * (i + 1) - 1));
  }, [total, keep]);

  // ── the one continuous quantity ──────────────────────────────────────
  // audit: the scan sweeps the field. mine: the drain sweeps it.
  const T0 = beats?.[0] ?? 0.85;
  const T1 = Math.max(T0 + 2.2, beats?.[1] ?? durationInFrames / fps - 2.4);
  const sweep = ease(interpolate(t, [T0, T1], [0, 1],
    {extrapolateLeft: "clamp", extrapolateRight: "clamp"}));
  const scanX = FX - 60 + sweep * (fieldW + 120);

  // the counter is derived from the sweep, never from its own timer
  const passed = (i: number) => {
    const col = i % COLS;
    const x = FX + col * (TW + GX) + TW * 0.5;
    return scanX >= x;
  };
  const count = mode === "audit"
    ? Array.from(failSet).filter(passed).length
    : keepSet.filter((i) => passed(i)).length;

  return (
    <AbsoluteFill>
      <Bg />

      <div style={{position: "absolute", left: FX, top: 350}}>
        <Eyebrow on={head}>{eyebrow}</Eyebrow>
      </div>

      {/* the field */}
      {Array.from({length: total}).map((_, i) => {
        const col = i % COLS, row = Math.floor(i / COLS);
        const x = FX + col * (TW + GX);
        const y = FY + row * (TH + GY);
        // tiles arrive in a wave from the top left
        const at = 0.12 + (col + row) * 0.028;
        const p = spring({frame: frame - Math.round(at * fps), fps,
                          config: {damping: 16, mass: 0.6, stiffness: 190}});
        if (p < 0.005) return null;

        const gone = passed(i);
        // how long ago the scan crossed this tile, so the change is eased
        const crossT = interpolate(scanX, [x, x + TW * 1.6], [0, 1],
          {extrapolateLeft: "clamp", extrapolateRight: "clamp"});

        const isKeep = mode === "mine" && keepSet.includes(i);
        const fails = mode === "audit" && failSet.has(i);

        // lit fraction: everything visual derives from this
        let lit = 1;
        if (mode === "audit") lit = fails ? 1 - crossT * 0.86 : 1;
        else lit = isKeep ? 1 : 1 - crossT * 0.9;

        const rise = isKeep ? crossT * 16 : 0;
        const scale = isKeep ? 1 + crossT * 0.06 : 1;

        return (
          <div key={i} style={{
            position: "absolute", left: x, top: y - rise, width: TW, height: TH,
            transform: `translateY(${(1 - p) * 46}px) scale(${(p * scale).toFixed(3)})`,
            opacity: Math.min(1, p * 1.6),
          }}>
            <div style={{
              position: "absolute", inset: 0,
              background: isKeep
                ? `linear-gradient(180deg, ${C.accentLit} 0%, ${C.accent} 100%)`
                : `rgba(250,250,250,${(0.05 + lit * 0.16).toFixed(3)})`,
              border: `2px solid rgba(250,250,250,${(0.10 + lit * 0.26).toFixed(3)})`,
              boxShadow: isKeep
                ? `0 0 ${(18 + crossT * 46).toFixed(0)}px ${C.accent}88`
                : lit > 0.6 ? `0 0 14px rgba(250,250,250,.07)` : "none",
            }} />
            {/* the two lines every skill loads: name, then description */}
            <div style={{position: "absolute", left: 22, top: 38, width: TW - 76, height: 12,
                         background: isKeep ? "rgba(255,255,255,.92)"
                                            : `rgba(250,250,250,${(0.18 + lit * 0.52).toFixed(3)})`}} />
            <div style={{position: "absolute", left: 22, top: 72, width: TW - 44, height: 9,
                         background: isKeep ? "rgba(255,255,255,.66)"
                                            : `rgba(250,250,250,${(0.10 + lit * 0.30).toFixed(3)})`}} />
            <div style={{position: "absolute", left: 22, top: 96, width: (TW - 110), height: 9,
                         background: isKeep ? "rgba(255,255,255,.44)"
                                            : `rgba(250,250,250,${(0.06 + lit * 0.20).toFixed(3)})`}} />

            {/* a failing tile takes a strike as the scan leaves it */}
            {fails && crossT > 0.02 ? (
              <svg width={TW} height={TH} style={{position: "absolute", left: 0, top: 0}}>
                <line x1={10} y1={TH - 12} x2={10 + (TW - 20) * crossT} y2={12 - 0}
                      stroke={C.accentLit} strokeWidth={5} opacity={0.9} />
              </svg>
            ) : null}
          </div>
        );
      })}

      {/* the scan itself: the object that is moving */}
      {sweep > 0.001 && sweep < 0.999 ? (
        <>
          <div style={{position: "absolute", left: scanX - 3, top: FY - 46, width: 6,
                       height: fieldH + 92,
                       background: `linear-gradient(180deg, transparent, ${C.accentLit}, transparent)`,
                       boxShadow: `0 0 46px ${C.accent}`}} />
          <div style={{position: "absolute", left: scanX - 170, top: FY - 46, width: 170,
                       height: fieldH + 92,
                       background: `linear-gradient(90deg, transparent, ${C.accent}22)`}} />
        </>
      ) : null}

      {/* the readout, derived from the sweep */}
      <div style={{position: "absolute", left: FX, top: FY + fieldH + 150,
                   width: SAFE_X - FX - 60, opacity: head}}>
        <div style={{display: "flex", alignItems: "flex-end", gap: 34}}>
          <div style={{fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 330, lineHeight: "286px",
                       color: mode === "audit" ? C.accentLit : C.paper,
                       textShadow: `0 0 60px ${C.accent}66`}}>{count}</div>
          <div style={{paddingBottom: 26}}>
            <div style={{fontFamily: FONT_BODY, fontSize: 40, fontWeight: 800, letterSpacing: ".26em",
                         textTransform: "uppercase", color: "rgba(250,250,250,.5)"}}>
              of {total}
            </div>
            <div style={{fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 118, lineHeight: "126px",
                         color: C.paper, marginTop: 6,
                         textShadow: "0 6px 30px rgba(0,0,0,.9)"}}>{caption}</div>
          </div>
        </div>
      </div>

      {/* mine: the survivors take their names as they lift */}
      {mode === "mine" ? keep.map((label, k) => {
        const i = keepSet[k];
        const col = i % COLS, row = Math.floor(i / COLS);
        const x = FX + col * (TW + GX);
        const y = FY + row * (TH + GY);
        const crossT = interpolate(scanX, [x, x + TW * 1.6], [0, 1],
          {extrapolateLeft: "clamp", extrapolateRight: "clamp"});
        if (crossT < 0.15) return null;
        return (
          <div key={label} style={{
            position: "absolute", left: x - 30, top: y - 54,
            fontFamily: FONT_BODY, fontSize: 34, fontWeight: 800, letterSpacing: ".05em",
            color: C.paper, opacity: crossT, whiteSpace: "nowrap",
            textShadow: "0 3px 18px rgba(0,0,0,.95)",
          }}>{label}</div>
        );
      }) : null}

      <Grain />
    </AbsoluteFill>
  );
};
