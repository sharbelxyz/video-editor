// #4 Gbrain, #3 (top-3 tease), #2 Planning With Files, #1 Ponytail mechanisms.
import React from "react";
import {AbsoluteFill, Img, OffthreadVideo, Sequence, staticFile, useCurrentFrame, useVideoConfig, interpolate} from "remotion";
import {Glass, Room, rgba, PAPER, MUTE, BRAND_ACCENT, FONT_HEAD, FONT_BODY, FONT_MONO, enter, easeOut, easeInOut, backOut, clamp01} from "./glass";

type At = {at: number};
const useT = () => { const f = useCurrentFrame(); const {fps, width, height, durationInFrames} = useVideoConfig(); return {t: f / fps, fps, W: width, H: height, D: durationInFrames / fps}; };
const fadeOut = (t: number, D: number, d = 0.35) => interpolate(t, [D - d, D], [1, 0], {extrapolateLeft: "clamp", extrapolateRight: "clamp"});
const sideX = (W: number, w: number, side: "left" | "right") => side === "left" ? 170 : W - 170 - w;
const lerp = (a: number, b: number, p: number) => a + (b - a) * p;
const Dots = () => <div style={{position: "absolute", left: 30, top: 26, display: "flex", gap: 12}}>
  {["#FF5F57", "#FEBC2E", "#28C840"].map((c) => <span key={c} style={{width: 18, height: 18, borderRadius: 9, background: c}} />)}</div>;

/** #4 "every new chat starts from zero, whatever you taught it last week is gone" */
export const MemReset: React.FC<{hue: string; facts: string[]; reset: At; side?: "left" | "right"}> = ({hue, facts, reset, side = "left"}) => {
  const {t, W, H, D} = useT();
  const w = 1250, h = 1000, x = sideX(W, w, side), y = (H - h) / 2;
  const inP = enter(t, 0, 0.45, backOut), r = enter(t, reset.at, 0.55, easeInOut);
  const count = Math.round(facts.length * (1 - r));
  return (
    <AbsoluteFill style={{opacity: fadeOut(t, D)}}>
      <div style={{position: "absolute", left: x, top: y + (1 - inP) * 80, width: w, height: h, opacity: clamp01(inP * 1.5)}}>
        <Glass hue={r > 0.5 ? "#60A5FA" : hue} w={w} h={h} r={44} glow={1}>
          <div style={{position: "absolute", left: 50, top: 40, fontFamily: FONT_BODY, fontWeight: 700, fontSize: 40, color: MUTE, letterSpacing: "0.08em"}}>
            {r > 0.5 ? "NEW CHAT" : "WHAT IT KNOWS"}</div>
          <div style={{position: "absolute", right: 50, top: 24, fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 90, color: r > 0.5 ? "#FF8A80" : PAPER,
            textShadow: `0 0 40px ${r > 0.5 ? "#60A5FA" : hue}`}}>{count}</div>
          {facts.map((fct, i) => {
            const p = enter(t, 0.15 + i * 0.15, 0.3);
            const gone = enter(t, reset.at + i * 0.05, 0.4);
            return <div key={i} style={{position: "absolute", left: 50, right: 50, top: 170 + i * 150, height: 120, borderRadius: 26, opacity: p * (1 - gone),
              transform: `translateX(${gone * 300}px)`, filter: gone > 0 ? `blur(${gone * 14}px)` : undefined,
              background: rgba(hue, 0.18), boxShadow: `inset 0 0 0 2px ${rgba(hue, 0.6)}`, display: "flex", alignItems: "center", padding: "0 40px",
              fontFamily: FONT_BODY, fontWeight: 600, fontSize: 46, color: PAPER}}>{fct}</div>;
          })}
          {r > 0.6 && <div style={{position: "absolute", left: 50, right: 50, bottom: 60, height: 110, borderRadius: 26, opacity: enter(t, reset.at + 0.6, 0.3),
            background: rgba("#fff", 0.07), display: "flex", alignItems: "center", padding: "0 40px", fontFamily: FONT_BODY, fontSize: 44, color: MUTE}}>
            Hi! How can I help you today?</div>}
        </Glass>
      </div>
    </AbsoluteFill>
  );
};

