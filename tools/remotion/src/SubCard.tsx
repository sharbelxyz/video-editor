import React from "react";
import {AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig} from "remotion";
import {C, FONT_BODY, FONT_HEAD} from "./theme";

/**
 * A SUBSECTION opener. Not a section card.
 *
 * The five demos inside "Get the most out of it, free" were being given the
 * same full section card as the five top-level sections, so the video read as
 * having ten sections instead of five. The review note: "this is a subsection, not a
 * new section, it should get a subsection animation, not count as an entire
 * section on its own."
 *
 * The mechanic the presenter described, and it is a good one: a number in a circle with
 * the subsection title beside it; the title fades away; the NUMBER STAYS in
 * the corner for as long as that subsection runs. So the viewer always knows
 * which of the five they are in without the video stopping to tell them again.
 *
 * ONE CONTINUOUS QUANTITY: `settle`, 0 while the opener is on screen and 1 once
 * the badge has taken its corner. It drives the travel, the shrink, the title's
 * exit and the badge's weight, so the card does not "end" - it demotes itself.
 *
 * ALPHA ADD-ON, and a long one: it lives for the whole subsection. Most of that
 * time it is a small badge on an otherwise empty frame, which is cheap to
 * encode and nearly free to look at. It is CHROME - it describes the video's
 * own structure rather than its content - so it is allowed over the screen
 * recordings, which is where these subsections actually happen.
 */
export type SubCardProps = {
  /** 1..5 */
  n: number;
  total: number;
  title: string;
  /** seconds into the slot at which the title leaves and the badge demotes */
  settleAt?: number;
  /** the small line above the title. "Setup" was the last video's word for its
   *  subsections; this one has examples and moves, so the noun is a prop. */
  kicker?: string;
};

// THE TITLE OPENS BOTTOM LEFT AND THE NUMBER DEMOTES IN PLACE.
//
// It used to open mid-left and travel to the TOP left, which put it over the
// app's own toolbar on every screen recording. That was fixed by sending it to
// the bottom RIGHT instead - and the presenter then failed all ten cards for it: "instead
// of taking the number 1 to the bottom right, which is quite the journey from
// the bottom left to the bottom right, you can move it to the bottom left.
// That way, it's a smaller journey. It's not dragged from left to right on the
// screen. It just goes a bit to the bottom."
//
// So persistent chrome SHRINKS AND SETTLES IN THE SAME COLUMN. The corner is
// the same x, a little lower. The open position also has to clear y=1560, the
// measured safe line below which an overlay can be covered by the presenter's head.
const OPEN_X = 210, OPEN_Y = 1600;
const CORNER_X = 210, CORNER_Y = 1928;
const R_OPEN = 100, R_CORNER = 52;

const ease = (x: number) => (x < 0.5 ? 4 * x ** 3 : 1 - Math.pow(-2 * x + 2, 3) / 2);

