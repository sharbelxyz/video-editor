import React from "react";
import {AbsoluteFill, Img, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig} from "remotion";
import {C, FONT_BODY, FONT_HEAD} from "./theme";

// EVERY MARK IS THE _trim VERSION. An app icon exported at 1024 does not
// necessarily PAINT 1024 square -- hermes_agent draws across 80% of its canvas
// and claude_code across 99% -- so the same CSS size renders two visibly
// different marks with an invisible margin around the smaller one: "fix the
// logos without the weird invisible square, make both logos the same size".
// normalise_marks.py crops each one to its own ink, so the box IS the mark.

/**
 * "The builder is amazing at building the machine ONCE. While the operator is
 *  amazing at running that machine EVERY SINGLE DAY, without you."
 *
 * The review note: "animate Claude Code building the machine, then Hermes running it,
 * one smooth animation." So it is one mechanism with one continuous life, not a
 * before/after pair of pictures:
 *
 *   1. The machine does not exist. Claude Code emits a part on each burst and
 *      the part snaps into place. The machine is inert the whole time -- it is
 *      being MADE, not used.
 *   2. The last part lands, the left rail goes dark and the right rail lights:
 *      the machine is finished and Claude Code is done. This is the only moment
 *      anything is handed over, and it happens once.
 *   3. Hermes drives it. A charge sweeps the parts left to right, again, and
 *      again, on a LOOP with no end -- the sweep is deliberately still running
 *      when the overlay fades, because "every single day, without you" is a
 *      thing that does not finish.
 *
 * The argument is entirely in the rhythm: BURSTS that stop versus a beat that
 * doesn't. Nothing is claimed in words that the motion is not already showing.
 *
 * ADD-ON, NOT FULL SCREEN. The presenter is talking straight to camera here and the
 * full-frame version of this idea is `Handoff`, fifteen seconds later. So the
 * whole lockup lives in the band below the head and at the two far edges, clear
 * of x 1300..2560.
 */
export type BuildRunProps = {
  /** measured onsets in seconds: [builder starts, operator takes it, it runs on] */
  beats?: [number, number, number];
  parts?: number;
};

const ease = (x: number) => (x < 0.5 ? 4 * x ** 3 : 1 - Math.pow(-2 * x + 2, 3) / 2);

const MARK = 420;
const LX = 300, RX = 3840 - 300 - MARK;
const MTOP = 1420;   // the whole lockup sits below the head band (y > 1380)
const MCY = MTOP + MARK / 2;

const PW = 150, PH = 250, PGAP = 26;

