// #10 Diagram Design, #9 Scientific, #8 Cybersecurity mechanisms.
import React from "react";
import {AbsoluteFill, Img, staticFile, useCurrentFrame, useVideoConfig, interpolate} from "remotion";
import {Glass, Room, Words, rgba, PAPER, MUTE, FONT_HEAD, FONT_BODY, FONT_MONO, enter, easeOut, easeInOut, backOut, clamp01} from "./glass";

type At = {at: number};
const useT = () => { const f = useCurrentFrame(); const {fps, width, height, durationInFrames} = useVideoConfig(); return {t: f / fps, fps, W: width, H: height, D: durationInFrames / fps}; };
const fadeOut = (t: number, D: number, d = 0.35) => interpolate(t, [D - d, D], [1, 0], {extrapolateLeft: "clamp", extrapolateRight: "clamp"});
const sideX = (W: number, w: number, side: "left" | "right") => side === "left" ? 170 : W - 170 - w;
const lerp = (a: number, b: number, p: number) => a + (b - a) * p;
const rnd = (i: number) => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

/** "an ugly box-and-arrow mess" -> "an editorial eye": the SAME boxes, jittering
 *  grey and crooked, snap into a clean editorial layout. */
export const DiagramMess: React.FC<{hue: string; clean: At; side?: "left" | "right"}> = ({hue, clean, side = "right"}) => {
  const {t, W, H, D} = useT();
  const w = 1300, h = 1180, x = sideX(W, w, side), y = Math.round((H - h) / 2);
  const inP = enter(t, 0, 0.5, backOut);
  const c = enter(t, clean.at, 0.9, easeInOut);
  // [messy x,y,w,h, clean x,y,w,h]
  // [messy x,y,w,h, clean x,y,w,h], every box INSIDE the paper (w-100 x h-120 =
  // 1200 x 1060) in BOTH states and through the lerp: a 3-column grid of
  // 340-wide cells at x 60/430/800 (right edge 1140) and rows at 60/330/600/870
  const B = [
    [430, 70, 330, 110, 430, 60, 340, 120], [80, 300, 300, 130, 60, 330, 340, 120], [790, 270, 330, 100, 800, 330, 340, 120],
    [140, 560, 260, 140, 60, 600, 340, 120], [650, 600, 340, 120, 430, 600, 340, 120], [380, 860, 300, 110, 800, 600, 340, 120],
    [820, 850, 300, 120, 430, 870, 340, 120],
  ];
  const L = [[0, 1], [0, 2], [1, 3], [1, 4], [2, 4], [4, 5], [4, 6], [3, 5]];
  const box = (i: number) => {
    const b = B[i]; const j = (1 - c);
    const jx = Math.sin(t * 7 + i * 2) * 5 * j, jy = Math.cos(t * 6 + i) * 5 * j;
    return {x: lerp(b[0], b[4], c) + jx, y: lerp(b[1], b[5], c) + jy, w: lerp(b[2], b[6], c), h: lerp(b[3], b[7], c), rot: (rnd(i) - 0.5) * 9 * j};
  };
  const inner = {x: 50, y: 60};
  return (
    <AbsoluteFill style={{opacity: fadeOut(t, D)}}>
      <div style={{position: "absolute", left: x, top: y + (1 - inP) * 100, width: w, height: h, opacity: clamp01(inP * 1.5)}}>
        <Glass hue={c > 0.5 ? hue : "#9A9AA6"} w={w} h={h} r={48} glow={0.6 + 0.8 * c}>
          <div style={{position: "absolute", left: inner.x, top: inner.y, width: w - 100, height: h - 120, borderRadius: 30, overflow: "hidden",
            background: `rgba(${lerp(236, 244, c)},${lerp(236, 240, c)},${lerp(236, 233, c)},${0.92})`}}>
            <svg width={w - 100} height={h - 120} style={{position: "absolute", left: 0, top: 0}}>
              {L.map(([a, b], i) => {
                const A = box(a), Bx = box(b);
                const x1 = A.x + A.w / 2, y1 = A.y + A.h, x2 = Bx.x + Bx.w / 2, y2 = Bx.y;
                const my = (y1 + y2) / 2;
                const path = c > 0.5 ? `M${x1} ${y1} V${my} H${x2} V${y2 - 12}` : `M${x1} ${y1} L${x2 + (rnd(i) - 0.5) * 60} ${y2 - 12}`;
                return <path key={i} d={path} fill="none" stroke={c > 0.5 ? "#2a2522" : "#555"} strokeWidth={c > 0.5 ? 3 : 4}
                  strokeDasharray={c > 0.5 ? undefined : "2 0"} opacity={0.8} />;
              })}
            </svg>
            {B.map((_, i) => {
              const b = box(i);
              const accent = i === 0 || i === 4;
              return <div key={i} style={{position: "absolute", left: b.x, top: b.y, width: b.w, height: b.h, transform: `rotate(${b.rot}deg)`,
                borderRadius: lerp(0, 22, c), background: c > 0.5 && i === 6 ? "#111" : c > 0.5 ? "#F6F2EC" : "#D7D7D7",
                border: `${lerp(3, 2.5, c)}px solid ${c > 0.5 ? (accent ? hue : "#2a2522") : "#777"}`,
                display: "flex", alignItems: "center", padding: "0 26px", gap: 14}}>
                <div style={{width: lerp(150, 60, c), height: 14, borderRadius: 7, background: c > 0.5 ? (accent ? hue : "#2a2522") : "#9a9a9a"}} />
                {c > 0.5 && <div style={{width: 120, height: 10, borderRadius: 5, background: i === 6 ? "#666" : "#c9c1b6"}} />}
              </div>;
            })}
          </div>
        </Glass>
      </div>
    </AbsoluteFill>
  );
};

