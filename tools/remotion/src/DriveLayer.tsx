/**
 * "Which means this thing is not a competitor to the agent you are already
 *  paying for. It is a layer that can drive it. This is how you can think of
 *  this."
 *
 * The presenter asks for a picture out loud, so the picture has to answer the exact
 * question: where does DeepSeek Harness sit relative to the agent you already
 * pay for? Not beside it. ABOVE it.
 *
 * The mechanism (lessons 172): a task drops into the harness at the top, the
 * harness decides which child can do it, and SPAWNS that child as a process  - 
 * the child wakes, runs, returns one answer, and dies. The one continuous
 * quantity is the TASK'S POSITION on that round trip: descent, run, return.
 * Everything derives from it - which child is lit, how far its run bar has
 * filled, the glow on the return path, and the "one shot" stamp that lands on
 * the child as it closes, because every call is a fresh process that cannot be
 * resumed.
 *
 * Opaque full frame: no root fade (lessons 109), nothing at x >= SAFE_X.
 */
import React from "react";
import {AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig} from "remotion";
import {Bg, Grain, Eyebrow} from "./Bg";
import {C, FONT_BODY, FONT_HEAD} from "./theme";
import {safeX} from "./stillsafe";

export type DriveLayerProps = {
  eyebrow: string;
  layer: string;
  layerNote: string;
  children_: {name: string; tool: string}[];
  /** which child the task is handed to */
  pick?: number;
  verdict: string;
  beats?: number[];
};

const SAFE_X = safeX(2740), LX = 200;
const STAGE_CX = (LX + SAFE_X) / 2;
const ease = (x: number) => (x < 0.5 ? 4 * x ** 3 : 1 - Math.pow(-2 * x + 2, 3) / 2);
const MONO = "ui-monospace, SFMono-Regular, Menlo, monospace";

const LAYER_T = 440, LAYER_H = 290;
const CHILD_T = 1080, CHILD_H = 540;

