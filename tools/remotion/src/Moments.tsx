import React from "react";
import {AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig} from "remotion";
import {C, FONT_BODY, FONT_HEAD} from "./theme";
import {safeX} from "./stillsafe";

/**
 * Three options each for the three remaining argument moments.
 *
 * Every one of these was previously the SAME two-panel component with different
 * words in it. The note was that each moment should be its own animation, so
 * these are nine distinct mechanisms - a knot, an arch, a blueprint, an
 * assembly, a crane, a gauge, a dial, a sweep, a bar - sharing only the lit
 * brand field and the small type block at the bottom.
 *
 * Right of x=2560 belongs to the camera bubble in all of them.
 */
const W = 3840, H = 2160, SAFE_X = safeX(2560);
const CXs = 1230;                      // centre of the usable stage
const ease = (x: number) => (x < 0.5 ? 4 * x ** 3 : 1 - Math.pow(-2 * x + 2, 3) / 2);

export type MomentProps = {
  eyebrow?: string;
  left: {tag: string; line: string};
  right: {tag: string; line: string};
  beats?: [number, number];
};

/** shared lit field + eyebrow + the two small type blocks */
const Frame: React.FC<{eyebrow?: string; left: any; right: any; a: number; b: number;
                       children: React.ReactNode}> =
