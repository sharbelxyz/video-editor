import React from "react";
import {AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig} from "remotion";
import {C, FONT_BODY, FONT_HEAD} from "./theme";
import {safeX} from "./stillsafe";

/**
 * The copy-paste loop template - THE ACTUAL PROMPT, verbatim from the Notion
 * script.
 *
 * The first version showed field names with a short gloss beside each
 * ("Goal - the exact outcome"). That is a description OF the template, not the
 * template. The presenter tells viewers to screenshot this exact frame and
 * paste it into their agent, so what is on screen has to be the thing they
 * paste: the real labels, the real bracketed placeholders, the real ten-step
 * loop. Anything else is a prop.
 *
 * Set as a prompt block - monospace, two columns, placeholders muted - because
 * that is what it IS. Blocks land on the beat the presenter names them.
 */
export type PromptTemplateProps = {
  /** [label, lines[], beatSeconds] - lines are the literal prompt body */
  blocks: [string, string[], number][];
  title?: string;
  eyebrow?: string;
  /** index at which the second column starts */
  split?: number;
  /** the line under the title. CONTENT, not engine: this was hardcoded to
   *  one video's prompt and silently shipped on the next (lessons 19). */
  lede?: string;
  /** block indices left SHARP; every other block is blurred. For the hook,
   *  where the real prompt is teased rather than handed over. */
  blurExcept?: number[];
};

const MONO = 'ui-monospace, SFMono-Regular, Menlo, "Roboto Mono", monospace';
const SAFE_X = safeX(2560);

