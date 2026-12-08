import React from "react";
import {AbsoluteFill, Img, interpolate, staticFile, useCurrentFrame, useVideoConfig} from "remotion";
import {Bg, Grain} from "./Bg";
import {C, FONT_BODY, FONT_HEAD} from "./theme";
import {safeX} from "./stillsafe";

/**
 * "Half the videos are selling you the dream. The other half are dunking on it."
 *
 * REAL videos, real titles, real view counts, pulled from YouTube. Drawing an
 * abstract "opinion split" here would be the exact failure the copy rules
 * describe: the viewer has seen this wall, they live on this platform, and any
 * invented version reads as a diagram about the internet rather than the
 * internet. So show what is actually there.
 *
 * ONE CONTINUOUS QUANTITY (lessons 172): which half of the platform is on
 * screen. The first wall builds, holds, and is then PUSHED OFF by the second
 * arriving from the right - a swap, not a crossfade, because the point is that
 * these are two opposed populations and not a blend.
 *
 * Right of SAFE_X belongs to the live camera bubble, so the grid composes into
 * what is left of the stage (lessons 51).
 *
 * OPAQUE scene: it replaces the picture, so the root never fades out - a root
 * fade on the b-roll path renders as a fade to black (lessons 109).
 */
export type WallCard = {file: string; title: string; ch: string; views: number};
export type VideoWallProps = {
  /** kept for compatibility; the wall carries itself and prints no header */
  eyebrow?: string;
  left: {label: string; cards: WallCard[]};
  right: {label: string; cards: WallCard[]};
  /** seconds into the slot for [first wall arrives, its label, the swap] */
  beats?: [number, number, number];
};

const W = 3840, H = 2160;
const SAFE_X = safeX(2620);
const MARGIN = 190;
const COLS = 3;
const GAP = 46;
const CARD_W = Math.floor((SAFE_X - MARGIN * 2 - GAP * (COLS - 1)) / COLS);
const THUMB_H = Math.round(CARD_W * 9 / 16);
const CARD_H = THUMB_H + 128;
// THE GRID IS CENTRED, not hung from a fixed top. It used to start at y=430 to
// clear a header; with the header gone that left the block sitting 90px high in
// the frame - measured, not imagined: its centre came out at y=990 against a
// frame centre of 1080.
const gridTop = (n: number) => {
  const rows = Math.ceil(n / COLS);
  const h = rows * CARD_H + (rows - 1) * GAP;
  return Math.round((2160 - h) / 2);
};

const ease = (x: number) => (x < 0.5 ? 4 * x ** 3 : 1 - Math.pow(-2 * x + 2, 3) / 2);
const views = (n: number) =>
  n >= 1e6 ? `${(n / 1e6).toFixed(1)}M views`
    : n >= 1e3 ? `${Math.round(n / 1e3)}K views` : `${n} views`;

const Card: React.FC<{c: WallCard; p: number; cold: boolean}> = ({c, p, cold}) => (
  <div style={{
    width: CARD_W,
    opacity: Math.min(1, p * 1.5) * (cold ? 0.5 : 1),
    transform: `translateY(${((1 - p) * 46).toFixed(1)}px) scale(${(0.94 + p * 0.06).toFixed(3)})`,
  }}>
    <div style={{
      width: CARD_W, height: THUMB_H, overflow: "hidden",
      background: "#0b0808",
      border: `3px solid ${cold ? "rgba(250,250,250,.12)" : "rgba(250,250,250,.22)"}`,
      boxShadow: cold ? "none" : "0 18px 54px rgba(0,0,0,.65)",
      // grayscale on the cold wall, so the two populations read apart at a
      // glance without either being illegible
      filter: cold ? "grayscale(1) brightness(0.8)" : "saturate(0.92)",
    }}>
      <Img src={staticFile(`wall/${c.file}`)}
           style={{width: "100%", height: "100%", objectFit: "cover"}} />
    </div>
    <div style={{
      marginTop: 16, fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 34,
      lineHeight: "42px", color: C.paper, height: 84, overflow: "hidden",
    }}>{c.title}</div>
    <div style={{
      marginTop: 4, fontFamily: FONT_BODY, fontWeight: 700, fontSize: 26,
      color: C.mute, letterSpacing: ".02em",
    }}>{c.ch}  ·  {views(c.views)}</div>
  </div>
);

const Wall: React.FC<{cards: WallCard[]; t: number; at: number; dx: number; cold: boolean}> =
  ({cards, t, at, dx, cold}) => (
    <div style={{
      position: "absolute", left: MARGIN + dx, top: gridTop(cards.length),
      width: SAFE_X - MARGIN * 2,
      display: "flex", flexWrap: "wrap", gap: `${GAP}px`,
    }}>
      {cards.map((c, i) => {
        // fast stagger: a wall is a population arriving, not nine entrances
        const p = ease(interpolate(t, [at + i * 0.055, at + i * 0.055 + 0.34],
          [0, 1], {extrapolateLeft: "clamp", extrapolateRight: "clamp"}));
        if (p <= 0.004) return null;
        return <Card key={c.file} c={c} p={p} cold={cold} />;
      })}
    </div>
  );

export const VideoWall: React.FC<VideoWallProps> = ({
  left, right, beats = [0.3, 1.6, 4.6],
}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const t = frame / fps;
  const [bOne, , bTwo] = beats;   // the middle beat labelled the header, which is gone

  // THE SWAP is the mechanism. The first wall leaves to the left as the second
  // pushes in from the right, both driven by one eased quantity.
  const swap = ease(interpolate(t, [bTwo, bTwo + 0.72], [0, 1],
    {extrapolateLeft: "clamp", extrapolateRight: "clamp"}));
  const span = SAFE_X - MARGIN;

  const showLeft = swap < 0.995;

  return (
    <AbsoluteFill>
      <Bg />

      <AbsoluteFill style={{overflow: "hidden"}}>
        {showLeft && (
          <Wall cards={left.cards} t={t} at={bOne} dx={-swap * span} cold={swap > 0.02} />
        )}
        {swap > 0.005 && (
          <Wall cards={right.cards} t={t} at={bTwo + 0.30}
                dx={(1 - swap) * span} cold={false} />
        )}
      </AbsoluteFill>

      <Grain />
    </AbsoluteFill>
  );
};
