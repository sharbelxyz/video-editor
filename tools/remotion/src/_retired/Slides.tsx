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
// Slide archetypes. These know SHAPES, never content - every title, number and
// row comes from slides.ts (lessons 19). Sixteen renderers cover 34 slides, so
// a motion fix lands everywhere at once instead of being retuned per slide.
//
// Everything is computed per frame from `useCurrentFrame`. No CSS animations
// anywhere: they are not reproducible frame by frame, and a frame-stepped
// render would sample them at whatever the wall clock happened to be.
import React from "react";
import {AbsoluteFill, useCurrentFrame, spring, interpolate, Easing, useVideoConfig} from "remotion";
import {C, FONT_HEAD, FONT_BODY, SPRING, SAFE_X, STAGE_CX, FPS} from "./theme";
import type {Slide} from "./slidedata";

const PAD = 190;   // breathing room from the frame edge

/** Frame at which element `i` should land. Prefers the beat measured from
 *  the presenter's actual word timings; the stagger is only a fallback for slides whose
 *  elements have no spoken counterpart. */
export const beatAt = (sl: any, i: number, fallback: number) =>
  sl?.beats?.[i] !== undefined ? Math.round(sl.beats[i] * 50) : fallback;


// ---------------------------------------------------------------------------
// shared motion

// The spring presets are `as const`, so a default parameter infers their
// LITERAL type and every other preset becomes a type error. Widen it.
type Spring = {damping: number; mass: number; stiffness: number};
const useIn = (delay: number, preset: Spring = SPRING.card) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  return spring({frame: frame - delay, fps, config: preset});
};

/** Rise + fade. The workhorse entrance: never a plain opacity fade, which reads
 *  as a dissolve rather than an arrival. */
export const Rise: React.FC<{d: number; y?: number; children: React.ReactNode; style?: React.CSSProperties}> =
({d, y = 46, children, style}) => {
  const s = useIn(d);
  return (
    <div style={{...style, opacity: s, transform: `translateY(${(1 - s) * y}px)`}}>{children}</div>
  );
};

/** A number that counts to its value and STOPS moving well before the slide
 *  ends. A counter still ticking under the next sentence pulls the eye off the
 *  presenter. */
export const Count: React.FC<{to: number; delay: number; dur?: number; suffix?: string}> =
({to, delay, dur = 34, suffix = ""}) => {
  const frame = useCurrentFrame();
  const t = interpolate(frame - delay, [0, dur], [0, 1], {
    extrapolateLeft: "clamp", extrapolateRight: "clamp",
    easing: Easing.bezier(0.16, 1, 0.3, 1),
  });
  return <>{Math.round(to * t).toLocaleString()}{suffix}</>;
};

// ---------------------------------------------------------------------------
// chrome

export const Bg: React.FC = () => {
  const frame = useCurrentFrame();
  // NEVER a plain black field. The old version put two small gradients in the
  // top-left corner and left the rest of a 3840-wide frame flat #0E0E10, which
  // reads as "no background" rather than as the brand. This carries red across
  // the WHOLE frame: three large drifting blobs, the diagonal hatch motif from
  // the channel art, and a vignette to keep the centre readable.
  const d = frame / 110;
  const bx = Math.sin(d) * 3, by = Math.cos(d * 0.8) * 2.5;
  return (
    <AbsoluteFill style={{background: C.ink}}>
      <AbsoluteFill style={{
        background: `
          radial-gradient(85% 70% at ${16 + bx}% ${10 + by}%, ${C.accent}5c 0%, transparent 64%),
          radial-gradient(70% 62% at ${88 - bx}% ${28 + by}%, ${C.accentDeep}72 0%, transparent 66%),
          radial-gradient(95% 80% at ${52 + bx * 1.4}% ${104 - by}%, ${C.accentHatch}66 0%, transparent 70%)`,
      }} />
      {/* the diagonal hatch off the channel banner, barely there */}
      <AbsoluteFill style={{
        backgroundImage: `repeating-linear-gradient(58deg,
          ${C.accent}18 0px, ${C.accent}18 3px, transparent 3px, transparent 46px)`,
        opacity: 0.55,
      }} />
      {/* vignette: keeps the type crisp and stops the corners glowing evenly */}
      <AbsoluteFill style={{
        background: `radial-gradient(120% 100% at 50% 50%, transparent 52%, ${C.ink}88 100%)`,
      }} />
    </AbsoluteFill>
  );
};

const Kicker: React.FC<{children: React.ReactNode}> = ({children}) => {
  const s = useIn(0);
  return (
    <div style={{
      fontFamily: FONT_BODY, fontSize: 48, letterSpacing: 10, textTransform: "uppercase",
      color: C.accentLit, opacity: s, transform: `translateY(${(1 - s) * 18}px)`, marginBottom: 26,
      fontWeight: 700,
    }}>{children}</div>
  );
};

