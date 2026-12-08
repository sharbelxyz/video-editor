#!/usr/bin/env python3
"""Everything that happens AFTER a picture rebuild, in one command.

`run_all.py --only preview` writes picture and voice only. Sound, music, hook
captions and every alpha overlay are separate passes muxed on top, and they all
write to the same out/PREVIEW.mp4 - so a half-finished picture overwrites the
finished file and the preview looks like the sound was deleted. Run this after
EVERY picture rebuild.

    python3 finish.py                # preview (960x540)
    python3 finish.py --master FILE  # the 4K master

Generalised from the previous video's finish.sh, which only knew about section
cards and three CTAs. Every alpha overlay now comes from overlays.json, so a
myth card and a callout ride the same path as a section card.
"""
import json, os, subprocess, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import cues                                                  # noqa: E402

E = os.environ["EDIT_ROOT"]
# two levels up from tools/project/, so a user who installs the skill
# under any name still resolves it
SKILL = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
PY = os.path.expanduser("~/.video-edit-venv/bin/python")
WORK = f"{E}/work"


def run(cmd, **kw):
    r = subprocess.run(cmd, **kw)
    if r.returncode:
        raise SystemExit(f"FAILED: {' '.join(str(c) for c in cmd[:6])} ...")
    return r


def dur(path):
    out = subprocess.run(["ffprobe", "-v", "error", "-show_entries",
                          "format=duration", "-of", "csv=p=0", path],
                         capture_output=True, text=True).stdout.strip()
    if not out:
        raise SystemExit(f"cannot read duration of {path}")
    return float(out)


def render_alpha(comp, out):
    """Render a composition to a prores 4444 .mov with alpha, via PNGs.

    The frame index is padded to whatever width the sequence needs - 405 frames
    gives element-000.png, 2825 gives element-0000.png - so the pattern is read
    off disk rather than assumed (lessons 71).
    """
    import shutil
    # no extension on the sequence DIRECTORY - remotion rejects one outright
    seq = f"{WORK}/_seq_{comp}_{os.path.splitext(os.path.basename(out))[0]}"
    shutil.rmtree(seq, ignore_errors=True)
    os.makedirs(seq)
    # BUNDLE FIRST, THEN RENDER THE BUNDLE. `remotion render src/index.ts` is
    # rejected outright by Remotion 4.0.518 with "No id for composition
    # passed" - it no longer accepts an entry point in this position - so the
    # caption track silently failed to build and finish.py died one line
    # later. render_remotion.py already takes this route for its own speed
    # reasons (it webpacks once instead of once per composition); this is the
    # same call, and it is the one the CLI still supports.
    bundle = f"{WORK}/_capbundle"
    # THE BUNDLE IS A BUILD ARTIFACT AND GOES STALE. captions.json is IMPORTED
    # by HookCaptions, so webpack compiles its contents INTO the bundle. Caching
    # the bundle on "does the directory exist" meant finish.py could regenerate
    # captions.json, copy it into remotion/src, print the new chunks in its own
    # log -- and then render the caption track from a bundle built hours earlier
    # with the old text. Every symptom pointed at the chunker, which was right
    # all along. Rebuild whenever any source is newer than the bundle
    # (lessons 39: re-render the artifact, not just the source).
    def _newest(root):
        newest = 0.0
        for dirpath, dirnames, filenames in os.walk(root):
            dirnames[:] = [d for d in dirnames if d != "node_modules"]
            for f in filenames:
                try:
                    newest = max(newest, os.path.getmtime(os.path.join(dirpath, f)))
                except OSError:
                    pass
        return newest

    stale = True
    if os.path.isdir(bundle):
        src_t = max(_newest(f"{E}/remotion/src"), _newest(f"{E}/remotion/public"))
        stale = src_t > _newest(bundle)
        if stale:
            print("  caption bundle is STALE, rebuilding")
            shutil.rmtree(bundle, ignore_errors=True)
    if not os.path.isdir(bundle):
        run(["npx", "remotion", "bundle", "src/index.ts", f"--out-dir={bundle}",
             "--log=error"], cwd=f"{E}/remotion")
    run(["npx", "remotion", "render", bundle, comp, seq,
         "--sequence", "--image-format=png", "--log=error"], cwd=f"{E}/remotion")
    names = sorted(f for f in os.listdir(seq) if f.endswith(".png"))
    if not names:
        raise SystemExit(f"no frames produced for {comp}")
    width = len(names[0].split("-")[1].split(".")[0])
    # ALPHA GOES TO QTRLE, NOT PRORES 4444 (lessons 244). qtrle is lossless and
    # about sixty times faster on a track that is 97% transparent; at 3840x2160
    # the prores path is minutes per overlay for a bit-identical result.
    run(["ffmpeg", "-v", "error", "-framerate", "50",
         "-i", f"{seq}/element-%0{width}d.png",
         "-c:v", "qtrle", "-pix_fmt", "argb", "-y", out])
    shutil.rmtree(seq, ignore_errors=True)
    print(f"  {comp}: {len(names)} frames -> {os.path.basename(out)}")


