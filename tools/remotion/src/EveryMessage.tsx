import React from "react";
import {AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig} from "remotion";
import {Bg, Grain, Eyebrow} from "./Bg";
import {C, FONT_BODY, FONT_HEAD} from "./theme";
import {safeX} from "./stillsafe";

/**
 * "They load on EVERY SINGLE MESSAGE you send your agent."
 *
 * The one continuous quantity is MESSAGES SENT. Everything derives from it:
 * the send pulse travelling up the wire, the block of skill weight that rides
 * with it, the tank filling, and the counter. Between beats the wire is still
 * carrying and the tank is still rising, so it is a mechanism rather than a
 * diagram of one (lessons 172).
 *
 * Opaque full-frame: no root fade, nothing at x >= SAFE_X.
 */
export type EveryMessageProps = {
  eyebrow: string;
  /** how many sends across the slot */
  sends?: number;
  /** what rides along on each send */
  payload: string;
  /** the line under the tank */
  verdict: string;
};

const W = 3840, H = 2160, SAFE_X = safeX(2600);
// The composer is deliberately SMALL and the tank deliberately TALL: the
// point of the scene is that what rides along is far bigger than what you
// typed. Laid out to fill 200..2540 and 400..1780.
const BOX_L = 200, BOX_W = 820;         // the composer
const TANK_L = 1980, TANK_W = 560;      // the context tank
const TANK_T = 400, TANK_H = 1380;
const ease = (x: number) => (x < 0.5 ? 4 * x ** 3 : 1 - Math.pow(-2 * x + 2, 3) / 2);

