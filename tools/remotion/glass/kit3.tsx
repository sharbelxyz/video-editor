// #7 Taste Skill, #6 Hyperframes, #5 Agent Reach mechanisms.
import React from "react";
import {AbsoluteFill, Img, staticFile, useCurrentFrame, useVideoConfig, interpolate} from "remotion";
import {Glass, Room, rgba, PAPER, MUTE, FONT_HEAD, FONT_BODY, FONT_MONO, enter, easeOut, easeInOut, backOut, clamp01} from "./glass";

type At = {at: number};
const useT = () => { const f = useCurrentFrame(); const {fps, width, height, durationInFrames} = useVideoConfig(); return {t: f / fps, fps, W: width, H: height, D: durationInFrames / fps}; };
const fadeOut = (t: number, D: number, d = 0.35) => interpolate(t, [D - d, D], [1, 0], {extrapolateLeft: "clamp", extrapolateRight: "clamp"});
const sideX = (W: number, w: number, side: "left" | "right") => side === "left" ? 170 : W - 170 - w;
const lerp = (a: number, b: number, p: number) => a + (b - a) * p;

/** #7, step by step on the presenter's words: a generic AI landing page gets its tells
 *  shown (off spacing, flat, the generic AI look), then Taste fixes them one by
 *  one (spacing, type, layout, motion) until it looks funded. ONE mock, so
 *  the viewer watches the same page change. */
