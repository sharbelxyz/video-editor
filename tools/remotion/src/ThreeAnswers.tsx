import React from "react";
import {AbsoluteFill, Img, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig} from "remotion";
import {Bg, Grain, Eyebrow} from "./Bg";
import {C, FONT_BODY, FONT_HEAD} from "./theme";
import {safeX} from "./stillsafe";

/**
 * "I asked Hermes three different times to count the tokens with instructions
 *  only, and I got three completely different answers."
 *
 * The presenter asked for this beat by name on camera ("pop the three different results
 * I got"), so the evidence is REAL: three screenshots of the actual three
 * replies, not a rebuild (lessons 38 - prefer the presenter's own material to
 * anything you can draw).
 *
 * The mechanism is the same question fired three times: one prompt at the top
 * stays put and PULSES on each ask, and each ask drops a card. The numbers
 * refuse to agree, and the spread between them is drawn as a bar that keeps
 * growing - that is the continuous quantity.
 *
 * Opaque full frame; nothing at x >= SAFE_X.
 */
export type ThreeAnswersProps = {
  eyebrow: string;
  question: string;
  answers: {shot: string; value: string; note: string}[];
  verdict: string;
  beats?: number[];
};

const W = 3840, H = 2160, SAFE_X = safeX(2600);
const LX = 250;
// 3 x 755 + 2 x 36 = 2337, so the row runs 250..2587 and fills the stage.
const CARD_W = 755, CARD_H = 700, CGAP = 36;
const CY = 680;
const ease = (x: number) => (x < 0.5 ? 4 * x ** 3 : 1 - Math.pow(-2 * x + 2, 3) / 2);

export const ThreeAnswers: React.FC<ThreeAnswersProps> = ({
  eyebrow, question, answers, verdict, beats,
}) => {
  const frame = useCurrentFrame();
  const {fps, durationInFrames} = useVideoConfig();
  const t = frame / fps;
  const dur = durationInFrames / fps;
  const head = spring({frame, fps, config: {damping: 20, mass: 0.8, stiffness: 130}});

  const at = (i: number) => (beats && beats[i] != null ? beats[i] : 1.1 + i * 1.25);

  // how many have landed, as a continuous number - the disagreement bar and
  // the verdict both derive from it
  const landedF = answers.reduce(
    (a, _, i) => a + ease(interpolate(t, [at(i), at(i) + 0.55], [0, 1],
      {extrapolateLeft: "clamp", extrapolateRight: "clamp"})), 0);

  return (
    <AbsoluteFill>
      <Bg />

      <div style={{position: "absolute", left: LX, top: 250}}>
        <Eyebrow on={head}>{eyebrow}</Eyebrow>
      </div>

      {/* the question, asked once and fired three times */}
      <div style={{
        position: "absolute", left: LX, top: 330, width: SAFE_X - LX - 60, height: 150,
        background: "rgba(250,250,250,.06)", border: "3px solid rgba(250,250,250,.24)",
        opacity: head, display: "flex", alignItems: "center",
      }}>
        <div style={{
          width: 12, height: "100%",
          background: C.accent,
          boxShadow: `0 0 ${(16 + 34 * Math.max(0, 1 - (landedF % 1) * 3)).toFixed(0)}px ${C.accent}`,
        }} />
        <div style={{fontFamily: FONT_BODY, fontSize: 42, fontWeight: 700, color: C.paper,
                     padding: "0 40px"}}>{question}</div>
      </div>

      {answers.map((a, i) => {
        const t0 = at(i);
        const p = spring({frame: frame - Math.round(t0 * fps), fps,
                          config: {damping: 14, mass: 0.7, stiffness: 180}});
        if (p < 0.005) return null;
        const x = LX + i * (CARD_W + CGAP);
        return (
          <div key={i} style={{
            position: "absolute", left: x, top: CY, width: CARD_W, height: CARD_H,
            transform: `translateY(${((1 - p) * 90).toFixed(1)}px)`,
            opacity: Math.min(1, p * 1.5),
          }}>
            {/* the run number */}
            <div style={{position: "absolute", left: 0, top: -58,
                         fontFamily: FONT_BODY, fontSize: 28, fontWeight: 800,
                         letterSpacing: ".26em", textTransform: "uppercase",
                         color: "rgba(250,250,250,.46)"}}>run {i + 1}</div>

            {/* the real reply, framed */}
            <div style={{
              position: "absolute", inset: 0, background: "#F7F5F4",
              border: `4px solid ${C.accent}`,
              boxShadow: `0 24px 70px rgba(0,0,0,.7), 0 0 ${(18 + p * 30).toFixed(0)}px ${C.accent}55`,
              overflow: "hidden", display: "flex", alignItems: "center", justifyContent: "center",
            }}>
              <Img src={staticFile(`shots/${a.shot}`)}
                   style={{width: "100%", objectFit: "contain", padding: 26}} />
            </div>

            {/* the number pulled out of it, large enough to read at a glance */}
            <div style={{position: "absolute", left: 0, top: CARD_H + 26, width: CARD_W}}>
              <div style={{fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 132, lineHeight: "132px",
                           color: C.accentLit, textShadow: `0 0 46px ${C.accent}66`}}>{a.value}</div>
              <div style={{fontFamily: FONT_BODY, fontSize: 28, fontWeight: 700, marginTop: 10,
                           color: "rgba(250,250,250,.62)"}}>{a.note}</div>
            </div>
          </div>
        );
      })}

      {/* the disagreement, growing as each answer lands */}
      <div style={{position: "absolute", left: LX, top: CY + CARD_H + 250,
                   width: (SAFE_X - LX - 60) * Math.min(1, landedF / answers.length), height: 8,
                   background: `linear-gradient(90deg, ${C.accentDeep}, ${C.accentLit})`,
                   boxShadow: `0 0 40px ${C.accent}88`}} />

      <div style={{
        position: "absolute", left: LX, top: CY + CARD_H + 296, width: SAFE_X - LX - 60,
        opacity: ease(interpolate(t, [Math.min(dur - 1.4, at(answers.length - 1) + 0.7),
                                      Math.min(dur - 0.8, at(answers.length - 1) + 1.4)], [0, 1],
          {extrapolateLeft: "clamp", extrapolateRight: "clamp"})),
        fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 108, lineHeight: "116px",
        color: C.paper, textShadow: "0 6px 30px rgba(0,0,0,.9)",
      }}>{verdict}</div>

      <Grain />
    </AbsoluteFill>
  );
};
