import React from "react";
import {AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig} from "remotion";
import {C, FONT_BODY, FONT_HEAD} from "./theme";

/**
 * The three chosen moment animations, rebuilt with the detail the first pass
 * lacked. Each one is a real object obeying its own logic:
 *
 *   ARCH        an arch is built from BOTH ENDS inward and closed by a
 *               keystone. Building it left to right is how you get a wall that
 *               falls over, and it looked like one.
 *   INSTRUMENT  a technical drawing has construction lines, centre marks and
 *               dimension ticks; a gauge has major and minor graduations and a
 *               needle that overshoots and settles rather than sliding.
 *   METER       a meter has segments, a hatched danger zone and a marked good
 *               band, and it kicks when it slams into the limit.
 *
 * Right of x=2560 belongs to the camera bubble in all three.
 */
const W = 3840, H = 2160;
const ease = (x: number) => (x < 0.5 ? 4 * x ** 3 : 1 - Math.pow(-2 * x + 2, 3) / 2);

export type MomentProps = {
  eyebrow?: string;
  left: {tag: string; line: string};
  right: {tag: string; line: string};
  beats?: [number, number];
};

const Frame: React.FC<{eyebrow?: string; left: any; right: any; a: number; b: number;
                       children: React.ReactNode}> =
({eyebrow, left, right, a, b, children}) => (
  <AbsoluteFill>
    <AbsoluteFill style={{background:
      `radial-gradient(122% 95% at 48% 44%, #4C2119 0%, #1F0E0C 44%, #070404 82%),` +
      `radial-gradient(44% 38% at 7% 9%, rgba(90,120,160,.12) 0%, transparent 62%)`}} />
    <AbsoluteFill style={{opacity: 0.045}}>
      <svg viewBox={`0 0 ${W} ${H}`} style={{width: "100%", height: "100%"}}>
        <defs><pattern id="fh" width="26" height="26" patternUnits="userSpaceOnUse"
                       patternTransform="rotate(45)">
          <line x1="0" y1="0" x2="0" y2="26" stroke={C.paper} strokeWidth="3" /></pattern></defs>
        <rect width={W} height={H} fill="url(#fh)" />
      </svg>
    </AbsoluteFill>
    {eyebrow ? (
      <div style={{position: "absolute", left: 240, top: 286, opacity: a,
                   fontFamily: FONT_BODY, fontSize: 34, fontWeight: 700,
                   letterSpacing: ".3em", textTransform: "uppercase", color: C.accentLit}}>{eyebrow}</div>
    ) : null}
    {children}
    <div style={{position: "absolute", left: 240, top: 1706, width: 900, opacity: a}}>
      <div style={{fontFamily: FONT_BODY, fontSize: 25, fontWeight: 800, letterSpacing: ".24em",
                   textTransform: "uppercase", color: "rgba(255,255,255,.42)"}}>{left.tag}</div>
      <div style={{fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 50, lineHeight: "58px",
                   color: "rgba(255,255,255,.58)", marginTop: 8}}>{left.line}</div>
    </div>
    <div style={{position: "absolute", left: 1320, top: 1706, width: 1160, opacity: b}}>
      <div style={{fontFamily: FONT_BODY, fontSize: 27, fontWeight: 800, letterSpacing: ".24em",
                   textTransform: "uppercase", color: "#FFB4A2"}}>{right.tag}</div>
      <div style={{fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 62, lineHeight: "72px",
                   color: C.paper, marginTop: 8}}>{right.line}</div>
    </div>
  </AbsoluteFill>
);

const useAB = (beats: [number, number]) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const t = frame / fps;
  const at = (b: number, d = 0.6) =>
    ease(interpolate(t, [b, b + d], [0, 1], {extrapolateLeft: "clamp", extrapolateRight: "clamp"}));
  return {t, frame, fps, at, a: at(beats[0]), b: at(beats[1])};
};

/* ═══════════════════════════ 1 - THE ARCH ═══════════════════════════ */

