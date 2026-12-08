/**
 * The two-column argument from the presenter's prep deck, as one component.
 *
 * The deck has three slides in this exact shape and the user asked for two of them
 * animated: "Many right answers, or exactly one" (4:26) and "A rule, or a wall"
 * (9:54). Same skeleton, different content, so it is one component with props
 * rather than two near-identical files.
 *
 * The left column arrives first and the right one lands on the word that turns
 * the argument, which is why both sides take their own beat. The right side is
 * the one the presenter is arguing FOR, so it is the one that gets the brand red.
 *
 * `art` picks the small diagram between tag and line:
 *   "paths" - many routes to one end, versus a single route
 *   "wall"  - a sentence you may ignore, versus a door that is not there
 */
import React from "react";
import {AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig} from "remotion";
import {Bg, Grain} from "./Bg";
import {C, FONT_BODY, FONT_HEAD} from "./theme";
import {safeX} from "./stillsafe";

export type DeckSplitProps = {
  kicker: string;
  head: string;
  left: {tag: string; line: string};
  right: {tag: string; line: string};
  footer?: string;
  art: "paths" | "wall";
  /** [left, right] seconds into the slot */
  beats?: number[];
};

const SAFE_X = safeX(2784);
const ease = (x: number) => (x < 0.5 ? 4 * x ** 3 : 1 - Math.pow(-2 * x + 2, 3) / 2);

const Paths: React.FC<{p: number; single: boolean}> = ({p, single}) => {
  const routes = single
    ? ["M20 100 C 150 100, 260 100, 400 100"]
    : ["M20 100 C 150 20,  260 20,  400 100",
       "M20 100 C 150 100, 260 100, 400 100",
       "M20 100 C 150 180, 260 180, 400 100"];
  return (
    <svg width={620} height={280} viewBox="0 0 440 200">
      {routes.map((d, i) => {
        const g = ease(interpolate(p, [i * 0.12, i * 0.12 + 0.55], [0, 1],
          {extrapolateLeft: "clamp", extrapolateRight: "clamp"}));
        return (
          <path key={i} d={d} fill="none"
                stroke={single ? C.accentLit : "rgba(250,250,250,.72)"}
                strokeWidth={single ? 12 : 7} strokeLinecap="round"
                strokeDasharray={430} strokeDashoffset={430 - 430 * g} />
        );
      })}
      <circle cx={20} cy={100} r={13} fill={C.paper} opacity={p > 0.05 ? 1 : 0} />
      <circle cx={400} cy={100} r={16} fill={single ? C.accent : "rgba(250,250,250,.72)"}
              opacity={p > 0.6 ? 1 : 0} />
    </svg>
  );
};

const Wall: React.FC<{p: number; solid: boolean}> = ({p, solid}) => {
  const g = ease(interpolate(p, [0, 0.7], [0, 1], {extrapolateLeft: "clamp", extrapolateRight: "clamp"}));
  return (
    <svg width={620} height={280} viewBox="0 0 440 200">
      {/* the agent, moving right */}
      <circle cx={40 + (solid ? 130 : 300) * g} cy={100} r={22}
              fill={C.paper} opacity={p > 0.05 ? 1 : 0} />
      {solid ? (
        // a wall: bricks, and it stops the circle dead
        [0, 1, 2, 3].map((r) => (
          <g key={r}>
            {[0, 1].map((c) => (
              <rect key={c} x={230 + c * 96 - (r % 2) * 48} y={26 + r * 38}
                    width={92} height={34} rx={3} fill={C.accent}
                    opacity={ease(interpolate(p, [0.15 + r * 0.08, 0.5 + r * 0.08], [0, 1],
                      {extrapolateLeft: "clamp", extrapolateRight: "clamp"}))} />
            ))}
          </g>
        ))
      ) : (
        // a rule: a dashed line the circle passes straight through
        <line x1={300} y1={18} x2={300} y2={182}
              stroke="rgba(250,250,250,.5)" strokeWidth={6} strokeDasharray="16 16"
              opacity={p > 0.15 ? 1 : 0} />
      )}
    </svg>
  );
};

export const DeckSplit: React.FC<DeckSplitProps> = ({
  kicker, head, left, right, footer, art, beats,
}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const t = frame / fps;
  const B = beats && beats.length >= 2 ? beats : [0.6, 3.2];
  const hd = spring({frame, fps, config: {damping: 20, mass: 0.8, stiffness: 130}});

  const COL_W = 1140, GAP = 130;
  const LEFT = (SAFE_X - (COL_W * 2 + GAP)) / 2;
  const TOP = 700;

  const col = (side: "l" | "r") => {
    const i = side === "l" ? 0 : 1;
    const d = side === "l" ? left : right;
    const p = spring({frame: frame - Math.round(B[i] * fps), fps,
                      config: {damping: 17, mass: 0.9, stiffness: 150}});
    if (p < 0.01) return null;
    const prog = interpolate(t, [B[i], B[i] + 1.5], [0, 1],
      {extrapolateLeft: "clamp", extrapolateRight: "clamp"});
    const hot = side === "r";
    return (
      <div style={{
        position: "absolute", left: LEFT + i * (COL_W + GAP), top: TOP,
        width: COL_W, minHeight: 1000,
        background: hot ? "rgba(22,8,8,.92)" : "rgba(8,6,6,.84)",
        border: `4px solid ${hot ? C.accent : "rgba(250,250,250,.2)"}`,
        boxShadow: hot ? `0 0 100px ${C.accent}3a` : "none",
        padding: "60px 60px", boxSizing: "border-box",
        opacity: Math.min(1, p * 1.4),
        transform: `translateY(${((1 - Math.min(1, p)) * 44).toFixed(1)}px)`,
      }}>
        <div style={{fontFamily: FONT_BODY, fontSize: 38, fontWeight: 800,
                     letterSpacing: ".26em", paddingLeft: ".26em",
                     color: hot ? C.accentLit : C.mute}}>{d.tag}</div>
        <div style={{margin: "34px 0 26px"}}>
          {art === "paths"
            ? <Paths p={prog} single={hot} />
            : <Wall p={prog} solid={hot} />}
        </div>
        <div style={{fontFamily: FONT_HEAD, fontSize: 66, fontWeight: 900,
                     lineHeight: 1.18, color: C.paper}}>{d.line}</div>
      </div>
    );
  };

  return (
    <AbsoluteFill>
      <Bg />
      <div style={{position: "absolute", top: 300, left: 0, width: SAFE_X,
                   textAlign: "center", opacity: hd,
                   transform: `translateY(${(1 - hd) * -22}px)`}}>
        <div style={{fontFamily: FONT_BODY, fontSize: 40, fontWeight: 800,
                     color: C.accentLit, letterSpacing: ".3em", paddingLeft: ".3em"}}>
          {kicker}
        </div>
        <div style={{fontFamily: FONT_HEAD, fontSize: 108, fontWeight: 900,
                     color: C.paper, marginTop: 20}}>{head}</div>
      </div>
      {col("l")}
      {col("r")}
      {footer && (
        <div style={{position: "absolute", top: 1830, left: 0, width: SAFE_X,
                     textAlign: "center", fontFamily: FONT_BODY, fontSize: 40,
                     fontWeight: 600, color: C.mute,
                     opacity: t > B[1] + 1.2 ? 1 : 0}}>{footer}</div>
      )}
      <Grain />
    </AbsoluteFill>
  );
};