/** An abstract editorial diagram that DRAWS ITSELF (nodes pop, connectors
 *  route, one accent path lights). Deliberately NOT the presenter's funnel: the real
 *  before/after is the payoff a few seconds later and must not be shown early. */
const MiniDiagram: React.FC<{hue: string; t: number; at: number; w: number; h: number; dark?: boolean}> = ({hue, t, at, w, h, dark}) => {
  const N = [[0.5, 0.14], [0.2, 0.46], [0.5, 0.46], [0.8, 0.46], [0.32, 0.82], [0.68, 0.82]];
  const L = [[0, 1], [0, 2], [0, 3], [2, 4], [2, 5], [1, 4], [3, 5]];
  const bw = w * 0.2, bh = h * 0.14, ink = dark ? "#EDE7DE" : "#2a2522";
  return <svg width={w} height={h} style={{position: "absolute", left: 0, top: 0}}>
    {L.map(([a, b], k) => {
      const p = enter(t, at + 0.35 + k * 0.1, 0.35);
      const A = N[a], B = N[b], x1 = A[0] * w, y1 = A[1] * h + bh / 2, x2 = B[0] * w, y2 = B[1] * h - bh / 2, my = (y1 + y2) / 2;
      const acc = k === 1 || k === 4;
      const len = Math.abs(my - y1) + Math.abs(x2 - x1) + Math.abs(y2 - my);
      return <path key={k} d={`M${x1} ${y1} V${my} H${x2} V${y2}`} fill="none" stroke={acc ? hue : ink} strokeOpacity={acc ? 1 : 0.6}
        strokeWidth={acc ? 4 : 2.5} strokeDasharray={len} strokeDashoffset={len * (1 - p)} />;
    })}
    {N.map(([nx, ny], k) => {
      const p = enter(t, at + k * 0.08, 0.35, backOut);
      return <g key={k} transform={`translate(${nx * w} ${ny * h}) scale(${p})`}>
        <rect x={-bw / 2} y={-bh / 2} width={bw} height={bh} rx={10} fill={dark ? "#1b1a1f" : "#F7F2EA"} stroke={k === 0 || k === 5 ? hue : ink} strokeWidth={2.5} />
        <rect x={-bw / 2 + 16} y={-6} width={bw * 0.28} height={8} rx={4} fill={k === 0 || k === 5 ? hue : ink} />
        <rect x={-bw / 2 + 16 + bw * 0.34} y={-5} width={bw * 0.36} height={6} rx={3} fill={ink} opacity={0.3} />
      </g>;
    })}
  </svg>;
};

/** "the diagram you drop into a website or a video ... decks ... teach anything
 *  technical": the same KIND of clean diagram lands in four real-world frames,
 *  each drawing itself on its word */
