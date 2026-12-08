// ============================================================================
// NON-FUNCTIONAL - imports `./slidedata`, which does not exist.
//
// These were written for an earlier video whose slide content lived in that
// project's own folder, and project folders are deleted once the 4K is
// uploaded. The data is gone, so this cannot be rendered as-is.
//
// It survives only as a reference for the layout. It is unreachable from
// index.ts, so Remotion never bundles it and nothing breaks - but do not
// import it without first recreating a `slidedata.ts`. Same family as
// lessons 124: content that lived in a project instead of the skill.
// ============================================================================
// The eight slides that were lists of text, rebuilt as the thing the list was
// describing. Standing rule from the presenter: visualization > walls of
// words/text, always. A row that says "rejects it and sends it back" is a
// caption pretending to be a graphic; the graphic is the arrow going back.
//
// Copy is not deleted, it is demoted: the tags become labels ON the visual and
// the sentence becomes the caption under it.
import React from "react";
import {useCurrentFrame, interpolate, Easing, spring, useVideoConfig} from "remotion";
import {C, FONT_HEAD, FONT_BODY, SPRING, SAFE_X} from "./theme";
import {Shell, Count} from "./Slides";
import type {Slide} from "./slidedata";

const PAD = 150;

/** Frame at which element `i` should land. Prefers the beat measured from
 *  the presenter's actual word timings; the stagger is only a fallback for slides whose
 *  elements have no spoken counterpart. */
export const beatAt = (sl: any, i: number, fallback: number) =>
  sl?.beats?.[i] !== undefined ? Math.round(sl.beats[i] * 50) : fallback;

const STAGE = SAFE_X - PAD * 2;      // 2440
const PANEL = 1500 - PAD * 2;        // 1200

// The spring presets are `as const`, so a default parameter infers their
// LITERAL type and every other preset becomes a type error. Widen it.
type Spring2 = {damping: number; mass: number; stiffness: number};
const useIn = (delay: number, preset: Spring2 = SPRING.card) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  return spring({frame: frame - delay, fps, config: preset});
};

/** 0..1 ramp between two frames. */
const ramp = (f: number, a: number, b: number, ease = Easing.out(Easing.cubic)) =>
  interpolate(f, [a, b], [0, 1], {extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: ease});

/** A packet travelling a straight leg. Returns null before it departs so a
 *  stationary dot never sits on the origin looking like a bullet point. */
const Packet: React.FC<{x1: number; y1: number; x2: number; y2: number; t: number}> =
({x1, y1, x2, y2, t}) => {
  if (t <= 0 || t >= 1) return null;
  return (
    <circle cx={x1 + (x2 - x1) * t} cy={y1 + (y2 - y1) * t} r={18} fill={C.accentLit}
            style={{filter: `drop-shadow(0 0 40px ${C.accent})`}} />
  );
};

const Label: React.FC<{x: number; y: number; text: string; sub?: string; on: number; anchor?: any}> =
({x, y, text, sub, on, anchor = "middle"}) => (
  <g opacity={on}>
    <text x={x} y={y} fill={C.paper} fontFamily={FONT_BODY} fontSize={46} fontWeight={800}
          letterSpacing={3} textAnchor={anchor}>{text}</text>
    {sub ? <text x={x} y={y + 52} fill={C.mute} fontFamily={FONT_BODY} fontSize={34}
                 textAnchor={anchor}>{sub}</text> : null}
  </g>
);

// ---------------------------------------------------------------------------

/** Agent Reach. The three routes that were X'd out on the previous slide come
 *  back: each path redraws, the block clears, and traffic actually flows down
 *  it. Same geometry as `Blocked` on purpose - this is the answer to that shot. */
