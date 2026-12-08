/**
 * "There are two packages sitting inside this repo that almost nobody is
 *  talking about. One is called dsh-subagent-claude-code. The other is called
 *  dsh-subagent-codex."
 *
 * The production note is emphatic about this beat: the npm descriptions and
 * the pinned dependencies "are the strongest single piece of evidence in this
 * script, so put them on screen rather than describing them." The presenter has no
 * footage of either package.json, so the graphic IS the evidence and every
 * string here is quoted, not paraphrased.
 *
 * The mechanism (lessons 172): a resolver walks the repo's package list. The
 * one continuous quantity is the RESOLVE - how far it has got. As it reaches
 * each package the entry lifts out of the list, its description resolves, and
 * its pinned dependency line draws in underneath. The tool name each one
 * exposes to the model lands last, because that is the thing that changes what
 * your agent can do.
 *
 * Opaque full frame: no root fade (lessons 109), nothing at x >= SAFE_X.
 */
import React from "react";
import {AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig} from "remotion";
import {Bg, Grain, Eyebrow} from "./Bg";
import {C, FONT_BODY, FONT_HEAD} from "./theme";
import {safeX} from "./stillsafe";

export type PackagesProps = {
  eyebrow: string;
  items: {
    pkg: string;
    desc: string;
    dep: string;
    tool: string;
  }[];
  /** one per package */
  beats?: number[];
};

const SAFE_X = safeX(2740), LX = 190;
const ease = (x: number) => (x < 0.5 ? 4 * x ** 3 : 1 - Math.pow(-2 * x + 2, 3) / 2);
const MONO = "ui-monospace, SFMono-Regular, Menlo, monospace";

export const Packages: React.FC<PackagesProps> = ({eyebrow, items, beats}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const t = frame / fps;
  const at = (i: number) => (beats && beats[i] !== undefined ? beats[i] : 0.7 + i * 3.0);

  const head = spring({frame, fps, config: {damping: 22, mass: 0.9, stiffness: 120}});

  const resolve = items.map((_, i) =>
    ease(interpolate(t, [at(i), at(i) + 0.85], [0, 1],
      {extrapolateLeft: "clamp", extrapolateRight: "clamp"})));
  // THE ONE CONTINUOUS QUANTITY
  const found = resolve.reduce((a, b) => a + b, 0) / items.length;

  const STAGE_W = SAFE_X - LX;
  const GAP = 70;
  const CARD_W = Math.floor((STAGE_W - GAP * (items.length - 1)) / items.length);
  const TOP = 470;
  const CARD_H = 1360;

  return (
    <AbsoluteFill>
      <Bg />

      <div style={{position: "absolute", left: LX, top: 230}}>
        <Eyebrow on={head}>{eyebrow}</Eyebrow>
      </div>
      <div style={{
        position: "absolute", left: LX, top: 300, width: STAGE_W,
        opacity: head,
        fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 106, letterSpacing: -2,
        color: C.paper, textShadow: "0 6px 34px rgba(0,0,0,.9)",
      }}>Two packages in the repo</div>

      {items.map((it, i) => {
        const r = resolve[i];
        if (r < 0.004) return null;
        const x = LX + i * (CARD_W + GAP);
        // each part of the card is derived from the same resolve
        const descOn = Math.max(0, Math.min(1, (r - 0.25) / 0.45));
        const depOn = Math.max(0, Math.min(1, (r - 0.50) / 0.40));
        const toolOn = Math.max(0, Math.min(1, (r - 0.72) / 0.28));
        return (
          <React.Fragment key={it.pkg}>
            <div style={{
              position: "absolute", left: x, top: TOP + (1 - r) * 44,
              width: CARD_W, height: CARD_H,
              background: "rgba(250,250,250,.05)",
              border: `4px solid ${r > 0.95 ? C.accent : "rgba(250,250,250,.20)"}`,
              boxShadow: r > 0.95 ? `0 0 60px ${C.accent}33, 0 30px 90px rgba(0,0,0,.7)`
                                  : "0 30px 90px rgba(0,0,0,.7)",
              opacity: Math.min(1, r * 1.4),
            }} />

            {/* the package name, as npm spells it */}
            <div style={{
              position: "absolute", left: x + 44, top: TOP + 60 + (1 - r) * 44,
              width: CARD_W - 88,
              opacity: Math.min(1, r * 1.4),
              fontFamily: MONO, fontSize: 62, lineHeight: "80px",
              color: C.paper, wordBreak: "break-word",
              textShadow: "0 4px 22px rgba(0,0,0,.9)",
            }}>{it.pkg}</div>

            <div style={{
              position: "absolute", left: x + 44, top: TOP + 244,
              width: 140, height: 8, background: C.accent, opacity: descOn,
              transform: `scaleX(${descOn})`, transformOrigin: "left",
              boxShadow: `0 0 24px ${C.accent}`,
            }} />

            {/* the npm description, quoted */}
            <div style={{
              position: "absolute", left: x + 44, top: TOP + 316, width: CARD_W - 88,
              opacity: descOn,
              transform: `translateY(${((1 - descOn) * 20).toFixed(1)}px)`,
              fontFamily: FONT_BODY, fontSize: 58, fontWeight: 600, lineHeight: "80px",
              color: "rgba(250,250,250,.80)",
            }}>&ldquo;{it.desc}&rdquo;</div>

            {/* the pinned dependency: the actual evidence */}
            <div style={{
              position: "absolute", left: x + 44, top: TOP + 760, width: CARD_W - 88,
              opacity: depOn,
            }}>
              <div style={{
                fontFamily: FONT_BODY, fontSize: 30, fontWeight: 800,
                letterSpacing: ".22em", textTransform: "uppercase",
                color: "rgba(250,250,250,.45)", marginBottom: 20,
              }}>under the hood</div>
              <div style={{
                padding: "26px 30px", background: "#0B0808",
                border: "3px solid rgba(250,250,250,.20)",
                fontFamily: MONO, fontSize: 46, lineHeight: "62px",
                color: C.paper, wordBreak: "break-word",
              }}>{it.dep}</div>
            </div>

            {/* the tool it hands the model */}
            <div style={{
              position: "absolute", left: x + 44, top: TOP + 1070, width: CARD_W - 88,
              opacity: toolOn,
              transform: `translateY(${((1 - toolOn) * 18).toFixed(1)}px)`,
            }}>
              <div style={{
                fontFamily: FONT_BODY, fontSize: 30, fontWeight: 800,
                letterSpacing: ".22em", textTransform: "uppercase",
                color: C.accentLit, marginBottom: 18,
              }}>tool your agent gets</div>
              <div style={{
                display: "inline-block", padding: "20px 34px",
                background: "rgba(198,12,12,.20)", border: `3px solid ${C.accent}`,
                fontFamily: MONO, fontSize: 52, color: C.paper,
                boxShadow: `0 0 40px ${C.accent}44`,
              }}>{it.tool}</div>
            </div>
          </React.Fragment>
        );
      })}

      {/* the resolver's own progress */}
      <div style={{
        position: "absolute", left: LX, top: TOP + CARD_H + 60,
        width: STAGE_W * found, height: 8, background: C.accent,
        boxShadow: `0 0 ${26 + found * 30}px ${C.accent}`,
      }} />

      <Grain />
    </AbsoluteFill>
  );
};