export const DropIn: React.FC<{hue: string; items: ({kind: "browser" | "video" | "deck" | "teach"} & At)[]; side?: "left" | "right"}> =
  ({hue, items, side = "right"}) => {
  const {t, W, H, D} = useT();
  const w = 1050, fh = 400, gap = 46;
  const x = sideX(W, w, side);
  const total = items.length * fh + (items.length - 1) * gap;
  return (
    <AbsoluteFill style={{opacity: fadeOut(t, D)}}>
      {items.map((it, i) => {
        const p = enter(t, it.at, 0.5, backOut);
        if (p <= 0) return null;
        const y = Math.round((H - total) / 2 + i * (fh + gap));
        const pad = 26, top = it.kind === "browser" ? 50 : pad, bot = it.kind === "video" ? 60 : pad;
        const dark = it.kind === "teach";
        const label = {browser: "your website", video: "your video", deck: "your deck", teach: "your lesson"}[it.kind];
        return (
          <div key={i} style={{position: "absolute", left: x + (1 - p) * 140 * (side === "right" ? 1 : -1), top: y, width: w, height: fh,
            opacity: clamp01(p * 1.4), filter: p < 0.9 ? `blur(${(1 - p) * 12}px)` : undefined}}>
            <Glass hue={hue} w={w} h={fh} r={34} glow={1}>
              <div style={{position: "absolute", left: pad, right: pad, top, bottom: bot, borderRadius: 16, overflow: "hidden",
                background: dark ? "#0f1412" : "#F2EEE6"}}>
                {it.kind === "deck" && <div style={{position: "absolute", left: 24, top: 18, fontFamily: FONT_HEAD, fontWeight: 800, fontSize: 30, color: "#2a2522"}}>How the funnel works</div>}
                {it.kind === "teach" && <div style={{position: "absolute", left: 24, top: 16, fontFamily: FONT_MONO, fontSize: 26, color: hue}}>Lesson 3 · request lifecycle</div>}
                <div style={{position: "absolute", left: it.kind === "browser" ? 260 : 60, right: 60, top: it.kind === "deck" || it.kind === "teach" ? 60 : 14, bottom: 14}}>
                  <MiniDiagram hue={hue} t={t} at={it.at + 0.2} w={w - 2 * pad - (it.kind === "browser" ? 320 : 120)} h={fh - top - bot - (it.kind === "deck" || it.kind === "teach" ? 74 : 28)} dark={dark} />
                </div>
                {it.kind === "browser" && <div style={{position: "absolute", left: 24, top: 24, width: 200}}>
                  <div style={{height: 18, width: 160, borderRadius: 9, background: "#2a2522"}} />
                  {[0, 1, 2, 3].map((k) => <div key={k} style={{height: 10, width: 190 - k * 24, marginTop: 18, borderRadius: 5, background: "#c9c1b6"}} />)}
                </div>}
                {it.kind === "teach" && (() => { const tp = (t - it.at - 1) * 0.9; return tp > 0 ? <div style={{position: "absolute",
                  left: 120 + (Math.sin(tp) * 0.5 + 0.5) * (w - 400), top: 120 + (Math.cos(tp * 1.3) * 0.5 + 0.5) * (fh - 260), width: 34, height: 34, borderRadius: 17,
                  background: hue, boxShadow: `0 0 26px ${hue}`}} /> : null; })()}
              </div>
              {it.kind === "browser" && <div style={{position: "absolute", left: 28, top: 16, display: "flex", gap: 10}}>
                {["#FF5F57", "#FEBC2E", "#28C840"].map((c) => <span key={c} style={{width: 16, height: 16, borderRadius: 8, background: c}} />)}</div>}
              {it.kind === "video" && <div style={{position: "absolute", left: 28, right: 28, bottom: 24, height: 12, borderRadius: 6, background: rgba("#fff", 0.15)}}>
                <div style={{width: `${clamp01((t - it.at) / 5) * 100}%`, height: "100%", borderRadius: 6, background: "#FF0033"}} /></div>}
              {it.kind === "deck" && <div style={{position: "absolute", right: 40, bottom: 34, fontFamily: FONT_MONO, fontSize: 26, color: "#2a2522",
                background: rgba("#fff", 0.85), padding: "6px 14px", borderRadius: 10}}>4 / 12</div>}
              <div style={{position: "absolute", right: 30, top: it.kind === "browser" ? 12 : -2, transform: "translateY(-100%)", fontFamily: FONT_BODY, fontWeight: 700,
                fontSize: 28, letterSpacing: "0.12em", color: MUTE, textTransform: "uppercase"}}>{label}</div>
            </Glass>
          </div>);
      })}
    </AbsoluteFill>
  );
};

type Side = {src: string; ar: number; title: string; bg?: string};
/** BEFORE / AFTER, as a scene. Before alone first; on `split` both side by side;
 *  on `judge` the before dims and the after lifts. `tall` scrolls both pages in sync. */
