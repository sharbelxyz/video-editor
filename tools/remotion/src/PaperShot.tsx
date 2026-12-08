/**
 * "There is a formal paper behind it and a framework called Cordis, but I am
 *  not going to read a paper to you."
 *
 * The review note at 1:34: show the paper rather than the link. So the real first
 * page is on screen - rasterised from the PDF, not redrawn - and the two ideas
 * that actually matter are pulled out of its abstract beside it.
 *
 * The pull-outs are the paper's own words, and they are the two things the presenter says
 * on camera in the presenter's own words thirty seconds earlier: "every component declares
 * what it needs" is spatial composability, and "the runtime keeps the undo for
 * every change it makes" is temporal composability. Putting the paper's
 * sentences next to the presenter's makes the claim checkable instead of decorative.
 *
 * The mechanism (lessons 172): the page ARRIVES and is READ. One continuous
 * quantity - how far a reading line has travelled down it - and the pull-outs
 * light as it passes the paragraph each came from, so it is a document being
 * gone through rather than a still.
 *
 * Opaque full frame: no root fade (lessons 109), nothing at x >= SAFE_X.
 */
import React from "react";
import {AbsoluteFill, Img, interpolate, spring, staticFile,
        useCurrentFrame, useVideoConfig} from "remotion";
import {Bg, Grain, Eyebrow} from "./Bg";
import {C, FONT_BODY, FONT_HEAD} from "./theme";
import {safeX} from "./stillsafe";

export type PaperShotProps = {
  eyebrow: string;
  page: string;                      // file under public/
  title: string;
  authors: string;
  venueBits: string[];               // pages, framework, licence…
  pulls: {tag: string; line: string}[];
  beats?: number[];
};

const SAFE_X = safeX(2740), LX = 190;
const ease = (x: number) => (x < 0.5 ? 4 * x ** 3 : 1 - Math.pow(-2 * x + 2, 3) / 2);

// the page sits left, the pull-outs right of it, all inside the stage
const PAGE_W = 880;
const PAGE_T = 560;   // clear of a two-line title
const PAGE_H = Math.round((PAGE_W * 2573) / 1819);

export const PaperShot: React.FC<PaperShotProps> = ({
  eyebrow, page, title, authors, venueBits, pulls, beats,
}) => {
  const frame = useCurrentFrame();
  const {fps, durationInFrames} = useVideoConfig();
  const t = frame / fps;
  const at = (i: number, d: number) => (beats && beats[i] !== undefined ? beats[i] : d);

  const head = spring({frame, fps, config: {damping: 22, mass: 0.9, stiffness: 120}});
  const arrive = ease(interpolate(t, [0.15, 0.95], [0, 1],
    {extrapolateLeft: "clamp", extrapolateRight: "clamp"}));

  // THE ONE CONTINUOUS QUANTITY: how far down the page has been read.
  const total = durationInFrames / fps;
  const read = ease(interpolate(t, [at(0, 0.8), total - 0.8], [0, 1],
    {extrapolateLeft: "clamp", extrapolateRight: "clamp"}));
  const lineY = PAGE_T + PAGE_H * read;

  const COL_X = LX + PAGE_W + 110;
  const COL_W = SAFE_X - COL_X;

  return (
    <AbsoluteFill>
      <Bg />

      <div style={{position: "absolute", left: LX, top: 210}}>
        <Eyebrow on={head}>{eyebrow}</Eyebrow>
      </div>
      <div style={{
        position: "absolute", left: LX, top: 276, width: SAFE_X - LX,
        opacity: head,
        fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 78, lineHeight: "88px",
        letterSpacing: -1, color: C.paper, textShadow: "0 6px 34px rgba(0,0,0,.9)",
      }}>{title}</div>

      {/* the real page, in the brand frame the hook shots use */}
      <div style={{
        position: "absolute", left: LX, top: PAGE_T, width: PAGE_W, height: PAGE_H,
        opacity: arrive,
        transform: `translateY(${((1 - arrive) * 40).toFixed(1)}px)`,
        border: `4px solid ${C.accent}`,
        boxShadow: `0 30px 90px rgba(0,0,0,.8), 0 0 70px ${C.accent}33`,
        overflow: "hidden", background: "#fff",
      }}>
        <Img src={staticFile(page)}
             style={{width: "100%", height: "100%", objectFit: "cover",
                     objectPosition: "top center",
                     filter: "saturate(0.15) contrast(1.06)"}} />
        {/* the reading line, which IS the quantity */}
        <div style={{
          position: "absolute", left: 0, top: PAGE_H * read - 3,
          width: "100%", height: 6, background: C.accentLit,
          boxShadow: `0 0 40px ${C.accent}`, opacity: arrive,
        }} />
        {/* everything above the line is warmed, everything below still cold */}
        <div style={{
          position: "absolute", left: 0, top: 0, width: "100%",
          height: PAGE_H * read, background: `rgba(198,12,12,.10)`,
        }} />
      </div>

      {/* the bits that make it a real paper rather than a gesture */}
      <div style={{
        position: "absolute", left: LX, top: PAGE_T + PAGE_H + 30, width: PAGE_W,
        opacity: arrive,
        fontFamily: FONT_BODY, fontSize: 34, fontWeight: 600, lineHeight: "46px",
        color: "rgba(250,250,250,.62)",
      }}>{authors}</div>

      <div style={{
        position: "absolute", left: COL_X, top: PAGE_T, display: "flex", gap: 18,
        opacity: arrive,
      }}>
        {venueBits.map((b) => (
          <div key={b} style={{
            padding: "16px 30px", border: `3px solid ${C.accent}`,
            background: "rgba(198,12,12,.16)",
            fontFamily: FONT_BODY, fontSize: 38, fontWeight: 700, color: "#FFC0B4",
            whiteSpace: "nowrap",
          }}>{b}</div>
        ))}
      </div>

      {/* the paper's OWN sentences, lighting as the reading line passes them */}
      {pulls.map((p, i) => {
        const mark = (i + 1) / (pulls.length + 1);
        const on = ease(interpolate(read, [mark - 0.10, mark + 0.04], [0, 1],
          {extrapolateLeft: "clamp", extrapolateRight: "clamp"}));
        const y = PAGE_T + 120 + i * 470;
        return (
          <div key={p.tag} style={{position: "absolute", left: COL_X, top: y, width: COL_W}}>
            <div style={{
              height: 8, width: 130 * on, background: C.accent, marginBottom: 22,
              boxShadow: on > 0.5 ? `0 0 26px ${C.accent}` : "none",
            }} />
            <div style={{
              opacity: 0.28 + on * 0.72,
              fontFamily: FONT_BODY, fontSize: 34, fontWeight: 800,
              letterSpacing: ".20em", textTransform: "uppercase",
              color: on > 0.5 ? C.accentLit : "rgba(250,250,250,.45)",
              marginBottom: 18,
            }}>{p.tag}</div>
            <div style={{
              opacity: 0.24 + on * 0.76,
              transform: `translateX(${((1 - on) * 26).toFixed(1)}px)`,
              fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 70, lineHeight: "86px",
              letterSpacing: -1, color: C.paper,
              textShadow: "0 5px 28px rgba(0,0,0,.9)",
            }}>{p.line}</div>
          </div>
        );
      })}

      <Grain />
    </AbsoluteFill>
  );
};
