// PLACEHOLDER PALETTE. Neutral defaults so the pipeline renders out of the box.
// Replace these with your own, and keep brand/brand-guidelines.md in step: the
// first run reads that file and refuses to start while it is still the default.
//
// The shape matters more than the values. One ground, one raised surface, ONE
// accent in three strengths, one paper. Three strengths is not decoration: the
// accent at full strength does not carry as small text on a dark ground, so
// `accent` fills shapes and `accentLit` draws type and hairlines.
export const C = {
  ink: "#0E0E10",
  surface: "#1A1A1F",
  accent: "#3B82F6",
  accentDeep: "#1D4ED8",
  accentHatch: "#172554",
  accentLit: "#60A5FA",
  paper: "#FAFAFA",
  mute: "rgba(250,250,250,.46)",
} as const;

export const FONT_HEAD =
  '"Inter", system-ui, -apple-system, "Helvetica Neue", sans-serif';
export const FONT_BODY =
  'Inter, -apple-system, BlinkMacSystemFont, "Helvetica Neue", sans-serif';

// Spring presets. A camera must not ring; a pin landing must. Naming them stops
// every element being tuned by hand and drifting apart.
export const SPRING = {
  // arrives hard, overshoots once, settles. For pins and impacts.
  pin: { damping: 12, mass: 0.7, stiffness: 190 },
  // for cards and panels: present quickly, almost no ring
  card: { damping: 22, mass: 0.9, stiffness: 130 },
  // camera moves: no overshoot at all, or it reads as a mistake
  camera: { damping: 40, mass: 1.4, stiffness: 70 },
} as const;

export const FPS = 50;
export const W = 3840;
export const H = 2160;

// The face bubble is reserved space in every full-frame composition.
export const BUBBLE = {
  size: 620 / W,
  margin: 150 / W,
} as const;
