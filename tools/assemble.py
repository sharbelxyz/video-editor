#!/usr/bin/env python3
"""
Concat the pieces, mix the audio, composite the overlays, export the master.

Stages, each resumable:
  1  concat   all rendered pieces -> rough.mov          (stream copy)
  2  audio    voice chain + music bed -> master.wav
  3  final    rough video + overlays + master audio -> final MP4
"""
import json, os, subprocess, sys, glob

ROOT = os.environ.get("EDIT_ROOT") or sys.exit(
    "EDIT_ROOT not set. Refusing to guess: a silent default here operates on\n"
    "the WRONG PROJECT, and ~/video-edit/current has never existed.")
if not os.path.isdir(ROOT):
    raise SystemExit(f"EDIT_ROOT not set or missing: {ROOT}")
SLUG = os.path.basename(ROOT.rstrip("/"))
WORK = f"{ROOT}/work"
OUTDIR = f"{ROOT}/out"
FPS = 50

MUSIC_IN = 4.64      # trim the bed so its impact lands on the cut to camera
VBITRATE = "38M"



# ── THE VOICE CHAIN IS PER PROJECT ────────────────────────────────────
# These tools are SHARED between every video, and two sessions editing two
# different films both reached for this one constant on the same afternoon:
# one stripped it to level-only, the other had a film that measured 5 dB boxy
# and needed an EQ. Whoever writes last wins, silently, in the other film.
#
# So the default lives here and a project can pin its own in
# $EDIT_ROOT/voice_chain.json:
#
#     {"chain": "highpass=f=85,...,loudnorm=I=-14:TP=-1.0:LRA=9",
#      "why":   "measured: the camera runs +14 dB of 150-600Hz over the mids"}
#
# preview.py and assemble.py MUST resolve it the same way, or the 4K does not
# sound like the preview the presenter approved.
def _voice_chain(default):
    import json as _j, os as _o
    p = f"{ROOT}/voice_chain.json" if "ROOT" in globals() else None
    if p and _o.path.exists(p):
        d = _j.load(open(p))
        c = d.get("chain")
        if c:
            print(f"  voice chain: this project's own ({d.get('why','no note')})")
            return c
    return default

def run(cmd, **kw):
    r = subprocess.run(cmd, capture_output=True, text=True, **kw)
    if r.returncode != 0:
        print(" ".join(str(c) for c in cmd)[:400])
        print(r.stderr[-3000:])
        sys.exit(f"failed: {cmd[0]}")
    return r


def stage_concat():
    """Write the concat list. The pieces are fed straight into the audio and
    final passes, so no multi-gigabyte intermediate is ever written."""
    pieces = sorted(glob.glob(f"{WORK}/pieces/*.mov"))
    expected = len(json.load(open(f"{WORK}/pieces.json")))
    if len(pieces) != expected:
        sys.exit(f"only {len(pieces)}/{expected} pieces rendered")
    lst = f"{WORK}/concat.txt"
    with open(lst, "w") as fh:
        for p in pieces:
            fh.write(f"file '{p}'\n")
    print(f"{len(pieces)} pieces listed")
    return lst


def _audio_dur(p):
    probe = subprocess.run(["ffprobe", "-v", "error", "-show_entries",
                            "format=duration", "-of", "csv=p=0", p],
                           capture_output=True, text=True).stdout.strip()
    return float(probe) if probe else 0.0


