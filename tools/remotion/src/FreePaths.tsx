/**
 * "Free hosted models have caps... The only genuinely uncapped free path is
 *  running the weights on your own local machine... there's no meter at all."
 *
 * The honest catch of section 2, and it is only honest if you can SEE the
 * difference between the three paths. So all three run the same workload at
 * the same time and you watch what happens to each.
 *
 * The one continuous quantity is USE - the same job running on all three
 * lanes. Everything derives from it: how far each meter has filled, when the
 * capped lane hits its wall and goes cold, the money ticking up on the paid
 * lane, and the fact that the local lane has no meter to fill at all. Between
 * beats the meters are still moving, so it is a mechanism rather than three
 * labelled boxes (lessons 172).
 *
 * Opaque full frame: no root fade (lessons 109), nothing at x >= SAFE_X.
 */
import React from "react";
import {AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig} from "remotion";
import {Bg, Grain, Eyebrow} from "./Bg";
import {C, FONT_BODY, FONT_HEAD} from "./theme";
import {safeX} from "./stillsafe";

export type FreePathsProps = {
  eyebrow: string;
  lanes: {
    name: string;
    note: string;
    /** "cap" stops at a wall, "meter" costs money, "none" runs forever */
    kind: "cap" | "meter" | "none";
    /** where the wall stands, 0..1 along the lane (kind "cap" only) */
    capAt?: number;
    /** dollars per full lane (kind "meter" only) */
    rate?: number;
  }[];
  verdict: string;
  /** the headline over the lanes. It was hardcoded to one video's sentence,
   *  which is lessons 19 waiting to happen on the next project. */
  headline?: string;
  beats?: number[];
};

const SAFE_X = safeX(2740), LX = 200;
const ease = (x: number) => (x < 0.5 ? 4 * x ** 3 : 1 - Math.pow(-2 * x + 2, 3) / 2);

const LANE_L = LX + 700;
const LANE_R = SAFE_X - 470;
const LANE_W = LANE_R - LANE_L;
const TOP = 520;
const LANE_H = 386;

