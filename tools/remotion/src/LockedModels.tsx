import React from "react";
import {AbsoluteFill, Img, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig} from "remotion";
import {Bg, Grain} from "./Bg";
import {C, FONT_HEAD} from "./theme";
import {safeX} from "./stillsafe";

/**
 * "You are locked to Grok's models, and you cannot bring your own."
 *
 * REPLACES the pull-quote callout. A line of type restates the sentence; this
 * shows it. A mid-tier product sits in the middle with every model you might have wanted
 * arranged around it, and on the word "locked" they blur out and are struck
 * through - one by one, fast - until only the centre is left lit.
 *
 * ONE CONTINUOUS QUANTITY: `lock`. It drives the blur on each satellite, the
 * stroke across it, the ring closing around the centre, and the centre's own
 * heat. The satellites go in a fixed order around the circle rather than at
 * random, so the sweep reads as a mechanism closing rather than as things
 * failing independently.
 *
 * The marks are the real ones, and every file has to read on near-black - the
 * OpenAI flower is inverted to white and Grok's dark app plate is stripped to
 * its glyph in public/logos, because a white chip behind a logo reads as a
 * sticker (the review note, on the logo chips: "it looks cheap").
 *
 * OPAQUE SCENE: composes left of SAFE_X, no root fade (lessons 51, 109).
 */
export type LockedModelsProps = {
  centre: {file: string; name: string};
  /**
   * The models you cannot bring, struck out in order. `wide` marks a LOCKUP
   * rather than a square glyph: Gemini and DeepSeek publish a wordmark with no
   * standalone symbol, and a wordmark fitted into a square box shrinks to a
   * third of the visual weight of an asterisk or a flower beside it. Give it a
   * wider box and the ring reads as one set.
   */
  others: {file: string; name: string; wide?: boolean}[];
  verdict: string;
  /** seconds into the slot for [ring assembled, the lock, verdict] */
  beats?: number[];
};

const SAFE_X = safeX(2700);
const CX = SAFE_X / 2;
const CY = 1090;
const RING = 640;
const SAT = 250;              // satellite mark box
const CORE = 470;             // the centre mark box

const ease = (x: number) => (x < 0.5 ? 4 * x ** 3 : 1 - Math.pow(-2 * x + 2, 3) / 2);
const seg = (t: number, a: number, b: number) =>
  ease(interpolate(t, [a, b], [0, 1], {extrapolateLeft: "clamp", extrapolateRight: "clamp"}));

export const LockedModels: React.FC<LockedModelsProps> = ({
  centre, others, verdict, beats = [0.4, 2.4, 4.4],
}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const t = frame / fps;
  const [bRing, bLock, bVerdict] = beats;

  const core = spring({frame, fps, config: {damping: 16, mass: 0.8, stiffness: 150}});
  const lock = seg(t, bLock, bLock + 1.35);
  const vOn = seg(t, bVerdict, bVerdict + 0.44);
  const n = others.length;

  return (
    <AbsoluteFill>
      <Bg />

      {/* the ring the satellites sit on, drawn faintly so the arrangement
          reads as one object rather than as scattered logos */}
      <svg width={SAFE_X} height={2160} style={{position: "absolute", left: 0, top: 0}}>
        <circle cx={CX} cy={CY} r={RING}
                fill="none" stroke={`rgba(250,250,250,${(0.10 * (1 - lock * 0.7)).toFixed(3)})`}
                strokeWidth={3} />
        {/* ...and the ring that CLOSES, in brand red, as the lock lands */}
        <circle cx={CX} cy={CY} r={RING}
                fill="none" stroke={C.accent} strokeWidth={7}
                strokeDasharray={2 * Math.PI * RING}
                strokeDashoffset={(1 - lock) * 2 * Math.PI * RING}
                transform={`rotate(-90 ${CX} ${CY})`}
                opacity={0.85} />
      </svg>

      {others.map((o, i) => {
        const a = (-Math.PI / 2) + (i * 2 * Math.PI) / n;
        const bw = o.wide ? Math.round(SAT * 1.75) : SAT;
        const x = CX + Math.cos(a) * RING - bw / 2;
        const y = CY + Math.sin(a) * RING - SAT / 2;
        const inP = seg(t, bRing + i * 0.11, bRing + i * 0.11 + 0.42);
        // each satellite is struck as the sweep reaches its angle
        const share = (i + 0.6) / n;
        const hit = lock > share ? Math.min(1, (lock - share) * 4.6) : 0;
        return (
          <div key={o.name} style={{
            position: "absolute", left: x, top: y, width: bw,
            opacity: Math.min(1, inP * 1.5) * (1 - hit * 0.55),
            transform: `scale(${(0.8 + inP * 0.2 - hit * 0.06).toFixed(3)})`,
          }}>
            <div style={{
              position: "relative", width: bw, height: SAT,
              display: "flex", alignItems: "center", justifyContent: "center",
              filter: `drop-shadow(0 12px 40px rgba(0,0,0,.7)) `
                    + `blur(${(hit * 9).toFixed(1)}px) grayscale(${hit.toFixed(2)})`,
            }}>
              <Img src={staticFile(`logos/${o.file}`)}
                   style={{width: bw, height: SAT, objectFit: "contain"}} />
            </div>
            {/* the strike, drawn across the mark rather than under the name:
                the model is what is unavailable, not its label */}
            {hit > 0.01 && (
              <div style={{
                position: "absolute", left: 6, top: SAT / 2 - 4,
                width: (bw - 12) * hit, height: 9,
                background: C.accentLit, transformOrigin: "left center",
                transform: "rotate(-14deg)",
                boxShadow: `0 0 26px ${C.accent}`,
              }} />
            )}
            <div style={{
              marginTop: 10, textAlign: "center",
              fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 40,
              textTransform: "uppercase", letterSpacing: ".03em",
              color: C.paper, opacity: 1 - hit * 0.7,
            }}>{o.name}</div>
          </div>
        );
      })}

      {/* the one you are left with */}
      <div style={{
        position: "absolute", left: CX - CORE / 2, top: CY - CORE / 2,
        width: CORE, height: CORE,
        display: "flex", alignItems: "center", justifyContent: "center",
        opacity: Math.min(1, core * 1.4),
        transform: `scale(${(0.84 + core * 0.16 + lock * 0.05).toFixed(3)})`,
        filter: `drop-shadow(0 0 ${(30 + lock * 90).toFixed(0)}px ${C.accent}aa)`,
      }}>
        <Img src={staticFile(`logos/${centre.file}`)}
             style={{width: CORE, height: CORE, objectFit: "contain"}} />
      </div>
      <div style={{
        position: "absolute", left: CX - 400, top: CY + CORE / 2 + 16,
        width: 800, textAlign: "center",
        fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 54,
        textTransform: "uppercase", letterSpacing: ".04em",
        color: C.paper, opacity: Math.min(1, core * 1.4),
      }}>{centre.name}</div>

      <div style={{
        position: "absolute", left: 0, top: 1900, width: SAFE_X,
        textAlign: "center", opacity: vOn,
        transform: `translateY(${((1 - vOn) * 18).toFixed(1)}px)`,
        fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 92,
        letterSpacing: "-.02em", color: C.accentLit,
      }}>{verdict}</div>

      <Grain />
    </AbsoluteFill>
  );
};