/** #4 "instead of just keyword matching, it understands how your notes link together" */
export const KeywordGraph: React.FC<{hue: string; graph: At; side?: "left" | "right"}> = ({hue, graph, side = "left"}) => {
  const {t, W, H, D} = useT();
  const w = 1300, h = 1100, x = sideX(W, w, side), y = (H - h) / 2;
  const inP = enter(t, 0, 0.45, backOut), g = enter(t, graph.at, 0.8, easeInOut);
  // six notes; in keyword mode they sit as a list and only ONE lights (the exact word);
  // in graph mode they lift into a map and the links light
  const notes = ["brand-voice.md", "2026-02-19.md", "audience.md", "shorts-vs-long.md", "nova-notes.md", "2026-02-27.md"];
  const pos = [[0.5, 0.18], [0.18, 0.42], [0.82, 0.42], [0.3, 0.75], [0.7, 0.75], [0.5, 0.5]];
  const links = [[5, 0], [5, 1], [5, 2], [5, 3], [5, 4], [1, 3], [2, 4], [0, 2]];
  const bw = 400, bh = 110;
  const P = (i: number) => ({x: lerp(60, pos[i][0] * (w - 120) - bw / 2 + 60, g), y: lerp(150 + i * 140, pos[i][1] * (h - 200) + 110 - bh / 2, g)});
  return (
    <AbsoluteFill style={{opacity: fadeOut(t, D)}}>
      <div style={{position: "absolute", left: x, top: y + (1 - inP) * 80, width: w, height: h, opacity: clamp01(inP * 1.5)}}>
        <Glass hue={hue} w={w} h={h} r={44} glow={1}>
          <div style={{position: "absolute", left: 50, top: 40, padding: "12px 26px", borderRadius: 26, background: rgba("#fff", 0.08), fontFamily: FONT_MONO,
            fontSize: 34, color: g > 0.5 ? hue : PAPER}}>{g > 0.5 ? "⟡ connected map" : "🔍 \"strategy\""}</div>
          <svg width={w} height={h} style={{position: "absolute", left: 0, top: 0, opacity: g}}>
            {links.map(([a, b], i) => { const A = P(a), B = P(b); return <line key={i} x1={A.x + bw / 2} y1={A.y + bh / 2} x2={B.x + bw / 2} y2={B.y + bh / 2}
              stroke={hue} strokeWidth={5} strokeOpacity={0.3 + 0.6 * enter(t, graph.at + 0.5 + i * 0.1, 0.3)} />; })}
          </svg>
          {notes.map((nm, i) => {
            const p = P(i);
            const scanI = Math.floor(Math.max(0, t - 0.4) / 0.32) % notes.length;
            const hit = g < 0.5 && (t < 0.4 + 0.32 * notes.length * 2 ? i === scanI : i === 1);   // the search walks the list, then lands on the ONE exact word
            const lit = g > 0.5 ? enter(t, graph.at + 0.6 + i * 0.08, 0.3) : hit ? 1 : 0;
            return <div key={i} style={{position: "absolute", left: p.x, top: p.y, width: bw, height: bh, borderRadius: 24, opacity: g < 0.5 && !hit ? 0.45 : 1,
              background: lit ? rgba(hue, 0.3) : rgba("#fff", 0.07), boxShadow: lit ? `inset 0 0 0 3px ${hue}, 0 0 30px ${rgba(hue, 0.6)}` : `inset 0 0 0 2px ${rgba("#fff", 0.14)}`,
              display: "flex", alignItems: "center", padding: "0 26px", fontFamily: FONT_MONO, fontSize: 32, color: PAPER, whiteSpace: "nowrap"}}>{nm}</div>;
          })}
        </Glass>
      </div>
    </AbsoluteFill>
  );
};