export const SubCard: React.FC<SubCardProps> = ({
  n, total, title, settleAt = 2.9, kicker = "Step",
}) => {
  const frame = useCurrentFrame();
  const {fps, durationInFrames} = useVideoConfig();
  const t = frame / fps;

  const inSpring = spring({frame, fps, config: {damping: 15, mass: 0.7, stiffness: 170}});
  // the one quantity: has the badge taken its corner yet
  const settle = ease(interpolate(t, [settleAt, settleAt + 0.72], [0, 1],
    {extrapolateLeft: "clamp", extrapolateRight: "clamp"}));

  const r = R_OPEN + (R_CORNER - R_OPEN) * settle;
  const cx = OPEN_X + (CORNER_X - OPEN_X) * settle;
  const cy = OPEN_Y + (CORNER_Y - OPEN_Y) * settle;
  const titleOn = (1 - ease(interpolate(t, [settleAt, settleAt + 0.38], [0, 1],
    {extrapolateLeft: "clamp", extrapolateRight: "clamp"}))) * inSpring;

  // AND IT LEAVES. On the last video this card ran the whole subsection, so it
  // never needed an exit. Here the user asked for it "just like the section title
  // animations", which arrive and go, so it fades on its own tail -- an alpha
  // overlay that simply stops is a pop on the cut.
  const out = 1 - ease(interpolate(frame, [durationInFrames - 16, durationInFrames - 4],
    [0, 1], {extrapolateLeft: "clamp", extrapolateRight: "clamp"}));

  return (
    <AbsoluteFill style={{opacity: out}}>
      {/* A SOFT WASH, BECAUSE THE BOTTOM LEFT OF THESE DEMOS IS WHITE.
          Measured on the delivered master at all five opens: luma 209, 239,
          252, 217, 82. White type with a soft shadow is legible over the presenter's
          camera and invisible over a white app pane, which is exactly where
          this card was asked to live. A masked radial wash carries its own
          ground without becoming a plate: no edge, no border, nothing to read
          as a box, and it leaves with the title rather than persisting.
          The falloff is in a mask/gradient, never a hard-edged rectangle. */}
      {/* THE WASH STARTS BELOW y=1560. It used to begin 300px above the card,
          which put painted ink at y=1339 and failed verify_graphics' placement
          line for all eight of these ("8 overlay(s) can be covered by the
          speaker") -- the card itself was always below the line; its backing
          was not. It is now the height of the text block it backs, which is all
          it was ever for. */}
      <div style={{
        position: "absolute", left: -260, top: OPEN_Y - 20,
        width: 2260, height: 560, opacity: titleOn,
        background:
          "radial-gradient(58% 62% at 34% 44%, rgba(4,3,3,.90) 0%, " +
          "rgba(4,3,3,.72) 42%, rgba(4,3,3,.34) 70%, rgba(4,3,3,0) 100%)",
        pointerEvents: "none",
      }} />

      {/* THE NUMBER, WHICH OUTLIVES THE TITLE - AND IT IS FILLED, NOT OUTLINED.
          Once it has demoted it is a 52px disc sitting on whatever the screen
          recording happens to be, which is usually a white app pane. An
          outlined ring at that size reads as a thin circle around a dark hole;
          a solid brand-red disc with white type reads as a badge. It keeps the
          outline while it is still LARGE, where the fill would be a slab. */}
      <div style={{
        position: "absolute", left: cx, top: cy,
        width: r * 2, height: r * 2, borderRadius: "50%",
        border: `${(6 - settle * 6).toFixed(1)}px solid ${C.accentLit}`,
        background: settle > 0.02
          ? `rgba(198,12,12,${(0.10 + settle * 0.90).toFixed(2)})`
          : "rgba(4,3,3,.34)",
        display: "flex", alignItems: "center", justifyContent: "center",
        opacity: Math.min(1, inSpring * 1.5),
        transform: `scale(${(0.7 + inSpring * 0.3).toFixed(3)})`,
        filter: `drop-shadow(0 ${(10 + settle * 4).toFixed(0)}px ${(30 - settle * 8).toFixed(0)}px rgba(0,0,0,.40))`,
      }}>
        <div style={{
          fontFamily: FONT_HEAD, fontWeight: 900,
          fontSize: r * 1.05, lineHeight: `${r * 1.1}px`,
          color: C.paper, letterSpacing: "-.03em",
        }}>{n}</div>
      </div>

      {/* ...and the title, which does not */}
      <div style={{
        position: "absolute",
        left: OPEN_X + R_OPEN * 2 + 44,
        top: OPEN_Y + 8,
        opacity: titleOn,
        transform: `translateX(${((1 - titleOn) * -26).toFixed(1)}px)`,
      }}>
        <div style={{
          fontFamily: FONT_BODY, fontWeight: 800, fontSize: 32,
          letterSpacing: ".26em", textTransform: "uppercase",
          color: C.accentLit, marginBottom: 10,
        }}>{`${kicker} ${n} of ${total}`}</div>
        {/* "|" IS A LINE BREAK. SectionCard carries a long comment about
            shipping four cards with a literal vertical bar through the title
            because it rendered {title} raw; this component was written from the
            same shape and inherited the same bug -- "EXPENSIVE TO BUILD,|CHEAP
            TO RUN". A two-line title also has to SET SMALLER, or the block
            grows upward into the head region (lessons 102). */}
        <div style={{
          fontFamily: FONT_HEAD, fontWeight: 900,
          fontSize: title.includes("|") ? 82 : 104,
          lineHeight: title.includes("|") ? "88px" : "108px",
          letterSpacing: "-.022em", color: C.paper,
          textShadow: "0 6px 54px rgba(5,4,4,.62), 0 2px 26px rgba(5,4,4,.40)",
        }}>
          {title.split("|").map((ln, i, all) => (
            <React.Fragment key={i}>
              {ln.trim()}{i < all.length - 1 ? <br /> : null}
            </React.Fragment>
          ))}
        </div>
      </div>
    </AbsoluteFill>
  );
};
