import React from "react";
import {AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig} from "remotion";
import {Bg, Grain, Eyebrow} from "./Bg";
import {C, FONT_BODY, FONT_HEAD} from "./theme";
import {safeX} from "./stillsafe";

/**
 * THREE ALTERNATIVES to the station-rail agenda, for the review note at 0:38:
 * "the roadmap doesn't fill out since it's just 5 items on it".
 *
 * The rail was designed for ten to fifteen stops in a 4-wide grid, so five
 * items give one full row and a single orphan on the second - which is what
 * reads as empty. The fix is not to stretch five boxes across a rail. It is to
 * change the FORM so that five is the natural count.
 *
 * All three keep the two hook rules: the last step is never revealed (that is
 * the payoff the hook teases, lessons 108), and nothing is drawn at
 * x >= SAFE_X where the live camera bubble goes.
 */
export type AgendaAltProps = {
  variant: "stack" | "file" | "locks";
  items: string[];
  /** how many are legible; the rest stay blurred, and the last never resolves */
  reveal?: number;
  eyebrow?: string;
  beats?: number[];
};

const W = 3840, H = 2160, SAFE_X = safeX(2600);
const LX = 220;
const ease = (x: number) => (x < 0.5 ? 4 * x ** 3 : 1 - Math.pow(-2 * x + 2, 3) / 2);