export const BeforeAfter: React.FC<{hue: string; before: Side; after: Side; split: At; judge?: At; tall?: boolean; scroll?: any[]; afterFirst?: At; prompt?: {text: string} & At; revealBefore?: number; crown?: At}> =
  ({hue, before, after, split, judge, tall, scroll, afterFirst, prompt, revealBefore = 0, crown}) => {
  const {t, W, H} = useT();
  const SAFE = 2700, LX = 170, TOP = 200, BOT = 1990;
  const sp = enter(t, split.at, 0.8, easeInOut);
  const af = afterFirst ? enter(t, afterFirst.at, 0.6, easeInOut) : 0;
  const jd = judge ? enter(t, judge.at, 0.5) : 0;
  const cr = crown ? enter(t, crown.at, 0.5, backOut) : jd;
  const SW = SAFE - LX, SH = BOT - TOP;
  // solo geometry and split geometry; lerp between
  const solo = (ar: number) => { let w = SW, h = tall ? SH : w / ar + 64; if (h > SH) { h = SH; w = tall ? Math.min(SW, h * 0.9) : (h - 64) * ar; } return {w, h}; };
  const half = (ar: number) => { const w = (SW - 80) / 2; let h = tall ? SH : w / ar + 64; if (h > SH) { h = SH; } return {w, h}; };
  let sf = 0;
  if (scroll && scroll.length > 1) sf = interpolate(t, scroll.map((k: any) => typeof k[0] === "object" ? k[0].at : k[0]), scroll.map((k: any) => k[1]), {extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: easeInOut});
  const win = (s: Side, which: 0 | 1) => {
    const a = solo(s.ar), b = half(s.ar);
    // before starts centred; after starts off right (or replaces before when afterFirst)
    const soloX = LX + (SW - a.w) / 2, halfX = which === 0 ? LX : LX + SW - b.w;
    const w = lerp(a.w, b.w, sp), h = lerp(a.h, b.h, sp);
    let x = lerp(soloX, halfX, sp), op = 1;
    if (which === 1) { x = lerp(lerp(SAFE + 300, soloX, af), halfX, sp); op = Math.max(sp, af); }
    if (which === 0 && af > 0 && sp < 1) { op = 1 - af * (1 - sp); }
    const y = TOP + (SH - h) / 2;
    const dim = which === 0 ? jd : 0, lift = which === 1 ? cr : 0;
    const innerW = w, innerH = h - 64;
    const mediaH = tall ? innerW / s.ar : innerH;
    const maxS = Math.max(0, mediaH - innerH);
    return (
      <div key={which} style={{position: "absolute", left: x, top: y - lift * 20, width: w, height: h, opacity: op,
        filter: dim > 0 ? `saturate(${1 - dim * 0.6}) brightness(${1 - dim * 0.35})` : undefined, transform: `scale(${1 + lift * 0.02})`}}>
        <Glass hue={which === 1 ? hue : "#8E8E99"} w={w} h={h} r={30} glow={which === 1 ? 0.8 + lift : 0.5}>
          <div style={{position: "absolute", left: 0, right: 0, top: 0, height: 64, display: "flex", alignItems: "center", gap: 12, paddingLeft: 26,
            borderBottom: `2px solid ${rgba("#fff", 0.08)}`}}>
            {["#FF5F57", "#FEBC2E", "#28C840"].map((c) => <span key={c} style={{width: 18, height: 18, borderRadius: 9, background: c}} />)}
            <span style={{marginLeft: 18, fontFamily: FONT_BODY, fontSize: 30, fontWeight: 600, letterSpacing: "0.08em",
              color: which === 1 ? hue : MUTE}}>{s.title}</span>
          </div>
          <div style={{position: "absolute", left: 0, top: 64, width: innerW, height: innerH, overflow: "hidden", background: s.bg || "#fff"}}>
            {/* revealBefore: the default diagram GENERATES top to bottom, line by line, the way a bot draws it */}
            <Img src={staticFile(s.src)} style={{position: "absolute", left: 0, top: -sf * maxS, width: innerW, height: mediaH, objectFit: "contain",
              clipPath: which === 0 && revealBefore > 0 ? `inset(0 0 ${(1 - clamp01((t - 0.3) / revealBefore)) * 100}% 0)` : undefined}} />
            {which === 0 && revealBefore > 0 && t < revealBefore + 0.3 && <div style={{position: "absolute", left: 0, right: 0, height: 6,
              top: clamp01((t - 0.3) / revealBefore) * innerH, background: "#9A9AA6", boxShadow: "0 0 24px #9A9AA6"}} />}
          </div>
        </Glass>
      </div>);
  };
  return (
    <AbsoluteFill>
      <Room hue={hue} t={t} W={W} H={H} />
      {win(before, 0)}{win(after, 1)}
      {/* the presenter's actual request, typed over the before, until the after answers it */}
      {prompt && (() => {
        const p = enter(t, prompt.at, 0.4, backOut) * (1 - (afterFirst ? enter(t, afterFirst.at, 0.4) : sp));
        if (p <= 0.01) return null;
        const n = Math.max(0, Math.min(prompt.text.length, Math.floor((t - prompt.at) * 28)));
        const pw = 1900;
        return <div style={{position: "absolute", left: LX + (SW - pw) / 2, top: BOT - 300 + (1 - p) * 60, width: pw, height: 190, opacity: p}}>
          <Glass hue={hue} w={pw} h={190} r={60} glow={1.6} lit={1.4}>
            <div style={{position: "absolute", left: 40, top: 0, bottom: 0, display: "flex", alignItems: "center", gap: 28}}>
              <div style={{width: 110, height: 110, borderRadius: 55, overflow: "hidden", flex: "none", boxShadow: `0 0 0 3px ${hue}`}}>
                <Img src={staticFile("avatar.svg")} style={{width: "100%", height: "100%"}} /></div>
              <span style={{fontFamily: FONT_BODY, fontWeight: 600, fontSize: 60, color: "#fff"}}>{prompt.text.slice(0, n)}
                {n < prompt.text.length && <span style={{opacity: Math.floor(t * 4) % 2 ? 0 : 1}}>|</span>}</span>
            </div>
          </Glass>
        </div>;
      })()}
    </AbsoluteFill>
  );
};