/** "these next three are some of my favorite": three locked cards, teased */
export const Top3: React.FC<{hue: string; hues: string[]; side?: "left" | "right"}> = ({hue, hues, side = "right"}) => {
  const {t, W, H, D} = useT();
  const cw = 320, ch = 520, gap = 30, total = 3 * cw + 2 * gap;
  const x0 = side === "right" ? W - 140 - total : 140;
  return (
    <AbsoluteFill style={{opacity: fadeOut(t, D)}}>
      {[3, 2, 1].map((n, i) => {
        const p = enter(t, 0.1 + i * 0.18, 0.55, easeOut);   // no overshoot: a settle-back reads as the scene reversing
        return <div key={n} style={{position: "absolute", left: x0 + i * (cw + gap), top: (H - ch) / 2 + (1 - p) * 300 + Math.sin(t * 1.4 + i) * 10,
          width: cw, height: ch, opacity: clamp01(p * 1.4), transform: `rotate(${(i - 1) * 3}deg)`}}>
          <Glass hue={hues[i]} w={cw} h={ch} r={40} glow={1.2}>
            <div style={{position: "absolute", left: 30, top: 20, fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 260, color: BRAND_ACCENT,
              textShadow: `0 0 50px ${rgba(BRAND_ACCENT, 0.6)}`}}>{n}</div>
            {n === 1 ? <div style={{position: "absolute", left: 0, right: 0, bottom: 40, textAlign: "center", fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 130, color: PAPER,
              textShadow: `0 0 40px ${hues[i]}`}}>?</div>
              : <Img src={staticFile(`skills/pxname_${n}.png`)} style={{position: "absolute", left: 30, bottom: 70, height: 70, width: cw - 60, objectFit: "contain",
                objectPosition: "left", imageRendering: "pixelated"}} />}
          </Glass>
        </div>;
      })}
    </AbsoluteFill>
  );
};

/** #2 as a SCENE: the plan comes out of the chat and into three real files on disk,
 *  gets re-injected every turn, survives a crash/clear, and the run resumes. */
