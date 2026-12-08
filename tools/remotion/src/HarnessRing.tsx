/**
 * "The model is the brain. Everything you wrap around that brain is the
 *  harness. Your context, your tools, your plugins, your MCP servers, your
 *  permissions and your memories."
 *
 * This is the definition the whole video rests on, so it earns a full frame.
 *
 * The mechanism (lessons 172): the harness ASSEMBLES around the model. One
 * continuous quantity - how much of the ring is built - and everything derives
 * from it: the arc's sweep, the core's brightness and reach, the tick count,
 * and how far each named component has travelled from the rim to its seat.
 * Between beats the ring is still sweeping and the core is still breathing, so
 * it is a mechanism rather than six entrances playing and then stopping.
 *
 * Opaque full frame: no root fade (lessons 109), nothing at x >= SAFE_X.
 */
import React from "react";
import {AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig} from "remotion";
import {Bg, Grain, Eyebrow} from "./Bg";
import {C, FONT_BODY, FONT_HEAD} from "./theme";
import {safeX} from "./stillsafe";

export type HarnessRingProps = {
  eyebrow: string;
  core: string;
  coreNote: string;
  parts: string[];
  /** seconds into the slot at which each part seats, one per part. The core
   *  is NOT a beat: it is the premise the parts assemble around, so it is
   *  present from frame one. */
  beats?: number[];
};

const SAFE_X = safeX(2740), LX = 200;
const STAGE_CX = (LX + SAFE_X) / 2;       // never 1920: the bubble owns the right
const CY = 990;
const R = 700;
const ease = (x: number) => (x < 0.5 ? 4 * x ** 3 : 1 - Math.pow(-2 * x + 2, 3) / 2);