const Title: React.FC<{text: string; size?: number}> = ({text, size = 116}) => {
  const lines = text.split("|");
  return (
    <div style={{marginBottom: 64}}>
      {lines.map((l, i) => {
        const s = useIn(4 + i * 5);
        return (
          <div key={i} style={{
            fontFamily: FONT_HEAD, fontWeight: 900, fontSize: size, lineHeight: 1.06,
            color: i === 1 && lines.length > 1 ? C.accentLit : C.paper,
            letterSpacing: -1.5, opacity: s, transform: `translateY(${(1 - s) * 34}px)`,
          }}>{l}</div>
        );
      })}
    </div>
  );
};

const Caption: React.FC<{children: React.ReactNode; delay: number}> = ({children, delay}) => (
  <Rise d={delay} y={22} style={{
    fontFamily: FONT_BODY, fontSize: 54, color: C.mute, marginTop: 60, maxWidth: 1700, lineHeight: 1.45,
  }}>{children}</Rise>
);

/** The stage every slide draws into. `full` keeps content clear of the camera
 *  bubble; `panel` is a narrower column so the presenter stays full frame. */
export const Shell: React.FC<{s: Slide; children: React.ReactNode; captionAt?: number}> =
({s, children, captionAt = 40}) => {
  const panel = s.mode === "panel";
  const left = PAD;
  const width = (panel ? 1500 : SAFE_X) - PAD * 2;
  return (
    <AbsoluteFill>
      {panel ? <PanelBack /> : <Bg />}
      <div style={{position: "absolute", left, top: 0, width, height: "100%",
                   display: "flex", flexDirection: "column", justifyContent: "center"}}>
        {(s as any).bare ? null : s.kicker ? <Kicker>{s.kicker}</Kicker> : null}
        {(s as any).bare ? null : s.title ? <Title text={s.title} size={panel ? 92 : 116} /> : null}
        {children}
        {s.caption ? <Caption delay={captionAt}>{s.caption}</Caption> : null}
      </div>
    </AbsoluteFill>
  );
};

/** Panel mode sits over live footage, so it needs its own plate. The falloff is
 *  carried in a mask-image, not a background gradient - backdrop-filter against
 *  a gradient leaves a hard-edged blur rectangle (lessons 49). */
const PanelBack: React.FC = () => {
  const s = useIn(0, SPRING.camera);
  return (
    <div style={{
      position: "absolute", left: 0, top: 0, width: 1720, height: "100%",
      background: `linear-gradient(100deg, ${C.ink}fc 0%, ${C.ink}f2 62%, ${C.ink}00 100%)`,
      WebkitMaskImage: "linear-gradient(to right, black 0%, black 68%, transparent 100%)",
      backdropFilter: "blur(28px)",
      transform: `translateX(${(1 - s) * -420}px)`, opacity: s,
    }} />
  );
};

// ---------------------------------------------------------------------------
// archetypes

const TitleChips: React.FC<{s: Slide}> = ({s}) => {
  const {chips, lit = [], wide} = s.data;
  return (
    <Shell s={s} captionAt={30 + chips.length * 2}>
      <div style={{display: "flex", gap: wide ? 26 : 18, flexWrap: "wrap"}}>
        {chips.map((c: string, i: number) => {
          const on = lit.includes(i);
          const sp = useIn(14 + i * 3, SPRING.pin);
          return (
            <div key={c} style={{
              fontFamily: FONT_BODY, fontWeight: 800, fontSize: wide ? 42 : 34,
              letterSpacing: wide ? 1 : 5,
              padding: wide ? "34px 52px" : "26px 34px",
              color: on ? C.paper : C.mute,
              background: on ? C.accentDeep : "rgba(255,255,255,.035)",
              border: `2px solid ${on ? C.accent : "rgba(255,255,255,.10)"}`,
              opacity: sp, transform: `translateY(${(1 - sp) * 30}px) scale(${0.94 + sp * 0.06})`,
            }}>{c}</div>
          );
        })}
      </div>
    </Shell>
  );
};

const ThreeCol: React.FC<{s: Slide}> = ({s}) => (
  <Shell s={s} captionAt={52}>
    <div style={{display: "flex", gap: 30}}>
      {s.data.cols.map((c: any, i: number) => {
        const sp = useIn(beatAt(s, i, 16 + i * 7));
        return (
          <div key={i} style={{
            flex: 1, padding: "46px 40px",
            background: c.lit ? `${C.accentDeep}55` : "rgba(255,255,255,.035)",
            border: `2px solid ${c.lit ? C.accent : "rgba(255,255,255,.09)"}`,
            opacity: sp, transform: `translateY(${(1 - sp) * 42}px)`,
          }}>
            <div style={{fontFamily: FONT_BODY, fontSize: 37, letterSpacing: 6, color: c.lit ? C.accentLit : C.mute,
                         textTransform: "uppercase", fontWeight: 700, marginBottom: 20}}>{c.tag}</div>
            <div style={{fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 74, color: C.paper, marginBottom: 16}}>{c.head}</div>
            <div style={{fontFamily: FONT_BODY, fontSize: 43, color: C.mute, lineHeight: 1.4}}>{c.body}</div>
          </div>
        );
      })}
    </div>
  </Shell>
);