export const PromptTemplate: React.FC<PromptTemplateProps> = ({
  blocks, title = "THE LOOP TEMPLATE", eyebrow = "Screenshot this", split = 6, lede = "",
  blurExcept,
}) => {
  const frame = useCurrentFrame();
  const {fps, durationInFrames} = useVideoConfig();

  const ease = (x: number) => (x < 0.5 ? 4 * x ** 3 : 1 - Math.pow(-2 * x + 2, 3) / 2);
  const head = spring({frame, fps, config: {damping: 20, mass: 0.8, stiffness: 130}});
  // NO FADE-OUT ON THE ROOT.
  //
  // This is an OPAQUE, full-frame b-roll scene: it REPLACES the picture, so
  // there is nothing underneath it to dissolve into. Fading the root to
  // transparent therefore renders as a fade to BLACK - the presenter saw the
  // frame go pitch black before cutting back to camera. The cut itself is the
  // transition (the skill's own hook rule: never fade out, cut). `out` is kept
  // for INNER elements that legitimately leave, not for the scene.

  // ── FILL THE FRAME ──────────────────────────────────────────────────
  //
  // Sizing the plate to its content fixed the "half the panel is empty" note
  // but produced the opposite problem on the SHORT prompt: a 950px plate
  // top-anchored at 250, with 900px of dead screen underneath. The presenter
  // raised it twice.
  //
  // So the type is SCALED to the space instead of fixed, and the plate is
  // CENTRED. Two constraints decide the size - the column width (a mono line
  // must not wrap) and the height available - and the smaller wins.
  const nCols = blocks.length <= 5 ? 1 : 2;
  const STAGE = 2560;                 // everything right of this is the bubble
  const PAD = 62, COL_GAP = 42, HEADER = 300;
  const MAX_PLATE_H = 1900;           // y 130 .. 2030
  const AVAIL = MAX_PLATE_H - HEADER - PAD;

  // rows = every printed line plus one for each label, and a gap between blocks
  const perCol = (from: number, to: number) =>
    blocks.slice(from, to).reduce((n, [, ls]) => n + ls.length + 1, 0);
  const splitAt = nCols === 1 ? blocks.length : split;
  const rows = Math.max(perCol(0, splitAt), perCol(splitAt, blocks.length));
  const gaps = Math.max(splitAt, blocks.length - splitAt) - 1;
  const longest = blocks.reduce(
    (m, [, ls]) => Math.max(m, ...ls.map((l) => l.length)), 0);
  const ADV = 0.605;                  // mono advance, ems

  // ONE column is height-bound and TWO are width-bound, so they are solved
  // differently. A single column sized to the full stage width left the type
  // small and the right half of the plate empty; sizing the PLATE to the
  // content and centring it uses the height instead, which is the axis that
  // was actually going to waste.
  const byHeight = AVAIL / (rows * 1.32 + gaps * 0.62);
  let FONT: number, colW: number, PLATE_W: number;
  if (nCols === 1) {
    FONT = Math.max(26, Math.min(byHeight, 74));
    colW = Math.ceil(longest * FONT * ADV);
    PLATE_W = Math.min(STAGE - 120, colW + PAD * 2);
  } else {
    colW = Math.floor((STAGE - PAD * 2 - COL_GAP) / 2);
    FONT = Math.max(26, Math.min(colW / (longest * ADV), byHeight, 74));
    PLATE_W = STAGE;
  }
  const PLATE_L = Math.round((STAGE - PLATE_W) / 2);
  const COL_X = [PLATE_L + PAD, PLATE_L + PAD + colW + COL_GAP];

  const LINE = Math.round(FONT * 1.32);
  const GAP = Math.round(FONT * 0.62);
  const LABEL = Math.round(FONT * 1.14);

  const contentH = rows * LINE + gaps * GAP;
  const plateH = HEADER + contentH + PAD;
  const PLATE_TOP = Math.max(130, Math.round((2160 - plateH) / 2));
  const TOP = PLATE_TOP + HEADER;

  const layout: {x: number; y: number}[] = [];
  let y0 = TOP, y1 = TOP;
  blocks.forEach(([, lines], i) => {
    if (i < splitAt) { layout.push({x: COL_X[0], y: y0}); y0 += (lines.length + 1) * LINE + GAP; }
    else { layout.push({x: COL_X[1], y: y1}); y1 += (lines.length + 1) * LINE + GAP; }
  });

  return (
    <AbsoluteFill>
      <AbsoluteFill style={{
        background:
          `radial-gradient(110% 85% at 30% 40%, #241413 0%, #120909 45%, ${C.ink} 80%),` +
          `radial-gradient(50% 45% at 6% 6%, rgba(90,120,160,.14) 0%, transparent 60%)`,
      }} />

      <div style={{
        position: "absolute", left: PLATE_L, top: PLATE_TOP, width: PLATE_W, height: plateH,
        background: "linear-gradient(155deg, rgba(255,255,255,.09), rgba(255,255,255,.028))",
        backdropFilter: "blur(26px)",
        border: "2px solid rgba(255,255,255,.18)",
        boxShadow: "0 40px 120px rgba(0,0,0,.6), inset 0 2px 0 rgba(255,255,255,.26)",
        transform: `translateY(${((1 - head) * 24).toFixed(1)}px)`,
        opacity: head,
      }} />

      <div style={{
        position: "absolute", left: COL_X[0], top: PLATE_TOP + 56,
        fontFamily: FONT_BODY, fontSize: 30, fontWeight: 700,
        letterSpacing: `${(0.3 + (1 - head) * 0.3).toFixed(3)}em`,
        textTransform: "uppercase", color: "#FFB4A2", opacity: head,
      }}>{eyebrow}</div>
      <div style={{
        position: "absolute", left: COL_X[0], top: PLATE_TOP + 96,
        fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 92, color: C.paper,
        letterSpacing: "-.015em", opacity: head,
        textShadow: "0 6px 40px rgba(0,0,0,.7)",
      }}>{title}</div>
      <div style={{
        position: "absolute", left: COL_X[0] + 2, top: PLATE_TOP + 212,
        fontFamily: MONO, fontSize: 38, color: "rgba(255,255,255,.55)", opacity: head,
      }}>{lede}</div>

      {blocks.map(([label, lines, beat], i) => {
        const p = spring({frame: frame - Math.round(beat * fps), fps,
                          config: {damping: 16, mass: 0.6, stiffness: 175}});
        if (p < 0.01) return null;
        const {x, y} = layout[i];
        return (
          <div key={i} style={{
            position: "absolute", left: x, top: y, width: colW,
            opacity: Math.min(1, p * 1.5),
            filter: blurExcept && !blurExcept.includes(i) ? "blur(9px)" : "none",
            transform: `translateX(${((1 - p) * -24).toFixed(1)}px)`,
          }}>
            <div style={{
              fontFamily: MONO, fontSize: LABEL, fontWeight: 700,
              color: C.accentLit, lineHeight: `${LINE}px`,
              textShadow: "0 2px 18px rgba(0,0,0,.8)",
            }}>{label}:</div>
            {lines.map((ln, k) => (
              <div key={k} style={{
                fontFamily: MONO, fontSize: FONT, lineHeight: `${LINE}px`,
                // the bracketed placeholders are what the viewer replaces, so
                // they read as slots rather than as instructions
                color: ln.trim().startsWith("[") ? "rgba(255,255,255,.56)" : "rgba(255,255,255,.9)",
                whiteSpace: "pre",
              }}>{ln}</div>
            ))}
          </div>
        );
      })}
    </AbsoluteFill>
  );
};
