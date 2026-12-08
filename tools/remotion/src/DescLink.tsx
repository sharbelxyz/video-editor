// THE LINK-IN-DESCRIPTION PLATE, with the chevrons that keep scrolling down.
//
// The review note at 14:19: "that's not the same link in the description animation we
// used in other videos" - this is that one, rebuilt from a frame of the Hermes
// video (13:00). Four parts, and each one is doing a job:
//
//   * A BLACK PLATE, bottom centre, under the presenter's face. Not a lower third pinned to
//     a corner: it sits on the centre line because the eye is already there.
//   * A RED SPINE down its left edge. The brand's rule lockup, and it stops the
//     plate reading as a generic caption bar.
//   * THE DESTINATION, set large in the head face. This is the payload - the
//     thing the viewer is meant to read and remember - so it gets the size.
//   * "LINK IN THE DESCRIPTION" under it, small, red, widely tracked. It says
//     where to go; the line above says where you end up.
//
// AND THE CHEVRONS NEVER STOP. They fall continuously, on a loop, for the whole
// time the plate is up: `(t * SPEED + i * GAP) % SPAN`, so the column has no
// beginning and no end and no element ever "arrives". That is the entire point
// of the motion - a chevron that animates in once and settles is a decoration,
// while a chevron that keeps falling is an instruction to keep looking down. It
// is also why the fade is positional rather than timed: each chevron dims as it
// approaches either edge of its clip, so the loop has no visible seam.
import React from "react";
import {AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig} from "remotion";
import {C, FONT_HEAD, FONT_BODY} from "./theme";

const ease = (x: number) => (x < 0.5 ? 4 * x ** 3 : 1 - Math.pow(-2 * x + 2, 3) / 2);

export type DescLinkProps = {
  /** the destination, exactly as the viewer should type it */
  url: string;
  /** the line underneath */
  label?: string;
};

/** One falling chevron. */
const Chevron: React.FC<{y: number; op: number; k: number}> = ({y, op, k}) => (
  <svg width={92 * k} height={52 * k} viewBox="0 0 92 52"
       style={{position: "absolute", left: 0, top: y, opacity: op}}>
    <path d="M6 8 L46 40 L86 8" fill="none" stroke={C.accentLit}
          strokeWidth="15" strokeLinecap="square" strokeLinejoin="miter" />
  </svg>
);

export const DescLink: React.FC<DescLinkProps> = ({
  url, label = "Link in the description",
}) => {
  const frame = useCurrentFrame();
  const {fps, durationInFrames, width} = useVideoConfig();
  const t = frame / fps;
  const k = width / 3840;

  const IN = spring({frame, fps, config: {damping: 20, mass: 0.8, stiffness: 160}});
  const OUT = 1 - ease(interpolate(frame, [durationInFrames - 20, durationInFrames - 7],
    [0, 1], {extrapolateLeft: "clamp", extrapolateRight: "clamp"}));
  const on = Math.min(IN * 1.3, OUT);
  if (on <= 0.004) return null;

  // ── the plate, measured off the reference frame ──────────────────────
  const PW = 2540 * k, PH = 300 * k;
  const BOTTOM = 238 * k;

  // ── the chevron loop ────────────────────────────────────────────────
  const N = 3, GAP = 74, SPAN = N * GAP, SPEED = 96;   // px/s, at 4K
  const CLIP_H = 196;

  return (
    <AbsoluteFill>
      <div style={{
        position: "absolute", left: "50%", bottom: BOTTOM,
        width: PW, height: PH,
        transform: `translateX(-50%) translateY(${((1 - IN) * 52 * k).toFixed(1)}px)`,
        opacity: on,
        background: "#000",
        boxShadow: `0 ${18 * k}px ${70 * k}px rgba(0,0,0,.72)`,
        display: "flex", alignItems: "center",
      }}>
        {/* the spine */}
        <div style={{
          width: 18 * k, height: "100%", background: C.accent, flex: "0 0 auto",
        }} />

        {/* the destination, and where to find it */}
        <div style={{flex: "1 1 auto", paddingLeft: 62 * k, minWidth: 0}}>
          <div style={{
            // FIT THE DESTINATION TO THE PLATE. A fixed 132px holds ~27
            // characters; a real share link can run to 45+ and was clipped
            // mid-word behind the chevrons. ~0.64em per glyph in this face.
            fontFamily: FONT_HEAD, fontWeight: 900,
            fontSize: Math.min(132, 2200 / (Math.max(1, url.length) * 0.64)) * k,
            lineHeight: `${140 * k}px`, color: C.paper, letterSpacing: "-0.02em",
            whiteSpace: "nowrap", overflow: "hidden", textOverflow: "clip",
          }}>{url}</div>
          <div style={{
            marginTop: 14 * k,
            fontFamily: FONT_BODY, fontWeight: 800, fontSize: 50 * k,
            letterSpacing: ".30em", textTransform: "uppercase", color: C.accentLit,
          }}>{label}</div>
        </div>

        {/* the chevrons, falling forever */}
        <div style={{
          position: "relative", flex: "0 0 auto",
          width: 92 * k, height: CLIP_H * k,
          marginRight: 150 * k, overflow: "hidden",
        }}>
          {Array.from({length: N + 1}).map((_, i) => {
            const y = ((t * SPEED + i * GAP) % SPAN) - GAP;
            // dim towards both edges of the clip so the loop has no seam
            const f = Math.max(0, Math.min(1, y / (CLIP_H - 52)));
            const op = Math.sin(Math.PI * Math.max(0, Math.min(1, f))) ** 0.6;
            return <Chevron key={i} y={y * k} op={op} k={k} />;
          })}
        </div>
      </div>
    </AbsoluteFill>
  );
};