const GROUND = 1430;
const HEAP_X = 620;
const ARCH_CX = 1760, ARCH_R = 300, NB = 9;
// a plausible pile: three on the floor, then two, then one, leaning slightly
const HEAP = [
  {x: -230, y: 0,    r: -3},
  {x: -70,  y: 0,    r: 2},
  {x: 92,   y: 0,    r: -1},
  {x: -160, y: -52,  r: 6},
  {x: 8,    y: -52,  r: -5},
  {x: -74,  y: -104, r: 3},
  {x: 176,  y: -34,  r: 24},
  {x: -286, y: -30,  r: -18},
  {x: 60,   y: -150, r: -9},
];
// arches close from both ends inward; the keystone is last
const ORDER = [0, 8, 1, 7, 2, 6, 3, 5, 4];

export const Arch: React.FC<MomentProps> = ({eyebrow, left, right, beats = [0.3, 2.6]}) => {
  const {t, frame, fps, at, a, b} = useAB(beats);
  const BW = 152, BH = 50;

  return (
    <Frame eyebrow={eyebrow} left={left} right={right} a={a} b={b}>
      <svg viewBox={`0 0 ${W} ${H}`} style={{width: "100%", height: "100%", position: "absolute"}}>
        <defs>
          <filter id="ag"><feGaussianBlur stdDeviation="16" /></filter>
          <linearGradient id="stone" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#FF7A55" /><stop offset="100%" stopColor={C.accentDeep} />
          </linearGradient>
        </defs>

        {/* one ground line for both, so the comparison is like for like */}
        <line x1={240} y1={GROUND} x2={2420} y2={GROUND}
              stroke="rgba(255,255,255,.22)" strokeWidth={4} opacity={a} />

        {/* ── the heap ── */}
        {HEAP.map((s, i) => {
          const p = spring({frame: frame - Math.round((beats[0] + i * 0.075) * fps), fps,
                            config: {damping: 13, mass: 0.7, stiffness: 200}});
          if (p < 0.01) return null;
          const cx = HEAP_X + s.x, cy = GROUND - BH / 2 + s.y;
          return (
            <g key={i} opacity={a * Math.min(1, p * 1.4)}
               transform={`translate(0 ${-(1 - p) * 420})`}>
              <rect x={cx - BW / 2} y={cy - BH / 2} width={BW} height={BH}
                    fill="rgba(255,255,255,.20)" stroke="rgba(255,255,255,.30)" strokeWidth={2}
                    transform={`rotate(${s.r} ${cx} ${cy})`} />
            </g>
          );
        })}

        {/* ── the arch: same nine blocks, standing ── */}
        {/* the two plinths it springs from */}
        {[-1, 1].map((s) => (
          <rect key={s} x={ARCH_CX + s * ARCH_R - 96} y={GROUND - 34} width={192} height={34}
                fill="rgba(255,255,255,.16)" stroke="rgba(255,255,255,.24)" strokeWidth={2}
                opacity={b} />
        ))}
        {ORDER.map((i, k) => {
          const p = spring({frame: frame - Math.round((beats[1] + k * 0.13) * fps), fps,
                            config: {damping: 14, mass: 0.6, stiffness: 210}});
          if (p < 0.01) return null;
          const ang = 180 - (i / (NB - 1)) * 180;
          const rad = (ang * Math.PI) / 180;
          const cx = ARCH_CX + ARCH_R * Math.cos(rad);
          const cy = GROUND - 34 - ARCH_R * Math.sin(rad);
          const key = i === 4;                       // the keystone
          // each block seats DOWN onto its place along the radius
          const seat = (1 - p) * 120;
          const ox = cx + Math.cos(rad) * seat * 0.35;
          const oy = cy - Math.sin(rad) * seat;
          return (
            <g key={i} opacity={Math.min(1, p * 1.5)}>
              <rect x={ox - BW / 2} y={oy - BH / 2} width={BW} height={BH}
                    fill={key ? "#FFD9CE" : "url(#stone)"}
                    stroke={key ? "#FFF3EF" : "#FF9A78"} strokeWidth={key ? 4 : 2.5}
                    transform={`rotate(${90 - ang} ${ox} ${oy})`} />
              {key && p > 0.6 && (
                <circle cx={ox} cy={oy} r={150} fill={C.accentLit}
                        opacity={(1 - (p - 0.6) / 0.4) * 0.35} filter="url(#ag)" />
              )}
            </g>
          );
        })}
      </svg>
    </Frame>
  );
};

/* ═══════════════════════ 2 - THE INSTRUMENT ═══════════════════════ */

