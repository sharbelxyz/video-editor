/**
 * "The README file literally says in capital letters that there will be
 *  breaking changes."
 *
 * The review note, twice. The first version typeset the sentence in the brand's own
 * face, and the presenter came back with "I meant a screenshot from the actual readme
 * file, animated on screen." The presenter is right and it is the same rule the skill
 * already has (lessons 38): a rebuild is something I drew, a screenshot is
 * something that EXISTS. The line only carries weight because it is really
 * there, in capitals, in their own README.
 *
 * So the picture is a real crop of the README out of THEIR OWN capture at clip 2
 * source 33.6s - the moment the camera bubble is clear of the column - and
 * nothing in it is redrawn.
 *
 * Animated, not pasted (lessons 172). The one continuous quantity is the
 * READING POSITION: a scan travels down the shot, the prose it has passed goes
 * quiet, and when it reaches the capitalised clause a highlight snaps onto
 * exactly that line and holds. The push, the dimming, the highlight's width
 * and the marker's glow all come off that one number, so the shot is being
 * read rather than displayed.
 *
 * Lower-third ADD-ON: the presenter is on camera making the point, and this is a
 * ten-second aside rather than an idea that replaces the presenter. Bottom-anchored, so
 * it is correct at every shot size (lessons 102).
 */
import React from "react";
import {AbsoluteFill, Img, interpolate, spring, staticFile,
        useCurrentFrame, useVideoConfig} from "remotion";
import {C, FONT_BODY} from "./theme";

export type ReadmeQuoteProps = {
  /** file under public/ - a real screenshot, never a rebuild */
  shot: string;
  /** the shot's pixel size, so the frame keeps its aspect exactly */
  shotW: number;
  shotH: number;
  /** where the capitalised clause sits in the shot, 0..1 of its height */
  markTop: number;
  markBottom: number;
  label: string;
  note?: string;
};

const ease = (x: number) => (x < 0.5 ? 4 * x ** 3 : 1 - Math.pow(-2 * x + 2, 3) / 2);
const MONO = "ui-monospace, SFMono-Regular, Menlo, monospace";

