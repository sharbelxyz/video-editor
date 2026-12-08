// One logo, big, beside the presenter - never over the presenter.
//
// The presenter asked for this by name in three places: the Hermes mark when the presenter says "this
// is Hermes", and mem0's when the presenter names it. The rule attached to the request was
// "not on my face", so this lives in the RIGHT MARGIN, outside x 1280..2600  - 
// the head region verify_safe_zone protects - and place.py is told this is a
// "right" region overlay so it can share the frame with a bottom-band card.
//
// The mark arrives on a spring with a short rise and NOTHING ELSE. It does not
// spin, bounce or pulse: a logo that performs reads as an ad.
//
// It also carries no rule and no caption. Both were there on the first pass and
// both were cut on the review note - "remove the red line under the Hermes logo and
// remove FREE OPENSOURCE text under it", and the same for mem0's. The presenter is right:
// the presenter is SAYING "it's a free, open-source AI agent" over the top of it, so the
// caption was the third place that sentence appeared. `label` survives as an
// option for a mark that genuinely needs naming, and when it is absent the rule
// goes with it rather than floating under nothing.
import React from "react";
import {AbsoluteFill, Easing, Img, interpolate, spring, staticFile,
        useCurrentFrame, useVideoConfig} from "remotion";
import {C, FONT_BODY} from "./theme";

const ease = (x: number) => (x < 0.5 ? 4 * x ** 3 : 1 - Math.pow(-2 * x + 2, 3) / 2);

export const LogoDrop: React.FC<{
  src: string;
  label?: string;
  /** authored width of the mark, in 3840-space */
  width?: number;
  /** height of the mark's box, in 3840-space */
  height?: number;
  /** vertical centre of the block, in 3840-space */
  cy?: number;
}> = ({src, label, width = 1080, height = 620, cy = 900}) => {
  const frame = useCurrentFrame();
  const {fps, durationInFrames, width: W} = useVideoConfig();
  const K = W / 3840;

  const IN = spring({frame, fps, config: {damping: 20, mass: 0.9, stiffness: 150}});
  const OUT = ease(interpolate(frame, [durationInFrames - 18, durationInFrames - 5],
    [0, 1], {extrapolateLeft: "clamp", extrapolateRight: "clamp",
             easing: Easing.in(Easing.cubic)}));
  const on = IN * (1 - OUT);
  if (on <= 0.003) return null;

  const rule = label
    ? ease(interpolate(frame, [8, 30], [0, 1],
        {extrapolateLeft: "clamp", extrapolateRight: "clamp"})) * (1 - OUT)
    : 0;

  // RIGHT MARGIN. "In big" was the note, and the first pass drew a 320-tall
  // mark that read as an icon. A 1080x620 block at a 120 margin sits at
  // x 2640..3720, which still clears the protected head region (1280..2600)
  // by 40 - the size comes out of the empty right third, not out of the presenter's face.
  const right = 120;

  return (
    <AbsoluteFill>
      <div style={{
        position: "absolute", right: right * K, top: (cy - height / 2) * K,
        width: width * K, opacity: on,
        transform: `translateY(${(1 - IN) * 40 * K}px)`,
      }}>
        <div style={{
          height: height * K, display: "flex", alignItems: "center",
          justifyContent: "center",
        }}>
          {/* NO SCRIM BEHIND THE MARK. A radial dark ground was here to lift a
              white mark off a bright lamp, and on a light wall it read as a
              dirty smudge the size of the logo: "why is the drop shadow so ugly
              on this animation", on one logo mark. The shadow now follows the
              mark's own silhouette, soft and low, so it lifts without an edge. */}
          <Img src={staticFile(src)}
               style={{width: "86%", height: "84%", objectFit: "contain",
                       filter: `drop-shadow(0 ${14 * K}px ${34 * K}px rgba(5,4,4,.38))`}} />
        </div>
        {label ? (
          <div style={{
            height: 7 * K, background: C.accent, marginTop: 26 * K,
            transform: `scaleX(${rule})`, transformOrigin: "left",
          }} />
        ) : null}
        {label ? (
          <div style={{
            marginTop: 22 * K, font: `700 ${40 * K}px ${FONT_BODY}`,
            letterSpacing: 9 * K, color: C.accentLit, textTransform: "uppercase",
            textShadow: `0 ${3 * K}px ${30 * K}px rgba(5,4,4,.9)`,
            opacity: rule,
          }}>{label}</div>
        ) : null}
      </div>
    </AbsoluteFill>
  );
};