export const EveryMessage: React.FC<EveryMessageProps> = ({
  eyebrow, sends = 7, payload, verdict,
}) => {
  const frame = useCurrentFrame();
  const {fps, durationInFrames} = useVideoConfig();
  const t = frame / fps;
  const head = spring({frame, fps, config: {damping: 20, mass: 0.8, stiffness: 130}});

  const T0 = 0.7;
  const T1 = Math.max(T0 + 2.0, durationInFrames / fps - 1.5);
  const period = (T1 - T0) / sends;

  // MESSAGES SENT, as a continuous real number. The integer part is how many
  // have landed; the fraction is where the current one is on the wire.
  const flow = interpolate(t, [T0, T1], [0, sends],
    {extrapolateLeft: "clamp", extrapolateRight: "clamp"});
  const landed = Math.floor(flow);
  const travel = flow - landed;              // 0..1 along the wire

  // the tank level is the integral, so it is always rising, never stepping
  const level = ease(Math.min(1, flow / sends));

  const WIRE_Y = 745;
  const wireX0 = BOX_L + BOX_W + 40;
  const wireX1 = TANK_L - 40;

  return (
    <AbsoluteFill>
      <Bg />

      <div style={{position: "absolute", left: BOX_L, top: 300}}>
        <Eyebrow on={head}>{eyebrow}</Eyebrow>
      </div>

      {/* ── the composer: one message, small ── */}
      <div style={{
        position: "absolute", left: BOX_L, top: WIRE_Y - 125, width: BOX_W, height: 250,
        background: "rgba(250,250,250,.06)",
        border: "3px solid rgba(250,250,250,.22)",
        transform: `scale(${(0.92 + head * 0.08).toFixed(3)})`,
        opacity: head,
      }}>
        <div style={{position: "absolute", left: 40, top: 56, width: BOX_W - 240, height: 14,
                     background: "rgba(250,250,250,.5)"}} />
        <div style={{position: "absolute", left: 40, top: 96, width: BOX_W - 420, height: 14,
                     background: "rgba(250,250,250,.28)"}} />
        {/* the send button pulses on each message */}
        <div style={{
          position: "absolute", right: 34, top: 60, width: 96, height: 96,
          background: C.accent, borderRadius: 2,
          boxShadow: `0 0 ${(20 + (1 - travel) * 60).toFixed(0)}px ${C.accent}`,
          transform: `scale(${(1 + (1 - Math.min(1, travel * 4)) * 0.14).toFixed(3)})`,
        }} />
        <div style={{position: "absolute", left: 40, top: 178,
                     fontFamily: FONT_BODY, fontSize: 28, fontWeight: 800,
                     letterSpacing: ".2em", textTransform: "uppercase",
                     color: "rgba(250,250,250,.4)"}}>your message</div>
      </div>

      {/* ── the wire ── */}
      <div style={{position: "absolute", left: wireX0, top: WIRE_Y - 2,
                   width: wireX1 - wireX0, height: 4,
                   background: "rgba(250,250,250,.16)", opacity: head}} />

      {/* the block of skill weight riding the wire - this is the point:
          it is dragged along on every send, and it is far bigger than the
          message that triggered it */}
      {flow > 0 && flow < sends ? (
        <div style={{
          position: "absolute",
          left: wireX0 + (wireX1 - wireX0 - 260) * travel,
          top: WIRE_Y - 130, width: 260, height: 260,
          background: `linear-gradient(160deg, ${C.accentLit} 0%, ${C.accentDeep} 100%)`,
          border: "3px solid #FF9A78",
          boxShadow: `0 0 ${(40 + travel * 40).toFixed(0)}px ${C.accent}aa`,
          display: "flex", alignItems: "center", justifyContent: "center",
          textAlign: "center",
        }}>
          <div style={{fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 36, lineHeight: "42px",
                       color: C.paper, padding: "0 16px"}}>{payload}</div>
        </div>
      ) : null}

      {/* ── the tank ── */}
      <div style={{position: "absolute", left: TANK_L, top: TANK_T, width: TANK_W, height: TANK_H,
                   border: "4px solid rgba(250,250,250,.30)", opacity: head}}>
        <div style={{
          position: "absolute", left: 0, bottom: 0, width: "100%",
          height: `${(level * 100).toFixed(2)}%`,
          background: `linear-gradient(180deg, ${C.accentLit} 0%, ${C.accentDeep} 100%)`,
          boxShadow: `0 0 60px ${C.accent}88`,
        }} />
        {/* the surface line, so a rising level is legible even when slow */}
        <div style={{position: "absolute", left: 0, bottom: `${(level * 100).toFixed(2)}%`,
                     width: "100%", height: 4, background: C.paper, opacity: 0.85}} />
      </div>
      <div style={{position: "absolute", left: TANK_L, top: TANK_T - 62, opacity: head,
                   fontFamily: FONT_BODY, fontSize: 30, fontWeight: 800, letterSpacing: ".24em",
                   textTransform: "uppercase", color: "rgba(250,250,250,.5)"}}>
        your context
      </div>

      {/* the counter, derived from the same quantity */}
      <div style={{position: "absolute", left: BOX_L, top: WIRE_Y + 230, opacity: head}}>
        <div style={{display: "flex", alignItems: "flex-end", gap: 28}}>
          <div style={{fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 280, lineHeight: "240px",
                       color: C.paper, textShadow: `0 0 60px ${C.accent}55`}}>{landed}</div>
          <div style={{paddingBottom: 24, fontFamily: FONT_BODY, fontSize: 34, fontWeight: 800,
                       letterSpacing: ".24em", textTransform: "uppercase",
                       color: "rgba(250,250,250,.5)"}}>messages</div>
        </div>
      </div>

      <div style={{position: "absolute", left: BOX_L, top: WIRE_Y + 600, width: TANK_L - BOX_L - 80,
                   opacity: interpolate(t, [T0 + period * 2, T0 + period * 3], [0, 1],
                     {extrapolateLeft: "clamp", extrapolateRight: "clamp"}),
                   fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 116, lineHeight: "126px",
                   color: C.accentLit, textShadow: "0 6px 30px rgba(0,0,0,.9)"}}>{verdict}</div>

      <Grain />
    </AbsoluteFill>
  );
};
