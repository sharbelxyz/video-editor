import React from "react";
import {AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig} from "remotion";
import {C, FONT_BODY, FONT_HEAD} from "./theme";
import {safeX} from "./stillsafe";

/**
 * VARIANT 2 - THE LINE.
 *
 * The argument as a production line: one job token enters, passes GOAL, is
 * worked, is scanned by VERIFY, FAILS, is kicked back around a return rail,
 * comes through again, passes, and exits.
 *
 * The point is that nothing here is a label with a box around it. The meaning
 * is carried by an object MOVING through a mechanism - you can read the whole
 * idea with the sound off and the type covered up. Text is three small station
 * plates and nothing else.
 */
export type LoopVProps = {beats: {ring: number; goal: number; work: number; verify: number; exit: number}};

const W = 3840, H = 2160, SAFE_X = safeX(2560);
const TRACK_Y = 1080;
const X0 = 260, X1 = 2380;
const STATIONS = [
  {x: 620, label: "GOAL", sub: "what done means"},
  {x: 1320, label: "WORK", sub: "the execution skill"},
  {x: 2020, label: "VERIFY", sub: "tests, rubric, checks"},
];

const ease = (x: number) => (x < 0.5 ? 4 * x ** 3 : 1 - Math.pow(-2 * x + 2, 3) / 2);

