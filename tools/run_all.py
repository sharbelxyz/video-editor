#!/usr/bin/env python3
"""
Walk the whole edit, stopping at the points where a human has to decide.

    python3 run_all.py                 # run from wherever it left off
    python3 run_all.py --from cut      # force a restart at a stage
    python3 run_all.py --only sfx      # one stage
    python3 run_all.py --list          # what the stages are and what each needs
    python3 run_all.py --yes-4k        # cross the master gate (needs approval)

Two design rules, both learned the hard way on this pipeline:

FAIL LOUDLY, EARLY. Every stage declares the files it needs. A missing input
stops the run with the name of the file and the stage that produces it, instead
of a tool half-succeeding on stale data forty minutes in.

GATES ARE REAL. The 4K master and anything that publishes require an explicit
flag. A pipeline that renders a 32GB master because it "finished" is a pipeline
that spends someone's disk and afternoon without being asked.
"""
import argparse, json, os, subprocess, sys, time

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.environ.get("EDIT_ROOT") or sys.exit(
    "EDIT_ROOT not set. Refusing to guess: a silent default here operates on\n"
    "the WRONG PROJECT, and ~/video-edit/current has never existed.")
WORK = f"{ROOT}/work"
PY = os.environ.get("VIDEO_PY", os.path.expanduser("~/.video-edit-venv/bin/python"))


def sh(*cmd, **kw):
    # NEVER let the engine scripts import a cached plan.py (lessons 148).
    # Python validates a .pyc on (source mtime in whole SECONDS, source size),
    # and the single most common plan.py edit - moving a beat spec between
    # SPOKEN and OVERLAY_SPOKEN - leaves the file BYTE-IDENTICAL in size. Edit
    # and re-run inside the same second and the stale bytecode is imported, so
    # a correct fix produces the old behaviour and reads as "nothing changed".
    env = dict(os.environ, PYTHONDONTWRITEBYTECODE="1")
    r = subprocess.run(cmd, cwd=kw.get("cwd", ROOT), env=env)
    if r.returncode != 0:
        raise SystemExit(f"\n!! failed: {' '.join(str(c) for c in cmd)}")


def tool(name, *args):
    sh(PY, os.path.join(HERE, name), *args)


# name, description, required inputs (relative to ROOT), what it produces
STAGES = [
    ("fetch",      "pull footage from Drive",            [],                          "raw/"),
    # channels FIRST, before anything reads the audio. A camera that recorded the
    # mic to one channel ruins the master silently, and both cutters need the
    # measurement to fold it. See lessons.md 6.
    ("channels",   "measure per-clip channel levels",    ["raw"],                     "channels.json"),
    ("proxies",    "make editing proxies",               ["raw"],                     "work/proxy/"),
    # which stretches show the FACE - including camera-only moments inside a
    # screen recording. Overlays and captions key off this. lessons.md 88.
    ("camera",     "camera-only spans per clip",         ["work/proxy"],              "camera_spans.json"),
    ("transcribe", "whisper + force alignment",          ["raw"],                     "work/transcript/*.aligned.json"),
    ("seed",       "first piece table",                  ["work/transcript"],         "work/pieces.json"),
    ("kills",      "resolve phrase-anchored kills",      ["kills_spec.json"],         "kills.json"),
    ("cut",        "apply kills + dead-air removal",     ["work/pieces.json"],        "work/pieces.json"),
    # place.py resolves every graphic from a spoken CUE to a timeline slot and
    # WRITES broll.json + overlays.json. Nothing else produces them, so without
    # this stage `broll` runs against whatever the last video left behind.
    ("place",      "cues -> broll.json + overlays.json", ["work/pieces.json"],        "broll.json"),
    ("broll",      "place b-roll and animations",        ["broll.json"],              "work/pieces.json"),
    # word-locked element beats. A guessed stagger was 2.3s early on one list.
    ("rebeat",     "word-lock animation beats",          ["work/pieces.json"],        "remotion/src/animkeys.json"),
    ("derive",     "sections, bubble rect, hook shots",  ["work/transcript"],         "sections.json"),
    ("anims",      "render Remotion compositions",       ["remotion/src"],            "work/anim/"),
    ("graphics",   "render cards, callouts, scenes",     ["graphics.json"],           "work/overlays/"),
    ("preview",    "assemble the preview",               ["work/pieces.json"],        "out/PREVIEW.mp4"),
    # EVERYTHING after the picture, in one pass: sections re-derived against the
    # current cut, hook captions, the caption + card tracks, sound and music,
    # the overlay composite and the held-then-faded ending. `preview.py` writes
    # picture and voice ONLY, so a preview that has not been through finish
    # looks like the sound was deleted. Run it after EVERY picture rebuild.
    ("finish",     "sound, captions, cards, ending",     ["out/PREVIEW.mp4"],         "work/mix_with_sfx.wav"),
    ("gates",      "the five verification gates",        ["out/PREVIEW.mp4"],         "PASS/FAIL"),
    ("master",     "4K master  [GATED]",                 ["out/PREVIEW.mp4"],         "out/*_4K.mp4"),
    # The master and the preview are cut by SEPARATE programs. Every defect that
    # has survived to a finished file lived in that gap: a punch the preview
    # never applied, a seam that put picture 160ms late. Comparing the two is the
    # only thing that looks at both. lessons 122, 123.
    ("compare",    "master vs the approved preview",     ["out/PREVIEW.mp4"],         "PASS/FAIL"),
]


