// HOOK: "10 skills behind me scrolling from left to right in a clean glass UI,
// like the example video" (Notion script, blue note on "I've got all 10
// running"). The reference's opening move, measured frame by frame:
//   * cards whip IN with heavy motion blur in ~0.3-0.55s
//   * then drift slowly on a CURVED track: centre cards face camera, edge cards
//     turn in Y and dim
//   * then accelerate OUT with blur in ~0.55s
// and the presenter is matted IN FRONT of the whole carousel (finish.py lays
// the `_fg` cut-out over this overlay; `behind: true` in plan.py).
//
// Alpha add-on: it is composited over the presenter's room, so it paints no ground.
import React from "react";
import {AbsoluteFill, Img, staticFile, useCurrentFrame, useVideoConfig, interpolate} from "remotion";
import {Glass, rgba, PAPER, BRAND_ACCENT, FONT_HEAD, FONT_BODY, easeOut, clamp01} from "./glass";

export type SkillCard = {n: number; name: string; img?: string; hue: string; locked?: boolean; fit?: "cover" | "contain"; bg?: string};

export const SkillCarousel: React.FC<{cards: SkillCard[]; inDur?: number; outAt?: number; speed?: number; tease?: boolean; reverse?: boolean}> =
  ({cards, inDur = 0.6, outAt, speed = 260, tease = false, reverse = false}) => {
  const f = useCurrentFrame();
  const {fps, width: W, height: H, durationInFrames} = useVideoConfig();
  const t = f / fps;
  const D = durationInFrames / fps;
  const out = outAt ?? D - 0.6;

  const CW = 640, CH = 940, GAP = 90, PITCH = CW + GAP;
  const n = cards.length;
  // Countdown order on a left-to-right track: the LEADING (right-most) card is
  // number 10, so the first thing the eye meets is the start of the countdown.
  // Number 1 trails in from the left last, locked: the payoff is teased, never
  // named in the hook.
  const xs = (k: number) => (n - 1 - k) * PITCH;      // k = index in cards (10 first)

  // scroll: whip in from the left, drift right, whip out to the right
  const whipIn = interpolate(t, [0, inDur], [-2600, 0], {extrapolateRight: "clamp", easing: easeOut});
  const drift = t * speed;
  const whipOut = t > out ? Math.pow((t - out) / 0.55, 2.2) * 5200 : 0;
  const scroll = whipIn + drift + whipOut;
  // velocity (px/s) for motion blur
  const dt = 1 / fps;
  const s2 = (tt: number) => interpolate(tt, [0, inDur], [-2600, 0], {extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: easeOut})
    + tt * speed + (tt > out ? Math.pow((tt - out) / 0.55, 2.2) * 5200 : 0);
  const vel = Math.abs(s2(t + dt) - s2(t)) / dt;
  const blur = Math.min(26, Math.max(0, (vel - 600) / 260));

  // the track sits so the visible run is centred on frame at the end of the whip
  const base = W / 2 - ((n - 1) * PITCH) / 2 - PITCH * 2.2;
  const cy = H * 0.47;
  const fadeIn = clamp01(t / 0.25);

  return (
    <AbsoluteFill>
      {cards.map((c, k) => {
        const x = base + xs(k) + scroll;              // card's left edge
        const cx = x + CW / 2;
        const rel = (cx - W / 2) / (W / 2);           // -1..1 across the frame
        if (cx < -CW || cx > W + CW) return null;
        const a = Math.abs(rel);
        const rot = -rel * 26;                         // curved track: edges turn in
        const sc = 1 - Math.min(a, 1.4) * 0.1;
        const dim = 1 - clamp01((a - 0.55) * 0.9);
        const z = -Math.min(a, 1.4) * 260;
        return (
          <div key={c.n} style={{position: "absolute", left: x, top: cy - CH / 2, width: CW, height: CH,
            transform: `perspective(2600px) translateZ(${z}px) rotateY(${rot}deg) scale(${sc})`,
            opacity: fadeIn * (0.35 + 0.65 * dim), filter: blur > 0.5 ? `blur(${blur}px)` : undefined}}>
            <Glass hue={c.hue} w={CW} h={CH} r={44} glow={0.9} lit={1}>
              {/* the skill's real artwork */}
              <div style={{position: "absolute", left: 22, top: 22, width: CW - 44, height: CH * 0.58, borderRadius: 28,
                overflow: "hidden", background: c.bg || "#0d0d12", boxShadow: `inset 0 0 0 2px ${rgba("#fff", 0.08)}`}}>
                {c.locked ? (
                  <div style={{position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center",
                    background: `radial-gradient(circle at 50% 45%, ${rgba(c.hue, 0.45)} 0%, ${rgba(c.hue, 0.05)} 60%, #0d0d12 100%)`}}>
                    <div style={{fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 300, color: rgba("#fff", 0.92),
                      textShadow: `0 0 80px ${rgba(c.hue, 0.9)}`}}>?</div>
                  </div>
                ) : tease ? (
                  // HOOK TEASE (the review note: "too early to reveal what all 10 are"):
                  // the artwork as a coarse mosaic. Colour and shape survive, so it
                  // reads as something real; nothing can be read off it.
                  <Img src={staticFile(`skills/pxart_${c.n}.png`)} style={{width: "100%", height: "100%", objectFit: "cover", imageRendering: "pixelated"}} />
                ) : c.img ? (
                  <Img src={staticFile(c.img)} style={{width: "100%", height: "100%", objectFit: c.fit || "cover"}} />
                ) : null}
              </div>
              {/* label block */}
              <div style={{position: "absolute", left: 40, right: 40, bottom: 44}}>
                <div style={{fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 150, lineHeight: 0.9, color: BRAND_ACCENT,
                  textShadow: `0 0 50px ${rgba(BRAND_ACCENT, 0.55)}`, letterSpacing: "-0.03em"}}>
                  {String(c.n).padStart(2, "0")}
                </div>
                <div style={{fontFamily: FONT_HEAD, fontWeight: 700, fontSize: 56, color: PAPER, marginTop: 18,
                  lineHeight: 1.05, letterSpacing: "-0.01em", whiteSpace: "nowrap"}}>
                  {c.locked ? "My #1 pick" : tease
                    ? <Img src={staticFile(`skills/pxname_${c.n}.png`)} style={{height: 62, maxWidth: CW - 80, objectFit: "contain", objectPosition: "left", imageRendering: "pixelated"}} />
                    : c.name}
                </div>
                <div style={{marginTop: 16, height: 6, width: 120, borderRadius: 3, background: c.hue,
                  boxShadow: `0 0 24px ${rgba(c.hue, 0.8)}`}} />
              </div>
            </Glass>
          </div>
        );
      })}
    </AbsoluteFill>
  );
};