({eyebrow, left, right, a, b, children}) => (
  <AbsoluteFill>
    <AbsoluteFill style={{background:
      `radial-gradient(120% 94% at 48% 44%, #4C2119 0%, #1F0E0C 44%, #070404 82%),` +
      `radial-gradient(46% 40% at 7% 9%, rgba(90,120,160,.13) 0%, transparent 62%)`}} />
    <AbsoluteFill style={{opacity: 0.05}}>
      <svg viewBox={`0 0 ${W} ${H}`} style={{width: "100%", height: "100%"}}>
        <defs><pattern id="mh" width="26" height="26" patternUnits="userSpaceOnUse"
                       patternTransform="rotate(45)">
          <line x1="0" y1="0" x2="0" y2="26" stroke={C.paper} strokeWidth="3" /></pattern></defs>
        <rect width={W} height={H} fill="url(#mh)" />
      </svg>
    </AbsoluteFill>
    {eyebrow ? (
      <div style={{position: "absolute", left: 230, top: 300, opacity: a,
                   fontFamily: FONT_BODY, fontSize: 36, fontWeight: 700,
                   letterSpacing: ".3em", textTransform: "uppercase", color: C.accentLit}}>{eyebrow}</div>
    ) : null}
    {children}
    <div style={{position: "absolute", left: 230, top: 1690, width: 940, opacity: a}}>
      <div style={{fontFamily: FONT_BODY, fontSize: 26, fontWeight: 800, letterSpacing: ".24em",
                   textTransform: "uppercase", color: "rgba(255,255,255,.44)"}}>{left.tag}</div>
      <div style={{fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 52, lineHeight: "60px",
                   color: "rgba(255,255,255,.6)", marginTop: 6}}>{left.line}</div>
    </div>
    <div style={{position: "absolute", left: 1300, top: 1690, width: 1180, opacity: b}}>
      <div style={{fontFamily: FONT_BODY, fontSize: 28, fontWeight: 800, letterSpacing: ".24em",
                   textTransform: "uppercase", color: "#FFB4A2"}}>{right.tag}</div>
      <div style={{fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 64, lineHeight: "74px",
                   color: C.paper, marginTop: 6}}>{right.line}</div>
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

/* ══════════════ MOMENT 1 - start from what already works ══════════════ */

/** A - THE KNOT. A tangled line cannot pass through the ring; a clean one does. */
export const M1A: React.FC<MomentProps> = ({eyebrow, left, right, beats = [0.3, 2.2]}) => {
  const {t, at, a, b} = useAB(beats);
  const push = ease(interpolate(t, [beats[0] + 0.7, beats[0] + 1.5], [0, 1], {extrapolateLeft: "clamp", extrapolateRight: "clamp"}));
  const thread = at(beats[1] + 0.2, 1.1);
  const RINGX = CXs + 70, RINGY = 900;
  return (
    <Frame eyebrow={eyebrow} left={left} right={right} a={a} b={b}>
      <svg viewBox={`0 0 ${W} ${H}`} style={{width: "100%", height: "100%", position: "absolute"}}>
        <defs><filter id="m1g"><feGaussianBlur stdDeviation="16" /></filter></defs>
        {/* the ring both must pass through */}
        <ellipse cx={RINGX} cy={RINGY} rx={110} ry={150} fill="none"
                 stroke="rgba(255,255,255,.35)" strokeWidth={10} opacity={a} />
        {/* the tangle: jams against the ring and stops */}
        <g opacity={a} transform={`translate(${380 + push * 380} ${RINGY})`}>
          <path d="M0,0 c60,-90 -70,-140 -10,-60 c50,70 -110,40 -40,90 c60,45 -20,110 40,60
                   c70,-58 90,60 30,20 c-60,-40 60,-120 -20,-90 c-70,26 40,80 0,-20"
                fill="none" stroke="rgba(255,255,255,.55)" strokeWidth={9} />
        </g>
        {push > 0.9 && (
          <g opacity={a}>
            <line x1={RINGX - 150} y1={RINGY - 190} x2={RINGX - 60} y2={RINGY - 100}
                  stroke="#FF5A3C" strokeWidth={9} strokeLinecap="round" />
            <line x1={RINGX - 60} y1={RINGY - 190} x2={RINGX - 150} y2={RINGY - 100}
                  stroke="#FF5A3C" strokeWidth={9} strokeLinecap="round" />
          </g>
        )}
        {/* the clean thread: straight through */}
        <line x1={300} y1={1290} x2={300 + (2100) * thread} y2={1290}
              stroke={C.accentLit} strokeWidth={11} strokeLinecap="round" filter="url(#m1g)" opacity={b} />
        <ellipse cx={RINGX} cy={1290} rx={110} ry={150} fill="none"
                 stroke={thread > 0.5 ? "#7CFFB2" : "rgba(255,255,255,.35)"} strokeWidth={10} opacity={b} />
      </svg>
    </Frame>
  );
};

/** B - THE ARCH. Blocks in a heap, then the same blocks stand as an arch. */
export const M1B: React.FC<MomentProps> = ({eyebrow, left, right, beats = [0.3, 2.2]}) => {
  const {t, frame, fps, at, a, b} = useAB(beats);
  const N = 9;
  return (
    <Frame eyebrow={eyebrow} left={left} right={right} a={a} b={b}>
      <svg viewBox={`0 0 ${W} ${H}`} style={{width: "100%", height: "100%", position: "absolute"}}>
        {/* heap */}
        {Array.from({length: N}).map((_, i) => {
          const p = spring({frame: frame - Math.round((beats[0] + i * 0.06) * fps), fps,
                            config: {damping: 12, mass: 0.7, stiffness: 190}});
          const jx = 360 + ((i * 2654435761) % 420);
          const rot = ((i * 40503) % 90) - 45;
          return <rect key={i} x={jx} y={1320 - (1 - p) * 500} width={150} height={46}
                       fill="rgba(255,255,255,.26)" stroke="rgba(255,255,255,.2)" strokeWidth={2}
                       transform={`rotate(${rot} ${jx + 75} ${1320})`} opacity={a * p} />;
        })}
        {/* arch */}
        {Array.from({length: N}).map((_, i) => {
          const p = spring({frame: frame - Math.round((beats[1] + i * 0.11) * fps), fps,
                            config: {damping: 14, mass: 0.6, stiffness: 200}});
          if (p < 0.01) return null;
          const ang = 180 - (i / (N - 1)) * 180;
          const R = 330;
          const x = CXs + 380 + R * Math.cos((ang * Math.PI) / 180);
          const y = 1290 - R * Math.sin((ang * Math.PI) / 180);
          return <rect key={i} x={x - 78} y={y - 24} width={156} height={48}
                       fill={C.accentLit} stroke="#FF9A78" strokeWidth={2}
                       transform={`rotate(${90 - ang} ${x} ${y})`}
                       opacity={Math.min(1, p * 1.5)} />;
        })}
        <line x1={CXs - 60} y1={1316} x2={CXs + 820} y2={1316}
              stroke="rgba(255,255,255,.22)" strokeWidth={4} opacity={b} />
      </svg>
    </Frame>
  );
};

/** C - THE BLUEPRINT. A scrawl is wiped away; a drawn plan fills solid. */
export const M1C: React.FC<MomentProps> = ({eyebrow, left, right, beats = [0.3, 2.2]}) => {
  const {t, at, a, b} = useAB(beats);
  const wipe = at(beats[0] + 1.0, 0.7);
  const draw = at(beats[1], 1.2);
  const fill = at(beats[1] + 1.3, 0.7);
  return (
    <Frame eyebrow={eyebrow} left={left} right={right} a={a} b={b}>
      <svg viewBox={`0 0 ${W} ${H}`} style={{width: "100%", height: "100%", position: "absolute"}}>
        <g opacity={a * (1 - wipe)}>
          <path d="M340,1150 c120,-180 -60,-260 90,-200 c150,60 -40,240 120,180 c160,-60 30,-230 170,-150
                   c140,80 -60,250 100,210 c150,-38 20,-220 160,-160"
                fill="none" stroke="rgba(255,255,255,.5)" strokeWidth={8} />
        </g>
        {/* the plan */}
        <g opacity={b}>
          <rect x={CXs - 340} y={780} width={900} height={560} fill={fill > 0 ? `${C.accentDeep}` : "none"}
                fillOpacity={fill * 0.55}
                stroke={C.accentLit} strokeWidth={8}
                strokeDasharray={2920} strokeDashoffset={2920 * (1 - draw)} />
          {[0, 1, 2].map((i) => (
            <line key={i} x1={CXs - 340} y1={780 + 140 * (i + 1)} x2={CXs + 560} y2={780 + 140 * (i + 1)}
                  stroke="#FF9A78" strokeWidth={4} opacity={draw > 0.6 ? fill : 0} />
          ))}
        </g>
      </svg>
    </Frame>
  );
};

/* ══════════════ MOMENT 2 - builds it vs runs it ══════════════ */

/** A - ASSEMBLE THEN IGNITE. Parts lock together, then the machine spins up. */
export const M2A: React.FC<MomentProps> = ({eyebrow, left, right, beats = [0.3, 2.2]}) => {
  const {t, frame, fps, at, a, b} = useAB(beats);
  const spin = Math.max(0, t - beats[1] - 0.5) * 260;
  const live = at(beats[1] + 0.5, 0.6);
  return (
    <Frame eyebrow={eyebrow} left={left} right={right} a={a} b={b}>
      <svg viewBox={`0 0 ${W} ${H}`} style={{width: "100%", height: "100%", position: "absolute"}}>
        <defs><filter id="m2g"><feGaussianBlur stdDeviation="22" /></filter></defs>
        {/* six parts fly in and lock */}
        {Array.from({length: 6}).map((_, i) => {
          const p = spring({frame: frame - Math.round((beats[0] + i * 0.13) * fps), fps,
                            config: {damping: 15, mass: 0.6, stiffness: 190}});
          const ang = (i / 6) * 360;
          const R = 260;
          const x = CXs + 180 + R * Math.cos((ang * Math.PI) / 180);
          const y = 1030 + R * 0.75 * Math.sin((ang * Math.PI) / 180);
          const fx = x + (1 - p) * Math.cos((ang * Math.PI) / 180) * 700;
          const fy = y + (1 - p) * Math.sin((ang * Math.PI) / 180) * 500;
          return <rect key={i} x={fx - 62} y={fy - 62} width={124} height={124}
                       fill={live > 0.2 ? C.accentLit : "rgba(255,255,255,.30)"}
                       stroke="#FF9A78" strokeWidth={3}
                       transform={`rotate(${ang + spin} ${CXs + 180} ${1030})`}
                       opacity={Math.min(1, p * 1.4)} />;
        })}
        {/* the core lights when it runs */}
        <circle cx={CXs + 180} cy={1030} r={110} fill={C.accentLit} opacity={live * 0.9} />
        <circle cx={CXs + 180} cy={1030} r={260} fill={C.accent} opacity={live * 0.28} filter="url(#m2g)" />
      </svg>
    </Frame>
  );
};

/** B - CRANE THEN ENGINE. A block is placed; then a piston cycles forever. */
export const M2B: React.FC<MomentProps> = ({eyebrow, left, right, beats = [0.3, 2.2]}) => {
  const {t, at, a, b} = useAB(beats);
  const place = ease(interpolate(t, [beats[0] + 0.3, beats[0] + 1.5], [0, 1], {extrapolateLeft: "clamp", extrapolateRight: "clamp"}));
  const running = t > beats[1] + 0.4;
  const stroke = running ? (Math.sin((t - beats[1]) * 6.0) + 1) / 2 : 0;
  return (
    <Frame eyebrow={eyebrow} left={left} right={right} a={a} b={b}>
      <svg viewBox={`0 0 ${W} ${H}`} style={{width: "100%", height: "100%", position: "absolute"}}>
        {/* stack being built */}
        <g opacity={a}>
          {[0, 1, 2].map((i) => (
            <rect key={i} x={420} y={1240 - i * 96} width={420} height={84}
                  fill="rgba(255,255,255,.26)" stroke="rgba(255,255,255,.2)" strokeWidth={2} />
          ))}
          <rect x={420} y={1240 - 3 * 96 - (1 - place) * 420} width={420} height={84}
                fill="rgba(255,255,255,.42)" stroke="rgba(255,255,255,.3)" strokeWidth={2} />
          <line x1={630} y1={300} x2={630} y2={1240 - 3 * 96 - (1 - place) * 420}
                stroke="rgba(255,255,255,.22)" strokeWidth={4} />
        </g>
        {/* the engine */}
        <g opacity={b}>
          <rect x={CXs + 250} y={1000} width={520} height={330} fill="none"
                stroke={C.accentLit} strokeWidth={8} />
          <rect x={CXs + 300} y={1050 + stroke * 150} width={420} height={80}
                fill={C.accentLit} opacity={0.95} />
          <line x1={CXs + 510} y1={1000} x2={CXs + 510} y2={1050 + stroke * 150}
                stroke="#FF9A78" strokeWidth={10} />
          <circle cx={CXs + 510} cy={1420} r={90} fill="none" stroke={C.accentLit} strokeWidth={8} />
          <line x1={CXs + 510} y1={1420} x2={CXs + 510 + 90 * Math.cos(t * 6)}
                y2={1420 + 90 * Math.sin(t * 6)} stroke="#FFD9CE" strokeWidth={8} />
        </g>
      </svg>
    </Frame>
  );
};

/** C - WIREFRAME THEN LIVE. A drawn machine fills solid and a gauge sweeps. */
export const M2C: React.FC<MomentProps> = ({eyebrow, left, right, beats = [0.3, 2.2]}) => {
  const {t, at, a, b} = useAB(beats);
  const draw = at(beats[0], 1.2);
  const solid = at(beats[1], 0.8);
  const sweep = Math.max(0, t - beats[1] - 0.4);
  const ang = -120 + Math.min(240, sweep * 90);
  return (
    <Frame eyebrow={eyebrow} left={left} right={right} a={a} b={b}>
      <svg viewBox={`0 0 ${W} ${H}`} style={{width: "100%", height: "100%", position: "absolute"}}>
        <g opacity={a}>
          <rect x={330} y={880} width={620} height={440} fill={C.accentDeep} fillOpacity={solid * 0.5}
                stroke="rgba(255,255,255,.5)" strokeWidth={7}
                strokeDasharray={2120} strokeDashoffset={2120 * (1 - draw)} />
          {[0, 1].map((i) => (
            <circle key={i} cx={470 + i * 340} cy={1100} r={78} fill="none"
                    stroke="rgba(255,255,255,.45)" strokeWidth={6}
                    strokeDasharray={490} strokeDashoffset={490 * (1 - draw)} />
          ))}
        </g>
        <g opacity={b}>
          <circle cx={CXs + 520} cy={1100} r={230} fill="none" stroke="rgba(255,255,255,.2)" strokeWidth={8} />
          <path d={`M ${CXs + 520 - 230} ${1100} A 230 230 0 0 1 ${CXs + 520 + 230} ${1100}`}
                fill="none" stroke={C.accentLit} strokeWidth={12} />
          <line x1={CXs + 520} y1={1100}
                x2={CXs + 520 + 190 * Math.cos((ang * Math.PI) / 180)}
                y2={1100 + 190 * Math.sin((ang * Math.PI) / 180)}
                stroke="#FFD9CE" strokeWidth={11} strokeLinecap="round" />
          <circle cx={CXs + 520} cy={1100} r={22} fill="#FFD9CE" />
        </g>
      </svg>
    </Frame>
  );
};

/* ══════════════ MOMENT 3 - what the best loop is ══════════════ */

/** A - THE DIAL. Autonomy slammed to max and alarming, then set to the notch. */
export const M3A: React.FC<MomentProps> = ({eyebrow, left, right, beats = [0.3, 2.2]}) => {
  const {t, at, a, b} = useAB(beats);
  const max = ease(interpolate(t, [beats[0] + 0.3, beats[0] + 1.0], [0, 1], {extrapolateLeft: "clamp", extrapolateRight: "clamp"}));
  const settle = ease(interpolate(t, [beats[1], beats[1] + 1.0], [0, 1], {extrapolateLeft: "clamp", extrapolateRight: "clamp"}));
  const ang = -120 + max * 240 - settle * 96;
  const alarm = max > 0.9 && settle < 0.2 ? (Math.sin(t * 22) + 1) / 2 : 0;
  const good = settle > 0.75;
  return (
    <Frame eyebrow={eyebrow} left={left} right={right} a={a} b={b}>
      <svg viewBox={`0 0 ${W} ${H}`} style={{width: "100%", height: "100%", position: "absolute"}}>
        <defs><filter id="m3g"><feGaussianBlur stdDeviation="20" /></filter></defs>
        <circle cx={CXs + 120} cy={1060} r={420} fill="none" stroke="rgba(255,255,255,.16)" strokeWidth={10} opacity={a} />
        {/* the danger arc and the good notch */}
        <path d={`M ${CXs + 120 + 420 * Math.cos((60 * Math.PI) / 180)} ${1060 + 420 * Math.sin((60 * Math.PI) / 180)}
                  A 420 420 0 0 1 ${CXs + 120 + 420 * Math.cos((120 * Math.PI) / 180)} ${1060 + 420 * Math.sin((120 * Math.PI) / 180)}`}
              fill="none" stroke="#FF5A3C" strokeWidth={16} opacity={a * (0.4 + alarm * 0.6)} />
        <path d={`M ${CXs + 120 + 420 * Math.cos((-40 * Math.PI) / 180)} ${1060 + 420 * Math.sin((-40 * Math.PI) / 180)}
                  A 420 420 0 0 1 ${CXs + 120 + 420 * Math.cos((10 * Math.PI) / 180)} ${1060 + 420 * Math.sin((10 * Math.PI) / 180)}`}
              fill="none" stroke="#7CFFB2" strokeWidth={16} opacity={b} />
        <line x1={CXs + 120} y1={1060}
              x2={CXs + 120 + 350 * Math.cos((ang * Math.PI) / 180)}
              y2={1060 + 350 * Math.sin((ang * Math.PI) / 180)}
              stroke={good ? "#7CFFB2" : alarm > 0.4 ? "#FF5A3C" : "#FFD9CE"}
              strokeWidth={16} strokeLinecap="round" filter="url(#m3g)" opacity={a} />
        <circle cx={CXs + 120} cy={1060} r={34} fill="#FFD9CE" opacity={a} />
      </svg>
    </Frame>
  );
};

/** B - THE TRAYS. Boring work is swept away; one judgment token stays lit. */
export const M3B: React.FC<MomentProps> = ({eyebrow, left, right, beats = [0.3, 2.2]}) => {
  const {t, frame, fps, at, a, b} = useAB(beats);
  const sweep = ease(interpolate(t, [beats[1], beats[1] + 1.3], [0, 1], {extrapolateLeft: "clamp", extrapolateRight: "clamp"}));
  return (
    <Frame eyebrow={eyebrow} left={left} right={right} a={a} b={b}>
      <svg viewBox={`0 0 ${W} ${H}`} style={{width: "100%", height: "100%", position: "absolute"}}>
        {/* the boring pile, swept off to the left */}
        {Array.from({length: 8}).map((_, i) => {
          const p = spring({frame: frame - Math.round((beats[0] + i * 0.07) * fps), fps,
                            config: {damping: 14, mass: 0.6, stiffness: 190}});
          const x = 420 + (i % 4) * 190 - sweep * (900 + i * 60);
          const y = 1020 + Math.floor(i / 4) * 150;
          return <rect key={i} x={x} y={y} width={160} height={110}
                       fill="rgba(255,255,255,.24)" stroke="rgba(255,255,255,.18)" strokeWidth={2}
                       opacity={a * Math.min(1, p * 1.4) * (1 - sweep * 0.9)} />;
        })}
        {/* the sweeping arm */}
        <rect x={1180 - sweep * 1200} y={960} width={16} height={340}
              fill={C.accentLit} opacity={b * (sweep > 0 && sweep < 1 ? 1 : 0)} />
        {/* the judgment token, kept */}
        <g opacity={b}>
          <rect x={CXs + 470} y={1000} width={280} height={280} fill={C.accentLit}
                stroke="#FFD9CE" strokeWidth={5} />
          <circle cx={CXs + 610} cy={1140} r={190} fill={C.accent} opacity={0.25} />
        </g>
      </svg>
    </Frame>
  );
};

/** C - THE BAR. It redlines past the limit, then settles into the good band. */
export const M3C: React.FC<MomentProps> = ({eyebrow, left, right, beats = [0.3, 2.2]}) => {
  const {t, at, a, b} = useAB(beats);
  const over = ease(interpolate(t, [beats[0] + 0.3, beats[0] + 1.1], [0, 1], {extrapolateLeft: "clamp", extrapolateRight: "clamp"}));
  const back = ease(interpolate(t, [beats[1], beats[1] + 1.0], [0, 1], {extrapolateLeft: "clamp", extrapolateRight: "clamp"}));
  const w = over * 1900 - back * 900;
  const bad = over > 0.85 && back < 0.25;
  const X = 300, Y = 1020, HH = 190;
  return (
    <Frame eyebrow={eyebrow} left={left} right={right} a={a} b={b}>
      <svg viewBox={`0 0 ${W} ${H}`} style={{width: "100%", height: "100%", position: "absolute"}}>
        <rect x={X} y={Y} width={2050} height={HH} fill="rgba(255,255,255,.05)"
              stroke="rgba(255,255,255,.18)" strokeWidth={4} opacity={a} />
        {/* the good band */}
        <rect x={X + 820} y={Y} width={280} height={HH} fill="#7CFFB2" opacity={b * 0.22} />
        {/* the redline */}
        <line x1={X + 1450} y1={Y - 40} x2={X + 1450} y2={Y + HH + 40}
              stroke="#FF5A3C" strokeWidth={8} opacity={a} />
        <rect x={X} y={Y} width={Math.max(0, w)} height={HH}
              fill={bad ? "#FF5A3C" : back > 0.6 ? "#7CFFB2" : C.accentLit}
              opacity={a} />
      </svg>
    </Frame>
  );
};
