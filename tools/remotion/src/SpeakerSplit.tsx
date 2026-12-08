// TRANSCRIPTION, AND THEN THE THING NOBODY ELSE GIVES YOU FOR FREE.
//
// The only section of this film with no screen recording behind it, so the
// argument has to be carried by the graphic: an hour of audio runs past at many
// times real time, words fall out of it with their timestamps attached, and
// then the whole stream SEPARATES INTO TWO SPEAKERS. Diarisation is the paid
// feature everywhere else, so the split is the payoff and it happens last.
//
// ONE CONTINUOUS QUANTITY (lessons 172): the playhead. The bars' amplitude,
// which words exist, the elapsed readout, how far the two bands have pulled
// apart and the slow push on the whole frame are all read off it. Nothing here
// animates an entrance and then sits still.
//
// The first version of this was rejected against its own still: two thin lines
// of bars in the left half, the speaker labels sitting ON the wave, and 84% of
// the frame near-black. "Fill the frame" is a standing note, and a diagram that
// occupies a third of the stage is the shape that keeps earning it.
import React from "react";
import {AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig} from "remotion";
import {C, FONT_HEAD, FONT_BODY} from "./theme";
import {safeX} from "./stillsafe";

const W = 3840, H = 2160;
// The camera bubble's left edge. Everything draws inside it.
const SAFE_X = safeX(2740);
const LX = 200;
const MONO = 'ui-monospace, SFMono-Regular, Menlo, "Roboto Mono", monospace';
const ease = (x: number) => (x < 0.5 ? 4 * x ** 3 : 1 - Math.pow(-2 * x + 2, 3) / 2);

// the stream's geometry
const TRACK_L = 700;
const TRACK_R = SAFE_X - 40;
const TRACK_W = TRACK_R - TRACK_L;
const MID = 1150;              // the unified stream's centre line
const SPREAD = 330;            // how far each band travels once it separates
const BARS = 96;

export type SpeakerSplitProps = {
  eyebrow: string;
  /** the headline multiple, e.g. "70x REAL TIME" */
  speed: string;
  /** two speaker labels */
  speakers: [string, string];
  /** the words that land, each tagged with which speaker said it */
  words: {t: string; who: 0 | 1}[];
  /** seconds into the slot for: the stream running, the words landing, the split */
  beats?: [number, number, number];
  /** the line under the split */
  verdict?: string;
};

/** A deterministic pseudo-wave. Math.random would differ on every frame, and a
 *  wave that reshuffles itself reads as static rather than as audio. */
const amp = (i: number) => {
  const s = Math.sin(i * 12.9898 + 4.1) * 43758.5453;
  const t = Math.sin(i * 0.31) * 0.5 + 0.5;
  return 0.34 + (s - Math.floor(s)) * 0.42 + t * 0.24;
};
/** Which speaker owns bar i. Runs in stretches, the way a conversation does. */
const owner = (i: number): 0 | 1 => (Math.floor(i / 11) % 2 === 0 ? 0 : 1);