def dur_stream(path, stream):
    """Duration of one stream, which is not always the container duration."""
    out = subprocess.run(
        ["ffprobe", "-v", "error", "-select_streams", stream,
         "-show_entries", "stream=duration", "-of", "csv=p=0", path],
        capture_output=True, text=True).stdout.strip()
    try:
        return float(out)
    except ValueError:
        return None

FPS_OUT = 50


def nframes(path):
    """Count packets. A container's declared duration and its frame count
    disagree by up to a few frames, and verify_frames tests the COUNT - so
    anything that has to satisfy the gate must measure the same quantity the
    gate measures (lessons 171)."""
    out = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0",
                          "-count_packets", "-show_entries", "stream=nb_read_packets",
                          "-of", "csv=p=0", path], capture_output=True, text=True).stdout.strip()
    return int(out) if out.isdigit() else None



def locked(path):
    """Both halves of verify_frames' A/V LOCK, asked exactly as it asks them.

    The lock has two conditions and this block only ever checked one. The
    second -- frame count against the CONTAINER's declared duration -- is what
    failed a build that finish.py had just reported as locked: 42109 frames
    (842.180s) inside a container declaring 842.218s, so `round(vd * FPS)` came
    to 42111 and the gate wanted a difference of at most 1. `-shortest` on a
    stream copy ends the mux on a packet boundary and leaves the container
    longer than the picture, which satisfies the drift test and fails this one.
    Checking only the half that happens to pass is how a self-check stops being
    a check (lessons 162, 171).
    """
    n = nframes(path)
    vd = dur(path)
    va = dur_stream(path, "v:0") or vd
    ad = dur_stream(path, "a:0")
    if not all((n, vd, ad)):
        return False, 0.0
    return (abs(n - round(vd * FPS_OUT)) <= 1 and abs(ad - va) < 0.05), ad - va


def _tail_source():
    """The source clip the cut ends on, and the source second it ends at, so
    the ending can be extended with footage that was simply trimmed."""
    import glob as _glob
    try:
        ps = json.load(open(f"{WORK}/pieces.json"))
    except Exception:
        return None, None
    if not ps:
        return None, None
    last = ps[-1]
    # raw/ may be FLAT. gdown creates a subfolder when it downloads a Drive
    # folder, but footage fetched any other way sits directly in raw/ - and
    # preview.py and matte_scene.py already allow for that while these did
    # not. The failure is silent and lands at the very end: no tail source
    # means no live second before the fade (lessons 116), and because the
    # preview and the master resolve it in SEPARATE files, one of them
    # finding it and the other not is exactly the class of bug lessons 184
    # is about.
    hits = (_glob.glob(f"{E}/raw/clips/{last['clip']}.*")
            or _glob.glob(f"{E}/raw/*/{last['clip']}.*")
            or _glob.glob(f"{E}/raw/{last['clip']}.*"))
    if not hits:
        return None, None
    src = hits[0]
    total = dur(src) or 0
    return (src, last["b"]) if total > last["b"] + 0.2 else (None, None)

