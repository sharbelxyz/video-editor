// 0:29 - "One upgrade made it impossible for it to fail quietly. One let it work
// without asking me. And the last one let it do five different things at once."
//
// The presenter asked for a tool unlock, three things opening one by one. The rejected
// version was three cards where a padlock glyph changed COLOUR - no mechanism,
// nothing released, nothing moved between the beats. This one has actual
// physics and never stops moving.
//
// THE MECHANISM: a charge runs along a rail. When it reaches a lock the shackle
// releases - it is under spring tension, so it flies up, overshoots by ~7% and
// settles, exactly the range the research says reads controlled rather than
// toy-like. The module ignites, its title resolves FROM BLURRED TO SHARP (the
// single most expensive-looking reveal there is, and it costs one filter), and
// only then does the rail arm the next segment. The order the presenter keeps insisting on
// is therefore visible in the mechanism rather than asserted by a caption.
//
// ONE QUANTITY per lock: `open` in 0..1. Shackle lift, shackle tilt, glow
// radius, title blur, title colour, card fill and the rail pulse are ALL read
// off it. Between beats the locked modules breathe and the charge crawls, so
// there is never a frozen frame.
import React from "react";
import {AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig} from "remotion";
import {C, FONT_BODY, FONT_HEAD} from "./theme";
import {Bg, Grain} from "./Bg";
import {safeX} from "./stillsafe";

export type UnlocksProps = {
  eyebrow: string;
  items: {n: string; title: string; sub: string}[];
  beats?: number[];
};

const SAFE_X = safeX(2784);
const CARD_W = 740, CARD_H = 1040, GAP = 130;
const TOTAL = 3 * CARD_W + 2 * GAP;
const LEFT = (SAFE_X - TOTAL) / 2;
const TOP = 560;
const RAIL_Y = TOP + CARD_H + 118;

const easeOut = (x: number) => 1 - Math.pow(1 - x, 3);
const easeIO = (x: number) => (x < 0.5 ? 4 * x ** 3 : 1 - Math.pow(-2 * x + 2, 3) / 2);
/** release with a controlled 7% overshoot, then settle */
const release = (u: number) => {
  if (u <= 0) return 0;
  if (u >= 1) return 1;
  return easeOut(u) + 0.07 * Math.sin(Math.PI * u) * (1 - u);
};

const Shackle: React.FC<{open: number; w: number}> = ({open, w}) => {
  // A SHACKLE PIVOTS, it does not levitate. The first version translated the
  // whole arc up by 30% of the lock's width, which detached it from the body
  // and read as a broken padlock rather than an open one. It now rotates about
  // the LEFT LEG's root (36,54) - the hinge a real shackle turns on - with only
  // a few px of lift, so one leg stays seated in the body throughout.
  const r = release(open);
  // NEGATIVE. SVG rotation is clockwise, so a positive swing takes the free leg
  // DOWN and across the housing - the arc passed straight through the body,
  // which is what made the release look wrong. Counter-clockwise lifts the free
  // leg up and away from the shoulder, which is what a real shackle does.
  const swing = -r * 68;                 // degrees about the left leg's root
  const lift = r * w * 0.045;            // just enough to clear the housing
  const hot = open > 0.5;
  return (
    <svg width={w} height={w} viewBox="0 0 120 120"
         style={{overflow: "visible"}}>
      <g transform={`translate(0 ${-lift}) rotate(${swing} 36 54)`}>
        <path d="M36 54 V38 a24 24 0 0 1 48 0 V54" fill="none"
              stroke={hot ? C.accentLit : "rgba(250,250,250,.5)"}
              strokeWidth={13} strokeLinecap="round" />
      </g>
      <rect x="22" y="52" width="76" height="60" rx="9"
            fill={hot ? C.accent : "rgba(250,250,250,.10)"}
            stroke={hot ? C.accentLit : "rgba(250,250,250,.38)"} strokeWidth={4} />
      <circle cx="60" cy="76" r="8" fill={hot ? C.paper : "rgba(250,250,250,.45)"} />
      <rect x="55.5" y="80" width="9" height="18" rx="3"
            fill={hot ? C.paper : "rgba(250,250,250,.45)"} />
    </svg>
  );
};