export const SpeakerSplit: React.FC<SpeakerSplitProps> = ({
  eyebrow, speed, speakers, words, beats = [0.25, 1.1, 4.4], verdict,
}) => {
  const frame = useCurrentFrame();
  const {fps, durationInFrames} = useVideoConfig();
  const t = frame / fps;
  const at = (b: number, d = 0.5) =>
    ease(interpolate(t, [b, b + d], [0, 1], {extrapolateLeft: "clamp", extrapolateRight: "clamp"}));

  const head = spring({frame, fps, config: {damping: 20, mass: 0.8, stiffness: 130}});

  // ── THE PLAYHEAD. Everything below is derived from this. ──────────────
  const total = durationInFrames / fps;
  const run = interpolate(t, [beats[0], beats[2] - 0.35], [0, 1],
    {extrapolateLeft: "clamp", extrapolateRight: "clamp"});
  const split = at(beats[2], 1.1);
  // a slow push that never stops, so the end state is still moving
  const push = 1 + interpolate(t, [0, total], [0, 0.035],
    {extrapolateLeft: "clamp", extrapolateRight: "clamp"});

  const playX = TRACK_L + run * TRACK_W;
  const gap = SPREAD * split;

  const landed = words.map((_, i) => {
    const own = beats[1] + i * ((beats[2] - 0.5 - beats[1]) / Math.max(1, words.length));
    return at(own, 0.30);
  });

  const HOT = C.accent, COLD = "#2E6BE0", COLD_LIT = "#7FB0FF";

  return (
    <AbsoluteFill style={{backgroundColor: C.ink}}>
      {/* the brand's diagonal hatch, plus one organic red blob for weight */}
      <AbsoluteFill style={{opacity: 0.42}}>
        <svg viewBox={`0 0 ${W} ${H}`} style={{width: "100%", height: "100%"}}>
          <defs>
            <pattern id="ssh" width="38" height="38" patternTransform="rotate(45)"
                     patternUnits="userSpaceOnUse">
              <line x1="0" y1="0" x2="0" y2="38" stroke={C.accentHatch} strokeWidth="11" />
            </pattern>
            <radialGradient id="ssg" cx="0.16" cy="0.22" r="0.62">
              <stop offset="0%" stopColor={C.accentDeep} stopOpacity="0.95" />
              <stop offset="100%" stopColor={C.accentDeep} stopOpacity="0" />
            </radialGradient>
          </defs>
          <rect width={W} height={H} fill="url(#ssh)" />
          <rect width={W} height={H} fill="url(#ssg)" />
        </svg>
      </AbsoluteFill>

      <AbsoluteFill style={{transform: `scale(${push.toFixed(4)})`, transformOrigin: "34% 52%"}}>
        {/* ── the top band, full width of the stage ─────────────────── */}
        <div style={{position: "absolute", left: LX, top: 210, opacity: head}}>
          <div style={{
            fontFamily: FONT_BODY, fontSize: 40, fontWeight: 800,
            letterSpacing: `${(0.34 + (1 - head) * 0.2).toFixed(3)}em`,
            textTransform: "uppercase", color: C.accentLit, marginBottom: 26,
          }}>{eyebrow}</div>
          <div style={{
            fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 196, lineHeight: "182px",
            color: C.paper, letterSpacing: "-0.035em",
            textShadow: "0 8px 44px rgba(0,0,0,.9)",
          }}>{speed}</div>
        </div>

        {/* the readout, right-aligned inside the stage so the band is full */}
        <div style={{
          position: "absolute", right: W - SAFE_X + 40, top: 236, textAlign: "right",
          opacity: head, fontFamily: MONO, fontVariantNumeric: "tabular-nums",
        }}>
          <div style={{fontSize: 46, color: "rgba(250,250,250,.50)", letterSpacing: ".04em"}}>
            {`00:${String(Math.floor(run * 59)).padStart(2, "0")}`}
            <span style={{color: "rgba(250,250,250,.24)"}}> / 01:00</span>
          </div>
          <div style={{
            fontSize: 92, color: C.accentLit, fontWeight: 700, marginTop: 6,
            textShadow: `0 0 40px ${C.accent}55`,
          }}>{(run * 0.86).toFixed(2)}s</div>
          <div style={{
            fontFamily: FONT_BODY, fontSize: 26, fontWeight: 800, letterSpacing: ".28em",
            textTransform: "uppercase", color: "rgba(250,250,250,.42)", marginTop: 4,
          }}>to transcribe it</div>
        </div>

        {/* ── the stream ────────────────────────────────────────────── */}
        <svg viewBox={`0 0 ${W} ${H}`}
             style={{position: "absolute", inset: 0, width: "100%", height: "100%"}}>
          {Array.from({length: BARS}).map((_, i) => {
            const x = TRACK_L + (i / (BARS - 1)) * TRACK_W;
            const past = x <= playX;
            const a = amp(i);
            const who = owner(i);
            // Behind the head the audio has been RESOLVED: the bar shortens,
            // takes its speaker's colour, and travels to that speaker's band.
            const hgt = (past ? a * 300 : a * 560) * (0.3 + 0.7 * head);
            const y = MID + (past ? (who === 0 ? -gap : gap) : 0);
            const col = past ? (who === 0 ? HOT : COLD) : "rgba(250,250,250,.26)";
            return (
              <rect key={i} x={x - 15} y={y - hgt / 2} width={30} height={Math.max(6, hgt)}
                    fill={col} opacity={past ? 0.62 + 0.38 * split : 0.95} />
            );
          })}
          {/* the playhead, with a wide faint stroke for the glow rather than a
              drop-shadow filter, which is 20x slower at 3840x2160 */}
          {run > 0.001 && run < 0.999 && (
            <>
              <rect x={playX - 16} y={MID - 520} width={32} height={1040}
                    fill={C.accentLit} opacity={0.16} />
              <rect x={playX - 4} y={MID - 500} width={8} height={1000}
                    fill={C.paper} opacity={0.92} />
            </>
          )}
        </svg>

        {/* ── the words falling out, each on its speaker's band ──────── */}
        {words.map((w, i) => {
          const p = landed[i];
          if (p <= 0.01) return null;
          const x = TRACK_L + ((i + 0.5) / words.length) * TRACK_W;
          const lane = w.who === 0 ? -1 : 1;
          const y = MID + lane * (gap + 310);
          const hot = w.who === 0;
          return (
            <div key={i} style={{
              position: "absolute", left: x - 200, top: y - 52,
              width: 400, textAlign: "center",
              opacity: p,
              transform: `translateY(${((1 - p) * (lane * -46)).toFixed(1)}px)`,
            }}>
              <div style={{
                display: "inline-block",
                fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 62,
                padding: "12px 30px", color: C.paper,
                background: split > 0.12 ? (hot ? HOT : COLD) : "rgba(24,17,17,.96)",
                border: `4px solid ${split > 0.12 ? "transparent" : "rgba(250,250,250,.26)"}`,
                whiteSpace: "nowrap", letterSpacing: "-0.01em",
              }}>{w.t}</div>
              <div style={{
                fontFamily: MONO, fontSize: 30, color: "rgba(250,250,250,.44)", marginTop: 10,
                fontVariantNumeric: "tabular-nums",
              }}>{`0:${String(Math.floor((i / words.length) * 58)).padStart(2, "0")}`}</div>
            </div>
          );
        })}

        {/* ── the two speaker labels, in their OWN column ────────────
            They existed on top of the wave in the first version, which is the
            one thing a label must never do. */}
        {split > 0.02 && [0, 1].map((k) => (
          <div key={k} style={{
            position: "absolute", left: LX, top: MID - 66 + (k === 0 ? -gap : gap),
            width: TRACK_L - LX - 60,
            opacity: split,
            transform: `translateX(${((1 - split) * -80).toFixed(1)}px)`,
          }}>
            <div style={{
              width: 96, height: 10, marginBottom: 18,
              background: k === 0 ? HOT : COLD,
            }} />
            <div style={{
              fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 66, lineHeight: "62px",
              color: k === 0 ? C.accentLit : COLD_LIT, letterSpacing: "-0.015em",
              textTransform: "uppercase",
            }}>{speakers[k]}</div>
          </div>
        ))}

        {/* ── the verdict ───────────────────────────────────────────── */}
        {verdict && (
          <div style={{
            position: "absolute", left: LX, top: 1790, width: SAFE_X - LX - 40,
            opacity: at(beats[2] + 0.55, 0.55),
            fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 108, lineHeight: "108px",
            color: C.paper, letterSpacing: "-0.028em",
            textShadow: "0 8px 44px rgba(0,0,0,.9)",
          }}>
            <div style={{
              width: 140, height: 12, background: C.accent, marginBottom: 26,
              transform: `scaleX(${at(beats[2] + 0.45, 0.4).toFixed(3)})`,
              transformOrigin: "left",
            }} />
            {verdict}
          </div>
        )}
      </AbsoluteFill>

      {/* grain, so it sits in the same world as the framed captures */}
      <AbsoluteFill style={{
        opacity: 0.10, mixBlendMode: "overlay",
        backgroundImage:
          "url(\"data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='160' height='160'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='3' stitchTiles='stitch'/></filter><rect width='160' height='160' filter='url(%23n)'/></svg>\")",
        backgroundSize: "160px 160px",
      }} />
    </AbsoluteFill>
  );
};