const Reconnect: React.FC<{s: Slide}> = ({s}) => {
  const f = useCurrentFrame();
  const routes = s.data.routes;
  return (
    <Shell s={s} captionAt={40 + routes.length * 10}>
      <svg width={STAGE} height={739} viewBox="100 10 1850 560" preserveAspectRatio="xMidYMid meet">
        {routes.map((r: any, i: number) => {
          const y = 90 + i * 190;
          const clear = ramp(f, beatAt(s, i, 10 + i * 9) - 12, beatAt(s, i, 10 + i * 9) + 4);          // the X shrinking away
          const draw = ramp(f, beatAt(s, i, 22 + i * 9), beatAt(s, i, 22 + i * 9) + 24);           // the path relighting
          const flow = (f - (44 + i * 9)) / 46;                   // traffic down it
          return (
            <g key={r.name}>
              <path d={`M230 300 C 470 300, 580 ${y}, 1180 ${y}`} stroke="rgba(250,250,250,.12)"
                    strokeWidth={5} fill="none" />
              <path d={`M230 300 C 470 300, 580 ${y}, 1180 ${y}`} stroke={C.accentLit} strokeWidth={6}
                    fill="none" pathLength={1} strokeDasharray={1} strokeDashoffset={1 - draw}
                    style={{filter: `drop-shadow(0 0 26px ${C.accent})`}} />
              {/* the block clearing, not appearing */}
              <g transform={`translate(700 ${(300 + y) / 2}) scale(${1 - clear})`} opacity={1 - clear}>
                <path d="M-30 -30 L30 30 M30 -30 L-30 30" stroke="rgba(250,250,250,.5)"
                      strokeWidth={10} strokeLinecap="round" />
              </g>
              {flow > 0 && flow < 1 ? (
                <circle cx={230 + (1180 - 230) * flow} cy={300 + (y - 300) * Math.min(1, flow * 1.6)}
                        r={16} fill={C.paper} style={{filter: `drop-shadow(0 0 34px ${C.accent})`}} />
              ) : null}
              <Label x={1250} y={y + 14} text={r.name} sub={r.why} on={draw} anchor="start" />
            </g>
          );
        })}
        <circle cx={230} cy={300} r={54} fill="none" stroke={C.accentLit} strokeWidth={7} />
        <circle cx={230} cy={300} r={20} fill={C.accentLit} />
        <text x={230} y={400} fill={C.mute} fontFamily={FONT_BODY} fontSize={38} textAnchor="middle">
          {s.data.label}
        </text>
      </svg>
    </Shell>
  );
};

/** Composio. One packet, three tools, in order. The handoff IS the slide, so
 *  nothing is stated: the node fires when the packet lands on it. */
const Chain: React.FC<{s: Slide}> = ({s}) => {
  const f = useCurrentFrame();
  const nodes = s.data.nodes;
  const y = 210;
  const gap = STAGE / nodes.length;
  const xs = nodes.map((_: any, i: number) => gap * (i + 0.5));
  return (
    <Shell s={s} captionAt={44 + nodes.length * 16}>
      <svg width={STAGE} height={430} viewBox="200 80 2040 360" preserveAspectRatio="xMidYMid meet">
        {xs.slice(0, -1).map((x: number, i: number) => {
          const leg = ramp(f, beatAt(s, i, 26 + i * 16) - 14, beatAt(s, i + 1, 42 + i * 16), Easing.inOut(Easing.cubic));
          return (
            <g key={i}>
              <line x1={x + 150} y1={y} x2={xs[i + 1] - 150} y2={y}
                    stroke="rgba(255,255,255,.10)" strokeWidth={5} />
              <line x1={x + 150} y1={y} x2={x + 150 + (xs[i + 1] - x - 300) * leg} y2={y}
                    stroke={C.accentLit} strokeWidth={6} />
              <Packet x1={x + 150} y1={y} x2={xs[i + 1] - 150} y2={y} t={leg} />
            </g>
          );
        })}
        {nodes.map((n: any, i: number) => {
          // each tool lights on the frame the presenter NAMES it, not on its turn in a queue
          const bt = beatAt(s, i, i === 0 ? 12 : 38 + (i - 1) * 16);
          const land = ramp(f, bt, bt + 12);
          const pop = 1 + Math.max(0, 1 - Math.abs(f - (i === 0 ? 22 : 46 + (i - 1) * 16)) / 8) * 0.10;
          return (
            <g key={n.tag}>
              <rect x={xs[i] - 150} y={y - 110} width={300} height={220} rx={0}
                    fill={land > 0.5 ? `${C.accentDeep}88` : "rgba(255,255,255,.04)"}
                    stroke={land > 0.5 ? C.accent : "rgba(255,255,255,.10)"} strokeWidth={3}
                    transform={`translate(${xs[i]} ${y}) scale(${pop}) translate(${-xs[i]} ${-y})`} />
              <text x={xs[i]} y={y + 16} fill={land > 0.5 ? C.paper : C.mute} fontFamily={FONT_HEAD}
                    fontWeight={900} fontSize={64} textAnchor="middle">{n.tag}</text>
              <text x={xs[i]} y={y + 190} fill={C.mute} fontFamily={FONT_BODY} fontSize={34}
                    textAnchor="middle" opacity={land}>{n.body}</text>
            </g>
          );
        })}
      </svg>
    </Shell>
  );
};

