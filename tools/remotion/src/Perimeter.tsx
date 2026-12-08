import React from "react";
import {AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig} from "remotion";
import {Bg, Grain, Eyebrow} from "./Bg";
import {C, FONT_BODY, FONT_HEAD} from "./theme";
import {safeX} from "./stillsafe";

/**
 * "Every bot runs on that one shared computer. Their own documentation says the
 *  bots are not a security boundary. So every account you connect - your email,
 *  your calendar, your files - all sit on that one machine, under one company."
 *
 * REPLACES HarnessRing for this beat. The ring was not wrong so much as EMPTY:
 * its four labels were cued to words the presenter says at the very END of the sentence, so
 * eleven of its thirteen seconds were a static red blob and the fourth label
 * never arrived before the slot did. Stretching the slot made the dead air
 * worse, which is why "maybe longer" was the wrong fix to reach for.
 *
 * The argument is a CONTAINMENT argument, so the picture is a container. The
 * dashed walls are the load-bearing idea: they are what a viewer ASSUMES is
 * there - one compartment per connected account - drawn only so that they can
 * be seen not to exist. Then one tile goes red and the red reaches all of them,
 * because there was never anything in between.
 *
 * ONE CONTINUOUS QUANTITY: `spread`, how far the compromise has travelled. It
 * drives the flood, the border heat, the shake and the verdict, so the frame is
 * doing one thing rather than four.
 *
 * Everything composes left of SAFE_X; that column is the live camera bubble
 * (lessons 51). OPAQUE SCENE, so the root never fades (lessons 109).
 */
export type PerimeterProps = {
  eyebrow: string;
  /** what the container IS */
  machine: string;
  /** the quote that removes the assumption */
  docs: string;
  /** the accounts that land inside it, one per beat */
  parts: string[];
  verdict: string;
  /**
   * seconds into the slot: [docs quote, "every account you connect",
   * ...one per part, walls come down]
   */
  beats?: number[];
};

const SAFE_X = safeX(2700);
const M = 190;
const BOX_X = M + 40;
const BOX_W = SAFE_X - BOX_X - M;
const BOX_Y = 720;
const BOX_H = 840;

const ease = (x: number) => (x < 0.5 ? 4 * x ** 3 : 1 - Math.pow(-2 * x + 2, 3) / 2);
const seg = (t: number, a: number, b: number) =>
  ease(interpolate(t, [a, b], [0, 1], {extrapolateLeft: "clamp", extrapolateRight: "clamp"}));