/** The big before/after. Six slides use this, so its timing is the video's
 *  rhythm: left lands, arrow draws, right counts up. */
const BigDelta: React.FC<{s: Slide}> = ({s}) => {
  const d = s.data;
  const frame = useCurrentFrame();
  // The saving is the point of the slide, so each number arrives on the word
  // that introduces it and pulses there. Guiding the eye beats stating a figure
  // and hoping it is read.
  const B: number[] = (s as any).beats ?? [];
  const fromAt = B[0] !== undefined ? B[0] * FPS : 14;
  const toAt   = B[1] !== undefined ? B[1] * FPS : 30;
  const pulse = (at: number) => Math.max(0, 1 - Math.abs(frame - at) / 14);
  const pFrom = pulse(fromAt + 6), pTo = pulse(toAt + 6);
  const arrow = useIn(Math.max(10, toAt - 14), SPRING.camera);
  const rightIn = useIn(Math.max(12, toAt - 10));
  return (
    <Shell s={s} captionAt={64}>
      {/* space-between, not a gap: the pair has to span the stage or the slide
          reads as content pushed into the left third with a hole beside it. */}
      <div style={{display: "flex", alignItems: "center", justifyContent: "space-between",
                   width: (s.mode === "panel" ? 1500 : SAFE_X) - PAD * 2}}>
        <Rise d={Math.max(4, fromAt - 10)} y={30}>
          <div style={{fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 232, color: C.paper, lineHeight: 1,
                       textShadow: pFrom > 0.02 ? `0 0 ${70 * pFrom}px ${C.paper}55` : undefined,
                       transform: `scale(${1 + pFrom * 0.035})`, transformOrigin: "left center"}}>
            {d.fromText ?? (d.fromStatic ? d.from.toLocaleString() : <Count to={d.from} delay={fromAt} />)}
          </div>
          <div style={{fontFamily: FONT_BODY, fontSize: 40, letterSpacing: 7, color: C.mute,
                       textTransform: "uppercase", marginTop: 18, fontWeight: 700}}>{d.fromLabel}</div>
        </Rise>

        <svg width={130} height={60} style={{opacity: arrow, marginBottom: 46}}>
          <path d="M4 30 H108" stroke={C.mute} strokeWidth={5} fill="none"
                strokeDasharray={110} strokeDashoffset={110 * (1 - arrow)} />
          <path d="M92 16 L118 30 L92 44" stroke={C.mute} strokeWidth={5} fill="none" opacity={arrow} />
        </svg>

        <div style={{opacity: rightIn, transform: `translateY(${(1 - rightIn) * 30}px)`}}>
          <div style={{fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 232, color: C.accentLit, lineHeight: 1,
                       textShadow: `0 0 ${90 + pTo * 120}px ${C.accent}${pTo > 0.2 ? "cc" : "77"}`,
                       transform: `scale(${1 + pTo * 0.05})`, transformOrigin: "right center"}}>
            <Count to={d.to} delay={toAt} suffix={d.toSuffix ?? ""} />
          </div>
          <div style={{fontFamily: FONT_BODY, fontSize: 40, letterSpacing: 7, color: C.mute,
                       textTransform: "uppercase", marginTop: 18, fontWeight: 700}}>{d.toLabel}</div>
        </div>
      </div>
    </Shell>
  );
};

/** Compounding cost: one lit column, then the same cost repeating away to the
 *  right. The point is the RUN, so they arrive fast and in order. */
const Compound: React.FC<{s: Slide}> = ({s}) => {
  const frame = useCurrentFrame();
  const n = s.data.n;
  const w = (SAFE_X - PAD * 2);
  const bw = w / n - 6;
  return (
    <Shell s={s} captionAt={30 + n}>
      {/* Bar 2 flashes on "twice", bar 3 on "three times", bar 4 on "four
          times", then the rest sweep left-to-right on "so many times over".
          The beats are the presenter's measured word onsets; without them the bars build on
          a timer and the viewer's eye has nowhere to go. */}
      <div style={{height: 420, display: "flex", alignItems: "flex-end", gap: 6}}>
        {Array.from({length: n}).map((_, i) => {
          const t = interpolate(frame, [14 + i * 1.6, 26 + i * 1.6], [0, 1],
            {extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.out(Easing.cubic)});
          const h = 60 + (i / n) * 340;

          const B: number[] = (s as any).beats ?? [];
          let hit = -999;
          if (B.length >= 4) {
            if (i === 1) hit = B[0] * FPS;
            else if (i === 2) hit = B[1] * FPS;
            else if (i === 3) hit = B[2] * FPS;
            else if (i >= 4) hit = (B[3] + (i - 4) * 0.075) * FPS;  // the sweep
          }
          // a short bright pulse, not a permanent state change
          const flash = Math.max(0, 1 - Math.abs(frame - hit) / 7);
          const lit = i === 0 || flash > 0.02;
          return <div key={i} style={{
            width: bw, height: h * t,
            background: i === 0 ? C.accentLit
              : `rgba(255,61,51,${0.16 + (i / n) * 0.34 + flash * 0.75})`,
            boxShadow: lit ? `0 0 ${40 + flash * 70}px ${C.accent}` : undefined,
            transform: `scaleY(${1 + flash * 0.06})`, transformOrigin: "bottom",
          }} />;
        })}
      </div>
    </Shell>
  );
};

