// The route the roadmap is drawn along.
//
// Waypoints are hand-placed in a 3840x2160 world so the path reads as a journey
// across terrain rather than a progress bar: it rises, turns back on itself and
// climbs again. Positions are authored, not generated, because a generated
// squiggle looks generated.
//
// The curve through them is Catmull-Rom converted to cubic beziers, so the path
// passes exactly THROUGH each waypoint. Computed here rather than measured from
// the DOM, so every frame is a pure function of the data.

export type Pt = {x: number; y: number};

export const WAYPOINTS: Pt[] = [
  // The right of the frame belongs to the camera bubble, so the whole journey
  // is authored into x 170..2560. That constraint is what gives the route its
  // shape: it has to climb, double back and run along the top to fit, which
  // reads as terrain rather than the regular left-to-right wave it was before.
  {x: 210, y: 1700},   // trailhead, bottom left
  {x: 470, y: 1610},
  {x: 730, y: 1430},
  {x: 940, y: 1180},   // the climb begins
  {x: 1050, y: 900},   // steepest pitch
  {x: 980, y: 640},    // switchback: the road turns back on itself
  {x: 760, y: 470},
  {x: 540, y: 380},    // high shoulder, far left
  {x: 700, y: 300},    // turns east onto the ridge
  {x: 1080, y: 320},   // long straight along the ridge line
  {x: 1460, y: 360},
  {x: 1790, y: 520},   // and over the far side
  {x: 2050, y: 820},
  {x: 2270, y: 1200},
  {x: 2430, y: 1620},  // descent into the valley
];

/** x beyond which the camera bubble sits. Nothing may be drawn here. */
export const SAFE_X = 2740;
/** centre of the usable stage, used to frame the camera off-centre */
export const STAGE_CX = SAFE_X / 2;

/** Catmull-Rom through the points, emitted as an SVG cubic bezier path. */
export function routePath(pts: Pt[], tension = 0.5): string {
  if (pts.length < 2) return "";
  const p = (i: number) => pts[Math.max(0, Math.min(pts.length - 1, i))];
  let d = `M ${pts[0].x} ${pts[0].y}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = p(i - 1);
    const p1 = p(i);
    const p2 = p(i + 1);
    const p3 = p(i + 2);
    const c1 = {
      x: p1.x + ((p2.x - p0.x) / 6) * tension * 2,
      y: p1.y + ((p2.y - p0.y) / 6) * tension * 2,
    };
    const c2 = {
      x: p2.x - ((p3.x - p1.x) / 6) * tension * 2,
      y: p2.y - ((p3.y - p1.y) / 6) * tension * 2,
    };
    d += ` C ${c1.x.toFixed(1)} ${c1.y.toFixed(1)}, ${c2.x.toFixed(1)} ${c2.y.toFixed(1)}, ${p2.x} ${p2.y}`;
  }
  return d;
}

/**
 * Approximate arc length up to each waypoint, as a fraction of the whole path.
 * The route reveal is driven by stroke-dashoffset, so a waypoint must know how
 * far along the line it sits or the pin lands before the road reaches it.
 */
export function waypointProgress(pts: Pt[]): number[] {
  const seg: number[] = [0];
  let total = 0;
  for (let i = 1; i < pts.length; i++) {
    total += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
    seg.push(total);
  }
  return seg.map((s) => (total === 0 ? 0 : s / total));
}

/**
 * N stop positions spaced by ARC LENGTH along the route.
 *
 * The waypoint list is a piece of TERRAIN - a hand-authored road with a climb,
 * a switchback and a ridge. It is not one point per section, and treating it as
 * one is how the previous video's fifteen sections got baked into the geometry:
 * with ten stops, `PROG` still had fifteen entries and `interpolate` threw
 * "inputRange (10) and outputRange (15) must have the same length". Same family
 * as the progress rail sized for the last video's section count (lessons.md 32).
 *
 * So the road stays fixed and the stops are distributed along it, evenly by
 * distance rather than by index - index spacing bunches pins where the authored
 * waypoints happen to be close together.
 */
export function stopsAlong(pts: Pt[], n: number): {points: Pt[]; progress: number[]} {
  if (n <= 0) return {points: [], progress: []};
  if (n === 1) return {points: [pts[0]], progress: [0]};
  const prog = waypointProgress(pts);
  const points: Pt[] = [];
  const progress: number[] = [];
  for (let k = 0; k < n; k++) {
    // leave a margin at each end so the first and last pins sit ON the road
    const u = 0.04 + (k / (n - 1)) * 0.92;
    let i = 1;
    while (i < prog.length - 1 && prog[i] < u) i++;
    const span = prog[i] - prog[i - 1];
    const f = span === 0 ? 0 : (u - prog[i - 1]) / span;
    points.push({
      x: pts[i - 1].x + (pts[i].x - pts[i - 1].x) * f,
      y: pts[i - 1].y + (pts[i].y - pts[i - 1].y) * f,
    });
    progress.push(u);
  }
  return {points, progress};
}