/** a command typed into a glass terminal, keystroke by keystroke, then its output */
export const CMD_CPS = 34;
export const GlassCommand: React.FC<{hue: string; cmd: string; out: string[]; type: At; side?: "left" | "right" | "bottom"; prompt?: string; cps?: number}> =
  ({hue, cmd, out, type, side = "bottom", prompt = "$", cps = CMD_CPS}) => {
  const {t, W, H, D} = useT();
  const w = side === "bottom" ? 2100 : 1250, h = 200 + out.length * 74;
  const x = side === "bottom" ? (W - w) / 2 : sideX(W, w, side), y = side === "bottom" ? H - 90 - h : (H - h) / 2;
  const inP = enter(t, 0, 0.45, backOut);
  const n = Math.max(0, Math.min(cmd.length, Math.floor((t - type.at) * cps)));
  const doneAt = type.at + cmd.length / cps + 0.25;
  return (
    <AbsoluteFill style={{opacity: fadeOut(t, D)}}>
      <div style={{position: "absolute", left: x, top: y + (1 - inP) * 80, width: w, height: h, opacity: clamp01(inP * 1.5)}}>
        <Glass hue={hue} w={w} h={h} r={36} glow={1.1}>
          <div style={{position: "absolute", left: 30, top: 26, display: "flex", gap: 12}}>
            {["#FF5F57", "#FEBC2E", "#28C840"].map((c) => <span key={c} style={{width: 18, height: 18, borderRadius: 9, background: c}} />)}
          </div>
          <div style={{position: "absolute", left: 50, right: 40, top: 80, fontFamily: FONT_MONO, fontSize: w > 1500 ? 50 : 40, color: PAPER, whiteSpace: "nowrap"}}>
            <span style={{color: hue}}>{prompt} </span>{cmd.slice(0, n)}
            {n < cmd.length && <span style={{opacity: Math.floor(t * 4) % 2 ? 0 : 1}}>▋</span>}
          </div>
          {out.map((o, i) => {
            const p = enter(t, doneAt + i * 0.28, 0.25);
            return <div key={i} style={{position: "absolute", left: 50, top: 160 + i * 74, opacity: p, fontFamily: FONT_MONO,
              fontSize: w > 1500 ? 44 : 36, color: i === out.length - 1 ? hue : MUTE, whiteSpace: "nowrap"}}>{o}</div>;
          })}
        </Glass>
      </div>
    </AbsoluteFill>
  );
};

/** "instead of a confident guess, you get work that holds up" */
export const GuessVsProof: React.FC<{hue: string; flip: At; guess: string; proofImg: string; stat: string; side?: "left" | "right"}> =
  ({hue, flip, guess, proofImg, stat, side = "right"}) => {
  const {t, W, H, D} = useT();
  const w = 1250, h = 980, x = sideX(W, w, side), y = (H - h) / 2;
  const inP = enter(t, 0, 0.45, backOut), f = enter(t, flip.at, 0.6, easeInOut);
  return (
    <AbsoluteFill style={{opacity: fadeOut(t, D)}}>
      <div style={{position: "absolute", left: x, top: y + (1 - inP) * 80, width: w, height: h, opacity: clamp01(inP * 1.5)}}>
        <Glass hue={f > 0.5 ? hue : "#60A5FA"} w={w} h={h} r={44} glow={1.1}>
          <div style={{position: "absolute", left: 50, right: 50, top: 60, opacity: 1 - f, filter: f > 0 ? `blur(${f * 16}px)` : undefined}}>
            <div style={{fontFamily: FONT_BODY, fontSize: 56, lineHeight: 1.3, color: PAPER}}>{guess}</div>
            <div style={{marginTop: 50, display: "inline-flex", gap: 16, alignItems: "center", padding: "14px 28px", borderRadius: 30,
              background: rgba("#60A5FA", 0.2), boxShadow: `inset 0 0 0 2px ${rgba("#60A5FA", 0.7)}`, fontFamily: FONT_MONO, fontSize: 38, color: "#FF8A80"}}>
              sources: 0 · tests run: 0</div>
          </div>
          <div style={{position: "absolute", left: 40, right: 40, top: 40, bottom: 160, opacity: f, borderRadius: 26, overflow: "hidden", background: "#fff",
            transform: `scale(${0.92 + 0.08 * f})`}}>
            <Img src={staticFile(proofImg)} style={{width: "100%", height: "100%", objectFit: "contain"}} />
          </div>
          <div style={{position: "absolute", left: 50, bottom: 46, opacity: f, fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 76, color: "#fff",
            textShadow: `0 0 40px ${rgba(hue, 0.9)}`}}>{stat}</div>
        </Glass>
      </div>
    </AbsoluteFill>
  );
};

