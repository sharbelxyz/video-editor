// 0:15 - "I installed more skills, added more tools, gave it more memory. And
// every single time my agent got slower, heavier, and I trusted it less."
//
// The presenter says SLOWER and HEAVIER. So the object is a flywheel, and the three things
// the presenter installs are mass dropped onto it. It is spinning before the first word and
// still spinning at the end - barely - so the whole shot is motion rather than
// three entrances and a wait, which is what the rejected version was.
//
// ONE QUANTITY: `ang`, the wheel's angle. Its rate comes from finite difference,
// exactly as TheGrind takes the comet's, and everything else is derived:
//     spoke smear      = f(rate)     the wheel blurs when it is fast
//     rim heat / glow  = f(rate)     it cools as it dies
//     wobble           = f(load)     mass off-centre makes it lurch
//     label legibility = f(rate)     you can only read it once it slows
// Nothing is tuned on its own, so nothing can drift out of step.
//
// Each load lands ON the presenter's word with a real impact: the wheel jolts, the rate
// steps down, and the recoil is a damped oscillation rather than a snap.
// Full-frame scene - it replaces the picture, so it draws its own field and
// keeps clear of the camera bubble at x >= 2784. The root never fades (109).
import React from "react";
import {AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig} from "remotion";
import {C, FONT_BODY, FONT_HEAD} from "./theme";
import {Bg, Grain} from "./Bg";
import {safeX} from "./stillsafe";

export type FlywheelProps = {
  adds: string[];
  costs: string[];
  /** seconds at which each load lands - rebeat measures these */
  beats?: number[];
};

const SAFE_X = safeX(2784);
const CX = 1180, CY = 1180, R = 560;
const SPOKES = 9;
const easeOut = (x: number) => 1 - Math.pow(1 - x, 3);
const easeIO = (x: number) => (x < 0.5 ? 4 * x ** 3 : 1 - Math.pow(-2 * x + 2, 3) / 2);
const at = (a: number, rad: number) => {
  const th = ((a - 90) * Math.PI) / 180;
  return [CX + rad * Math.cos(th), CY + rad * Math.sin(th)] as const;
};

