# The review desk

`index.html` is a one-page workspace for running edits: start one by naming it
and dropping in the footage, write the brief, then watch the cut and pin notes
to exact frames. Several edits live side by side and you switch between them.

It is optional. The skill works without it, with notes typed into chat. The
desk earns its place when a review runs to more than three or four notes,
because a note pinned to a frame cannot drift the way "about two minutes in"
can.

## Publishing it for someone

It is a plain HTML page, so publish it as an artifact on their account:

1. **Restyle it first.** The palette and typeface at the top of `index.html`
   are the placeholder defaults. Replace the eight values in `:root` and the
   font with the ones in their configured `brand/brand-guidelines.md`, so the
   desk looks like the videos it reviews.
2. **Publish the file** as an artifact and give it a title.
3. **Declare the database and assets**, or nothing is saved between visits:

   ```json
   { "db": { "rules": [
       { "path": "notes",    "read": "view", "write": "interact" },
       { "path": "projects", "read": "view", "write": "interact" } ] },
     "user": {}, "assets": {} }
   ```

   The page must be published before the declaration is applied, and the
   declaration before anyone uses it.
4. **Give them the link.** It is private to them until they share it.

## How the loop runs

**Starting an edit.** They name it, drop in every file, and tag each one as a
camera take, a screen share, b-roll or music. The page measures each file's
duration and dimensions rather than trusting what was typed, because a 25fps
take under a 50fps brief makes every later timestamp wrong and nothing
downstream notices. They write the brief, pick the skill, and press **Create**.
That assembles one prompt with the files, their roles, the measured frame rate
and the brief.

**Reviewing.** They drop the cut in, scrub, and press `C` at any frame to pin a
note. Notes carry a category, land on the scrubber as marks, and clicking one
seeks to it.

**Applying.** **Apply notes** stamps the open notes with a batch id, marks them
`sent`, and hands over a prompt telling you to read that batch from the
database rather than from retyped text. Read them, fix them in timestamp
order, and set each one's `status` to `fixed` as you go: they turn green in
their list while you work, which is how they can see progress without asking.

## What it cannot do

**It cannot start a run.** No page can execute anything on someone's machine.
Both buttons assemble a prompt and put it on the clipboard; a human pastes it.
Anything that implied otherwise would be a lie told by a button.

**It does hold the video, at any size.** One asset is capped at 32MB and a
real preview runs well past that, so a big cut is SLICED into 28MB parts, each
stored as its own asset, and the page puts it back together with `Blob()`
before playing. Byte slices reassemble into the original file exactly, so
nothing is re-encoded and nothing is lost. Attach once and it plays in the
page from then on, which is the point: timestamped notes need the picture in
front of you, not a link.

Loading from disk is still there for when you would rather not upload:

- **Write `cutPath` on the project** when you render a cut, as the absolute
  path on the machine that produced it. The page prints it above the picker
  with a Copy button, so there is never a question of which file this edit
  wants. This is the part that matters, and it is yours to set:
  `{"op":"update","path":"projects/<id>","data":{"cutPath":"/abs/path.mp4"}}`
- **The handle is remembered** where the File System Access API exists
  (Chromium). Picking once stores the handle in IndexedDB, and returning to the
  edit offers **Reopen last cut**, which needs one permission click and no file
  dialog. Safari and Firefox have no such API and fall back to the picker.
Notes, briefs, file names, roles and measurements always persist.

**The clipboard is not guaranteed.** Some surfaces block it and some resolve
the write without performing it, so the page verifies by reading back, falls
back to `execCommand`, and failing both leaves the text selected and says
"Press Cmd+C" rather than claiming success.