export const FilesOnDisk: React.FC<{hue: string; files: At; steps: At; problems: At; progress: At; inject: At; crash: At; resume: At}> =
  ({hue, files, steps, problems, progress, inject, crash, resume}) => {
  const {t, W, H} = useT();
  const LX = 170, SAFE = 2700;
  const chatW = 1050, chatH = 1500, cx = LX, cy = 330;
  const fx = LX + chatW + 120, fw = SAFE - fx, fh = 440;
  const fl = enter(t, files.at, 0.6, easeOut);
  const cr = enter(t, crash.at, 0.25), rs = enter(t, resume.at, 0.5);
  const injectPulse = t > inject.at ? (t - inject.at) % 1.1 : -1;
  const F = [
    {name: "task_plan.md", at: steps.at, rows: ["☑ Phase 1  data model", "☑ Phase 2  scoring", "☑ Phase 3  API", "☐ Phase 4  dashboard UI", "☐ Phase 5  verify"]},
    {name: "findings.md", at: problems.at, rows: ["▲ static route missing", "▲ UI test needs RED first"]},
    {name: "progress.md", at: progress.at, rows: ["Phase 4 of 5", "7 tests passing"]},
  ];
  return (
    <AbsoluteFill>
      <Room hue={hue} t={t} W={W} H={H} />
      {/* the chat */}
      <div style={{position: "absolute", left: cx, top: cy, width: chatW, height: chatH, filter: cr > 0 && rs < 1 ? `blur(${(1 - rs) * cr * 6}px)` : undefined}}>
        <Glass hue={cr > 0.5 && rs < 0.5 ? "#60A5FA" : hue} w={chatW} h={chatH} r={44} glow={1}>
          <Dots />
          <div style={{position: "absolute", left: 40, right: 40, top: 100, bottom: 40, overflow: "hidden"}}>
            {Array.from({length: 9}).map((_, i) => {
              const me = i % 2 === 0;
              const wipe = cr * (1 - rs);
              const arrive = enter(t, 0.1 + i * Math.max(0.25, files.at / 9), 0.3);
              return <div key={i} style={{marginBottom: 30, display: "flex", justifyContent: me ? "flex-end" : "flex-start", opacity: arrive * (1 - wipe) * (rs > 0.5 && i > 1 ? 0 : 1),
                transform: `translateY(${(1 - arrive) * 30}px)`}}>
                <div style={{width: `${[60, 75, 50, 80, 55, 70, 45, 78, 62][i]}%`, height: 90, borderRadius: 26, background: me ? rgba(hue, 0.35) : rgba("#fff", 0.08)}} /></div>;
            })}
            {cr > 0.5 && rs < 0.5 && <div style={{position: "absolute", left: 0, right: 0, top: "40%", textAlign: "center", fontFamily: FONT_MONO, fontSize: 60,
              color: "#FF8A80"}}>/clear</div>}
            {rs > 0 && <div style={{position: "absolute", left: 0, right: 0, bottom: 20, opacity: rs, padding: "30px 34px", borderRadius: 26,
              background: rgba(hue, 0.22), boxShadow: `inset 0 0 0 3px ${hue}, 0 0 40px ${rgba(hue, 0.5)}`, fontFamily: FONT_BODY, fontSize: 44, lineHeight: 1.3, color: PAPER}}>
              Recovered <b>Phase 4: Dashboard UI</b>, first unchecked step.</div>}
          </div>
        </Glass>
      </div>
      {/* the files on disk */}
      {F.map((fd, i) => {
        const p = enter(t, Math.max(files.at, fd.at - 0.2) + i * 0.08, 0.5, backOut);
        const y = 330 + i * (fh + 70);
        const glow = injectPulse >= 0 ? Math.max(0, 1 - Math.abs(injectPulse - i * 0.15) * 4) : 0;
        return <div key={i} style={{position: "absolute", left: fx + (1 - p) * 200, top: y, width: fw, height: fh, opacity: clamp01(p * 1.4) * fl}}>
          <Glass hue={hue} w={fw} h={fh} r={40} glow={0.8 + glow * 1.5} lit={1 + glow}>
            <div style={{position: "absolute", left: 40, top: 30, display: "flex", alignItems: "center", gap: 18, fontFamily: FONT_MONO, fontSize: 44, color: hue, fontWeight: 700}}>
              <svg width="44" height="44" viewBox="0 0 24 24" fill="none" stroke={hue} strokeWidth="2"><path d="M6 2h9l5 5v15H6z" /><path d="M14 2v6h6" /></svg>{fd.name}</div>
            {fd.rows.map((rw, k) => <div key={k} style={{position: "absolute", left: 44, top: 110 + k * 62, fontFamily: FONT_MONO, fontSize: 38,
              color: rw.startsWith("☐") && rs > 0.5 && k === 3 ? hue : PAPER, opacity: enter(t, fd.at + 0.15 + k * 0.12, 0.25)}}>{rw}</div>)}
          </Glass>
        </div>;
      })}
      {/* re-injection: a pulse travels from the files into the chat every turn */}
      {injectPulse >= 0 && <div style={{position: "absolute", left: lerp(fx, cx + chatW - 40, clamp01(injectPulse * 1.6)), top: 1000, width: 80, height: 80, borderRadius: 40,
        background: hue, boxShadow: `0 0 50px ${hue}`, opacity: 1 - clamp01((injectPulse - 0.6) * 3)}} />}
    </AbsoluteFill>
  );
};

/** #1 "you ask for one small thing and it writes you three new files, a new
 *  configuration file and a helper you never asked for ... more code that breaks" */
