// SECTION OPENER, one per countdown number. The reference's poster move
// (16.9-17.9s): a tall card rises from BELOW the frame behind the presenter,
// tilted in Y, straightening as it lands with one small overshoot, then holds
// with a slow drift. The presenter is matted in front (behind: true in plan.py).
//
// Content: the countdown numeral in brand red (the one place red lives besides
// the CTAs), the skill's name, its repo, and its star count re-checked live
// via the GitHub API on 2026-10-14 - counted up and STAMPED, never left
// rolling (an instrument has to reach its number).
import React from "react";
import {AbsoluteFill, Img, staticFile, useCurrentFrame, useVideoConfig, interpolate} from "remotion";
import {Glass, rgba, PAPER, MUTE, BRAND_ACCENT, FONT_HEAD, FONT_BODY, FONT_MONO, backOut, easeOut, enter} from "./glass";

export const CountCard: React.FC<{n: string; name: string; repo?: string; stars?: number; hue: string;
  side?: "left" | "right"; label?: string; px?: string; resolve?: number}> = ({n, name, repo, stars, hue, side = "left", label, px, resolve = 0.75}) => {
  const f = useCurrentFrame();
  const {fps, width: W, height: H, durationInFrames} = useVideoConfig();
  const t = f / fps, D = durationInFrames / fps;
  const CW = 860, CH = 1260;
  const rise = interpolate(t, [0, 0.7], [0, 1], {extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: backOut});
  const leave = interpolate(t, [D - 0.45, D], [0, 1], {extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: easeOut});
  const x0 = side === "left" ? W * 0.075 : W - W * 0.075 - CW;
  const y = H * 0.15 + (1 - rise) * (H * 0.95) + leave * H * 0.9 + Math.sin(t * 0.9) * 8;
  const rotY = (side === "left" ? 1 : -1) * (24 * (1 - rise) + 6);
  const rotZ = (side === "left" ? -1 : 1) * 3 * (1 - rise);
  const blur = Math.max(0, (1 - rise) * 10, leave * 14);

  const sp = interpolate(t, [0.55, 1.6], [0, 1], {extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: easeOut});
  const shown = stars ? Math.round(stars * sp) : 0;
  const stamp = enter(t, 1.62, 0.25);
  return (
    <AbsoluteFill>
      <div style={{position: "absolute", left: x0, top: y, width: CW, height: CH,
        transform: `perspective(2400px) rotateY(${rotY}deg) rotateZ(${rotZ}deg)`,
        filter: blur > 0.4 ? `blur(${blur}px)` : undefined, opacity: Math.min(1, rise * 3)}}>
        <Glass hue={hue} w={CW} h={CH} r={56} glow={1.25} lit={1.2}>
          {/* numeral */}
          <div style={{position: "absolute", left: 66, top: 70, fontFamily: FONT_HEAD, fontWeight: 900, fontSize: n.length > 1 && isNaN(Number(n)) ? 380 : 500,
            lineHeight: 1, letterSpacing: "-0.06em", color: BRAND_ACCENT,
            textShadow: `0 0 120px ${rgba(BRAND_ACCENT, 0.55)}, 0 0 40px ${rgba(BRAND_ACCENT, 0.35)}`}}>{n}</div>
          {label && <div style={{position: "absolute", left: 78, top: 600, fontFamily: FONT_BODY, fontWeight: 600, fontSize: 44,
            letterSpacing: "0.18em", color: MUTE, textTransform: "uppercase"}}>{label}</div>}
          {/* name: arrives as the hook's pixel tease, then RESOLVES - the payoff of the tease */}
          {(() => {
            const rv = px ? interpolate(t, [resolve, resolve + 0.55], [0, 1], {extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: easeOut}) : 1;
            return <>
              {px && rv < 1 && <Img src={staticFile(px)} style={{position: "absolute", left: 76, top: label ? 690 : 660, height: 120, maxWidth: CW - 140,
                objectFit: "contain", objectPosition: "left", imageRendering: "pixelated", opacity: 1 - rv}} />}
              <div style={{position: "absolute", left: 76, right: 60, top: label ? 670 : 640, fontFamily: FONT_HEAD, fontWeight: 800,
                fontSize: Math.min(124, Math.floor(724 / (Math.max(...name.split(" ").map((w) => w.length)) * 0.68))), lineHeight: 0.98, color: PAPER, letterSpacing: "-0.02em",
                opacity: rv, filter: rv < 1 ? `blur(${(1 - rv) * 22}px)` : undefined}}>{name}</div>
            </>;
          })()}
          <div style={{position: "absolute", left: 78, top: 900, width: 170, height: 10, borderRadius: 5, background: hue,
            boxShadow: `0 0 30px ${rgba(hue, 0.9)}`}} />
          {/* live stars, then the repo on its own line */}
          {stars && sp > 0 ? <div style={{position: "absolute", left: 78, bottom: 150, fontFamily: FONT_HEAD, fontWeight: 800, fontSize: 84,
            color: PAPER, transform: `scale(${1 + 0.1 * Math.sin(Math.PI * stamp)})`, transformOrigin: "left center",
            textShadow: stamp > 0 ? `0 0 ${36 * stamp}px ${rgba(hue, 0.8)}` : undefined}}>
            <span style={{color: "#FFD15C"}}>★</span> {shown.toLocaleString("en-US")}</div> : null}
          {repo && <div style={{position: "absolute", left: 80, right: 50, bottom: 76, fontFamily: FONT_MONO, fontSize: repo.length > 26 ? 32 : 38,
            color: MUTE, whiteSpace: "nowrap"}}>github.com/{repo}</div>}
        </Glass>
      </div>
    </AbsoluteFill>
  );
};
