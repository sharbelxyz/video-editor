import React from "react";
import {AbsoluteFill, Img, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig} from "remotion";
import {Bg, Grain, Eyebrow} from "./Bg";
import {C, FONT_BODY, FONT_HEAD} from "./theme";
import {safeX} from "./stillsafe";

// EVERY MARK IS THE _trim VERSION. An app icon exported at 1024 does not
// necessarily PAINT 1024 square -- hermes_agent drew across 80% of its canvas
// and claude_code across 99% -- so the same CSS size gave two visibly different
// marks with a transparent notch around the smaller one: "why is the Claude
// Code logo bigger than the Hermes? I told you to remove the weird transparent
// square around them, make them as big as each other." normalise_marks.py crops
// each to its own ink and squares off the rounded one in its own ground colour,
// so the box IS the mark and the pair is identical in size and shape.

/**
 * THE HOOK'S CENTRAL CLAIM: "the real secret isn't either one of these tools,
 * it's that they SHARE ONE BRAIN. What I tell one, the other one just knows.
 * One builds the machine, the other runs it forever."
 *
 * A FULL-FRAME SCENE, with the live camera bubble beside it. It was first built
 * as an add-on over the presenter's face and that was wrong for this moment: "at 0:38 I
 * meant a full screen animation with my video bubble on the right, not an
 * add-on animation." So it replaces the picture and composes entirely left of
 * SAFE_X, which is where the cutter draws the bubble (lessons 51, 187).
 *
 * ONE LOCKUP, THREE BEATS, not three graphics in a row. The two marks and the
 * core between them are on screen for the whole line; what changes is what is
 * TRUE of them at each beat:
 *
 *   beats[0] "they share one brain"      the core lands and both rails light;
 *                                        a token runs mark -> core -> mark, which
 *                                        is "what I tell one, the other knows"
 *   beats[1] "one builds the machine"    the left mark is named BUILDS, and
 *                                        pulses in bursts
 *   beats[2] "the other runs it forever" the right mark is named RUNS FOREVER,
 *                                        and its tick starts and never stops
 *
 * The token loops rather than playing once, because sharing a brain is a
 * standing fact and not an event.
 */
export type HookBrainProps = {
  /** measured onsets in seconds: [share one brain, one builds, the other runs] */
  beats?: [number, number, number];
  eyebrow?: string;
};

const ease = (x: number) => (x < 0.5 ? 4 * x ** 3 : 1 - Math.pow(-2 * x + 2, 3) / 2);

const SAFE_X = safeX(2784);
const CX = SAFE_X / 2;

const MARK = 520;
const LX = 210, RX = SAFE_X - 210 - MARK;   // mark left edges
const MTOP = 880;
const MCY = MTOP + MARK / 2;

const CORE = 360;
const CTOP = MCY - CORE / 2;

const RAIL_L0 = LX + MARK + 54, RAIL_L1 = CX - CORE / 2 - 54;
const RAIL_R0 = CX + CORE / 2 + 54, RAIL_R1 = RX - 54;

const Rail: React.FC<{x0: number; x1: number; on: number}> = ({x0, x1, on}) => (
  <div style={{
    position: "absolute", left: x0, top: MCY - 3, width: Math.max(0, (x1 - x0) * on), height: 6,
    background: C.accent, boxShadow: `0 0 26px ${C.accent}`,
  }} />
);

const Caption: React.FC<{x: number; on: number; children: React.ReactNode}> = ({x, on, children}) => (
  <div style={{
    position: "absolute", left: x - 180, top: MTOP + MARK + 44, width: MARK + 360,
    textAlign: "center", fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 76,
    letterSpacing: "-.015em", color: C.paper, opacity: on,
    transform: `translateY(${((1 - on) * 24).toFixed(1)}px)`,
  }}>{children}</div>
);