/** Every read is permanent: one bright column, then the SAME column charged
 *  again at every later turn. */
const Columns: React.FC<{s: Slide}> = ({s}) => {
  const frame = useCurrentFrame();
  const n = s.data.n;
  const w = SAFE_X - PAD * 2;
  const bw = w / n - 4;
  return (
    <Shell s={s} captionAt={30 + n}>
      <div style={{display: "flex", justifyContent: "space-between", fontFamily: FONT_BODY,
                   fontSize: 37, letterSpacing: 6, color: C.mute, textTransform: "uppercase",
                   marginBottom: 22, fontWeight: 700, width: w}}>
        <span>{s.data.leftLabel}</span><span>{s.data.rightLabel}</span>
      </div>
      <div style={{height: 300, display: "flex", alignItems: "center", gap: 4}}>
        {Array.from({length: n}).map((_, i) => {
          const o = interpolate(frame, [16 + i * 1.5, 24 + i * 1.5], [0, 1],
            {extrapolateLeft: "clamp", extrapolateRight: "clamp"});
          // "at turn four" lights turn 4; "of a 40 turn session" then runs the
          // light along all forty, so the cost is SEEN accumulating rather than
          // stated. Every box after the fourth stays warmer once passed.
          const B: number[] = (s as any).beats ?? [];
          let hit = 0, passed = 0;
          if (B.length >= 2) {
            if (i === 3) hit = Math.max(hit, 1 - Math.abs(frame - B[0] * FPS) / 12);
            const sweep = B[1] * FPS + i * 1.5;
            hit = Math.max(hit, 1 - Math.abs(frame - sweep) / 8);
            passed = frame > sweep ? 1 : 0;
          }
          hit = Math.max(0, hit);
          return <div key={i} style={{
            width: bw, height: 300, opacity: o,
            background: i === 0 ? C.accentLit
              : `rgba(255,61,51,${0.22 + passed * 0.16 + hit * 0.62})`,
            boxShadow: (i === 0 || hit > 0.05) ? `0 0 ${70 * Math.max(i === 0 ? 1 : 0, hit)}px ${C.accent}` : undefined,
          }} />;
        })}
      </div>
    </Shell>
  );
};

/** The page your agent actually read: junk rows dim, the one you wanted lit. */
const PageStack: React.FC<{s: Slide}> = ({s}) => {
  const frame = useCurrentFrame();
  const {rows, want} = s.data;
  const B: number[] = (s as any).beats ?? [];
  return (
    <Shell s={s} captionAt={90}>
      <div style={{width: SAFE_X - PAD * 2}}>
        {rows.map((r: string, i: number) => {
          const on = useIn(10 + i * 4);
          const isWant = i === want;
          // Each row lights on the words that name it and settles back. The one
          // the presenter actually wanted gets a hard hit, held, because that is the point.
          const at = B[i] !== undefined ? B[i] * FPS : 20 + i * 10;
          const raw = 1 - Math.abs(frame - at) / (isWant ? 26 : 13);
          const hit = Math.max(0, raw);
          const held = isWant && frame > at ? 0.55 : 0;
          const lit = Math.max(hit, held);
          return (
            <div key={r} style={{
              padding: "26px 34px", marginBottom: 12,
              background: isWant ? `${C.accentDeep}${lit > 0.4 ? "cc" : "77"}`
                                 : `rgba(255,255,255,${0.035 + hit * 0.16})`,
              border: `2px solid ${lit > 0.05 ? C.accent : "rgba(255,255,255,.08)"}`,
              boxShadow: lit > 0.05 ? `0 0 ${70 * lit}px ${C.accent}` : undefined,
              opacity: on,
              transform: `translateY(${(1 - on) * 24}px) scale(${1 + hit * (isWant ? 0.035 : 0.015)})`,
              transformOrigin: "left center",
            }}>
              <span style={{
                fontFamily: FONT_BODY, fontWeight: isWant ? 800 : 600, fontSize: 46,
                letterSpacing: 3, textTransform: "uppercase",
                color: lit > 0.15 ? C.paper : (isWant ? C.paper : C.mute),
              }}>{r}</span>
            </div>
          );
        })}
      </div>
    </Shell>
  );
};


/** Two blocks of copy compared, with the cut phrases struck through in place.
 *  The strike DRAWS rather than appearing, so the eye follows what is leaving. */
