#!/usr/bin/env python3
"""
Render Remotion compositions into work/anim/ in the right pixel format.

This existed as a throwaway script in a scratch directory for a whole video,
which is the same failure as `run_gates.py` being referenced but never written:
the pipeline could not actually be re-run from the skill alone.

WHICH FORMAT A COMPOSITION NEEDS IS DERIVED, NOT LISTED. A hardcoded name->alpha
map is the lesson-19 trap in a new costume - it would carry one video's scene
list into the next. Instead:

  * a composition referenced from broll.json as "ANIM:<name>" REPLACES the
    picture, so it is opaque and encodes to h264
  * anything else is composited over the picture, so it needs an alpha channel
    and encodes to prores 4444

PNG sequence then encode, never the codec directly: prores collides with the
--crf in remotion.config.ts, and the frame index is padded to whatever width the
sequence needs, so the pattern is read off disk rather than assumed
(lessons.md 71).

    python3 render_remotion.py              # everything the project references
    python3 render_remotion.py loopring     # just these
    python3 render_remotion.py --force      # ignore existing files
    python3 render_remotion.py --list       # what would render, and how
"""
import json, os, shutil, subprocess, sys

ROOT = os.environ.get("EDIT_ROOT") or sys.exit("EDIT_ROOT not set")
RE = f"{ROOT}/remotion"
ANIM = f"{ROOT}/work/anim"
FPS = 50
WORKERS = int(os.environ.get("REMOTION_WORKERS") or 3)
# RENDER_SCALE renders the whole set at a fraction of 3840x2160.
#
# The review preview is 960x540, so a 4K animation set is SIXTEEN TIMES the
# pixels the review can show - on one video that was ~23,500 frames and close
# to four hours before anyone could watch anything. At 0.25 the set matches the
# preview's own resolution exactly and the layout is identical, because every
# composition is authored against the 3840 stage and Remotion scales the whole
# thing.
#
# The MASTER still needs the full-resolution set: re-run this with
# RENDER_SCALE unset (and --force, since the frame count does not change and
# nothing else can tell the two apart) before rendering the 4K.
SCALE = float(os.environ.get("RENDER_SCALE") or 1.0)
CONCURRENCY = int(os.environ.get("REMOTION_CONCURRENCY")
                  or max(2, ((os.cpu_count() or 4) - 2) // max(1, WORKERS)))

# BUNDLE ONCE, RENDER MANY. Passing `src/index.ts` to `remotion render` makes it
# webpack the whole project again for EVERY composition - measured here at 1-2
# minutes each, which on a video with 77 of them is over an hour of doing the
# same work 77 times. `remotion bundle` produces a directory that `render`
# accepts in place of the entry point.
_BUNDLE = None
def entry():
    """The bundle directory, or the entry point if bundling is unavailable."""
    global _BUNDLE
    if _BUNDLE is None:
        out = f"{ROOT}/work/_bundle"
        shutil.rmtree(out, ignore_errors=True)
        r = subprocess.run(["npx", "remotion", "bundle", "src/index.ts",
                            f"--out-dir={out}", "--log=error"], cwd=RE)
        if r.returncode or not os.path.isdir(out):
            print("  !! remotion bundle failed, falling back to per-render bundling")
            _BUNDLE = "src/index.ts"
        else:
            _BUNDLE = out
            print(f"  bundled once -> {out}")
    return _BUNDLE


def opaque_names():
    """Compositions used as b-roll, which replace the picture."""
    out = set()
    p = f"{ROOT}/broll.json"
    if os.path.exists(p):
        for r in json.load(open(p)):
            if isinstance(r, list) and len(r) >= 3 and str(r[2]).startswith("ANIM:"):
                out.add(str(r[2])[5:])
    return out


def wanted():
    """Every composition this project actually references, with its format."""
    op = opaque_names()
    names = set(op)
    p = f"{ROOT}/anims.json"
    if os.path.exists(p):
        names |= {a["name"] for a in json.load(open(p))}
    p = f"{ROOT}/graphics.json"
    if os.path.exists(p):
        g = json.load(open(p))
        names |= set(g.get("cards", {}))
        names |= {c[0] for c in g.get("callouts", [])}
    return {n: (n not in op) for n in sorted(names)}      # name -> needs_alpha


def compositions():
    """Composition ids Remotion actually has, so a typo fails loudly."""
    r = subprocess.run(["npx", "remotion", "compositions", entry()],
                       cwd=RE, capture_output=True, text=True)
    ids = set()
    for line in r.stdout.splitlines():
        parts = line.split()
        if len(parts) >= 4 and parts[1].isdigit() and "x" in parts[2]:
            ids.add(parts[0])
    # A FAILED LISTING IS NOT AN EMPTY PROJECT. `remotion compositions` opens a
    # headless browser to evaluate the root, and under memory pressure it dies
    # on teardown with "Protocol error (Target.closeTarget): Target closed"
    # AFTER bundling and before printing anything. The set then came back empty
    # and the typo guard rejected all 47 real ids as "no such composition",
    # reporting "available: []" -- which reads as a broken project rather than
    # a broken probe, and it exits 0. The guard is a convenience; when it
    # cannot run, say so and let the render decide.
    if not ids:
        print("   !! could not list compositions (remotion compositions "
              f"exited {r.returncode}); skipping the typo guard")
        return None
    return ids


_NEWEST_SRC = None
def _newest_source():
    """The newest mtime among everything that decides a composition's pixels.

    Deliberately coarse: Root.tsx, every component, the json the components
    read (animkeys, sections, captions), and everything under public/. Working out which composition uses
    which component would need a real dependency graph, and being over-eager
    costs a re-render while being under-eager ships the wrong picture.
    Set RENDER_IGNORE_MTIME=1 to fall back to existence-only skipping.
    """
    global _NEWEST_SRC
    if os.environ.get("RENDER_IGNORE_MTIME"):
        return 0.0
    if _NEWEST_SRC is None:
        newest = 0.0
        for base, exts in ((f"{RE}/src", (".tsx", ".ts", ".json")),
                           # public/ MATTERS AS MUCH AS src/. A HookShot plays a
                           # real capture from public/hook, so re-trimming or
                           # re-cropping that clip changes every pixel of the
                           # composition and NOTHING about its duration - the
                           # length check cannot see it, and eight shots on this
                           # video were silently the pre-crop version.
                           (f"{RE}/public", None)):
            if not os.path.isdir(base):
                continue
            for root, _dirs, files in os.walk(base):
                for f in files:
                    if exts is None or f.endswith(exts):
                        newest = max(newest, os.path.getmtime(os.path.join(root, f)))
        _NEWEST_SRC = newest
    return _NEWEST_SRC


def _stale(path):
    return os.path.getmtime(path) < _newest_source() - 1.0


def _readable(path):
    """Is this .mov actually complete, or the wreckage of a killed render?

    A render that is interrupted - a timeout, a ctrl-c, a full disk - leaves a
    multi-megabyte file with no moov atom. Size alone says it is fine, so the
    next run skips it, every later stage reads it as an empty overlay, and the
    graphic silently vanishes from the film while every log line says success.
    That cost a rebuild here: a 13MB costs.mov measured as having no content at
    all, which read as a layout bug in the component rather than a truncated
    file. Ask ffprobe whether the container can be opened.
    """
    r = subprocess.run(["ffprobe", "-v", "error", "-show_entries",
                        "format=duration", "-of", "csv=p=0", path],
                       capture_output=True, text=True)
    try:
        return r.returncode == 0 and float(r.stdout.strip()) > 0
    except ValueError:
        return False


def render(name, alpha, force):
    out = f"{ANIM}/{name}.mov"
    if os.path.exists(out) and os.path.getsize(out) > 10000 and not force:
        if not _readable(out):
            print(f"  {name:<16} TRUNCATED on disk, re-rendering")
            os.remove(out)
        elif _stale(out):
            # SKIPPING ON EXISTENCE ALONE IS A CACHE WITH NO INVALIDATION, and
            # it nearly shipped four wrong graphics: a render was killed
            # part-way, the source was edited, and the restart printed
            # "exists, skipped" for everything the first run had already
            # written - so four counters kept the pre-edit wording AND the
            # pre-edit geometry while every log line said success. The .mov is
            # the only thing the film reads (lessons 39), and it is stale the
            # moment anything that decides its pixels is newer than it
            # (lessons 54, 97, 176).
            print(f"  {name:<16} STALE (source is newer), re-rendering")
            os.remove(out)
        else:
            print(f"  {name:<16} exists, skipped")
            return
    seq = f"{ROOT}/work/_seq_{name}"
    shutil.rmtree(seq, ignore_errors=True)
    os.makedirs(seq)
    # CONCURRENCY IS THE WHOLE RENDER TIME. A composition that plays real
    # footage through OffthreadVideo spends most of its wall clock decoding, and
    # Remotion's default leaves most of the machine idle: measured here, the
    # difference across ~22,000 frames of 4K is hours. Derived from the machine
    # rather than hardcoded, and overridable for a box that needs headroom.
    # START FROM AN EMPTY DIRECTORY. A killed render leaves its frames behind,
    # and the next run writes INTO them. If the two runs pad the index
    # differently even once, `sorted()[0]` is "element-0.png", the width comes
    # out 1, and the %01d pattern finds frame 0, misses frame 1 and stops --
    # 160 stills encoded as a single frame, with ffmpeg saying only "Error
    # during demuxing: No such file or directory".
    shutil.rmtree(seq, ignore_errors=True)
    os.makedirs(seq, exist_ok=True)
    cmd = ["npx", "remotion", "render", entry(), name, seq,
           "--sequence", "--image-format=png", "--log=error",
           f"--concurrency={CONCURRENCY}"]
    if SCALE != 1.0:
        cmd.append(f"--scale={SCALE}")
    r = subprocess.run(cmd, cwd=RE)
    if r.returncode:
        raise SystemExit(f"!! remotion render failed for {name}")
    names = sorted(f for f in os.listdir(seq) if f.endswith(".png"))
    if not names:
        raise SystemExit(f"!! no frames produced for {name}")
    # ORDER BY THE INDEX, NOT BY THE FILENAME, and hand ffmpeg an explicit
    # list. The %0Nd pattern has to guess a padding width and then silently
    # stops at the first index it cannot find; a concat list cannot be wrong
    # about either. It also fixes the lexicographic trap in unpadded names,
    # where "element-10.png" sorts before "element-2.png".
    names.sort(key=lambda f: int(f.split("-")[1].split(".")[0]))
    # RENAME TO A CANONICAL SEQUENCE, then use the image2 pattern. Sorting by
    # the parsed INDEX fixes the ordering ("element-10" sorts before
    # "element-2") and a fixed 6-digit name fixes the padding, so the pattern
    # can no longer guess wrong or stop at a gap -- while still producing
    # EXACTLY one output frame per input. The concat demuxer was tried here and
    # overshoots: per-file `duration` entries plus the trailing repeat, resampled
    # to CFR, turned 250 stills into 253 frames, and a 0.06s drift per scene is
    # enough to fail place.py's duration check.
    for i, f in enumerate(names):
        os.rename(os.path.join(seq, f), os.path.join(seq, f"f_{i:06d}.png"))
    # ALPHA GOES TO QTRLE, NOT PRORES 4444.
    #
    # These overlays are 97-99% transparent by area, which is exactly what
    # run-length encoding is for. Measured on a 320-frame 4K add-on, encoding
    # the same PNG sequence both ways:
    #
    #     prores_ks 4444   ~8 min   217 MB
    #     qtrle            ~8 sec    57 MB
    #
    # and the result is BIT-IDENTICAL where it matters: sampled at six points
    # across the clip, the alpha planes agree to 0.0001 and the worst
    # per-channel RGB difference is 0/255. qtrle is lossless, so that is the
    # expected result rather than a lucky one. On a video with 26 add-ons this
    # is the difference between three hours and ten minutes, and 4 GB of disk.
    #
    # The opaque path stays libx264: those frames are photographic-ish full
    # frames where RLE would be both huge and slow, and lessons 7 already
    # settled the encoder choice there.
    enc = (["-c:v", "qtrle", "-pix_fmt", "argb"] if alpha else
           ["-c:v", "libx264", "-crf", "14", "-preset", "medium", "-tune", "film",
            "-pix_fmt", "yuv420p"])
    subprocess.run(["ffmpeg", "-v", "error", "-framerate", str(FPS),
                    "-start_number", "0", "-i", f"{seq}/f_%06d.png",
                    *enc, "-y", out], check=True)
    shutil.rmtree(seq, ignore_errors=True)
    n = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0",
                        "-count_packets", "-show_entries", "stream=nb_read_packets",
                        "-of", "csv=p=0", out], capture_output=True, text=True).stdout.strip()
    print(f"  {name:<16} {len(names):5} png -> {n:>5} frames  "
          f"{'alpha' if alpha else 'opaque':<6} {os.path.getsize(out)/1e6:7.1f} MB", flush=True)


