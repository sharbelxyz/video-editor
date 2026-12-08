/**
 * "DeepSeek just dropped DeepSeek Harness and it already has 190,000 stars."
 *
 * The opening claim of the video, and the thing that has to land in six
 * seconds. Every value here is read off THEIR OWN screen recording at clip 2
 * source 26.5s - deepseek-ai/deepseek-harness, 190k stars, 21.3k forks, 837
 * watching, MIT, master, 4 tags, dsh-0.1.1-rc.2 - so the graphic and the
 * footage the presenter cuts to two minutes later cannot disagree (lessons 38).
 *
 * It is a MECHANISM, not a card (lessons 172). The one continuous quantity is
 * the STAR COUNT. Everything derives from it: the counter's digits, the fill
 * climbing the star, the heat behind the number, the bar under the row, and
 * the moment the secondary stats are allowed to arrive. Between beats the
 * number is still running, so the scene is working rather than sitting still.
 *
 * REJECTED ALTERNATIVE, kept here so it is not tried a third time: this was
 * rebuilt once as a faithful copy of the GitHub page - browser chrome, the real
 * repo row, the Star button lighting as the count loads - on the reasoning that
 * a number on the page it comes from is evidence while a designed number is a
 * claim. The presenter looked at it and preferred THIS one: "I liked the star count of the
 * one before better, this one sucks." The big tabular figure is the thing the
 * hook is actually selling, and a faithful UI rebuild makes it small.
 *
 * Opaque full frame: no root fade (lessons 109), nothing at x >= SAFE_X.
 */
import React from "react";
import {AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig} from "remotion";
import {Bg, Grain, Eyebrow} from "./Bg";
import {C, FONT_BODY, FONT_HEAD} from "./theme";
import {safeX} from "./stillsafe";

export type RepoStarsProps = {
  owner: string;
  repo: string;
  description: string;
  stars: number;
  /** rendered under the counter, e.g. "21.3k forks · 837 watching · MIT" */
  meta: string[];
  eyebrow?: string;
  /** the line the whole repo turns on, pulled out of the description */
  pull?: string;
  beats?: number[];
};

const W = 3840, H = 2160, SAFE_X = safeX(2740);
const LX = 210;
const ease = (x: number) => (x < 0.5 ? 4 * x ** 3 : 1 - Math.pow(-2 * x + 2, 3) / 2);

const fmt = (n: number) =>
  n >= 1000 ? `${(n / 1000).toFixed(n >= 100000 ? 0 : 1)}k` : String(Math.round(n));