export const FileExplosion: React.FC<{hue: string; ask: At; files: At; config: At; helper: At; breaks: At; side?: "left" | "right"; more?: ({n: string; lines: number} & At)[]}> =
  ({hue, ask, files, config, helper, breaks, side = "left", more = []}) => {
  const {t, W, H, D} = useT();
  const w = 1300, h = 1300 + more.length * 150, x = sideX(W, w, side), y = (H - h) / 2;
  const inP = enter(t, 0, 0.45, backOut), br = enter(t, breaks.at, 0.3);
  const rows = [
    {n: "DatePicker.tsx", at: files.at, lines: 214}, {n: "useCalendar.ts", at: files.at + 0.25, lines: 88}, {n: "calendar.css", at: files.at + 0.5, lines: 61},
    {n: "datepicker.config.ts", at: config.at, lines: 27}, {n: "helpers/formatDate.ts", at: helper.at, lines: 34},
    ...more,
  ];
  const total = rows.reduce((s, r) => s + (t >= r.at ? r.lines : 0), 0);
  return (
    <AbsoluteFill style={{opacity: fadeOut(t, D)}}>
      <div style={{position: "absolute", left: x, top: y + (1 - inP) * 80, width: w, height: h, opacity: clamp01(inP * 1.5)}}>
        <Glass hue={br > 0.5 ? "#60A5FA" : hue} w={w} h={h} r={44} glow={1}>
          <div style={{position: "absolute", left: 50, right: 50, top: 50, height: 120, borderRadius: 30, background: rgba(hue, 0.3), opacity: enter(t, ask.at, 0.3),
            boxShadow: `inset 0 1px 0 ${rgba("#fff", 0.3)}`, display: "flex", alignItems: "center", padding: "0 40px", fontFamily: FONT_BODY, fontSize: 52, color: "#fff"}}>
            “add a date picker”</div>
          {rows.map((r, i) => {
            const p = enter(t, r.at, 0.35, backOut);
            const bad = br > 0.5 && i % 2 === 0;
            return <div key={i} style={{position: "absolute", left: 50, right: 50, top: 230 + i * 150, height: 120, borderRadius: 24, opacity: clamp01(p * 1.4),
              transform: `translateX(${(1 - p) * -100}px)`, background: rgba("#fff", 0.07), boxShadow: `inset 0 0 0 2px ${bad ? "#60A5FA" : rgba("#fff", 0.15)}`,
              display: "flex", alignItems: "center", justifyContent: "space-between", padding: "0 40px"}}>
              <span style={{fontFamily: FONT_MONO, fontSize: 44, color: PAPER}}><span style={{color: "#3CFF9A"}}>+ </span>{r.n}</span>
              <span style={{fontFamily: FONT_MONO, fontSize: 38, color: bad ? "#FF8A80" : MUTE}}>{bad ? "✕ error" : `${r.lines} lines`}</span>
            </div>;
          })}
          <div style={{position: "absolute", left: 50, bottom: 50, fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 96, color: br > 0.5 ? "#FF8A80" : PAPER,
            textShadow: `0 0 40px ${br > 0.5 ? "#60A5FA" : hue}`}}>+{total} lines</div>
        </Glass>
      </div>
    </AbsoluteFill>
  );
};

