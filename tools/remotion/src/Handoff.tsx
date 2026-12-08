import React from "react";
import {AbsoluteFill, Img, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig} from "remotion";
import {Bg, Grain, Eyebrow} from "./Bg";
import {C, FONT_BODY, FONT_HEAD} from "./theme";
import {safeX} from "./stillsafe";

// EVERY MARK IS THE _trim VERSION. An app icon exported at 1024 does not
// necessarily PAINT 1024 square -- hermes_agent draws across 80% of its canvas
// and claude_code across 99% -- so the same CSS size renders two visibly
// different marks with an invisible margin around the smaller one: "fix the
// logos without the weird invisible square, make both logos the same size".
// normalise_marks.py crops each one to its own ink, so the box IS the mark.

/**
 * "You build it once with Claude Code, and you hand it to Hermes to run forever."
 *
 * THE CENTRAL IDEA OF THE VIDEO, so it gets the one full-frame scene that
 * genuinely replaces the presenter.
 *
 * Why not a comparison table. A table says "these two things differ", and that
 * is not the claim. The claim is a HANDOFF: one thing is made, once, and then
 * passed to something else that keeps it running. So the mechanism is an OBJECT
 * MOVING between two stations, not two columns of attributes (lessons 172, 224).
 *
 * ONE CONTINUOUS QUANTITY: `pass`, 0 while the thing is being built and 1 once
 * it is running on the other side. It drives the object's travel, the builder's
 * burst rhythm winding DOWN, the operator's schedule spinning UP, and which
 * label is lit. Nothing on screen is animated independently of it.
 *
 * The builder pulses in BURSTS and stops; the operator ticks evenly and never
 * stops. That contrast is the whole argument, made in motion rather than words.
 *
 * OPAQUE SCENE: it replaces the picture, so the root never fades out (lessons
 * 109), and everything composes left of SAFE_X because the live camera bubble
 * owns the right of the stage (lessons 51, 187).
 */
export type HandoffProps = {
  eyebrow?: string;
  /** seconds into the slot for [built, handed over, running forever] */
  beats?: [number, number, number];
};

const SAFE_X = safeX(2620);
const CX = SAFE_X / 2;
const LX = 470, RX = SAFE_X - 470;      // the two station centres
const CY = 1090;
const R = 196;

const ease = (x: number) => (x < 0.5 ? 4 * x ** 3 : 1 - Math.pow(-2 * x + 2, 3) / 2);

/** a squared-off station: this brand has no rounded corners */
const Station: React.FC<{
  x: number; label: string; sub: string; logo: string; lit: number; busy: number;
}> = ({x, label, sub, logo, lit, busy}) => (
  <>
    <div style={{
      position: "absolute", left: x - R, top: CY - R, width: R * 2, height: R * 2,
      border: `${(5 + lit * 4).toFixed(1)}px solid ${lit > 0.5 ? C.accentLit : "rgba(250,250,250,.20)"}`,
      background: `rgba(9,6,6,${(0.55 + lit * 0.35).toFixed(2)})`,
      boxShadow: lit > 0.05 ? `0 0 ${(50 * lit).toFixed(0)}px ${C.accent}55` : "none",
      display: "flex", alignItems: "center", justifyContent: "center",
      // BUSY is the station's own rhythm, scaled so it never becomes a wobble
      transform: `scale(${(1 + busy * 0.035).toFixed(4)})`,
    }}>
      <Img src={staticFile(`logos/${logo}`)}
           style={{width: R * 1.42, height: R * 1.42, objectFit: "contain",
                   opacity: 0.35 + lit * 0.65}} />
    </div>
    <div style={{
      position: "absolute", left: x - 420, top: CY + R + 54, width: 840,
      textAlign: "center", fontFamily: FONT_HEAD, fontWeight: 900,
      fontSize: 74, letterSpacing: "-.02em",
      color: lit > 0.5 ? C.paper : "rgba(250,250,250,.52)",
    }}>{label}</div>
    <div style={{
      position: "absolute", left: x - 420, top: CY + R + 146, width: 840,
      textAlign: "center", fontFamily: FONT_BODY, fontWeight: 700,
      fontSize: 38, letterSpacing: ".02em", color: C.mute,
    }}>{sub}</div>
  </>
);

