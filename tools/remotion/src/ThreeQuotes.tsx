/**
 * The same question asked three times, answered three different ways.
 *
 * This is the proof for "if there is exactly one right way, have it write
 * code": the presenter asks Hermes what to charge for a video in three separate threads
 * and gets three different numbers. The real screen recording shows it, but
 * the middle of that recording also carries other people's rates, so the shot
 * is replaced here for the seconds where it would expose them.
 *
 * Right of SAFE_X belongs to the camera bubble. Nothing draws into it.
 */
import React from "react";
import {AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig} from "remotion";
import {Bg, Grain} from "./Bg";
import {C, FONT_BODY, FONT_HEAD} from "./theme";
import {safeX} from "./stillsafe";

export type ThreeQuotesProps = {
  question: string;
  rows: {tag: string; value: string; note: string}[];
  verdict?: string;
  /** seconds into the slot at which each row lands */
  beats?: number[];
  step?: number;
  lead?: number;
};

// THE ONLY SCENE IN THIS FILM THAT NEVER CARRIES THE CAMERA BUBBLE.
//
// Every other full-frame scene replaces a shot of the presenter's FACE, so the cutters draw
// a live circular cut of the presenter into the reserved right-hand column. This one
// replaces a SCREEN RECORDING - clip 4's pieces are cam=false - and there is no
// camera of the presenter rolling at that moment to cut from, so no bubble is drawn and
// reserving space for one just leaves an empty column a third of the frame
// wide. Measured on the first build: ink stopped at x=2195 of 3840.
// So this composition owns the whole frame.
const W = 3840, H = 2160, SAFE_X = safeX(3560);
const STAGE_CX = SAFE_X / 2;

export const ThreeQuotes: React.FC<ThreeQuotesProps> = ({
  question, rows, verdict, beats, step = 1.9, lead = 0.35,
}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const t = frame / fps;
  const head = spring({frame, fps, config: {damping: 20, mass: 0.8, stiffness: 130}});
  const at = (i: number) => (beats && beats[i] !== undefined ? beats[i] : lead + i * step);

  // the verdict lands a beat after the last row
  const vAt = at(rows.length - 1) + 1.15;
  const vOn = spring({frame: frame - Math.round(vAt * fps), fps,
                      config: {damping: 18, mass: 0.9, stiffness: 140}});

  return (
    <AbsoluteFill>
      <Bg />

      {/* the question, asked once */}
      <div style={{
        position: "absolute", top: 214, left: 0, width: SAFE_X,
        textAlign: "center", opacity: head,
        transform: `translateY(${(1 - head) * -26}px)`,
      }}>
        <div style={{
          fontFamily: FONT_BODY, fontSize: 40, letterSpacing: ".34em",
          paddingLeft: ".34em", color: C.accentLit, fontWeight: 700,
        }}>ONE QUESTION, ASKED THREE TIMES</div>
        <div style={{
          fontFamily: FONT_HEAD, fontSize: 92, lineHeight: 1.12, color: C.paper,
          marginTop: 26, padding: "0 240px", fontWeight: 900,
        }}>“{question}”</div>
      </div>

      {/* the three answers */}
      {rows.map((r, i) => {
        const p = spring({frame: frame - Math.round(at(i) * fps), fps,
                          config: {damping: 14, mass: 0.7, stiffness: 190}});
        if (p < 0.01) return null;
        const y = 640 + i * 356;
        return (
          <div key={i} style={{
            position: "absolute", top: y, left: STAGE_CX - 1500, width: 3000,
            display: "flex", alignItems: "center", gap: 54,
            background: "rgba(8,6,6,.88)",
            borderLeft: `12px solid ${C.accent}`,
            padding: "38px 56px",
            opacity: Math.min(1, p * 1.4),
            transform: `translateX(${((1 - Math.min(1, p)) * -46).toFixed(1)}px)`,
          }}>
            <div style={{
              fontFamily: FONT_BODY, fontSize: 34, letterSpacing: ".22em",
              paddingLeft: ".22em", color: C.mute, fontWeight: 700,
              minWidth: 300,
            }}>{r.tag}</div>
            <div style={{
              fontFamily: FONT_HEAD, fontSize: 176, lineHeight: 1,
              color: C.paper, fontWeight: 900, minWidth: 640,
            }}>{r.value}</div>
            <div style={{
              fontFamily: FONT_BODY, fontSize: 40, lineHeight: 1.25,
              color: C.mute, fontWeight: 500,
            }}>{r.note}</div>
          </div>
        );
      })}

      {/* the verdict */}
      {verdict && vOn > 0.01 && (
        <div style={{
          position: "absolute", top: 1790, left: 0, width: SAFE_X,
          textAlign: "center", opacity: Math.min(1, vOn * 1.3),
          transform: `translateY(${(1 - Math.min(1, vOn)) * 22}px)`,
        }}>
          <div style={{
            display: "inline-block", background: C.accent, padding: "26px 62px",
            fontFamily: FONT_HEAD, fontSize: 76, color: C.paper, fontWeight: 900,
            letterSpacing: ".02em",
          }}>{verdict}</div>
        </div>
      )}

      <Grain />
    </AbsoluteFill>
  );
};