/** #1 the ladder, as a scene: each rung lights on the question the presenter asks */
export const Ladder: React.FC<{hue: string; rungs: ({q: string; a: string} & At)[]; write: At}> = ({hue, rungs, write}) => {
  const {t, W, H} = useT();
  const LX = 170, SAFE = 2700, TOP = 280, n = rungs.length + 1;
  const rh = 330, gap = 60;
  const rw = SAFE - LX - 300;
  const wr = enter(t, write.at, 0.5, backOut);
  // the active rung: the latest whose beat has passed
  let act = -1; rungs.forEach((r, i) => { if (t >= r.at) act = i; }); if (t >= write.at) act = rungs.length;
  return (
    <AbsoluteFill>
      <Room hue={hue} t={t} W={W} H={H} />
      {/* rails */}
      {[LX + 60, LX + rw + 240].map((rx, i) => <div key={i} style={{position: "absolute", left: rx, top: TOP - 60, width: 16, height: n * (rh + gap) + 40, borderRadius: 8,
        background: `linear-gradient(180deg, ${rgba(hue, 0.6)}, ${rgba(hue, 0.1)})`}} />)}
      {[...rungs, {q: "Only then: write something new", a: "", at: write.at}].map((r, i) => {
        const p = enter(t, i < rungs.length ? r.at - 0.15 : write.at - 0.15, 0.45, backOut);
        const on = i === act, past = i < act;
        const y = TOP + i * (rh + gap);
        const last = i === rungs.length;
        return <div key={i} style={{position: "absolute", left: LX + 150, top: y, width: rw, height: rh, opacity: clamp01(p * 1.4) * (past ? 0.5 : 1),
          transform: `translateX(${(1 - p) * 80}px) scale(${on ? 1.02 : 1})`}}>
          <Glass hue={last ? "#3CFF9A" : hue} w={rw} h={rh} r={34} glow={on ? 1.8 : 0.5} lit={on ? 1.6 : 0.6}>
            <div style={{position: "absolute", left: 50, top: 0, bottom: 0, display: "flex", alignItems: "center", gap: 40}}>
              <span style={{fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 120, color: on ? "#fff" : MUTE, width: 110}}>{i + 1}</span>
              <span style={{fontFamily: FONT_BODY, fontWeight: 700, fontSize: 88, color: PAPER}}>{r.q}</span>
            </div>
            {r.a && past && <div style={{position: "absolute", right: 50, top: 0, bottom: 0, display: "flex", alignItems: "center", fontFamily: FONT_MONO,
              fontSize: 60, color: hue}}>{r.a}</div>}
          </Glass>
        </div>;
      })}
      {/* the repo's own ladder, as the source, small in the corner */}
      <div style={{position: "absolute", right: 40, bottom: 60, width: 0, opacity: 0.85 * enter(t, 0.4, 0.5), borderRadius: 20, overflow: "hidden",
        boxShadow: `0 0 0 2px ${rgba("#fff", 0.15)}`}}><Img src={staticFile("logos/agent.svg")} style={{width: "100%"}} /></div>
      {wr > 0 && null}
    </AbsoluteFill>
  );
};

type CodeFile = {name: string; lines: string[]};
/** #1 the simulation the user asked for: the SAME small request run by two agents,
 *  outputs written for real (sim/ in the project). Left spins up three new
 *  files; right reuses what the project already has. Then the repo's own
 *  measured benchmark: lines, time, tokens. */
