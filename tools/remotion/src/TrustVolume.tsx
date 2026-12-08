// 1:11 - "There are three pillars your agent runs on... those three numbers
// don't add up, they MULTIPLY. So the smallest one decides everything."
//
// The previous version was a spreadsheet: three boxes and a + that rotated to
// an x. It captioned the argument instead of showing it. This shows it.
//
// THE OBJECT IS A VOLUME. Three edges - work, trust, autonomy - meet at one
// corner, and the solid they span IS the product. Lay them flat and they read
// as a sum, three lengths side by side. Stand them up and they read as a
// product, and the moment they do the shape gives the argument away for free:
// trust is short, so the solid is a WAFER. Then work grows - the presenter says more
// skills made it worse - and the wafer just gets LONGER. It never gets bigger.
// You cannot argue with the shape.
//
// Built the way TheGrind is built, which is the only reason that one works:
// ONE continuous quantity drives the frame (`stand`, 0 = flat, 1 = solid), and
// everything else is derived from it or from its rate - the projection, the
// fill light, the glow radius, the operator glyphs, the label opacity. Nothing
// is tuned independently, so nothing can drift out of step with anything else.
// Plus a slow push, and a landing rather than a cut.
import React from "react";
import {AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig} from "remotion";
import {C, FONT_BODY, FONT_HEAD} from "./theme";
import {safeX} from "./stillsafe";

export type TrustVolumeProps = {
  eyebrow: string;
  items: {n: string; label: string; unit: number}[];   // unit: 0..1, the edge length
  /** [edge1, edge2, edge3, laidOutAsASum, standsUpAsAProduct] seconds */
  beats?: number[];
  /** seconds at which the work edge starts growing and the point lands */
  growAt?: number;
};

const SAFE_X = safeX(2784);                 // the camera bubble owns everything right of this
const CX = SAFE_X / 2 + 40, CY = 1330;
const EDGE = 780;                    // a full-length edge, in px
const easeOut = (x: number) => 1 - Math.pow(1 - x, 3);
const easeIO = (x: number) => (x < 0.5 ? 4 * x ** 3 : 1 - Math.pow(-2 * x + 2, 3) / 2);

/** Isometric-ish projection. `s` (0..1) stands the solid up: at s=0 the three
 *  axes lie flat on one line and the thing reads as a SUM; at s=1 they are three
 *  directions in space and it reads as a PRODUCT. One parameter, both readings. */
const proj = (x: number, y: number, z: number, s: number) => {
  const a = (Math.PI / 180) * (30 * s);
  const px = (x - z * Math.cos(a)) * 1;
  const py = (-y * (0.35 + 0.65 * s) + z * Math.sin(a)) * 1;
  return [CX + px, CY + py] as const;
};