export const TasteUI: React.FC<{hue: string; spacing: At; flat: At; generic: At; fSpacing: At; fType: At; fLayout: At; fMotion: At; funded?: At; side?: "left" | "right";
  scan?: At; fixes?: At; apps?: At; sideProj?: At}> =
  ({hue, spacing, flat, generic, fSpacing, fType, fLayout, fMotion, funded, side = "right", scan, fixes, apps, sideProj}) => {
  const {t, W, H, D} = useT();
  const w = 1340, h = 1360, x = sideX(W, w, side), y = (H - h) / 2;
  const inP = enter(t, 0, 0.5, backOut);
  const sp = enter(t, spacing.at, 0.35), fl = enter(t, flat.at, 0.35), ge = enter(t, generic.at, 0.4);
  const fs = enter(t, fSpacing.at, 0.6, easeInOut), ft = enter(t, fType.at, 0.6, easeInOut), fla = enter(t, fLayout.at, 0.7, easeInOut);
  const fm = enter(t, fMotion.at, 0.5), fu = funded ? enter(t, funded.at, 0.6) : 0;
  // the stretch after the four rules: a review pass, a fix counter, the app
  // view, and the side-project badge that becomes FUNDED
  const sc = scan ? clamp01((t - scan.at) / 1.3) : 0;
  const fx = fixes ? interpolate(t, [fixes.at, fixes.at + 2.2], [0, 100], {extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: easeOut}) : 0;
  const fxStamp = fixes ? enter(t, fixes.at + 2.25, 0.25) : 0;
  const ap = apps ? interpolate(t, [apps.at, apps.at + 0.6, apps.at + 2.2, apps.at + 2.8], [0, 1, 1, 0], {extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: easeInOut}) : 0;
  const sp2 = sideProj ? enter(t, sideProj.at, 0.4, backOut) : 0;
  const pad = 70;
  // spacing: sloppy offsets collapse to an even rhythm
  const off = (i: number) => (1 - fs) * [34, -22, 48, -10][i % 4];
  const cardsY = lerp(880, 820, fla);
  const float = fm * Math.sin(t * 2.2) * 10;
  const bg = ge * (1 - ft);   // the generic purple gradient, gone once type/taste lands
  const tellCol = "#60A5FA";
  return (
    <AbsoluteFill style={{opacity: fadeOut(t, D)}}>
      <div style={{position: "absolute", left: x, top: y + (1 - inP) * 90, width: w, height: h, opacity: clamp01(inP * 1.5)}}>
        <Glass hue={fs > 0.5 ? hue : "#8E8E99"} w={w} h={h} r={44} glow={0.6 + fu * 1.2}>
          <div style={{position: "absolute", left: 30, right: 30, top: 30, bottom: 30, borderRadius: 30 + ap * 60, overflow: "hidden",
            transform: `scaleX(${1 - 0.42 * ap}) scaleY(${1 - 0.08 * ap})`, transformOrigin: "50% 50%",
            background: ft > 0.5 ? "#0E0E12" : `linear-gradient(135deg, ${rgba("#7B5CFF", 0.15 + 0.6 * bg)}, ${rgba("#C45CFF", 0.1 + 0.5 * bg)}), #f4f4f8`}}>
            {/* nav */}
            <div style={{position: "absolute", left: pad + off(0), top: 50, width: 200, height: 26, borderRadius: 13, background: ft > 0.5 ? PAPER : "#4b4b6b"}} />
            {[0, 1, 2].map((i) => <div key={i} style={{position: "absolute", right: pad + i * 150 + off(i), top: 54, width: 110, height: 18, borderRadius: 9,
              background: ft > 0.5 ? rgba("#fff", 0.4) : "#7b7b99"}} />)}
            {/* hero headline */}
            <div style={{position: "absolute", left: pad + off(1), top: 190 + off(2), right: pad, fontFamily: ft > 0.5 ? FONT_HEAD : FONT_BODY,
              fontWeight: ft > 0.5 ? 900 : 600, fontSize: lerp(78, 104, ft), lineHeight: lerp(1.25, 0.98, ft), letterSpacing: `${lerp(0, -0.03, ft)}em`,
              color: ft > 0.5 ? PAPER : "#2b2b44", textAlign: ft > 0.5 ? "left" : "center"}}>
              {ge > 0.5 && ft < 0.5 ? "✨ Elevate your workflow ✨" : "Turn attention into booked calls."}
            </div>
            {/* button */}
            <div style={{position: "absolute", left: ft > 0.5 ? pad : w / 2 - 30 - 150 + off(3), top: lerp(470, 470, ft), width: 300, height: 90, borderRadius: lerp(45, 18, ft),
              background: ft > 0.5 ? hue : "#6b5cff", boxShadow: fl > 0.5 && fs < 0.5 ? "none" : `0 ${12 * fs}px ${40 * fs}px ${rgba(hue, 0.5 * fs)}`}} />
            {/* three cards -> bento */}
            {[0, 1, 2].map((i) => {
              const cw0 = (w - 60 - 2 * pad - 2 * 40) / 3;
              const bx = lerp(pad + i * (cw0 + 40) + off(i), [pad, pad + (w - 60 - 2 * pad) * 0.58 + 20, pad + (w - 60 - 2 * pad) * 0.58 + 20][i], fla);
              const by = lerp(cardsY + off(i + 1), [cardsY, cardsY, cardsY + 190][i], fla);
              const bw = lerp(cw0, [(w - 60 - 2 * pad) * 0.58, (w - 60 - 2 * pad) * 0.42 - 20, (w - 60 - 2 * pad) * 0.42 - 20][i], fla);
              const bh = lerp(300, [400, 170, 190][i], fla);
              return <div key={i} style={{position: "absolute", left: bx, top: by + float * (i === 0 ? 1 : -0.6), width: bw, height: bh,
                borderRadius: lerp(8, 26, fs), background: ft > 0.5 ? (i === 0 ? rgba(hue, 0.35) : rgba("#fff", 0.08)) : "#fff",
                border: fl > 0.5 && fs < 0.5 ? "3px solid #cfcfe0" : `2px solid ${rgba("#fff", ft > 0.5 ? 0.14 : 0)}`,
                boxShadow: fl > 0.5 && fs < 0.5 ? "none" : `0 ${20 * fs}px ${50 * fs}px rgba(0,0,0,${0.35 * fs})`}} />;
            })}
            {/* the TELLS, drawn in red while they are true */}
            {sp > 0 && fs < 1 && [[pad + 34, 160, 34], [w / 2 - 30, 560, 48]].map(([gx, gy, gl], i) => (
              <div key={i} style={{position: "absolute", left: gx, top: gy, opacity: sp * (1 - fs), display: "flex", alignItems: "center", gap: 10}}>
                <div style={{width: 6, height: 70, background: tellCol}} /><div style={{fontFamily: FONT_MONO, fontSize: 30, color: tellCol, fontWeight: 700}}>{gl}px?</div>
              </div>))}
            {ge > 0 && ft < 1 && <div style={{position: "absolute", right: 60, top: 330, opacity: ge * (1 - ft), fontSize: 90, transform: `rotate(${Math.sin(t * 3) * 8}deg)`}}>✨</div>}
            {/* review pass: a light beam sweeping the built page */}
            {sc > 0 && sc < 1 && <div style={{position: "absolute", left: 0, right: 0, top: `${sc * 100}%`, height: 140, transform: "translateY(-70px)",
              background: `linear-gradient(180deg, transparent, ${rgba(hue, 0.35)} 50%, transparent)`, boxShadow: `0 0 60px ${rgba(hue, 0.6)}`}} />}
            {/* the hundred little fixes landing as checks across the page */}
            {fixes && Array.from({length: 14}).map((_, k) => {
              const q = enter(t, fixes.at + 0.12 + k * 0.14, 0.3, backOut);
              const px = 60 + ((k * 197) % 1100), py = 110 + ((k * 331) % 1050);
              return q > 0 ? <div key={k} style={{position: "absolute", left: px, top: py, width: 46, height: 46, borderRadius: 23, transform: `scale(${q})`,
                background: hue, boxShadow: `0 0 18px ${hue}`, display: "flex", alignItems: "center", justifyContent: "center", opacity: 1 - enter(t, fixes.at + 3.4, 0.5)}}>
                <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#0b0b0f" strokeWidth="3.6" strokeLinecap="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg></div> : null;
            })}
          </div>
          {fixes && fx > 0 && <div style={{position: "absolute", right: 50, top: 50, padding: "16px 30px", borderRadius: 30, background: rgba("#0b0b0f", 0.75),
            boxShadow: `inset 0 0 0 3px ${hue}, 0 0 ${30 + 30 * fxStamp}px ${rgba(hue, 0.7)}`, fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 64, color: "#fff",
            transform: `scale(${1 + 0.12 * Math.sin(Math.PI * fxStamp)})`}}>{Math.round(fx)} <span style={{fontSize: 34, color: MUTE}}>fixes</span></div>}
          {sideProj && sp2 > 0 && <div style={{position: "absolute", left: 60, top: 50, display: "flex", gap: 20, alignItems: "center"}}>
            <div style={{position: "relative", padding: "16px 28px", borderRadius: 28, background: rgba("#8E8E99", 0.3), fontFamily: FONT_HEAD, fontWeight: 800,
              fontSize: 44, color: fu > 0.5 ? MUTE : PAPER, transform: `scale(${sp2})`}}>SIDE PROJECT
              <div style={{position: "absolute", left: 20, right: 20, top: "50%", height: 6, background: "#60A5FA", transform: `scaleX(${fu})`, transformOrigin: "left",
                boxShadow: "0 0 14px #60A5FA"}} /></div>
            {fu > 0 && <div style={{padding: "16px 28px", borderRadius: 28, background: hue, fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 48, color: "#0b0b0f",
              boxShadow: `0 0 40px ${hue}`, transform: `scale(${0.6 + 0.4 * enter(t, funded!.at, 0.45, backOut)})`}}>FUNDED</div>}
          </div>}
          {/* fixed-rule ticks along the bottom: the four things Taste knows */}
          <div style={{position: "absolute", left: 60, right: 60, bottom: 60, display: "flex", gap: 22}}>
            {[["SPACING", fs], ["TYPE", ft], ["LAYOUT", fla], ["MOTION", fm]].map(([l, v]) => (
              <div key={l as string} style={{flex: 1, padding: "16px 0", textAlign: "center", borderRadius: 24, fontFamily: FONT_HEAD, fontWeight: 800, fontSize: 32,
                color: (v as number) > 0.5 ? "#0b0b0f" : MUTE, background: (v as number) > 0.5 ? hue : rgba("#000", 0.35),
                boxShadow: (v as number) > 0.5 ? `0 0 30px ${hue}` : `inset 0 0 0 2px ${rgba("#fff", 0.15)}`, transform: `scale(${1 + 0.06 * Math.sin(Math.PI * clamp01(v as number))})`}}>{l}</div>))}
          </div>
        </Glass>
      </div>
    </AbsoluteFill>
  );
};