export const RepoStars: React.FC<RepoStarsProps> = ({
  owner, repo, description, stars, meta, eyebrow, pull, beats,
}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const t = frame / fps;
  const at = (i: number, d: number) => (beats && beats[i] !== undefined ? beats[i] : d);

  const head = spring({frame, fps, config: {damping: 22, mass: 0.9, stiffness: 120}});

  // THE ONE CONTINUOUS QUANTITY. Everything below is derived from `run`.
  const RUN_FROM = at(0, 0.55), RUN_FOR = 2.35;
  const run = ease(interpolate(t, [RUN_FROM, RUN_FROM + RUN_FOR], [0, 1],
    {extrapolateLeft: "clamp", extrapolateRight: "clamp"}));
  const count = Math.round(stars * run);
  const settled = run >= 0.999;

  // heat, fill and glow all come off `run` rather than off their own timers
  const heat = Math.pow(run, 1.6);
  const pulse = settled ? Math.max(0, 1 - (t - (RUN_FROM + RUN_FOR)) / 0.55) : 0;

  const metaOn = ease(interpolate(t, [RUN_FROM + RUN_FOR - 0.35, RUN_FROM + RUN_FOR + 0.45],
    [0, 1], {extrapolateLeft: "clamp", extrapolateRight: "clamp"}));
  const pullOn = ease(interpolate(t, [at(1, RUN_FROM + RUN_FOR + 0.35), at(1, RUN_FROM + RUN_FOR + 0.35) + 0.6],
    [0, 1], {extrapolateLeft: "clamp", extrapolateRight: "clamp"}));

  const STAGE_W = SAFE_X - LX;

  return (
    <AbsoluteFill>
      <Bg />

      <div style={{position: "absolute", left: LX, top: 216}}>
        <Eyebrow on={head}>{eyebrow ?? "github.com"}</Eyebrow>
      </div>

      {/* owner / repo, set the way GitHub sets it */}
      <div style={{
        position: "absolute", left: LX, top: 286, width: STAGE_W,
        opacity: Math.min(1, head * 1.4),
        transform: `translateY(${((1 - head) * 30).toFixed(1)}px)`,
        fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 132, lineHeight: "142px",
        textShadow: "0 6px 34px rgba(0,0,0,.85)",
      }}>
        <span style={{color: "rgba(250,250,250,.42)"}}>{owner} / </span>
        <span style={{color: C.paper}}>{repo}</span>
      </div>

      {/* THE COUNTER. This is the hero and it fills the stage. */}
      <div style={{
        position: "absolute", left: LX, top: 500, width: STAGE_W,
        display: "flex", alignItems: "center", gap: 76,
      }}>
        {/* the star, filling from the bottom as the count climbs */}
        <svg width={392} height={392} viewBox="0 0 100 100" style={{flex: "0 0 auto"}}>
          <defs>
            <linearGradient id="starfill" x1="0" y1="1" x2="0" y2="0">
              <stop offset={`${run * 100}%`} stopColor={C.accentLit} />
              <stop offset={`${run * 100}%`} stopColor="rgba(250,250,250,.10)" />
            </linearGradient>
          </defs>
          <path
            d="M50 6 L61.8 37.6 L95 39.6 L69.2 61 L77.6 93.4 L50 75.2 L22.4 93.4 L30.8 61 L5 39.6 L38.2 37.6 Z"
            fill="url(#starfill)"
            stroke={C.accentLit}
            strokeWidth={3.5}
            style={{filter: `drop-shadow(0 0 ${26 + heat * 60 + pulse * 70}px ${C.accent})`}}
          />
        </svg>

        <div>
          <div style={{
            fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 396, lineHeight: "396px",
            color: C.paper, letterSpacing: -8,
            fontVariantNumeric: "tabular-nums",
            textShadow: `0 0 ${40 + heat * 110 + pulse * 120}px ${C.accent}${settled ? "cc" : "88"},
                         0 10px 44px rgba(0,0,0,.9)`,
            transform: `scale(${(1 + pulse * 0.035).toFixed(4)})`,
            transformOrigin: "left center",
          }}>{fmt(count)}</div>
          <div style={{
            fontFamily: FONT_BODY, fontSize: 56, fontWeight: 800,
            letterSpacing: ".34em", textTransform: "uppercase",
            color: C.accentLit, marginTop: 10, paddingLeft: 8,
          }}>Stars</div>
        </div>
      </div>

      {/* the bar under the row, length derived from the same quantity */}
      <div style={{
        position: "absolute", left: LX, top: 1012, height: 12,
        width: STAGE_W * run, background: C.accent,
        boxShadow: `0 0 ${34 + heat * 40}px ${C.accent}`,
      }} />

      {/* secondary stats, allowed in only once the count has settled */}
      <div style={{
        position: "absolute", left: LX, top: 1076, display: "flex", gap: 30,
        opacity: metaOn,
        transform: `translateY(${((1 - metaOn) * 22).toFixed(1)}px)`,
      }}>
        {meta.map((m) => (
          <div key={m} style={{
            padding: "20px 42px",
            border: `3px solid ${C.accent}`, background: "rgba(198,12,12,.16)",
            fontFamily: FONT_BODY, fontSize: 48, fontWeight: 700, color: "#FFC0B4",
            whiteSpace: "nowrap",
          }}>{m}</div>
        ))}
      </div>

      {/* the description, as GitHub writes it */}
      <div style={{
        position: "absolute", left: LX, top: 1250, width: STAGE_W - 40,
        opacity: metaOn,
        fontFamily: FONT_BODY, fontSize: 66, fontWeight: 600, lineHeight: "88px",
        color: "rgba(250,250,250,.76)",
      }}>{description}</div>

      {/* the line the whole repo turns on */}
      {pull ? (
        <div style={{
          position: "absolute", left: LX, top: 1540, width: STAGE_W - 40,
          opacity: pullOn,
          transform: `translateX(${((1 - pullOn) * -40).toFixed(1)}px)`,
        }}>
          <div style={{height: 10, width: 230, background: C.accent, marginBottom: 36,
                       boxShadow: `0 0 34px ${C.accent}`}} />
          <div style={{
            fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 186, lineHeight: "196px",
            color: C.paper, letterSpacing: -2,
            textShadow: "0 8px 40px rgba(0,0,0,.9)",
          }}>{pull}</div>
        </div>
      ) : null}

      <Grain />
    </AbsoluteFill>
  );
};
