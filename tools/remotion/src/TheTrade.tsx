import React from "react";
import {AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig} from "remotion";
import {Bg, Grain, Eyebrow} from "./Bg";
import {C, FONT_BODY, FONT_HEAD} from "./theme";
import {safeX} from "./stillsafe";

/**
 * "They do not meter you, and no one can raise the price on you. That is the
 *  real trade: convenience versus control."
 *
 * REPLACES the Contrast chip-vs-stack for this beat. Contrast put two short
 * lines in the bottom-left corner of a 4K frame and left the other ninety per
 * cent of it empty, which for the closing argument of the video is the weakest
 * possible use of the last full-frame moment.
 *
 * The verdict names two specific things that CANNOT happen to you when you own
 * the tool, and both of them are things this video has already shown happening:
 * the meter that starts charging by the token, and the price that was $200
 * before it was $20. So the two columns run those same two mechanisms side by
 * side - one moving, one refusing to. It is a callback rather than a new
 * diagram, and the viewer has the memory to read it instantly.
 *
 * ONE CONTINUOUS QUANTITY: `pressure`, how far the rented side has moved. It
 * drives the meter fill, the price jump, the heat on the left column and the
 * stillness on the right, so the frame argues one thing.
 *
 * The last beat RESOLVES the headers: "RENTED" becomes "CONVENIENCE" and
 * "OWNED" becomes "CONTROL", which is the sentence the presenter says, performed rather
 * than captioned.
 *
 * OPAQUE SCENE: no root fade (lessons 109), nothing right of SAFE_X (lessons 51).
 */
export type TheTradeProps = {
  eyebrow: string;
  /** seconds into the slot: [the meter, the price, the trade, the resolve] */
  beats?: number[];
};

const SAFE_X = safeX(2700);
const M = 190;
const GAP = 70;
const COL_W = (SAFE_X - M * 2 - GAP) / 2;
const ROW_H = 318;
const ROW1_Y = 730;
const ROW2_Y = ROW1_Y + ROW_H + 44;

const ease = (x: number) => (x < 0.5 ? 4 * x ** 3 : 1 - Math.pow(-2 * x + 2, 3) / 2);
const seg = (t: number, a: number, b: number) =>
  ease(interpolate(t, [a, b], [0, 1], {extrapolateLeft: "clamp", extrapolateRight: "clamp"}));

const Row: React.FC<{
  y: number; x: number; on: number; hot: boolean;
  kicker: string; children: React.ReactNode;
}> = ({y, x, on, hot, kicker, children}) => (
  <div style={{
    position: "absolute", left: x, top: y, width: COL_W, height: ROW_H,
    padding: "26px 34px",
    background: hot ? `rgba(198,12,12,${(0.10 + on * 0.16).toFixed(2)})`
                    : "rgba(250,250,250,.045)",
    border: `3px solid rgba(250,250,250,${(0.08 + on * (hot ? 0.30 : 0.16)).toFixed(2)})`,
    opacity: Math.min(1, on * 1.6),
    transform: `translateY(${((1 - on) * 26).toFixed(1)}px)`,
    boxShadow: hot && on > 0.5 ? `0 0 ${(40 + on * 70).toFixed(0)}px ${C.accent}44` : "none",
    display: "flex", flexDirection: "column", justifyContent: "space-between",
  }}>
    <div style={{
      fontFamily: FONT_BODY, fontWeight: 800, fontSize: 34,
      textTransform: "uppercase", letterSpacing: ".16em", color: C.mute,
    }}>{kicker}</div>
    {children}
  </div>
);

