import React from "react";
import {
  AbsoluteFill,
  Img,
  interpolate,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import {C, FONT_BODY, FONT_HEAD, SPRING} from "./theme";
import {routePath, WAYPOINTS, stopsAlong, STAGE_CX, SAFE_X} from "./route";

export type Stop = {
  /** section title */
  label: string;
  /** frame at which this waypoint is NAMED out loud; measured, never guessed */
  at: number | null;
};

export type TopoMapProps = {
  stops: Stop[];
  /** the stop the camera should be sitting on, for a section mark */
  focus?: number | null;
  eyebrow?: string;
  /** frames at the end over which the camera pulls back to reveal the route */
  revealFrames?: number;
};

/** Every stop gets an arrival frame. Named ones come from the voice; unnamed
 *  ones are interpolated BY DISTANCE along the route between their named
 *  neighbours. Without this the road advances on a linear ramp while the words
 *  do not, so it runs ahead and stops light before they are spoken. */
function arrivals(stops: Stop[], total: number, PROG: number[]): number[] {
  const named = stops.map((s, i) => ({i, at: s.at})).filter((x) => x.at !== null) as {i: number; at: number}[];
  if (!named.length) return stops.map((_, i) => (i / stops.length) * total);
  const out: number[] = [];
  for (let i = 0; i < stops.length; i++) {
    const exact = stops[i].at;
    if (exact !== null) { out.push(exact); continue; }
    const before = [...named].reverse().find((n) => n.i < i);
    const after = named.find((n) => n.i > i);
    if (before && after) {
      const span = PROG[after.i] - PROG[before.i];
      const k = span === 0 ? 0.5 : (PROG[i] - PROG[before.i]) / span;
      out.push(before.at + (after.at - before.at) * k);
    } else if (before) out.push(before.at + (i - before.i) * 14);
    else if (after) out.push(after.at - (after.i - i) * 14);
    else out.push(0);
  }
  return out;
}

const PATH = routePath(WAYPOINTS);
// The road is fixed terrain; the stops are placed ALONG it, so the geometry no
// longer encodes how many sections a particular video has. lessons.md 32.
const place = (n: number) => stopsAlong(WAYPOINTS, n);
const PATH_LEN = 6400; // generous over-estimate; dashoffset only needs to exceed it

/**
 * A roadmap that behaves like a map.
 *
 * The terrain is the channel's own contour texture, so the brand becomes the
 * map rather than decoration on top of one. A route draws across it with a
 * leading edge, and each waypoint drops as a pin exactly when it is named,
 * rings once, and stays lit. The camera tracks along the route rather than
 * cutting, because a map you fly over reads as a journey and a map you cut
 * around reads as a slide.
 */
export const TopoMap: React.FC<TopoMapProps> = ({
  stops,
  focus = null,
  eyebrow,
  revealFrames = 0,
}) => {
  const frame = useCurrentFrame();
  const {fps, durationInFrames} = useVideoConfig();
  const {points: PINS, progress: PROG} = place(stops.length);
  const ARR = arrivals(stops, durationInFrames, PROG);
  const CLOSE = 2.35; // travelling zoom: close enough to read as a flythrough

  // The road advances on the BEATS, never on a ramp.
  const drawn =
    focus !== null
      ? PROG[Math.min(focus, PROG.length - 1)]
      : interpolate(frame, ARR, PROG, {extrapolateLeft: "clamp", extrapolateRight: "clamp"});

  // The camera holds on a waypoint, then whips so that it ARRIVES exactly as the
  // next item is named. Travel occupies only the tail of each gap, so a 0.7s gap
  // is a fast directional move and a 3s gap is a slow push.
  const namedIdx = stops.map((s, i) => (s.at === null ? -1 : i)).filter((i) => i >= 0);
  let camI = namedIdx[0] ?? 0;
  let nextI = camI;
  let camU = 0;
  for (let k = 0; k < namedIdx.length; k++) {
    const i = namedIdx[k];
    if (frame >= ARR[i]) {
      camI = i;
      nextI = namedIdx[Math.min(k + 1, namedIdx.length - 1)];
      const tNext = ARR[nextI];
      if (nextI !== i && frame < tNext) {
        const gap = tNext - ARR[i];
        const travel = Math.max(6, Math.min(fps * 0.55, gap * 0.72));
        const u = interpolate(frame, [tNext - travel, tNext], [0, 1], {
          extrapolateLeft: "clamp",
          extrapolateRight: "clamp",
        });
        camU = u < 0.5 ? 4 * u ** 3 : 1 - Math.pow(-2 * u + 2, 2.4) / 2;
      } else camU = 0;
    }
  }
  const wpA = PINS[Math.min(camI, PINS.length - 1)];
  const wpB = PINS[Math.min(nextI, PINS.length - 1)];
  const travelling = {x: wpA.x + (wpB.x - wpA.x) * camU, y: wpA.y + (wpB.y - wpA.y) * camU};

  // speed drives a smear, which is what sells a whip rather than a slide
  const speed = Math.hypot(wpB.x - wpA.x, wpB.y - wpA.y) * Math.max(0, Math.sin(camU * Math.PI));
  const blur = Math.min(15, (speed / 300) * 6);

  // the payoff: pull all the way out and show the whole route at once
  const revealStart = durationInFrames - revealFrames;
  const rev =
    revealFrames > 0
      ? interpolate(frame, [revealStart, durationInFrames - 5], [0, 1], {
          extrapolateLeft: "clamp",
          extrapolateRight: "clamp",
        })
      : 0;
  const revealEase = rev < 0.5 ? 4 * rev ** 3 : 1 - Math.pow(-2 * rev + 2, 3) / 2;

  const zoom = focus !== null ? 1.8 : CLOSE + (0.92 - CLOSE) * revealEase;
  const centre = focus !== null ? PINS[Math.min(focus, PINS.length - 1)] : travelling;
  const look = {
    x: centre.x + (1320 - centre.x) * revealEase,   // centre of the authored route
    y: centre.y + (1010 - centre.y) * revealEase,
  };
  // Frame to the centre of the USABLE stage, not the centre of the screen: the
  // right of the frame carries the camera bubble, so anything centred at 1920
  // ends up behind the presenter's head.
  const camera = {x: STAGE_CX - look.x * zoom, y: 1080 - look.y * zoom};

  return (
    <AbsoluteFill style={{backgroundColor: C.ink, overflow: "hidden"}}>
      {/* terrain: the channel's own contour texture, drifting against the camera */}
      <AbsoluteFill
        style={{
          transform: `translate(${(-drawn * 90).toFixed(1)}px, ${(drawn * 26).toFixed(1)}px) scale(1.12)`,
          opacity: 0.22,
          mixBlendMode: "screen",
        }}
      >
        <Img src={staticFile("contour.svg")} style={{width: "100%", height: "100%", objectFit: "cover"}} />
      </AbsoluteFill>

      {/* the organic red mass, hard edged, sitting under the terrain */}
      <AbsoluteFill style={{opacity: 0.18}}>
        <svg viewBox="0 0 3840 2160" style={{width: "100%", height: "100%"}}>
          <path
            fill={C.accentDeep}
            d="M-120 1700 C 500 1480, 1400 1360, 2200 1420 C 3000 1480, 3500 1620, 3960 1560 L 3960 2260 L -120 2260 Z"
          />
          <circle cx="420" cy="620" r="360" fill={C.accent} opacity="0.5" />
        </svg>
      </AbsoluteFill>

      {/* the map itself */}
      <AbsoluteFill
        style={{
          transform: `translate(${camera.x.toFixed(1)}px, ${camera.y.toFixed(1)}px) scale(${zoom.toFixed(4)})`,
          transformOrigin: "0 0",
          filter: blur > 0.4 ? `blur(${(blur * 0.32).toFixed(2)}px)` : "none",
        }}
      >
        <svg viewBox="0 0 3840 2160" style={{width: 3840, height: 2160}}>
          {/* the road not yet travelled, ghosted, so the journey has a horizon */}
          <path d={PATH} fill="none" stroke="rgba(250,250,250,.13)" strokeWidth={7} strokeLinecap="round" />
          {/* the road built so far */}
          <path
            d={PATH}
            fill="none"
            stroke={C.accent}
            strokeWidth={9}
            strokeLinecap="round"
            strokeDasharray={PATH_LEN}
            strokeDashoffset={PATH_LEN * (1 - drawn)}
          />
          {stops.map((s, i) => {
            const p = PINS[Math.min(i, PINS.length - 1)];
            // Where this pin actually lands on screen. Labels used to be
            // clamped in WORLD space, which does nothing once the camera has
            // panned: a label two waypoints back got sliced in half by the
            // left edge. Fade by screen position so anything leaving frame
            // dissolves instead of being chopped.
            // The label is CLAMPED in world space, so its screen position must
            // be derived from the clamped value. Measuring the fade from the raw
            // waypoint meant the fade and the text disagreed about where the
            // label was, and a clamped label still got sliced by the edge.
            const lx = Math.max(200, Math.min(SAFE_X - 180, p.x));
            const sx = camera.x + lx * zoom;
            const sy = camera.y + p.y * zoom;
            // Both axes: a label two waypoints back was being sliced by the
            // bottom edge as often as by the left one.
            // Margins have to cover the label's own WIDTH, not just its anchor
            // point: a middle-anchored label extends roughly half its width to
            // either side, so a 40px margin faded it long after its first
            // letters had already left the frame.
            const halfW = (s.label.length * 22) / 2;
            const edgeFade = Math.max(0, Math.min(1,
              (sx - halfW - 40) / 260, (SAFE_X - 40 - halfW - sx) / 260,
              (sy - 100) / 200, (2160 - 80 - sy) / 200));
            const reached = frame >= ARR[i];
            const at = s.at ?? null;
            // A pin drops when it is NAMED. If it is never named it appears as
            // the road reaches it, dim, so the map always shows what is ahead.
            const isFocus = focus === i;
            const land =
              focus !== null
                ? isFocus
                  ? spring({frame: frame - 6, fps, config: SPRING.pin})
                  : 1
                : at === null
                  ? reached ? 1 : 0
                  : spring({frame: frame - at, fps, config: SPRING.pin});
            const lit =
              focus !== null ? i <= focus : at === null ? reached : frame >= at;
            const r = 26 + (isFocus ? 14 : 0);
            const ringAt = focus !== null ? (isFocus ? 8 : null) : ARR[i];
            const ring =
              ringAt === null ? 0 : spring({frame: frame - ringAt, fps, config: {damping: 9, mass: 0.5, stiffness: 140}});
            return (
              <g key={i} opacity={at === null && !reached ? 0 : 1}>
                {lit && ring > 0.01 && ring < 0.999 ? (
                  <circle cx={p.x} cy={p.y} r={r + ring * 92} fill="none" stroke={C.accentLit} strokeWidth={5} opacity={(1 - ring) * 0.85} />
                ) : null}
                <circle
                  cx={p.x}
                  cy={p.y}
                  r={r * (focus !== null && !isFocus ? 0.62 : at === null && focus === null ? 0.62 : Math.max(0.001, land))}
                  fill={lit ? C.accent : "rgba(250,250,250,.22)"}
                  stroke={lit ? C.accentLit : "transparent"}
                  strokeWidth={4}
                />
                {lit ? (
                  <text
                    x={lx}
                    // Alternate above/below the pin. Where the route doubles
                    // back on itself the stops bunch up, and three labels all
                    // sitting 62px above their pin overlapped into an unreadable
                    // stack. Staggering by index parity separates neighbours
                    // without moving any label away from its own pin.
                    y={p.y + (i % 2 === 0 ? -62 : 96)}
                    textAnchor={p.x < 460 ? "start" : p.x > SAFE_X - 420 ? "end" : "middle"}
                    style={{
                      fontFamily: FONT_BODY,
                      fontSize: (isFocus ? 46 : at === null ? 30 : 38) * (1 + revealEase * 0.95),
                      fontWeight: 700,
                      letterSpacing: "0.06em",
                      textTransform: "uppercase",
                      fill: isFocus ? C.paper : "rgba(250,250,250,.72)",
                      opacity: edgeFade * (
                        focus !== null
                          ? isFocus ? 1 : 0.42
                          : at === null ? 0.5 : Math.min(1, Math.max(0, (frame - at) / 8))),
                    }}
                  >
                    {s.label}
                  </text>
                ) : null}
              </g>
            );
          })}
        </svg>
      </AbsoluteFill>

      {eyebrow ? (
        <div
          style={{
            position: "absolute",
            left: 150,
            top: 170,
            fontFamily: FONT_BODY,
            fontSize: 34,
            fontWeight: 700,
            letterSpacing: "0.44em",
            textTransform: "uppercase",
            color: C.accentLit,
            clipPath: `inset(0 ${Math.max(0, 100 - interpolate(frame, [4, 22], [0, 100], {extrapolateRight: "clamp"})).toFixed(1)}% 0 0)`,
          }}
        >
          {eyebrow}
        </div>
      ) : null}

      {focus !== null ? (
        <div
          style={{
            position: "absolute",
            left: 150,
            top: 236,
            fontFamily: FONT_HEAD,
            fontWeight: 900,
            fontSize: 132,
            lineHeight: "128px",
            textTransform: "uppercase",
            color: C.paper,
            letterSpacing: "-0.018em",
            maxWidth: SAFE_X - 300,
          }}
        >
          {stops[focus]?.label}
        </div>
      ) : null}
    </AbsoluteFill>
  );
};
