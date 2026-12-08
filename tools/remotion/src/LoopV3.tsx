import React from "react";
import {AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig} from "remotion";
import {C, FONT_BODY, FONT_HEAD} from "./theme";
import {safeX} from "./stillsafe";

/**
 * VARIANT 3 - THE ORBIT.
 *
 * A job in orbit around the goal. It circles, and every lap it comes back
 * BETTER: the progress arc round the core fills, the trail brightens, the orbit
 * tightens. When the arc completes it slingshots out along a tangent and the
 * scene is over.
 *
 * This is the most cinematic of the three - depth from a tilted plane, a comet
 * trail built from decaying samples, and a starfield that parallaxes. It sells
 * "it keeps going until it is right" as a physical fact rather than a caption.
 */
export type LoopVProps = {beats: {ring: number; goal: number; work: number; verify: number; exit: number}};

const W = 3840, H = 2160, SAFE_X = safeX(2560);
const CX = 1230, CY = 1050;
const TILT = 0.40;
const ease = (x: number) => (x < 0.5 ? 4 * x ** 3 : 1 - Math.pow(-2 * x + 2, 3) / 2);

// deterministic starfield
const STARS = Array.from({length: 90}).map((_, i) => ({
  x: ((i * 2654435761) % 2400) + 120,
  y: ((i * 40503) % 1900) + 130,
  r: 1.5 + ((i * 7919) % 30) / 12,
  o: 0.10 + ((i * 104729) % 40) / 130,
}));

export const LoopV3: React.FC<LoopVProps> = ({beats}) => {
  const frame = useCurrentFrame();
  const {fps, durationInFrames} = useVideoConfig();
  const t = frame / fps;
  const at = (b: number, d = 0.5) =>
    ease(interpolate(t, [b, b + d], [0, 1], {extrapolateLeft: "clamp", extrapolateRight: "clamp"}));

  const born = at(beats.ring, 0.8);
  const LAPS = 3;
  const T0 = beats.goal, TEND = beats.exit;
  const run = interpolate(t, [T0, TEND], [0, 1], {extrapolateLeft: "clamp", extrapolateRight: "clamp"});
  const laps = run * LAPS;                       // how many laps completed
  const leaving = t > TEND;
  const escape = ease(interpolate(t, [TEND, TEND + 1.1], [0, 1],
    {extrapolateLeft: "clamp", extrapolateRight: "clamp"}));

  // orbit tightens each lap: it converges on the answer
  const rAt = (l: number) => 690 - Math.min(l, LAPS) * 62;
  const pos = (l: number) => {
    const a = -90 + l * 360;
    const r = rAt(l);
    return [CX + r * Math.cos((a * Math.PI) / 180), CY + r * TILT * Math.sin((a * Math.PI) / 180)];
  };
  let [jx, jy] = pos(laps);
  if (leaving) {
    const [ex, ey] = pos(LAPS);
    jx = ex + escape * 1500;
    jy = ey - escape * 520;
  }

  // comet trail: decaying samples behind the token
  const trail = Array.from({length: 26}).map((_, i) => {
    const back = (i + 1) * 0.018;
    const [x, y] = pos(Math.max(0, laps - back * LAPS * 1.6));
    return {x, y, o: (1 - i / 26) * 0.5};
  });

  const progress = Math.min(1, run);

  return (
    <AbsoluteFill>
      <AbsoluteFill style={{background:
        `radial-gradient(95% 80% at 32% 44%, #48211A 0%, #1D0E0C 46%, #060303 82%)`}} />

      <svg viewBox={`0 0 ${W} ${H}`} style={{width: "100%", height: "100%", position: "absolute"}}>
        <defs>
          <filter id="v3g"><feGaussianBlur stdDeviation="26" /></filter>
          <filter id="v3g2"><feGaussianBlur stdDeviation="9" /></filter>
          <radialGradient id="v3core">
            <stop offset="0%" stopColor="#FFEDE6" />
            <stop offset="38%" stopColor="#FF7A55" />
            <stop offset="100%" stopColor={C.accentDeep} />
          </radialGradient>
        </defs>

        {STARS.map((s, i) => (
          <circle key={i} cx={s.x + Math.sin(t * 0.3 + i) * 4} cy={s.y} r={s.r}
                  fill="#FFD9CE" opacity={s.o * born} />
        ))}

        {/* orbit guides, one per lap, tightening */}
        {[0, 1, 2, 3].map((l) => (
          <ellipse key={l} cx={CX} cy={CY} rx={rAt(l)} ry={rAt(l) * TILT}
                   fill="none" stroke="rgba(255,255,255,.09)" strokeWidth={2}
                   opacity={born * (l <= laps + 0.4 ? 1 : 0.35)} />
        ))}

        {/* the core: the GOAL */}
        <circle cx={CX} cy={CY} r={300 * born} fill="url(#v3core)" opacity={0.16} filter="url(#v3g)" />
        <circle cx={CX} cy={CY} r={96 * born} fill="url(#v3core)" />
        {/* progress arc round the core - how close the job is to done */}
        <circle cx={CX} cy={CY} r={150} fill="none" stroke="rgba(255,255,255,.14)" strokeWidth={9}
                opacity={born} />
        <circle cx={CX} cy={CY} r={150} fill="none" stroke="#7CFFB2" strokeWidth={11}
                strokeLinecap="round" strokeDasharray={2 * Math.PI * 150}
                strokeDashoffset={2 * Math.PI * 150 * (1 - progress)}
                transform={`rotate(-90 ${CX} ${CY})`} filter="url(#v3g2)" />

        {/* trail then token */}
        {trail.map((p, i) => (
          <circle key={i} cx={p.x} cy={p.y} r={26 - i * 0.7} fill="#FF9A78" opacity={p.o * born} />
        ))}
        {born > 0.2 && (
          <g>
            <circle cx={jx} cy={jy} r={90} fill={C.accentLit} opacity={0.34} filter="url(#v3g)" />
            <circle cx={jx} cy={jy} r={26} fill="#FFF3EF" />
          </g>
        )}
      </svg>

      {/* type: a single line, and a lap counter that ticks */}
      <div style={{position: "absolute", left: 250, top: 300, opacity: at(beats.ring, 0.6)}}>
        <div style={{fontFamily: FONT_BODY, fontSize: 34, fontWeight: 700, letterSpacing: ".3em",
                     textTransform: "uppercase", color: C.accentLit}}>It comes back better every pass</div>
      </div>
      <div style={{position: "absolute", left: CX - 200, top: CY + 300, width: 400,
                   textAlign: "center", opacity: born}}>
        <div style={{fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 82, color: C.paper,
                     textShadow: "0 6px 40px rgba(0,0,0,.8)"}}>
          {leaving ? "DONE" : `PASS ${Math.min(LAPS, Math.floor(laps) + 1)}`}
        </div>
      </div>
    </AbsoluteFill>
  );
};