/** Marketing Skills. The audit happens ON a landing page, not in a list beside
 *  one: a wireframe assembles, then each fault is ringed where it actually is. */
const Wireframe: React.FC<{s: Slide}> = ({s}) => {
  const f = useCurrentFrame();
  const build = ramp(f, 8, 34);
  const faults = s.data.faults;
  const PW = 1180, PX = 60, PY = 20;
  return (
    <Shell s={s} captionAt={54 + faults.length * 14}>
      <svg width={STAGE} height={869} viewBox="20 0 2020 720" preserveAspectRatio="xMidYMid meet">
        {/* the page */}
        <rect x={PX} y={PY} width={PW} height={700} fill="rgba(255,255,255,.03)"
              stroke="rgba(255,255,255,.10)" strokeWidth={3} />
        <rect x={PX + 60} y={PY + 70} width={(PW - 120) * build} height={54} fill="rgba(250,250,250,.22)" />
        <rect x={PX + 60} y={PY + 150} width={(PW - 320) * build} height={26} fill="rgba(250,250,250,.10)" />
        {[0, 1, 2, 3, 4, 5, 6].map((i) => (
          <rect key={i} x={PX + 60} y={PY + 250 + i * 46} width={(PW - 300) * build} height={30}
                fill="rgba(250,250,250,.07)" />
        ))}
        {[0, 1, 2, 3, 4].map((i) => (
          <rect key={`l${i}`} x={PX + 60 + i * 200} y={PY + 600} width={160 * build} height={56}
                fill="rgba(250,250,250,.06)" />
        ))}

        {faults.map((ft: any, i: number) => {
          const on = ramp(f, beatAt(s, i, 42 + i * 14), beatAt(s, i, 42 + i * 14) + 16, Easing.out(Easing.back(1.6)));
          const yy = PY + ft.y;
          return (
            <g key={i} opacity={on}>
              <rect x={PX + 40} y={yy - 18} width={PW - 60} height={ft.h}
                    fill="none" stroke={C.accentLit} strokeWidth={5}
                    style={{filter: `drop-shadow(0 0 30px ${C.accent})`}} />
              <line x1={PX + PW - 20} y1={yy + ft.h / 2 - 18} x2={PX + PW + 120}
                    y2={yy + ft.h / 2 - 18} stroke={C.accentLit} strokeWidth={4} />
              <text x={PX + PW + 145} y={yy + ft.h / 2 - 4} fill={C.paper} fontFamily={FONT_BODY}
                    fontSize={44} fontWeight={800}>{ft.tag}</text>
              <text x={PX + PW + 145} y={yy + ft.h / 2 + 52} fill={C.mute} fontFamily={FONT_BODY}
                    fontSize={34}>{ft.note}</text>
            </g>
          );
        })}
      </svg>
    </Shell>
  );
};

/** OpenMontage. A cost estimate itemising line by line, totalling, and then
 *  stopping dead at an approval gate. The stop is the point of the segment. */
