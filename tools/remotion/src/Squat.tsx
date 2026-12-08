import React from "react";
import {AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig} from "remotion";
import {Bg, Grain, Eyebrow} from "./Bg";
import {C, FONT_BODY, FONT_HEAD} from "./theme";
import {safeX} from "./stillsafe";

/**
 * The name-squat. One install command, two places it can land.
 *
 * DELIBERATELY UNNAMED. The production notes are explicit: the real project is
 * legitimate and not at fault, so the pattern is what is shown, never the
 * package. Nothing in this composition carries a real name.
 *
 * The mechanism: the command is typed, then a packet leaves it and travels
 * down the wire. The junction is the whole idea - the packet does not go to
 * the repository, it goes to the registry entry somebody else owns. The one
 * continuous quantity is the packet's position; the two destinations' glow,
 * the junction's tilt and the verdict all derive from it.
 *
 * Opaque full frame; nothing at x >= SAFE_X.
 */
export type SquatProps = {
  eyebrow: string;
  command: string;
  expected: {tag: string; line: string};
  actual: {tag: string; line: string};
  verdict: string;
  beats?: number[];
};

const W = 3840, H = 2160, SAFE_X = safeX(2600);
const LX = 260;
const CMD_T = 430, CMD_W = SAFE_X - LX - 60, CMD_H = 230;
const JX = LX + CMD_W / 2;          // the junction
const JY = 960;
const DEST_T = 1290, DEST_W = 1090, DEST_H = 470;
const ease = (x: number) => (x < 0.5 ? 4 * x ** 3 : 1 - Math.pow(-2 * x + 2, 3) / 2);

export const Squat: React.FC<SquatProps> = ({
  eyebrow, command, expected, actual, verdict, beats,
}) => {
  const frame = useCurrentFrame();
  const {fps, durationInFrames} = useVideoConfig();
  const t = frame / fps;
  const dur = durationInFrames / fps;
  const head = spring({frame, fps, config: {damping: 20, mass: 0.8, stiffness: 130}});

  const bType = beats?.[0] ?? 0.5;
  const bSend = beats?.[1] ?? 2.4;
  const bLand = beats?.[2] ?? 3.9;

  // the command types itself, character by character
  const typed = Math.floor(interpolate(t, [bType, bType + 1.3], [0, command.length],
    {extrapolateLeft: "clamp", extrapolateRight: "clamp"}));

  // THE continuous quantity: how far the packet has travelled, 0..1
  const travel = ease(interpolate(t, [bSend, bLand], [0, 1],
    {extrapolateLeft: "clamp", extrapolateRight: "clamp"}));

  // left destination = the repository (what you meant). right = the squat.
  const LEFT_X = LX;
  const RIGHT_X = LX + DEST_W + 100;
  const px = JX + (RIGHT_X + DEST_W / 2 - JX) * travel;
  const py = JY + (DEST_T - JY) * travel;

  const landed = travel > 0.985;

  return (
    <AbsoluteFill>
      <Bg />

      <div style={{position: "absolute", left: LX, top: 320}}>
        <Eyebrow on={head}>{eyebrow}</Eyebrow>
      </div>

      {/* the command anyone would type */}
      <div style={{
        position: "absolute", left: LX, top: CMD_T, width: CMD_W, height: CMD_H,
        background: "#0B0808", border: "3px solid rgba(250,250,250,.26)",
        opacity: head, display: "flex", alignItems: "center",
      }}>
        <div style={{fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
                     fontSize: 76, color: C.paper, padding: "0 48px", letterSpacing: ".01em"}}>
          <span style={{color: C.accentLit}}>$ </span>{command.slice(0, typed)}
          <span style={{opacity: Math.floor(t * 2) % 2 ? 1 : 0.15}}>▍</span>
        </div>
      </div>

      {/* the wire down to the junction, and the fork */}
      <svg width={SAFE_X} height={H} style={{position: "absolute", left: 0, top: 0}}>
        <line x1={JX} y1={CMD_T + CMD_H} x2={JX} y2={JY} stroke="rgba(250,250,250,.22)" strokeWidth={4} />
        <line x1={JX} y1={JY} x2={LEFT_X + DEST_W / 2} y2={DEST_T}
              stroke="rgba(250,250,250,.16)" strokeWidth={4} strokeDasharray="14 14" />
        <line x1={JX} y1={JY} x2={RIGHT_X + DEST_W / 2} y2={DEST_T}
              stroke={`rgba(255,61,51,${(0.2 + travel * 0.7).toFixed(2)})`} strokeWidth={6} />
        <circle cx={JX} cy={JY} r={16} fill={C.accentLit} opacity={head} />
      </svg>

      {/* the packet */}
      {travel > 0.001 ? (
        <div style={{
          position: "absolute", left: px - 46, top: py - 46, width: 92, height: 92,
          background: `linear-gradient(150deg, ${C.accentLit}, ${C.accentDeep})`,
          border: "3px solid #FF9A78",
          boxShadow: `0 0 ${(30 + travel * 50).toFixed(0)}px ${C.accent}`,
          transform: `rotate(${(travel * 200).toFixed(1)}deg)`,
        }} />
      ) : null}

      {/* the two destinations */}
      {[
        {x: LEFT_X, d: expected, live: false},
        {x: RIGHT_X, d: actual, live: true},
      ].map(({x, d, live}) => {
        const lit = live ? travel : 1 - travel * 0.75;
        return (
          <div key={d.tag} style={{
            position: "absolute", left: x, top: DEST_T, width: DEST_W, height: DEST_H,
            background: live
              ? `rgba(198,12,12,${(0.10 + travel * 0.26).toFixed(3)})`
              : `rgba(250,250,250,${(0.06 * lit).toFixed(3)})`,
            border: live
              ? `4px solid rgba(255,61,51,${(0.3 + travel * 0.7).toFixed(2)})`
              : `3px solid rgba(250,250,250,${(0.30 * lit + 0.08).toFixed(3)})`,
            boxShadow: live && travel > 0.5
              ? `0 0 ${((travel - 0.5) * 120).toFixed(0)}px ${C.accent}88` : "none",
            opacity: head,
          }}>
            <div style={{position: "absolute", left: 34, top: 34,
                         fontFamily: FONT_BODY, fontSize: 28, fontWeight: 800,
                         letterSpacing: ".24em", textTransform: "uppercase",
                         color: live ? C.accentLit : `rgba(250,250,250,${(0.5 * lit + 0.1).toFixed(2)})`}}>
              {d.tag}
            </div>
            <div style={{position: "absolute", left: 34, top: 100, width: DEST_W - 68,
                         fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 74, lineHeight: "84px",
                         color: live ? C.paper : `rgba(250,250,250,${(0.7 * lit + 0.15).toFixed(2)})`,
                         textShadow: "0 4px 24px rgba(0,0,0,.85)"}}>
              {d.line}
            </div>
          </div>
        );
      })}

      <div style={{
        position: "absolute", left: LX, top: DEST_T + DEST_H + 96, width: SAFE_X - LX - 60,
        opacity: ease(interpolate(t, [bLand, bLand + 0.7], [0, 1],
          {extrapolateLeft: "clamp", extrapolateRight: "clamp"})),
        fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 116, lineHeight: "124px",
        color: landed ? C.accentLit : C.paper, textShadow: "0 6px 30px rgba(0,0,0,.9)",
      }}>{verdict}</div>

      <Grain />
    </AbsoluteFill>
  );
};