export const Instrument: React.FC<MomentProps> = ({eyebrow, left, right, beats = [0.3, 2.4]}) => {
  const {t, at, a, b} = useAB(beats);
  const draw = at(beats[0], 1.15);
  const fill = at(beats[0] + 1.25, 0.7);
  const DX = 380, DY = 880, DW = 640, DH = 470;

  // gauge: sweeps up, overshoots, settles, then breathes - it is RUNNING
  const GX = 1900, GY = 1120, GR = 265;
  const s = Math.max(0, t - beats[1] - 0.3);
  const settle = ease(interpolate(s, [0, 1.15], [0, 1], {extrapolateRight: "clamp"}));
  const over = Math.sin(Math.min(s, 1.15) * 7.4) * Math.exp(-s * 3.1) * 13;
  const breathe = s > 1.15 ? Math.sin((s - 1.15) * 3.0) * 3.2 : 0;
  const val = settle * 0.74;
  const A0 = -210, SPAN = 240;
  const ang = A0 + SPAN * val + over + breathe;
  const P = (deg: number, r: number): [number, number] =>
    [GX + r * Math.cos((deg * Math.PI) / 180), GY + r * Math.sin((deg * Math.PI) / 180)];

  return (
    <Frame eyebrow={eyebrow} left={left} right={right} a={a} b={b}>
      <svg viewBox={`0 0 ${W} ${H}`} style={{width: "100%", height: "100%", position: "absolute"}}>
        <defs><filter id="ig"><feGaussianBlur stdDeviation="14" /></filter></defs>

        {/* ── the drawing being built ── */}
        <g opacity={a}>
          {/* fill sweeps up from the base once the outline closes */}
          <rect x={DX} y={DY + DH * (1 - fill)} width={DW} height={DH * fill}
                fill={C.accentDeep} opacity={0.55} />
          <rect x={DX} y={DY} width={DW} height={DH} fill="none"
                stroke="rgba(255,255,255,.55)" strokeWidth={6}
                strokeDasharray={2 * (DW + DH)} strokeDashoffset={2 * (DW + DH) * (1 - draw)} />
          {/* two bores with centre marks */}
          {[0, 1].map((i) => {
            const cx = DX + 170 + i * 300, cy = DY + DH / 2;
            return (
              <g key={i} opacity={draw > 0.55 ? (draw - 0.55) / 0.45 : 0}>
                <circle cx={cx} cy={cy} r={78} fill="none"
                        stroke="rgba(255,255,255,.5)" strokeWidth={5} />
                <line x1={cx - 100} y1={cy} x2={cx + 100} y2={cy}
                      stroke="rgba(255,255,255,.35)" strokeWidth={2} strokeDasharray="14 10" />
                <line x1={cx} y1={cy - 100} x2={cx} y2={cy + 100}
                      stroke="rgba(255,255,255,.35)" strokeWidth={2} strokeDasharray="14 10" />
              </g>
            );
          })}
          {/* dimension line under the part */}
          <g opacity={draw > 0.75 ? (draw - 0.75) / 0.25 : 0}>
            <line x1={DX} y1={DY + DH + 56} x2={DX + DW} y2={DY + DH + 56}
                  stroke="rgba(255,255,255,.4)" strokeWidth={3} />
            {[DX, DX + DW].map((x) => (
              <line key={x} x1={x} y1={DY + DH + 30} x2={x} y2={DY + DH + 82}
                    stroke="rgba(255,255,255,.4)" strokeWidth={3} />
            ))}
          </g>
        </g>

        {/* ── the instrument, running ── */}
        <g opacity={b}>
          {/* graduations: major every 5th */}
          {Array.from({length: 41}).map((_, i) => {
            const d = A0 + (SPAN / 40) * i;
            const major = i % 5 === 0;
            const [x1, y1] = P(d, GR);
            const [x2, y2] = P(d, GR - (major ? 40 : 20));
            return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2}
                         stroke={major ? "rgba(255,255,255,.55)" : "rgba(255,255,255,.28)"}
                         strokeWidth={major ? 5 : 3} />;
          })}
          {/* the live arc up to the needle */}
          <path d={`M ${P(A0, GR - 62)[0]} ${P(A0, GR - 62)[1]}
                    A ${GR - 62} ${GR - 62} 0 ${SPAN * val > 180 ? 1 : 0} 1
                    ${P(A0 + SPAN * val, GR - 62)[0]} ${P(A0 + SPAN * val, GR - 62)[1]}`}
                fill="none" stroke={C.accentLit} strokeWidth={14} strokeLinecap="round"
                filter="url(#ig)" opacity={0.9} />
          {/* needle with a counterweight tail */}
          <line x1={P(ang + 180, 46)[0]} y1={P(ang + 180, 46)[1]}
                x2={P(ang, GR - 74)[0]} y2={P(ang, GR - 74)[1]}
                stroke="#FFF3EF" strokeWidth={10} strokeLinecap="round" />
          <circle cx={GX} cy={GY} r={30} fill="#FFD9CE" />
          <circle cx={GX} cy={GY} r={13} fill={C.accentDeep} />
        </g>
      </svg>
    </Frame>
  );
};