/** #6 "write about a video all day long, it just can't make one" */
export const NoVideo: React.FC<{hue: string; empty: At; side?: "left" | "right"}> = ({hue, empty, side = "left"}) => {
  const {t, W, H, D} = useT();
  const w = 1250, x = sideX(W, w, side);
  const inP = enter(t, 0, 0.45, backOut), e = enter(t, empty.at, 0.4, backOut);
  const lines = 12;
  return (
    <AbsoluteFill style={{opacity: fadeOut(t, D)}}>
      <div style={{position: "absolute", left: x, top: 260 + (1 - inP) * 80, width: w, height: 760, opacity: clamp01(inP * 1.5)}}>
        <Glass hue={hue} w={w} h={760} r={40}>
          <div style={{position: "absolute", left: 50, top: 40, fontFamily: FONT_MONO, fontSize: 32, color: MUTE}}>video_script.md</div>
          {Array.from({length: lines}).map((_, i) => {
            const p = enter(t, 0.2 + i * 0.12, 0.2);
            return <div key={i} style={{position: "absolute", left: 50, top: 120 + i * 50, height: 20, borderRadius: 10, opacity: p,
              width: `${[88, 72, 80, 64, 90, 58, 84, 70, 76, 60, 82, 50][i] * p}%`, background: rgba("#fff", 0.2)}} />;
          })}
        </Glass>
      </div>
      <div style={{position: "absolute", left: x, top: 1100 + (1 - e) * 80, width: w, height: 700, opacity: e}}>
        <Glass hue="#60A5FA" w={w} h={700} r={40} glow={1.1}>
          <div style={{position: "absolute", left: 40, right: 40, top: 40, bottom: 110, borderRadius: 24, background: "#050507", display: "flex",
            alignItems: "center", justifyContent: "center"}}>
            <svg width="200" height="200" viewBox="0 0 24 24" fill="none" stroke="#60A5FA" strokeWidth="1.6"><circle cx="12" cy="12" r="9" /><path d="M5.5 5.5l13 13" /></svg>
          </div>
          <div style={{position: "absolute", left: 40, right: 40, bottom: 50, height: 14, borderRadius: 7, background: rgba("#fff", 0.1)}} />
          <div style={{position: "absolute", right: 50, bottom: 70, fontFamily: FONT_MONO, fontSize: 34, color: "#FF8A80"}}>0:00 / 0:00</div>
        </Glass>
      </div>
    </AbsoluteFill>
  );
};