export const TheTrade: React.FC<TheTradeProps> = ({
  eyebrow, beats = [0, 1.5, 4.2, 5.7],
}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const t = frame / fps;
  const [bMeter, bPrice, bTrade, bResolve] = beats;

  const head = spring({frame, fps, config: {damping: 20, mass: 0.85, stiffness: 130}});
  const mOn = seg(t, bMeter, bMeter + 0.42);
  const pOn = seg(t, bPrice, bPrice + 0.42);
  // ONE quantity: how far the rented side has been pushed
  const pressure = seg(t, bMeter + 0.2, bResolve);
  const tradeOn = seg(t, bTrade, bTrade + 0.44);
  const resolve = seg(t, bResolve, bResolve + 0.52);

  const meterFill = mOn * (0.16 + pressure * 0.84);
  const metered = 20 + pressure * 74;                 // the token bill, climbing
  const price = pOn < 0.5 ? 20 : 20 + seg(t, bPrice + 0.3, bPrice + 0.9) * 180;

  const LX = M, RX = M + COL_W + GAP;
  const sh = pressure * (1 - pressure) * 3.2;
  const dx = sh * Math.sin(t * 39) * 2.6;

  const Header: React.FC<{x: number; was: string; now: string; hot: boolean}> =
    ({x, was, now, hot}) => (
      <div style={{position: "absolute", left: x, top: 560, width: COL_W}}>
        <div style={{
          fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 86,
          letterSpacing: "-.022em",
          color: hot ? C.accentLit : C.paper,
          opacity: head,
        }}>
          {/* the header is the same object throughout; only its word changes,
              so the resolve reads as a realisation and not as a new element */}
          <span style={{
            display: "inline-block",
            opacity: 1 - resolve,
            transform: `translateY(${(resolve * -22).toFixed(1)}px)`,
            position: resolve > 0.98 ? "absolute" : "static",
          }}>{was}</span>
          {resolve > 0.02 && (
            <span style={{
              display: "inline-block", opacity: resolve,
              transform: `translateY(${((1 - resolve) * 22).toFixed(1)}px)`,
            }}>{now}</span>
          )}
        </div>
      </div>
    );

  return (
    <AbsoluteFill>
      <Bg />

      <div style={{position: "absolute", left: M, top: 250}}>
        <Eyebrow on={head}>{eyebrow}</Eyebrow>
      </div>
      <div style={{
        position: "absolute", left: M, top: 312,
        fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 122,
        letterSpacing: "-.028em", color: C.paper, opacity: head,
        transform: `translateY(${((1 - head) * 20).toFixed(1)}px)`,
      }}>THE REAL TRADE</div>

      <Header x={LX} was="RENTED" now="CONVENIENCE" hot />
      <Header x={RX} was="OWNED" now="CONTROL" hot={false} />

      {/* ── THE METER ─────────────────────────────────────────────────── */}
      <Row y={ROW1_Y} x={LX + dx} on={mOn} hot kicker="The meter">
        <div>
          <div style={{
            height: 46, background: "rgba(4,3,3,.7)",
            border: "3px solid rgba(250,250,250,.14)", overflow: "hidden",
          }}>
            <div style={{
              height: "100%", width: `${(meterFill * 100).toFixed(1)}%`,
              background: `linear-gradient(90deg,${C.accentDeep},${C.accent} 70%,${C.accentLit})`,
              boxShadow: `0 0 44px ${C.accent}`,
            }} />
          </div>
          <div style={{
            marginTop: 20, fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 96,
            color: C.accentLit, fontVariantNumeric: "tabular-nums",
            letterSpacing: "-.03em",
            textShadow: `0 0 ${(30 + pressure * 70).toFixed(0)}px ${C.accent}88`,
          }}>${metered.toFixed(2)}<span style={{
            fontFamily: FONT_BODY, fontSize: 34, fontWeight: 800,
            letterSpacing: ".1em", color: C.paper, opacity: .7,
          }}>  AND CLIMBING</span></div>
        </div>
      </Row>

      <Row y={ROW1_Y} x={RX} on={mOn} hot={false} kicker="The meter">
        <div>
          {/* there is no bar, because there is no meter. An empty vessel would
              still be a meter at zero; the absence is the point. */}
          <div style={{
            height: 46, borderTop: "5px solid rgba(250,250,250,.28)",
            display: "flex", alignItems: "center",
          }} />
          <div style={{
            marginTop: 20, fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 96,
            color: C.paper, letterSpacing: "-.028em",
          }}>NONE</div>
        </div>
      </Row>

      {/* ── THE PRICE ─────────────────────────────────────────────────── */}
      <Row y={ROW2_Y} x={LX + dx} on={pOn} hot kicker="The price">
        <div style={{
          fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 108,
          letterSpacing: "-.03em", color: C.accentLit,
          fontVariantNumeric: "tabular-nums",
        }}>
          ${price.toFixed(0)}<span style={{
            fontFamily: FONT_BODY, fontSize: 34, fontWeight: 800,
            letterSpacing: ".1em", color: C.paper, opacity: .7,
          }}>  THEIR CALL</span>
        </div>
      </Row>

      <Row y={ROW2_Y} x={RX} on={pOn} hot={false} kicker="The price">
        <div style={{
          fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 108,
          letterSpacing: "-.03em", color: C.paper,
        }}>
          FIXED<span style={{
            fontFamily: FONT_BODY, fontSize: 34, fontWeight: 800,
            letterSpacing: ".1em", color: C.paper, opacity: .7,
          }}>  FOREVER</span>
        </div>
      </Row>

      {/* the rule that makes it a trade rather than two lists */}
      <div style={{
        position: "absolute", left: M, top: ROW2_Y + ROW_H + 56,
        width: SAFE_X - M * 2, display: "flex", alignItems: "center", gap: 28,
        opacity: tradeOn,
      }}>
        <div style={{flex: 1, height: 5, background: `${C.accent}`, opacity: .55}} />
        <div style={{
          fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 62,
          letterSpacing: ".06em", color: C.paper,
        }}>VERSUS</div>
        <div style={{flex: 1, height: 5, background: "rgba(250,250,250,.34)"}} />
      </div>

      <Grain />
    </AbsoluteFill>
  );
};
