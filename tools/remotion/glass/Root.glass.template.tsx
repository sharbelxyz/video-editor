// "10 New Hermes Agent Skills You Need To Install This Week".
//
// EVERY composition is registered from motion.json, which motion.py writes
// from the same table plan.py reads - one source for id, component, length and
// props, so Root.tsx and place.py cannot disagree about a duration (lessons
// 143) and a renamed scene cannot leave a dangling id (SKILL: "a shot id in a
// root list with no row kills the whole render sweep").
//
// Measured beats arrive from animkeys.json (rebeat.py). Any object in a
// component's props carrying `b: N` gets `at = beats[N] + (off || 0)`; with no
// measurement it keeps its own `at`. A beats value that is not an array is a
// BUILD FAILURE (lessons: the wrapper-object bug ran a whole film on invented
// clocks), so it throws rather than defaulting.
import React from "react";
import {AbsoluteFill, Composition, useCurrentFrame, useVideoConfig} from "remotion";
import {Room, rgba} from "./glass";
import {FPS, H, W} from "./theme";
import motion from "./motion.json";
import animkeys from "./animkeys.json";
import {SkillCarousel} from "./SkillCarousel";
import {GlassCaptions} from "./GlassCaptions";
import {CountCard} from "./CountCard";
import {ChatGlass} from "./ChatGlass";
import {GlassShot} from "./GlassShot";
import {Chips} from "./Chips";
import {SkillWall} from "./SkillWall";
import * as K from "./kit";
import {CtaAction} from "./CtaAction";
import {DescLink} from "./DescLink";

const COMPONENTS: Record<string, React.FC<any>> = {
  SkillCarousel, CountCard, ChatGlass, GlassShot, Chips, SkillWall, CtaAction, DescLink,
  ...(K as unknown as Record<string, React.FC<any>>),
};

const S = (sec: number) => Math.round(sec * FPS);

type Entry = {id: string; comp: string; dur: number; props: any; kind?: string; fit?: {s: number; ox: number; oy: number}};

