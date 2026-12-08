/**
 * "Pull a component out of a normal coding agent and it breaks. Lose a
 *  dependency halfway through a task and it breaks, unless you hard coded a
 *  plan B in advance. In this one every component declares what it needs and
 *  the runtime keeps the undo for every change it makes. Nothing is hard
 *  coded, so nothing has to restart."
 *
 * The core mechanism of the whole video, so it earns a full frame.
 *
 * One object behaving, not two diagrams (lessons 172): a JOB travels a chain
 * of components, left to right, on both rails at once. The one continuous
 * quantity is the JOB'S POSITION. Partway across, the same component is pulled
 * out of both rails.
 *
 *   top rail    the chain snaps, the job stalls where it stood, the rail goes
 *               cold behind it and a restart marker appears at the start
 *   bottom rail the gap announces what it needed, a replacement seats itself,
 *               an undo stack keeps stacking, and the job KEEPS MOVING
 *
 * Everything on screen derives from that one position: the rails' heat, the
 * stall's flicker, the undo counter, and which component is currently lit. The
 * job is always moving on the bottom rail, so the scene never sits still.
 *
 * Opaque full frame: no root fade (lessons 109), nothing at x >= SAFE_X.
 */
import React from "react";
import {AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig} from "remotion";
import {Bg, Grain, Eyebrow} from "./Bg";
import {C, FONT_BODY, FONT_HEAD} from "./theme";
import {safeX} from "./stillsafe";

export type ResilienceProps = {
  eyebrow: string;
  /** the chain, in order. `pull` indexes the one that gets yanked. */
  chain: string[];
  pull: number;
  replacement: string;
  topTag: string;
  topVerdict: string;
  botTag: string;
  botVerdict: string;
  /** [job starts, the pull, the reroute, the verdicts] */
  beats?: number[];
};

const SAFE_X = safeX(2740), LX = 200;
const ease = (x: number) => (x < 0.5 ? 4 * x ** 3 : 1 - Math.pow(-2 * x + 2, 3) / 2);

const RAIL_L = LX + 40;
const RAIL_R = SAFE_X - 60;
const RAIL_W = RAIL_R - RAIL_L;
const TOP_Y = 590;
const BOT_Y = 1330;
const NODE_W = 330, NODE_H = 180;

