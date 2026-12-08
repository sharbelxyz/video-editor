// FULL-FRAME DEMO SCENE in the glass room. Every green-highlighted BROLL in
// the script has no screen recording behind it: the material is their own
// screenshots, HTML pages rendered to captures, the repos' own demo GIFs and
// the Hyperframes MP4. This frames them as real artefacts in a glass window,
// one PANE at a time (one idea per frame), beside the live camera bubble.
//
// The cutter composites the live camera into DEFAULT_BUBBLE (2784,298,884x1564);
// this scene draws a glass rim around that rect so the bubble sits IN the
// glass system rather than on top of it, and keeps every pixel of content
// left of SAFE_X.
import React from "react";
import {AbsoluteFill, Img, OffthreadVideo, staticFile, useCurrentFrame, useVideoConfig, interpolate} from "remotion";
import {Room, Glass, Words, rgba, PAPER, MUTE, FONT_HEAD, FONT_BODY, FONT_MONO, enter, easeOut, easeInOut} from "./glass";

export type Pane = {
  src: string; kind?: "img" | "video"; ar: number;        // ar = width / height of the media
  at: number; until?: number;                              // seconds in the scene
  title?: string;                                          // window title bar text
  scroll?: any[];                             // [t, fraction 0..1 of max scroll]
  mode?: "fit" | "tall";                                   // tall: window fixed, media scrolls
  startFrom?: number; muted?: boolean; bg?: string;
  stamp?: {at: number; text: string; sub?: string};        // a measured figure landing beside the window
  marks?: [number, number, number, number][];              // MEASURED rects (fractions of the media), drawn from the first frame
};

const BUB = {x: 2784, y: 298, w: 884, h: 1564};
const LX = 170, RX = 2664, TOP = 330, BOT = 1990;

