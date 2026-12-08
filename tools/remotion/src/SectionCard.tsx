// Section title cards. These sit OVER the presenter rather than replacing the presenter, so they
// are rendered with alpha and composited onto the cut.
//
// No kicker above the headline: a small coloured eyebrow over a section title
// reads as AI filler (lessons 53). The number earns its place because the presenter counts
// the skills out loud; the two cards with no number simply omit it.
import React from "react";
import {AbsoluteFill, useCurrentFrame, useVideoConfig, spring, interpolate, Easing} from "remotion";
import {C, FONT_HEAD, FONT_BODY} from "./theme";

export type Section = {
  n: string; title: string; t: number;
  /** 0-based position in the film and the total, for the progress rail */
  index?: number; total?: number;
};

export const SectionCard: React.FC<{s: Section}> = ({s}) => {
  const frame = useCurrentFrame();
  const {fps, width} = useVideoConfig();
  const K = width / 1920;              // authored at 1920, scales to any target
  // The rule under the title must be exactly as WIDE AS THE WORDS above it, so
  // it is measured from the rendered text rather than left at a fixed 420px  - 
  // which was right for one title and wrong for the other eleven.
  const wrap = React.useRef<HTMLDivElement>(null);
  const [w, setW] = React.useState(0);
  React.useEffect(() => {
    if (wrap.current) setW(wrap.current.getBoundingClientRect().width);
  });

  const IN = spring({frame, fps, config: {damping: 26, mass: 1.0, stiffness: 110}});
  // out on its own tail, so the card never simply vanishes on a cut
  const OUT = interpolate(frame, [fps * 2.6, fps * 3.2], [0, 1], {
    extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.in(Easing.cubic),
  });
  const on = IN * (1 - OUT);
  if (on <= 0.002) return null;

  // The rule draws first and the words ride in behind it, left to right.
  const rule = interpolate(frame, [2, 20], [0, 1], {
    extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.bezier(0.16, 1, 0.3, 1),
  }) * (1 - OUT);

  return (
    <AbsoluteFill>
      <div style={{
        // A MULTI-LINE TITLE GROWS UPWARD from this baseline, so the taller the
        // title the closer its top gets to the presenter's chin. Measured: one line starts
        // at y=1483 and paints 0.00% of the head region; two lines start at
        // y=1300 and the graphics gate fails them. So a two-line card sits
        // lower and sets smaller - the block height is what matters, not the
        // type size (lessons 102).
        position: "absolute", left: 110 * K,
        bottom: (String(s.title).includes("|") ? 78 : 150) * K,
        transform: `translateX(${(1 - IN) * -60 * K}px)`, opacity: on,
      }}>
        {/* WHERE WE ARE IN THE FILM. A bar per section, the current one lit and
            wider. Twelve sections is a lot of video to be dropped into with no
            sense of position, and the segment is computed to fit rather than
            being a fixed width (lessons 32). */}
        {s.total ? (
          <div style={{display: "flex", gap: 8 * K, marginBottom: 24 * K}}>
            {Array.from({length: s.total}, (_, i) => {
              const here = i === (s.index ?? 0);
              const done = i < (s.index ?? 0);
              const grow = interpolate(frame, [6 + i * 1.2, 20 + i * 1.2], [0, 1],
                {extrapolateLeft: "clamp", extrapolateRight: "clamp",
                 easing: Easing.bezier(0.16, 1, 0.3, 1)});
              return (
                <div key={i} style={{
                  width: (here ? 64 : 30) * K, height: 11 * K,
                  background: here ? C.accentLit : done ? C.accent : "rgba(250,250,250,.30)",
                  opacity: grow,
                  transform: `scaleX(${grow})`, transformOrigin: "left",
                  boxShadow: here ? `0 0 ${26 * K}px ${C.accentLit}` : "none",
                }} />
              );
            })}
          </div>
        ) : null}

        <div ref={wrap} style={{
          display: "inline-flex", alignItems: "baseline", gap: 28 * K,
        }}>
          {s.n ? (
            <span style={{
              fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 74 * K, color: C.accentLit,
              letterSpacing: 2, textShadow: `0 0 ${50 * K}px ${C.accent}66`,
            }}>{s.n}</span>
          ) : null}
          {/* "|" IS A LINE BREAK, and it has to be honoured here.
              SKILL.md documents the card title as taking "|" for a break, but
              that contract belonged to the older overlay/card.html renderer;
              this component rendered {s.title} raw, so every multi-line title
              shipped with a literal vertical bar through it - "MAKE FAILURE|LOUD".
              Four cards in one video before anyone saw it. */}
          <span style={{
            fontFamily: FONT_HEAD, fontWeight: 900,
            fontSize: (String(s.title).includes("|") ? 72 : 96) * K, color: C.paper,
            letterSpacing: -1, lineHeight: 1.02,
            textShadow: `0 ${4 * K}px ${28 * K}px rgba(0,0,0,.85)`,
          }}>
            {String(s.title).split("|").map((ln, i, all) => (
              <React.Fragment key={i}>
                {ln.trim()}
                {i < all.length - 1 ? <br /> : null}
              </React.Fragment>
            ))}
          </span>
        </div>
        {/* The rule sits UNDER the title, never above it, and matches its width. */}
        <div style={{
          height: 8 * K, width: w || 420 * K, background: C.accent, marginTop: 26 * K,
          transformOrigin: "left", transform: `scaleX(${rule})`,
          boxShadow: `0 0 ${40 * K}px ${C.accent}`,
        }} />
      </div>
    </AbsoluteFill>
  );
};