/* ═════════════════════════ 3 - THE METER ═════════════════════════ */

export const Meter: React.FC<MomentProps> = ({eyebrow, left, right, beats = [0.3, 2.8]}) => {
  const {t, at, a, b} = useAB(beats);
  const X = 320, Y = 1010, MW = 2040, MH = 190;
  const SEG = 40;

  // slams past the limit, kicks, then retracts into the good band
  const up = ease(interpolate(t, [beats[0] + 0.25, beats[0] + 1.05], [0, 1],
    {extrapolateLeft: "clamp", extrapolateRight: "clamp"}));
  const back = ease(interpolate(t, [beats[1], beats[1] + 1.05], [0, 1],
    {extrapolateLeft: "clamp", extrapolateRight: "clamp"}));
  const kick = up > 0.98 && back < 0.02
    ? Math.sin((t - beats[0] - 1.05) * 26) * Math.exp(-(t - beats[0] - 1.05) * 4) * 12 : 0;
  const val = up * 0.93 - back * 0.53;
  const inRed = val > 0.70 && back < 0.3;
  const good = back > 0.8;
  const fillW = Math.max(0, MW * val);

  return (
    <Frame eyebrow={eyebrow} left={left} right={right} a={a} b={b}>
      <svg viewBox={`0 0 ${W} ${H}`} style={{width: "100%", height: "100%", position: "absolute"}}>
        <defs>
          <pattern id="danger" width="26" height="26" patternUnits="userSpaceOnUse"
                   patternTransform="rotate(45)">
            <rect width="26" height="26" fill="none" />
            <line x1="0" y1="0" x2="0" y2="26" stroke="#FF5A3C" strokeWidth="9" opacity="0.5" />
          </pattern>
          <filter id="mg"><feGaussianBlur stdDeviation="16" /></filter>
        </defs>

        <g transform={`translate(${kick.toFixed(2)} 0)`}>
          {/* the danger zone, hatched, and the good band */}
          <rect x={X + MW * 0.70} y={Y} width={MW * 0.30} height={MH} fill="url(#danger)" opacity={a} />
          <rect x={X + MW * 0.34} y={Y} width={MW * 0.12} height={MH}
                fill="#7CFFB2" opacity={b * 0.20} />
          <line x1={X + MW * 0.70} y1={Y - 44} x2={X + MW * 0.70} y2={Y + MH + 44}
                stroke="#FF5A3C" strokeWidth={7} opacity={a} />

          {/* the fill */}
          <rect x={X} y={Y} width={fillW} height={MH}
                fill={good ? "#7CFFB2" : inRed ? "#FF5A3C" : C.accentLit} opacity={a} />
          {fillW > 4 && (
            <rect x={X + fillW - 7} y={Y - 16} width={7} height={MH + 32}
                  fill="#FFF3EF" opacity={a} filter="url(#mg)" />
          )}
          {/* segment ticks over the whole track */}
          {Array.from({length: SEG + 1}).map((_, i) => {
            const x = X + (MW / SEG) * i;
            const major = i % 5 === 0;
            return <line key={i} x1={x} y1={Y + MH} x2={x} y2={Y + MH + (major ? 34 : 18)}
                         stroke="rgba(255,255,255,.4)" strokeWidth={major ? 4 : 2} opacity={a} />;
          })}
          <rect x={X} y={Y} width={MW} height={MH} fill="none"
                stroke="rgba(255,255,255,.25)" strokeWidth={4} opacity={a} />
        </g>
      </svg>
    </Frame>
  );
};
