// HOOK mechanisms. One promise, one picture (lessons 305: "go through the hook
// CLAUSE BY CLAUSE and give each promise a picture"). All are add-ons beside
// the presenter in the side margins except Countdown, which is the roadmap scene.
import React from "react";
import {AbsoluteFill, Img, OffthreadVideo, Sequence, staticFile, useCurrentFrame, useVideoConfig, interpolate} from "remotion";
import {Glass, Room, Words, rgba, PAPER, MUTE, BRAND_ACCENT, FONT_HEAD, FONT_BODY, FONT_MONO, enter, easeOut, easeInOut, backOut, clamp01} from "./glass";

type At = {at: number};
const useT = () => { const f = useCurrentFrame(); const {fps, width, height, durationInFrames} = useVideoConfig(); return {t: f / fps, fps, W: width, H: height, D: durationInFrames / fps}; };
const fadeOut = (t: number, D: number, d = 0.35) => interpolate(t, [D - d, D], [1, 0], {extrapolateLeft: "clamp", extrapolateRight: "clamp"});
const sideX = (W: number, w: number, side: "left" | "right") => side === "left" ? 170 : W - 170 - w;
const lerp = (a: number, b: number, p: number) => a + (b - a) * p;

/** "builds a full video from a single sentence": one typed sentence, then the real Hyperframes result plays */
export const HookVideo: React.FC<{hue: string; prompt: string; video: string; type: At; play: At; side?: "left" | "right"}> =
  ({hue, prompt, video, type, play, side = "right"}) => {
  const {t, fps, W, H, D} = useT();
  const w = 1240, h = 860, x = sideX(W, w, side), y = Math.round((H - h) / 2) - 40;
  const inP = enter(t, 0, 0.5, backOut);
  const n = Math.max(0, Math.min(prompt.length, Math.floor((t - type.at) * 30)));
  const pl = enter(t, play.at, 0.5);
  return (
    <AbsoluteFill style={{opacity: fadeOut(t, D)}}>
      <div style={{position: "absolute", left: x + (side === "right" ? 1 : -1) * (1 - inP) * 160, top: y, width: w, height: h, opacity: clamp01(inP * 1.5),
        filter: inP < 0.9 ? `blur(${(1 - inP) * 10}px)` : undefined}}>
        <Glass hue={hue} w={w} h={h} r={44} glow={1.3}>
          <div style={{position: "absolute", left: 36, right: 36, top: 32, height: 110, borderRadius: 26, background: rgba("#fff", 0.07),
            boxShadow: `inset 0 0 0 2px ${rgba(hue, 0.5)}`, display: "flex", alignItems: "center", padding: "0 34px",
            fontFamily: FONT_BODY, fontSize: 44, color: PAPER}}>
            <span style={{color: hue, marginRight: 20, fontWeight: 700}}>›</span>{prompt.slice(0, n)}
            {n < prompt.length && <span style={{opacity: Math.floor(t * 4) % 2 ? 0 : 1}}>|</span>}
          </div>
          <div style={{position: "absolute", left: 36, right: 36, top: 172, bottom: 36, borderRadius: 26, overflow: "hidden", background: "#07070a"}}>
            {/* render progress until the clip plays */}
            {pl < 1 && <div style={{position: "absolute", left: 60, right: 60, top: "50%", height: 14, borderRadius: 7, background: rgba("#fff", 0.1)}}>
              <div style={{width: `${clamp01((t - type.at - prompt.length / 30) / Math.max(0.3, play.at - type.at - prompt.length / 30)) * 100}%`, height: "100%",
                borderRadius: 7, background: hue, boxShadow: `0 0 24px ${hue}`}} /></div>}
            <Sequence from={Math.round(play.at * fps)}>
              <div style={{position: "absolute", inset: 0, opacity: pl}}>
                <OffthreadVideo src={staticFile(video)} muted style={{width: "100%", height: "100%", objectFit: "cover"}} />
              </div>
            </Sequence>
          </div>
        </Glass>
      </div>
    </AbsoluteFill>
  );
};