/** #6 "you describe what you want -> it writes it as HTML -> renders it into an actual video" */
export const Pipeline: React.FC<{hue: string; nodes: ({icon: "prompt" | "html" | "video"; label: string} & At)[]; side?: "bottom" | "left" | "right"}> =
  ({hue, nodes, side = "bottom"}) => {
  const {t, W, H, D} = useT();
  const nw = 520, nh = 400, gap = 230, n = nodes.length;
  const total = n * nw + (n - 1) * gap;
  const x0 = side === "bottom" ? (W - total) / 2 : side === "left" ? 170 : W - 170 - nw;
  const y0 = side === "bottom" ? H - 90 - nh : (H - (n * nh + (n - 1) * 80)) / 2;
  const icon = (k: string) => k === "prompt"
    ? <svg width="150" height="150" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="1.6"><rect x="3" y="5" width="18" height="14" rx="3" /><path d="M7 10l3 2-3 2M12 15h5" /></svg>
    : k === "html" ? <svg width="150" height="150" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="1.6"><path d="M8 7l-5 5 5 5M16 7l5 5-5 5M14 4l-4 16" /></svg>
      : <svg width="150" height="150" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="1.6"><rect x="3" y="5" width="18" height="14" rx="3" /><path d="M10 9l5 3-5 3z" fill="#fff" /></svg>;
  return (
    <AbsoluteFill style={{opacity: fadeOut(t, D)}}>
      {nodes.map((nd, i) => {
        const p = enter(t, nd.at, 0.45, backOut);
        const x = side === "bottom" ? x0 + i * (nw + gap) : x0, y = side === "bottom" ? y0 : y0 + i * (nh + 80);
        const nextP = i < n - 1 ? enter(t, nodes[i + 1].at - 0.3, 0.35) : 0;
        return <React.Fragment key={i}>
          {i < n - 1 && side === "bottom" && <div style={{position: "absolute", left: x + nw + 20, top: y + nh / 2 - 5, width: (gap - 40) * nextP, height: 10, borderRadius: 5,
            background: hue, boxShadow: `0 0 20px ${hue}`}} />}
          <div style={{position: "absolute", left: x, top: y + (1 - p) * 60, width: nw, height: nh, opacity: clamp01(p * 1.4), transform: `scale(${0.85 + 0.15 * p})`}}>
            <Glass hue={hue} w={nw} h={nh} r={50} glow={0.8 + p * 0.6}>
              <div style={{position: "absolute", left: 0, right: 0, top: 50, display: "flex", justifyContent: "center", filter: `drop-shadow(0 0 20px ${hue})`}}>{icon(nd.icon)}</div>
              <div style={{position: "absolute", left: 0, right: 0, bottom: 50, textAlign: "center", fontFamily: FONT_MONO, fontSize: 46, color: PAPER}}>{nd.label}</div>
            </Glass>
          </div>
        </React.Fragment>;
      })}
    </AbsoluteFill>
  );
};