const Ledger: React.FC<{s: Slide}> = ({s}) => {
  const f = useCurrentFrame();
  const items = s.data.items;
  const total = items.reduce((a: number, b: any) => a + b.cost, 0);
  const gate = ramp(f, 30 + items.length * 11, 46 + items.length * 11, Easing.out(Easing.back(1.4)));
  return (
    <Shell s={s} captionAt={56 + items.length * 11}>
      <div style={{width: STAGE}}>
        {items.map((it: any, i: number) => {
          const on = useIn(beatAt(s, i, 10 + i * 11));
          return (
            <div key={it.name} style={{
              display: "flex", justifyContent: "space-between", alignItems: "baseline",
              padding: "22px 0", borderBottom: "2px solid rgba(255,255,255,.08)",
              opacity: on, transform: `translateX(${(1 - on) * -30}px)`,
            }}>
              <span style={{fontFamily: FONT_BODY, fontSize: 44, color: C.paper, fontWeight: 600}}>{it.name}</span>
              <span style={{fontFamily: FONT_HEAD, fontSize: 48, color: C.mute, fontWeight: 900}}>
                $<Count to={it.cost} delay={14 + i * 11} dur={18} />
              </span>
            </div>
          );
        })}
        <div style={{display: "flex", justifyContent: "space-between", alignItems: "baseline",
                     padding: "28px 0", opacity: ramp(f, 18 + items.length * 11, 32 + items.length * 11)}}>
          <span style={{fontFamily: FONT_BODY, fontSize: 40, letterSpacing: 8, color: C.mute,
                        textTransform: "uppercase", fontWeight: 700}}>Estimate</span>
          <span style={{fontFamily: FONT_HEAD, fontSize: 92, color: C.accentLit, fontWeight: 900,
                        textShadow: `0 0 70px ${C.accent}88`}}>
            $<Count to={total} delay={20 + items.length * 11} dur={22} />
          </span>
        </div>
        {/* the gate: nothing renders past this line until it is approved */}
        <div style={{marginTop: 24, height: 10, background: C.accentLit, transformOrigin: "left",
                     transform: `scaleX(${gate})`, boxShadow: `0 0 50px ${C.accent}`}} />
        <div style={{marginTop: 26, fontFamily: FONT_BODY, fontSize: 46, fontWeight: 800,
                     letterSpacing: 6, textTransform: "uppercase", color: C.paper, opacity: gate}}>
          {s.data.gate}
        </div>
      </div>
    </Shell>
  );
};

/** Oh My Claude Code. The task runs the pipeline, the verifier REJECTS it, and
 *  it travels back. A row of text saying "sends it back" shows nothing; the
 *  return trip is the whole idea. */