/** "eyes on the parts of the internet it's banned from": locked platforms open, a real post streams in */
export const HookReach: React.FC<{hue: string; open: At; post: At; quote: string; who: string; side?: "left" | "right"}> =
  ({hue, open, post, quote, who, side = "left"}) => {
  const {t, W, H, D} = useT();
  const w = 1180, x = sideX(W, w, side);
  const tiles = [
    {logo: "logos/si/x_w.svg", plate: "#000"},
    {logo: "logos/si/reddit_w.svg", plate: "#FF4500"},
    {logo: "logos/si/github_w.svg", plate: "#181717"},
  ];
  const o = enter(t, open.at, 0.45, backOut);
  const pp = enter(t, post.at, 0.55, easeOut);
  return (
    <AbsoluteFill style={{opacity: fadeOut(t, D)}}>
      {tiles.map((tl, i) => {
        const p = enter(t, 0.05 + i * 0.12, 0.5, backOut);
        const tx = x + i * 400, ty = 380 + (1 - p) * 80;
        return (
          <div key={i} style={{position: "absolute", left: tx, top: ty, width: 340, height: 340, opacity: clamp01(p * 1.4)}}>
            <Glass hue={hue} w={340} h={340} r={78} glow={1.1}>
              <div style={{position: "absolute", left: 70, top: 70, width: 200, height: 200, borderRadius: 50, background: tl.plate,
                display: "flex", alignItems: "center", justifyContent: "center", opacity: 0.35 + 0.65 * o,
                filter: o < 1 ? `grayscale(${1 - o})` : undefined}}>
                <Img src={staticFile(tl.logo)} style={{width: 110, height: 110}} />
              </div>
              {/* the lock: closed until `open`, then the shackle lifts and it falls away */}
              <div style={{position: "absolute", right: 22, top: 22, width: 92, height: 92, borderRadius: 46,
                background: o > 0.5 ? rgba("#3CFF9A", 0.25) : rgba("#60A5FA", 0.3),
                boxShadow: `0 0 26px ${o > 0.5 ? "#3CFF9A" : "#60A5FA"}`, display: "flex", alignItems: "center", justifyContent: "center",
                transform: `translateY(${o * -10}px)`}}>
                <svg width="52" height="52" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round">
                  <rect x="5" y="11" width="14" height="10" rx="2" />
                  <path d={o > 0.5 ? "M8 11V7a4 4 0 0 1 7.5-2" : "M8 11V7a4 4 0 0 1 8 0v4"} />
                </svg>
              </div>
            </Glass>
          </div>
        );
      })}
      {/* the real post, retrieved by Agent Reach (the presenter's demo results file) */}
      {pp > 0 && <div style={{position: "absolute", left: x, top: 820 + (1 - pp) * 120, width: w, height: 560, opacity: pp,
        filter: pp < 0.9 ? `blur(${(1 - pp) * 12}px)` : undefined}}>
        <Glass hue={hue} w={w} h={560} r={44} glow={1.2}>
          <div style={{position: "absolute", left: 50, top: 46, display: "flex", alignItems: "center", gap: 22}}>
            <div style={{width: 84, height: 84, borderRadius: 42, background: "#000", display: "flex", alignItems: "center", justifyContent: "center",
              boxShadow: `0 0 0 3px ${rgba("#fff", 0.2)}`}}><Img src={staticFile("logos/si/x_w.svg")} style={{width: 40}} /></div>
            <div style={{fontFamily: FONT_BODY, fontWeight: 700, fontSize: 42, color: PAPER}}>{who}</div>
          </div>
          <div style={{position: "absolute", left: 50, right: 50, top: 170, fontFamily: FONT_BODY, fontSize: 54, lineHeight: 1.28, color: PAPER}}>
            {quote.split(" ").map((wd, k) => <span key={k} style={{opacity: enter(t, post.at + 0.25 + k * 0.05, 0.25)}}>{wd} </span>)}
          </div>
        </Glass>
      </div>}
    </AbsoluteFill>
  );
};