export const Flywheel: React.FC<FlywheelProps> = ({adds, costs, beats}) => {
  const frame = useCurrentFrame();
  const {fps, durationInFrames} = useVideoConfig();
  const t = frame / fps;
  const DUR = durationInFrames / fps;
  // A LEAD-IN, held inside the component on purpose. The measured beats put the
  // first load at 0.0s - the presenter says "I installed more skills" on the very first
  // frame - so the wheel would arrive already dragged down and the shot would
  // never show it healthy. Moving the CUE earlier did not help: the phrase
  // before it ends exactly where this one starts, so it resolved to the same
  // frame and place capped the span anyway. So the wheel spins free for LEAD
  // seconds and the loads land LEAD later, which is also how the shot reads
  // against the presenter's voice: the picture is already running when the presenter starts the list.
  const LEAD = 1.15;
  const B = (beats && beats.length >= 3 ? beats : [0.9, 3.0, 5.1]).map((b) => b + LEAD);

  // ── THE ONE QUANTITY ───────────────────────────────────────────────
  // Free spin decays; each load knocks the rate down a step. Integrated in
  // closed form per segment so the angle is continuous across every impact.
  const RATE0 = 620;                       // deg/s before anything is added
  const KEEP = 0.42;                       // fraction of speed surviving a load
  const DECAY = 0.055;                     // gentle friction between loads
  const rateAt = (x: number) => {
    let r = RATE0, last = 0;
    for (let i = 0; i < B.length; i++) {
      if (x < B[i]) break;
      r = r * Math.exp(-DECAY * (B[i] - last)) * KEEP;
      last = B[i];
    }
    return Math.max(26, r * Math.exp(-DECAY * (x - last)));
  };
  const angAt = (x: number) => {
    // integrate rate over 240 steps: exact enough, and monotonic by construction
    const N = 240, h = x / N;
    let a = 0;
    for (let i = 0; i < N; i++) a += rateAt(i * h + h / 2) * h;
    return a;
  };
  const ang = angAt(t);
  // RATE COMES FROM rateAt DIRECTLY, never from differencing angAt. angAt is a
  // 240-step numeric integral, and its quantisation noise is larger than the
  // frame-to-frame change - differencing it made the throughput readout climb
  // back up (39% -> 5% -> 1% -> 14%), which is nonsense for a decaying wheel.
  // TheGrind can difference its angle because that angle is closed-form; this
  // one is not, so take the quantity that IS.
  const rate = rateAt(t);

  const fast = Math.min(1, rate / RATE0);            // 1 fresh, ~0 stalled
  const smear = Math.min(0.92, fast * 0.9);          // spokes blur when quick
  const heat = fast;                                  // rim glows when quick
  const landedFrac = B.filter((b) => t >= b).length / adds.length;
  const legible = easeOut(Math.min(1, landedFrac * (1 - fast) * 1.6));
  const load = B.filter((b) => t >= b).length / adds.length;

  // impact recoil: a damped oscillation off the most recent beat
  const lastB = B.filter((b) => t >= b).pop();
  const since = lastB === undefined ? 99 : t - lastB;
  const jolt = since < 1.2 ? Math.exp(-since * 6.5) * Math.sin(since * 34) : 0;
  const wobble = jolt * (3 + load * 5);

  const push = interpolate(t, [0, 2.0, DUR - 1.4, DUR],
    [1.06, 1.0, 1.0, 1.03], {extrapolateLeft: "clamp", extrapolateRight: "clamp"});
  const intro = easeOut(interpolate(t, [0, 0.55], [0, 1],
    {extrapolateLeft: "clamp", extrapolateRight: "clamp"}));

  return (
    <AbsoluteFill>
      <Bg />

      <div style={{position: "absolute", left: 190, top: 210, opacity: intro}}>
        <div style={{fontFamily: FONT_BODY, fontSize: 34, fontWeight: 800,
                     letterSpacing: ".26em", textTransform: "uppercase",
                     color: C.accentLit}}>What everyone does</div>
        <div style={{fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 118,
                     color: C.paper, letterSpacing: -2, marginTop: 12}}>
          MORE OF EVERYTHING
        </div>
      </div>

      <div style={{position: "absolute", inset: 0, opacity: intro,
                   transform: `scale(${push.toFixed(4)}) translate(${(wobble * 1.4).toFixed(2)}px, ${(wobble).toFixed(2)}px)`,
                   transformOrigin: `${CX}px ${CY}px`}}>
        <svg width={SAFE_X} height={2160} viewBox={`0 0 ${SAFE_X} 2160`}>
          <defs>
            <filter id="fwGlow" x="-60%" y="-60%" width="220%" height="220%">
              <feGaussianBlur stdDeviation={10 + heat * 30} result="b" />
              <feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge>
            </filter>
            <filter id="fwSmear" x="-30%" y="-30%" width="160%" height="160%">
              <feGaussianBlur stdDeviation={smear * 16} />
            </filter>
            <radialGradient id="fwHub">
              <stop offset="0%" stopColor={C.accentLit} stopOpacity={0.9} />
              <stop offset="100%" stopColor={C.accentDeep} stopOpacity={0.15} />
            </radialGradient>
          </defs>

          {/* the wheel: spokes carry the rotation, and they smear when it is fast */}
          <g filter="url(#fwSmear)">
            {Array.from({length: SPOKES}).map((_, i) => {
              const a = ang + (360 / SPOKES) * i;
              const [x1, y1] = at(a, 120);
              const [x2, y2] = at(a, R - 26);
              return (
                <line key={i} x1={x1} y1={y1} x2={x2} y2={y2}
                      stroke="rgba(250,250,250,.55)" strokeWidth={14}
                      strokeLinecap="round" />
              );
            })}
          </g>

          {/* the rim, hot while it still has speed */}
          <circle cx={CX} cy={CY} r={R} fill="none"
                  stroke={C.accent} strokeWidth={26 + load * 16}
                  opacity={0.35 + heat * 0.6} filter="url(#fwGlow)" />
          <circle cx={CX} cy={CY} r={R} fill="none"
                  stroke="rgba(250,250,250,.30)" strokeWidth={4} />
          <circle cx={CX} cy={CY} r={132} fill="url(#fwHub)" />

          {/* the mass. Each load rides the rim, so you can see what is dragging it */}
          {adds.map((_, i) => {
            if (t < B[i]) return null;
            const drop = easeIO(Math.min(1, (t - B[i]) / 0.34));
            const a = ang + i * (360 / adds.length);
            const [mx, my] = at(a, R);
            return (
              <g key={i}>
                <circle cx={mx} cy={my} r={54 * drop} fill={C.accentLit}
                        filter="url(#fwGlow)" />
                <circle cx={mx} cy={my} r={54 * drop} fill="none"
                        stroke={C.paper} strokeWidth={5} opacity={0.8} />
              </g>
            );
          })}
        </svg>
      </div>

      {/* what the presenter is adding, stacking as it lands */}
      {adds.map((a, i) => {
        if (t < B[i] - 0.12) return null;
        const p = easeOut(Math.min(1, (t - (B[i] - 0.12)) / 0.42));
        return (
          <div key={i} style={{
            position: "absolute", left: 1900, top: 620 + i * 132,
            fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 68, color: C.paper,
            opacity: p, transform: `translateX(${((1 - p) * 40).toFixed(1)}px)`,
          }}>
            <span style={{color: C.accentLit, fontSize: 40, marginRight: 18}}>+</span>{a}
          </div>
        );
      })}

      {/* and what it cost - only readable once the wheel has actually slowed */}
      <div style={{position: "absolute", left: 1900, top: 1140, opacity: legible}}>
        <div style={{fontFamily: FONT_BODY, fontSize: 32, fontWeight: 800,
                     letterSpacing: ".26em", color: C.mute, marginBottom: 26}}>
          EVERY SINGLE TIME
        </div>
        {costs.map((c, i) => (
          <div key={i} style={{fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 76,
                               color: C.accentLit, lineHeight: 1.24,
                               opacity: easeOut(Math.min(1, legible * 1.6 - i * 0.22))}}>
            {c}
          </div>
        ))}
      </div>

      {/* the speed itself, as a readout that visibly dies */}
      <div style={{position: "absolute", left: 190, top: 1830, opacity: intro}}>
        <div style={{fontFamily: FONT_BODY, fontSize: 30, fontWeight: 800,
                     letterSpacing: ".2em", color: C.mute}}>THROUGHPUT</div>
        <div style={{fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 92,
                     color: fast < 0.3 ? C.accentLit : C.paper, lineHeight: 1}}>
          {Math.round((rate / RATE0) * 100)}%
        </div>
      </div>

      <Grain />
    </AbsoluteFill>
  );
};