export const Unlocks: React.FC<UnlocksProps> = ({eyebrow, items, beats}) => {
  const frame = useCurrentFrame();
  const {fps, durationInFrames} = useVideoConfig();
  const t = frame / fps;
  const DUR = durationInFrames / fps;
  // same lead-in reasoning as Flywheel: the first beat is measured at 0.0s, so
  // without this the first lock is already open on frame one and the release  - 
  // the whole point of the shot - is never seen.
  const LEAD = 1.0;
  const B = (beats && beats.length >= 3 ? beats : [0.6, 3.2, 5.8]).map((b) => b + LEAD);

  const intro = easeOut(interpolate(t, [0, 0.5], [0, 1],
    {extrapolateLeft: "clamp", extrapolateRight: "clamp"}));
  const push = interpolate(t, [0, 1.8, DUR - 1.2, DUR], [1.05, 1.0, 1.0, 1.028],
    {extrapolateLeft: "clamp", extrapolateRight: "clamp"});

  const cx = (i: number) => LEFT + i * (CARD_W + GAP) + CARD_W / 2;

  return (
    <AbsoluteFill>
      <Bg />

      <div style={{position: "absolute", top: 250, left: 0, width: SAFE_X,
                   textAlign: "center", opacity: intro,
                   transform: `translateY(${(1 - intro) * -20}px)`}}>
        <div style={{fontFamily: FONT_BODY, fontSize: 38, fontWeight: 800,
                     letterSpacing: ".32em", paddingLeft: ".32em",
                     color: C.accentLit}}>{eyebrow}</div>
        <div style={{fontFamily: FONT_HEAD, fontSize: 118, fontWeight: 900,
                     color: C.paper, marginTop: 16}}>IN THIS ORDER</div>
      </div>

      <div style={{position: "absolute", inset: 0, opacity: intro,
                   transform: `scale(${push.toFixed(4)})`,
                   transformOrigin: `${SAFE_X / 2}px ${TOP + CARD_H / 2}px`}}>
        <svg width={SAFE_X} height={2160} viewBox={`0 0 ${SAFE_X} 2160`}>
          <defs>
            <filter id="ulGlow" x="-80%" y="-80%" width="260%" height="260%">
              <feGaussianBlur stdDeviation={26} result="b" />
              <feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge>
            </filter>
          </defs>

          {/* the rail. Dead ahead of the charge, live behind it. */}
          <line x1={LEFT - 60} y1={RAIL_Y} x2={LEFT + TOTAL + 60} y2={RAIL_Y}
                stroke="rgba(250,250,250,.14)" strokeWidth={8} />
          {items.map((_, i) => {
            if (i === 0) return null;
            const from = cx(i - 1), to = cx(i);
            const g = easeIO(interpolate(t, [B[i - 1] + 0.15, B[i]], [0, 1],
              {extrapolateLeft: "clamp", extrapolateRight: "clamp"}));
            return (
              <g key={i}>
                <line x1={from} y1={RAIL_Y} x2={from + (to - from) * g} y2={RAIL_Y}
                      stroke={C.accent} strokeWidth={10} filter="url(#ulGlow)" />
                {g > 0.02 && g < 0.995 && (
                  <circle cx={from + (to - from) * g} cy={RAIL_Y} r={17}
                          fill={C.paper} filter="url(#ulGlow)" />
                )}
              </g>
            );
          })}
          {/* the charge crawling into the FIRST lock, so nothing is static at the top */}
          {t < B[0] && (
            <g>
              <line x1={LEFT - 60} y1={RAIL_Y}
                    x2={LEFT - 60 + (cx(0) - LEFT + 60) *
                        easeIO(Math.min(1, t / Math.max(0.2, B[0])))}
                    y2={RAIL_Y} stroke={C.accent} strokeWidth={10} filter="url(#ulGlow)" />
              <circle cx={LEFT - 60 + (cx(0) - LEFT + 60) *
                          easeIO(Math.min(1, t / Math.max(0.2, B[0])))}
                      cy={RAIL_Y} r={17} fill={C.paper} filter="url(#ulGlow)" />
            </g>
          )}
        </svg>
      </div>

      {items.map((it, i) => {
        const open = Math.min(1, Math.max(0, (t - B[i]) / 0.72));
        const o = release(open);
        const hot = open > 0.5;
        // locked modules breathe, so there is never a dead frame
        const breathe = hot ? 0 : Math.sin(t * 2.1 + i * 1.7) * 0.5 + 0.5;
        // the reveal: the title resolves from blurred to sharp
        const blur = (1 - easeOut(open)) * 16;
        const x = LEFT + i * (CARD_W + GAP);
        return (
          <div key={i} style={{
            position: "absolute", left: x, top: TOP, width: CARD_W, height: CARD_H,
            opacity: intro,
            transform: `scale(${(1 + o * 0.02).toFixed(4)})`,
            transformOrigin: "50% 50%",
          }}>
            <div style={{
              position: "absolute", inset: 0,
              background: hot ? "rgba(26,8,8,.95)" : "rgba(8,6,6,.80)",
              border: `4px solid ${hot ? C.accent
                : `rgba(250,250,250,${(0.13 + breathe * 0.10).toFixed(3)})`}`,
              boxShadow: hot ? `0 0 ${(70 + o * 90).toFixed(0)}px ${C.accent}55` : "none",
            }} />
            <div style={{position: "absolute", left: 0, right: 0, top: 58,
                         textAlign: "center", fontFamily: FONT_BODY, fontSize: 34,
                         fontWeight: 800, letterSpacing: ".28em",
                         color: hot ? C.accentLit : "rgba(250,250,250,.4)"}}>{it.n}</div>
            <div style={{position: "absolute", left: 0, right: 0, top: 168,
                         display: "flex", justifyContent: "center"}}>
              <Shackle open={open} w={280} />
            </div>
            <div style={{
              position: "absolute", left: 40, right: 40, top: 610, textAlign: "center",
              fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 62, lineHeight: 1.08,
              color: hot ? C.paper : "rgba(250,250,250,.5)",
              filter: `blur(${blur.toFixed(2)}px)`,
            }}>{it.title}</div>
            <div style={{
              position: "absolute", left: 40, right: 40, top: 838, textAlign: "center",
              fontFamily: FONT_BODY, fontSize: 34, fontWeight: 500, color: C.mute,
              opacity: easeOut(Math.max(0, open * 1.6 - 0.6)),
            }}>{it.sub}</div>
          </div>
        );
      })}

      <Grain />
    </AbsoluteFill>
  );
};
