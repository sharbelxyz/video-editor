// A glass chat, as an ADD-ON beside or under the presenter. One component, many scripts:
// every chat beat in the Notion notes ("a text box reply from the bot", "a text
// box of me sending 'make me a short explainer'", "it replying back with
// something like it forgot... 'what?'", "me typing a simple question, then the
// agent yapping and then the actual answer in bold at the bottom").
//
// Message kinds:
//   me      typed character by character from `at` (keystroke cues come from
//           chatKeyFrames, so the sound lands on the frame each char appears)
//   agent   three thinking dots, then the reply resolves word by word
//   yap     a wall of paragraphs that scrolls up FAST inside the window...
//   answer  ...then the real answer lands at the bottom in bold, lit
//
// Alpha add-on: no ground painted behind it (lessons 293); the pane itself is
// the only surface.
import React from "react";
import {AbsoluteFill, Img, staticFile, useCurrentFrame, useVideoConfig, interpolate} from "remotion";
import {Glass, rgba, PAPER, MUTE, FONT_BODY, FONT_HEAD, FONT_MONO, enter, easeOut} from "./glass";

export type Msg = {who: "me" | "agent" | "yap" | "answer" | "gap" | "file"; text: string; at: number; cps?: number; think?: number; paras?: string[]};

export const CPS = 26;
/** frame (at fps) each typed character lands, for sound.py */
export const chatKeyFrames = (msgs: Msg[], fps: number) =>
  msgs.filter((m) => m.who === "me").flatMap((m) =>
    m.text.split("").map((_, i) => Math.round((m.at + i / (m.cps || CPS)) * fps)));

const Avatar: React.FC<{src: string; size: number; ring: string}> = ({src, size, ring}) => (
  <div style={{width: size, height: size, borderRadius: "50%", overflow: "hidden", flex: "none",
    boxShadow: `0 0 0 3px ${rgba(ring, 0.55)}, 0 0 30px ${rgba(ring, 0.45)}`}}>
    <Img src={staticFile(src)} style={{width: "100%", height: "100%", objectFit: "cover"}} />
  </div>
);

