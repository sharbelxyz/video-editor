/**
 * "The harness and the model were always two separate purchases, and one of
 *  them just went to zero."
 *
 * The thesis of the video in one sentence, so it gets the frame to itself.
 *
 * The mechanism (lessons 172): one bundled bill SPLITS, and then one half
 * drains away. The single continuous quantity is the DRAIN - how much of the
 * harness line is left. The bar's height, its readout, the heat on the zero as
 * it lands and the moment the model line becomes the only thing still costing
 * anything are all derived from it.
 *
 * NO INVENTED PRICES. The video never quotes a figure for either half, so
 * neither does this: the harness drains from "bundled" to a literal $0, which
 * is the one number the MIT licence actually guarantees, and the model keeps a
 * word rather than an amount because who you pay is the viewer's choice. A
 * plausible-looking dollar figure here would be a claim the film cannot back.
 *
 * Opaque full frame: no root fade (lessons 109), nothing at x >= SAFE_X.
 */
import React from "react";
import {AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig} from "remotion";
import {Bg, Grain, Eyebrow} from "./Bg";
import {C, FONT_BODY, FONT_HEAD} from "./theme";
import {safeX} from "./stillsafe";

export type TwoPurchasesProps = {
  eyebrow: string;
  /** the single line it used to be */
  wasLabel: string;
  /** exactly two: the one that drains, then the one that does not */
  items: {
    name: string;
    note: string;
    /** the readout before the drain */
    was: string;
    /** the readout after it */
    now: string;
    /** does this line drain to nothing? */
    drains: boolean;
  }[];
  verdict: string;
  beats?: number[];
};

const SAFE_X = safeX(2740), LX = 200;
const ease = (x: number) => (x < 0.5 ? 4 * x ** 3 : 1 - Math.pow(-2 * x + 2, 3) / 2);

