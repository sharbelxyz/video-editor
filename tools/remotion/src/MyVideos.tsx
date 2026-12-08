import React from "react";
import {AbsoluteFill, Img, interpolate, staticFile, useCurrentFrame, useVideoConfig} from "remotion";
import {C, FONT_HEAD} from "./theme";

/**
 * "I've literally had to make setup videos before to show people how to set up
 *  that AI agent."
 *
 * The receipts, either side of the presenter's face: the presenter's OWN two setup videos, real
 * thumbnails and real titles. The presenter is making a claim about their own history, and
 * the proof exists on the channel - so show it rather than say it.
 *
 * ALPHA ADD-ON, deliberately. A full-frame scene would cut away from the presenter at the
 * exact moment the presenter is making a personal claim, and the point is that these sit
 * BESIDE the presenter while the presenter says it. They take the two columns either side of a
 * centred talking head and never enter x 1280..2600, which is where the presenter's head
 * and shoulders are.
 *
 * NO VIEW COUNTS. On someone else's video a count is evidence of what the
 * internet thinks; on their own it is a brag or an apology depending on the
 * number, and neither is the point being made.
 */
export type MyVideosProps = {
  items: {file: string; title: string}[];
  /** seconds into the slot at which each card lands */
  beats?: number[];
};

const CARD_W = 1040;
const THUMB_H = Math.round(CARD_W * 9 / 16);
const SLOTS = [
  {x: 130, y: 620},
  {x: 3840 - 130 - CARD_W, y: 620},
];

const ease = (x: number) => (x < 0.5 ? 4 * x ** 3 : 1 - Math.pow(-2 * x + 2, 3) / 2);

export const MyVideos: React.FC<MyVideosProps> = ({items, beats}) => {
  const frame = useCurrentFrame();
  const {fps, durationInFrames} = useVideoConfig();
  const t = frame / fps;
  const out = 1 - ease(interpolate(frame,
    [durationInFrames - 14, durationInFrames - 4], [0, 1],
    {extrapolateLeft: "clamp", extrapolateRight: "clamp"}));

  return (
    <AbsoluteFill style={{opacity: out}}>
      {items.slice(0, 2).map((v, i) => {
        const at = beats?.[i] ?? 0.25 + i * 0.5;
        const p = ease(interpolate(t, [at, at + 0.46], [0, 1],
          {extrapolateLeft: "clamp", extrapolateRight: "clamp"}));
        if (p <= 0.004) return null;
        const s = SLOTS[i];
        const fromLeft = i === 0;
        return (
          <div key={v.file} style={{
            position: "absolute", left: s.x, top: s.y, width: CARD_W,
            opacity: Math.min(1, p * 1.5),
            transform: `translateX(${((1 - p) * (fromLeft ? -60 : 60)).toFixed(1)}px) `
                     + `scale(${(0.9 + p * 0.1).toFixed(3)})`,
          }}>
            <div style={{
              width: CARD_W, height: THUMB_H, overflow: "hidden",
              border: `4px solid ${C.accentLit}`,
              boxShadow: "0 26px 80px rgba(0,0,0,.72)",
              background: "#0b0808",
            }}>
              <Img src={staticFile(`mine/${v.file}`)}
                   style={{width: "100%", height: "100%", objectFit: "cover"}} />
            </div>
            <div style={{
              marginTop: 20, fontFamily: FONT_HEAD, fontWeight: 900,
              fontSize: 46, lineHeight: "54px", color: C.paper,
              textShadow: "0 6px 54px rgba(5,4,4,.62), 0 2px 26px rgba(5,4,4,.40)",
            }}>{v.title}</div>
          </div>
        );
      })}
    </AbsoluteFill>
  );
};