export const CodeRace: React.FC<{hue: string; request: string; left: CodeFile[]; right: CodeFile[]; start: At; spun: At; reused: At; few: At;
  meters: ({label: string; pct: number} & At)[]}> = ({hue, request, left, right, start, spun, reused, few, meters}) => {
  const {t, W, H} = useT();
  const LX = 170, SAFE = 2700, gap = 60, cw = (SAFE - LX - gap) / 2, top = 330, ch = 1230;
  const lps = 12; // lines per second streamed: the long side is still writing when the presenter names the three files
  const totalL = left.reduce((s, f) => s + f.lines.length, 0), totalR = right.reduce((s, f) => s + f.lines.length, 0);
  const shownL = Math.min(totalL, Math.max(0, Math.floor((t - start.at) * lps)));
  const shownR = Math.min(totalR, Math.max(0, Math.floor((t - reused.at) * 2.2)));
  const mt = enter(t, meters[0]?.at ?? 999, 0.5);
  const pane = (files: CodeFile[], shown: number, x: number, title: string, col: string, done: boolean) => {
    let k = 0; const out: React.ReactNode[] = [];
    files.forEach((f, fi) => {
      if (k >= shown && fi > 0) return;
      out.push(<div key={`h${fi}`} style={{fontFamily: FONT_MONO, fontSize: 30, color: col, margin: "14px 0 6px"}}>▸ {f.name}</div>);
      f.lines.forEach((ln) => { if (k < shown) out.push(<div key={`${fi}-${k}`} style={{fontFamily: FONT_MONO, fontSize: 31, color: rgba("#F4F4F8", 0.8), whiteSpace: "pre", lineHeight: 1.35}}>{ln}</div>); k++; });
    });
    const scrollY = Math.max(0, (Math.min(shown, 999) * 41.9 + files.length * 52) - (ch - 260));
    return <div style={{position: "absolute", left: x, top, width: cw, height: ch, opacity: 1 - mt * 0.7}}>
      <Glass hue={col} w={cw} h={ch} r={40} glow={done ? 1.6 : 0.8}>
        <Dots />
        <div style={{position: "absolute", left: 140, top: 18, fontFamily: FONT_HEAD, fontWeight: 800, fontSize: 42, color: col}}>{title}</div>
        <div style={{position: "absolute", left: 40, right: 40, top: 90, bottom: 130, overflow: "hidden"}}>
          <div style={{transform: `translateY(${-scrollY}px)`}}>{out}</div></div>
        <div style={{position: "absolute", left: 40, bottom: 34, fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 80, color: PAPER,
          textShadow: `0 0 30px ${col}`}}>{shown} <span style={{fontSize: 40, color: MUTE}}>lines · {files.length} file{files.length > 1 ? "s" : ""}</span></div>
      </Glass>
    </div>;
  };
  return (
    <AbsoluteFill>
      <Room hue={hue} t={t} W={W} H={H} />
      <div style={{position: "absolute", left: LX, top: 140, fontFamily: FONT_BODY, fontSize: 56, color: PAPER, opacity: enter(t, 0, 0.4)}}>
        <span style={{color: MUTE}}>same request › </span>“{request}”</div>
      {pane(left, shownL, LX, "WITHOUT", "#FF8A80", t > spun.at)}
      {pane(right, shownR, LX + cw + gap, "WITH PONYTAIL", hue, t > few.at)}
      {/* what it reused, already sitting in the project (sim/project) */}
      {[["components/ui/input.tsx", 1.4], ["lib/format.ts", 2.6], ["<input type=\"date\"> (browser)", 3.8]].map(([lbl, d2], i) => {
        const p = enter(t, reused.at + (d2 as number), 0.4, backOut) * (1 - mt);
        return <div key={i} style={{position: "absolute", left: LX + cw + gap + 50, top: top + 560 + i * 150, opacity: p, transform: `translateX(${(1 - p) * 60}px)`,
          padding: "22px 36px", borderRadius: 30, background: rgba(hue, 0.2), boxShadow: `inset 0 0 0 3px ${rgba(hue, 0.8)}, 0 0 30px ${rgba(hue, 0.4)}`,
          fontFamily: FONT_MONO, fontSize: 46, color: "#fff", whiteSpace: "nowrap"}}>↺ reused {lbl}</div>;
      })}
      {/* the repo's measured result, on "less code, less time, fewer tokens" */}
      {mt > 0 && <div style={{position: "absolute", left: LX + 120, right: 3840 - SAFE + 120, top: 520, display: "flex", gap: 60, opacity: mt}}>
        {meters.map((m, i) => {
          const p = enter(t, m.at, 0.6, easeOut);
          return <div key={i} style={{flex: 1, height: 900, position: "relative"}}>
            <Glass hue={hue} w={(SAFE - LX - 240 - 120) / 3} h={900} r={44} glow={1.3}>
              <div style={{position: "absolute", left: 50, top: 50, fontFamily: FONT_HEAD, fontWeight: 800, fontSize: 56, color: PAPER}}>{m.label}</div>
              <div style={{position: "absolute", left: 50, right: 50, bottom: 260, height: 380, display: "flex", alignItems: "flex-end", gap: 40}}>
                <div style={{flex: 1, height: "100%", borderRadius: 20, background: rgba("#fff", 0.18)}} />
                <div style={{flex: 1, height: `${100 - m.pct * p}%`, borderRadius: 20, background: hue, boxShadow: `0 0 40px ${hue}`}} />
              </div>
              <div style={{position: "absolute", left: 50, bottom: 70, fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 150, color: "#fff",
                textShadow: `0 0 50px ${hue}`, opacity: p > 0.02 ? 1 : 0}}>−{Math.round(m.pct * p)}%</div>
            </Glass>
          </div>;
        })}
      </div>}
    </AbsoluteFill>
  );
};