const SideBySide: React.FC<{s: Slide}> = ({s}) => {
  const d = s.data;
  const frame = useCurrentFrame();
  const strikeT = interpolate(frame, [34, 74], [0, 1],
    {extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.out(Easing.cubic)});

  const render = (text: string, strike: string[] = []) => {
    let parts: React.ReactNode[] = [text];
    strike.forEach((phrase, k) => {
      parts = parts.flatMap((p) => {
        if (typeof p !== "string") return [p];
        const i = p.indexOf(phrase);
        if (i < 0) return [p];
        const on = strikeT > (k + 1) / (strike.length + 1) ? 1 : 0;
        return [p.slice(0, i),
          <span key={`${k}-${i}`} style={{
            color: on ? "rgba(250,250,250,.24)" : "inherit",
            textDecoration: on ? "line-through" : "none",
            textDecorationColor: C.accentLit, textDecorationThickness: 4,
          }}>{phrase}</span>,
          p.slice(i + phrase.length)];
      });
    });
    return parts;
  };

  // The presenter says "without Caveman" then "with Caveman"; the side the presenter names lights up
  // as the presenter names it, so the viewer looks at the right panel at the right moment.
  const B: number[] = (s as any).beats ?? [];
  const nameHit = (i: number) =>
    B[i] === undefined ? 0 : Math.max(0, 1 - Math.abs(frame - B[i] * FPS) / 16);

  const col = (tag: string, count: number | undefined, note: string | undefined,
               body: string, strike: string[], lit: boolean, delay: number,
               named = 0) => {
    const sp = useIn(delay);
    const hit = nameHit(named);
    return (
      <div style={{
        flex: 1, padding: "40px 38px", height: 700, overflow: "hidden",
        background: lit ? `${C.accentDeep}3a` : "rgba(255,255,255,.03)",
        border: `2px solid ${hit > 0.02 ? C.accentLit : (lit ? C.accent : "rgba(255,255,255,.08)")}`,
        boxShadow: hit > 0.02 ? `0 0 ${60 * hit}px ${C.accent}` : undefined,
        opacity: sp, transform: `translateY(${(1 - sp) * 40}px) scale(${1 + hit * 0.012})`,
      }}>
        <div style={{display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 26}}>
          <span style={{fontFamily: FONT_BODY, fontSize: 36, letterSpacing: 6, fontWeight: 700,
                        textTransform: "uppercase", color: lit ? C.accentLit : C.mute}}>{tag}</span>
          <span style={{fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 65, color: C.paper}}>
            {count !== undefined ? <Count to={count} delay={delay + 8} /> : note}
          </span>
        </div>
        <div style={{fontFamily: FONT_BODY, fontSize: 41, lineHeight: 1.5, color: "rgba(250,250,250,.80)",
                     whiteSpace: "pre-wrap"}}>{render(body, strike)}</div>
      </div>
    );
  };

  return (
    <Shell s={s} captionAt={80}>
      <div style={{display: "flex", gap: 28, width: SAFE_X - PAD * 2}}>
        {col(d.leftTag, d.leftCount, d.leftNote, d.left, d.strike ?? [], false, 14, 0)}
        {col(d.rightTag, d.rightCount, d.rightNote, d.right, [], true, 22, 1)}
      </div>
    </Shell>
  );
};

/** One node, many reads. The curves DRAW outward - a fan that simply appears
 *  reads as a texture, not as a cost accumulating. */
const FanOut: React.FC<{s: Slide}> = ({s}) => {
  const frame = useCurrentFrame();
  const n = s.data.n;
  const seed = [7,23,61,13,89,41,3,77,19,53,31,97,11,67,29,83,5,47,71,17,59,37,2,79,43,101];
  const pulse = 1 + Math.sin(frame / 12) * 0.05;
  return (
    <Shell s={s} captionAt={30 + n * 1.4}>
      <svg width={SAFE_X - PAD * 2} height={620}>
        {Array.from({length: n}).map((_, i) => {
          const y = 60 + i * ((500) / n);
          const x2 = 700 + (seed[i % seed.length] % 56) * 24;
          // Three WAVES, not one continuous fan: the presenter says "it reads files", then
          // "then more files", then "then the files those files import", and a
          // third of the branches draws on each. The fan grows as the presenter describes
          // it growing, and the wave that is arriving burns brighter.
          const B: number[] = (s as any).beats ?? [];
          const wave = B.length >= 3 ? Math.floor(i / Math.ceil(n / 3)) : 0;
          const start = B.length >= 3 ? B[Math.min(wave, 2)] * FPS + (i % Math.ceil(n / 3)) * 1.1
                                      : 12 + i * 1.8;
          const t = interpolate(frame, [start, start + 20], [0, 1],
            {extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.out(Easing.cubic)});
          const fresh = Math.max(0, 1 - Math.abs(frame - (start + 10)) / 22);
          const dpath = `M200 310 C 420 310, 500 ${y}, ${x2} ${y}`;
          return <path key={i} d={dpath}
                       stroke={s.data.dots ? C.accent : `rgba(255,61,51,${0.30 + fresh * 0.62})`}
                       strokeWidth={4 + fresh * 2.2} fill="none" pathLength={1}
                       strokeDasharray={1} strokeDashoffset={1 - t}
                       opacity={0.35 + t * 0.65}
                       style={fresh > 0.05 ? {filter: `drop-shadow(0 0 ${16 * fresh}px ${C.accent})`} : undefined} />;
        })}
        {s.data.dots ? Array.from({length: n}).map((_, i) => {
          const y = 60 + i * (500 / n);
          const x2 = 700 + (seed[i % seed.length] % 56) * 24;
          const t = interpolate(frame, [30 + i * 1.8, 40 + i * 1.8], [0, 1],
            {extrapolateLeft: "clamp", extrapolateRight: "clamp"});
          return <circle key={`d${i}`} cx={x2} cy={y} r={9 * t} fill={C.accentLit} />;
        }) : null}
        <circle cx={200} cy={310} r={46 * pulse} fill="none" stroke={C.accentLit} strokeWidth={6} />
        <circle cx={200} cy={310} r={16} fill={C.accentLit} />
        <text x={200} y={400} fill={C.mute} fontFamily={FONT_BODY} fontSize={30} textAnchor="middle">
          {s.data.label}
        </text>
      </svg>
    </Shell>
  );
};