def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    force = "--force" in sys.argv
    plan = wanted()
    if args:
        # An unknown name used to be skipped in silence while the script still
        # printed success, so a missing render surfaced two stages later as a
        # missing file. Fail here instead.
        have = compositions()
        unknown = [a for a in args if a not in have] if have is not None else []
        if unknown:
            raise SystemExit(f"!! no such composition(s): {unknown}\n"
                             f"   available: {sorted(have)}")
        plan = {a: plan.get(a, True) for a in args}

    else:
        # NOT EVERY ANIM: NAME IS A REMOTION COMPOSITION.
        #
        # broll.json may reference a scene this project built by other means  - 
        # matte_scene.py writes <name>_matted.mov into work/anim/ and the skill
        # documents pointing broll.json straight at it. Those have no
        # composition, so the default plan tried to render one and the run died
        # on "remotion render failed" for a file that was already correct on
        # disk. Explicit arguments still fail loudly on a typo (above); the
        # derived plan simply leaves alone what Remotion does not have, and
        # says which files it is treating as externally produced.
        have = compositions()
        external = [n for n in plan if n not in have] if have is not None else []
        if external:
            plan = {n: a for n, a in plan.items() if n in have}
            for n in external:
                where = os.path.join(ANIM, f"{n}.mov")
                state = "on disk" if os.path.exists(where) else "!! MISSING"
                print(f"  {n:<16} not a Remotion composition, {state} "
                      f" -  left alone")

    os.makedirs(ANIM, exist_ok=True)
    if "--list" in sys.argv:
        for n, alpha in plan.items():
            print(f"  {n:<16} {'alpha (overlay)' if alpha else 'opaque (b-roll)'}")
        return
    # CONCURRENT, BUT MODESTLY, AND THE NUMBER IS MEASURED. A single Remotion
    # render already runs at `cores - 2`, so stacking whole compositions mostly
    # re-divides the same cores rather than finding idle ones. Measured on three
    # short compositions on a 12-core machine: 147s one at a time at
    # concurrency 10, versus 123s three at a time at concurrency 3. That is 16%,
    # not a multiple, and it comes from per-composition startup overlapping
    # rather than from more parallel rendering. Worth taking, not worth
    # oversubscribing for: WORKERS stays small and the per-render concurrency is
    # divided so the total never exceeds what one render used to ask for.
    # Set REMOTION_WORKERS=1 to get the old strictly-serial behaviour back.
    # See lessons 223: caching bespoke animations is not a speed strategy, and
    # this is the honest size of the alternative.
    if WORKERS <= 1 or len(plan) <= 1:
        for n, alpha in plan.items():
            render(n, alpha, force)
    else:
        from concurrent.futures import ThreadPoolExecutor, as_completed
        with ThreadPoolExecutor(max_workers=WORKERS) as ex:
            futs = {ex.submit(render, n, alpha, force): n
                    for n, alpha in plan.items()}
            for f in as_completed(futs):
                f.result()          # re-raise a failed render, do not swallow it
    print(f"{len(plan)} composition(s) rendered")


if __name__ == "__main__":
    main()
