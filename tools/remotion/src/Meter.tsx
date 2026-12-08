import React from "react";
import {AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig} from "remotion";
import {Bg, Grain, Eyebrow} from "./Bg";
import {C, FONT_BODY, FONT_HEAD} from "./theme";
import {safeX} from "./stillsafe";

/**
 * "The $20 is not the real number."
 *
 * REPLACES HiddenMeter, which was a dial. Two things were wrong with the dial
 * and the presenter flagged both ("this animation could be cleaner and better"):
 *
 *   1. It showed ONE LINE AT A TIME and threw the previous one away, so after
 *      twenty seconds and four separate facts the frame still held one short
 *      sentence. An argument that does not accumulate does not build.
 *   2. A needle on a scrubbed scale is a picture OF a meter. It never showed
 *      the thing that actually happens to you: an allowance nobody will quote
 *      draining away, and then a price that climbs on its own.
 *
 * ONE CONTINUOUS QUANTITY drives the whole composition: `used`, how much of the
 * month's unnamed allowance is gone. It sets the tank level, the heat in the
 * border, the shake, and - once it reaches 1 - hands over to `owed`, a cost
 * that keeps counting to the end of the slot. Nothing here is static: the tank
 * leaks slowly between the presenter's four beats, because a meter that only moves when the presenter
 * speaks reads as a slideshow.
 *
 * OPAQUE SCENE. No root fade: b-roll replaces the picture, so a root fade
 * renders as a fade to black (lessons 109).
 */
export type MeterProps = {
  eyebrow: string;
  plan: string;
  /** the label for the quantity the plan will not state */
  allowanceLabel: string;
  /** one caption per beat, 2..4; they ACCUMULATE rather than replace */
  captions: string[];
  /** what the meter says it is doing once the allowance is gone */
  chargeLabel: string;
  /** seconds into the slot for [redact, first drain, second drain, charge] */
  beats?: number[];
};

const SAFE_X = safeX(2700);
const M = 190;                       // left margin
const TANK_W = SAFE_X - M * 2;
const TANK_H = 300;
const TANK_Y = 880;

const ease = (x: number) => (x < 0.5 ? 4 * x ** 3 : 1 - Math.pow(-2 * x + 2, 3) / 2);
const seg = (t: number, a: number, b: number) =>
  ease(interpolate(t, [a, b], [0, 1], {extrapolateLeft: "clamp", extrapolateRight: "clamp"}));

/** how much of the unnamed allowance is gone, at time t */
const usedAt = (t: number, b: number[]) => {
  const [, d1, d2, chg] = b;
  // a slow constant background leak, so the tank is alive before the presenter names a beat
  const leak = interpolate(t, [0, chg], [0, 0.14],
    {extrapolateLeft: "clamp", extrapolateRight: "clamp"});
  const rush1 = 0.34 * seg(t, d1, d1 + 1.05);        // "gone in one day"
  const rush2 = 0.52 * seg(t, d2, d2 + 1.45);        // "a week in one afternoon"
  const last = 0.10 * seg(t, chg - 0.7, chg);        // the last of it, as the presenter says so
  return Math.min(1, leak + rush1 + rush2 + last);
};

