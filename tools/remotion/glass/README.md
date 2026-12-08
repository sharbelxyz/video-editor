# The GLASS style (first shipped on "10 New Hermes Agent Skills", 2026-10)

Copy every file here into the project's remotion/src/ (and Root.glass.template.tsx to Root.tsx).
Kept OUTSIDE src/ so the house projects' typecheck never compiles them.

Opt-in alternative to the house (ink + red, flat) style. Ask at the start of
every video: CLASSIC or GLASS. Everything here takes content from props.

    glass.tsx            tokens, Glass pane, Room (charcoal + one hue + floor arc), Words, Grain
    SkillCarousel        cards on a curved track BEHIND the presenter (whip in, drift, whip out); tease = pixelated
    CountCard            section opener: poster rises behind the presenter, pixel name resolves, live stars stamp
    ChatGlass            glass chat add-on: me (typed) / agent (thinking -> reply) / yap / answer / gap / file
    GlassShot            full-frame demo: real captures in glass windows, one pane at a time, measured marks
    Chips                glass soft boxes beside the presenter, sized to their own text, spring entrances
    SkillWall            a wall of REAL item names filling behind the presenter, counter stamps
    GlassCaptions        hook captions: floating lowercase word-by-word blur-in, one lit word
    kit1-4               mechanisms used by that film (Countdown roadmap, BeforeAfter, AttackScan,
                         CodeRace, Ladder, FilesOnDisk, TasteUI...). Reuse only on a genuine shape match.
    Root.glass.template  registers everything from remotion/src/motion.json; wraps scenes in the
                         bubble-zone repaint + exact superellipse ring, and side add-ons in a
                         margin fit (out of the head column)

Pipeline pieces it needs (all in the skill):
    tools/matte_fg.py               the presenter's cut-out over a span, from the delivered picture (CoreML u2net)
    tools/project/finish.py         lays the cut-out over every id in plan.BEHIND
    tools/project/plan.example.py ONE table -> motion.json + plan.py tables (copy, rewrite content)
    tools/project/plan.glass.template.py   plan.py that derives everything from motion.py
    tools/project/sound.glass.py    sound.py with event_cues(): one cue per visible event, per role
    assets/sfx/README-glass.md      the event palette (pop, send, receive, whip, shimmer, impact...)
    sfx_roles.json                  {"card": null, "broll": null} so built-in cues are not doubled