export const Perimeter: React.FC<PerimeterProps> = ({
  eyebrow, machine, docs, parts, verdict,
  beats = [2.9, 8.1, 9.9, 11.0, 12.2, 13.5],
}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const t = frame / fps;

  const [bDocs, bConnect, ...rest] = beats;
  const partAt = rest.slice(0, parts.length);
  const bFall = beats[beats.length - 1];

  const head = spring({frame, fps, config: {damping: 20, mass: 0.85, stiffness: 130}});
  // the box draws itself in immediately: the slot opens on "every bot runs on
  // that one shared computer", so the machine is the first thing said
  const draw = seg(t, 0.15, 1.05);
  const docsOn = seg(t, bDocs, bDocs + 0.44);
  // the walls appear WITH the docs quote - the assumption, made visible
  const walls = seg(t, bDocs + 0.30, bDocs + 0.95);
  // ...and come down on "all sit on that one machine under one company"
  const fall = seg(t, bFall, bFall + 0.62);
  const spread = seg(t, bFall + 0.34, bFall + 1.5);

  const sh = spread * (1 - spread) * 4;               // peaks mid-flood
  const dx = sh * Math.sin(t * 37) * 3.4;
  const dy = sh * Math.cos(t * 29) * 2.6;

  const cols = parts.length;
  const gap = 34;
  const tileW = (BOX_W - 130 - gap * (cols - 1)) / cols;
  const tileH = BOX_H - 260;

  return (
    <AbsoluteFill>
      <Bg />

      <div style={{position: "absolute", left: M, top: 250}}>
        <Eyebrow on={head}>{eyebrow}</Eyebrow>
      </div>

      <div style={{
        position: "absolute", left: M, top: 312,
        fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 124,
        letterSpacing: "-.028em", color: C.paper,
        opacity: head, transform: `translateY(${((1 - head) * 20).toFixed(1)}px)`,
      }}>{machine}</div>

      {/* their own words. This is the load-bearing quote, so it gets real size
          and the brand's lit tint rather than being a footnote. */}
      <div style={{
        position: "absolute", left: M, top: 470, width: SAFE_X - M * 2,
        fontFamily: FONT_BODY, fontWeight: 800, fontSize: 54,
        lineHeight: "66px", color: C.accentLit,
        opacity: docsOn, transform: `translateY(${((1 - docsOn) * 16).toFixed(1)}px)`,
      }}>{docs}</div>

      {/* THE MACHINE. One box, hard edges, and its border carries the heat. */}
      <div style={{
        position: "absolute", left: BOX_X + dx, top: BOX_Y + dy,
        width: BOX_W, height: BOX_H,
        background: `rgba(4,3,3,${(0.62 + spread * 0.10).toFixed(2)})`,
        border: `5px solid rgba(250,250,250,${(0.10 + draw * 0.16 + spread * 0.34).toFixed(2)})`,
        clipPath: `inset(0 ${((1 - draw) * 100).toFixed(1)}% 0 0)`,
        boxShadow: spread > 0.02
          ? `0 0 ${(70 + spread * 140).toFixed(0)}px ${C.accent}${spread > 0.5 ? "88" : "55"}, `
            + "inset 0 0 90px rgba(0,0,0,.8)"
          : "inset 0 0 90px rgba(0,0,0,.8)",
        overflow: "hidden",
      }}>
        {/* THE FLOOD. One quantity, travelling left to right across everything
            inside the box, because nothing inside the box separates them. */}
        <div style={{
          position: "absolute", inset: 0,
          width: `${(spread * 100).toFixed(2)}%`,
          background: `linear-gradient(90deg, ${C.accent}dd 0%, ${C.accentDeep}bb 62%, ${C.accentHatch}88 100%)`,
        }} />

        <div style={{
          position: "absolute", left: 65, top: 70,
          width: BOX_W - 130, height: tileH,
          display: "flex", gap,
        }}>
          {parts.map((p, i) => {
            const at = partAt[i] ?? bConnect;
            const pIn = seg(t, at, at + 0.46);
            // residual drift so a landed tile is never frozen
            const drift = Math.sin(t * 1.25 + i * 1.9) * 5 * pIn;
            // the compromise reaches this tile when the flood passes it
            const edge = (i + 0.55) / cols;
            const hit = spread > edge ? Math.min(1, (spread - edge) * 5.2) : 0;
            return (
              <div key={p} style={{
                flex: 1,
                display: "flex", flexDirection: "column",
                alignItems: "flex-start", justifyContent: "center",
                padding: "30px 34px",
                background: hit > 0.02
                  ? `rgba(198,12,12,${(0.20 + hit * 0.30).toFixed(2)})`
                  : "rgba(250,250,250,.055)",
                border: `3px solid rgba(250,250,250,${(0.10 + pIn * 0.14 + hit * 0.4).toFixed(2)})`,
                opacity: Math.min(1, pIn * 1.5),
                // they fly in from ABOVE the box and settle into it: the point
                // is that connecting an account puts it INSIDE the machine
                transform: `translateY(${((1 - pIn) * -260 + drift).toFixed(1)}px) `
                         + `scale(${(0.9 + pIn * 0.1).toFixed(3)})`,
              }}>
                <div style={{
                  fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 62,
                  lineHeight: "70px", letterSpacing: "-.012em", color: C.paper,
                }}>{p}</div>
              </div>
            );
          })}
        </div>

        {/* THE WALLS YOU ASSUMED WERE THERE. Dashed, because they are an
            assumption; drawn so that their removal is an event you can see. */}
        {walls > 0.01 && fall < 0.99 && Array.from({length: cols - 1}, (_, i) => (
          <div key={i} style={{
            position: "absolute", top: 44, bottom: 44,
            left: 65 + (i + 1) * (tileW + gap) - gap / 2,
            width: 0,
            borderLeft: `4px dashed rgba(250,250,250,${(0.42 * walls * (1 - fall)).toFixed(3)})`,
            transform: `scaleY(${(walls * (1 - fall * 0.55)).toFixed(3)})`,
            transformOrigin: "center",
          }} />
        ))}
      </div>

      {/* the verdict, once the red has crossed everything */}
      <div style={{
        position: "absolute", left: M, top: BOX_Y + BOX_H + 62,
        display: "flex", alignItems: "center", gap: 30,
        opacity: seg(t, bFall + 0.9, bFall + 1.45),
      }}>
        <div style={{
          width: 82, height: 12, background: C.accent,
          boxShadow: `0 0 34px ${C.accent}`,
        }} />
        <div style={{
          fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 96,
          letterSpacing: "-.022em", color: C.paper,
        }}>{verdict}</div>
      </div>

      <Grain />
    </AbsoluteFill>
  );
};