export const Meter: React.FC<MeterProps> = ({
  eyebrow, plan, allowanceLabel, captions, chargeLabel,
  beats = [1.6, 4.2, 9.4, 13.6],
}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const t = frame / fps;
  const b = beats;
  const chg = b[3];

  const head = spring({frame, fps, config: {damping: 20, mass: 0.85, stiffness: 130}});
  const used = usedAt(t, b);
  const left = 1 - used;
  const empty = used >= 0.999;

  // the redaction: the one number the plan will not print
  const redact = seg(t, b[0], b[0] + 0.34);

  // the cost that starts when the allowance ends, and does not stop
  const owed = empty ? 20 + Math.max(0, t - chg) * 11.7 : 0;
  const climbing = empty && t > chg;
  // shake scales with how bad it is, which is the same quantity as everything else
  const sh = climbing ? Math.min(1, (t - chg) / 2.4) : used * 0.35;
  const dx = sh * Math.sin(t * 41) * 3.2;
  const dy = sh * Math.cos(t * 33) * 2.4;

  return (
    <AbsoluteFill>
      <Bg />

      <div style={{position: "absolute", left: M, top: 250}}>
        <Eyebrow on={head}>{eyebrow}</Eyebrow>
      </div>

      {/* what you agreed to pay, stated plainly and never in doubt */}
      <div style={{
        position: "absolute", left: M, top: 316,
        fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 168,
        letterSpacing: "-.03em", color: C.paper,
        opacity: head, transform: `translateY(${((1 - head) * 22).toFixed(1)}px)`,
      }}>{plan}</div>

      {/* ...and the quantity it buys, which no plan will quote. The bar does
          not fade in, it SLAMS over the number, because that is the action. */}
      <div style={{
        position: "absolute", left: M, top: 552,
        display: "flex", alignItems: "center", gap: 30,
      }}>
        <div style={{
          fontFamily: FONT_BODY, fontWeight: 800, fontSize: 44,
          textTransform: "uppercase", letterSpacing: ".14em", color: C.mute,
        }}>{allowanceLabel}</div>
        <div style={{
          width: 420, height: 62, background: C.ink,
          border: `3px solid ${C.accentDeep}`,
          transform: `scaleX(${(0.2 + redact * 0.8).toFixed(3)}) `
                   + `skewX(${((1 - redact) * -14).toFixed(1)}deg)`,
          transformOrigin: "left center",
          opacity: Math.min(1, redact * 2.4),
          boxShadow: `inset 0 0 40px rgba(0,0,0,.9)`,
        }} />
      </div>

      {/* THE TANK. Its scale is deliberately unmarked: the whole point is that
          the quantity is never quoted, so a labelled axis would be a lie. */}
      <div style={{
        position: "absolute", left: M + dx, top: TANK_Y + dy,
        width: TANK_W, height: TANK_H,
        border: `4px solid rgba(250,250,250,${(0.16 + used * 0.30).toFixed(2)})`,
        background: "rgba(4,3,3,.72)", overflow: "hidden",
        boxShadow: climbing
          ? `0 0 ${(60 + sh * 90).toFixed(0)}px ${C.accent}66, inset 0 0 60px rgba(0,0,0,.8)`
          : "inset 0 0 60px rgba(0,0,0,.8)",
      }}>
        {/* what is left, draining right to left */}
        <div style={{
          position: "absolute", left: 0, top: 0, bottom: 0,
          width: `${(left * 100).toFixed(2)}%`,
          background: `linear-gradient(90deg, ${C.accentDeep} 0%, ${C.accent} 78%, ${C.accentLit} 100%)`,
          boxShadow: `0 0 70px ${C.accent}`,
        }} />
        {/* the draining edge, so the movement is legible even when it is slow */}
        {left > 0.004 && (
          <div style={{
            position: "absolute", top: -6, bottom: -6,
            left: `calc(${(left * 100).toFixed(2)}% - 5px)`,
            width: 10, background: C.paper,
            boxShadow: `0 0 44px ${C.paper}, 0 0 90px ${C.accent}`,
            opacity: 0.92,
          }} />
        )}
        {/* unmarked ticks: a vessel, with no numbers on it */}
        {Array.from({length: 23}, (_, i) => (
          <div key={i} style={{
            position: "absolute", top: 0, height: i % 4 === 0 ? 34 : 19,
            left: `${((i + 1) * 100 / 24).toFixed(3)}%`,
            width: 3, background: "rgba(250,250,250,.20)",
          }} />
        ))}

        {/* ONCE IT IS GONE, the number takes over IN THE TANK'S OWN BODY. It is
            the same story continuing, so it occupies the same place; and the
            captions below stay exactly where they are, because the case the presenter has
            built is the reason this number is bad news. */}
        {climbing && (
          <div style={{
            position: "absolute", inset: 0, paddingLeft: 46, paddingRight: 46,
            display: "flex", alignItems: "center", justifyContent: "space-between",
          }}>
            <div style={{
              fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 208,
              letterSpacing: "-.035em", color: C.accentLit,
              fontVariantNumeric: "tabular-nums", lineHeight: "214px",
              textShadow: `0 0 ${(46 + sh * 110).toFixed(0)}px ${C.accent}aa`,
            }}>${owed.toFixed(2)}</div>
            <div style={{
              fontFamily: FONT_BODY, fontWeight: 800, fontSize: 44,
              textTransform: "uppercase", letterSpacing: ".13em",
              color: C.paper, opacity: 0.78, textAlign: "right", maxWidth: 720,
            }}>{chargeLabel}</div>
          </div>
        )}
      </div>

      {/* THE CAPTIONS ACCUMULATE. This is the fix for the dial: after twenty
          seconds every fact the presenter has stated is still on screen, so the case is
          built rather than flashed. */}
      <div style={{
          position: "absolute", left: M, top: TANK_Y + TANK_H + 74,
          width: TANK_W, display: "flex", flexDirection: "column", gap: 34,
        }}>
          {captions.map((c, i) => {
            const at = b[Math.min(i, b.length - 1)];
            const p = seg(t, at, at + 0.40);
            if (p <= 0.004) return null;
            return (
              <div key={i} style={{
                display: "flex", alignItems: "baseline", gap: 26,
                opacity: Math.min(1, p * 1.5),
                transform: `translateX(${((1 - p) * -34).toFixed(1)}px)`,
              }}>
                <div style={{
                  width: 30, height: 30, marginTop: 28, flexShrink: 0,
                  background: C.accent, boxShadow: `0 0 26px ${C.accent}`,
                }} />
                <div style={{
                  fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 78,
                  lineHeight: "90px", letterSpacing: "-.012em", color: C.paper,
                }}>{c}</div>
              </div>
            );
          })}
      </div>

      <Grain />
    </AbsoluteFill>
  );
};