const RejectLoop: React.FC<{s: Slide}> = ({s}) => {
  const f = useCurrentFrame();
  const stages = s.data.stages;
  const y = 190;
  const gap = STAGE / stages.length;
  const xs = stages.map((_: any, i: number) => gap * (i + 0.5));
  const fwd = ramp(f, 16, 74, Easing.inOut(Easing.cubic));
  const rejectAt = 78;
  const back = ramp(f, rejectAt, rejectAt + 40, Easing.inOut(Easing.cubic));
  const shake = Math.max(0, 1 - Math.abs(f - rejectAt) / 10) * 16;
  const px = fwd < 1 ? xs[0] + (xs[xs.length - 1] - xs[0]) * fwd : null;
  return (
    <Shell s={s} captionAt={rejectAt + 44}>
      <svg width={STAGE} height={574} viewBox="200 60 2040 480" preserveAspectRatio="xMidYMid meet">
        <line x1={xs[0]} y1={y} x2={xs[xs.length - 1]} y2={y} stroke="rgba(255,255,255,.10)" strokeWidth={5} />
        <line x1={xs[0]} y1={y} x2={xs[0] + (xs[xs.length - 1] - xs[0]) * fwd} y2={y}
              stroke={C.accentLit} strokeWidth={6} />
        {px !== null ? <circle cx={px} cy={y} r={18} fill={C.paper}
                               style={{filter: `drop-shadow(0 0 36px ${C.accent})`}} /> : null}

        {/* the rejection: back along a lower arc, all the way to the start */}
        {back > 0 ? (
          <>
            <path d={`M${xs[xs.length - 1]} ${y + 60} Q ${STAGE / 2} ${y + 320}, ${xs[0]} ${y + 60}`}
                  stroke={C.accent} strokeWidth={6} fill="none" strokeDasharray={1} pathLength={1}
                  strokeDashoffset={1 - back} />
            <text x={STAGE / 2} y={y + 300} fill={C.accentLit} fontFamily={FONT_BODY} fontSize={48}
                  fontWeight={800} letterSpacing={6} textAnchor="middle" opacity={back}>
              {s.data.rejectLabel}
            </text>
          </>
        ) : null}

        {stages.map((st: any, i: number) => {
          const reached = fwd > (i / (stages.length - 1)) - 0.02;
          const last = i === stages.length - 1;
          const dx = last ? Math.sin(f * 1.7) * shake : 0;
          return (
            <g key={st.tag} transform={`translate(${dx} 0)`}>
              <rect x={xs[i] - 170} y={y - 96} width={340} height={192}
                    fill={reached ? (last ? `${C.accent}55` : `${C.accentDeep}77`) : "rgba(255,255,255,.04)"}
                    stroke={reached ? C.accent : "rgba(255,255,255,.10)"} strokeWidth={3} />
              <text x={xs[i]} y={y - 10} fill={reached ? C.paper : C.mute} fontFamily={FONT_HEAD}
                    fontWeight={900} fontSize={54} textAnchor="middle">{st.tag}</text>
              <text x={xs[i]} y={y + 52} fill={C.mute} fontFamily={FONT_BODY} fontSize={32}
                    textAnchor="middle">{st.body}</text>
            </g>
          );
        })}
      </svg>
    </Shell>
  );
};

/** Superpowers. Fourteen skills in a fixed order - so show the order as a run
 *  of gates that each have to clear before the next opens. */
const Pipeline: React.FC<{s: Slide}> = ({s}) => {
  const f = useCurrentFrame();
  const steps = s.data.steps;
  const w = STAGE / steps.length;
  return (
    <Shell s={s} captionAt={34 + steps.length * 10}>
      <div style={{width: STAGE}}>
        <div style={{display: "flex", alignItems: "flex-end", height: 300, gap: 8}}>
          {steps.map((st: any, i: number) => {
            const on = ramp(f, 12 + i * 10, 28 + i * 10);
            const gateOpen = ramp(f, 20 + i * 10, 30 + i * 10);
            return (
              <div key={st.n} style={{flex: 1, position: "relative"}}>
                <div style={{
                  height: 180 * on, background: st.gate ? C.accent : `rgba(255,61,51,${0.22 + (i / steps.length) * 0.5})`,
                  boxShadow: st.gate ? `0 0 60px ${C.accent}` : undefined,
                }} />
                {st.gate ? (
                  <div style={{position: "absolute", left: "50%", top: -70, transform: "translateX(-50%)",
                               width: 6, height: 60 * (1 - gateOpen), background: C.paper}} />
                ) : null}
                <div style={{marginTop: 18, fontFamily: FONT_BODY, fontSize: 30, fontWeight: 800,
                             letterSpacing: 2, color: st.gate ? C.accentLit : C.mute, textAlign: "center",
                             opacity: on}}>{st.n}</div>
              </div>
            );
          })}
        </div>
        <div style={{marginTop: 40, display: "flex", gap: 30}}>
          {s.data.phases.map((p: any, i: number) => {
            const on = useIn(30 + i * 12);
            return (
              <div key={p.tag} style={{flex: 1, opacity: on, transform: `translateY(${(1 - on) * 26}px)`}}>
                <div style={{fontFamily: FONT_BODY, fontSize: 34, letterSpacing: 5, fontWeight: 800,
                             color: C.accentLit, textTransform: "uppercase", marginBottom: 12}}>{p.tag}</div>
                <div style={{fontFamily: FONT_BODY, fontSize: 36, color: C.paper, lineHeight: 1.3}}>{p.body}</div>
              </div>
            );
          })}
        </div>
      </div>
    </Shell>
  );
};

