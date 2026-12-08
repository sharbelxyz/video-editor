# Remotion, per video

Hero animations that the HTML renderer structurally cannot do: real footage
inside a composition (`OffthreadVideo`), spring physics, per-frame computation.
The HTML overlay renderer still handles cards and callouts; this is for the
roadmap and the hook shots.

## Setting it up for a new video

    cp -R ~/.claude/skills/video-editor/tools/remotion "$EDIT_ROOT/remotion"
    cd "$EDIT_ROOT/remotion" && npm i && npm i -D typescript@^5.9
    cp src/Root.template.tsx src/Root.tsx      # then edit the composition list

**Pin TypeScript to 5.x.** npm installs 7 by default, which dropped `ts.sys`
and breaks Remotion's bundler.

## What is reusable as-is

- `theme.ts` - brand palette measured by k-means from the real YouTube banner
- `route.ts` - roadmap waypoints, Catmull-Rom, `SAFE_X` / `STAGE_CX`
- `TopoMap.tsx` - the roadmap: road advances on BEATS, camera whips to arrive on
  the spoken word, labels fade by ON-SCREEN position on both axes
- `HookShot.tsx` - real screen capture inside a brand frame

## Per video

- `Root.tsx` - one composition per hook shot plus the roadmap. Give every
  composition **+3 frames of margin**: `int(dur * FPS)` truncates, and one frame
  short is a black flash.
- `public/hook/*.mp4` - the extracted hook clips
- section list, which drives the roadmap waypoint labels

## The constraint that matters

A full-frame animation shares the frame with the live camera bubble. Treat
`x >= SAFE_X` as a no-draw zone, frame the camera to `STAGE_CX` and never 1920,
and add the animation's name to `bubbles.json` so it gets the same bubble as the
b-roll shots.

## Rendering

    npx remotion render src/index.ts <id> "$EDIT_ROOT/work/anim/<id>.mov" \
      --codec=h264 --crf=14

ProRes rejects `--crf` (it is set in `remotion.config.ts`). For an alpha render,
use `--sequence --image-format=png` and encode the frames yourself.

**Delete the .mov before re-rendering.** Waiting for a frame count the previous
render already satisfies is a no-op, and a growing file has no moov atom yet.