def derive_sections():
    """sections.json (chapters + the caption/upload package) and the music
    length, both re-derived against the CURRENT cut rather than carried over."""
    # A SECTION CARD MAY BE EITHER AN OVERLAY OR A SCENE.
    #
    # This used to read overlays.json only and regex the titles out of Root.tsx,
    # which encoded one video's shape twice over: a video whose cards are
    # full-frame SCENES (because its screen recordings leave nowhere to put an
    # add-on) produced ZERO sections, and silently - no chapters, no upload
    # package, and the hook music fell back to a hardcoded 56s. Titles now come
    # from plan.SECTION_TITLES, which is where this video's content belongs.
    import re
    sys.path.insert(0, E)
    import plan as _plan
    cards = []
    for src, key in ((f"{E}/overlays.json", "id"), (f"{E}/broll.json", None)):
        if not os.path.exists(src):
            continue
        for r in json.load(open(src)):
            if key:
                name, t = r.get(key, ""), r.get("t")
            else:
                name = str(r[2])[5:] if str(r[2]).startswith("ANIM:") else ""
                t = r[0]
            # "sub" as well as "sec". A PREFIX TEST IS A HIDDEN ALLOW-LIST
            # (lessons 166, which is the same bug in sound.kind_of): a video
            # that names its subsection cards sub2/sub3 lost them from the
            # chapter list, the upload package and the caption titles, with no
            # error - the only symptom is two missing chapters nobody counted.
            # MATCH THE LIST THAT DEFINES A SECTION, NOT A PREFIX.
            #
            # This used to collect anything starting with "sec"/"sub", which is
            # a hidden allow-list in both directions: a card named sub2 was
            # missed (lessons 166), and a SCENE named `security` was collected
            # as a section card it has nothing to do with (lessons 253). The
            # second is the dangerous one - the hook music length is secs[0].t,
            # so a stray name sorting first would cut the bed at the wrong
            # moment with no error anywhere.
            #
            # plan.SECTION_TITLES is the list that says what a section IS.
            # The prefix remains as a fallback for older projects that predate
            # it, and is only consulted when the table is absent.
            _titles = getattr(_plan, "SECTION_TITLES", None)
            _is_card = (name in _titles) if _titles else (
                name.startswith("sec") or name.startswith("sub"))
            if _is_card and t is not None:
                cards.append((name, float(t)))
    titles = getattr(_plan, "SECTION_TITLES", None)
    if not titles:
        root = open(f"{E}/remotion/src/Root.tsx").read()
        found = re.findall(r'\{n: "([^"]*)",\s*title: "([^"]*)"\}', root)
        titles = {f"sec{i:02d}": t for i, t in enumerate(found)}
    secs = []
    for i, (name, t) in enumerate(sorted(cards, key=lambda c: c[1])):
        ent = titles.get(name)
        if ent is None:
            print(f"  !! no title for {name} - add it to SECTION_TITLES in plan.py")
            continue
        n, title = ent if isinstance(ent, (tuple, list)) else ("", ent)
        # KEEP THE CARD'S NAME. Root.tsx draws one <Composition> per section and
        # needs an id for it; without this the array comes back with no `id`,
        # every composition registers as `id={undefined}`, and Remotion refuses
        # the whole Root with "No id for composition passed" - which surfaces
        # two stages later as the caption track failing to render rather than
        # as anything to do with sections (lessons 99).
        secs.append({"id": name, "n": n, "title": title,
                     "t": round(t, 2), "card": i})
    secs.sort(key=lambda s: s["t"])
    json.dump(secs, open(f"{E}/sections.json", "w"), indent=1)
    json.dump(secs, open(f"{E}/remotion/src/sections.json", "w"), indent=1)

    # music out just before the first section line
    hook_end = secs[0]["t"] if secs else 56.0
    m = json.load(open(f"{E}/music.json"))
    m[0]["dur"] = round(hook_end - 0.9, 1)
    json.dump(m, open(f"{E}/music.json", "w"), indent=1)
    print(f"  {len(secs)} sections, hook music out at {m[0]['dur']}s")
    return hook_end


def _plan():
    sys.path.insert(0, E)
    import plan
    return plan


def _matte_fg(base, o, w):
    """The presenter's cut-out over one overlay's span, matted from the delivered base."""
    import hashlib
    # key on the PICTURE INSIDE THE SPAN, not the whole file: a change elsewhere
    # in the film must not re-matte every cut-out (each costs minutes)
    h = hashlib.md5(json.dumps([o["t"], o["dur"], w]).encode())
    for k in range(5):
        tt = o["t"] + o["dur"] * k / 4 - (0.04 if k == 4 else 0)
        h.update(subprocess.run(["ffmpeg", "-v", "error", "-ss", f"{tt:.3f}", "-i", base, "-frames:v", "1",
                                 "-vf", "scale=96:54", "-f", "rawvideo", "-pix_fmt", "gray", "-"],
                                capture_output=True).stdout)
    sig = h.hexdigest()[:10]
    out = f"{WORK}/anim/fgmask_{o['id']}_{w}_{sig}.mkv"
    if not os.path.exists(out):
        print(f"  matting {o['id']} ({o['dur']:.1f}s at {w}px)")
        # one retry: CoreML occasionally fails a session under memory pressure
        # (seen once on sec07 while another render held the machine), and the
        # same command succeeds immediately on a second run
        cmd = [PY, f"{E}/matte_fg.py", base, str(o["t"]), str(o["dur"]), out + ".part.mkv"]
        if subprocess.run(cmd).returncode != 0:
            print(f"  matte {o['id']} failed once, retrying")
            run(cmd)
        os.replace(out + ".part.mkv", out)
    return out