const TwoPanel: React.FC<{s: Slide}> = ({s}) => {
  const panel = (p: any, delay: number) => {
    const sp = useIn(delay);
    return (
      <div style={{
        flex: 1, padding: "52px 46px",
        background: p.lit ? `${C.accentDeep}55` : "rgba(255,255,255,.035)",
        border: `2px solid ${p.lit ? C.accent : "rgba(255,255,255,.09)"}`,
        opacity: sp, transform: `translateY(${(1 - sp) * 44}px)`,
      }}>
        <div style={{fontFamily: FONT_BODY, fontSize: 37, letterSpacing: 6, fontWeight: 700,
                     textTransform: "uppercase", color: p.lit ? C.accentLit : C.mute, marginBottom: 22}}>{p.tag}</div>
        <div style={{fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 77, color: C.paper, marginBottom: 18}}>{p.head}</div>
        <div style={{fontFamily: FONT_BODY, fontSize: 44, color: C.mute, lineHeight: 1.4}}>{p.body}</div>
      </div>
    );
  };
  return (
    <Shell s={s} captionAt={48}>
      <div style={{display: "flex", gap: 30, width: SAFE_X - PAD * 2}}>
        {panel(s.data.left, 14)}{panel(s.data.right, 22)}
      </div>
    </Shell>
  );
};

/** The tells, struck out one by one as they are named. */
const StrikeList: React.FC<{s: Slide}> = ({s}) => {
  const frame = useCurrentFrame();
  return (
    <Shell s={s} captionAt={26 + s.data.rows.length * 8}>
      <div style={{display: "flex", flexDirection: "column", gap: 16, width: SAFE_X - PAD * 2}}>
        {s.data.rows.map((r: string, i: number) => {
          const sp = useIn(beatAt(s, i, 12 + i * 5));
          const cut = interpolate(frame, [26 + i * 8, 40 + i * 8], [0, 1],
            {extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.out(Easing.cubic)});
          return (
            <div key={r} style={{position: "relative", padding: "26px 34px",
                                 background: "rgba(255,255,255,.035)", border: `2px solid ${C.accentHatch}`,
                                 opacity: sp, transform: `translateX(${(1 - sp) * -30}px)`}}>
              <span style={{fontFamily: FONT_BODY, fontWeight: 800, fontSize: 48, letterSpacing: 3,
                            textTransform: "uppercase",
                            color: `rgba(250,250,250,${1 - cut * 0.62})`}}>{r}</span>
              <div style={{position: "absolute", left: 34, top: "50%", height: 5, background: C.accentLit,
                           width: `calc((100% - 68px) * ${cut})`, boxShadow: `0 0 24px ${C.accent}`}} />
            </div>
          );
        })}
      </div>
    </Shell>
  );
};

/** Routes out, each one closed. The X lands on the route, not beside it. */
const Blocked: React.FC<{s: Slide}> = ({s}) => {
  const frame = useCurrentFrame();
  const routes = s.data.routes;
  return (
    <Shell s={s} captionAt={30 + routes.length * 10}>
      <svg width={SAFE_X - PAD * 2} height={520}>
        {routes.map((r: any, i: number) => {
          const y = 110 + i * 150;
          const draw = interpolate(frame, [beatAt(s, i, 12 + i * 8), beatAt(s, i, 12 + i * 8) + 20], [0, 1],
            {extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.out(Easing.cubic)});
          const x = interpolate(frame, [beatAt(s, i, 34 + i * 10), beatAt(s, i, 34 + i * 10) + 12], [0, 1],
            {extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.out(Easing.back(2))});
          return (
            <g key={r.name}>
              <path d={`M200 260 C 420 260, 520 ${y}, 1020 ${y}`} stroke="rgba(250,250,250,.30)"
                    strokeWidth={4} fill="none" pathLength={1} strokeDasharray={1} strokeDashoffset={1 - draw} />
              <g transform={`translate(1080 ${y}) scale(${x})`} opacity={x}>
                <path d="M-26 -26 L26 26 M26 -26 L-26 26" stroke={C.accentLit} strokeWidth={9} strokeLinecap="round" />
              </g>
              <text x={1150} y={y + 12} fill={C.paper} fontFamily={FONT_BODY} fontSize={38} opacity={x}>
                {r.name} <tspan fill={C.mute}>· {r.why}</tspan>
              </text>
            </g>
          );
        })}
        <circle cx={200} cy={260} r={44} fill="none" stroke={C.accentLit} strokeWidth={6} />
        <text x={200} y={350} fill={C.mute} fontFamily={FONT_BODY} fontSize={30} textAnchor="middle">{s.data.label}</text>
      </svg>
    </Shell>
  );
};