/** a knowledge graph that builds, then recalls with real note filenames */
export const GraphBrain: React.FC<{hue: string; recall: At; own?: At; files: string[]; side?: "left" | "right"; title?: string}> =
  ({hue, recall, own, files, side = "right", title = "~/notes"}) => {
  const {t, W, H, D} = useT();
  const w = 1220, h = 1240, x = sideX(W, w, side), y = Math.round((H - h) / 2);
  const inP = enter(t, 0, 0.5, backOut);
  const N = [[0.5, 0.42, 1], [0.24, 0.24, .7], [0.76, 0.2, .7], [0.18, 0.6, .7], [0.82, 0.58, .7], [0.38, 0.12, .5], [0.62, 0.08, .5],
    [0.1, 0.4, .45], [0.9, 0.38, .45], [0.33, 0.78, .5], [0.68, 0.8, .5], [0.5, 0.92, .45]];
  const E = [[0, 1], [0, 2], [0, 3], [0, 4], [1, 5], [2, 6], [1, 7], [2, 8], [3, 9], [4, 10], [9, 11], [10, 11], [5, 6], [3, 7], [4, 8]];
  const gw = w - 80, gh = 760;
  const rc = enter(t, recall.at, 0.5);
  const ow = own ? enter(t, own.at, 0.4, backOut) : 0;
  return (
    <AbsoluteFill style={{opacity: fadeOut(t, D)}}>
      <div style={{position: "absolute", left: x, top: y + (1 - inP) * 120, width: w, height: h, opacity: clamp01(inP * 1.5)}}>
        <Glass hue={hue} w={w} h={h} r={48} glow={1.2}>
          <div style={{position: "absolute", left: 44, top: 34, fontFamily: FONT_MONO, fontSize: 34, color: MUTE, display: "flex", gap: 16, alignItems: "center"}}>
            <span style={{width: 14, height: 14, borderRadius: 7, background: hue, boxShadow: `0 0 14px ${hue}`}} />{title}
          </div>
          {own && <div style={{position: "absolute", right: 40, top: 22, padding: "12px 26px", borderRadius: 30, opacity: ow,
            transform: `scale(${0.7 + 0.3 * ow})`, background: rgba(hue, 0.25), boxShadow: `inset 0 0 0 2px ${rgba(hue, 0.8)}, 0 0 30px ${rgba(hue, 0.6)}`,
            fontFamily: FONT_HEAD, fontWeight: 800, fontSize: 38, color: "#fff", display: "flex", gap: 14, alignItems: "center"}}>
            <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.4"><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></svg>
            LOCAL</div>}
          <svg width={gw} height={gh} style={{position: "absolute", left: 40, top: 110}}>
            {E.map(([a, b], i) => {
              const p = enter(t, 0.25 + i * 0.07, 0.4);
              const A = N[a], B = N[b];
              const x1 = A[0] * gw, y1 = A[1] * gh, x2 = x1 + (B[0] * gw - x1) * p, y2 = y1 + (B[1] * gh - y1) * p;
              const lit = rc > 0 && (a === 0 || b === 0) ? rc : 0;
              const ph = ((t * 0.7 + i * 0.37) % 1);
              const sig = p >= 1 ? <circle cx={x1 + (B[0] * gw - x1) * ph} cy={y1 + (B[1] * gh - y1) * ph} r={9} fill="#fff" opacity={0.85 * Math.sin(Math.PI * ph)} /> : null;
              return <g key={i}>{sig}<line x1={x1} y1={y1} x2={x2} y2={y2} stroke={hue} strokeOpacity={0.14 + 0.3 * lit} strokeWidth={12} strokeLinecap="round" />
                <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={hue} strokeOpacity={0.55 + 0.45 * lit} strokeWidth={3.5} /></g>;
            })}
            {N.map(([nx, ny, r], i) => {
              const p = enter(t, 0.1 + i * 0.06, 0.4, backOut);
              const pulse = i === 0 ? 1 + 0.08 * Math.sin(t * 5) : 1;
              return <g key={i}><circle cx={nx * gw} cy={ny * gh} r={34 * r * p * pulse * 1.9} fill={hue} fillOpacity={0.12} />
                <circle cx={nx * gw} cy={ny * gh} r={22 * r * p * pulse} fill={i === 0 ? "#fff" : hue} /></g>;
            })}
          </svg>
          {/* recall: the answer arrives with its real sources */}
          <div style={{position: "absolute", left: 40, right: 40, bottom: 40, height: 330, opacity: rc, transform: `translateY(${(1 - rc) * 40}px)`}}>
            <div style={{position: "absolute", inset: 0, borderRadius: 30, background: rgba("#fff", 0.07), boxShadow: `inset 0 0 0 2px ${rgba(hue, 0.5)}`}} />
            {files.map((fl, i) => (
              <div key={i} style={{position: "absolute", left: 40, top: 34 + i * 92, display: "flex", alignItems: "center", gap: 20,
                opacity: enter(t, recall.at + 0.2 + i * 0.18, 0.3), fontFamily: FONT_MONO, fontSize: 40, color: PAPER}}>
                <span style={{color: hue}}>↳</span>{fl}
              </div>))}
          </div>
        </Glass>
      </div>
    </AbsoluteFill>
  );
};

