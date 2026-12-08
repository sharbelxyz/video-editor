// Several logos, stacked in the right margin, each landing on the word that
// names it.
//
// For "Supermemory, Zep or Letta" - the user asked for their marks on screen "in big
// as well", with "make sure they don't cover my face" attached, so this shares
// LogoDrop's right-margin geometry: everything sits right of x 2700, clear of
// the head region verify_safe_zone protects (1280..2600).
//
// The marks come from each vendor's own dark-background asset, which is why
// they are all white already - recolouring a logo is how you end up shipping
// something that is not the logo. Zep's was the exception (its lockup is brand
// purple and disappears on this ground) and is recoloured to paper rather than
// to an invented colour.
import React from "react";
import {AbsoluteFill, Easing, Img, interpolate, spring, staticFile,
        useCurrentFrame, useVideoConfig} from "remotion";
import {C, FONT_BODY} from "./theme";

const ease = (x: number) => (x < 0.5 ? 4 * x ** 3 : 1 - Math.pow(-2 * x + 2, 3) / 2);

export type LogoRowProps = {
  // `name` is only DRAWN when the mark is a symbol with no wordmark in it.
  // Zep and Letta ship lockups that already say their name, and captioning
  // those put the word on screen twice, overlapping the mark.
  logos: {src: string; name: string; scale?: number; caption?: boolean}[];
  beats?: number[];
  lead?: number;
  step?: number;
};

export const LogoRow: React.FC<LogoRowProps> = ({
  logos, beats, lead = 0.4, step = 1.6,
}) => {
  const frame = useCurrentFrame();
  const {fps, durationInFrames, width: W} = useVideoConfig();
  const K = W / 3840;
  const t = frame / fps;

  const OUT = ease(interpolate(frame, [durationInFrames - 18, durationInFrames - 5],
    [0, 1], {extrapolateLeft: "clamp", extrapolateRight: "clamp",
             easing: Easing.in(Easing.cubic)}));
  if (1 - OUT <= 0.003) return null;

  const beat = (i: number) => {
    const b = beats?.[i];
    return typeof b === "number" ? b : lead + i * step;
  };

  // "in big as well" - the first pass used 330px cells, which put three marks
  // in the right margin at the size of favicons. 480 fills the band without
  // reaching the protected head region.
  const CELL = 480;
  const total = logos.length * CELL;
  const top = (2160 - total) / 2;

  return (
    <AbsoluteFill style={{opacity: 1 - OUT}}>
      {logos.map((l, i) => {
        const s = spring({frame: Math.max(0, frame - beat(i) * fps), fps,
                          config: {damping: 20, mass: 0.9, stiffness: 160}});
        const on = ease(Math.max(0, Math.min(1, (t - beat(i)) / 0.34)));
        if (on <= 0.002) return null;
        return (
          <div key={l.name} style={{
            position: "absolute", right: 120 * K, top: (top + i * CELL) * K,
            width: 1080 * K, height: (CELL - 44) * K,
            opacity: on, transform: `translateX(${(1 - s) * 60 * K}px)`,
            display: "flex", alignItems: "center", justifyContent: "center",
            // same edge-free ground as LogoDrop
            background: "radial-gradient(ellipse 50% 50% at 50% 50%,"
                      + " rgba(5,4,4,.62) 0%, rgba(5,4,4,.42) 46%,"
                      + " rgba(5,4,4,.14) 76%, rgba(5,4,4,0) 100%)",
          }}>
            <Img src={staticFile(l.src)}
                 style={{width: `${(l.scale ?? 1) * 80}%`, height: "70%",
                         objectFit: "contain"}} />
            {l.caption ? (
              <div style={{
                position: "absolute", left: 0, bottom: -8 * K, width: "100%",
                textAlign: "center",
                font: `700 ${36 * K}px ${FONT_BODY}`, letterSpacing: 8 * K,
                color: C.accentLit, textTransform: "uppercase",
                textShadow: `0 ${3 * K}px ${26 * K}px rgba(5,4,4,.92)`,
              }}>{l.name}</div>
            ) : null}
          </div>
        );
      })}
    </AbsoluteFill>
  );
};