def stage_audio(lst):
    out = f"{WORK}/master.wav"
    # HOISTED, because BOTH cached artifacts have to be tested against it.
    want = sum((j["b"] - j["a"]) / (j.get("speed", 1.0) or 1.0)
               for j in json.load(open(f"{WORK}/pieces.json")))
    if os.path.exists(out) and os.path.getsize(out) > 1_000_000:
        # Only reuse it if it was built from THIS cut. A stale master.wav is
        # invisible downstream: finalize's -shortest quietly truncates it to the
        # video length, so the durations look consistent while the audio belongs
        # to a previous edit and drifts out of sync from the first changed cut.
        have = _audio_dur(out)
        if abs(have - want) < 0.05:
            print(f"master.wav matches this cut ({have:.2f}s), reusing")
            return out
        print(f"master.wav is {have:.2f}s but this cut is {want:.2f}s - rebuilding")
        for f in (out, f"{WORK}/voice_raw.wav"):
            if os.path.exists(f):
                os.remove(f)

    voice = f"{WORK}/voice_raw.wav"
    # THE SAME TEST, ON THE FILE THE VOICE IS ACTUALLY BUILT FROM.
    #
    # The check above only ran when master.wav existed. Delete master.wav (or
    # start a fresh out/) while voice_raw.wav survives from a previous cut, and
    # the stale voice was mastered into a brand-new master.wav with nothing
    # comparing it to anything: fresh mtime, fresh bytes, previous edit's audio.
    # Measured here, a 807.78s voice from yesterday's cut was about to be muxed
    # against a 790.42s film - 17s of drift, and finalize's -shortest would have
    # made every duration agree while the sound was wrong from the first
    # changed kill. A cache's provenance must be tested where it is CONSUMED,
    # not on whichever path happens to look at it first (lessons 189).
    if os.path.exists(voice):
        have = _audio_dur(voice)
        if abs(have - want) > 0.05:
            print(f"voice_raw.wav is {have:.2f}s but this cut is {want:.2f}s"
                  f" - discarding, it belongs to a previous edit")
            os.remove(voice)
    if not os.path.exists(voice):
        print("extracting voice from the piece list")
        run(["ffmpeg", "-v", "error", "-y", "-f", "concat", "-safe", "0",
             "-i", lst, "-vn", "-ac", "2", "-ar", "48000",
             "-c:a", "pcm_s24le", voice])

    dur = float(run(["ffprobe", "-v", "error", "-show_entries", "format=duration",
                     "-of", "csv=p=0", voice]).stdout.strip())
    print(f"voice track {dur/60:.2f} min")

    # LEVEL ONLY, NO VOICE PROCESSING.
    #
    # The presenter's instruction: "maybe remove all voice/audio editing, only audio level
    # adjustment if any, but not muffling or whatever."
    #
    # What used to be here and is gone: highpass=f=75, adeclip, a -2.2 dB bell
    # at 210, a +1.6 dB bell at 3200, deesser, afftdn=nf=-50 and
    # acompressor=2.8:1:makeup=2. Each one was added to fix something real and
    # measured, and together they are the reason the film did not sound like the
    # room: a denoiser smears consonants, a compressor plus makeup gain raises
    # the floor it is then asked to hide, and two bells at 210 and 3200 are a
    # tilt whether or not the fit was right. The presenter heard the result as muffled, and
    # a chain nobody asked for is not worth defending.
    #
    # loudnorm and alimiter stay because they are the level adjustment, not an
    # edit: one puts the film at -14 LUFS so it matches every other upload, the
    # other stops a transient clipping. THE SAME TWO FILTERS IN THE SAME ORDER
    # IN preview.py AND assemble.py, or the 4K does not sound like the preview
    # the presenter approved.
    vchain = _voice_chain("loudnorm=I=-14:TP=-1.0:LRA=9,alimiter=limit=0.97")

    # Music: trimmed so the impact lands on the first cut, ducked under speech.
    mchain = (
        f"atrim=start={MUSIC_IN},asetpts=PTS-STARTPTS,"
        "afade=t=in:st=0:d=0.6,"
        "volume=0.62"
    )

    # no music bed: it read as a system chime rather than as score
    fc = f"[0:a]{vchain}[out]"
    print("levelling voice (no processing), no music bed")
    run(["ffmpeg", "-v", "error", "-y", "-i", voice,
         "-filter_complex", fc, "-map", "[out]",
         "-c:a", "pcm_s24le", "-ar", "48000", out])
    return out


def i_of_overlay(inputs):
    """Count -i occurrences: the concat input takes extra argv slots."""
    return sum(1 for a in inputs if a == "-i")


def stage_final(lst, master):
    os.makedirs(OUTDIR, exist_ok=True)
    out = f"{OUTDIR}/{SLUG}_4K.mp4"
    plan = json.load(open(f"{WORK}/overlay_plan.json"))["plan"]

    inputs = ["-f", "concat", "-safe", "0", "-i", lst, "-i", master]
    parts, base = [], "0:v"
    for i, p in enumerate(plan):
        f = f"{WORK}/overlays/{p['name']}.mov"
        if not os.path.exists(f):
            print(f"  missing overlay {p['name']}, skipping")
            continue
        d = float(run(["ffprobe", "-v", "error", "-show_entries", "format=duration",
                       "-of", "csv=p=0", f]).stdout.strip())
        idx = i_of_overlay(inputs)
        inputs += ["-i", f]
        t0, t1 = p["t"], p["t"] + d
        parts.append(f"[{idx}:v]format=yuva420p,setpts=PTS-STARTPTS+{t0}/TB[o{i}];")
        parts.append(
            f"[{base}][o{i}]overlay={p['x']}:{p['y']}:"
            f"enable='between(t,{t0:.3f},{t1:.3f})':eof_action=pass:repeatlast=0[b{i}];")
        base = f"b{i}"

    fc = "".join(parts).rstrip(";")
    cmd = ["ffmpeg", "-v", "error", "-stats", "-y"] + inputs
    if fc:
        cmd += ["-filter_complex", fc, "-map", f"[{base}]"]
    else:
        cmd += ["-map", "0:v"]
    cmd += ["-map", "1:a",
            "-c:v", "libx264", "-crf", "19", "-preset", "veryfast",
            "-x264-params", "aq-mode=3", "-profile:v", "high",
            "-pix_fmt", "yuv420p", "-r", str(FPS),
            "-c:a", "aac", "-b:a", "320k", "-ar", "48000",
            "-movflags", "+faststart", out]
    print(f"final render with {len(plan)} overlays -> {out}")
    run(cmd)
    return out


if __name__ == "__main__":
    stage = sys.argv[1] if len(sys.argv) > 1 else "all"
    lst = stage_concat()
    if stage == "concat":
        sys.exit(0)
    master = stage_audio(lst)
    if stage == "audio":
        sys.exit(0)
    final = stage_final(lst, master)
    info = run(["ffprobe", "-v", "error", "-show_entries",
                "format=duration,size", "-of", "default=nw=1", final]).stdout
    print(info)
    print("MASTER READY")