/** Comment / like / subscribe. These pop OVER the presenter in a corner rather than
 *  cutting away - a full-frame card for "leave a like" would throw the viewer
 *  out of the video at the exact moment you want them leaning in.
 *  Rendered with alpha and composited, same as the section cards. */
export const Cta: React.FC<{kind: "comment" | "like" | "subscribe"}> = ({kind}) => {
  const frame = useCurrentFrame();
  const {fps, width, durationInFrames} = useVideoConfig();
  const K = width / 1920;
  // Bottom CENTRE, not the top-right corner: it is an ask, so it belongs where
  // the eye already is rather than off in the chrome.
  const IN = spring({frame, fps, config: {damping: 19, mass: 0.9, stiffness: 150}});
  // The exit is DERIVED from the composition length, never a fixed 2.0s. The presenter
  // says "leave a like" and "subscribe" 1.8s apart, so a hardcoded tail put two
  // CTAs on screen at once - the overlap timeline.py exists to fail on
  // (lessons 20), caused by the same baked constant as lessons 130.
  const OUT = interpolate(frame, [durationInFrames - 45, durationInFrames - 15], [0, 1],
    {extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.in(Easing.cubic)});
  const on = IN * (1 - OUT);
  if (on <= 0.002) return null;

  // one clean pulse on the icon, no wobble - the wobble read as wonky
  const beat = Math.max(0, 1 - Math.abs(frame - fps * 0.55) / (fps * 0.30));
  const ICON: Record<string, string> = {
    comment:   "M4 6 h50 v30 h-28 l-12 10 v-10 h-10 z",
    like:      "M14 44 V22 h8 l8-16 c4 0 6 3 5 7 l-2 7 h13 c4 0 6 3 5 7 l-4 14 c-1 3 -3 5 -6 5 z",
    subscribe: "M6 10 h48 v34 h-48 z M22 19 l16 8 l-16 8 z",
  };
  const LABEL: Record<string, string> = {
    comment: "Comment below", like: "Leave a like", subscribe: "Subscribe",
  };
  return (
    <AbsoluteFill>
      <div style={{
        // Lowered from 130: the placement gate measured this lockup's top at
        // y=1525, above the ~1560 safe line, and bottom-CENTRE is exactly
        // where a close-up puts the presenter's chin and collar (lessons 102).
        position: "absolute", left: "50%", bottom: 80 * K,
        transform: `translateX(-50%) translateY(${(1 - IN) * 70 * K}px) scale(${0.94 + IN * 0.06})`,
        opacity: on, display: "flex", alignItems: "center", gap: 26 * K,
        padding: `${28 * K}px ${52 * K}px`,
        background: C.ink,
        border: `${3 * K}px solid ${C.accent}`,
        boxShadow: `0 ${14 * K}px ${70 * K}px rgba(0,0,0,.75), 0 0 ${50 + beat * 90}px ${C.accent}${beat > 0.3 ? "aa" : "55"}`,
      }}>
        {/* the icon sits in a solid red tile so the lockup reads at a glance */}
        <div style={{
          width: 84 * K, height: 84 * K, background: C.accent,
          display: "flex", alignItems: "center", justifyContent: "center",
          transform: `scale(${1 + beat * 0.12})`,
        }}>
          <svg width={52 * K} height={52 * K} viewBox="0 0 58 58">
            <path d={ICON[kind]} fill={C.paper} />
          </svg>
        </div>
        <span style={{fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 62 * K, color: C.paper,
                      letterSpacing: -0.5, whiteSpace: "nowrap"}}>{LABEL[kind]}</span>
      </div>
    </AbsoluteFill>
  );
};