export const HarnessRing: React.FC<HarnessRingProps> = ({
  eyebrow, core, coreNote, parts, beats,
}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const t = frame / fps;
  const at = (i: number) => (beats && beats[i] !== undefined ? beats[i] : 0.4 + i * 1.05);

  const head = spring({frame, fps, config: {damping: 22, mass: 0.9, stiffness: 120}});
  const coreOn = ease(interpolate(t, [0, 0.6], [0, 1],
    {extrapolateLeft: "clamp", extrapolateRight: "clamp"}));

  // how far each part has travelled from the rim to its seat on the ring
  const seat = parts.map((_, i) =>
    ease(interpolate(t, [at(i), at(i) + 0.62], [0, 1],
      {extrapolateLeft: "clamp", extrapolateRight: "clamp"})));

  // THE ONE CONTINUOUS QUANTITY: how much of the harness exists.
  const built = seat.reduce((a, b) => a + b, 0) / parts.length;

  // the core never stops: it breathes, and it brightens with what is around it
  const breathe = 1 + Math.sin(t * 2.1) * 0.012;
  const reach = 0.34 + built * 0.66;

  // THE ARC IS ON THE LEFT, AND THAT IS NOT A STYLE CHOICE.
  //
  // A near-full sweep put "Permissions" due right of the core, and its label  - 
  // which draws outward from the rim - reached x=2830 against a bubble that
  // starts at 2784. The right-hand column belongs to the live camera in every
  // full-frame scene (lessons 51), so the ring is composed around it: the
  // parts run from just past the top, down the LEFT, to just past the bottom,
  // and the arc's own gap is the space the bubble occupies. Every label then
  // draws leftward from an anchor whose cos is negative, so none of them can
  // enter that column at any point of the animation.
  const A0 = (-96 * Math.PI) / 180;
  const A1 = (-264 * Math.PI) / 180;
  const SWEEP = A0 - A1;                    // 168 degrees, all of it left of centre

  // The arc runs from the first station towards the last, anticlockwise on
  // screen, and its LENGTH is the quantity.
  const arcPath = (f: number) => {
    const ae = A0 + (A1 - A0) * f;
    const x0 = STAGE_CX + Math.cos(A0) * R, y0 = CY + Math.sin(A0) * R;
    const xe = STAGE_CX + Math.cos(ae) * R, ye = CY + Math.sin(ae) * R;
    const large = Math.abs((A1 - A0) * f) > Math.PI ? 1 : 0;
    // A1 < A0, so the angle decreases: anticlockwise on screen, sweep flag 0.
    return `M ${x0.toFixed(1)} ${y0.toFixed(1)} A ${R} ${R} 0 ${large} 0 ${xe.toFixed(1)} ${ye.toFixed(1)}`;
  };

  const posOf = (i: number) => {
    const a = parts.length > 1
      ? A0 + ((A1 - A0) * i) / (parts.length - 1)
      : (A0 + A1) / 2;
    return {a, x: STAGE_CX + Math.cos(a) * R, y: CY + Math.sin(a) * R};
  };

  return (
    <AbsoluteFill>
      <Bg />

      <div style={{position: "absolute", left: LX, top: 210}}>
        <Eyebrow on={head}>{eyebrow}</Eyebrow>
      </div>

      <svg width={3840} height={2160} style={{position: "absolute", left: 0, top: 0}}>
        {/* the rim the parts arrive from */}
        <circle cx={STAGE_CX} cy={CY} r={R} fill="none"
                stroke="rgba(250,250,250,.10)" strokeWidth={3} />

        {/* the built arc: length IS the quantity */}
        {/* THE BUILT ARC, as an explicit path rather than a dashed circle.
            A strokeDasharray always starts at 3 o'clock and runs CLOCKWISE, so
            the only way to make it trace the left-hand path is a mirror
            transform - and that put the arc on the opposite side from the
            parts it is supposed to be threading. An arc command says where it
            starts, where it ends and which way round, so it cannot disagree
            with posOf(). */}
        {built > 0.002 ? (
          <>
            {/* the glow, as a wide soft stroke rather than a drop-shadow
                FILTER: an SVG filter on a 3840x2160 canvas runs over the whole
                canvas every frame and made this composition ~20x slower to
                render for no visible gain at delivery size. */}
            <path d={arcPath(built)} fill="none" stroke={C.accent}
                  strokeWidth={54} strokeLinecap="round" opacity={0.16 + built * 0.14} />
            <path d={arcPath(built)} fill="none" stroke={C.accent}
                  strokeWidth={30} strokeLinecap="round" opacity={0.28} />
            <path d={arcPath(built)} fill="none" stroke={C.accent}
                  strokeWidth={18} strokeLinecap="butt" />
          </>
        ) : null}

        {/* spokes: each one is only as bright as its part is seated */}
        {parts.map((p, i) => {
          const {x, y} = posOf(i);
          return (
            <line key={p} x1={STAGE_CX} y1={CY} x2={x} y2={y}
                  stroke={C.accentLit} strokeWidth={3}
                  opacity={seat[i] * 0.34} />
          );
        })}

        {/* the core's reach, derived from `built` */}
        <circle cx={STAGE_CX} cy={CY} r={R * 0.40 * reach} fill="none"
                stroke={C.accentLit} strokeWidth={2} opacity={0.20 + built * 0.22} />
      </svg>

      {/* THE MODEL - the brain at the centre */}
      <div style={{
        position: "absolute", left: STAGE_CX - 350, top: CY - 350,
        width: 700, height: 700,
        transform: `scale(${(0.9 + coreOn * 0.1 * breathe).toFixed(4)})`,
        opacity: coreOn,
        borderRadius: "50%",
        background: `radial-gradient(circle at 42% 38%, ${C.accent}${built > 0.5 ? "dd" : "aa"} 0%, ${C.accentDeep}cc 46%, ${C.ink} 78%)`,
        boxShadow: `0 0 ${90 + built * 190}px ${C.accent}88, inset 0 0 90px rgba(0,0,0,.7)`,
        border: `4px solid ${C.accentLit}`,
        display: "flex", flexDirection: "column",
        alignItems: "center", justifyContent: "center",
      }}>
        <div style={{
          fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 118, color: C.paper,
          letterSpacing: -2, textShadow: "0 5px 26px rgba(0,0,0,.9)",
        }}>{core}</div>
        <div style={{
          fontFamily: FONT_BODY, fontSize: 42, fontWeight: 800,
          letterSpacing: ".26em", textTransform: "uppercase",
          color: "rgba(250,250,250,.72)", marginTop: 18,
        }}>{coreNote}</div>
      </div>

      {/* the components, seating onto the ring one at a time */}
      {parts.map((p, i) => {
        const s = seat[i];
        if (s < 0.004) return null;
        const {a, x, y} = posOf(i);
        // travel in from outside the rim
        const rr = R + (1 - s) * 120;
        const px = STAGE_CX + Math.cos(a) * rr;
        const py = CY + Math.sin(a) * rr;
        const right = Math.cos(a) > 0.05;
        const below = Math.sin(a) > 0.55;
        return (
          <div key={p} style={{
            position: "absolute",
            left: px, top: py,
            transform: `translate(${right ? "0" : "-100%"}, ${below ? "0" : "-50%"})`,
            opacity: Math.min(1, s * 1.5),
            display: "flex", alignItems: "center",
            flexDirection: right ? "row" : "row-reverse",
            gap: 22,
          }}>
            <div style={{
              width: 32, height: 32, background: C.accentLit, flex: "0 0 auto",
              boxShadow: `0 0 ${18 + s * 26}px ${C.accent}`,
              transform: `scale(${(0.4 + s * 0.6).toFixed(3)})`,
            }} />
            <div style={{
              padding: "22px 42px",
              background: "rgba(11,8,8,.86)",
              border: `4px solid ${s > 0.98 ? C.accent : "rgba(250,250,250,.24)"}`,
              fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 70,
              color: C.paper, whiteSpace: "nowrap",
              boxShadow: s > 0.98 ? `0 0 44px ${C.accent}55` : "none",
            }}>{p}</div>
          </div>
        );
      })}

      {/* the word for the thing being assembled, only once it is one */}
      <div style={{
        position: "absolute", left: LX, bottom: 96, width: SAFE_X - LX,
        opacity: Math.min(1, built * 1.5),
      }}>
        <div style={{height: 10, width: 210, background: C.accent, marginBottom: 30,
                     boxShadow: `0 0 30px ${C.accent}`}} />
        <div style={{
          fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 152, lineHeight: "160px",
          color: C.paper, letterSpacing: -2, textShadow: "0 8px 40px rgba(0,0,0,.9)",
        }}>All of this is the harness.</div>
      </div>

      <Grain />
    </AbsoluteFill>
  );
};