/** #5 "the second a page needs a login, it's blind ... Agent Reach hands it the keys" */
export const LoginWall: React.FC<{hue: string; blind: At; keys: At; side?: "left" | "right"}> = ({hue, blind, keys, side = "left"}) => {
  const {t, W, H, D} = useT();
  const w = 1300, h = 1080, x = sideX(W, w, side), y = (H - h) / 2;
  const inP = enter(t, 0, 0.45, backOut), b = enter(t, blind.at, 0.35), k = enter(t, keys.at, 0.6, backOut);
  const open = enter(t, keys.at + 0.55, 0.4);
  return (
    <AbsoluteFill style={{opacity: fadeOut(t, D)}}>
      <div style={{position: "absolute", left: x, top: y + (1 - inP) * 80, width: w, height: h, opacity: clamp01(inP * 1.5)}}>
        <Glass hue={open > 0.5 ? "#3CFF9A" : hue} w={w} h={h} r={44} glow={1}>
          <div style={{position: "absolute", left: 40, right: 40, top: 30, height: 60, display: "flex", alignItems: "center", gap: 12}}>
            {["#FF5F57", "#FEBC2E", "#28C840"].map((c) => <span key={c} style={{width: 18, height: 18, borderRadius: 9, background: c}} />)}
            <div style={{marginLeft: 16, flex: 1, height: 46, borderRadius: 23, background: rgba("#fff", 0.07), fontFamily: FONT_MONO, fontSize: 28, color: MUTE,
              display: "flex", alignItems: "center", paddingLeft: 22}}>reddit.com/r/LocalLLaMA</div>
          </div>
          {/* the content behind the wall */}
          {[0, 1, 2, 3].map((i) => <div key={i} style={{position: "absolute", left: 60, right: 60, top: 140 + i * 210, height: 170, borderRadius: 24,
            background: rgba("#fff", 0.07), filter: `blur(${(1 - open) * 14}px)`}}>
            <div style={{position: "absolute", left: 30, top: 30, width: 60, height: 60, borderRadius: 30, background: "#FF4500", opacity: 0.8}} />
            <div style={{position: "absolute", left: 120, top: 38, width: "55%", height: 18, borderRadius: 9, background: rgba("#fff", 0.35)}} />
            <div style={{position: "absolute", left: 120, top: 84, width: "75%", height: 14, borderRadius: 7, background: rgba("#fff", 0.18)}} />
          </div>)}
          {/* login modal */}
          <div style={{position: "absolute", left: 250 + (t > blind.at && t < keys.at ? Math.sin((t - blind.at) * 40) * 6 * Math.max(0, Math.sin((t - blind.at) * 7)) : 0), right: 250, top: 300, height: 480, borderRadius: 34, background: rgba("#16161d", 0.96),
            boxShadow: `0 0 0 2px ${rgba("#fff", 0.15)}`, opacity: 1 - open, transform: `translateY(${open * 60}px) scale(${1 - open * 0.1})`}}>
            <div style={{position: "absolute", left: 0, right: 0, top: 50, textAlign: "center", fontFamily: FONT_HEAD, fontWeight: 800, fontSize: 52, color: PAPER}}>Log in to continue</div>
            {[0, 1].map((i) => <div key={i} style={{position: "absolute", left: 60, right: 60, top: 160 + i * 110, height: 80, borderRadius: 16, background: rgba("#fff", 0.08)}} />)}
            {/* the agent, blind */}
            <div style={{position: "absolute", left: "50%", bottom: -60, marginLeft: -60, width: 120, height: 120, borderRadius: 60, overflow: "hidden", opacity: b,
              transform: `translateY(${t > blind.at && t < keys.at ? -Math.max(0, Math.sin((t - blind.at) * 7)) * 26 : 0}px)`,
              boxShadow: `0 0 0 4px #60A5FA, 0 0 30px #60A5FA`}}>
              <Img src={staticFile("logos/agent.svg")} style={{width: "100%", height: "100%"}} />
              <div style={{position: "absolute", left: 10, right: 10, top: 48, height: 22, background: "#111", borderRadius: 4}} />
            </div>
          </div>
          {/* the key */}
          <div style={{position: "absolute", left: lerp(w + 200, w / 2 - 110, k), top: 470, opacity: k * (1 - open), transform: `rotate(${(1 - k) * -90 + open * 90}deg)`,
            filter: `drop-shadow(0 0 30px ${hue})`}}>
            <svg width="220" height="220" viewBox="0 0 24 24" fill="none" stroke={hue} strokeWidth="2"><circle cx="7.5" cy="12" r="4.5" /><path d="M12 12h9M18 12v3M21 12v2" /></svg>
          </div>
        </Glass>
      </div>
    </AbsoluteFill>
  );
};