def master_path():
    import glob
    g = sorted(glob.glob(os.path.join(ROOT, "out", "*_4K.mp4")))
    return g[0] if g else os.path.join(ROOT, "out", "master_4K.mp4")


def have(rel):
    p = os.path.join(ROOT, rel)
    if "*" in rel:
        import glob
        return bool(glob.glob(p))
    return os.path.exists(p)


def require(stage, needs):
    missing = [n for n in needs if not have(n)]
    if missing:
        # first writer wins: several stages rewrite pieces.json, but the one
        # to point someone at is the stage that CREATES it
        producer = {}
        for nm, _, _, out in STAGES:
            producer.setdefault(out.rstrip("/*"), nm)
        hint = ""
        for m in missing:
            for k, v in producer.items():
                if k and (m.startswith(k) or k.startswith(m)):
                    hint = f"  (produced by stage '{v}')"
                    break
        raise SystemExit(
            f"\n!! stage '{stage}' needs {', '.join(missing)}{hint}\n"
            f"   run:  python3 run_all.py --from {stage}")


def proj(script, *a):
    """Run one of the per-video engine scripts, which live in the PROJECT root
    (copied from tools/project/ at setup), not in the toolbox. A missing one is
    a setup error, not a crash - say which and how to fix it."""
    path = os.path.join(ROOT, script)
    if not os.path.exists(path):
        raise SystemExit(
            f"\n!! {script} is not in {ROOT}.\n"
            f"   The per-video engine is copied in at setup:\n"
            f"     cp {HERE}/project/*.py \"$EDIT_ROOT/\"\n"
            f"   then edit plan.py for this video's content.")
    sh(PY, path, *a)