/** Mission Control. It is a dashboard, so it is a dashboard: tiles populating
 *  with live-looking values rather than three rows describing tiles. */
const Dashboard: React.FC<{s: Slide}> = ({s}) => {
  const f = useCurrentFrame();
  const tiles = s.data.tiles;
  const W = s.mode === "panel" ? PANEL : STAGE;
  return (
    <Shell s={s} captionAt={30 + tiles.length * 10}>
      <div style={{width: W, display: "grid", gridTemplateColumns: "1fr 1fr", gap: 22}}>
        {tiles.map((t: any, i: number) => {
          const on = useIn(10 + i * 9);
          return (
            <div key={t.tag} style={{
              padding: "30px 30px", background: t.lit ? `${C.accentDeep}4a` : "rgba(255,255,255,.04)",
              border: `2px solid ${t.lit ? C.accent : "rgba(255,255,255,.09)"}`,
              opacity: on, transform: `translateY(${(1 - on) * 30}px)`,
            }}>
              <div style={{fontFamily: FONT_BODY, fontSize: 30, letterSpacing: 6, fontWeight: 700,
                           textTransform: "uppercase", color: C.mute, marginBottom: 14}}>{t.tag}</div>
              <div style={{fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 84,
                           color: t.lit ? C.accentLit : C.paper}}>
                {t.prefix ?? ""}<Count to={t.value} delay={16 + i * 9} dur={26} />{t.suffix ?? ""}
              </div>
              {/* a live-looking sparkline, deterministic per tile */}
              <svg width="100%" height={70} style={{marginTop: 12}}>
                <polyline fill="none" stroke={t.lit ? C.accentLit : "rgba(250,250,250,.30)"} strokeWidth={4}
                  points={Array.from({length: 24}).map((_, k) => {
                    const v = 35 + Math.sin((k + i * 3) * 0.7) * 18 + Math.sin((k + f / 6) * 0.3) * 8;
                    return `${(k / 23) * 100}%,${v}`;
                  }).join(" ")} />
              </svg>
            </div>
          );
        })}
      </div>
    </Shell>
  );
};

/** Nova. A brief assembling itself - lines of research landing into a document,
 *  which is what she actually does, rather than three rows saying so. */
const Brief: React.FC<{s: Slide}> = ({s}) => {
  const f = useCurrentFrame();
  const lines = s.data.lines;
  const W = s.mode === "panel" ? PANEL : STAGE;
  return (
    <Shell s={s} captionAt={26 + lines.length * 8}>
      <div style={{width: W, position: "relative"}}>
        <div style={{border: "2px solid rgba(255,255,255,.10)", background: "rgba(255,255,255,.03)",
                     padding: "40px 44px", minHeight: 480}}>
          {lines.map((l: any, i: number) => {
            const on = ramp(f, 10 + i * 8, 22 + i * 8);
            const isHead = l.head;
            return (
              <div key={i} style={{
                marginBottom: isHead ? 26 : 16,
                opacity: on, transform: `translateY(${(1 - on) * 16}px)`,
              }}>
                {isHead ? (
                  <div style={{fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 56, color: C.paper}}>{l.text}</div>
                ) : (
                  <div style={{display: "flex", alignItems: "center", gap: 18}}>
                    <div style={{width: 12, height: 12, background: l.lit ? C.accentLit : "rgba(250,250,250,.3)"}} />
                    <div style={{height: 20, width: `${l.w}%`,
                                 background: l.lit ? `${C.accent}aa` : "rgba(250,250,250,.13)",
                                 transformOrigin: "left", transform: `scaleX(${on})`}} />
                  </div>
                )}
              </div>
            );
          })}
        </div>
        <div style={{position: "absolute", right: -10, bottom: -30,
                     fontFamily: FONT_BODY, fontSize: 40, fontWeight: 800, letterSpacing: 5,
                     color: C.accentLit, opacity: ramp(f, 20 + lines.length * 8, 34 + lines.length * 8)}}>
          {s.data.stamp}
        </div>
      </div>
    </Shell>
  );
};

