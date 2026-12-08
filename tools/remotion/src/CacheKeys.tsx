// Fix 2: what invalidates the prompt cache and what does not.
//
// The script asks for "a two column list", but fifteen rows of prose is the
// failure state the presenter has a standing rule against. So the copy is
// demoted to CHIPS - two or three words each - and the meaning is carried by
// what happens to them: a breaking action lands on an inverted red FIELD and
// cracks, a safe one stays an outline and locks. The brand accent already IS
// red, so danger is signalled by inverting to a red field rather than by adding
// a second colour (theme rule, lessons 21).
//
// OPAQUE full-frame b-roll: no root fade (lessons 109), nothing past SAFE_X.
import React from "react";
import {AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig} from "remotion";
import {C, FONT_HEAD, FONT_BODY} from "./theme";
import {Bg, Grain, Eyebrow} from "./Bg";

const LX = 210, RX = 1340, CW = 1050;
const TOP = 806, ROW = 104, GAP = 18;

export type CacheKeysProps = {
  breaks: string[];
  safe: string[];
  /** seconds into the slot at which each chip lands, breaks then safe */
  beats?: number[];
  lead?: number;
  step?: number;
  /** The presenter delivers this as two lists ten seconds apart, and one scene covering
   *  both would hold the frame for 38 seconds. Phase 1 builds the breakers and
   *  ends; the presenter goes back to camera; phase 2 opens with the breakers ALREADY
   *  there, dimmed, and builds the safe column against them - so the second
   *  scene is the completed comparison rather than a restart. */
  phase?: 1 | 2;
};

const ease = (x: number) => (x < 0.5 ? 4 * x ** 3 : 1 - Math.pow(-2 * x + 2, 3) / 2);

const Chip: React.FC<{
  label: string; x: number; y: number; p: number; danger: boolean; i: number;
  dim?: boolean;
}> = ({label, x, y, p, danger, i, dim = false}) => {
  if (p <= 0.004) return null;
  // a breaking chip arrives hard and shakes once; a safe one settles
  const shake = danger && !dim ? Math.sin(Math.min(1, p) * Math.PI * 3) * (1 - p) * 16 : 0;
  return (
    <div style={{
      position: "absolute", left: x, top: y, width: CW, height: ROW,
      display: "flex", alignItems: "center", gap: 26, paddingLeft: 30,
      background: danger
        ? `rgba(198,12,12,${((dim ? 0.52 : 0.90) * Math.min(1, p)).toFixed(3)})`
        : "rgba(24,17,17,.62)",
      border: danger ? "none" : `2px solid rgba(250,250,250,${0.20 * Math.min(1, p)})`,
      opacity: Math.min(1, p * 1.35) * (dim ? 0.72 : 1),
      transform: `translateX(${((1 - Math.min(1, p)) * (danger ? -46 : 46) + shake).toFixed(1)}px)`,
      boxShadow: danger && !dim ? `0 0 ${(38 * Math.min(1, p)).toFixed(0)}px ${C.accent}55` : "none",
    }}>
      {danger ? (
        // a break in the line, drawn rather than described
        <svg width={40} height={40} style={{flex: "0 0 auto"}}>
          <path d="M2 20 L13 20 M17 8 L23 32 M27 20 L38 20" stroke={C.paper}
                strokeWidth={4} strokeLinecap="square" fill="none" />
        </svg>
      ) : (
        <svg width={40} height={40} style={{flex: "0 0 auto"}}>
          <path d="M2 20 L38 20" stroke={C.accentLit} strokeWidth={4} strokeLinecap="square" />
        </svg>
      )}
      <div style={{
        fontFamily: FONT_BODY, fontSize: 44, fontWeight: danger ? 800 : 600,
        color: danger ? C.paper : "rgba(250,250,250,.86)", letterSpacing: -0.2,
      }}>{label}</div>
    </div>
  );
};

export const CacheKeys: React.FC<CacheKeysProps> = ({
  breaks, safe, beats, lead = 0.5, step = 0.42, phase = 1,
}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const t = frame / fps;
  const head = spring({frame, fps, config: {damping: 20, mass: 0.8, stiffness: 130}});
  const at = (b: number, d = 0.5) =>
    ease(interpolate(t, [b, b + d], [0, 1], {extrapolateLeft: "clamp", extrapolateRight: "clamp"}));

  const beatOf = (i: number) => (beats && beats[i] !== undefined ? beats[i] : lead + i * step);
  const land = (i: number) =>
    spring({frame: frame - Math.round(beatOf(i) * fps), fps,
            config: {damping: 15, mass: 0.6, stiffness: 190}});

  // In phase 2 the breakers are already established, so they are simply THERE
  // from frame 0 rather than rebuilding - a rebuild would read as the scene
  // restarting, which is the defect verify_graphics exists to catch.
  const landBreak = (i: number) => (phase === 2 ? 1 : land(i));
  const landSafe = (i: number) => (phase === 2 ? land(i) : 0);

  // The headers arrive with their first chip, not before it.
  const hL = phase === 2 ? 1 : at(beatOf(0) - 0.28, 0.4);
  const hR = phase === 2 ? at(beatOf(0) - 0.28, 0.4) : 0;

  return (
    <AbsoluteFill>
      <Bg />

      <div style={{position: "absolute", left: LX, top: 214}}>
        <Eyebrow on={head}>The model is part of the cache key</Eyebrow>
        {/* TWO LINES. On one line at 106px this measured 2850px wide, which
            runs past SAFE_X and straight under the camera bubble - the last
            word sat behind the presenter's face. Scene headlines are checked against the
            bubble's no-draw zone, not eyeballed. */}
        <div style={{
          fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 100, lineHeight: 1.04,
          color: C.paper, letterSpacing: -2, marginTop: 24, opacity: head,
          transform: `translateY(${((1 - head) * 28).toFixed(1)}px)`,
          textShadow: "0 6px 40px rgba(0,0,0,.75)",
        }}>CHANGE IT AND YOU PAY<br />
          <span style={{color: C.accentLit}}>FULL PRICE AGAIN</span></div>
      </div>

      {/* column headers */}
      <div style={{
        position: "absolute", left: LX, top: TOP - 92, width: CW, opacity: hL,
        transform: `translateY(${((1 - hL) * 14).toFixed(1)}px)`,
      }}>
        <div style={{
          fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 50, color: C.accentLit,
          letterSpacing: -0.4, textShadow: "0 3px 20px rgba(0,0,0,.9)",
        }}>BREAKS YOUR CACHE</div>
      </div>
      <div style={{
        position: "absolute", left: RX, top: TOP - 92, width: CW, opacity: hR,
        transform: `translateY(${((1 - hR) * 14).toFixed(1)}px)`,
      }}>
        <div style={{
          fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 50, color: "rgba(250,250,250,.82)",
          letterSpacing: -0.4, textShadow: "0 3px 20px rgba(0,0,0,.9)",
        }}>SAFE</div>
      </div>

      {breaks.map((b, i) => (
        <Chip key={`b${i}`} label={b} x={LX} y={TOP + i * (ROW + GAP)}
              p={landBreak(i)} danger i={i} dim={phase === 2} />
      ))}
      {safe.map((s, i) => (
        <Chip key={`s${i}`} label={s} x={RX} y={TOP + i * (ROW + GAP)}
              p={landSafe(i)} danger={false} i={i} />
      ))}

      <Grain />
    </AbsoluteFill>
  );
};
