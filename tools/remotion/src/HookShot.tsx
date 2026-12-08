import React from "react";
import {
  AbsoluteFill,
  OffthreadVideo,
  interpolate,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import {Img} from "remotion";
import {C, FONT_BODY, FONT_HEAD} from "./theme";

export type HookShotProps = {
  /** file under public/hook, without extension */
  clip: string;
  /** what this shot is showing, e.g. "Scheduled jobs" */
  label: string;
  /** shot index and total, for the counter. index<=0 hides the counter. */
  index: number;
  total: number;
  /** the clip's aspect (width / height). Defaults to the original crop. */
  ar?: number;
  /**
   * Right-hand no-draw boundary, in 3840-wide frame coordinates.
   *
   * The cutter composites the LIVE CAMERA over every full-frame scene as a
   * large right-hand panel (render_pieces.DEFAULT_BUBBLE starts at x=2784), so
   * a shot fitted to the whole frame is a shot with its right third behind the presenter's
   * face. Pass the bubble's left edge and the shot is centred in what is LEFT
   * (lessons 51, 152). Default 3840 = the old whole-frame behaviour, so every
   * project that predates this prop renders exactly as before.
   */
  safeX?: number;
  /** seconds into the source file at which this shot begins */
  startFrom?: number;
  /** draw the frame opening. Only the FIRST shot of a montage should. */
  opening?: boolean;
  /**
   * Blur the label out.
   *
   * In a hook the repo NAME is the payoff, and a payoff is teased, never given
   * away. A blurred label still reads as "there is a name here and there are
   * this many of them", which is the whole job of the tease. Bright is what
   * makes blur read AS blur, so the label keeps its full weight and colour and
   * only loses its edges (lessons 108).
   */
  blurLabel?: boolean;
  /**
   * How far to desaturate the capture. 0.22 stops a blue or white UI competing
   * with the brand red, which is right for the HOOK, where the shots are a
   * styled montage. In the BODY the user wants the recording as it actually looks  - 
   * "I don't like that they're dimmed and unsaturated, like black and white"  - 
   * so those shots pass 1.
   * UI competing with the brand red (lessons 42). Raise it to 1 for a shot
   * whose COLOUR is the content - a generated image, a rendered design - where
   * the grade would be throwing the subject away.
   */
  saturate?: number;
  /**
   * Exposure and contrast for the capture.
   *
   * MEASURED PER SHOT, never left at one value. The presenter's screen recordings run from
   * a near-black IDE (mean luma 10 after the grade) to a paper-white web app
   * (253) - a 20x swing between consecutive shots in one film, which reads as
   * the picture flaring every time a light UI arrives. Bring each shot to a
   * comparable band and raise its contrast to keep the small type crisp.
   */
  brightness?: number;
  /**
   * Put the label BELOW the frame instead of inside it. The review note: the b-roll
   * outside the hook should read as the recording itself, not as a styled
   * plate with type sitting on the picture. When set, the frame lifts by half
   * the label block so the whole composition stays optically centred.
   */
  labelBelow?: boolean;
  contrast?: number;
  /**
   * PUNCH IN ON THE PART THAT MATTERS, AND RING IT.
   *
   * The review note: "this broll you can zoom into and highlight where they're
   * handing off work to each other, when there's a lot going on, we need to
   * make it easy for the viewer to know where to look." A full application
   * window on a 3840 frame is a wall of 20px type; the two words that carry
   * the point are 1% of it.
   *
   * `x`/`y` are the focus point and `zoom` the scale, both in the CUT file's
   * own normalised coordinates (0..1 of the framed shot, after any crop), so
   * they survive a re-cut at a different resolution. `marks` are the rectangles
   * to ring, in the same coordinates, and they ride the same transform, so a
   * mark cannot drift off the thing it is marking.
   */
  focus?: {
    x: number; y: number; zoom: number;
    marks?: [number, number, number, number][];
    /** seconds: when the push starts, and how long it takes */
    at?: number; over?: number;
  };
};

/**
 * A real shot of the presenter's own screen, framed so fast cuts read as one
 * designed sequence rather than a run of dropped-in captures.
 *
 * The footage is real and embedded, not a rebuild: `OffthreadVideo` is the whole
 * reason for using Remotion here. Around it sits a hard-edged brand frame, a
 * kicker naming what is on screen, grain and a vignette.
 *
 * EVERY child is positioned from FR_L/FR_T/FR_W/FR_H. Two of the corner
 * brackets used to be placed with `right:`/`bottom:`, which resolve against the
 * FRAME rather than against the box - so once the box was narrowed to clear the
 * camera bubble they sat ~950px adrift, out in the bubble's space (lessons 152).
 */
export const HookShot: React.FC<HookShotProps> = ({
  clip, label, index, total, ar = 3472 / 1690,
  safeX = 3840, startFrom = 0, opening, saturate = 0.22,
  brightness = 0.96, contrast = 1.10, blurLabel = false, labelBelow = false,
  focus,
}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();

  // The frame wipes open rather than fading: a fade is the cheapest entrance
  // and reads that way, especially at 0.83s.
  // The first shot draws the frame; every later shot inherits it already open.
  const draws = opening ?? index === 1;
  const ease = draws
    ? 1 - Math.pow(1 - interpolate(frame, [0, 7], [0, 1], {extrapolateRight: "clamp"}), 3)
    : 1;
  // No per-shot push: it reset at every cut and popped the frame. A single
  // fixed scale keeps every shot geometrically identical.
  const push = 1.02;

  // The focus move: a slow ease in, then a hold. It is a move the eye follows,
  // not a cut -- a hard jump to a zoomed crop reads as a different shot.
  const fAt = (focus?.at ?? 0.5) * fps;
  const fOver = (focus?.over ?? 1.3) * fps;
  const fp = focus
    ? interpolate(frame, [fAt, fAt + fOver], [0, 1],
        {extrapolateLeft: "clamp", extrapolateRight: "clamp"})
    : 0;
  const fz = focus ? 1 + (focus.zoom - 1) * (1 - Math.pow(1 - fp, 3)) : 1;
  // the rings arrive once the move has settled, never during it
  const mo = focus
    ? interpolate(frame, [fAt + fOver * 0.75, fAt + fOver * 1.25], [0, 1],
        {extrapolateLeft: "clamp", extrapolateRight: "clamp"})
    : 0;

  const INSET = 96;
  // Fit the box inside the usable STAGE - the frame minus the camera bubble's
  // column - on whichever axis binds, so a 16:9 shot is limited by height and a
  // very wide one by width.
  const STAGE_L = INSET;
  const STAGE_R = Math.min(3840 - INSET, safeX - INSET);
  const FIT_W = STAGE_R - STAGE_L;
  const FIT_H = 2160 - INSET * 2;
  const FR_W = Math.min(FIT_W, Math.round(FIT_H * ar));
  const FR_H = Math.round(FR_W / ar);
  const FR_L = STAGE_L + Math.round((FIT_W - FR_W) / 2);
  // the label block, when it hangs below: type + the gap above it
  const LBL_H = labelBelow ? 118 : 0;
  const FR_T = Math.round((2160 - FR_H - LBL_H) / 2);
  const B = 14;                       // how far the stroke sits outside the box
  const BR = 96;                      // corner bracket arm length

  return (
    <AbsoluteFill style={{backgroundColor: C.ink}}>
      {/* the same terrain the rest of the film is drawn on, so the shot shares
          its world instead of reading as a pasted-in capture (lessons 42) */}
      <AbsoluteFill style={{opacity: 0.16, mixBlendMode: "screen"}}>
        <Img src={staticFile("contour.svg")} style={{width: "100%", height: "100%", objectFit: "cover"}} />
      </AbsoluteFill>
      <AbsoluteFill style={{opacity: 0.14}}>
        <svg viewBox="0 0 3840 2160" style={{width: "100%", height: "100%"}}>
          <path fill={C.accentDeep} d="M-120 1760 C 600 1540, 1500 1420, 2300 1480 C 3100 1540, 3560 1660, 3960 1600 L 3960 2260 L -120 2260 Z" />
          <circle cx="520" cy="560" r="330" fill={C.accent} opacity="0.45" />
        </svg>
      </AbsoluteFill>

      <div
        style={{
          position: "absolute",
          width: FR_W, height: FR_H, left: FR_L, top: FR_T,
          overflow: "hidden",
        }}
      >
        <AbsoluteFill
          style={{
            // The push and the focus zoom are ONE transform on ONE element
            // that also holds the marks, so the rings stay welded to the
            // pixels they are ringing however far it travels.
            transform: `scale(${(push * fz).toFixed(4)})`,
            transformOrigin: focus
              ? `${(focus.x * 100).toFixed(2)}% ${(focus.y * 100).toFixed(2)}%`
              : "center",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            // desaturated so a captured blue or white UI stops competing with
            // the brand red, with a touch of contrast so it does not go muddy
            filter: `saturate(${saturate}) contrast(${contrast}) brightness(${brightness})`,
          }}
        >
          <OffthreadVideo
            src={staticFile(`hook/${clip}.mp4`)}
            startFrom={Math.round(startFrom * fps)}
            style={{width: "100%", height: "100%", objectFit: "cover"}}
            muted
          />
          {(focus?.marks ?? []).map(([mx, my, mw, mh], i) => (
            <div
              key={i}
              style={{
                position: "absolute",
                left: `${mx * 100}%`, top: `${my * 100}%`,
                width: `${mw * 100}%`, height: `${mh * 100}%`,
                // the stroke is drawn in SCREEN terms, so it has to be divided
                // back out of the zoom or it thickens with the push
                border: `${(5 / (push * fz)).toFixed(2)}px solid ${C.accent}`,
                borderRadius: 3,
                boxShadow: `0 0 ${(26 / (push * fz)).toFixed(1)}px rgba(201,3,2,.55)`,
                opacity: mo,
                transform: `scale(${(1 + (1 - mo) * 0.22).toFixed(3)})`,
              }}
            />
          ))}
        </AbsoluteFill>
        {/* vignette, so the shot sits in the frame rather than on it */}
        <AbsoluteFill
          style={{
            background:
              "radial-gradient(82% 78% at 50% 46%, transparent 42%, rgba(0,0,0,.58) 100%)",
          }}
        />
      </div>

      {/* the branded frame: a hard stroke plus corner brackets, no rounded
          corners anywhere, and a red rule that draws down the left edge */}
      <div
        style={{
          position: "absolute",
          left: FR_L - B, top: FR_T - B,
          width: FR_W + B * 2, height: FR_H + B * 2,
          border: `4px solid rgba(250,250,250,.26)`,
          pointerEvents: "none",
        }}
      />
      {[
        {t: FR_T - B,            l: FR_L - B,            bt: 1, bl: 1},
        {t: FR_T - B,            l: FR_L + FR_W + B - BR, bt: 1, br: 1},
        {t: FR_T + FR_H + B - BR, l: FR_L - B,            bb: 1, bl: 1},
        {t: FR_T + FR_H + B - BR, l: FR_L + FR_W + B - BR, bb: 1, br: 1},
      ].map((c, i) => (
        <div
          key={i}
          style={{
            position: "absolute",
            top: c.t, left: c.l,
            width: BR, height: BR,
            borderTop: c.bt ? `9px solid ${C.accent}` : undefined,
            borderBottom: c.bb ? `9px solid ${C.accent}` : undefined,
            borderLeft: c.bl ? `9px solid ${C.accent}` : undefined,
            borderRight: c.br ? `9px solid ${C.accent}` : undefined,
            opacity: ease,
            transform: `scale(${(0.86 + ease * 0.14).toFixed(3)})`,
          }}
        />
      ))}

      {/* hard brand rule down the left edge: the brand has no rounded corners */}
      <div
        style={{
          position: "absolute",
          left: FR_L - 34, top: FR_T,
          width: 12, height: FR_H,
          background: C.accent,
          transform: `scaleY(${ease.toFixed(3)})`,
          transformOrigin: "top",
        }}
      />

      {/* the label: on a 1.5s teaser this is the only thing anyone actually reads */}
      <div
        style={{
          position: "absolute",
          left: labelBelow ? FR_L : FR_L + 34,
          top: labelBelow
            ? FR_T + FR_H + 30
            : FR_T + FR_H - 34 - (index > 0 ? 148 : 92),
          width: FR_W - (labelBelow ? 0 : 68),
          // present on frame 0: a fade means the first frames of every shot
          // have no label, which reads as the graphic dropping out
          opacity: 1,
        }}
      >
        {index > 0 && (
          <div
            style={{
              fontFamily: FONT_BODY,
              fontSize: 26,
              fontWeight: 700,
              letterSpacing: "0.38em",
              textTransform: "uppercase",
              color: C.accentLit,
              marginBottom: 12,
            }}
          >
            {String(index).padStart(2, "0")} / {String(total).padStart(2, "0")}
          </div>
        )}
        <div
          style={{
            fontFamily: FONT_HEAD,
            fontWeight: 900,
            fontSize: 74,
            lineHeight: "72px",
            textTransform: "uppercase",
            color: C.paper,
            letterSpacing: "-0.012em",
            textShadow: labelBelow ? "none" : "0 4px 40px rgba(0,0,0,.85)",
            filter: blurLabel ? "blur(17px)" : undefined,
          }}
        >
          {label}
        </div>
      </div>

      <AbsoluteFill
        style={{
          opacity: 0.11,
          mixBlendMode: "overlay",
          backgroundImage:
            "url(\"data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='160' height='160'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='3' stitchTiles='stitch'/></filter><rect width='160' height='160' filter='url(%23n)'/></svg>\")",
          backgroundSize: "160px 160px",
        }}
      />
    </AbsoluteFill>
  );
};