/** A spoken list. Each item lands on the word the presenter says, and the newest burns
 *  brightest so the eye tracks down the list with the presenter's voice. No item exists
 *  before the presenter names it - a pre-drawn list tells the viewer the ending. */
const BulletRun: React.FC<{s: Slide}> = ({s}) => {
  const f = useCurrentFrame();
  const items = s.data.items;
  const W = s.mode === "panel" ? PANEL : STAGE;
  return (
    <Shell s={s} captionAt={999}>
      <div style={{width: W}}>
        {items.map((it: string, i: number) => {
          const at = beatAt(s, i, 12 + i * 14);
          const on = ramp(f, at, at + 9, Easing.out(Easing.back(1.5)));
          const fresh = Math.max(0, 1 - Math.abs(f - (at + 6)) / 24);
          return (
            <div key={it} style={{
              display: "flex", alignItems: "center", gap: 30, marginBottom: 26,
              opacity: on, transform: `translateX(${(1 - on) * -40}px)`,
            }}>
              <div style={{width: 20, height: 20, background: C.accentLit,
                           boxShadow: `0 0 ${20 + fresh * 60}px ${C.accent}`,
                           transform: `scale(${1 + fresh * 0.5})`}} />
              <div style={{fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 78,
                           color: fresh > 0.15 ? C.paper : "rgba(250,250,250,.62)",
                           textShadow: fresh > 0.15 ? `0 0 ${50 * fresh}px ${C.accent}88` : undefined}}>
                {it}
              </div>
            </div>
          );
        })}
      </div>
    </Shell>
  );
};

/** What the presenter describes at "you paste in a video you like": the file lands, a
 *  transcript streams out of it, then each analysis the presenter names lights in turn.
 *  The process is shown happening rather than listed. */
const Ingest: React.FC<{s: Slide}> = ({s}) => {
  const f = useCurrentFrame();
  const tags = s.data.tags;
  const B: number[] = (s as any).beats ?? [];
  const at = (i: number, fb: number) => (B[i] !== undefined ? B[i] * 50 : fb);

  const drop = ramp(f, at(0, 8), at(0, 8) + 16, Easing.out(Easing.back(1.4)));
  const scan = ramp(f, at(1, 40) - 20, at(1, 40) + 10);      // transcript streaming
  return (
    <Shell s={s} captionAt={999}>
      <svg width={STAGE} height={640} viewBox="0 0 2440 640">
        {/* the video, arriving */}
        <g opacity={drop} transform={`translate(0 ${(1 - drop) * -70})`}>
          <rect x={60} y={90} width={620} height={350} fill="rgba(255,255,255,.05)"
                stroke={C.accentLit} strokeWidth={4} />
          <path d="M320 210 L440 265 L320 320 Z" fill={C.accentLit}
                style={{filter: `drop-shadow(0 0 30px ${C.accent})`}} />
        </g>
        {/* the transcript, streaming out of it */}
        {Array.from({length: 14}).map((_, i) => {
          const t = ramp(f, at(1, 40) - 18 + i * 1.5, at(1, 40) - 6 + i * 1.5);
          return <rect key={i} x={780} y={110 + i * 24} width={520 * t} height={9}
                       fill={`rgba(250,250,250,${0.14 + t * 0.3})`} />;
        })}
        <line x1={700} y1={265} x2={760} y2={265} stroke={C.accentLit} strokeWidth={4} opacity={scan} />

        {/* each analysis lights as the presenter names it */}
        {tags.map((tg: string, i: number) => {
          const a = at(i + 2, 70 + i * 14);
          const on = ramp(f, a, a + 9, Easing.out(Easing.back(1.5)));
          const fresh = Math.max(0, 1 - Math.abs(f - (a + 5)) / 20);
          const y = 120 + i * 118;
          return (
            <g key={tg} opacity={on} transform={`translate(${(1 - on) * 40} 0)`}>
              <rect x={1420} y={y} width={940} height={92}
                    fill={fresh > 0.1 ? `${C.accent}44` : "rgba(255,255,255,.045)"}
                    stroke={fresh > 0.1 ? C.accentLit : "rgba(255,255,255,.10)"} strokeWidth={3}
                    style={fresh > 0.1 ? {filter: `drop-shadow(0 0 ${34 * fresh}px ${C.accent})`} : undefined} />
              <text x={1460} y={y + 60} fill={fresh > 0.1 ? C.paper : "rgba(250,250,250,.6)"}
                    fontFamily={FONT_HEAD} fontWeight={900} fontSize={54}>{tg}</text>
            </g>
          );
        })}
      </svg>
    </Shell>
  );
};