/** "code ships with holes in it": an editor where holes open on the lines */
export const CodeHoles: React.FC<{hue: string; holes: ({line: number} & At)[]; side?: "left" | "right"}> = ({hue, holes, side = "left"}) => {
  const {t, W, H, D} = useT();
  const w = 1200, h = 1100, x = sideX(W, w, side), y = (H - h) / 2;
  const inP = enter(t, 0, 0.45, backOut);
  const lines = [[0, .55, "#C792EA"], [1, .7, "#82AAFF"], [1, .42, "#C3E88D"], [2, .8, "#F4F4F8"], [2, .5, "#F78C6C"], [1, .35, "#82AAFF"], [0, .2, "#C792EA"],
    [0, .6, "#C792EA"], [1, .75, "#F4F4F8"], [2, .45, "#C3E88D"], [2, .66, "#F4F4F8"], [1, .3, "#82AAFF"], [0, .18, "#C792EA"]];
  return (
    <AbsoluteFill style={{opacity: fadeOut(t, D)}}>
      <div style={{position: "absolute", left: x, top: y + (1 - inP) * 80, width: w, height: h, opacity: clamp01(inP * 1.5)}}>
        <Glass hue={hue} w={w} h={h} r={40} glow={1}>
          <div style={{position: "absolute", left: 30, top: 26, display: "flex", gap: 12}}>
            {["#FF5F57", "#FEBC2E", "#28C840"].map((c) => <span key={c} style={{width: 18, height: 18, borderRadius: 9, background: c}} />)}
            <span style={{marginLeft: 16, fontFamily: FONT_MONO, fontSize: 30, color: MUTE}}>app/auth.ts</span>
          </div>
          {lines.map(([ind, len, col], i) => {
            const hole = holes.find((hh) => hh.line === i);
            const hp = hole ? enter(t, hole.at, 0.35, backOut) : 0;
            return (
              <div key={i} style={{position: "absolute", left: 50, top: 110 + i * 72, display: "flex", alignItems: "center", gap: 20, width: w - 100}}>
                <span style={{fontFamily: FONT_MONO, fontSize: 28, color: rgba("#fff", 0.3), width: 40}}>{i + 1}</span>
                <div style={{marginLeft: (ind as number) * 50, width: `${(len as number) * 80 * clamp01((t - 0.2 - i * 0.09) / 0.3)}%`, height: 22, borderRadius: 11,
                  background: hole && hp > 0 ? `linear-gradient(90deg, ${col}, ${col} 55%, transparent 55%, transparent 70%, ${col} 70%)` : (col as string), opacity: 0.85}} />
                {hole && hp > 0 && <div style={{position: "absolute", left: 120 + (ind as number) * 50 + (len as number) * 0.62 * (w - 220) * 0.8,
                  top: -18, width: 58, height: 58, borderRadius: 29, transform: `scale(${hp})`,
                  background: "radial-gradient(circle, #0b0b0f 35%, #60A5FA 36%, rgba(255,61,51,.0) 72%)",
                  boxShadow: `0 0 ${30 + 10 * Math.sin(t * 6)}px #60A5FA`}} />}
              </div>);
          })}
        </Glass>
      </div>
    </AbsoluteFill>
  );
};

/** "go through your app the way an attacker would, find the weak spots, tell you how to close them,
 *  mapped to the real security playbooks" - the findings are the REAL ones from the presenter's report */