export const TwoPurchases: React.FC<TwoPurchasesProps> = ({
  eyebrow, wasLabel, items, verdict, beats,
}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const t = frame / fps;
  const at = (i: number, d: number) => (beats && beats[i] !== undefined ? beats[i] : d);

  const head = spring({frame, fps, config: {damping: 22, mass: 0.9, stiffness: 120}});

  const SPLIT = at(0, 0.5);
  const split = ease(interpolate(t, [SPLIT, SPLIT + 0.8], [0, 1],
    {extrapolateLeft: "clamp", extrapolateRight: "clamp"}));

  // THE ONE CONTINUOUS QUANTITY: how much of the draining line is gone.
  const DRAIN = at(1, 1.9);
  const drain = ease(interpolate(t, [DRAIN, DRAIN + 1.6], [0, 1],
    {extrapolateLeft: "clamp", extrapolateRight: "clamp"}));
  const empty = drain >= 0.999;
  const pulse = empty ? Math.max(0, 1 - (t - (DRAIN + 1.6)) / 0.7) : 0;

  const verdictOn = ease(interpolate(t, [at(2, DRAIN + 1.8), at(2, DRAIN + 1.8) + 0.6], [0, 1],
    {extrapolateLeft: "clamp", extrapolateRight: "clamp"}));

  const STAGE_W = SAFE_X - LX;
  const GAP = 90;
  const CARD_W = Math.floor((STAGE_W - GAP) / 2);
  const TOP = 560, CARD_H = 1160;
  const BAR_MAX = CARD_H - 480;

  return (
    <AbsoluteFill>
      <Bg />

      <div style={{position: "absolute", left: LX, top: 240}}>
        <Eyebrow on={head}>{eyebrow}</Eyebrow>
      </div>

      {/* what it used to be: one bundled purchase, now struck through */}
      <div style={{
        position: "absolute", left: LX, top: 310, width: STAGE_W,
        opacity: head * (1 - split * 0.55),
        fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 100, letterSpacing: -2,
        color: split > 0.5 ? "rgba(250,250,250,.45)" : C.paper,
        textDecoration: split > 0.6 ? "line-through" : "none",
        textDecorationColor: C.accent,
        textDecorationThickness: "8px",
        textShadow: "0 6px 34px rgba(0,0,0,.9)",
      }}>{wasLabel}</div>

      {items.map((it, i) => {
        const x = LX + i * (CARD_W + GAP);
        const gone = it.drains ? drain : 0;
        const left = 1 - gone;
        const barH = BAR_MAX * (it.drains ? left : 1);
        const zero = it.drains && empty;
        return (
          <React.Fragment key={it.name}>
            <div style={{
              position: "absolute", left: x, top: TOP, width: CARD_W, height: CARD_H,
              background: zero ? "rgba(198,12,12,.14)" : "rgba(250,250,250,.05)",
              border: `4px solid ${zero ? C.accent : "rgba(250,250,250,.20)"}`,
              boxShadow: zero
                ? `0 0 ${70 + pulse * 90}px ${C.accent}55, 0 30px 90px rgba(0,0,0,.7)`
                : "0 30px 90px rgba(0,0,0,.7)",
              opacity: split,
              transform: `translateX(${((1 - split) * (i === 0 ? 70 : -70)).toFixed(1)}px)`,
            }} />

            <div style={{
              position: "absolute", left: x + 46, top: TOP + 44, width: CARD_W - 92,
              opacity: split,
              fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 80, letterSpacing: -1,
              color: C.paper, textShadow: "0 4px 24px rgba(0,0,0,.9)",
            }}>{it.name}</div>
            <div style={{
              position: "absolute", left: x + 46, top: TOP + 148, width: CARD_W - 92,
              opacity: split,
              fontFamily: FONT_BODY, fontSize: 38, fontWeight: 700,
              letterSpacing: ".14em", textTransform: "uppercase",
              color: zero ? C.accentLit : "rgba(250,250,250,.50)",
            }}>{it.note}</div>

            {/* the bar. On the draining line its height IS the quantity. */}
            <div style={{
              position: "absolute", left: x + 46, top: TOP + 280,
              width: 112, height: BAR_MAX,
              border: "3px solid rgba(250,250,250,.14)", opacity: split,
            }} />
            <div style={{
              position: "absolute", left: x + 49, top: TOP + 280 + (BAR_MAX - barH),
              width: 106, height: Math.max(0, barH - 3),
              background: C.accent, opacity: split,
              boxShadow: `0 0 30px ${C.accent}77`,
            }} />

            {/* the readout, which is a WORD until the drain makes it a number */}
            <div style={{
              position: "absolute", left: x + 206, top: TOP + 320, width: CARD_W - 252,
              opacity: split,
              fontFamily: FONT_HEAD, fontWeight: 900,
              fontSize: zero ? 300 : 112, lineHeight: zero ? "300px" : "120px",
              letterSpacing: zero ? -6 : -1,
              color: zero ? C.accentLit : C.paper,
              textShadow: zero
                ? `0 0 ${60 + pulse * 130}px ${C.accent}, 0 8px 34px rgba(0,0,0,.9)`
                : "0 8px 34px rgba(0,0,0,.9)",
              transform: `scale(${(1 + pulse * (zero ? 0.05 : 0)).toFixed(4)})`,
              transformOrigin: "left top",
            }}>{it.drains ? (drain > 0.55 ? it.now : it.was) : it.was}</div>

            {/* on the line that does not drain, say who you are paying */}
            {!it.drains ? (
              <div style={{
                position: "absolute", left: x + 186, top: TOP + 520, width: CARD_W - 232,
                opacity: split * Math.min(1, drain * 1.3),
                fontFamily: FONT_BODY, fontSize: 54, fontWeight: 600, lineHeight: "74px",
                color: "rgba(250,250,250,.68)",
              }}>{it.now}</div>
            ) : null}
          </React.Fragment>
        );
      })}

      <div style={{
        position: "absolute", left: LX, bottom: 120, width: STAGE_W,
        opacity: verdictOn,
      }}>
        <div style={{height: 8, width: 170, background: C.accent, marginBottom: 24,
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