export const FreePaths: React.FC<FreePathsProps> = ({
  eyebrow, lanes, verdict, beats, headline = "Three ways to run it",
}) => {
  const frame = useCurrentFrame();
  const {fps, durationInFrames} = useVideoConfig();
  const t = frame / fps;
  const at = (i: number, d: number) => (beats && beats[i] !== undefined ? beats[i] : d);

  const head = spring({frame, fps, config: {damping: 22, mass: 0.9, stiffness: 120}});

  // THE ONE CONTINUOUS QUANTITY: how much work has been asked of all three.
  const START = at(0, 0.7);
  // The workload fills the WHOLE composition rather than a fixed nine seconds.
  // A mechanism that finishes early and then holds is a diagram (lessons 172),
  // and the length of the scene is decided by the sentence it plays under.
  const RUN = Math.max(4.0, durationInFrames / fps - START - 0.9);
  const use = interpolate(t, [START, START + RUN], [0, 1],
    {extrapolateLeft: "clamp", extrapolateRight: "clamp"});

  const arrive = (i: number) =>
    ease(interpolate(t, [at(i, 0.35 + i * 0.30), at(i, 0.35 + i * 0.30) + 0.6], [0, 1],
      {extrapolateLeft: "clamp", extrapolateRight: "clamp"}));

  // The verdict lands on the words that state it, when they are measured.
  // BEATS PAST THE LAST LANE ARE THE VERDICT: `at(lanes.length, ...)` is the
  // same index rule the lanes use, so a caller does not have to learn a second
  // convention. Without this the verdict is pinned to START + 7.0 and drifts
  // out of step with the sentence on any scene that is not exactly that long.
  const vAt = at(lanes.length, START + 7.0);
  const verdictOn = ease(interpolate(t, [vAt, vAt + 0.9], [0, 1],
    {extrapolateLeft: "clamp", extrapolateRight: "clamp"}));

  return (
    <AbsoluteFill>
      <Bg />

      <div style={{position: "absolute", left: LX, top: 230}}>
        <Eyebrow on={head}>{eyebrow}</Eyebrow>
      </div>
      <div style={{
        position: "absolute", left: LX, top: 300, width: SAFE_X - LX,
        opacity: head,
        fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 112, letterSpacing: -2,
        color: C.paper, textShadow: "0 6px 34px rgba(0,0,0,.9)",
      }}>{headline}</div>

      {lanes.map((ln, i) => {
        const on = arrive(i);
        if (on < 0.004) return null;
        const y = TOP + i * LANE_H;
        const cap = ln.capAt ?? 1;
        const fill = ln.kind === "cap" ? Math.min(use, cap) : use;
        const blocked = ln.kind === "cap" && use >= cap;
        const spend = ln.kind === "meter" ? (ln.rate ?? 0) * use : 0;
        // the head of the lane is where the work has actually reached
        const headX = LANE_L + LANE_W * fill;

        return (
          <React.Fragment key={ln.name}>
            {/* name and note */}
            <div style={{
              position: "absolute", left: LX, top: y + 34, width: LANE_L - LX - 50,
              opacity: on, transform: `translateX(${((1 - on) * -30).toFixed(1)}px)`,
            }}>
              <div style={{
                fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 74, lineHeight: "80px",
                color: blocked ? "rgba(250,250,250,.55)" : C.paper, letterSpacing: -1,
              }}>{ln.name}</div>
              <div style={{
                fontFamily: FONT_BODY, fontSize: 40, fontWeight: 700, marginTop: 16,
                letterSpacing: ".12em", textTransform: "uppercase",
                color: ln.kind === "none" ? C.accentLit : "rgba(250,250,250,.50)",
              }}>{ln.note}</div>
            </div>

            {/* the lane */}
            <div style={{
              position: "absolute", left: LANE_L, top: y + 76, width: LANE_W, height: 100,
              background: "rgba(250,250,250,.06)",
              border: "3px solid rgba(250,250,250,.14)", opacity: on,
            }} />
            <div style={{
              position: "absolute", left: LANE_L + 3, top: y + 79,
              width: Math.max(0, LANE_W * fill - 6), height: 94,
              background: blocked
                ? "repeating-linear-gradient(58deg, rgba(198,12,12,.55) 0px, rgba(198,12,12,.55) 6px, transparent 6px, transparent 26px)"
                : C.accent,
              boxShadow: blocked ? "none" : `0 0 34px ${C.accent}88`,
              opacity: on,
            }} />

            {/* the wall a capped tier runs into */}
            {ln.kind === "cap" ? (
              <>
                <div style={{
                  position: "absolute", left: LANE_L + LANE_W * cap - 8, top: y + 44,
                  width: 16, height: 166, background: "rgba(250,250,250,.85)",
                  opacity: on,
                  boxShadow: blocked ? `0 0 ${40 + Math.abs(Math.sin(t * 5)) * 40}px ${C.accent}` : "none",
                }} />
                <div style={{
                  position: "absolute", left: LANE_L + LANE_W * cap - 110, top: y + 224,
                  width: 320, opacity: on,
                  fontFamily: FONT_BODY, fontSize: 40, fontWeight: 800,
                  letterSpacing: ".16em", textTransform: "uppercase",
                  color: blocked ? C.accentLit : "rgba(250,250,250,.42)",
                }}>{blocked ? "rate limited" : "unpublished cap"}</div>
              </>
            ) : null}

            {/* a meter that costs money */}
            {ln.kind === "meter" ? (
              <div style={{
                position: "absolute", left: LANE_R + 76, top: y + 76,
                width: 380, height: 100, opacity: on,
                display: "flex", alignItems: "center",
                fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 72,
                color: C.paper, fontVariantNumeric: "tabular-nums",
              }}>${spend.toFixed(2)}</div>
            ) : null}

            {/* no meter at all - the whole point of the local lane */}
            {ln.kind === "none" ? (
              <div style={{
                position: "absolute", left: LANE_R + 76, top: y + 76,
                width: 380, height: 100, opacity: on,
                display: "flex", alignItems: "center",
                fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 64,
                color: C.accentLit, textShadow: `0 0 40px ${C.accent}88`,
              }}>no meter</div>
            ) : null}

            {/* the job's head, still moving */}
            {!blocked ? (
              <div style={{
                position: "absolute", left: headX - 27, top: y + 99, width: 54, height: 54,
                background: C.accentLit, transform: "rotate(45deg)", opacity: on,
                boxShadow: `0 0 40px ${C.accent}`,
              }} />
            ) : null}
          </React.Fragment>
        );
      })}

      <div style={{
        position: "absolute", left: LX, bottom: 104, width: SAFE_X - LX,
        opacity: verdictOn,
      }}>
        <div style={{height: 8, width: 170, background: C.accent, marginBottom: 26,
                     boxShadow: `0 0 30px ${C.accent}`}} />
        <div style={{
          fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 104, lineHeight: "112px",
          color: C.paper, letterSpacing: -2, textShadow: "0 8px 40px rgba(0,0,0,.9)",
        }}>{verdict}</div>
      </div>

      <Grain />
    </AbsoluteFill>
  );
};
