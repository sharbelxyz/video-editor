import React from "react";
import {AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig} from "remotion";
import {C, FONT_BODY, FONT_HEAD} from "./theme";
import {safeX} from "./stillsafe";

/**
 * The video's central image: a prompt is a line, a loop is a cycle.
 *
 * REBUILT to be bright and dimensional. The first version was a thin red ring
 * on flat black and the presenter's note was exact - "brighter, not as
 * depressing, easy to look at, fascinating". What changed:
 *
 *  - the ring is now a TILTED disc, not a flat circle, so the scene has a
 *    horizon and a sense of depth
 *  - a warm gradient field and a bloom behind the disc lift the whole frame off
 *    black, which is what "bright" actually means here - the ink stays, but it
 *    is lit rather than empty
 *  - the stations are glass tiles (blur + inner light + a rim) rather than
 *    hairline dots, so they read as objects
 *  - a lit particle travels the ring continuously, which is the thing that
 *    makes it fascinating rather than static: the eye follows it round and the
 *    loop reads as running
 *
 * Composed around the live camera bubble on the right (x >= 2560), so the disc
 * is centred on the usable stage, never on 1920. lessons.md 51.
 */
export type LoopRingProps = {
  beats: {
    ring: number; goal: number; work: number; verify: number;
    exit: number; blocked: number; approval: number;
  };
};

const W = 3840, H = 2160;
const SAFE_X = safeX(2560);
const CX = Math.round(SAFE_X / 2) + 40;
const CY = 980;
const R = 600;
const TILT = 0.42;            // vertical squash: the disc is seen from above

const STATIONS = [
  {key: "goal", label: "GOAL", sub: "what done means", a: -90},
  {key: "work", label: "WORK", sub: "the execution skill", a: 30},
  {key: "verify", label: "VERIFY", sub: "tests, rubric, checks", a: 150},
] as const;

const pt = (a: number, r = R) => [
  CX + r * Math.cos((a * Math.PI) / 180),
  CY + r * TILT * Math.sin((a * Math.PI) / 180),
];