def composite(base, out, w, h, captrack, mix):
    """Lay every alpha overlay, then the caption track, then the mixed audio."""
    overlays = json.load(open(f"{E}/overlays.json"))
    have = [o for o in overlays if os.path.exists(f"{WORK}/anim/{o['id']}.mov")]
    missing = [o["id"] for o in overlays if o not in have]
    if missing:
        raise SystemExit(f"overlay .mov missing for {missing} - render them first")

    ins = ["-i", base]
    pre, ov, cur = [], [], "0:v"
    # BEHIND-THE PRESENTER OVERLAYS (this video's glass system): after the graphic, lay
    # their own cut-out back on top. The cut-out is matted from THIS base (the
    # delivered picture), so it is the film frame for frame whatever the piece
    # table did underneath (lessons 269). Cached per span + base signature.
    behind = set(getattr(_plan(), "BEHIND", set()) or set())
    k = 0
    for o in have:
        ins += ["-i", f"{WORK}/anim/{o['id']}.mov"]
        k += 1
        pre.append(f"[{k}:v]scale={w}:{h},setpts=PTS-STARTPTS+{o['t']}/TB[c{k}]")
        ov.append(f"[{cur}][c{k}]overlay=0:0:eof_action=pass:shortest=0[v{k}]")
        cur = f"v{k}"
        if o["id"] in behind:
            # the presenter's pixels come from the BASE at the same moment (the read
            # matte_fg made, same -ss), the mask from the grey FFV1 file
            fg = _matte_fg(base, o, w)
            ins += ["-ss", f"{o['t']:.4f}", "-t", f"{o['dur']:.4f}", "-i", base, "-i", fg]
            k += 2
            pre.append(f"[{k-1}:v]format=rgba,setpts=PTS-STARTPTS[b{k}];[{k}:v]scale={w}:{h},format=gray,setpts=PTS-STARTPTS[m{k}];"
                       f"[b{k}][m{k}]alphamerge,format=rgba,setpts=PTS-STARTPTS+{o['t']}/TB[c{k}]")
            ov.append(f"[{cur}][c{k}]overlay=0:0:eof_action=pass:shortest=0[v{k}]")
            cur = f"v{k}"
    n = k
    ins += ["-i", captrack, "-i", mix]
    # eof_action=pass matters: the caption track only covers the hook and the
    # rest of the film must pass through untouched.
    ov.append(f"[{cur}][{n+1}:v]overlay=0:0:eof_action=pass:shortest=0,format=yuv420p[vout]")
    run(["ffmpeg", "-v", "error", *ins,
         "-filter_complex", ";".join(pre + ov),
         "-map", "[vout]", "-map", f"{n+2}:a",
         "-c:v", "libx264", "-crf", "18", "-preset", "medium",
         "-tune", "film", "-x264-params", "aq-mode=3",
         "-c:a", "aac", "-b:a", "192k", "-y", out])
    print(f"  composited {n} overlay(s)")