/** #5 "with failover routes so it doesn't get blocked" */
export const Failover: React.FC<{hue: string; block: At; reroute: At; side?: "left" | "right"}> = ({hue, block, reroute, side = "left"}) => {
  const {t, W, H, D} = useT();
  const w = 1250, h = 900, x = sideX(W, w, side), y = (H - h) / 2;
  const inP = enter(t, 0, 0.45, backOut), b = enter(t, block.at, 0.3, backOut), r = enter(t, reroute.at, 0.6, easeInOut);
  const A = {x: 150, y: h / 2}, B = {x: w - 170, y: h / 2};
  const dot = (p: number, path: "top" | "bot") => {
    const yy = path === "top" ? 220 : h - 220;
    if (p < 0.33) return {x: lerp(A.x, 420, p / 0.33), y: lerp(A.y, yy, p / 0.33)};
    if (p < 0.66) return {x: lerp(420, w - 420, (p - 0.33) / 0.33), y: yy};
    return {x: lerp(w - 420, B.x, (p - 0.66) / 0.34), y: lerp(yy, B.y, (p - 0.66) / 0.34)};
  };
  const ph = (t * 0.9) % 1;
  return (
    <AbsoluteFill style={{opacity: fadeOut(t, D)}}>
      <div style={{position: "absolute", left: x, top: y + (1 - inP) * 80, width: w, height: h, opacity: clamp01(inP * 1.5)}}>
        <Glass hue={hue} w={w} h={h} r={44} glow={1}>
          <svg width={w} height={h} style={{position: "absolute", left: 0, top: 0}}>
            <path d={`M${A.x} ${A.y} L420 220 L${w - 420} 220 L${B.x} ${B.y}`} fill="none" stroke={b > 0.5 ? "#60A5FA" : hue} strokeOpacity={b > 0.5 ? 0.5 : 0.9} strokeWidth="8" strokeDasharray={b > 0.5 ? "20 18" : undefined} />
            <path d={`M${A.x} ${A.y} L420 ${h - 220} L${w - 420} ${h - 220} L${B.x} ${B.y}`} fill="none" stroke={hue} strokeOpacity={0.15 + 0.8 * r} strokeWidth="8" />
          </svg>
          {/* blocked marker on the primary route */}
          <div style={{position: "absolute", left: w / 2 - 70, top: 150, width: 140, height: 140, borderRadius: 70, transform: `scale(${b})`,
            background: rgba("#60A5FA", 0.3), boxShadow: "inset 0 0 0 5px #60A5FA, 0 0 40px #60A5FA", display: "flex", alignItems: "center", justifyContent: "center",
            fontFamily: FONT_MONO, fontWeight: 700, fontSize: 40, color: "#fff"}}>429</div>
          {/* the packet */}
          {(() => { const d = dot(ph, r > 0.5 ? "bot" : "top"); const stop = r <= 0.5 && b > 0.5 && ph > 0.45; const dd = stop ? dot(0.45, "top") : d;
            return <div style={{position: "absolute", left: dd.x - 28, top: dd.y - 28, width: 56, height: 56, borderRadius: 28, background: "#fff", boxShadow: `0 0 30px ${hue}`}} />; })()}
          <div style={{position: "absolute", left: A.x - 90, top: A.y - 90, width: 180, height: 180, borderRadius: 90, overflow: "hidden", boxShadow: `0 0 0 4px ${hue}`}}>
            <Img src={staticFile("logos/agent.svg")} style={{width: "100%", height: "100%"}} /></div>
          <div style={{position: "absolute", left: B.x - 90, top: B.y - 90, width: 180, height: 180, borderRadius: 40, background: "#000", display: "flex",
            alignItems: "center", justifyContent: "center", boxShadow: `0 0 0 4px ${rgba("#fff", 0.3)}`}}>
            <Img src={staticFile("logos/si/x_w.svg")} style={{width: 90}} /></div>
        </Glass>
      </div>
    </AbsoluteFill>
  );
};

