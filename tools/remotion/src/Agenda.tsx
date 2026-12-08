import React from "react";
import {
  AbsoluteFill, Img, OffthreadVideo, Sequence, spring, staticFile,
  useCurrentFrame, useVideoConfig,
} from "remotion";
import {C, FONT_BODY, FONT_HEAD} from "./theme";
import {fitBox} from "./stage";

/**
 * THE ROADMAP: what this video is going to give you, with the proof playing.
 *
 * WHAT WAS WRONG WITH THE OLD ONE, in the presenter's words: "this roadmap animation is
 * way too underwhelming, it doesn't give off value, we need to make it
 * better." Two separate faults sat behind that.
 *
 *  1. IT WAS THE WRONG LENGTH, which no amount of styling would have fixed.
 *     It ran 7.5s from 0:21.45 - but the presenter keeps describing the plan until
 *     0:38.8, so the second and third promises landed ten seconds AFTER the
 *     graphic had cut away. What was on screen was one box, briefly. It now
 *     covers the whole passage and each panel lands on its own clause.
 *
 *  2. IT WAS THREE EMPTY BOXES WITH WORDS IN THEM, two of them blurred out to
 *     avoid giving the plan away. A promise the viewer cannot see is not
 *     value, it is a table of contents - and the separate note, "when I say
 *     things like 'at the end I'll build one with you' SHOW IT", settles the
 *     question of whether to tease: don't. Each panel now holds their own
 *     recording of the thing it promises, and the third one is the team
 *     actually being built.
 *
 * ONE PANEL IS MOUNTED AT A TIME, deliberately. Three OffthreadVideos in one
 * composition is three 4K decodes on every frame for the whole seventeen
 * seconds, to show two of them at a third of the size. The cut between panels
 * IS the transition - the same rule the rest of the film is cut on.
 */
export type AgendaItem = {
  /** file under public/hook, without extension */
  id: string;
  label: string;
  /** the clip's aspect (width / height), MEASURED off the cut file */
  ar?: number;
};

export type AgendaProps = {
  items: AgendaItem[];
  eyebrow?: string;
  lead?: number;
  step?: number;
  /**
   * MEASURED onsets from rebeat.py, seconds into the slot, one per item. These
   * WIN over `lead`/`step`, which are only a fallback: a guessed stagger drifts
   * out of step within two items, and a panel that lights before the presenter names it
   * is the note "it lands before I say it" (lessons 140, 141).
   */
  beats?: number[];
};

// The camera bubble owns everything right of STAGE_R; nothing may cross it.
const LEFT = 200;
const STAGE_R = 2620;
const PANEL_W = STAGE_R - LEFT;