export const AttackScan: React.FC<{hue: string; findings: ({label: string; sev: string; x: number; y: number} & At)[]; fix: At; frameworks: ({name: string} & At)[]}> =
  ({hue, findings, fix, frameworks}) => {
  const {t, W, H} = useT();
  const LX = 170, SAFE = 2700;
  const aw = SAFE - LX, ah = 1380, ax = LX, ay = 220;
  const inP = enter(t, 0, 0.5);
  const scanX = ((t * 0.55) % 1.2) * aw;
  const fx = enter(t, fix.at, 0.3);
  const sevCol = (s: string) => s === "Critical" ? "#60A5FA" : s === "High" ? "#FF8A3D" : "#FFD15C";
  return (
    <AbsoluteFill>
      <Room hue={fx > 0.5 ? hue : "#60A5FA"} t={t} W={W} H={H} floor={0.7} />
      <div style={{position: "absolute", left: ax, top: ay + (1 - inP) * 80, width: aw, height: ah, opacity: inP}}>
        <Glass hue={hue} w={aw} h={ah} r={40} glow={0.9}>
          {/* the app: a login page wireframe */}
          <div style={{position: "absolute", left: 40, right: 40, top: 30, height: 70, display: "flex", alignItems: "center", gap: 14}}>
            {["#FF5F57", "#FEBC2E", "#28C840"].map((c) => <span key={c} style={{width: 18, height: 18, borderRadius: 9, background: c}} />)}
            <div style={{marginLeft: 20, flex: 1, height: 44, borderRadius: 22, background: rgba("#fff", 0.07), fontFamily: FONT_MONO, fontSize: 28,
              color: MUTE, display: "flex", alignItems: "center", paddingLeft: 24}}>localhost:3000</div>
          </div>
          <div style={{position: "absolute", left: aw * 0.33, top: 260, width: aw * 0.34, height: 820, borderRadius: 30, background: rgba("#fff", 0.06),
            boxShadow: `inset 0 0 0 2px ${rgba("#fff", 0.12)}`}}>
            {[0, 1].map((i) => <div key={i} style={{position: "absolute", left: 60, right: 60, top: 200 + i * 170, height: 100, borderRadius: 18,
              background: rgba("#fff", 0.08), boxShadow: `inset 0 0 0 2px ${rgba("#fff", 0.15)}`}} />)}
            <div style={{position: "absolute", left: 60, right: 60, top: 560, height: 100, borderRadius: 18, background: rgba(hue, 0.4)}} />
            <div style={{position: "absolute", left: 60, top: 80, width: 300, height: 40, borderRadius: 20, background: rgba("#fff", 0.2)}} />
          </div>
          {/* attacker's scan beam, until the fix */}
          {fx < 1 && <div style={{position: "absolute", left: scanX - 200, top: 110, width: 200, bottom: 20, opacity: 1 - fx,
            background: `linear-gradient(90deg, transparent, ${rgba("#60A5FA", 0.22)} 80%, ${rgba("#60A5FA", 0.7)})`}} />}
          {findings.map((fd, i) => {
            const p = enter(t, fd.at, 0.35, backOut);
            if (p <= 0) return null;
            const fixed = enter(t, fix.at + i * 0.25, 0.3);
            const col = fixed > 0.5 ? "#3CFF9A" : sevCol(fd.sev);
            return (
              <div key={i} style={{position: "absolute", left: fd.x * aw, top: fd.y * ah, transform: `scale(${p})`, transformOrigin: "left center",
                display: "flex", alignItems: "center", gap: 22}}>
                <div style={{width: 96, height: 96, borderRadius: 48, background: rgba(col, 0.25), boxShadow: `0 0 ${30 + 14 * Math.sin(t * 6 + i)}px ${col}, inset 0 0 0 5px ${col}`,
                  display: "flex", alignItems: "center", justifyContent: "center"}}>
                  {fixed > 0.5 ? <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="#3CFF9A" strokeWidth="3.4" strokeLinecap="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
                    : <div style={{width: 18, height: 18, borderRadius: 9, background: col}} />}
                </div>
                <div style={{padding: "14px 26px", borderRadius: 22, background: rgba("#0b0b0f", 0.7), boxShadow: `inset 0 0 0 2px ${rgba(col, 0.6)}`}}>
                  <div style={{fontFamily: FONT_BODY, fontWeight: 700, fontSize: 62, color: PAPER, whiteSpace: "nowrap"}}>{fd.label}</div>
                  <div style={{fontFamily: FONT_MONO, fontSize: 42, color: col, marginTop: 6}}>{fixed > 0.5 ? "PATCHED" : fd.sev.toUpperCase()}</div>
                </div>
              </div>);
          })}
        </Glass>
      </div>
      {/* the playbooks it maps to */}
      <div style={{position: "absolute", left: LX, top: ay + ah + 60, width: SAFE - LX, display: "flex", gap: 30, justifyContent: "center"}}>
        {frameworks.map((fw, i) => {
          const p = enter(t, fw.at, 0.4, backOut);
          return <div key={i} style={{opacity: p, transform: `translateY(${(1 - p) * 40}px) scale(${0.85 + 0.15 * p})`, padding: "30px 48px", borderRadius: 36,
            background: `linear-gradient(160deg, ${rgba("#2A2A36", 0.6)}, ${rgba("#101016", 0.75)})`,
            boxShadow: `0 0 40px ${rgba(hue, 0.35)}, inset 0 2px 0 ${rgba("#fff", 0.25)}, inset 0 0 0 2px ${rgba(hue, 0.5)}`,
            fontFamily: FONT_HEAD, fontWeight: 800, fontSize: 64, color: PAPER, whiteSpace: "nowrap"}}>{fw.name}</div>;
        })}
      </div>
    </AbsoluteFill>
  );
};