/** Three labelled rows. Six slides use this and it was the flattest thing in
 *  the deck, so it does not just fade in: each row slides in, the accent bar
 *  wipes across it, and where `chain` is set a pulse travels row to row so the
 *  handoff is visible rather than implied. */
const RowList: React.FC<{s: Slide}> = ({s}) => {
  const frame = useCurrentFrame();
  const rows = s.data.rows;
  const chain = s.data.chain;
  return (
    <Shell s={s} captionAt={30 + rows.length * 10}>
      <div style={{display: "flex", flexDirection: "column", gap: 18,
                   width: (s.mode === "panel" ? 1500 : SAFE_X) - PAD * 2}}>
        {rows.map((r: any, i: number) => {
          const sp = useIn(beatAt(s, i, 12 + i * 9), SPRING.card);
          const wipe = interpolate(frame, [beatAt(s, i, 16 + i * 9), beatAt(s, i, 16 + i * 9) + 24], [0, 1],
            {extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.out(Easing.cubic)});
          // the handoff pulse: travels down the chain once every row has landed
          const pulseAt = 20 + rows.length * 9 + i * 10;
          const pulse = chain
            ? interpolate(frame, [pulseAt, pulseAt + 14, pulseAt + 30], [0, 1, 0],
                {extrapolateLeft: "clamp", extrapolateRight: "clamp"})
            : 0;
          return (
            <div key={i} style={{
              position: "relative", display: "flex", alignItems: "center", gap: 34,
              padding: "34px 36px", overflow: "hidden",
              background: r.lit ? `${C.accentDeep}4a` : "rgba(255,255,255,.035)",
              border: `2px solid ${r.lit ? C.accent : "rgba(255,255,255,.09)"}`,
              opacity: sp, transform: `translateX(${(1 - sp) * -44}px)`,
              boxShadow: pulse > 0 ? `inset 0 0 90px ${C.accent}${Math.round(pulse * 120).toString(16).padStart(2, "0")}` : undefined,
            }}>
              <div style={{position: "absolute", left: 0, top: 0, bottom: 0, width: 8,
                           background: r.lit ? C.accentLit : C.accentDeep,
                           transform: `scaleY(${wipe})`, transformOrigin: "top"}} />
              <div style={{width: 420, flexShrink: 0, fontFamily: FONT_BODY, fontWeight: 800, fontSize: 38,
                           letterSpacing: 4, textTransform: "uppercase",
                           color: r.lit ? C.accentLit : C.mute, lineHeight: 1.25}}>{r.tag}</div>
              <div style={{fontFamily: FONT_BODY, fontSize: 48, color: C.paper, lineHeight: 1.35,
                           fontWeight: 600}}>{r.body}</div>
            </div>
          );
        })}
      </div>
    </Shell>
  );
};

/** Two bars: one fills immediately and keeps going, one waits and then asks. */
const TwoBars: React.FC<{s: Slide}> = ({s}) => {
  const frame = useCurrentFrame();
  const bar = (label: string, delay: number, hold: boolean, i: number) => {
    const fill = interpolate(frame, [delay, delay + (hold ? 20 : 46)], [0, hold ? 0.42 : 1],
      {extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.out(Easing.cubic)});
    const sp = useIn(10 + i * 8);
    return (
      <div style={{flex: 1, opacity: sp}}>
        <div style={{height: 260, background: "rgba(255,255,255,.05)",
                     border: `2px solid rgba(255,255,255,.09)`, display: "flex", alignItems: "flex-end"}}>
          <div style={{width: "100%", height: `${fill * 100}%`,
                       background: hold ? C.accentDeep : C.accentLit,
                       boxShadow: hold ? undefined : `0 0 70px ${C.accent}`}} />
        </div>
        <div style={{fontFamily: FONT_BODY, fontSize: 38, letterSpacing: 6, textTransform: "uppercase",
                     color: hold ? C.accentLit : C.mute, marginTop: 22, fontWeight: 700}}>{label}</div>
      </div>
    );
  };
  return (
    <Shell s={s} captionAt={62}>
      <div style={{display: "flex", gap: 60, width: 1500}}>
        {bar(s.data.left, 14, false, 0)}{bar(s.data.right, 22, true, 1)}
      </div>
    </Shell>
  );
};