export const AgendaAlt: React.FC<AgendaAltProps> = ({
  variant, items, reveal = 2, eyebrow = "Five steps", beats,
}) => {
  const frame = useCurrentFrame();
  const {fps, durationInFrames} = useVideoConfig();
  const t = frame / fps;
  const head = spring({frame, fps, config: {damping: 20, mass: 0.8, stiffness: 130}});
  const at = (i: number) => beats?.[i] ?? 0.7 + i * 0.62;
  const p = (i: number) =>
    spring({frame: frame - Math.round(at(i) * fps), fps,
            config: {damping: 15, mass: 0.7, stiffness: 175}});

  // ── A. STACK ──────────────────────────────────────────────────────────
  // Five is few, so make each one BIG: full-width bars landing one on top of
  // the next, numerals set at display size. The continuous quantity is the
  // stack height, and at five bars it fills the stage edge to edge.
  if (variant === "stack") {
    const BAR_H = 236, GAP = 26, BASE = 1880;
    return (
      <AbsoluteFill>
        <Bg />
        <div style={{position: "absolute", left: LX, top: 300}}>
          <Eyebrow on={head}>{eyebrow}</Eyebrow>
        </div>
        {items.map((it, i) => {
          const s = p(i);
          if (s < 0.005) return null;
          const y = BASE - (items.length - i) * (BAR_H + GAP);
          const hidden = i >= reveal;
          const last = i === items.length - 1;
          return (
            <div key={i} style={{
              position: "absolute", left: LX, top: y, width: SAFE_X - LX - 40, height: BAR_H,
              transform: `translateX(${((1 - s) * -180).toFixed(1)}px)`,
              opacity: Math.min(1, s * 1.4),
              display: "flex", alignItems: "center",
              background: hidden ? "rgba(250,250,250,.05)"
                                 : `linear-gradient(90deg, ${C.accentLit} 0%, ${C.accentDeep} 92%)`,
              border: `3px solid ${hidden ? "rgba(250,250,250,.18)" : "#FF9A78"}`,
              boxShadow: hidden ? "none" : `0 0 46px ${C.accent}55`,
            }}>
              <div style={{width: 250, textAlign: "center",
                           fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 150,
                           color: hidden ? "rgba(250,250,250,.22)" : C.paper}}>
                {String(i + 1).padStart(2, "0")}
              </div>
              <div style={{
                fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 84, color: C.paper,
                // blurred, and BRIGHT enough that the blur reads as blur rather
                // than as a smudge (lessons 108). The last never resolves.
                filter: hidden ? `blur(${last ? 22 : 15}px)` : "none",
                opacity: hidden ? 0.55 : 1,
                textShadow: "0 4px 26px rgba(0,0,0,.9)",
              }}>{it}</div>
            </div>
          );
        })}
        <Grain />
      </AbsoluteFill>
    );
  }

  // ── B. FILE ───────────────────────────────────────────────────────────
  // The agenda IS the artifact: the SKILL.md assembling itself, one section
  // per step. It fills the frame because a document does, and it doubles as a
  // preview of the thing the presenter is about to build.
  if (variant === "file") {
    const FW = 1560, FX = LX + 60, FY = 430;
    const ROW = 250;
    return (
      <AbsoluteFill>
        <Bg />
        <div style={{position: "absolute", left: LX, top: 300}}>
          <Eyebrow on={head}>{eyebrow}</Eyebrow>
        </div>
        {/* the file grows as the sections land */}
        <div style={{position: "absolute", left: FX, top: FY, width: FW,
                     height: 60 + items.length * ROW,
                     background: "rgba(250,250,250,.045)",
                     border: "3px solid rgba(250,250,250,.22)", opacity: head}} />
        <div style={{position: "absolute", left: FX, top: FY - 56, opacity: head,
                     fontFamily: FONT_BODY, fontSize: 32, fontWeight: 800,
                     letterSpacing: ".24em", textTransform: "uppercase",
                     color: "rgba(250,250,250,.5)"}}>SKILL.md</div>
        {items.map((it, i) => {
          const s = p(i);
          if (s < 0.005) return null;
          const hidden = i >= reveal;
          const last = i === items.length - 1;
          return (
            <React.Fragment key={i}>
              <div style={{
                position: "absolute", left: FX + 30, top: FY + 30 + i * ROW,
                width: FW - 60, height: ROW - 30,
                transform: `translateY(${((1 - s) * -40).toFixed(1)}px)`,
                opacity: Math.min(1, s * 1.4),
                background: hidden ? "rgba(250,250,250,.05)" : `rgba(198,12,12,.22)`,
                borderLeft: `10px solid ${hidden ? "rgba(250,250,250,.2)" : C.accentLit}`,
              }}>
                <div style={{position: "absolute", left: 34, top: 26,
                             fontFamily: FONT_BODY, fontSize: 26, fontWeight: 800,
                             letterSpacing: ".24em", textTransform: "uppercase",
                             color: hidden ? "rgba(250,250,250,.3)" : C.accentLit}}>
                  step {i + 1}
                </div>
                <div style={{position: "absolute", left: 34, top: 82, width: FW - 120,
                             fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 70,
                             color: C.paper,
                             filter: hidden ? `blur(${last ? 20 : 13}px)` : "none",
                             opacity: hidden ? 0.55 : 1}}>{it}</div>
              </div>
              {/* the running size, so the file visibly gains weight */}
              <div style={{
                position: "absolute", left: FX + FW + 70, top: FY + 30 + i * ROW + 60,
                opacity: Math.min(1, s * 1.4),
                fontFamily: FONT_BODY, fontSize: 40, fontWeight: 800,
                color: "rgba(250,250,250,.34)",
              }}>{last ? "??" : `+${(i + 1) * 40} lines`}</div>
            </React.Fragment>
          );
        })}
        <Grain />
      </AbsoluteFill>
    );
  }

  // ── C. LOCKS ──────────────────────────────────────────────────────────
  // One object behaving, which is the test a good animation has to pass: a
  // single tall mechanism with five locks down its edge. Each step releases a
  // shackle and passes a charge down the rail to arm the next. The fifth never
  // opens - that is the payoff the hook is teasing.
  const RAIL_X = LX + 210, TOP = 400, PITCH = 300;
  const chargeTo = items.reduce((a, _, i) => a + Math.min(1, p(i)), 0);
  return (
    <AbsoluteFill>
      <Bg />
      <div style={{position: "absolute", left: LX, top: 300}}>
        <Eyebrow on={head}>{eyebrow}</Eyebrow>
      </div>
      {/* the rail the charge runs down */}
      <div style={{position: "absolute", left: RAIL_X - 5, top: TOP,
                   width: 10, height: (items.length - 1) * PITCH + 120,
                   background: "rgba(250,250,250,.16)", opacity: head}} />
      <div style={{position: "absolute", left: RAIL_X - 5, top: TOP,
                   width: 10,
                   height: Math.max(0, Math.min(1, chargeTo / items.length) *
                                    ((items.length - 1) * PITCH + 120)),
                   background: `linear-gradient(180deg, ${C.accentLit}, ${C.accent})`,
                   boxShadow: `0 0 40px ${C.accent}`, opacity: head}} />
      {items.map((it, i) => {
        const s = p(i);
        if (s < 0.005) return null;
        const hidden = i >= reveal;
        const last = i === items.length - 1;
        const open = last ? 0 : Math.min(1, s);       // the fifth never opens
        const y = TOP + i * PITCH;
        return (
          <React.Fragment key={i}>
            {/* the shackle, hinging open */}
            <svg width={220} height={220} style={{position: "absolute", left: RAIL_X - 110, top: y - 30}}>
              <path d={`M 70 120 L 70 78 A 40 40 0 0 1 150 78 L 150 120`}
                    fill="none" stroke={open > 0.5 ? C.accentLit : "rgba(250,250,250,.45)"}
                    strokeWidth={14} strokeLinecap="round"
                    transform={`rotate(${(open * -48).toFixed(1)} 70 120)`} />
              <rect x={44} y={118} width={132} height={98}
                    fill={open > 0.5 ? C.accent : "rgba(250,250,250,.12)"}
                    stroke={open > 0.5 ? "#FF9A78" : "rgba(250,250,250,.3)"} strokeWidth={4} />
            </svg>
            <div style={{
              position: "absolute", left: RAIL_X + 190, top: y + 74,
              width: SAFE_X - RAIL_X - 230,
              opacity: Math.min(1, s * 1.4),
              transform: `translateX(${((1 - s) * 60).toFixed(1)}px)`,
            }}>
              <div style={{fontFamily: FONT_BODY, fontSize: 26, fontWeight: 800,
                           letterSpacing: ".26em", textTransform: "uppercase",
                           color: hidden ? "rgba(250,250,250,.3)" : C.accentLit}}>
                step {i + 1}
              </div>
              <div style={{fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 78, color: C.paper,
                           filter: hidden ? `blur(${last ? 20 : 13}px)` : "none",
                           opacity: hidden ? 0.55 : 1, marginTop: 6,
                           textShadow: "0 4px 26px rgba(0,0,0,.9)"}}>{it}</div>
            </div>
          </React.Fragment>
        );
      })}
      <Grain />
    </AbsoluteFill>
  );
};
