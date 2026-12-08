/**
 * "Anthropic is in the provider list that ships with DeepSeek Harness. So is
 *  OpenAI. So is Bedrock, Vertex, Codex."
 *
 * The script asks for the installed provider catalogue on screen - settings,
 * models, hold on the list. The presenter is on camera for this whole section and has no
 * capture of that screen, so the graphic has to BE the screen: the real
 * settings panel, rebuilt, rather than an abstract diagram of one. A viewer
 * who opens their own install should recognise what they are looking at.
 *
 * The mechanism (lessons 172): the catalogue LOADS. The one continuous
 * quantity is how many providers have resolved - each row lands on the word
 * that names it (word-locked through rebeat), its status flips from dormant to
 * available, and the counter at the foot climbs with them. The row the presenter actually
 * picks then takes the selection, because the argument is not that the list is
 * long, it is that the one you already pay for is already in it.
 *
 * Opaque full frame: no root fade (lessons 109), nothing at x >= SAFE_X.
 */
import React from "react";
import {AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig} from "remotion";
import {Bg, Grain, Eyebrow} from "./Bg";
import {C, FONT_BODY, FONT_HEAD} from "./theme";
import {safeX} from "./stillsafe";

export type ProviderListProps = {
  eyebrow: string;
  title: string;
  providers: {name: string; note: string}[];
  /** index of the one the presenter picks; it takes the selection last */
  pick?: number;
  pickLabel?: string;
  beats?: number[];
};

const SAFE_X = safeX(2740), LX = 200;
const ease = (x: number) => (x < 0.5 ? 4 * x ** 3 : 1 - Math.pow(-2 * x + 2, 3) / 2);

export const ProviderList: React.FC<ProviderListProps> = ({
  eyebrow, title, providers, pick = 0, pickLabel, beats,
}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const t = frame / fps;
  const at = (i: number) => (beats && beats[i] !== undefined ? beats[i] : 0.6 + i * 0.62);

  const head = spring({frame, fps, config: {damping: 22, mass: 0.9, stiffness: 120}});

  const land = providers.map((_, i) =>
    ease(interpolate(t, [at(i), at(i) + 0.5], [0, 1],
      {extrapolateLeft: "clamp", extrapolateRight: "clamp"})));
  // the panel itself arrives whole, before any row lights
  const panel = ease(interpolate(t, [0.15, 0.75], [0, 1],
    {extrapolateLeft: "clamp", extrapolateRight: "clamp"}));
  // THE ONE CONTINUOUS QUANTITY
  const loaded = land.reduce((a, b) => a + b, 0) / providers.length;
  const ready = land.filter((l) => l > 0.5).length;

  const lastAt = at(providers.length - 1) + 0.7;
  const select = ease(interpolate(t, [lastAt, lastAt + 0.55], [0, 1],
    {extrapolateLeft: "clamp", extrapolateRight: "clamp"}));

  const STAGE_W = SAFE_X - LX;
  const TOP = 520;
  const ROW_H = Math.min(250, Math.floor((1850 - TOP) / providers.length));

  return (
    <AbsoluteFill>
      <Bg />

      <div style={{position: "absolute", left: LX, top: 240}}>
        <Eyebrow on={head}>{eyebrow}</Eyebrow>
      </div>
      <div style={{
        position: "absolute", left: LX, top: 310, width: STAGE_W,
        opacity: head,
        fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 112, letterSpacing: -2,
        color: C.paper, textShadow: "0 6px 34px rgba(0,0,0,.9)",
      }}>{title}</div>

      {/* the panel */}
      <div style={{
        position: "absolute", left: LX, top: TOP - 26, width: STAGE_W,
        height: providers.length * ROW_H + 52,
        background: "rgba(250,250,250,.045)",
        border: "3px solid rgba(250,250,250,.18)",
        boxShadow: "0 30px 90px rgba(0,0,0,.7)", opacity: head * panel,
      }} />

      {providers.map((p, i) => {
        const l = land[i];
        const chosen = i === pick;
        const sel = chosen ? select : 0;
        const y = TOP + i * ROW_H;
        return (
          <React.Fragment key={p.name}>
            {sel > 0.02 ? (
              <div style={{
                position: "absolute", left: LX + 8, top: y + 6,
                width: STAGE_W - 16, height: ROW_H - 12,
                background: `rgba(198,12,12,${0.14 * sel})`,
                border: `3px solid ${C.accent}`, opacity: sel,
                boxShadow: `0 0 46px ${C.accent}44`,
              }} />
            ) : null}
            {/* THE CATALOGUE IS ALREADY THERE; the rows RESOLVE.
                Hiding unlanded rows left the panel empty for the five seconds
                between "Anthropic is in the provider list" and "So is OpenAI",
                which reads as a graphic that has not loaded. A dim row that
                lights on its own word says the same thing and fills the frame,
                and it is truer to what the settings panel actually looks like. */}
            <div style={{
              position: "absolute", left: LX + 44, top: y, width: STAGE_W - 88, height: ROW_H,
              display: "flex", alignItems: "center", gap: 34,
              opacity: 0.22 + 0.78 * Math.min(1, l * 1.4),
              transform: `translateX(${((1 - l) * -18).toFixed(1)}px)`,
              borderTop: i ? "2px solid rgba(250,250,250,.09)" : "none",
            }}>
              <div style={{
                width: 30, height: 30, flex: "0 0 auto",
                background: l > 0.5 ? C.accentLit : "rgba(250,250,250,.20)",
                boxShadow: l > 0.5 ? `0 0 ${16 + sel * 30}px ${C.accent}` : "none",
              }} />
              <div style={{
                fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 84, letterSpacing: -1,
                color: C.paper, width: 700,
              }}>{p.name}</div>
              <div style={{
                fontFamily: FONT_BODY, fontSize: 48, fontWeight: 600,
                color: "rgba(250,250,250,.55)",
              }}>{p.note}</div>
              <div style={{
                marginLeft: "auto",
                fontFamily: FONT_BODY, fontSize: 38, fontWeight: 800,
                letterSpacing: ".2em", textTransform: "uppercase",
                color: sel > 0.5 ? C.accentLit : "rgba(250,250,250,.42)",
                whiteSpace: "nowrap",
              }}>{sel > 0.5 ? (pickLabel ?? "selected") : "ships with it"}</div>
            </div>
          </React.Fragment>
        );
      })}

      {/* the loader, drawn from the same quantity */}
      <div style={{
        position: "absolute", left: LX, top: TOP + providers.length * ROW_H + 62,
        display: "flex", alignItems: "center", gap: 28,
      }}>
        <div style={{width: STAGE_W - 340, height: 8, background: "rgba(250,250,250,.12)"}} />
        <div style={{
          position: "absolute", left: 0, top: 0,
          width: (STAGE_W - 340) * loaded, height: 8, background: C.accent,
          boxShadow: `0 0 ${24 + loaded * 30}px ${C.accent}`,
        }} />
        <div style={{
          fontFamily: FONT_BODY, fontSize: 38, fontWeight: 800,
          letterSpacing: ".18em", textTransform: "uppercase", color: C.accentLit,
          whiteSpace: "nowrap",
        }}>{ready} providers</div>
      </div>

      <Grain />
    </AbsoluteFill>
  );
};