export const LoopRing: React.FC<LoopRingProps> = ({beats}) => {
  const frame = useCurrentFrame();
  const {fps, durationInFrames} = useVideoConfig();
  const t = frame / fps;

  const ease = (x: number) => (x < 0.5 ? 4 * x ** 3 : 1 - Math.pow(-2 * x + 2, 3) / 2);
  const at = (b: number, dur = 0.55) =>
    ease(interpolate(t, [b, b + dur], [0, 1], {extrapolateLeft: "clamp", extrapolateRight: "clamp"}));

  const ring = at(beats.ring, 1.15);
  // NO FADE-OUT ON THE ROOT.
  //
  // This is an OPAQUE, full-frame b-roll scene: it REPLACES the picture, so
  // there is nothing underneath it to dissolve into. Fading the root to
  // transparent therefore renders as a fade to BLACK - the presenter saw the
  // frame go pitch black before cutting back to camera. The cut itself is the
  // transition (the skill's own hook rule: never fade out, cut). `out` is kept
  // for INNER elements that legitimately leave, not for the scene.

  // the travelling light: one full lap every 3.4s once the ring exists
  const lap = ((t - beats.ring) / 3.4) % 1;
  const [px, py] = pt(-90 + lap * 360);

  return (
    <AbsoluteFill>
      {/* LIT FIELD. Ink stays the base, but a warm pool behind the disc and a
          cool one top-left stop the frame reading as an empty black plate. */}
      <AbsoluteFill style={{
        background:
          `radial-gradient(125% 95% at 34% 44%, #4A2018 0%, #24100E 40%, #0B0606 76%),` +
          `radial-gradient(60% 50% at 8% 8%, rgba(90,120,160,.16) 0%, transparent 60%)`,
      }} />
      <AbsoluteFill style={{opacity: 0.05}}>
        <svg viewBox={`0 0 ${W} ${H}`} style={{width: "100%", height: "100%"}}>
          <defs>
            <pattern id="lh" width="26" height="26" patternUnits="userSpaceOnUse"
                     patternTransform="rotate(45)">
              <line x1="0" y1="0" x2="0" y2="26" stroke={C.paper} strokeWidth="3" />
            </pattern>
          </defs>
          <rect width={W} height={H} fill="url(#lh)" />
        </svg>
      </AbsoluteFill>

      <svg viewBox={`0 0 ${W} ${H}`} style={{width: "100%", height: "100%", position: "absolute"}}>
        <defs>
          <radialGradient id="bloom" cx="50%" cy="50%">
            <stop offset="0%" stopColor="#FF6A4A" stopOpacity="0.55" />
            <stop offset="55%" stopColor={C.accent} stopOpacity="0.22" />
            <stop offset="100%" stopColor={C.ink} stopOpacity="0" />
          </radialGradient>
          <linearGradient id="ringgrad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#FF8A66" />
            <stop offset="45%" stopColor={C.accentLit} />
            <stop offset="100%" stopColor="#B01018" />
          </linearGradient>
          <filter id="soft"><feGaussianBlur stdDeviation="26" /></filter>
        </defs>

        {/* bloom behind the disc */}
        <ellipse cx={CX} cy={CY} rx={R * 1.9} ry={R * TILT * 2.6}
                 fill="url(#bloom)" opacity={ring} />

        {/* the disc floor, so the ring sits ON something */}
        <ellipse cx={CX} cy={CY} rx={R} ry={R * TILT}
                 fill="rgba(255,255,255,.022)"
                 stroke="rgba(255,255,255,.10)" strokeWidth={3} opacity={ring} />
        {/* concentric guides, very faint - depth cue */}
        {[0.62, 0.34].map((k) => (
          <ellipse key={k} cx={CX} cy={CY} rx={R * k} ry={R * TILT * k}
                   fill="none" stroke="rgba(255,255,255,.06)" strokeWidth={2} opacity={ring} />
        ))}

        {/* the ring itself, drawn as a tilted ellipse with a gradient stroke */}
        <ellipse
          cx={CX} cy={CY} rx={R} ry={R * TILT}
          fill="none" stroke="url(#ringgrad)" strokeWidth={13} strokeLinecap="round"
          strokeDasharray={2 * Math.PI * ((R + R * TILT) / 2)}
          strokeDashoffset={2 * Math.PI * ((R + R * TILT) / 2) * (1 - ring)}
          filter="url(#soft)" opacity={0.85}
        />
        <ellipse
          cx={CX} cy={CY} rx={R} ry={R * TILT}
          fill="none" stroke="url(#ringgrad)" strokeWidth={7} strokeLinecap="round"
          strokeDasharray={2 * Math.PI * ((R + R * TILT) / 2)}
          strokeDashoffset={2 * Math.PI * ((R + R * TILT) / 2) * (1 - ring)}
        />

        {/* the travelling light - the thing that makes it read as RUNNING */}
        {ring > 0.98 && (
          <>
            <circle cx={px} cy={py} r={64} fill={C.accentLit} opacity={0.30} filter="url(#soft)" />
            <circle cx={px} cy={py} r={15} fill="#FFD9CE" />
            <circle cx={px} cy={py} r={30} fill="none" stroke="#FFB4A2" strokeWidth={3} opacity={0.6} />
          </>
        )}
      </svg>

      {/* glass station tiles */}
      {STATIONS.map((s) => {
        const p = at(beats[s.key as "goal" | "work" | "verify"], 0.5);
        if (p < 0.01) return null;
        const [x, y] = pt(s.a);
        const isTop = s.a === -90;
        const onLeft = Math.cos((s.a * Math.PI) / 180) < -0.3;
        // Push the tile OUTSIDE the disc. With the ring tilted, the left and
        // right stations sit only ~120px below centre, so a tile centred on the
        // point covered the "THE LOOP" lockup entirely.
        const left = isTop ? x - 250 : (onLeft ? x - 540 : x + 40);
        const top = isTop ? y - 300 : y - 120;
        return (
          <div key={s.key} style={{
            position: "absolute",
            left, top,
            width: 500,
            display: "flex", flexDirection: "column",
            alignItems: "center",
            opacity: p,
            transform: `translateY(${((1 - p) * 24).toFixed(1)}px) scale(${(0.9 + p * 0.1).toFixed(3)})`,
          }}>
            <div style={{
              padding: "22px 40px 26px",
              background: "linear-gradient(160deg, rgba(255,255,255,.16), rgba(255,255,255,.05))",
              backdropFilter: "blur(22px)",
              border: "2px solid rgba(255,255,255,.28)",
              boxShadow: "0 26px 70px rgba(0,0,0,.5), inset 0 2px 0 rgba(255,255,255,.35)",
              textAlign: "center",
            }}>
              <div style={{
                fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 88, lineHeight: "92px",
                color: C.paper, letterSpacing: "-.01em",
                textShadow: "0 4px 30px rgba(0,0,0,.7)",
              }}>{s.label}</div>
              <div style={{
                fontFamily: FONT_BODY, fontSize: 27, letterSpacing: ".16em",
                textTransform: "uppercase", color: "rgba(255,255,255,.78)", marginTop: 8,
              }}>{s.sub}</div>
            </div>
          </div>
        );
      })}

      {/* the centre */}
      <div style={{
        position: "absolute", left: CX - 460, top: CY - 92, width: 920,
        textAlign: "center", opacity: at(beats.ring + 0.35, 0.5),
      }}>
        <div style={{
          fontFamily: FONT_BODY, fontSize: 30, letterSpacing: ".34em",
          textTransform: "uppercase", color: "#FFB4A2",
        }}>one prompt</div>
        <div style={{
          fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 132, lineHeight: "136px",
          color: C.paper, marginTop: 10,
          textShadow: "0 8px 50px rgba(0,0,0,.75)",
        }}>THE LOOP</div>
      </div>

      {/* the three exits */}
      <div style={{
        position: "absolute", left: 190, top: 1770,
        fontFamily: FONT_BODY, fontSize: 32, letterSpacing: ".26em",
        textTransform: "uppercase", color: "rgba(255,255,255,.6)",
        opacity: at(beats.exit - 0.15, 0.4),
      }}>it only comes back when</div>
      <div style={{
        position: "absolute", left: 190, top: 1856, display: "flex", gap: 30,
      }}>
        {[{k: "exit", label: "DONE"}, {k: "blocked", label: "BLOCKED"},
          {k: "approval", label: "NEEDS APPROVAL"}].map((e) => {
          const p = at(beats[e.k as "exit" | "blocked" | "approval"], 0.4);
          return (
            <div key={e.k} style={{
              opacity: p,
              transform: `translateY(${((1 - p) * 20).toFixed(1)}px)`,
              background: "linear-gradient(160deg, rgba(255,255,255,.14), rgba(255,255,255,.04))",
              backdropFilter: "blur(18px)",
              border: `2px solid ${C.accentLit}`,
              boxShadow: `0 0 34px ${C.accent}55, inset 0 2px 0 rgba(255,255,255,.3)`,
              padding: "24px 40px",
            }}>
              <div style={{
                fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 54, color: C.paper,
              }}>{e.label}</div>
            </div>
          );
        })}
      </div>
    </AbsoluteFill>
  );
};