export const ChatGlass: React.FC<{msgs: Msg[]; hue: string; anchor?: "bottom" | "left" | "right";
  w?: number; h?: number; title?: string; outAt?: number}> = ({msgs, hue, anchor = "bottom", w = 1820, h: hMax = 900, title = "Hermes", outAt}) => {
  const f = useCurrentFrame();
  const {fps, width: W, height: H, durationInFrames} = useVideoConfig();
  const t = f / fps, D = durationInFrames / fps;
  const inP = enter(t, 0, 0.5);
  const outP = interpolate(t, [(outAt ?? D) - 0.4, outAt ?? D], [0, 1], {extrapolateLeft: "clamp", extrapolateRight: "clamp"});
  const op = inP * (1 - outP);
  const FS = 46;
  // HUG THE CONTENT: estimate each message's height from its text so the pane
  // never carries dead glass above the first bubble (still check: "Is this
  // month's growth real?" sat under 300px of empty pane).
  const cpl = (w * 0.74) / (FS * 0.5);
  const est = msgs.reduce((s, m) => s + (m.who === "yap" ? 520 : m.who === "answer" ? 140 : m.who === "gap" ? 100 : m.who === "file" ? 140 :
    Math.ceil(m.text.length / cpl) * FS * 1.3 + 44 + 26), 0);
  const h = Math.min(hMax, Math.round(est + 86 + 40));
  const x = anchor === "bottom" ? Math.round((W - w) / 2) : anchor === "left" ? 140 : W - 140 - w;
  const y = anchor === "bottom" ? H - 70 - h : Math.round((H - h) / 2);

  // build the visible message list
  const rows: React.ReactNode[] = [];
  msgs.forEach((m, i) => {
    if (t < m.at) return;
    const p = enter(t, m.at, 0.35);
    if (m.who === "me") {
      const n = Math.min(m.text.length, Math.floor((t - m.at) * (m.cps || CPS)));
      const done = n >= m.text.length;
      rows.push(
        <div key={i} style={{display: "flex", justifyContent: "flex-end", alignItems: "flex-end", gap: 22, opacity: p, marginBottom: 26}}>
          <div style={{maxWidth: w * 0.74, padding: "22px 30px", borderRadius: "30px 30px 8px 30px",
            background: `linear-gradient(135deg, ${rgba(hue, 0.55)}, ${rgba(hue, 0.28)})`,
            boxShadow: `inset 0 1px 0 ${rgba("#fff", 0.35)}, 0 0 40px ${rgba(hue, 0.35)}`,
            fontFamily: FONT_BODY, fontSize: FS, fontWeight: 500, color: "#fff", lineHeight: 1.25}}>
            {m.text.slice(0, n)}
            {!done && <span style={{opacity: Math.floor(t * 4) % 2 ? 0 : 1, marginLeft: 2}}>|</span>}
          </div>
          <Avatar src="avatar.svg" size={78} ring={hue} />
        </div>);
    } else if (m.who === "agent") {
      const think = m.think ?? 0.7;
      const tr = t - m.at;
      const words = m.text.split(" ");
      rows.push(
        <div key={i} style={{display: "flex", alignItems: "flex-start", gap: 22, opacity: p, marginBottom: 26}}>
          <Avatar src="logos/agent.svg" size={78} ring={hue} />
          <div style={{maxWidth: w * 0.78, padding: "22px 30px", borderRadius: "30px 30px 30px 8px",
            background: rgba("#FFFFFF", 0.08), boxShadow: `inset 0 0 0 2px ${rgba("#fff", 0.10)}`,
            fontFamily: FONT_BODY, fontSize: FS, color: PAPER, lineHeight: 1.28}}>
            {tr < think ? (
              <span style={{display: "inline-flex", gap: 16, padding: "8px 0", alignItems: "center"}}>
                {[0, 1, 2].map((k) => <span key={k} style={{width: 22, height: 22, borderRadius: 11, background: hue,
                  transform: `translateY(${-Math.max(0, Math.sin(tr * 7 - k * 0.9)) * 12}px)`, boxShadow: `0 0 14px ${hue}`}} />)}
                <span style={{marginLeft: 14, fontSize: FS * 0.8, color: MUTE, opacity: 0.6 + 0.4 * Math.sin(tr * 4)}}>thinking</span>
              </span>
            ) : words.map((wd, k) => {
              const q = enter(t, m.at + think + k * 0.045, 0.22);
              return <span key={k} style={{opacity: q, filter: q < 1 ? `blur(${(1 - q) * 6}px)` : undefined}}>{wd} </span>;
            })}
          </div>
        </div>);
    } else if (m.who === "yap") {
      // a wall that scrolls up fast: the point is the VOLUME, not the reading
      const tr = t - m.at;
      const paras = m.paras || [m.text];
      const scroll = Math.max(0, tr - 0.3) * 520;
      rows.push(
        <div key={i} style={{display: "flex", gap: 22, opacity: p, marginBottom: 20}}>
          <Avatar src="logos/agent.svg" size={78} ring={hue} />
          <div style={{flex: 1, height: h - 250, overflow: "hidden", borderRadius: 24, background: rgba("#fff", 0.06),
            WebkitMaskImage: "linear-gradient(180deg, transparent 0%, #000 12%, #000 85%, transparent 100%)"}}>
            <div style={{transform: `translateY(${-scroll}px)`, padding: "30px 30px", fontFamily: FONT_BODY, fontSize: 34,
              color: rgba("#F4F4F8", 0.72), lineHeight: 1.35}}>
              {paras.map((pp, k) => <p key={k} style={{margin: "0 0 22px"}}>{pp}</p>)}
            </div>
          </div>
        </div>);
    } else if (m.who === "gap") {
      // "40 messages later": a counter that runs, with ghost bubbles streaming past
      const tr = t - m.at, k = Math.min(1, tr / 1.0);
      rows.push(
        <div key={i} style={{display: "flex", flexDirection: "column", alignItems: "center", opacity: p, margin: "6px 0 26px"}}>
          {tr < 1.6 && <div style={{height: 120, width: "100%", overflow: "hidden", position: "relative", marginBottom: 14,
            WebkitMaskImage: "linear-gradient(180deg, transparent, #000 30%, #000 70%, transparent)"}}>
            {Array.from({length: 14}).map((_, g) => <div key={g} style={{position: "absolute", top: 130 - ((tr * 900 + g * 60) % 900), height: 30,
              left: g % 2 ? "10%" : "45%", width: `${30 + (g * 13) % 30}%`, borderRadius: 15, background: rgba(g % 2 ? "#ffffff" : hue, 0.18)}} />)}
          </div>}
          <div style={{padding: "14px 34px", borderRadius: 30, background: rgba("#fff", 0.08), fontFamily: FONT_HEAD, fontWeight: 800, fontSize: 40,
            color: hue, boxShadow: `inset 0 0 0 2px ${rgba(hue, 0.5)}`}}>{m.text.replace(/\d+/, String(Math.round(Number(m.text.match(/\d+/)?.[0] || 0) * k)))}</div>
        </div>);
    } else if (m.who === "file") {
      const think = m.think ?? 0.6, tr = t - m.at;
      rows.push(
        <div key={i} style={{display: "flex", alignItems: "center", gap: 22, opacity: p, marginBottom: 26}}>
          <Avatar src="logos/agent.svg" size={78} ring={hue} />
          {tr < think ? <span style={{fontFamily: FONT_BODY, fontSize: FS, color: MUTE}}>rendering…</span> :
          <div style={{display: "flex", alignItems: "center", gap: 26, padding: "20px 34px", borderRadius: 28, background: rgba(hue, 0.22),
            boxShadow: `inset 0 0 0 3px ${rgba(hue, 0.8)}, 0 0 40px ${rgba(hue, 0.5)}`, transform: `scale(${0.9 + 0.1 * enter(t, m.at + think, 0.3)})`}}>
            <svg width="60" height="60" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="1.8"><rect x="3" y="5" width="18" height="14" rx="3" /><path d="M10 9l5 3-5 3z" fill="#fff" /></svg>
            <span style={{fontFamily: FONT_MONO, fontSize: 46, color: "#fff"}}>{m.text}</span>
          </div>}
        </div>);
    } else if (m.who === "answer") {
      rows.push(
        <div key={i} style={{display: "flex", gap: 22, opacity: p, transform: `translateY(${(1 - p) * 30}px)`}}>
          <div style={{width: 78, flex: "none"}} />
          <div style={{padding: "22px 30px", borderRadius: 24, background: rgba(hue, 0.20),
            boxShadow: `inset 0 0 0 3px ${rgba(hue, 0.8)}, 0 0 50px ${rgba(hue, 0.5)}`,
            fontFamily: FONT_HEAD, fontWeight: 800, fontSize: 50, color: "#fff", lineHeight: 1.15}}>{m.text}</div>
        </div>);
    }
  });

  return (
    <AbsoluteFill style={{opacity: op}}>
      <div style={{position: "absolute", left: x, top: y + (1 - inP) * 40, width: w, height: h}}>
        <Glass hue={hue} w={w} h={h} r={44} glow={1.1}>
          <div style={{position: "absolute", left: 40, right: 40, top: 26, display: "flex", alignItems: "center", gap: 16,
            fontFamily: FONT_BODY, fontSize: 30, color: MUTE, letterSpacing: "0.04em"}}>
            <span style={{width: 14, height: 14, borderRadius: 7, background: hue, boxShadow: `0 0 16px ${hue}`}} />{title}
          </div>
          {/* messages stack from the bottom up, like a real chat */}
          <div style={{position: "absolute", left: 40, right: 40, top: 86, bottom: 34, display: "flex",
            flexDirection: "column", justifyContent: "flex-end", overflow: "hidden"}}>{rows}</div>
        </Glass>
      </div>
    </AbsoluteFill>
  );
};
