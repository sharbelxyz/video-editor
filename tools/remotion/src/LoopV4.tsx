import React from "react";
import {AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig} from "remotion";
import {C, FONT_BODY, FONT_HEAD} from "./theme";

/**
 * VARIANT 4 - THE CIRCUIT.
 *
 * The video's actual argument, shown as two circuits side by side.
 *
 * LEFT: a prompt. A single pulse fires down a wire, hits a dead end, and dies.
 * It fires again. And again. Nothing accumulates - that is the manual trap.
 *
 * RIGHT: a loop. The same pulse enters a CLOSED circuit and keeps going,
 * lighting each node as it passes, gaining brightness each lap, until a switch
 * throws and it exits.
 *
 * The comparison IS the animation: the eye sees one wire that keeps dying and
 * one that keeps running, with no sentence explaining it.
 */
export type LoopVProps = {beats: {ring: number; goal: number; work: number; verify: number; exit: number}};

const W = 3840, H = 2160;
const ease = (x: number) => (x < 0.5 ? 4 * x ** 3 : 1 - Math.pow(-2 * x + 2, 3) / 2);

// LEFT: a straight dead-end wire
const LX0 = 300, LX1 = 1000, LY = 1080;
// RIGHT: a closed rounded-rect circuit (no rounded corners in the brand, so it
// is a hard rectangle with mitred turns)
const RX0 = 1420, RX1 = 2380, RY0 = 700, RY1 = 1460;
const PERIM = 2 * (RX1 - RX0) + 2 * (RY1 - RY0);

/** point at distance d along the rectangle circuit, starting top-left going right */
function onRect(d: number): [number, number] {
  const wgt = RX1 - RX0, hgt = RY1 - RY0;
  let x = d % PERIM;
  if (x < wgt) return [RX0 + x, RY0];
  x -= wgt;
  if (x < hgt) return [RX1, RY0 + x];
  x -= hgt;
  if (x < wgt) return [RX1 - x, RY1];
  x -= wgt;
  return [RX0, RY1 - x];
}

const NODES = [
  {d: (RX1 - RX0) * 0.5, label: "GOAL"},
  {d: (RX1 - RX0) + (RY1 - RY0) * 0.5, label: "WORK"},
  {d: (RX1 - RX0) * 1.5 + (RY1 - RY0), label: "VERIFY"},
];

