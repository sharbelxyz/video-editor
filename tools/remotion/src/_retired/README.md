# Retired components

These CANNOT COMPILE and are kept only so nobody spends half an hour working
out why the build is broken (lessons 136: "a rejected component must be made
unpickable, not just unused").

`Slides.tsx` and `Visuals.tsx` both import `./slidedata`, a data module that
lived inside a project folder which has since been deleted, and both import
`SAFE_X` / `STAGE_CX` from `./theme`, which no longer exports them - they moved
to `Stage.tsx`. Nothing imports either file.

They were left in `src/` for two videos, where they contributed four TypeScript
errors to every `tsc --noEmit`. That is lessons 281: dead files poison the
check, and a check nobody can read green is a check nobody runs.

If a future video wants this drawing, the live version is `Bg.tsx`, which is
the same field with no dependency on a deleted project.