def main():
    master = None
    if "--master" in sys.argv:
        master = sys.argv[sys.argv.index("--master") + 1]
    base_src = master or f"{E}/out/PREVIEW.mp4"
    if not os.path.exists(base_src):
        raise SystemExit(f"no picture at {base_src}")
    w, h = (3840, 2160) if master else (960, 540)

    # REFUSE TO RUN ON AN ALREADY-FINISHED FILE.
    #
    # preview.py and finish.py both write out/PREVIEW.mp4: the first writes the
    # raw picture, the second overwrites it with the composite. Running finish
    # twice therefore lays every overlay down a SECOND time, on top of itself,
    # and re-applies the end fade - and the result looks almost right, which is
    # the dangerous kind of wrong. Fingerprint what we produced and bail.
    stamp = f"{WORK}/finished.json"
    if os.path.exists(stamp):
        prev = json.load(open(stamp))
        if prev.get("path") == base_src and prev.get("size") == os.path.getsize(base_src):
            raise SystemExit(
                f"{base_src} is ALREADY the finished file (same size as the last\n"
                f"finish.py output). Compositing it again would double every\n"
                f"overlay. Re-run preview.py first to rewrite the raw picture.")

    print("=== sections + music, re-derived against the current cut ===")
    hook_end = derive_sections()

    print("=== hook captions ===")
    # HOOK_END must fall AFTER the last word of the hook, never inside it.
    # Deriving it as "the section card minus a second" chopped the final chunk
    # to "Let's" instead of "Let's get started." - so take the last word that
    # ends before the first section and clear it.
    hook_stop = round(hook_end - 1.0, 2)
    wp = f"{WORK}/words.aligned.json"
    if os.path.exists(wp):
        ws = json.load(open(wp))["transcription"]
        # NOT `w`: that is the frame width, used 200 lines below to name the
        # caption track. Shadowing it produced a sequence directory named after
        # every caption span and an "OSError: File name too long".
        wspan = [(x["offsets"]["from"] / 1000, x["offsets"]["to"] / 1000) for x in ws]
        # STOP AT THE FIRST WORD OF THE NEXT SECTION. hook_end is the section
        # CARD's own position, which is the real structural boundary, so the
        # last hook word is the last one starting before it and section one
        # begins with the first one starting after.
        #
        # Two earlier rules both failed here. "Any word ending before
        # hook_end + 0.05" let "Here's" -- section one's first word -- keep a
        # caption. Splitting on the largest nearby PAUSE worked until the
        # dead-air pass removed the pauses, and then it chose the gap after
        # "own." and dropped "Let's get started." from the hook entirely.
        nxt = [a for a, _ in wspan if a >= hook_end - 0.25]
        prev = [b for _, b in wspan if b <= hook_end + 0.25]
        if nxt:
            hook_stop = round(min(nxt) - 0.06, 2)
            if prev:                       # never cut inside the last hook word
                hook_stop = round(max(hook_stop, max(prev) + 0.04), 2)
    print(f"  hook ends {hook_end:.2f}s, captions stop {hook_stop:.2f}s")
    env = dict(os.environ, HOOK_END=str(hook_stop))
    run([PY, f"{SKILL}/tools/make_hook_captions.py"], env=env)
    subprocess.run(["cp", f"{E}/captions.json", f"{E}/remotion/src/captions.json"])

    print("=== caption track ===")
    cap = f"{WORK}/anim/captrack_{w}.mov"
    comp = "hookcaps" if master else "hookcapsprev"
    # Rendered at the SAME resolution as the target, or the overlay lands at
    # the wrong scale (the preview is 960x540, the master 3840x2160).
    #
    # PNG sequence then encode, never --codec=prores: remotion.config.ts sets a
    # CRF for the h264 path and prores rejects it outright ("the prores codec
    # does not support the --crf option"). render_remotion.py takes the same
    # route for the same reason.
    render_alpha(comp, cap)

    print("=== sound plan (cards, element beats, keystrokes) ===")
    run([PY, f"{E}/sound.py"])

    print("=== sound effects + music ===")
    run([PY, f"{SKILL}/tools/make_sfx.py"])

    print("=== composite ===")
    # the master is ~7GB at 4K: read it in place rather than copy it (the copy
    # put the finish pass over a full disk). It is only READ until the very
    # last write, which goes to a new file before replacing it.
    base = base_src if master else f"{WORK}/final_base.mp4"
    if not master:
        subprocess.run(["cp", base_src, base], check=True)
    V = dur(base)
    mixed = f"{WORK}/mix_with_sfx.wav"
    # ASSERT the mix covers the cut. apad turns a stale-artifact bug into a
    # silent one: a mix built against an earlier, shorter cut gets padded with
    # silence and the film goes mute before the end (lessons 117).
    MV = dur(mixed)
    if MV < V - 0.25:
        raise SystemExit(
            f"mix is {V - MV:.2f}s SHORTER than the picture ({MV:.2f} vs {V:.2f}). "
            f"It was built against an older cut - re-run make_sfx.")
    pad = f"{WORK}/mix_pad.wav"
    # FINAL loudness, after music and effects are in.
    #
    # assemble.py normalises the VOICE to -14 LUFS, but the music bed and the
    # effects are mixed on top of that, so the delivered file drifts: measured
    # -14.8 LUFS and -0.6 dBTP, quiet against the target and over it on peak.
    # Normalise once here, where the mix is actually complete, and cap true
    # peak at -1 dBTP so the lossy encode has headroom.
    #
    # loudnorm's own TP limiting is approximate in single pass and AAC adds
    # intersample peaks on top: asking it for -1.0 delivered +0.1 dBFS. So it
    # aims at -1.5 and a hard limiter enforces it, which leaves the encoder
    # real headroom instead of a promise. Tightened again from 0.84 to 0.76
    # once the keystroke cues went in: 96 extra transients pushed AAC's
    # intersample peaks to -0.1 dBFS through a limiter set at -1.5.
    run(["ffmpeg", "-v", "error", "-i", mixed,
         # loudnorm resamples and can return a slightly different length, so the
         # pad goes AFTER it, not before - padding first left the mix 54ms
         # short of the picture and verify_frames reported OUT OF LOCK.
         "-af", f"loudnorm=I=-14:TP=-1.5:LRA=11,"
                f"alimiter=limit=0.76:level=disabled,apad=whole_dur={V}",
         "-t", str(V), "-ar", "48000", "-c:a", "pcm_s24le", "-y", pad])
    tmp = f"{WORK}/final_composited.mp4"
    composite(base, tmp, w, h, cap, pad)

    print("=== the ending: one held second of LIVE footage, faded to black ===")
    D = dur(tmp)

    # THE FADE STARTS AFTER THE LAST WORD, NOT AT D-1.0.
    #
    # Taking it from the file length assumes the cut ends in silence. This one
    # ends 0.14s after "see you later", so a fixed one-second fade began on
    # "soon" and took the last three words down with it - the presenter reported being cut
    # off while still speaking. Derive it from the delivered word track, and if
    # there is not enough picture left after the last word, extend the tail from
    # the source clip rather than fading over speech (lessons 116: the tail is
    # real footage that was trimmed, never a frozen frame).
    HOLD, FADE = 0.55, 1.0
    last_word = None
    wp = f"{WORK}/words.aligned.json"
    if os.path.exists(wp):
        ends = [w["offsets"]["to"] / 1000.0
                for w in json.load(open(wp)).get("transcription", [])
                if (w.get("text") or "").strip()]
        if ends:
            last_word = max(ends)
        # THE ALIGNMENT MUST BELONG TO THIS CUT.
        #
        # words.aligned.json is an alignment of a RENDER, so it goes stale the
        # moment the cut changes - and it goes stale SILENTLY, because a word
        # list from a longer film is still a valid word list. On a re-cut that
        # removed 13s, the stale file put the last word 12s past the end of the
        # new film, so the ending grafted 13.9s of tail to "clear" a word that
        # was no longer there. Every number downstream looked reasonable.
        # An alignment that runs past the picture cannot describe it.
        if last_word is not None and last_word > D + 0.5:
            sys.exit(
                f"words.aligned.json ends at {last_word:.2f}s but the cut is "
                f"{D:.2f}s - it belongs to an older cut. Re-transcribe "
                f"work/voice_from_cut.wav and re-run align_words.py --master.")
    fs = max(0.0, D - FADE)
    if last_word is not None:
        want = last_word + HOLD
        if want + FADE > D + 0.05:
            need = want + FADE - D
            src, a_end = _tail_source()
            if src and a_end is not None:
                run(["ffmpeg", "-v", "error", "-i", tmp,
                     "-ss", f"{a_end:.3f}", "-t", f"{need:.3f}", "-i", src,
                     "-filter_complex",
                     f"[0:v]fps={FPS_OUT},scale={w}:{h},setsar=1[m];"
                     f"[1:v]fps={FPS_OUT},scale={w}:{h},setsar=1,format=yuv420p[t];"
                     # REGENERATE THE TIMESTAMP GRID FROM THE FRAME INDEX.
                     # concat offsets the tail by input 0's container duration,
                     # not by its last frame, so the join left a 40ms hole where
                     # a 20ms one belongs - at 841.300s on this film. Frame
                     # counts stayed exact, which is why every duration check
                     # passed while the video track over-declared by the same
                     # 40ms and verify_frames failed the A/V lock at -0.056s.
                     # `setpts=N/FPS/TB` puts frame i at exactly i/FPS, so the
                     # grid is continuous BY CONSTRUCTION rather than by hope
                     # (lessons 182: durations cannot see a hole in the spacing;
                     # only packet pts_time can).
                     #
                     # Measured on a 20s slice of this film's real composite and
                     # real tail source (lessons 139 - test the risky step on a
                     # slice): without it, 1 hole and |frames-round(dur*fps)|=1;
                     # with it, 0 holes and 0. Dropping the body's fps filter,
                     # which was the first guess, changed nothing at all.
                     f"[m][t]concat=n=2:v=1:a=0,setpts=N/{FPS_OUT}/TB[v];"
                     f"[0:a]apad=pad_dur={need:.3f}[a]",
                     "-map", "[v]", "-map", "[a]",
                     "-c:v", "libx264", "-crf", "18", "-preset", "medium",
                     "-tune", "film", "-c:a", "aac", "-b:a", "192k",
                     "-y", f"{WORK}/final_tail.mp4"])
                if dur(f"{WORK}/final_tail.mp4"):
                    tmp = f"{WORK}/final_tail.mp4"; D = dur(tmp)
                    print(f"  extended {need:.2f}s of live tail so the fade clears the last word")
            else:
                print("  no footage left after the cut; fading from the last word instead")
        fs = max(0.0, min(want, D - FADE))

    # A ONE-DIRECTIONAL ENDING IS HALF AN ENDING (lessons 161).
    #
    # The block above EXTENDS the film when the fade would not fit after the
    # last word. It never did the mirror case: when the cut has spare footage
    # after the last word, the fade completes and the file keeps running on
    # pure black with silence under it. Measured on this video: the fade
    # finished at 806.40s and the film ran to 807.78s - 1.38 SECONDS of dead
    # black, which verify_frames correctly flagged as a black run and which a
    # viewer reads as the video having hung.
    #
    # So trim to just past the end of the fade. `-t` on a RE-ENCODE is exact
    # (lessons 137 - it is only a stream copy that cannot cut at a time), and
    # this pass is already re-encoding, so it costs nothing.
    TAIL_PAD = 0.10
    end_at = min(D, fs + FADE + TAIL_PAD)
    trimmed = D - end_at
    print(f"  last word ends {last_word if last_word else 0:.2f}s, "
          f"fade starts {fs:.2f}s of {D:.2f}s")
    if trimmed > 0.04:
        print(f"  trimming {trimmed:.2f}s of black tail after the fade")

    outp = master or f"{E}/out/PREVIEW.mp4"
    run(["ffmpeg", "-v", "error", "-i", tmp,
         "-vf", f"fade=t=out:st={fs}:d={FADE}",
         "-af", f"afade=t=out:st={fs}:d={FADE}",
         "-t", f"{end_at:.3f}",
         "-c:v", "libx264", "-crf", "18", "-preset", "medium",
         "-tune", "film", "-c:a", "aac", "-b:a", "192k", "-y",
         f"{WORK}/final_end.mp4"])
    D = end_at
    # Verify BEFORE replacing. Never clean up after a failed step (lessons 84).
    if abs(dur(f"{WORK}/final_end.mp4") - D) > 0.6:
        raise SystemExit("end-fade pass changed the duration; not replacing")

    # LOCK THE LAST FRAME TO THE LAST SAMPLE.
    #
    # The same step finish_master.py already does, and the preview needs it for
    # the same reason: the encode lands the picture on a whole frame while the
    # AAC audio ends on its own 1024-sample boundary, so the film comes out a
    # few frames longer than its sound. Measured here at 66ms - invisible,
    # inside the fade to black, and verify_frames fails the build for it,
    # correctly, because a genuinely misaligned stream copy has the identical
    # signature (lessons 123). Trim rather than pad, so the preview and the
    # master resolve it the same way. Stream copy: nothing is re-encoded.
    # THE PICTURE'S LENGTH IS ITS FRAME COUNT, not its declared duration.
    # finish.py reported "locked: -0.036s (gate allows 0.050s)" on a build that
    # verify_frames then failed at -0.056s, because the two were measuring
    # different things. Lessons 162 said take the TOLERANCE from the verifier;
    # lessons 171 extends it to the QUANTITY, and it had been applied to
    # finish_master.py but not to its twin here.
    _nf = nframes(f"{WORK}/final_end.mp4")
    _v = (_nf / FPS_OUT) if _nf else dur_stream(f"{WORK}/final_end.mp4", "v:0")
    _a = dur_stream(f"{WORK}/final_end.mp4", "a:0")
    # A/V LOCK. Three faults lived in the version of this block that shipped,
    # and all three are lessons 161/162:
    #   * it only fired when the PICTURE overran. The caption burn produces the
    #     mirror case - its head is re-encoded to AAC, which pads to whole
    #     1024-sample frames, so the SOUND finishes last and the branch was
    #     simply skipped. A symmetric problem needs a symmetric fix.
    #   * `-t` on a STREAM COPY cannot cut to an exact duration: the copy ends
    #     on a packet boundary. `-shortest` ends the mux when the shorter
    #     stream ends, which is the actual intent, and lands within a frame.
    #   * it accepted 0.25s while verify_frames FAILS at 0.05s. A self-check
    #     looser than the gate it exists to satisfy is not a check. Take the
    #     number from the verifier, never independently.
    LOCK_TOL = 0.05                      # == verify_frames.py's limit
    if all((_v, _a)) and abs(_v - _a) > 0.005:
        run(["ffmpeg", "-v", "error", "-i", f"{WORK}/final_end.mp4",
             "-map", "0:v:0", "-map", "0:a:0", "-c", "copy", "-shortest",
             "-movflags", "+faststart", "-y", f"{WORK}/final_lock.mp4"])
        _lf = nframes(f"{WORK}/final_lock.mp4")
        lv = (_lf / FPS_OUT) if _lf else dur_stream(f"{WORK}/final_lock.mp4", "v:0")
        la = dur_stream(f"{WORK}/final_lock.mp4", "a:0")
        ok1, d1 = locked(f"{WORK}/final_lock.mp4")
        if ok1:
            os.replace(f"{WORK}/final_lock.mp4", f"{WORK}/final_end.mp4")
            print(f"  locked: {_v - _a:+.3f}s -> {lv - la:+.3f}s "
                  f"(gate allows {LOCK_TOL:.3f}s)")
        else:
            # `-shortest` on a pure stream copy can still leave whole AAC frames
            # of overshoot: the encoder pads to 1024 samples, so the last packet
            # written runs past the picture by up to a few frames (measured
            # here: 72ms, and the gate fails at 50ms). Re-encode the AUDIO ONLY
            # and cap it with `-t`, which IS exact on an encode (lessons 137).
            # The picture stays stream-copied, so nothing is generation-lossed.
            run(["ffmpeg", "-v", "error", "-i", f"{WORK}/final_end.mp4",
                 "-map", "0:v:0", "-map", "0:a:0",
                 "-c:v", "copy", "-c:a", "aac", "-b:a", "320k", "-ar", "48000",
                 # apad AND -t together: the mix can be either longer or
                 # SHORTER than the picture once the ending grafts a live tail,
                 # so trimming alone leaves the sound short by whole AAC frames
                 # and the lock fails in the opposite direction. Pad first, then
                 # cap; the pair lands on the picture's length exactly.
                 "-af", "apad", "-t", f"{_v:.3f}", "-movflags", "+faststart",
                 "-y", f"{WORK}/final_lock2.mp4"])
            _l2f = nframes(f"{WORK}/final_lock2.mp4")
            l2v = (_l2f / FPS_OUT) if _l2f else dur_stream(f"{WORK}/final_lock2.mp4", "v:0")
            l2a = dur_stream(f"{WORK}/final_lock2.mp4", "a:0")
            ok2, d2 = locked(f"{WORK}/final_lock2.mp4")
            if ok2:
                os.replace(f"{WORK}/final_lock2.mp4", f"{WORK}/final_end.mp4")
                print(f"  locked (audio re-encode): {_v - _a:+.3f}s -> "
                      f"{l2v - l2a:+.3f}s (gate allows {LOCK_TOL:.3f}s)")
            else:
                print(f"  !! A/V LOCK FAILED: {lv} vs {la}, and the audio "
                      f"re-encode gave {l2v} vs {l2a}; verify_frames will fail")
    os.replace(f"{WORK}/final_end.mp4", outp)
    json.dump({"path": outp, "size": os.path.getsize(outp)}, open(stamp, "w"))
    print(f"  -> {outp}  {dur(outp):.2f}s")


if __name__ == "__main__":
    main()