/** #5 demo: the REAL quotes Agent Reach pulled (the presenter's demo results file), with their real sources */
export const Quotes: React.FC<{hue: string; quotes: ({text: string; src: string; logo: string} & At)[]; summary: {src: string; ar: number} & At}> = ({hue, quotes, summary}) => {
  const {t, W, H} = useT();
  const LX = 170, SAFE = 2700;
  const sm = enter(t, summary.at, 0.6, easeInOut);
  // THE AGENT BROWSING (script note: "also motion design of an agent browsing the web"):
  // a glass browser racing through the gated platforms until the first real quote lands
  const firstQ = quotes.length ? quotes[0].at : 0;
  const bw = enter(t, 0, 0.45) * (1 - enter(t, firstQ - 0.3, 0.4));
  const sites = [["x.com/search?q=example", "logos/si/x_w.svg", "#000"], ["reddit.com/r/example", "logos/si/reddit_w.svg", "#FF4500"],
    ["github.com/example/project", "logos/si/github_w.svg", "#181717"], ["youtube.com/results?q=example", "logos/si/youtube_w.svg", "#FF0000"],
    ["example.com/blog", "logos/si/rss_w.svg", "#F26522"], ["example.org/blog", "logos/si/rss_w.svg", "#F26522"]];
  const si = Math.floor(Math.max(0, t) / 0.62) % sites.length, sp = (t % 0.62) / 0.62;
  return (
    <AbsoluteFill>
      <Room hue={hue} t={t} W={W} H={H} />
      {bw > 0.01 && <div style={{position: "absolute", left: LX + 80, top: 260, width: SAFE - LX - 160, height: 1560, opacity: bw, transform: `scale(${0.94 + 0.06 * bw})`}}>
        <Glass hue={hue} w={SAFE - LX - 160} h={1560} r={44} glow={1.2}>
          <div style={{position: "absolute", left: 30, top: 28, display: "flex", gap: 12}}>
            {["#FF5F57", "#FEBC2E", "#28C840"].map((c) => <span key={c} style={{width: 20, height: 20, borderRadius: 10, background: c}} />)}</div>
          {/* tabs opening one after another */}
          <div style={{position: "absolute", left: 160, right: 40, top: 18, height: 64, display: "flex", gap: 12}}>
            {sites.slice(0, Math.min(sites.length, 1 + Math.floor(t / 0.62))).map((s2, k) => (
              <div key={k} style={{flex: "0 0 300px", borderRadius: 16, background: k === si ? rgba("#fff", 0.16) : rgba("#fff", 0.06), display: "flex",
                alignItems: "center", gap: 12, padding: "0 18px", fontFamily: FONT_BODY, fontSize: 26, color: MUTE, overflow: "hidden", whiteSpace: "nowrap"}}>
                <span style={{width: 34, height: 34, borderRadius: 8, background: s2[2], display: "flex", alignItems: "center", justifyContent: "center", flex: "none"}}>
                  <Img src={staticFile(s2[1])} style={{width: 20}} /></span>{s2[0].split("/")[0]}</div>))}
          </div>
          <div style={{position: "absolute", left: 40, right: 40, top: 104, height: 70, borderRadius: 35, background: rgba("#fff", 0.07), display: "flex",
            alignItems: "center", padding: "0 34px", fontFamily: FONT_MONO, fontSize: 36, color: PAPER}}>{sites[si][0]}</div>
          <div style={{position: "absolute", left: 40, top: 184, height: 8, width: `${sp * 100}%`, maxWidth: SAFE - LX - 240, borderRadius: 4, background: hue, boxShadow: `0 0 20px ${hue}`}} />
          {/* page skeleton loading in */}
          {Array.from({length: 6}).map((_, k) => <div key={k} style={{position: "absolute", left: 80, right: 80, top: 250 + k * 210, height: 170, borderRadius: 26,
            background: rgba("#fff", 0.06), opacity: clamp01(sp * 3 - k * 0.3), display: "flex", alignItems: "center", gap: 30, padding: "0 30px"}}>
            <div style={{width: 100, height: 100, borderRadius: 50, background: sites[si][2], opacity: 0.8, flex: "none"}} />
            <div style={{flex: 1}}><div style={{height: 26, width: `${55 + (k * 13) % 35}%`, borderRadius: 13, background: rgba("#fff", 0.3)}} />
              <div style={{height: 20, width: `${70 + (k * 7) % 25}%`, marginTop: 20, borderRadius: 10, background: rgba("#fff", 0.14)}} /></div></div>)}
          {/* the agent's cursor */}
          <div style={{position: "absolute", left: 400 + Math.sin(t * 2.3) * 700 + 700, top: 500 + Math.cos(t * 1.7) * 400, width: 110, height: 110, borderRadius: 55,
            overflow: "hidden", boxShadow: `0 0 0 4px ${hue}, 0 0 40px ${hue}`}}><Img src={staticFile("logos/agent.svg")} style={{width: "100%", height: "100%"}} /></div>
        </Glass>
      </div>}
      {quotes.map((q, i) => {
        const p = enter(t, q.at, 0.5, backOut);
        if (p <= 0) return null;
        const cw = 1230, ch = 760, col = i % 2, row = Math.floor(i / 2);
        const x = LX + col * (cw + 70) + (1 - p) * 120, y = 250 + row * (ch + 70);
        return <div key={i} style={{position: "absolute", left: x, top: y + sm * 1600, width: cw, height: ch, opacity: clamp01(p * 1.4) * (1 - sm),
          filter: p < 0.9 ? `blur(${(1 - p) * 10}px)` : undefined}}>
          <Glass hue={hue} w={cw} h={ch} r={40} glow={1}>
            <div style={{position: "absolute", left: 44, top: 40, width: 70, height: 70, borderRadius: 18, background: q.logo.includes("x_") ? "#000" : "#fff",
              display: "flex", alignItems: "center", justifyContent: "center"}}><Img src={staticFile(q.logo)} style={{width: 40}} /></div>
            <div style={{position: "absolute", left: 140, right: 40, top: 46, fontFamily: FONT_MONO, fontSize: 30, color: hue, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis"}}>{q.src}</div>
            <div style={{position: "absolute", left: 44, right: 44, top: 170, fontFamily: FONT_BODY, fontWeight: 600, fontSize: 62, lineHeight: 1.3, color: PAPER}}>"{q.text}"</div>
          </Glass>
        </div>;
      })}
      {sm > 0 && (() => {
        const ww = 2400, wh = Math.min(1760, ww / summary.ar + 64);
        return <div style={{position: "absolute", left: LX + (SAFE - LX - ww) / 2, top: (H - wh) / 2 + (1 - sm) * 200, width: ww, height: wh, opacity: sm}}>
          <Glass hue={hue} w={ww} h={wh} r={34} glow={1}>
            <div style={{position: "absolute", left: 0, right: 0, top: 64, bottom: 0, background: "#fff", overflow: "hidden"}}>
              <Img src={staticFile(summary.src)} style={{width: "100%", height: "100%", objectFit: "contain"}} /></div>
            <div style={{position: "absolute", left: 26, top: 22, display: "flex", gap: 12}}>
              {["#FF5F57", "#FEBC2E", "#28C840"].map((c) => <span key={c} style={{width: 18, height: 18, borderRadius: 9, background: c}} />)}</div>
          </Glass>
        </div>;
      })()}
    </AbsoluteFill>
  );
};

/** "this is a skill I mentioned in a previous video": the real video card */
export const PrevVideo: React.FC<{hue: string; thumb: string; title: string; views: string; side?: "left" | "right"}> = ({hue, thumb, title, views, side = "right"}) => {
  const {t, W, H, D} = useT();
  const w = 1250, h = 1000, x = sideX(W, w, side), y = (H - h) / 2;
  const p = enter(t, 0, 0.55, backOut);
  return (
    <AbsoluteFill style={{opacity: fadeOut(t, D)}}>
      <div style={{position: "absolute", left: x + (1 - p) * 140, top: y, width: w, height: h, opacity: clamp01(p * 1.4), transform: `rotate(${(1 - p) * 4}deg)`}}>
        <Glass hue={hue} w={w} h={h} r={44} glow={1.2}>
          <div style={{position: "absolute", left: 36, right: 36, top: 36, height: (w - 72) * 9 / 16, borderRadius: 26, overflow: "hidden"}}>
            <Img src={staticFile(thumb)} style={{width: "100%", height: "100%", objectFit: "cover", transform: `scale(${1 + 0.06 * clamp01(t / D)})`}} />
            <div style={{position: "absolute", left: 0, right: 0, bottom: 0, height: 12, background: rgba("#fff", 0.25)}}>
              <div style={{width: `${clamp01(t / D) * 100}%`, height: "100%", background: "#FF0033"}} /></div>
          </div>
          <div style={{position: "absolute", left: 48, right: 48, top: 36 + (w - 72) * 9 / 16 + 40, fontFamily: FONT_BODY, fontWeight: 700, fontSize: 52, lineHeight: 1.2, color: PAPER}}>{title}</div>
          {(() => { const vn = parseInt(views.replace(/[^0-9]/g, "")) || 0, cp = interpolate(t, [0.6, 2.4], [0, 1], {extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: easeOut});
            const st = enter(t, 2.45, 0.25);
            return <div style={{position: "absolute", left: 48, bottom: 44, fontFamily: FONT_BODY, fontSize: 40, color: MUTE}}>the presenter A. · <span style={{fontFamily: FONT_HEAD,
              fontWeight: 900, fontSize: 56, color: "#fff", display: "inline-block", transform: `scale(${1 + 0.12 * Math.sin(Math.PI * st)})`, textShadow: st > 0 ? `0 0 ${30 * st}px ${hue}` : undefined}}>
              {cp > 0 ? Math.round(vn * cp).toLocaleString("en-US") : ""}</span> views</div>; })()}
        </Glass>
      </div>
    </AbsoluteFill>
  );
};
