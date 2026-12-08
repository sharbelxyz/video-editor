import React from "react";
import {AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig} from "remotion";
import {Bg, Grain, Eyebrow} from "./Bg";
import {C, FONT_BODY, FONT_HEAD} from "./theme";
import {safeX} from "./stillsafe";

/**
 * The GitHub listing for the skill the presenter is giving away, full frame.
 *
 * The review note at 15:29: "upload the skill-audit to my GitHub and make it pretty,
 * and add a full-screen animation of the GitHub listing." The repo is real
 * (github.com/yourname/your-repo) and every value here is read off it, so
 * the viewer can type what they see and land on the actual page.
 *
 * It is not a static card: the listing assembles the way a page does - repo
 * line, description, topics, then the file rows - and the install command
 * TYPES itself at the end, because that is the thing the viewer has to copy.
 * The continuous quantity is the type-in.
 *
 * Opaque full frame; nothing at x >= SAFE_X.
 */
export type RepoCardProps = {
  owner: string;
  repo: string;
  description: string;
  topics: string[];
  files: {name: string; note: string}[];
  command: string;
  stars?: string;
  beats?: number[];
};

const W = 3840, H = 2160, SAFE_X = safeX(2600);
const LX = 220, CARD_T = 340;
const CARD_W = SAFE_X - LX - 60;
const ease = (x: number) => (x < 0.5 ? 4 * x ** 3 : 1 - Math.pow(-2 * x + 2, 3) / 2);

export const RepoCard: React.FC<RepoCardProps> = ({
  owner, repo, description, topics, files, command, stars, beats,
}) => {
  const frame = useCurrentFrame();
  const {fps, durationInFrames} = useVideoConfig();
  const t = frame / fps;
  const head = spring({frame, fps, config: {damping: 20, mass: 0.85, stiffness: 125}});
  const at = (i: number) => beats?.[i] ?? 0.5 + i * 0.42;
  const p = (i: number) => spring({frame: frame - Math.round(at(i) * fps), fps,
                                   config: {damping: 16, mass: 0.65, stiffness: 180}});

  // the command types itself last: it is the one thing to copy
  const cmdAt = beats?.[files.length + 1] ?? at(files.length + 1) + 0.4;
  const typed = Math.floor(interpolate(t, [cmdAt, cmdAt + 1.8], [0, command.length],
    {extrapolateLeft: "clamp", extrapolateRight: "clamp"}));

  // Every row below is derived from these two numbers. The description is two
  // lines, so the topic pills sit BELOW it rather than at a fixed offset that
  // happened to collide with it.
  const ROW = 150;
  const filesT = CARD_T + 520;

  return (
    <AbsoluteFill>
      <Bg />
      <div style={{position: "absolute", left: LX, top: 290}}>
        <Eyebrow on={head}>Free, in the pinned comment</Eyebrow>
      </div>

      {/* the listing */}
      <div style={{
        position: "absolute", left: LX, top: CARD_T, width: CARD_W,
        height: filesT - CARD_T + files.length * ROW + 60,
        background: "rgba(250,250,250,.045)",
        border: "3px solid rgba(250,250,250,.20)",
        boxShadow: "0 30px 90px rgba(0,0,0,.7)",
        opacity: Math.min(1, head * 1.3),
        transform: `scale(${(0.975 + head * 0.025).toFixed(4)})`,
      }} />

      {/* owner / repo, set the way GitHub sets it */}
      <div style={{position: "absolute", left: LX + 50, top: CARD_T + 46,
                   opacity: Math.min(1, p(0) * 1.4),
                   transform: `translateY(${((1 - p(0)) * 26).toFixed(1)}px)`,
                   fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 92}}>
        <span style={{color: "rgba(250,250,250,.5)"}}>{owner} / </span>
        <span style={{color: C.paper}}>{repo}</span>
      </div>
      {stars ? (
        <div style={{position: "absolute", left: LX + 50, top: CARD_T + 168,
                     opacity: Math.min(1, p(0) * 1.4),
                     fontFamily: FONT_BODY, fontSize: 30, fontWeight: 800,
                     letterSpacing: ".2em", textTransform: "uppercase",
                     color: C.accentLit}}>{stars}</div>
      ) : null}

      <div style={{position: "absolute", left: LX + 50, top: CARD_T + 226, width: CARD_W - 100,
                   opacity: Math.min(1, p(1) * 1.4),
                   fontFamily: FONT_BODY, fontSize: 44, fontWeight: 600, lineHeight: "58px",
                   color: "rgba(250,250,250,.8)"}}>{description}</div>

      {/* topic pills */}
      <div style={{position: "absolute", left: LX + 50, top: CARD_T + 400, display: "flex", gap: 18}}>
        {topics.map((tp, i) => (
          <div key={tp} style={{
            opacity: Math.min(1, p(2) * 1.4),
            transform: `translateY(${((1 - p(2)) * 18).toFixed(1)}px)`,
            padding: "12px 26px", border: `2px solid ${C.accent}`,
            background: "rgba(198,12,12,.16)",
            fontFamily: FONT_BODY, fontSize: 28, fontWeight: 700, color: "#FFB4A2",
          }}>{tp}</div>
        ))}
      </div>

      {/* the files, arriving one at a time like a directory listing */}
      {files.map((f, i) => {
        const s = p(3 + i);
        if (s < 0.005) return null;
        return (
          <div key={f.name} style={{
            position: "absolute", left: LX + 50, top: filesT + i * ROW,
            width: CARD_W - 100, height: ROW - 14,
            opacity: Math.min(1, s * 1.4),
            transform: `translateX(${((1 - s) * -34).toFixed(1)}px)`,
            display: "flex", alignItems: "center",
            borderTop: "2px solid rgba(250,250,250,.10)",
          }}>
            <div style={{width: 22, height: 22, background: C.accentLit, marginRight: 30}} />
            <div style={{fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
                         fontSize: 44, color: C.paper, width: 620}}>{f.name}</div>
            <div style={{fontFamily: FONT_BODY, fontSize: 34, fontWeight: 600,
                         color: "rgba(250,250,250,.5)"}}>{f.note}</div>
          </div>
        );
      })}

      {/* the line to copy, typed */}
      <div style={{
        position: "absolute", left: LX, top: filesT + files.length * ROW + 140,
        width: CARD_W, height: 170, background: "#0B0808",
        border: `3px solid ${typed >= command.length ? C.accentLit : "rgba(250,250,250,.24)"}`,
        boxShadow: typed >= command.length ? `0 0 50px ${C.accent}44` : "none",
        opacity: head, display: "flex", alignItems: "center",
      }}>
        <div style={{fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
                     fontSize: 52, color: C.paper, padding: "0 40px", whiteSpace: "pre"}}>
          <span style={{color: C.accentLit}}>$ </span>{command.slice(0, typed)}
          <span style={{opacity: Math.floor(t * 2) % 2 ? 1 : 0.15, color: C.accentLit}}>▍</span>
        </div>
      </div>

      {/* the instruction that makes the clone worth anything */}
      <div style={{position: "absolute", left: LX, top: filesT + files.length * ROW + 360,
                   width: CARD_W, opacity: head,
                   fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 76, lineHeight: "86px",
                   color: C.paper, textShadow: "0 6px 30px rgba(0,0,0,.9)"}}>
        Point it at your skills folder.
      </div>

      <Grain />
    </AbsoluteFill>
  );
};