/** The four things the presenter actually describes: one task SPLITS into sub-tasks,
 *  specialists attach to each, they run together, then in stages, and a
 *  verifier passes over the lot. The previous animation here was a linear
 *  pipeline, which showed none of that. */
const Decompose: React.FC<{s: Slide}> = ({s}) => {
  const f = useCurrentFrame();
  const N = 4;
  const B: number[] = (s as any).beats ?? [];
  const at = (i: number, fb: number) => (B[i] !== undefined ? B[i] * 50 : fb);
  const split = ramp(f, at(0, 10), at(0, 10) + 22, Easing.out(Easing.cubic));
  const names = s.data.specialists;

  return (
    <Shell s={s} captionAt={999}>
      <svg width={STAGE} height={640} viewBox="0 0 2440 640">
        {/* the one task, which becomes four */}
        <rect x={90} y={270 - 50 * (1 - split)} width={300} height={100 + 100 * (1 - split)}
              fill={`${C.accentDeep}${split > 0.5 ? "55" : "aa"}`} stroke={C.accent} strokeWidth={3}
              opacity={1 - split * 0.55} />
        <text x={240} y={330} fill={C.paper} fontFamily={FONT_BODY} fontSize={40}
              fontWeight={800} textAnchor="middle" opacity={1 - split}>one task</text>

        {Array.from({length: N}).map((_, i) => {
          const y = 70 + i * 145;
          const asg = ramp(f, at(1, 60) + i * 4, at(1, 60) + 14 + i * 4, Easing.out(Easing.back(1.4)));
          // parallel: all four fill at once. staged: they fill one after another.
          const par = ramp(f, at(2, 120), at(2, 120) + 26);
          const stg = ramp(f, at(3, 160) + i * 9, at(3, 160) + 22 + i * 9);
          const fill = Math.max(par, stg);
          const ver = ramp(f, at(4, 210) + i * 5, at(4, 210) + 16 + i * 5);
          return (
            <g key={i} opacity={split}>
              {/* the branch out of the task */}
              <path d={`M400 320 C 520 320, 560 ${y + 50}, 700 ${y + 50}`}
                    stroke={`rgba(255,61,51,${0.25 + split * 0.45})`} strokeWidth={4} fill="none"
                    pathLength={1} strokeDasharray={1} strokeDashoffset={1 - split} />
              <rect x={700} y={y} width={1100} height={100}
                    fill="rgba(255,255,255,.045)" stroke="rgba(255,255,255,.12)" strokeWidth={3} />
              {/* work filling the bar */}
              <rect x={700} y={y} width={1100 * fill} height={100} fill={`${C.accent}66`} />
              <text x={740} y={y + 62} fill={C.paper} fontFamily={FONT_BODY} fontSize={42}
                    fontWeight={800} opacity={asg}>{names[i]}</text>
              {/* the verifier's mark */}
              <g opacity={ver} transform={`translate(1870 ${y + 50})`}>
                <circle r={38} fill="none" stroke={C.accentLit} strokeWidth={5}
                        style={{filter: `drop-shadow(0 0 24px ${C.accent})`}} />
                <path d="M-16 2 L-4 16 L18 -14" stroke={C.accentLit} strokeWidth={7}
                      fill="none" strokeLinecap="round" />
              </g>
            </g>
          );
        })}
      </svg>
    </Shell>
  );
};

export const VISUAL: Record<string, React.FC<{s: Slide}>> = {
  Reconnect, Chain, Wireframe, Ledger, RejectLoop, Pipeline, Dashboard, Brief, BulletRun, Ingest, Decompose,
};