export const Resilience: React.FC<ResilienceProps> = ({
  eyebrow, chain, pull, replacement, topTag, topVerdict, botTag, botVerdict, beats,
}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const t = frame / fps;
  const at = (i: number, d: number) => (beats && beats[i] !== undefined ? beats[i] : d);

  const head = spring({frame, fps, config: {damping: 22, mass: 0.9, stiffness: 120}});

  const START = at(0, 0.55);
  const PULL = at(1, 4.6);
  const FIX = at(2, 7.6);
  const VERDICT = at(3, 12.4);

  const slotX = (i: number) => RAIL_L + (RAIL_W - NODE_W) * (i / (chain.length - 1));
  const pullX = slotX(pull) + NODE_W / 2;
  const stallAt = (pullX - RAIL_L) / RAIL_W;

  // THE ONE CONTINUOUS QUANTITY: where the job is, 0..1 along the rail.
  const runFree = interpolate(t, [START, START + 13.5], [0, 1],
    {extrapolateLeft: "clamp", extrapolateRight: "clamp"});
  // the top rail stops dead at the break and never moves again
  const topPos = Math.min(runFree, stallAt);
  // the bottom rail hesitates at the break, then carries on
  const hold = ease(interpolate(t, [PULL, FIX], [0, 1],
    {extrapolateLeft: "clamp", extrapolateRight: "clamp"}));
  const botPos = runFree <= stallAt
    ? runFree
    : Math.min(1, stallAt + (runFree - stallAt) * hold);

  const pulled = ease(interpolate(t, [PULL, PULL + 0.55], [0, 1],
    {extrapolateLeft: "clamp", extrapolateRight: "clamp"}));
  const fixed = ease(interpolate(t, [FIX - 0.7, FIX + 0.3], [0, 1],
    {extrapolateLeft: "clamp", extrapolateRight: "clamp"}));
  const verdict = ease(interpolate(t, [VERDICT, VERDICT + 0.7], [0, 1],
    {extrapolateLeft: "clamp", extrapolateRight: "clamp"}));

  // derived, not independently timed
  const stalled = pulled > 0.5 && topPos >= stallAt - 0.001;
  const flicker = stalled ? 0.45 + 0.55 * Math.abs(Math.sin(t * 7.4)) : 1;
  const undo = Math.floor(botPos * 9);

  const Rail: React.FC<{
    y: number; pos: number; live: boolean; tag: string;
  }> = ({y, pos, live, tag}) => (
    <>
      <div style={{
        position: "absolute", left: LX, top: y - 126, width: SAFE_X - LX,
        opacity: head,
        fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 76, letterSpacing: -1,
        color: live ? C.paper : "rgba(250,250,250,.60)",
        textShadow: "0 4px 24px rgba(0,0,0,.85)",
      }}>{tag}</div>

      {/* The rail runs UNDER the node row, not through it, so the job marker
          has a lane of its own and can never cover a node's label. */}
      <div style={{
        position: "absolute", left: RAIL_L, top: y + NODE_H + 30,
        width: RAIL_W, height: 8, background: "rgba(250,250,250,.10)",
      }} />
      {/* the hot part: length IS the quantity */}
      <div style={{
        position: "absolute", left: RAIL_L, top: y + NODE_H + 30,
        width: RAIL_W * pos, height: 8,
        background: live || !stalled ? C.accent : "rgba(198,12,12,.35)",
        boxShadow: live || !stalled ? `0 0 30px ${C.accent}` : "none",
        opacity: live ? 1 : flicker,
      }} />

      {/* a tick from each node down to its point on the rail */}
      {chain.map((n, i) => (
        <div key={`t${n}`} style={{
          position: "absolute", left: slotX(i) + NODE_W / 2 - 2, top: y + NODE_H,
          width: 4, height: 30, opacity: head * 0.5,
          background: "rgba(250,250,250,.22)",
        }} />
      ))}

      {/* the nodes */}
      {chain.map((n, i) => {
        const gone = i === pull && pulled > 0.02;
        const here = pos * RAIL_W + RAIL_L >= slotX(i) &&
                     pos * RAIL_W + RAIL_L < slotX(i) + NODE_W + 40;
        if (gone && !(live && fixed > 0.02)) {
          // the hole the component left
          return (
            <div key={n} style={{
              position: "absolute", left: slotX(i), top: y, width: NODE_W, height: NODE_H,
              border: `4px dashed ${live ? C.accentLit : "rgba(250,250,250,.30)"}`,
              opacity: pulled,
              display: "flex", alignItems: "center", justifyContent: "center",
              fontFamily: FONT_BODY, fontSize: 40, fontWeight: 800,
              letterSpacing: ".14em", textTransform: "uppercase",
              color: live ? C.accentLit : "rgba(250,250,250,.45)",
            }}>{live ? "needs?" : "gone"}</div>
          );
        }
        const label = gone && live ? replacement : n;
        const seatIn = gone && live ? fixed : 1;
        return (
          <div key={n} style={{
            position: "absolute", left: slotX(i), top: y + (1 - seatIn) * -90,
            width: NODE_W, height: NODE_H,
            opacity: head * seatIn * (live ? 1 : stalled && i > pull ? 0.24 : 1),
            background: "rgba(11,8,8,.9)",
            border: `4px solid ${here ? C.accentLit : gone && live ? C.accent : "rgba(250,250,250,.22)"}`,
            boxShadow: here ? `0 0 ${44}px ${C.accent}77` : "none",
            display: "flex", alignItems: "center", justifyContent: "center",
            textAlign: "center", padding: "0 14px",
          }}>
            <span style={{
              fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 56, lineHeight: "60px",
              color: gone && live ? C.accentLit : C.paper,
            }}>{label}</span>
          </div>
        );
      })}

      {/* the job itself */}
      <div style={{
        position: "absolute",
        left: RAIL_L + RAIL_W * pos - 38, top: y + NODE_H - 4,
        width: 76, height: 76,
        background: live || !stalled ? C.accentLit : "rgba(198,12,12,.5)",
        opacity: live ? 1 : flicker,
        transform: `rotate(45deg) scale(${live ? 1 : stalled ? 0.82 : 1})`,
        boxShadow: `0 0 ${live ? 60 : 24}px ${C.accent}`,
      }} />
    </>
  );

  return (
    <AbsoluteFill>
      <Bg />

      <div style={{position: "absolute", left: LX, top: 250}}>
        <Eyebrow on={head}>{eyebrow}</Eyebrow>
      </div>

      <Rail y={TOP_Y} pos={topPos} live={false} tag={topTag} />
      <Rail y={BOT_Y} pos={botPos} live={true} tag={botTag} />

      {/* the yank: one hand pulls the same component out of both rails */}
      {pulled > 0.02 && pulled < 0.995 ? (
        <div style={{
          position: "absolute", left: pullX - 4, top: TOP_Y - 200 * pulled,
          width: 8, height: 180, background: C.accentLit, opacity: 1 - pulled * 0.4,
        }} />
      ) : null}

      {/* the restart marker the broken rail needs */}
      {stalled ? (
        <div style={{
          position: "absolute", left: RAIL_L, top: TOP_Y + NODE_H + 76,
          opacity: Math.min(1, pulled * 1.4),
          fontFamily: FONT_BODY, fontSize: 50, fontWeight: 800,
          letterSpacing: ".18em", textTransform: "uppercase",
          color: "rgba(250,250,250,.55)",
        }}>◀ start over</div>
      ) : null}

      {/* the undo stack the live runtime keeps. It grows with the job. */}
      <div style={{
        position: "absolute", left: RAIL_L, top: BOT_Y + NODE_H + 76, 
        display: "flex", alignItems: "flex-end", gap: 14, height: 130,
      }}>
        {Array.from({length: 9}, (_, i) => (
          <div key={i} style={{
            width: 48, height: 26 + i * 11,
            background: i < undo ? C.accent : "rgba(250,250,250,.10)",
            boxShadow: i < undo ? `0 0 16px ${C.accent}77` : "none",
          }} />
        ))}
        <div style={{
          fontFamily: FONT_BODY, fontSize: 48, fontWeight: 800,
          letterSpacing: ".16em", textTransform: "uppercase",
          color: C.accentLit, marginLeft: 32, marginBottom: 8,
        }}>{undo} undo kept</div>
      </div>

      {/* the two verdicts */}
      <div style={{
        position: "absolute", left: LX, top: TOP_Y + NODE_H + 178, width: SAFE_X - LX,
        opacity: verdict,
        fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 92, letterSpacing: -1,
        color: "rgba(250,250,250,.58)", textShadow: "0 4px 24px rgba(0,0,0,.85)",
      }}>{topVerdict}</div>
      <div style={{
        position: "absolute", left: LX, bottom: 96, width: SAFE_X - LX,
        opacity: verdict,
        fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 112, lineHeight: "120px",
        letterSpacing: -1, color: C.paper,
        textShadow: `0 0 46px ${C.accent}55, 0 6px 30px rgba(0,0,0,.9)`,
      }}>{botVerdict}</div>

      <Grain />
    </AbsoluteFill>
  );
};