export const LoopV4: React.FC<LoopVProps> = ({beats}) => {
  const frame = useCurrentFrame();
  const {fps, durationInFrames} = useVideoConfig();
  const t = frame / fps;
  const at = (b: number, d = 0.5) =>
    ease(interpolate(t, [b, b + d], [0, 1], {extrapolateLeft: "clamp", extrapolateRight: "clamp"}));

  const born = at(beats.ring, 0.8);
  const rightOn = at(beats.goal, 0.7);

  // LEFT: a pulse every 1.25s that dies at the end of the wire
  const period = 1.25;
  const ph = ((t - beats.ring) % period) / period;
  const lx = LX0 + (LX1 - LX0) * Math.min(1, ph * 1.35);
  const dying = ph > 0.74;
  const lAlpha = dying ? Math.max(0, 1 - (ph - 0.74) / 0.26) : 1;

  // RIGHT: current runs the circuit, ~1 lap per 2.6s, then exits
  const lapT = 2.6;
  const started = Math.max(0, t - beats.goal);
  const dist = (started / lapT) * PERIM;
  const laps = started / lapT;
  const exiting = t > beats.exit;
  const esc = ease(interpolate(t, [beats.exit, beats.exit + 0.9], [0, 1],
    {extrapolateLeft: "clamp", extrapolateRight: "clamp"}));
  let [rx, ry] = onRect(dist);
  if (exiting) { rx = RX1 + esc * 900; ry = RY1 - (RY1 - RY0) / 2; }

  const glow = Math.min(1, 0.45 + laps * 0.28);

  return (
    <AbsoluteFill>
      <AbsoluteFill style={{background:
        `radial-gradient(110% 90% at 46% 46%, #34191A 0%, #170A0B 46%, #060303 82%)`}} />

      <svg viewBox={`0 0 ${W} ${H}`} style={{width: "100%", height: "100%", position: "absolute"}}>
        <defs>
          <filter id="v4g"><feGaussianBlur stdDeviation="20" /></filter>
          <filter id="v4g2"><feGaussianBlur stdDeviation="7" /></filter>
        </defs>

        {/* ---- LEFT: the prompt that dies ---- */}
        <line x1={LX0} y1={LY} x2={LX0 + (LX1 - LX0) * born} y2={LY}
              stroke="rgba(255,255,255,.20)" strokeWidth={8} strokeLinecap="round" />
        {/* the dead end */}
        <line x1={LX1} y1={LY - 70} x2={LX1} y2={LY + 70}
              stroke="rgba(255,255,255,.30)" strokeWidth={8} opacity={born} />
        <line x1={LX1 - 46} y1={LY - 46} x2={LX1 + 46} y2={LY + 46}
              stroke="#FF5A3C" strokeWidth={9} opacity={born * 0.9} />
        <line x1={LX1 + 46} y1={LY - 46} x2={LX1 - 46} y2={LY + 46}
              stroke="#FF5A3C" strokeWidth={9} opacity={born * 0.9} />
        {born > 0.3 && (
          <g opacity={lAlpha}>
            <circle cx={lx} cy={LY} r={54} fill="#FF9A78" opacity={0.30} filter="url(#v4g)" />
            <circle cx={lx} cy={LY} r={17} fill="#FFE9E2" />
          </g>
        )}

        {/* ---- RIGHT: the loop that keeps running ---- */}
        <rect x={RX0} y={RY0} width={RX1 - RX0} height={RY1 - RY0}
              fill="none" stroke="rgba(255,255,255,.18)" strokeWidth={8}
              strokeDasharray={PERIM} strokeDashoffset={PERIM * (1 - rightOn)} />
        {/* the live current, a bright arc chasing round */}
        <rect x={RX0} y={RY0} width={RX1 - RX0} height={RY1 - RY0}
              fill="none" stroke={C.accentLit} strokeWidth={10} strokeLinecap="round"
              strokeDasharray={`${PERIM * 0.16} ${PERIM}`}
              strokeDashoffset={-(dist % PERIM)}
              opacity={rightOn * glow} filter="url(#v4g2)" />

        {NODES.map((n, i) => {
          const [nx, ny] = onRect(n.d);
          const near = Math.abs(((dist % PERIM) - n.d + PERIM) % PERIM) < 90;
          const p = at([beats.goal, beats.work, beats.verify][i], 0.4);
          return (
            <g key={n.label} opacity={p}>
              <circle cx={nx} cy={ny} r={near ? 46 : 26} fill={near ? "#FFF3EF" : C.accentLit}
                      filter={near ? "url(#v4g2)" : undefined} />
              <circle cx={nx} cy={ny} r={near ? 96 : 0} fill="none" stroke="#FFB4A2"
                      strokeWidth={4} opacity={near ? 0.7 : 0} />
            </g>
          );
        })}

        {/* the exit switch */}
        <g opacity={at(beats.exit - 0.3, 0.4)}>
          <line x1={RX1} y1={(RY0 + RY1) / 2} x2={RX1 + 220} y2={(RY0 + RY1) / 2}
                stroke={exiting ? "#7CFFB2" : "rgba(255,255,255,.25)"} strokeWidth={8}
                strokeLinecap="round" />
        </g>
        {exiting && (
          <g>
            <circle cx={rx} cy={ry} r={64} fill="#7CFFB2" opacity={0.3} filter="url(#v4g)" />
            <circle cx={rx} cy={ry} r={20} fill="#E6FFF1" />
          </g>
        )}
        {!exiting && rightOn > 0.3 && (
          <g>
            <circle cx={rx} cy={ry} r={70} fill={C.accentLit} opacity={0.32} filter="url(#v4g)" />
            <circle cx={rx} cy={ry} r={20} fill="#FFF3EF" />
          </g>
        )}
      </svg>

      {/* two words, one per circuit. Nothing else. */}
      <div style={{position: "absolute", left: LX0 - 20, top: LY + 220, width: 760, opacity: born}}>
        <div style={{fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 76,
                     color: "rgba(255,255,255,.66)"}}>A PROMPT</div>
        <div style={{fontFamily: FONT_BODY, fontSize: 30, letterSpacing: ".18em",
                     textTransform: "uppercase", color: "rgba(255,255,255,.42)", marginTop: 8}}>
          fires once, then stops
        </div>
      </div>
      <div style={{position: "absolute", left: RX0 - 20, top: RY1 + 190, width: 900, opacity: rightOn}}>
        <div style={{fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 88, color: C.paper,
                     textShadow: "0 6px 40px rgba(0,0,0,.8)"}}>A LOOP</div>
        <div style={{fontFamily: FONT_BODY, fontSize: 30, letterSpacing: ".18em",
                     textTransform: "uppercase", color: "#FFB4A2", marginTop: 8}}>
          runs until it is done
        </div>
      </div>
    </AbsoluteFill>
  );
};