export const TrustVolume: React.FC<TrustVolumeProps> = ({
  eyebrow, items, beats, growAt,
}) => {
  const frame = useCurrentFrame();
  const {fps, durationInFrames} = useVideoConfig();
  const t = frame / fps;
  const DUR = durationInFrames / fps;
  const B = beats && beats.length >= 5 ? beats : [0.5, 2.5, 4.5, 9.0, 11.5];
  const GROW = growAt ?? Math.min(B[4] + 1.6, DUR - 2.2);

  // ── THE ONE QUANTITY. Everything below is derived from it. ────────────
  const stand = easeIO(interpolate(t, [B[4], B[4] + 1.35], [0, 1],
    {extrapolateLeft: "clamp", extrapolateRight: "clamp"}));
  const dt = 1 / fps;
  const standAt = (x: number) => easeIO(interpolate(x, [B[4], B[4] + 1.35], [0, 1],
    {extrapolateLeft: "clamp", extrapolateRight: "clamp"}));
  const rate = Math.abs((standAt(t + dt) - standAt(t - dt)) / (2 * dt));   // 1/s

  // work grows late, and the solid does NOT grow with it - that is the point
  const grow = easeOut(interpolate(t, [GROW, GROW + 1.7], [0, 1],
    {extrapolateLeft: "clamp", extrapolateRight: "clamp"}));

  // each edge arrives on its own word
  const on = items.map((_, i) => easeOut(interpolate(t, [B[i], B[i] + 0.55], [0, 1],
    {extrapolateLeft: "clamp", extrapolateRight: "clamp"})));
  // the + signs, while it is still a sum
  const plus = interpolate(t, [B[3], B[3] + 0.4, B[4], B[4] + 0.5], [0, 1, 1, 0],
    {extrapolateLeft: "clamp", extrapolateRight: "clamp"});

  const len = items.map((it, i) =>
    EDGE * it.unit * on[i] * (i === 0 ? 1 + grow * 1.05 : 1));
  const [w, h, d] = len;
  // the solid's actual volume, normalised - the number the argument is about
  const vol = (w * h * d) / (EDGE ** 3);
  const heat = Math.min(1, stand * 0.75 + rate * 0.12);
  const push = interpolate(t, [0, 2.0, B[4], DUR], [1.05, 1.0, 1.0, 1.035],
    {extrapolateLeft: "clamp", extrapolateRight: "clamp"});
  const intro = easeOut(interpolate(t, [0, 0.6], [0, 1],
    {extrapolateLeft: "clamp", extrapolateRight: "clamp"}));

  // the eight corners of the solid, projected
  const P = (i: number, j: number, k: number) => proj(i * w, j * h, k * d, stand);
  const face = (pts: (readonly [number, number])[]) =>
    pts.map((p) => p.join(",")).join(" ");

  const smallest = items.reduce((m, it, i) => (len[i] < len[m] ? i : m), 0);
  const verdictOn = easeOut(interpolate(t, [GROW + 1.1, GROW + 1.8], [0, 1],
    {extrapolateLeft: "clamp", extrapolateRight: "clamp"}));

  return (
    <AbsoluteFill style={{opacity: intro}}>
      <div style={{position: "absolute", left: 190, top: 250}}>
        <div style={{fontFamily: FONT_BODY, fontSize: 36, fontWeight: 800,
                     letterSpacing: ".26em", textTransform: "uppercase",
                     color: C.accentLit}}>{eyebrow}</div>
        <div style={{fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 116,
                     color: C.paper, letterSpacing: -2, marginTop: 14}}>
          THEY MULTIPLY
        </div>
      </div>

      <div style={{position: "absolute", inset: 0,
                   transform: `scale(${push.toFixed(4)})`,
                   transformOrigin: `${CX}px ${CY}px`}}>
        <svg width={SAFE_X} height={2160} viewBox={`0 0 ${SAFE_X} 2160`}>
          <defs>
            <filter id="tvGlow" x="-70%" y="-70%" width="240%" height="240%">
              <feGaussianBlur stdDeviation={14 + heat * 30} result="b" />
              <feMerge>
                <feMergeNode in="b" /><feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
            <linearGradient id="tvFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={C.accent} stopOpacity={0.10 + vol * 0.72} />
              <stop offset="100%" stopColor={C.accentDeep} stopOpacity={0.04 + vol * 0.5} />
            </linearGradient>
          </defs>

          {/* the solid. At stand=0 these faces are degenerate, so the shape
              literally IS the three lengths lying in a row. */}
          {stand > 0.001 && (
            <g opacity={stand}>
              <polygon points={face([P(0,0,0), P(1,0,0), P(1,1,0), P(0,1,0)])}
                       fill="url(#tvFill)" />
              <polygon points={face([P(0,0,1), P(1,0,1), P(1,1,1), P(0,1,1)])}
                       fill="url(#tvFill)" />
              <polygon points={face([P(1,0,0), P(1,0,1), P(1,1,1), P(1,1,0)])}
                       fill="url(#tvFill)" />
              <polygon points={face([P(0,1,0), P(1,1,0), P(1,1,1), P(0,1,1)])}
                       fill="url(#tvFill)" opacity={0.85} />
              {[[0,0],[1,0],[0,1],[1,1]].map(([i,j],n)=>(
                <line key={n} x1={P(i,j,0)[0]} y1={P(i,j,0)[1]}
                      x2={P(i,j,1)[0]} y2={P(i,j,1)[1]}
                      stroke={C.accentLit} strokeWidth={3} opacity={0.5 * stand} />
              ))}
            </g>
          )}

          {/* the three edges, each drawn on its own word and never hidden */}
          {items.map((it, i) => {
            if (on[i] < 0.01) return null;
            const a = proj(0, 0, 0, stand);
            const b = i === 0 ? proj(w, 0, 0, stand)
                   : i === 1 ? proj(0, h, 0, stand)
                             : proj(0, 0, d, stand);
            const isSmall = i === smallest && verdictOn > 0.2;
            return (
              <g key={i}>
                <line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]}
                      stroke={isSmall ? C.accentLit : C.paper}
                      strokeWidth={isSmall ? 16 : 10} strokeLinecap="round"
                      filter={isSmall ? "url(#tvGlow)" : undefined} />
                <circle cx={b[0]} cy={b[1]} r={12} fill={C.paper} />
              </g>
            );
          })}
          <circle cx={proj(0,0,0,stand)[0]} cy={proj(0,0,0,stand)[1]} r={16}
                  fill={C.accentLit} filter="url(#tvGlow)" />
        </svg>
      </div>

      {/* the operators, only while it is still being read as a sum */}
      {plus > 0.01 && [0, 1].map((i) => {
        const p = proj((i === 0 ? w : w + h) * 0.5 + (i === 0 ? 0 : w * 0.5), 0, 0, 0);
        return (
          <div key={i} style={{position: "absolute", left: p[0] - 34, top: CY - 40,
                               opacity: plus, fontFamily: FONT_HEAD, fontWeight: 900,
                               fontSize: 86, color: C.paper}}>+</div>
        );
      })}

      {/* labels, pinned to their own edge end */}
      {items.map((it, i) => {
        if (on[i] < 0.05) return null;
        const b = i === 0 ? proj(w, 0, 0, stand)
               : i === 1 ? proj(0, h, 0, stand)
                         : proj(0, 0, d, stand);
        const isSmall = i === smallest && verdictOn > 0.2;
        return (
          <div key={i} style={{
            position: "absolute", left: b[0] + (i === 2 ? -300 : 34),
            top: b[1] + (i === 1 ? -108 : 26), width: 460,
            opacity: on[i] * (isSmall ? 1 : 1 - verdictOn * 0.55),
          }}>
            <div style={{fontFamily: FONT_BODY, fontSize: 28, fontWeight: 800,
                         letterSpacing: ".22em",
                         color: isSmall ? C.accentLit : C.mute}}>{it.n}</div>
            <div style={{fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 44,
                         lineHeight: 1.1, marginTop: 6,
                         color: isSmall ? C.paper : "rgba(250,250,250,.75)"}}>
              {it.label}
            </div>
          </div>
        );
      })}

      {verdictOn > 0.01 && (
        <div style={{position: "absolute", left: 190, top: 1830, opacity: verdictOn}}>
          <div style={{display: "inline-block", background: C.accent,
                       padding: "22px 50px", fontFamily: FONT_HEAD, fontWeight: 900,
                       fontSize: 66, color: C.paper}}>
            THE SMALLEST ONE DECIDES EVERYTHING
          </div>
        </div>
      )}
    </AbsoluteFill>
  );
};