export const LoopV2: React.FC<LoopVProps> = ({beats}) => {
  const frame = useCurrentFrame();
  const {fps, durationInFrames} = useVideoConfig();
  const t = frame / fps;
  const at = (b: number, d = 0.5) =>
    ease(interpolate(t, [b, b + d], [0, 1], {extrapolateLeft: "clamp", extrapolateRight: "clamp"}));

  const build = at(beats.ring, 0.9);

  // The job's journey, in seconds from beats.goal:
  //   pass 1: X0 -> VERIFY (fails)  -> return rail -> back to WORK entry
  //   pass 2: -> VERIFY (passes)    -> exits right
  const T0 = beats.goal;
  const legs = [
    {a: T0,        b: T0 + 1.9, from: X0,   to: STATIONS[2].x, y: TRACK_Y, kind: "fwd"},
    {a: T0 + 1.9,  b: T0 + 3.1, from: STATIONS[2].x, to: STATIONS[1].x - 120, y: 0, kind: "return"},
    {a: T0 + 3.1,  b: T0 + 5.0, from: STATIONS[1].x - 120, to: STATIONS[2].x, y: TRACK_Y, kind: "fwd"},
    {a: T0 + 5.4,  b: T0 + 6.6, from: STATIONS[2].x, to: X1 + 120, y: TRACK_Y, kind: "fwd"},
  ];
  let jx = X0, jy = TRACK_Y, onReturn = false, visible = t >= T0 - 0.1;
  for (const L of legs) {
    if (t >= L.a) {
      const p = ease(interpolate(t, [L.a, L.b], [0, 1], {extrapolateLeft: "clamp", extrapolateRight: "clamp"}));
      jx = L.from + (L.to - L.from) * p;
      if (L.kind === "return") {
        onReturn = true;
        // arc up and over the line
        jy = TRACK_Y - Math.sin(p * Math.PI) * 300;
      } else { onReturn = false; jy = TRACK_Y; }
    }
  }
  const failed = t >= T0 + 1.85 && t < T0 + 3.2;
  const passed = t >= T0 + 5.3;

  // scanner sweep at VERIFY, twice
  const sweep = (b: number) => interpolate(t, [b, b + 0.55], [0, 1],
    {extrapolateLeft: "clamp", extrapolateRight: "clamp"});
  const sweep1 = sweep(T0 + 1.55), sweep2 = sweep(T0 + 4.75);
  const activeSweep = t < T0 + 3 ? sweep1 : sweep2;
  const sweeping = (activeSweep > 0 && activeSweep < 1);

  return (
    <AbsoluteFill>
      <AbsoluteFill style={{background:
        `radial-gradient(120% 95% at 40% 46%, #3A1A14 0%, #1B0C0A 44%, #080404 80%)`}} />

      <svg viewBox={`0 0 ${W} ${H}`} style={{width: "100%", height: "100%", position: "absolute"}}>
        <defs>
          <filter id="v2glow"><feGaussianBlur stdDeviation="18" /></filter>
          <linearGradient id="v2rail" x1="0" x2="1">
            <stop offset="0%" stopColor="#7A2A20" /><stop offset="50%" stopColor={C.accentLit} />
            <stop offset="100%" stopColor="#7A2A20" />
          </linearGradient>
        </defs>

        {/* the main rail, drawing in */}
        <line x1={X0} y1={TRACK_Y} x2={X0 + (X1 - X0) * build} y2={TRACK_Y}
              stroke="url(#v2rail)" strokeWidth={10} strokeLinecap="round" />
        {/* sleepers, so it reads as a track not a line */}
        {Array.from({length: 34}).map((_, i) => {
          const x = X0 + ((X1 - X0) / 33) * i;
          if (x > X0 + (X1 - X0) * build) return null;
          return <line key={i} x1={x} y1={TRACK_Y - 22} x2={x} y2={TRACK_Y + 22}
                       stroke="rgba(255,255,255,.14)" strokeWidth={4} />;
        })}

        {/* the RETURN rail: the thing that makes it a loop */}
        <path d={`M ${STATIONS[2].x} ${TRACK_Y - 40} C ${STATIONS[2].x} ${TRACK_Y - 420},
                  ${STATIONS[1].x - 120} ${TRACK_Y - 420}, ${STATIONS[1].x - 120} ${TRACK_Y - 40}`}
              fill="none" stroke={onReturn ? C.accentLit : "rgba(255,255,255,.20)"}
              strokeWidth={onReturn ? 9 : 5} strokeDasharray="18 16"
              opacity={at(beats.work, 0.6)} />
        <text x={(STATIONS[1].x + STATIONS[2].x) / 2 - 60} y={TRACK_Y - 440}
              textAnchor="middle" opacity={at(beats.work, 0.6) * (onReturn ? 1 : 0.55)}
              style={{fontFamily: FONT_BODY, fontSize: 34, fontWeight: 700,
                      letterSpacing: ".2em", fill: onReturn ? C.accentLit : "rgba(255,255,255,.5)"}}>
          FAIL &#8594; TRY AGAIN
        </text>

        {/* stations as gates on the rail */}
        {STATIONS.map((s, i) => {
          const p = at([beats.goal, beats.work, beats.verify][i], 0.45);
          if (p < 0.01) return null;
          const hot = Math.abs(jx - s.x) < 90 && !onReturn;
          return (
            <g key={s.label} opacity={p}>
              <line x1={s.x} y1={TRACK_Y - 130 * p} x2={s.x} y2={TRACK_Y + 130 * p}
                    stroke={hot ? "#FFD9CE" : C.accentLit} strokeWidth={hot ? 12 : 7}
                    strokeLinecap="round" filter={hot ? "url(#v2glow)" : undefined} />
              <line x1={s.x} y1={TRACK_Y - 130 * p} x2={s.x} y2={TRACK_Y + 130 * p}
                    stroke={hot ? "#FFF3EF" : C.accentLit} strokeWidth={hot ? 5 : 3}
                    strokeLinecap="round" />
            </g>
          );
        })}

        {/* VERIFY's scanner beam */}
        {sweeping && (
          <rect x={STATIONS[2].x - 150 + 300 * activeSweep} y={TRACK_Y - 190} width={7} height={380}
                fill="#BFE9FF" opacity={0.9} filter="url(#v2glow)" />
        )}

        {/* the job token */}
        {visible && (
          <g transform={`translate(${jx} ${jy})`}>
            <circle r={78} fill={failed ? "#FF5A3C" : passed ? "#7CFFB2" : C.accentLit}
                    opacity={0.28} filter="url(#v2glow)" />
            <rect x={-34} y={-34} width={68} height={68}
                  fill={failed ? "#FF5A3C" : passed ? "#7CFFB2" : "#FFD9CE"}
                  transform={`rotate(${(t * 90) % 360})`} />
          </g>
        )}

        {/* exit marker */}
        <g opacity={at(beats.exit, 0.5)}>
          <line x1={X1 + 30} y1={TRACK_Y - 150} x2={X1 + 30} y2={TRACK_Y + 150}
                stroke="#7CFFB2" strokeWidth={9} strokeLinecap="round" />
        </g>
      </svg>

      {/* the only type in the scene: three small plates and one exit label */}
      {STATIONS.map((s, i) => {
        const p = at([beats.goal, beats.work, beats.verify][i], 0.45);
        if (p < 0.01) return null;
        return (
          <div key={s.label} style={{
            position: "absolute", left: s.x - 240, top: TRACK_Y + 190, width: 480,
            textAlign: "center", opacity: p,
          }}>
            <div style={{fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 64, color: C.paper,
                         textShadow: "0 4px 26px rgba(0,0,0,.8)"}}>{s.label}</div>
            <div style={{fontFamily: FONT_BODY, fontSize: 26, letterSpacing: ".16em",
                         textTransform: "uppercase", color: "rgba(255,255,255,.6)", marginTop: 6}}>{s.sub}</div>
          </div>
        );
      })}
      <div style={{position: "absolute", left: X1 - 130, top: TRACK_Y - 300,
                   opacity: at(beats.exit, 0.5)}}>
        <div style={{fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 60, color: "#7CFFB2",
                     textShadow: "0 0 40px rgba(124,255,178,.5)"}}>DONE</div>
      </div>
      <div style={{position: "absolute", left: 260, top: 300,
                   fontFamily: FONT_BODY, fontSize: 34, fontWeight: 700, letterSpacing: ".3em",
                   textTransform: "uppercase", color: C.accentLit, opacity: at(beats.ring, 0.6)}}>
        One prompt. It runs until it is done.
      </div>
    </AbsoluteFill>
  );
};