export const DriveLayer: React.FC<DriveLayerProps> = ({
  eyebrow, layer, layerNote, children_, pick = 0, verdict, beats,
}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const t = frame / fps;
  const at = (i: number, d: number) => (beats && beats[i] !== undefined ? beats[i] : d);

  const head = spring({frame, fps, config: {damping: 22, mass: 0.9, stiffness: 120}});
  const arrive = ease(interpolate(t, [at(0, 0.35), at(0, 0.35) + 0.7], [0, 1],
    {extrapolateLeft: "clamp", extrapolateRight: "clamp"}));

  // THE ONE CONTINUOUS QUANTITY: the task's trip, 0..3.
  //   0..1 descending into the child   1..2 the child running   2..3 returning
  const START = at(1, 1.5);
  const trip = interpolate(t, [START, START + 5.4], [0, 3],
    {extrapolateLeft: "clamp", extrapolateRight: "clamp"});

  const STAGE_W = SAFE_X - LX;
  const GAP = 80;
  const CH_W = Math.floor((STAGE_W - GAP * (children_.length - 1)) / children_.length);
  const chX = (i: number) => LX + i * (CH_W + GAP);
  const targetX = chX(pick) + CH_W / 2;

  const descend = Math.min(1, trip);
  const run = Math.max(0, Math.min(1, trip - 1));
  const back = Math.max(0, Math.min(1, trip - 2));

  // where the task is drawn
  const py = descend < 1
    ? LAYER_T + LAYER_H + (CHILD_T - LAYER_T - LAYER_H) * descend
    : back > 0
      ? CHILD_T - (CHILD_T - LAYER_T - LAYER_H) * back
      : CHILD_T;
  const px = STAGE_CX + (targetX - STAGE_CX) * Math.min(1, descend + back * -1 + (back > 0 ? 1 - back : 0));

  const oneShot = back >= 0.999;
  const verdictOn = ease(interpolate(t, [at(2, START + 5.6), at(2, START + 5.6) + 0.7], [0, 1],
    {extrapolateLeft: "clamp", extrapolateRight: "clamp"}));

  return (
    <AbsoluteFill>
      <Bg />

      <div style={{position: "absolute", left: LX, top: 230}}>
        <Eyebrow on={head}>{eyebrow}</Eyebrow>
      </div>

      {/* the layer, on top */}
      <div style={{
        position: "absolute", left: LX, top: LAYER_T, width: STAGE_W, height: LAYER_H,
        background: "rgba(198,12,12,.16)", border: `4px solid ${C.accent}`,
        boxShadow: `0 0 70px ${C.accent}44, 0 30px 90px rgba(0,0,0,.7)`,
        opacity: arrive,
        transform: `translateY(${((1 - arrive) * -40).toFixed(1)}px)`,
        display: "flex", alignItems: "center", justifyContent: "space-between",
        padding: "0 56px",
      }}>
        <span style={{
          fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 96, letterSpacing: -2,
          color: C.paper, textShadow: "0 5px 28px rgba(0,0,0,.9)",
        }}>{layer}</span>
        <span style={{
          fontFamily: FONT_BODY, fontSize: 38, fontWeight: 800,
          letterSpacing: ".22em", textTransform: "uppercase", color: C.accentLit,
        }}>{layerNote}</span>
      </div>

      {/* the spawn lines */}
      <svg width={3840} height={2160} style={{position: "absolute", left: 0, top: 0}}>
        {children_.map((c, i) => {
          const lit = i === pick ? Math.max(descend, back) : 0;
          const d = `M ${STAGE_CX} ${LAYER_T + LAYER_H} L ${STAGE_CX} ${LAYER_T + LAYER_H + 90}
                     L ${chX(i) + CH_W / 2} ${LAYER_T + LAYER_H + 90} L ${chX(i) + CH_W / 2} ${CHILD_T}`;
          return (
            <React.Fragment key={c.name}>
              {lit > 0.02 ? (
                <path d={d} fill="none" stroke={C.accent}
                      strokeWidth={16 + lit * 22} strokeLinecap="round"
                      opacity={arrive * 0.30 * lit} />
              ) : null}
              <path d={d} fill="none"
                stroke={lit > 0.02 ? C.accentLit : "rgba(250,250,250,.16)"}
                strokeWidth={lit > 0.02 ? 7 : 4}
                opacity={arrive}
              />
            </React.Fragment>
          );
        })}
      </svg>

      {/* the children: real processes, spawned and closed */}
      {children_.map((c, i) => {
        const chosen = i === pick;
        const awake = chosen ? Math.max(0, Math.min(1, trip)) * (1 - back) : 0;
        return (
          <React.Fragment key={c.name}>
            <div style={{
              position: "absolute", left: chX(i), top: CHILD_T, width: CH_W, height: CHILD_H,
              background: "rgba(11,8,8,.88)",
              border: `4px solid ${awake > 0.2 ? C.accent : "rgba(250,250,250,.20)"}`,
              boxShadow: awake > 0.2 ? `0 0 ${40 + awake * 50}px ${C.accent}44` : "none",
              opacity: arrive * (chosen ? 1 : 0.55),
            }} />
            <div style={{
              position: "absolute", left: chX(i) + 40, top: CHILD_T + 46, width: CH_W - 80,
              opacity: arrive * (chosen ? 1 : 0.6),
              fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 84, letterSpacing: -1,
              color: awake > 0.2 ? C.paper : "rgba(250,250,250,.66)",
            }}>{c.name}</div>
            <div style={{
              position: "absolute", left: chX(i) + 40, top: CHILD_T + 170, width: CH_W - 80,
              opacity: arrive * (chosen ? 1 : 0.5),
              fontFamily: MONO, fontSize: 46, color: C.accentLit, wordBreak: "break-word",
            }}>{c.tool}</div>

            {/* the child's run bar: derived from the trip, not its own clock */}
            <div style={{
              position: "absolute", left: chX(i) + 40, top: CHILD_T + 320,
              width: CH_W - 80, height: 26,
              background: "rgba(250,250,250,.08)", opacity: arrive * (chosen ? 1 : 0.4),
            }} />
            <div style={{
              position: "absolute", left: chX(i) + 40, top: CHILD_T + 320,
              width: chosen ? (CH_W - 80) * run : 0, height: 26,
              background: C.accent, boxShadow: `0 0 26px ${C.accent}`,
            }} />

            {/* one shot: the process closes and cannot be resumed */}
            {chosen && oneShot ? (
              <div style={{
                position: "absolute", left: chX(i) + 40, top: CHILD_T + 396,
                fontFamily: FONT_BODY, fontSize: 44, fontWeight: 800,
                letterSpacing: ".2em", textTransform: "uppercase",
                color: "rgba(250,250,250,.55)",
              }}>process closed · one shot</div>
            ) : null}
          </React.Fragment>
        );
      })}

      {/* the task itself, on its round trip */}
      {trip > 0.001 && trip < 2.999 ? (
        <div style={{
          position: "absolute", left: px - 32, top: py - 32, width: 64, height: 64,
          background: back > 0 ? C.paper : C.accentLit,
          transform: "rotate(45deg)",
          boxShadow: `0 0 54px ${C.accent}`,
        }} />
      ) : null}

      <div style={{
        position: "absolute", left: LX, bottom: 130, width: STAGE_W,
        opacity: verdictOn,
      }}>
        <div style={{height: 8, width: 170, background: C.accent, marginBottom: 24,
                     boxShadow: `0 0 30px ${C.accent}`}} />
        <div style={{
          fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 100, lineHeight: "108px",
          color: C.paper, letterSpacing: -2, textShadow: "0 8px 40px rgba(0,0,0,.9)",
        }}>{verdict}</div>
      </div>

      <Grain />
    </AbsoluteFill>
  );
};