/** "anything with a login sitting live on the internet ... a free security upgrade" */
export const LoginShield: React.FC<{hue: string; shield: At; side?: "left" | "right"}> = ({hue, shield, side = "right"}) => {
  const {t, W, H, D} = useT();
  const w = 1000, h = 980, x = sideX(W, w, side), y = (H - h) / 2;
  const inP = enter(t, 0, 0.45, backOut), s = enter(t, shield.at, 0.5, backOut);
  return (
    <AbsoluteFill style={{opacity: fadeOut(t, D)}}>
      <div style={{position: "absolute", left: x, top: y + (1 - inP) * 80, width: w, height: h, opacity: clamp01(inP * 1.5)}}>
        <Glass hue={hue} w={w} h={h} r={44} glow={0.6 + s}>
          <div style={{position: "absolute", left: 90, top: 90, width: 320, height: 34, borderRadius: 17, background: rgba("#fff", 0.25)}} />
          {[0, 1].map((i) => <div key={i} style={{position: "absolute", left: 90, right: 90, top: 200 + i * 170, height: 110, borderRadius: 22,
            background: rgba("#fff", 0.07), boxShadow: `inset 0 0 0 2px ${rgba("#fff", 0.16)}`}} />)}
          <div style={{position: "absolute", left: 90, right: 90, top: 560, height: 110, borderRadius: 22, background: rgba(hue, 0.5)}} />
          <div style={{position: "absolute", left: "50%", top: 300, width: 420, height: 480, marginLeft: -210, transform: `scale(${s})`, opacity: s,
            filter: `drop-shadow(0 0 40px ${hue})`}}>
            <svg width="420" height="480" viewBox="0 0 24 27"><path d="M12 1l10 4v8c0 6.5-4.3 11.2-10 13-5.7-1.8-10-6.5-10-13V5z" fill={rgba(hue, 0.35)} stroke={hue} strokeWidth="1.1" />
              <path d="M7.5 13.5l3 3 6-6.5" fill="none" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" /></svg>
          </div>
          <div style={{position: "absolute", right: 60, bottom: 60, opacity: s, fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 120, color: "#fff",
            textShadow: `0 0 40px ${hue}`}}>$0</div>
        </Glass>
      </div>
    </AbsoluteFill>
  );
};

/** "the name says Anthropic but it's a community pack" */
export const Disclaimer: React.FC<{hue: string; strike: At; tag: At; repo: string; word: string; side?: "left" | "right"; added?: At}> =
  ({hue, strike, tag, repo, word, side = "right", added}) => {
  const {t, W, H, D} = useT();
  const w = 1250, h = 640, x = sideX(W, w, side), y = (H - h) / 2;
  const inP = enter(t, 0, 0.45, backOut), s = enter(t, strike.at, 0.4), g = enter(t, tag.at, 0.45, backOut);
  const i0 = repo.indexOf(word);
  return (
    <AbsoluteFill style={{opacity: fadeOut(t, D)}}>
      <div style={{position: "absolute", left: x, top: y + (1 - inP) * 80, width: w, height: h, opacity: clamp01(inP * 1.5)}}>
        <Glass hue={hue} w={w} h={h} r={44} glow={1}>
          <div style={{position: "absolute", left: 60, top: 60, display: "flex", alignItems: "center", gap: 20}}>
            <Img src={staticFile("logos/si/github_w.svg")} style={{width: 60}} />
            <span style={{fontFamily: FONT_MONO, fontSize: 36, color: MUTE}}>github.com/mukul975</span>
          </div>
          <div style={{position: "absolute", left: 60, right: 40, top: 170, fontFamily: FONT_MONO, fontSize: 58, color: PAPER, whiteSpace: "nowrap"}}>
            <span style={{position: "relative"}}>
              {/* "its creator just added Anthropic to the name": the word is deleted, then typed back in by hand */}
              {(() => {
                const full = repo.slice(i0, i0 + word.length);
                if (!added || t < added.at) return <span style={{color: s > 0.5 ? "#FF8A80" : PAPER}}>{full}</span>;
                const k = t - added.at, del = Math.min(full.length, Math.floor(k * 22)), back = Math.max(0, Math.floor((k - full.length / 22 - 0.35) * 12));
                const shown = back > 0 ? full.slice(0, Math.min(full.length, back)) : full.slice(0, full.length - del);
                return <span style={{color: "#FFD15C", background: rgba("#FFD15C", 0.15), borderRadius: 8}}>{shown}<span style={{opacity: Math.floor(t * 4) % 2 ? 0 : 1, color: "#fff"}}>|</span></span>;
              })()}
              <span style={{position: "absolute", left: 0, top: "52%", height: 7, width: `${s * 100}%`, background: "#60A5FA", borderRadius: 4,
                boxShadow: "0 0 18px #60A5FA"}} />
            </span>{repo.slice(i0 + word.length)}
          </div>
          <div style={{position: "absolute", left: 60, top: 330, display: "flex", gap: 28, opacity: g, transform: `translateY(${(1 - g) * 30}px)`}}>
            {[["COMMUNITY PACK", hue], ["NOT AFFILIATED", "#FF8A80"]].map(([txt, c]) => (
              <div key={txt} style={{padding: "22px 36px", borderRadius: 30, background: rgba(c, 0.18), boxShadow: `inset 0 0 0 3px ${rgba(c, 0.8)}, 0 0 30px ${rgba(c, 0.4)}`,
                fontFamily: FONT_HEAD, fontWeight: 800, fontSize: 48, color: "#fff", whiteSpace: "nowrap"}}>{txt}</div>))}
          </div>
        </Glass>
      </div>
    </AbsoluteFill>
  );
};