export const GlassShot: React.FC<{hue: string; panes: Pane[]; head?: string; headAt?: number; accent?: string[]; bubble?: boolean}> =
  ({hue, panes, head, headAt = 0.2, accent = [], bubble = true}) => {
  const f = useCurrentFrame();
  const {fps, width: W, height: H} = useVideoConfig();
  const t = f / fps;
  const top = head ? TOP + 40 : TOP - 120;
  const SW = RX - LX, SH = BOT - top;

  // which pane is up: the latest whose `at` has passed
  let cur = 0;
  panes.forEach((p, i) => { if (t >= p.at) cur = i; });

  return (
    <AbsoluteFill>
      <Room hue={hue} t={t} W={W} H={H} />
      {head && <div style={{position: "absolute", left: LX + 10, top: 120, width: SW}}>
        <Words text={head} t={t} start={headAt} step={0.07} size={92} weight={800} accent={accent} accentColor={hue} glow={hue} />
      </div>}
      {panes.map((p, i) => {
        if (Math.abs(i - cur) > 1) return null;
        const inP = enter(t, p.at, 0.55, easeOut);
        const next = panes[i + 1];
        const outP = next ? enter(t, next.at, 0.45, easeInOut) : 0;
        if (inP <= 0 || outP >= 1) return null;
        // window geometry: fit the media's aspect inside the stage (reserve, then fit)
        const chrome = 64;
        let ww: number, wh: number;
        if (p.mode === "tall") { wh = SH; ww = Math.min(SW, Math.round(wh * 0.82)); }
        else {
          ww = SW; wh = Math.round(ww / p.ar) + chrome;
          if (wh > SH) { wh = SH; ww = Math.round((wh - chrome) * p.ar); }
        }
        const x = Math.round(LX + (SW - ww) / 2), y = Math.round(top + (SH - wh) / 2);
        const innerW = ww, innerH = wh - chrome;
        const mediaH = p.mode === "tall" ? Math.round(innerW / p.ar) : innerH;
        const maxScroll = Math.max(0, mediaH - innerH);
        let sf = 0;
        if (p.scroll && p.scroll.length) {
          const ts = p.scroll.map((k: any) => typeof k[0] === "object" ? k[0].at : k[0]), vs = p.scroll.map((k: any) => k[1]);
          sf = ts.length === 1 ? vs[0] : interpolate(t, ts, vs, {extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: easeInOut});
        }
        // entry: rise + resolve from blur; exit: slide left + blur (the reference's whip)
        const dx = -outP * 520, dy = (1 - inP) * 140;
        const blur = Math.max((1 - inP) * 16, outP * 22);
        return (
          <div key={i} style={{position: "absolute", left: x + dx, top: y + dy, width: ww, height: wh,
            opacity: inP * (1 - outP), filter: blur > 0.5 ? `blur(${blur}px)` : undefined,
            transform: `perspective(3000px) rotateY(${outP * 10}deg)`}}>
            <Glass hue={hue} w={ww} h={wh} r={34} glow={1.0}>
              <div style={{position: "absolute", left: 0, right: 0, top: 0, height: chrome, display: "flex", alignItems: "center",
                gap: 14, paddingLeft: 30, borderBottom: `2px solid ${rgba("#fff", 0.08)}`}}>
                {["#FF5F57", "#FEBC2E", "#28C840"].map((c) => <span key={c} style={{width: 20, height: 20, borderRadius: 10, background: c, opacity: 0.9}} />)}
                <span style={{marginLeft: 22, fontFamily: FONT_BODY, fontSize: 30, color: MUTE, letterSpacing: "0.02em"}}>{p.title || ""}</span>
              </div>
              <div style={{position: "absolute", left: 0, top: chrome, width: innerW, height: innerH, overflow: "hidden",
                background: p.bg || "#0c0c10"}}>
                {p.kind === "video" ? (
                  <OffthreadVideo src={staticFile(p.src)} startFrom={Math.round((p.startFrom || 0) * fps)} muted={p.muted !== false}
                    style={{width: "100%", height: "100%", objectFit: "contain"}} />
                ) : (
                  <Img src={staticFile(p.src)} style={{position: "absolute", left: 0, top: -Math.round(sf * maxScroll),
                    width: innerW, height: mediaH, objectFit: p.mode === "tall" ? "fill" : "contain"}} />
                )}
                {/* highlight = typography: full strength from the pane's first frame. The box has the media's own
                    ratio in "fit" mode, so the measured fractions address exactly what is on screen. */}
                {(p.marks || []).map((m, k) => (
                  <div key={k} style={{position: "absolute", left: m[0] * innerW - 14, top: m[1] * mediaH - Math.round(sf * maxScroll) - 10,
                    width: m[2] * innerW + 28, height: m[3] * mediaH + 20, borderRadius: 14,
                    boxShadow: `0 0 0 7px #2F7BFF, 0 0 50px ${rgba("#2F7BFF", 0.8)}`, background: rgba("#2F7BFF", 0.16)}} />))}
              </div>
            </Glass>
            {p.stamp && (() => {
              const s = enter(t, p.stamp.at, 0.4);
              if (s <= 0) return null;
              return <div style={{position: "absolute", right: -40, bottom: -50, opacity: s, transform: `scale(${0.85 + 0.15 * s})`, transformOrigin: "right bottom"}}>
                <div style={{position: "relative", width: 760, height: 250}}>
                  <Glass hue={hue} w={760} h={250} r={40} glow={1.4} lit={1.4}>
                    <div style={{position: "absolute", left: 44, top: 34, fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 112, color: "#fff",
                      textShadow: `0 0 50px ${rgba(hue, 0.9)}`}}>{p.stamp.text}</div>
                    {p.stamp.sub && <div style={{position: "absolute", left: 48, bottom: 30, fontFamily: FONT_BODY, fontSize: 36, color: MUTE}}>{p.stamp.sub}</div>}
                  </Glass>
                </div>
              </div>;
            })()}
          </div>
        );
      })}
    </AbsoluteFill>
  );
};
