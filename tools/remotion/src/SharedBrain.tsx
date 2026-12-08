import React from "react";
import {AbsoluteFill, Img, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig} from "remotion";
import {Bg, Grain, Eyebrow} from "./Bg";
import {C, FONT_BODY, FONT_HEAD} from "./theme";
import {safeX} from "./stillsafe";

/**
 * "These two tools have two totally separate brains. So how do you connect two
 *  separate brains? It's simple. You give them one."
 *
 * The mechanism is TRAFFIC, and the absence of it. Before: two stores, each
 * writing only to itself, and nothing ever crosses the gap. After: one notebook
 * between them, and notes travelling BOTH WAYS through it. The viewer should be
 * able to see the answer before it is said, because the picture changes from
 * "no line between these" to "a line, used in both directions".
 *
 * ONE CONTINUOUS QUANTITY: `shared`. It opens the notebook, fades the two
 * private stores back, and starts the traffic. The notes are derived from it
 * too, so nothing runs on its own timer.
 *
 * It is deliberately NOT a Venn diagram or two overlapping circles. An overlap
 * says "these have something in common", which is not the claim; the claim is
 * that one of them can WRITE something the other later READS. That needs
 * direction, so the notes carry arrows and travel.
 *
 * OPAQUE SCENE: no root fade (lessons 109), composed left of SAFE_X (lessons 51).
 */
export type SharedBrainProps = {
  eyebrow?: string;
  /** seconds into the slot for [the two are separate, the notebook opens, traffic both ways] */
  beats?: [number, number, number];
};

const SAFE_X = safeX(2620);
const CX = SAFE_X / 2;
const LX = 430, RX = SAFE_X - 430;
const CY = 1030;
const BOX = 176;

const ease = (x: number) => (x < 0.5 ? 4 * x ** 3 : 1 - Math.pow(-2 * x + 2, 3) / 2);

/** a note travelling between a tool and the notebook; p in 0..1 */
const Note: React.FC<{from: number; p: number; up: boolean}> = ({from, p, up}) => {
  if (p <= 0 || p >= 1) return null;
  const x = from + (CX - from) * p;
  const y = CY - Math.sin(p * Math.PI) * (up ? 190 : 120);
  return (
    <div style={{
      position: "absolute", left: x - 26, top: y - 18, width: 52, height: 36,
      background: up ? C.accentLit : C.paper,
      opacity: Math.sin(p * Math.PI) * 0.95,
      boxShadow: `0 0 26px ${up ? C.accent : "rgba(250,250,250,.5)"}`,
    }} />
  );
};

export const SharedBrain: React.FC<SharedBrainProps> = ({
  eyebrow = "One notebook, both directions", beats = [0.5, 4.0, 7.2],
}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const t = frame / fps;
  const [bSep, bOpen, bBoth] = beats;

  const head = spring({frame, fps, config: {damping: 20, mass: 0.85, stiffness: 130}});

  // THE ONE QUANTITY
  const shared = ease(interpolate(t, [bOpen, bBoth], [0, 1],
    {extrapolateLeft: "clamp", extrapolateRight: "clamp"}));
  const apart = ease(interpolate(t, [bSep, bOpen], [0, 1],
    {extrapolateLeft: "clamp", extrapolateRight: "clamp"}));

  // traffic only exists once the notebook does, and it runs in BOTH directions
  const flow = Math.max(0, (t - bOpen - 0.35) * 0.62) * shared;
  const notes = [0, 1, 2, 3].map((i) => (flow * 0.9 - i * 0.34) % 2);

  const tool = (x: number, name: string, logo: string) => (
    <>
      <div style={{
        position: "absolute", left: x - BOX, top: CY - BOX, width: BOX * 2, height: BOX * 2,
        border: `5px solid rgba(250,250,250,${(0.18 + shared * 0.22).toFixed(2)})`,
        background: "rgba(9,6,6,.62)",
        display: "flex", alignItems: "center", justifyContent: "center",
      }}>
        <Img src={staticFile(`logos/${logo}`)}
             style={{width: BOX * 1.15, height: BOX * 1.15, objectFit: "contain"}} />
      </div>
      <div style={{
        position: "absolute", left: x - 380, top: CY + BOX + 44, width: 760,
        textAlign: "center", fontFamily: FONT_HEAD, fontWeight: 900,
        fontSize: 62, letterSpacing: "-.02em", color: C.paper,
      }}>{name}</div>
    </>
  );

  return (
    <AbsoluteFill>
      <Bg />

      <div style={{position: "absolute", left: 190, top: 250}}>
        <Eyebrow on={head}>{eyebrow}</Eyebrow>
      </div>

      {/* BEFORE: each writes only to itself. A stub that goes nowhere. */}
      {[LX, RX].map((x, i) => (
        <div key={i} style={{
          position: "absolute", top: CY - 3,
          left: i === 0 ? x + BOX : x - BOX - 210,
          width: 210 * apart * (1 - shared), height: 6,
          background: "rgba(250,250,250,.16)",
        }} />
      ))}

      {tool(LX, "CLAUDE CODE", "claude_code_trim.png")}
      {tool(RX, "HERMES AGENT", "hermes_agent_trim.png")}

      {/* AFTER: one notebook in the middle, and it is USED */}
      {shared > 0.02 && (
        <>
          <div style={{
            position: "absolute", left: LX + BOX, top: CY - 3,
            width: (RX - BOX) - (LX + BOX), height: 6,
            background: C.accent, opacity: shared,
            boxShadow: `0 0 30px ${C.accent}`,
            transform: `scaleX(${shared.toFixed(3)})`, transformOrigin: "center",
          }} />
          <div style={{
            position: "absolute", left: CX - 172, top: CY - 132, width: 344, height: 264,
            background: "#0c0808", border: `6px solid ${C.accentLit}`,
            boxShadow: `0 0 ${(70 * shared).toFixed(0)}px ${C.accent}66`,
            opacity: shared,
            transform: `scale(${(0.72 + shared * 0.28).toFixed(3)})`,
          }}>
            {[0, 1, 2, 3].map((i) => (
              <div key={i} style={{
                position: "absolute", left: 40, top: 52 + i * 48,
                width: 264 - i * 42, height: 12,
                background: `rgba(250,250,250,${0.30 + (i === 1 ? 0.4 : 0)})`,
                opacity: Math.min(1, Math.max(0, shared * 4 - i * 0.7)),
              }} />
            ))}
          </div>
          <div style={{
            position: "absolute", left: CX - 400, top: CY + 176, width: 800,
            textAlign: "center", fontFamily: FONT_BODY, fontWeight: 800,
            fontSize: 40, letterSpacing: ".20em", textTransform: "uppercase",
            color: C.accentLit, opacity: shared,
          }}>One shared memory</div>
        </>
      )}

      {notes.map((p, i) => (
        <Note key={i} from={i % 2 ? RX : LX} p={p > 1 ? 2 - p : p} up={i % 2 === 0} />
      ))}

      <Grain />
    </AbsoluteFill>
  );
};