/** One line that just runs, against a team that loops back on itself. */
const OneVsTeam: React.FC<{s: Slide}> = ({s}) => {
  const frame = useCurrentFrame();
  const l = interpolate(frame, [14, 44], [0, 1], {extrapolateLeft: "clamp", extrapolateRight: "clamp"});
  const r = interpolate(frame, [30, 66], [0, 1], {extrapolateLeft: "clamp", extrapolateRight: "clamp"});
  const spin = frame / 40;
  const nodes = [0, 1, 2, 3].map((i) => {
    const a = spin + (i * Math.PI) / 2;
    return {x: 1750 + Math.cos(a) * 130, y: 260 + Math.sin(a) * 110};
  });
  return (
    <Shell s={s} captionAt={70}>
      <svg width={SAFE_X - PAD * 2} height={520}>
        <text x={330} y={90} fill={C.mute} fontFamily={FONT_BODY} fontSize={30} letterSpacing={7} textAnchor="middle">
          {s.data.left.tag.toUpperCase()}
        </text>
        <path d="M120 260 H620" stroke="rgba(250,250,250,.34)" strokeWidth={5} pathLength={1}
              strokeDasharray={1} strokeDashoffset={1 - l} />
        <circle cx={620} cy={260} r={16 * l} fill="rgba(250,250,250,.5)" />
        <text x={370} y={400} fill={C.mute} fontFamily={FONT_BODY} fontSize={30} textAnchor="middle">
          {s.data.left.body}
        </text>

        <text x={1750} y={90} fill={C.accentLit} fontFamily={FONT_BODY} fontSize={30} letterSpacing={7} textAnchor="middle">
          {s.data.right.tag.toUpperCase()}
        </text>
        {nodes.map((n, i) => {
          const m = nodes[(i + 1) % nodes.length];
          return <path key={i} d={`M${n.x} ${n.y} L${m.x} ${m.y}`} stroke={C.accent} strokeWidth={4}
                       opacity={r} />;
        })}
        {nodes.map((n, i) => <circle key={`n${i}`} cx={n.x} cy={n.y} r={20 * r} fill={C.accentLit} />)}
        <text x={1750} y={400} fill={C.accentLit} fontFamily={FONT_BODY} fontSize={30} textAnchor="middle" opacity={r}>
          {s.data.right.body}
        </text>
      </svg>
    </Shell>
  );
};

/** The stack, as a run of steps with the work travelling through them. */
const StepChips: React.FC<{s: Slide}> = ({s}) => {
  const frame = useCurrentFrame();
  const steps = s.data.steps;
  const w = SAFE_X - PAD * 2;
  const travel = interpolate(frame, [26, 26 + steps.length * 12], [0, 1],
    {extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.inOut(Easing.cubic)});
  return (
    <Shell s={s} captionAt={34 + steps.length * 12}>
      <div style={{display: "flex", gap: 20, width: w}}>
        {steps.map((st: any, i: number) => {
          const sp = useIn(12 + i * 6, SPRING.pin);
          const reached = travel > i / steps.length;
          return (
            <div key={st.n} style={{
              flex: 1, padding: "38px 26px",
              background: st.lit ? `${C.accentDeep}5a` : "rgba(255,255,255,.035)",
              border: `2px solid ${reached ? C.accent : "rgba(255,255,255,.09)"}`,
              opacity: sp, transform: `translateY(${(1 - sp) * 34}px)`,
              transition: undefined,
            }}>
              <div style={{fontFamily: FONT_BODY, fontSize: 34, letterSpacing: 6, color: C.accentLit,
                           fontWeight: 700, marginBottom: 16}}>{st.n}</div>
              <div style={{fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 62, color: C.paper,
                           marginBottom: 12}}>{st.name}</div>
              <div style={{fontFamily: FONT_BODY, fontSize: 37, color: C.mute, lineHeight: 1.35}}>{st.body}</div>
            </div>
          );
        })}
      </div>
      <div style={{position: "relative", height: 6, background: "rgba(255,255,255,.08)", marginTop: 34, width: w}}>
        <div style={{position: "absolute", left: 0, top: 0, bottom: 0, width: `${travel * 100}%`,
                     background: C.accentLit, boxShadow: `0 0 30px ${C.accent}`}} />
        <div style={{position: "absolute", left: `calc(${travel * 100}% - 12px)`, top: -9, width: 24, height: 24,
                     borderRadius: 12, background: C.accentLit, boxShadow: `0 0 40px ${C.accent}`}} />
      </div>
    </Shell>
  );
};

// ---------------------------------------------------------------------------

import {VISUAL} from "./Visuals";

export const ARCH: Record<string, React.FC<{s: Slide}>> = {
  ...VISUAL,
  TitleChips, ThreeCol, BigDelta, Compound, Columns, PageStack, SideBySide,
  FanOut, TwoPanel, StrikeList, Blocked, RowList, TwoBars, OneVsTeam, StepChips,
};

export const SlideView: React.FC<{s: Slide}> = ({s}) => {
  const Comp = ARCH[s.arch];
  if (!Comp) throw new Error(`no archetype "${s.arch}" for slide "${s.id}"`);
  return <Comp s={s} />;
};
