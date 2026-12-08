import { getInputProps } from "remotion";

/**
 * The camera bubble's left edge, overridable for a still.
 *
 * Every full-frame composition reserves the right of the stage for the live
 * camera and centres its layout on SAFE_X / 2 rather than W / 2. That is
 * correct for the film and wrong for an article, where there is no camera to
 * fill the gap and the graphic reads as a picture with a hole in it.
 *
 * A still render passes `stillSafeX: 3840` as an input prop and every
 * composition composes for the whole frame instead. Nothing else changes, and
 * a video render never sets it, so the film is byte-identical.
 *
 *   const SAFE_X = safeX(2784);
 */
let override: number | null = null;
try {
  const props = getInputProps() as { stillSafeX?: number } | undefined;
  if (props && typeof props.stillSafeX === "number") override = props.stillSafeX;
} catch {
  // Called outside a render context, e.g. a type check. Fall back.
}

export const safeX = (composed: number): number => override ?? composed;
