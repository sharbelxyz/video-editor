# Static assets

Remotion serves this folder to the compositions. It ships almost empty on
purpose: the images a video needs are either the presenter's own or somebody
else's trademark, and neither belongs in a public repository.

## What is here

    avatar.svg          a neutral placeholder. Replace with the presenter's own.
    logos/agent.svg     a neutral placeholder for a product mark.

## What to add

**The presenter's avatar.** Replace `avatar.svg`, or drop in `avatar.png` and
update the components that reference it. It appears in chat-style scenes and
in the end cards.

**Product logos.** When a video names a product, fetch its mark at render time
from the vendor's own press or brand page and write it here as
`logos/<name>.svg`. Keep them in the project folder rather than committing
them: a trademark is the vendor's, and a repository full of them hands every
user the same licensing problem.

**A background texture**, if the brand uses one. The compositions look for
`contour.png` and fall back to a flat ground when it is absent.

## Why nothing is committed here

Everything in this folder is gitignored except the placeholders and this file.
A fresh clone renders with neutral art; a configured project renders with the
channel's own.