// THE CAMERA BUBBLE ZONE. The cutter composites the presenter's live face into
// (2784,298,884x1564) on every full-frame scene. Anything the scene paints there
// is hidden content (verify_safe_zone) and its glows bled in on 15 scenes. So
// every scene gets the zone repainted with its OWN ground, then a glass ring that
// glows OUTWARD only, so the bubble sits inside the glass system.
const BUB = {x: 2784, y: 298, w: 884, h: 1564};
// the cutter's mask: distance to the inner box with exponent 2.6, radius 260 at
// 884 wide (preview._bubble_filter / render_pieces). One geometry, two drawers.
const bubPath = (g: number) => {
  // g = outward offset: the stroke centred g px outside the edge, so a stroke of
  // width 2g touches the face and never paints under it (verify_safe_zone)
  const r = 260 * BUB.w / 884 + g, n = 2.6, o = 80 - g, pts: string[] = [];
  const w = BUB.w + 2 * g, h = BUB.h + 2 * g;
  const corner = (cx: number, cy: number, a0: number) => {
    for (let k = 0; k <= 24; k++) {
      const a = a0 + (Math.PI / 2) * (k / 24), c = Math.cos(a), s = Math.sin(a);
      pts.push(`${(cx + r * Math.sign(c) * Math.pow(Math.abs(c), 2 / n) + o).toFixed(1)},${(cy + r * Math.sign(s) * Math.pow(Math.abs(s), 2 / n) + o).toFixed(1)}`);
    }
  };
  corner(w - r, h - r, 0); corner(r, h - r, Math.PI / 2); corner(r, r, Math.PI); corner(w - r, r, 1.5 * Math.PI);
  return "M" + pts.join(" L") + " Z";
};
/** the face outline in frame coordinates (CSS clip-path) */
const bubPathAt = (x: number, y: number) => {
  const r = 260 * BUB.w / 884, n = 2.6, pts: string[] = [];
  const corner = (cx: number, cy: number, a0: number) => {
    for (let k = 0; k <= 24; k++) {
      const a = a0 + (Math.PI / 2) * (k / 24), c = Math.cos(a), s = Math.sin(a);
      pts.push(`${(x + cx + r * Math.sign(c) * Math.pow(Math.abs(c), 2 / n)).toFixed(1)} ${(y + cy + r * Math.sign(s) * Math.pow(Math.abs(s), 2 / n)).toFixed(1)}`);
    }
  };
  corner(BUB.w - r, BUB.h - r, 0); corner(r, BUB.h - r, Math.PI / 2); corner(r, r, Math.PI); corner(BUB.w - r, r, 1.5 * Math.PI);
  return "M" + pts.join(" L") + " Z";
};
const withZone = (C: React.FC<any>): React.FC<any> => (p: any) => {
  const f = useCurrentFrame(); const {fps, width: W, height: H} = useVideoConfig();
  const hue = p.hue || "#8B7BFF";
  const P = 200;   // svg margin around the bubble, room for the soft glow
  // the face's own outline in this svg's coordinates (bubPath draws at offset 80)
  const face = bubPath(0);
  const sh = `translate(${P - 80} ${P - 80})`;
  return <AbsoluteFill>
    <C {...p} />
    {/* REPAINT ONLY WHAT THE FACE COVERS, in the face's own superellipse. A
        rect repaint (floorless ground) showed its square 90° corners in the
        corner wedges wherever the scene's lit floor sat behind them ("why is
        the bottom of my video bubble 90 degree angled"). */}
    <div style={{position: "absolute", inset: 0, clipPath: `path('${bubPathAt(BUB.x, BUB.y)}')`}}>
      <Room hue={hue} t={f / fps} W={W} H={H} floor={0} />
    </div>
    {/* THE SAME GLOW AS EVERY GLASS PANE (glass.tsx Glass): a wide soft halo,
        a 1px tinted edge and a white hairline. Three hard stroke bands read as
        stepped next to the soft glows around them. Masked to OUTSIDE the face,
        so nothing paints under it (verify_safe_zone). */}
    <svg width={BUB.w + 2 * P} height={BUB.h + 2 * P} style={{position: "absolute", left: BUB.x - P, top: BUB.y - P}}>
      <defs>
        <filter id="bubglow" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation={34} /></filter>
        <mask id="bubout" maskUnits="userSpaceOnUse" x={0} y={0} width={BUB.w + 2 * P} height={BUB.h + 2 * P}>
          <rect width={BUB.w + 2 * P} height={BUB.h + 2 * P} fill="#fff" />
          <path d={face} transform={sh} fill="#000" />
        </mask>
      </defs>
      <g mask="url(#bubout)">
        <path d={face} transform={sh} fill="none" stroke={rgba(hue, 0.55)} strokeWidth={40} filter="url(#bubglow)" />
        <path d={bubPath(1)} transform={sh} fill="none" stroke={rgba(hue, 0.45)} strokeWidth={2} />
        <path d={bubPath(3)} transform={sh} fill="none" stroke={rgba("#ffffff", 0.22)} strokeWidth={2} />
      </g>
    </svg>
  </AbsoluteFill>;
};
// SIDE ADD-ONS scale toward their margin so they stay out of the head column
// (x 1280..2600; verify_graphics placement), keeping their own layout.
const withFit = (C: React.FC<any>, fit: {s: number; ox: number; oy: number}): React.FC<any> => (p: any) =>
  <AbsoluteFill style={{transform: `scale(${fit.s})`, transformOrigin: `${fit.ox}px ${fit.oy}px`}}><C {...p} /></AbsoluteFill>;
const wrapped: Record<string, React.FC<any>> = {};
const compFor = (m: Entry) => {
  if (!wrapped[m.id]) {
    const C = COMPONENTS[m.comp];
    if (!C) throw new Error(`motion.json names unknown component ${m.comp} for ${m.id}`);
    wrapped[m.id] = m.kind === "s" ? withZone(C) : m.fit ? withFit(C, m.fit) : C;
  }
  return wrapped[m.id];
};

const withBeats = (v: any, beats: number[] | undefined): any => {
  if (Array.isArray(v)) return v.map((x) => withBeats(x, beats));
  if (v && typeof v === "object") {
    const o: any = {};
    for (const k of Object.keys(v)) o[k] = withBeats(v[k], beats);
    if (typeof v.b === "number" && beats && typeof beats[v.b] === "number") o.at = +(beats[v.b] + (v.off || 0)).toFixed(3);
    return o;
  }
  return v;
};

const beatsFor = (id: string): number[] | undefined => {
  const e = (animkeys as any)[id];
  if (!e) return undefined;
  if (!Array.isArray(e.beats)) throw new Error(`animkeys[${id}].beats is not an array: ${JSON.stringify(e.beats)}`);
  return e.beats;
};

export const Root: React.FC = () => (
  <>
    {(motion as Entry[]).map((m) => {
      const C = compFor(m);
      return <Composition key={m.id} id={m.id} component={C} durationInFrames={S(m.dur)} fps={FPS}
        width={W} height={H} defaultProps={withBeats(m.props, beatsFor(m.id))} />;
    })}
    <Composition id="hookcaps" component={GlassCaptions} durationInFrames={S(60)} fps={FPS} width={W} height={H} />
    <Composition id="hookcapsprev" component={GlassCaptions} durationInFrames={S(60)} fps={FPS} width={960} height={540} />
  </>
);