/** "from a chatbot you talk to, into an agent that does the work" */
export const ChatToAgent: React.FC<{hue: string; agent: At; tasks: string[]; side?: "left" | "right"}> = ({hue, agent, tasks, side = "left"}) => {
  const {t, W, H, D} = useT();
  const w = 1180, h = 900, x = sideX(W, w, side), y = Math.round((H - h) / 2);
  const inP = enter(t, 0, 0.5, backOut);
  const ag = enter(t, agent.at, 0.5, easeInOut);
  return (
    <AbsoluteFill style={{opacity: fadeOut(t, D)}}>
      <div style={{position: "absolute", left: x, top: y + (1 - inP) * 100, width: w, height: h, opacity: clamp01(inP * 1.5)}}>
        <Glass hue={hue} w={w} h={h} r={48} glow={1.1}>
          {/* chatbot state: a reply that only TALKS */}
          <div style={{position: "absolute", left: 50, right: 50, top: 60, opacity: 1 - ag, transform: `scale(${1 - ag * 0.1})`, filter: ag > 0 ? `blur(${ag * 14}px)` : undefined}}>
            <div style={{fontFamily: FONT_BODY, fontSize: 32, color: MUTE, letterSpacing: "0.1em"}}>CHATBOT</div>
            {/* the chatbot keeps TALKING: lines type out one after another, a reply that never acts */}
            {[0.95, 0.88, 0.92, 0.7, 0.9, 0.82, 0.6, 0.86, 0.74, 0.9].map((wd, i) => {
              const per = Math.max(0.25, (agent.at - 0.3) / 10);
              const g = clamp01((t - 0.3 - i * per) / per);
              return <div key={i} style={{height: 30, width: `${wd * 100 * g}%`, marginTop: 30, borderRadius: 15, background: rgba("#fff", 0.16 + 0.1 * (g > 0 && g < 1 ? 1 : 0))}} />;
            })}
          </div>
          {/* agent state: work getting done */}
          <div style={{position: "absolute", left: 50, right: 50, top: 60, opacity: ag}}>
            <div style={{fontFamily: FONT_BODY, fontSize: 32, color: hue, letterSpacing: "0.1em", fontWeight: 700}}>AGENT</div>
            {tasks.map((tk, i) => {
              const p = enter(t, agent.at + 0.25 + i * 0.32, 0.3);
              const done = enter(t, agent.at + 0.55 + i * 0.32, 0.2);
              return (
                <div key={i} style={{display: "flex", alignItems: "center", gap: 30, marginTop: 44, opacity: p, transform: `translateX(${(1 - p) * 40}px)`}}>
                  <div style={{width: 72, height: 72, borderRadius: 36, flex: "none", background: done > 0.5 ? hue : rgba("#fff", 0.08),
                    boxShadow: done > 0.5 ? `0 0 30px ${hue}` : `inset 0 0 0 3px ${rgba("#fff", 0.3)}`, display: "flex", alignItems: "center", justifyContent: "center"}}>
                    {done > 0.5 && <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="#0b0b0f" strokeWidth="3.4" strokeLinecap="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>}
                  </div>
                  <div style={{fontFamily: FONT_BODY, fontWeight: 600, fontSize: 52, color: PAPER}}>{tk}</div>
                </div>);
            })}
          </div>
        </Glass>
      </div>
    </AbsoluteFill>
  );
};

/** the countdown roadmap, 10 -> 1, as a SCENE beside the bubble. Names stay blurred
 *  (bright blur reads as "there is a plan and it is this big"), #1 is never shown. */
export const Countdown: React.FC<{hue: string; items: {n: number; name: string; hue: string}[]; sweep: At; land: At}> = ({hue, items, sweep, land}) => {
  const {t, W, H} = useT();
  // 5 x 2 grid that FILLS the stage left of the bubble (10 skinny tiles in a strip
  // left the frame 70% empty in the first still)
  const SAFE = 2690, LX = 170, TOP = 330, BOT = 2010, G = 40;
  const cols = 5, rows = 2, n = items.length;
  const tw = Math.floor((SAFE - LX - (cols - 1) * G) / cols), th = Math.floor((BOT - TOP - (rows - 1) * G) / rows);
  const ld = enter(t, land.at, 0.8, easeInOut);
  return (
    <AbsoluteFill>
      <Room hue={hue} t={t} W={W} H={H} />
      <div style={{position: "absolute", left: LX, top: 120, fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 130, color: PAPER, letterSpacing: "-0.02em",
        opacity: enter(t, 0.1, 0.5) * (1 - ld), textShadow: `0 0 60px ${rgba(hue, 0.6)}`}}>THE COUNTDOWN</div>
      {items.map((it, i) => {
        const c = i % cols, r = Math.floor(i / cols);
        const p = enter(t, 0.15 + i * 0.07, 0.5, backOut);
        const lit = enter(t, sweep.at + i * 0.22, 0.25);
        const after = i < n - 1 ? enter(t, sweep.at + i * 0.22 + 0.45, 0.4) : 0;
        const first = i === 0;
        const bx = LX + c * (tw + G), by = TOP + r * (th + G);
        // on "let's start at number 10": tile 10 grows to the centre of the stage, the rest fall away
        const cx = (LX + SAFE) / 2 - tw / 2, cy = (TOP + BOT) / 2 - th / 2;
        const x = first ? lerp(bx, cx, ld) : bx, y = (first ? lerp(by, cy, ld) : by) + (1 - p) * 200 + Math.sin(t * 1.1 + i) * 6 + (first ? 0 : ld * 120);
        const sc = first ? 1 + ld * 0.6 : 1;
        const op = clamp01(p * 1.4) * (first ? 1 : 1 - ld);
        const locked = it.n === 1;
        const glowK = lit * (1 - after * 0.6);
        return (
          <div key={i} style={{position: "absolute", left: x, top: y, width: tw, height: th, opacity: op, transform: `scale(${sc})`, zIndex: first ? 5 : 1}}>
            <Glass hue={it.hue} w={tw} h={th} r={44} glow={0.5 + glowK * 1.3} lit={0.6 + glowK}>
              <div style={{position: "absolute", left: 46, top: 26, fontFamily: FONT_HEAD, fontWeight: 900, fontSize: it.n >= 10 ? 270 : 340, lineHeight: 1,
                color: BRAND_ACCENT, letterSpacing: "-0.05em", textShadow: `0 0 ${40 + 70 * glowK}px ${rgba(BRAND_ACCENT, 0.35 + 0.45 * glowK)}`}}>{it.n}</div>
              {!locked && <div style={{position: "absolute", left: 46, right: 46, top: 380, bottom: 200, borderRadius: 26, overflow: "hidden",
                boxShadow: `inset 0 0 0 2px ${rgba("#fff", 0.1)}`, opacity: 0.55 + 0.45 * glowK}}>
                <Img src={staticFile(`skills/pxart_${it.n}.png`)} style={{width: "100%", height: "100%", objectFit: "cover", imageRendering: "pixelated"}} /></div>}
              {locked ? <div style={{position: "absolute", right: 60, bottom: 40, fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 220,
                color: PAPER, textShadow: `0 0 60px ${it.hue}`}}>?</div>
                : <Img src={staticFile(`skills/pxname_${it.n}.png`)} style={{position: "absolute", left: 46, bottom: 70, height: 96, maxWidth: tw - 92,
                  objectFit: "contain", objectPosition: "left", imageRendering: "pixelated", opacity: 0.95}} />}
              <div style={{position: "absolute", left: 46, bottom: 46, width: 110, height: 8, borderRadius: 4, background: it.hue,
                boxShadow: `0 0 18px ${it.hue}`, opacity: 0.4 + 0.6 * lit}} />
            </Glass>
          </div>
        );
      })}
    </AbsoluteFill>
  );
};