export const BuildRun: React.FC<BuildRunProps> = ({
  beats = [0.3, 4.0, 7.6], parts = 5,
}) => {
  const frame = useCurrentFrame();
  const {fps, durationInFrames} = useVideoConfig();
  const t = frame / fps;
  const [bBuild, bHand, bRun] = beats;

  const out = 1 - ease(interpolate(frame, [durationInFrames - 16, durationInFrames - 5],
    [0, 1], {extrapolateLeft: "clamp", extrapolateRight: "clamp"}));
  const inS = spring({frame, fps, config: {damping: 16, mass: 0.7, stiffness: 180}});

  const span = parts * PW + (parts - 1) * PGAP;
  const x0 = 1920 - span / 2;

  // ── 1. the build. Each part lands on its own instant, evenly spread across
  //       the sentence that describes the building, so the machine is still
  //       being assembled while the presenter is still saying it.
  const per = Math.max(0.28, (bHand - bBuild - 0.25) / parts);
  const landed = (i: number) => ease(interpolate(t, [bBuild + i * per, bBuild + i * per + 0.26],
    [0, 1], {extrapolateLeft: "clamp", extrapolateRight: "clamp"}));
  const built = landed(parts - 1);

  // the builder pulses on each emission and goes quiet once it has handed over
  const emit = Math.max(0, Math.sin((t - bBuild) * (Math.PI / per)));
  const handed = ease(interpolate(t, [bHand, bHand + 0.5], [0, 1],
    {extrapolateLeft: "clamp", extrapolateRight: "clamp"}));
  const burst = emit * built * (1 - handed);

  // ── 3. the run. A charge crossing the machine, on a loop that never resolves.
  const run = ease(interpolate(t, [bHand, bRun], [0, 1],
    {extrapolateLeft: "clamp", extrapolateRight: "clamp"}));
  const CYCLE = 1.6;
  const sweep = ((t - bHand) / CYCLE) % 1;
  const tick = Math.max(0, Math.sin((t - bHand) * (2 * Math.PI / CYCLE))) * run;

  const Mark: React.FC<{x: number; file: string; busy: number; lit: number}> =
    ({x, file, busy, lit}) => (
    <div style={{
      position: "absolute", left: x, top: MTOP, width: MARK, height: MARK,
      opacity: Math.min(1, inS * 1.4) * (0.66 + lit * 0.34),
      transform: `scale(${(0.86 + inS * 0.14 + busy * 0.05).toFixed(4)})`,
      filter: lit > 0.5 ? `drop-shadow(0 0 ${(44 * lit).toFixed(0)}px ${C.accent}aa)` : "none",
    }}>
      <Img src={staticFile(`logos/${file}`)}
           style={{width: MARK, height: MARK, objectFit: "contain",
                   boxShadow: "0 24px 66px rgba(0,0,0,.6)"}} />
    </div>
  );

  const Label: React.FC<{x: number; on: number; children: React.ReactNode}> = ({x, on, children}) => (
    <div style={{
      position: "absolute", left: x - 330, top: MTOP + MARK + 30, width: MARK + 660,
      textAlign: "center", fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 56,
      letterSpacing: "-.01em", color: C.paper, opacity: on,
      transform: `translateY(${((1 - on) * 20).toFixed(1)}px)`,
      textShadow: "0 0 26px rgba(5,4,4,.95), 0 0 60px rgba(5,4,4,.85), 2px 2px 0 rgba(5,4,4,.55), -2px 2px 0 rgba(5,4,4,.55), 2px -2px 0 rgba(5,4,4,.55), -2px -2px 0 rgba(5,4,4,.55)",
    }}>{children}</div>
  );

  return (
    <AbsoluteFill style={{opacity: out}}>
      <Mark x={LX} file="claude_code_trim.png"  busy={burst} lit={1 - handed * 0.8} />
      <Mark x={RX} file="hermes_agent_trim.png" busy={tick}  lit={0.15 + run * 0.85} />

      {/* the feed rails: only one of them is ever live */}
      <div style={{
        position: "absolute", left: LX + MARK + 40, top: MCY - 3,
        width: (x0 - 40) - (LX + MARK + 40), height: 6,
        background: C.accent, opacity: (1 - handed) * Math.min(1, inS * 1.4),
        boxShadow: `0 0 24px ${C.accent}`,
      }} />
      <div style={{
        position: "absolute", left: x0 + span + 40, top: MCY - 3,
        width: (RX - 40) - (x0 + span + 40), height: 6,
        background: C.accent, opacity: run, boxShadow: `0 0 24px ${C.accent}`,
      }} />

      {/* THE MACHINE */}
      {Array.from({length: parts}).map((_, i) => {
        const on = landed(i);
        if (on <= 0.01) return null;
        // while it runs, the charge lights each part as it passes through
        const phase = i / parts;
        const d = Math.abs(((sweep - phase) % 1 + 1) % 1);
        const hot = run * Math.max(0, 1 - d * parts * 0.9);
        return (
          <div key={i} style={{
            position: "absolute", left: x0 + i * (PW + PGAP), top: MCY - PH / 2,
            width: PW, height: PH,
            background: `rgba(9,6,6,${(0.88 + hot * 0.1).toFixed(2)})`,
            border: `${(5 + hot * 5).toFixed(1)}px solid ${
              hot > 0.35 ? C.accentLit : "rgba(250,250,250,.62)"}`,
            boxShadow: hot > 0.05 ? `0 0 ${(54 * hot).toFixed(0)}px ${C.accent}88`
                                  : "0 0 26px rgba(5,4,4,.9), 0 14px 44px rgba(0,0,0,.55)",
            // a part FALLS INTO PLACE from above; it does not fade up
            opacity: on,
            transform: `translateY(${((1 - on) * -120).toFixed(1)}px) `
                     + `scale(${(0.9 + on * 0.1 + hot * 0.03).toFixed(3)})`,
          }} />
        );
      })}

      <div style={{
        position: "absolute", left: 1920 - 700, top: MCY + PH / 2 + 40, width: 1400,
        textAlign: "center", fontFamily: FONT_BODY, fontWeight: 800, fontSize: 40,
        letterSpacing: ".26em", textTransform: "uppercase",
        color: run > 0.5 ? C.accentLit : "rgba(250,250,250,.72)",
        opacity: Math.min(1, inS * 1.4), textShadow: "0 0 26px rgba(5,4,4,.95), 0 0 60px rgba(5,4,4,.85), 2px 2px 0 rgba(5,4,4,.55), -2px 2px 0 rgba(5,4,4,.55), 2px -2px 0 rgba(5,4,4,.55), -2px -2px 0 rgba(5,4,4,.55)",
      }}>{run > 0.5 ? "Running, every day" : "The machine"}</div>

      <Label x={LX} on={built}>Built once</Label>
      <Label x={RX} on={run}>Run forever, without you</Label>
    </AbsoluteFill>
  );
};