export const Handoff: React.FC<HandoffProps> = ({
  eyebrow = "The whole game", beats = [0.6, 4.4, 8.0],
}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const t = frame / fps;
  const [bBuild, bHand, bRun] = beats;

  const head = spring({frame, fps, config: {damping: 20, mass: 0.85, stiffness: 130}});

  // THE ONE QUANTITY
  const pass = ease(interpolate(t, [bHand, bRun], [0, 1],
    {extrapolateLeft: "clamp", extrapolateRight: "clamp"}));

  // the builder works in BURSTS and stops once it has handed over
  const building = interpolate(t, [bBuild, bHand], [1, 0],
    {extrapolateLeft: "clamp", extrapolateRight: "clamp"});
  const burst = Math.max(0, Math.sin(t * 7.5)) * building * (1 - pass);
  // the operator ticks EVENLY, and keeps going after the scene settles
  const running = interpolate(t, [bHand, bRun], [0, 1],
    {extrapolateLeft: "clamp", extrapolateRight: "clamp"});
  const tick = Math.max(0, Math.sin(t * 2.2)) * running;

  // THE OBJECT TRAVELS ABOVE THE STATIONS, never across them. It used to arc
  // by 150px from the station centre line, which put the white block straight
  // on top of the Claude mark at both ends: "the white square is literally on
  // top of the claude code logo". It now starts and ends clear of the boxes and
  // rises from there, so it is only ever over empty field.
  const ox = LX + (RX - LX) * pass;
  const CLEAR = R + 150;                            // above the station's top edge
  const lift = CLEAR + Math.sin(pass * Math.PI) * 190;
  const born = ease(interpolate(t, [bBuild, bBuild + 0.6], [0, 1],
    {extrapolateLeft: "clamp", extrapolateRight: "clamp"}));

  return (
    <AbsoluteFill>
      <Bg />

      <div style={{position: "absolute", left: 190, top: 250}}>
        <Eyebrow on={head}>{eyebrow}</Eyebrow>
      </div>

      {/* the rail the object travels along */}
      <div style={{
        position: "absolute", left: LX, top: CY - 3, width: RX - LX, height: 6,
        background: "rgba(250,250,250,.10)",
      }} />
      <div style={{
        position: "absolute", left: LX, top: CY - 3, width: (RX - LX) * pass, height: 6,
        background: C.accent, boxShadow: `0 0 26px ${C.accent}`,
      }} />

      <Station x={LX} label="CLAUDE CODE" sub="at your keyboard, in bursts"
               logo="claude_code_trim.png" lit={1 - pass * 0.72} busy={burst} />
      <Station x={RX} label="HERMES AGENT" sub="on a server, forever"
               logo="hermes_agent_trim.png" lit={0.28 + pass * 0.72} busy={tick} />

      {/* THE THING THAT WAS BUILT */}
      {born > 0.01 && (
        <div style={{
          position: "absolute", left: ox - 78, top: CY - 78 - lift,
          width: 156, height: 156,
          background: C.paper,
          transform: `scale(${born.toFixed(3)}) rotate(${(pass * 24).toFixed(1)}deg)`,
          boxShadow: `0 0 60px rgba(250,250,250,.35)`,
        }} />
      )}

      {/* the word for what is happening, stated once, at the moment it happens */}
      <div style={{
        position: "absolute", left: CX - 700, top: CY - 330, width: 1400,
        textAlign: "center", fontFamily: FONT_HEAD, fontWeight: 900,
        fontSize: 92, letterSpacing: "-.02em", color: C.accentLit,
        opacity: Math.sin(Math.min(1, pass * 1.15) * Math.PI) * 0.95,
      }}>THE HANDOFF</div>

      <Grain />
    </AbsoluteFill>
  );
};