export const Agenda: React.FC<AgendaProps> = ({
  items, eyebrow = "Here's the plan", lead = 0.3, step = 5.4, beats,
}) => {
  const frame = useCurrentFrame();
  const {fps, durationInFrames} = useVideoConfig();
  const t = frame / fps;

  const at = (i: number) =>
    beats && beats.length === items.length ? beats[i] : lead + i * step;

  // THE FIRST PANEL IS ON SCREEN FROM THE FIRST FRAME.
  //
  // Every panel entered on its own measured beat, including the first - and
  // the first beat is where the presenter NAMES the first promise, which on this video is
  // 2.21s into the scene. So the roadmap opened on an empty frame for two
  // seconds: "the first shot is empty, there's nothing on screen right now at
  // this timestamp, which makes it look awkward."
  //
  // The rule "a list lands on the word that names it" is about the RAIL
  // lighting up, not about the frame being blank. Panel one is present
  // immediately; the rail still fills on the presenter's words.
  const onset = (i: number) => (i === 0 ? Math.min(at(0), 0.1) : at(i));

  // which promise is on screen right now
  let active = 0;
  for (let i = 0; i < items.length; i++) if (t >= at(i) - 0.02) active = i;
  const item = items[active];
  const ar = item.ar ?? 16 / 9;

  const head = spring({frame, fps, config: {damping: 20, mass: 0.8, stiffness: 130}});
  const ease = (x: number) => 1 - Math.pow(1 - x, 3);

  // ── RESERVE WHAT MUST STAY VISIBLE, THEN FIT THE PANEL INTO WHAT IS LEFT ──
  //
  // This took its WIDTH from the stage and its HEIGHT from the clip's aspect,
  // which is fine for a 16:9 capture and runs off the bottom of the frame for
  // anything squarer. On this video the shots are cropped 2880x2160 (4:3), so
  // FR_H came out 1815 from y=300 and the rail landed at y=2211 - 51px BELOW
  // the bottom of a 2160 frame. The three stations were rendered and never
  // seen, which is the note twice over: "the B-roll is out of the screen, like
  // at the bottom, it continues... we can't really see the mini titles, you
  // know how there are 3 at the bottom?", and now again as "there's no roadmap
  // at the bottom".
  //
  // So the rail's band is reserved FIRST and the panel is fitted into the box
  // that remains, centred. A wide filmstrip and a near-square capture then sit
  // in the same place and the furniture never moves.
  //
  // THE ARITHMETIC LIVES IN stage.ts, not here. It was written inline, it was
  // got wrong, it was rewritten inline on the next video and got wrong the
  // same way. `fitBox` reserves the band, fits the picture into what is left,
  // and returns `below` - which is therefore inside the frame by construction
  // rather than by whoever last edited this file.
  const RAIL_H = 230;          // bar + number + up to two lines of label
  const RAIL_GAP = 96;
  const FR_T = 300;
  const box = fitBox(ar, {
    top: FR_T, left: LEFT, width: PANEL_W, reserve: RAIL_H + RAIL_GAP,
  });
  const {w: FR_W, h: FR_H, x: FR_L} = box;
  const B = 14;
  const BR = 108;

  // each panel gets its own entrance, measured from its own onset
  const since = Math.max(0, t - onset(active));
  const enter = ease(Math.min(1, since / 0.42));

  // the rail under the panel: one row per promise, the live one lit
  const RAIL_T = box.below + RAIL_GAP;   // inside the frame by construction
  const RAIL_W = Math.floor((PANEL_W - 2 * 48) / items.length);

  // how far through this promise we are, for the bar on its rail card
  const nextAt = active + 1 < items.length ? at(active + 1) : durationInFrames / fps;
  const through = Math.max(0, Math.min(1, since / Math.max(0.5, nextAt - onset(active))));

  return (
    <AbsoluteFill style={{backgroundColor: C.ink}}>
      {/* the same lit ground the rest of the film is drawn on, so the roadmap
          belongs to the video rather than reading as a title card */}
      <AbsoluteFill style={{background:
        `radial-gradient(120% 95% at 42% 42%, #4E2219 0%, #200E0C 46%, #080404 82%),` +
        `radial-gradient(46% 40% at 6% 6%, rgba(90,120,160,.13) 0%, transparent 62%)`}} />
      <AbsoluteFill style={{opacity: 0.15, mixBlendMode: "screen"}}>
        <Img src={staticFile("contour.svg")}
             style={{width: "100%", height: "100%", objectFit: "cover"}} />
      </AbsoluteFill>

      {/* ── eyebrow ───────────────────────────────────────────────────── */}
      <div style={{
        position: "absolute", left: LEFT, top: 150,
        fontFamily: FONT_BODY, fontSize: 46, fontWeight: 700,
        letterSpacing: `${(0.34 + (1 - head) * 0.28).toFixed(3)}em`,
        textTransform: "uppercase", color: C.accentLit, opacity: head,
      }}>{eyebrow}</div>

      {/* ── the panel: their own recording of what this promise is ──────── */}
      <div style={{
        position: "absolute",
        left: FR_L, top: FR_T, width: FR_W, height: FR_H,
        overflow: "hidden",
        opacity: enter,
        transform: `translateY(${((1 - enter) * 26).toFixed(1)}px)`,
      }}>
        {/* EACH PANEL PLAYS FROM ITS OWN FIRST FRAME. Mounted bare, an
            OffthreadVideo maps the COMPOSITION clock to video time, so the
            third panel would open ten seconds into its own recording - past
            the moment it was cut for. A Sequence restarts the clock at the
            panel's onset, and Remotion mounts only the one in range, so this
            is still a single decode. */}
        <Sequence from={Math.round(onset(active) * fps)} layout="none">
          <AbsoluteFill style={{
            transform: `scale(${(1.02 + since * 0.004).toFixed(4)})`,
            // FULL colour. The review note on the body shots: "I don't like that
            // they're dimmed and unsaturated, like black and white."
            filter: "contrast(1.06) brightness(0.99)",
          }}>
            <OffthreadVideo
              key={item.id}
              src={staticFile(`hook/${item.id}.mp4`)}
              style={{width: "100%", height: "100%", objectFit: "cover"}}
              muted
            />
          </AbsoluteFill>
        </Sequence>
        <AbsoluteFill style={{background:
          "radial-gradient(86% 82% at 50% 44%, transparent 46%, rgba(0,0,0,.52) 100%)"}} />
      </div>

      {/* the branded frame: hard stroke, corner brackets, no rounded corners */}
      <div style={{
        position: "absolute",
        left: FR_L - B, top: FR_T - B, width: FR_W + B * 2, height: FR_H + B * 2,
        border: "4px solid rgba(250,250,250,.26)", pointerEvents: "none",
      }} />
      {[
        {t: FR_T - B, l: FR_L - B, bt: 1, bl: 1},
        {t: FR_T - B, l: FR_L + FR_W + B - BR, bt: 1, br: 1},
        {t: FR_T + FR_H + B - BR, l: FR_L - B, bb: 1, bl: 1},
        {t: FR_T + FR_H + B - BR, l: FR_L + FR_W + B - BR, bb: 1, br: 1},
      ].map((c, i) => (
        <div key={i} style={{
          position: "absolute", top: c.t, left: c.l, width: BR, height: BR,
          borderTop: c.bt ? `10px solid ${C.accent}` : undefined,
          borderBottom: c.bb ? `10px solid ${C.accent}` : undefined,
          borderLeft: c.bl ? `10px solid ${C.accent}` : undefined,
          borderRight: c.br ? `10px solid ${C.accent}` : undefined,
          opacity: head,
        }} />
      ))}

      {/* ── the rail: every promise visible, the live one lit ─────────── */}
      {items.map((it, i) => {
        const on = i === active;
        const seen = i <= active;
        const x = LEFT + i * (RAIL_W + 48);
        return (
          <div key={it.id} style={{position: "absolute", left: x, top: RAIL_T, width: RAIL_W}}>
            {/* the progress bar: filled behind, filling on the live one */}
            <div style={{
              width: "100%", height: 8,
              background: "rgba(250,250,250,.14)", overflow: "hidden",
            }}>
              <div style={{
                width: `${(on ? through : seen ? 1 : 0) * 100}%`,
                height: "100%", background: C.accent,
              }} />
            </div>
            <div style={{
              marginTop: 30,
              fontFamily: FONT_BODY, fontSize: 30, fontWeight: 800,
              letterSpacing: ".26em",
              color: on ? C.accentLit : "rgba(250,250,250,.34)",
            }}>{String(i + 1).padStart(2, "0")}</div>
            <div style={{
              marginTop: 16,
              // 52/56 keeps the longest promise to two lines in a 774px
              // column; at 62 it took three and the block ran past 2040.
              fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 52, lineHeight: "56px",
              letterSpacing: "-.012em",
              color: on ? C.paper : "rgba(250,250,250,.38)",
            }}>{it.label}</div>
          </div>
        );
      })}

      {/* grain, the same as every other scene */}
      <AbsoluteFill style={{
        opacity: 0.1, mixBlendMode: "overlay",
        backgroundImage:
          "url(\"data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='160' height='160'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='3' stitchTiles='stitch'/></filter><rect width='160' height='160' filter='url(%23n)'/></svg>\")",
        backgroundSize: "160px 160px",
      }} />
    </AbsoluteFill>
  );
};