export const ReadmeQuote: React.FC<ReadmeQuoteProps> = ({
  shot, shotW, shotH, markTop, markBottom, label, note,
}) => {
  const frame = useCurrentFrame();
  const {fps, durationInFrames, width} = useVideoConfig();
  const K = width / 3840;
  const t = frame / fps;

  const IN = spring({frame, fps, config: {damping: 23, mass: 0.95, stiffness: 125}});
  const OUT = 1 - ease(interpolate(frame, [durationInFrames - 18, durationInFrames - 5],
    [0, 1], {extrapolateLeft: "clamp", extrapolateRight: "clamp"}));
  const on = Math.min(IN * 1.3, OUT);
  if (on <= 0.004) return null;

  // THE ONE CONTINUOUS QUANTITY: how far down the shot has been read.
  const read = ease(interpolate(t, [0.55, 2.60], [0, 1],
    {extrapolateLeft: "clamp", extrapolateRight: "clamp"}));
  // the highlight snaps on once the scan reaches the clause
  const hit = ease(interpolate(read, [markTop - 0.06, markTop + 0.05], [0, 1],
    {extrapolateLeft: "clamp", extrapolateRight: "clamp"}));
  const settled = read >= 0.999;
  const pulse = settled ? Math.max(0, 1 - (t - 2.60) / 0.65) : 0;

  // the shot fills the width it is given and keeps its aspect
  // Sized so the STRIP'S TOP clears the safe line. A lower third is bounded by
  // how tall it is, not by how wide: at 3180 the shot's top measured y=1440 and
  // the graphics gate failed it for reaching into the head region. The note
  // moved up beside the label for the same reason (lessons 102, 103).
  const BOX_W = 2760 * K;
  const BOX_H = (BOX_W * shotH) / shotW;
  // a slow push, so a still frame is never actually still
  const push = 1.0 + 0.022 * ease(interpolate(t, [0, durationInFrames / fps],
    [0, 1], {extrapolateLeft: "clamp", extrapolateRight: "clamp"}));

  return (
    <AbsoluteFill>
      <div style={{
        position: "absolute", left: 150 * K, bottom: 92 * K,
        opacity: on,
        transform: `translateY(${(1 - IN) * 46 * K}px)`,
      }}>
        {/* what it is, set the way a filename is set */}
        <div style={{display: "flex", alignItems: "center", gap: 22 * K,
                     marginBottom: 24 * K, width: BOX_W}}>
          <div style={{
            padding: `${10 * K}px ${26 * K}px`, background: C.accent,
            fontFamily: MONO, fontSize: 40 * K, color: C.paper,
          }}>{label}</div>
          {note ? (
            <div style={{
              opacity: hit * 0.95, whiteSpace: "nowrap",
              fontFamily: FONT_BODY, fontSize: 34 * K, fontWeight: 700,
              letterSpacing: ".16em", textTransform: "uppercase", color: C.accentLit,
            }}>{note}</div>
          ) : null}
          <div style={{
            flex: 1, height: 2 * K,
            background: `linear-gradient(90deg, ${C.accentLit}66, transparent)`,
            transform: `scaleX(${IN.toFixed(3)})`, transformOrigin: "left",
          }} />
        </div>

        {/* THE REAL SCREENSHOT */}
        <div style={{
          position: "relative", width: BOX_W, height: BOX_H, overflow: "hidden",
          border: `${4 * K}px solid ${hit > 0.5 ? C.accent : "rgba(250,250,250,.26)"}`,
          boxShadow: hit > 0.5
            ? `0 0 ${60 + pulse * 90}px ${C.accent}55, 0 ${16 * K}px ${70 * K}px rgba(0,0,0,.85)`
            : `0 ${16 * K}px ${70 * K}px rgba(0,0,0,.85)`,
          background: "#fff",
        }}>
          <Img src={staticFile(shot)}
               style={{width: "100%", height: "100%", objectFit: "cover",
                       transform: `scale(${push.toFixed(4)})`, transformOrigin: "50% 70%"}} />

          {/* everything the scan has already passed goes quiet */}
          <div style={{
            position: "absolute", left: 0, top: 0, width: "100%",
            height: `${read * 100}%`,
            background: "rgba(4,3,3,.34)",
          }} />
          {/* the scan itself */}
          {!settled ? (
            <div style={{
              position: "absolute", left: 0, top: `${read * 100}%`,
              width: "100%", height: 5 * K, background: C.accentLit,
              boxShadow: `0 0 ${34 * K}px ${C.accent}`,
            }} />
          ) : null}

          {/* THE CLAUSE. The highlight lands on the real pixels of the real
              sentence, which is the whole reason for using a screenshot. */}
          <div style={{
            position: "absolute",
            left: 0, top: `${markTop * 100}%`,
            width: `${hit * 100}%`,
            height: `${(markBottom - markTop) * 100}%`,
            background: `rgba(255,61,51,${0.20 + pulse * 0.10})`,
            borderLeft: `${6 * K}px solid ${C.accentLit}`,
            boxShadow: `inset 0 0 ${40 * K}px rgba(255,61,51,.30)`,
          }} />
          {/* and it is un-dimmed, so it is the only lit thing at the end */}
          {hit > 0.02 ? (
            <div style={{
              position: "absolute", left: 0, top: `${markTop * 100}%`,
              width: `${hit * 100}%`, height: `${(markBottom - markTop) * 100}%`,
              overflow: "hidden",
            }}>
              <Img src={staticFile(shot)}
                   style={{position: "absolute", width: BOX_W, height: BOX_H,
                           left: 0, top: -BOX_H * markTop,
                           objectFit: "cover",
                           transform: `scale(${push.toFixed(4)})`,
                           transformOrigin: "50% 70%"}} />
              <div style={{position: "absolute", inset: 0,
                           background: `rgba(255,61,51,${0.16 + pulse * 0.10})`}} />
            </div>
          ) : null}
        </div>

      </div>
    </AbsoluteFill>
  );
};