export const HookBrain: React.FC<HookBrainProps> = ({
  beats = [0.15, 3.4, 5.4], eyebrow = "The real secret",
}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const t = frame / fps;
  const [bBrain, bBuild, bRun] = beats;

  const head = spring({frame, fps, config: {damping: 20, mass: 0.85, stiffness: 130}});
  const inS = spring({frame, fps, config: {damping: 16, mass: 0.7, stiffness: 180}});
  const core = ease(interpolate(t, [bBrain, bBrain + 0.5], [0, 1],
    {extrapolateLeft: "clamp", extrapolateRight: "clamp"}));

  // THE TOKEN. "What I tell one, the other one just knows": it leaves the left
  // mark, is absorbed by the core, and comes out of the core at the right one.
  const trip = Math.max(0, (t - bBrain - 0.35) / 1.9) % 1;
  const tokX = trip < 0.5
    ? interpolate(trip, [0, 0.5], [RAIL_L0, RAIL_L1])
    : interpolate(trip, [0.5, 1], [RAIL_R0, RAIL_R1]);

  const build = ease(interpolate(t, [bBuild, bBuild + 0.34], [0, 1],
    {extrapolateLeft: "clamp", extrapolateRight: "clamp"}));
  const run = ease(interpolate(t, [bRun, bRun + 0.34], [0, 1],
    {extrapolateLeft: "clamp", extrapolateRight: "clamp"}));

  // the builder works in bursts and then stops; the operator ticks evenly and
  // does not. Same contrast the whole video argues, made in motion.
  const burst = Math.max(0, Math.sin((t - bBuild) * 7.0)) * build * (1 - run * 0.85);
  const tick = Math.max(0, Math.sin((t - bRun) * 2.2)) * run;

  const Mark: React.FC<{x: number; file: string; busy: number; lit: number}> =
    ({x, file, busy, lit}) => (
    <div style={{
      position: "absolute", left: x, top: MTOP, width: MARK, height: MARK,
      opacity: Math.min(1, inS * 1.4) * (0.7 + lit * 0.3),
      transform: `scale(${(0.88 + inS * 0.12 + busy * 0.045).toFixed(4)})`,
      filter: lit > 0.5 ? `drop-shadow(0 0 ${(52 * lit).toFixed(0)}px ${C.accent}aa)` : "none",
    }}>
      <Img src={staticFile(`logos/${file}`)}
           style={{width: MARK, height: MARK, objectFit: "contain",
                   boxShadow: "0 26px 74px rgba(0,0,0,.62)"}} />
    </div>
  );

  return (
    <AbsoluteFill>
      <Bg />

      <div style={{position: "absolute", left: 210, top: 250}}>
        <Eyebrow on={head}>{eyebrow}</Eyebrow>
      </div>

      <Mark x={LX} file="claude_code_trim.png"  busy={burst} lit={build * (1 - run * 0.6)} />
      <Mark x={RX} file="hermes_agent_trim.png" busy={tick}  lit={run} />

      <Rail x0={RAIL_L0} x1={RAIL_L1} on={core} />
      <Rail x0={RAIL_R0} x1={RAIL_R1} on={core} />

      {/* THE SHARED BRAIN. A squared core, because this brand has no rounded
          corners, breathing on its own slow cycle so it reads as live memory
          rather than a logo. */}
      {core > 0.01 && (
        <>
          <div style={{
            position: "absolute", left: CX - CORE / 2, top: CTOP,
            width: CORE, height: CORE,
            border: `8px solid ${C.accentLit}`,
            background: `rgba(9,6,6,${(0.62 + 0.18 * Math.sin(t * 2.4)).toFixed(2)})`,
            boxShadow: `0 0 ${(66 + 30 * Math.sin(t * 2.4)).toFixed(0)}px ${C.accent}66`,
            transform: `scale(${core.toFixed(3)})`,
            display: "flex", alignItems: "center", justifyContent: "center",
          }}>
            <div style={{
              width: CORE * 0.34, height: CORE * 0.34, background: C.accent,
              boxShadow: `0 0 44px ${C.accent}`,
              transform: `scale(${(0.8 + 0.2 * Math.sin(t * 2.4)).toFixed(3)})`,
            }} />
          </div>
          <div style={{
            position: "absolute", left: CX - 460, top: CTOP + CORE + 40, width: 920,
            textAlign: "center", fontFamily: FONT_BODY, fontWeight: 800, fontSize: 44,
            letterSpacing: ".26em", textTransform: "uppercase", color: C.accentLit,
            opacity: core,
          }}>One brain</div>

          {/* the token, looping */}
          <div style={{
            position: "absolute", left: tokX - 23, top: MCY - 23,
            width: 46, height: 46, background: C.paper,
            boxShadow: "0 0 36px rgba(250,250,250,.85)", opacity: core,
          }} />
        </>
      )}

      {build > 0.01 && <Caption x={LX} on={build}>Builds the machine</Caption>}
      {run   > 0.01 && <Caption x={RX} on={run}>Runs it forever</Caption>}

      <Grain />
    </AbsoluteFill>
  );
};