def run(stage, args):
    require(stage, dict((s[0], s[2]) for s in STAGES)[stage])
    t0 = time.time()
    print(f"\n=== {stage} ".ljust(60, "="))

    if stage == "fetch":       tool("fetch_footage.py")
    elif stage == "channels":  tool("channels.py")
    elif stage == "proxies":   tool("make_proxies.py")
    elif stage == "camera":    tool("detect_camera_only.py", "--write")
    elif stage == "transcribe":
        sh("bash", os.path.join(HERE, "transcribe.sh"))
        tool("align_words.py")
    elif stage == "seed":      tool("seed_pieces.py")
    elif stage == "kills":
        # The head and tail of every take, measured against the aligned words,
        # BEFORE the kills are resolved. This was a paragraph in the skill for
        # two videos and came back as a note both times ("you keep a second
        # extra after I'm done talking, you do it repeatedly"), because the
        # dead-air pass measures LEVEL and a breath is not silent.
        tool("trim_holds.py")
        tool("make_kills.py")
    elif stage == "cut":       tool("recut.py")
    elif stage == "place":
        proj("place.py")
        # place.py resolves ANIMATIONS from spoken cues and rewrites broll.json
        # wholesale; the footage cutaways are merged in afterwards, and a hand
        # edit is lost the next time anything moves. This was documented as
        # step 5 and was NOT in the runner, so every re-run through run_all
        # silently shipped a cut with no cutaways in it at all.
        if os.path.exists(os.path.join(ROOT, "add_footage.py")):
            proj("add_footage.py")
    elif stage == "broll":
        tool("add_broll.py")
        # the punch is a PICTURE decision and belongs to the cut, so both
        # cutters read the same flags. It used to be derived inside the master
        # (lessons 157), which the preview cannot see because it runs first.
        tool("derive_punch.py")
        # a wordless camera sliver right before a cutaway plays as a stray shot,
        # and add_broll only absorbs slivers BETWEEN two cutaways (lessons 297)
        tool("absorb_slivers.py")
    elif stage == "rebeat":    proj("rebeat.py")
    elif stage == "derive":
        tool("derive_sections.py", "--write")
        tool("propose_hook_shots.py", "--write")
        # bubbles need the animations, so only if they exist yet
        if os.path.isdir(f"{WORK}/anim"):
            tool("detect_bubble.py", "--check")
    elif stage == "anims":
        # Everything the project references, in the right pixel format. Cards
        # and callouts are Remotion components now too, so this covers them.
        tool("render_remotion.py")
    elif stage == "graphics":
        # the legacy HTML renderers, for projects still using overlay/*.html
        for t in ("render_overlays.py", "render_callouts.py", "render_scenes.py"):
            if os.path.exists(os.path.join(HERE, t)):
                tool(t)
    elif stage == "preview":
        tool("preview.py")
        # align --master needs work/words.json + work/render_audio.wav, which only
        # run_gates wrote, so a FIRST preview always died here. Transcribe the
        # PRE-fade preview audio (lessons 242) when they are missing or stale.
        wj, pv = f"{WORK}/words.json", f"{WORK}/pv_audio.wav"
        if os.path.exists(pv) and (not os.path.exists(wj) or os.path.getmtime(wj) < os.path.getmtime(pv)):
            sh("ffmpeg", "-v", "error", "-y", "-i", pv, "-ac", "1", "-ar", "16000",
               "-c:a", "pcm_s16le", f"{WORK}/render_audio.wav")
            sh("whisper-cli", "-m", os.path.expanduser("~/video-edit/models/ggml-large-v3-turbo.bin"),
               "-f", f"{WORK}/render_audio.wav", "-l", "en", "-ml", "1", "-sow", "-oj",
               "-of", f"{WORK}/words", "-np")
        tool("align_words.py", "--master")     # timeline-accurate word positions
    elif stage == "finish":    proj("finish.py")
    elif stage == "gates":     tool("run_gates.py", f"{ROOT}/out/PREVIEW.mp4")
    elif stage == "master":
        if not args.yes_4k:
            raise SystemExit(
                "\n!! 'master' is gated. It writes ~32GB and should only run\n"
                "   after the preview is approved. Re-run with --yes-4k.")
        tool("check_space.py"); tool("render_pieces.py")
        tool("assemble.py", "audio"); tool("finalize.py")
        # captions + sound onto the master, so it matches the approved preview
        # the 4K caption track must exist BEFORE finish_master, which burns it
        # into the picture. Nothing else in the master stage produces it.
        tool("render_remotion.py", "hookcaps")
        # finish_master_clean, NOT finish_master: the old path muxes the mix
        # before the caption and ending seams, and leaves a first pts of 0.021s
        # with gaps and a duplicate at both seams. All five gates passed that
        # twice (lessons 183-184, 270). It needs work/words.aligned.json, which
        # the PREVIEW stage produces via align_words.py --master.
        if not os.path.exists(f"{ROOT}/work/words.aligned.json"):
            raise SystemExit(
                "\n!! work/words.aligned.json is missing. Run the preview stage\n"
                "   first (it runs align_words.py --master); finish_master_clean\n"
                "   cannot place the captions without it.")
        tool("finish_master_clean.py")
        tool("make_captions.py")          # SRT + chapters for the upload
        tool("make_fcpxml.py")            # editable Final Cut project
    elif stage == "compare":
        # run_gates on the MASTER, not just the preview: the master is a
        # different render and has failed gates the preview passed.
        tool("run_gates.py", master_path())
        tool("compare_builds.py")
    print(f"--- {stage} ok ({time.time()-t0:.0f}s)")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--from", dest="start")
    ap.add_argument("--only")
    ap.add_argument("--list", action="store_true")
    ap.add_argument("--yes-4k", action="store_true")
    a = ap.parse_args()

    if a.list:
        print(f"EDIT_ROOT = {ROOT}\n")
        for n, d, needs, out in STAGES:
            ok = "ok " if have(out.rstrip("/*")) else "   "
            print(f"  {ok}{n:<11} {d:<34} -> {out}")
        print("\n  'ok' means the output already exists.")
        return

    names = [s[0] for s in STAGES]
    if a.only:
        run(a.only, a); return
    start = names.index(a.start) if a.start else 0
    for n in names[start:]:
        if n == "master" and not a.yes_4k:
            print(f"\n=== stopping before 'master' (gated). "
                  f"Approve the preview, then --yes-4k.")
            break
        run(n, a)


if __name__ == "__main__":
    main()
