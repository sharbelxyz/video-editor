#!/usr/bin/env python3
"""Finish the 4K master with CONTINUOUS TIMESTAMPS.

Why this exists, and it is lessons 170 taken to its conclusion:

finish_master muxes the mix FIRST and then performs two concats (the caption
head/tail, and the ending). Every part therefore carries AAC, and an AAC track
ends on a 1024-sample boundary, so a part's CONTAINER is up to ~21ms longer
than its VIDEO. The concat demuxer offsets the next part by the container
duration, so each seam leaves a timestamp gap - measured here, 80ms at the
caption seam and a 40ms gap plus a duplicate at the ending seam.

Frame COUNTS stay exact, which is why every check finish_master runs passed.
What it produces is three momentary hitches in playback, and nothing that
looks at durations can see them.

So: do all the picture work VIDEO-ONLY, where a part's container duration is
its video duration by construction, and mux the mix ONCE at the very end.

    ffprobe packet=pts_time is the check. Not duration.
"""
import json, os, subprocess, sys

E = os.environ["EDIT_ROOT"]
W, OUT = f"{E}/work", f"{E}/out"
FPS = 50
# The ending's constants live at their use site and must match
# project/finish.py. A module-level FADE_S used to sit here holding the OLD
# 0.55s fade after the real one moved to 1.0s - a dead name with a wrong value,
# in the one file whose entire docstring is about that failure.
# DERIVED, never listed. This file shipped with the PREVIOUS video's master
# filename baked in ("build-hermes-skill-20min_4K.mp4"), and with BASE pointing
# at work/final_base.mp4.
#
# THAT SECOND ONE IS THE DANGEROUS HALF, and not for the reason it looks like.
# final_base.mp4 is not a missing file - project/finish.py writes it on the
# PREVIEW path, at 960x540. finalize.py writes the actual 4K picture to
# out/{SLUG}_4K.mp4. So in the normal order (preview, approve, then master)
# this tool would have found a file, read a 540p PREVIEW, and built the 4K
# master's caption burn and ending out of it - and every check it runs is a
# FRAME COUNT, which a 540p file satisfies exactly as well as a 4K one. A
# missing input fails loudly; a plausible wrong input ships. Same family as
# lessons 155/156/159, with the failure mode inverted.
SLUG = os.path.basename(E.rstrip("/"))
MASTER = f"{OUT}/{SLUG}_4K.mp4"
BASE = MASTER                          # finalize's output: picture + voice, clean
# THE CAPTION TRACK IS RESOLVED, NOT NAMED. Its twin finish_master.py already
# learned this (lessons 159): project/finish.py writes captrack_<width>.mov,
# render_remotion.py writes <composition-id>.mov, and an older pipeline wrote
# captrack4k.mov - so a single hardcoded name is a coin flip. This file kept
# the hardcoded one and died on "missing captrack_3840.mov" with a perfectly
# good hookcaps.mov sitting beside it. Failing loudly was right; failing at all
# was not. Same resolver, same order, in both files.
def _captrack():
    for n in ("captrack_3840.mov", "hookcaps.mov", "captrack4k.mov"):
        p = f"{W}/anim/{n}"
        if os.path.exists(p):
            return p
    return f"{W}/anim/captrack_3840.mov"      # for the error message


CAPTRACK = _captrack()
MIX = f"{W}/mix_pad.wav"


def run(cmd):
    r = subprocess.run(cmd, capture_output=True, text=True)
    if r.returncode:
        sys.exit(f"FAILED: {' '.join(cmd[:8])}...\n{r.stderr[-1500:]}")


def probe(args, f):
    return subprocess.run(["ffprobe", "-v", "error", *args, "-of", "csv=p=0", f],
                          capture_output=True, text=True).stdout.strip()


def nframes(f):
    return int(probe(["-count_packets", "-select_streams", "v:0",
                      "-show_entries", "stream=nb_read_packets"], f))


def pts_report(f, label):
    o = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0",
                        "-show_entries", "packet=pts_time", "-of", "csv=p=0", f],
                       capture_output=True, text=True).stdout
    t = sorted(float(x.strip().rstrip(",")) for x in o.splitlines() if x.strip().rstrip(","))
    bad = [(t[i], (t[i + 1] - t[i]) * 1000) for i in range(len(t) - 1)
           if abs((t[i + 1] - t[i]) * 1000 - 1000 / FPS) > 0.5]
    print(f"  {label}: {len(t)} frames, first pts {t[0]:+.3f}, {len(bad)} irregular")
    for at, d in bad[:6]:
        print(f"     at {at:9.3f}s  delta {d:.1f} ms")
    return len(bad) == 0 and abs(t[0]) < 1e-6


def keyframe_at_or_after(f, t):
    o = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0",
                        "-skip_frame", "nokey", "-show_entries", "frame=pts_time",
                        "-of", "csv=p=0", "-read_intervals", f"{t}%+15", f],
                       capture_output=True, text=True).stdout
    for line in o.splitlines():
        v = line.strip().rstrip(",")
        if v and float(v) >= t:
            return float(v)
    return None


def main():
    # THE CAPTION TRACK IS ONLY REQUIRED IF THERE ARE CAPTIONS. This check ran
    # before the nohook branch below could be reached, so a section cut on its
    # own exited here with "missing captrack_3840.mov" - and because the
    # caller only saw the message, not the status, the delivered 4K was
    # finalize.py's output: right picture, right audio, but no ending hold and
    # no fade, 0.4s and 1.0s short of its own approved preview. Silent in every
    # way except the runtime.
    need = [BASE, MIX] if os.path.exists(f"{E}/nohook") else [BASE, CAPTRACK, MIX]
    for f in need:
        if not os.path.exists(f):
            sys.exit(f"missing {f}")

    # NOT IDEMPOTENT, so refuse the second run rather than burning the hook
    # captions in twice and grafting a second ending. BASE and MASTER are the
    # same path (finalize's output, replaced in place at the end), so a re-run
    # reads a file that has already been finished. The tell is arithmetic, not
    # pixels: a finished master is LONGER than the cut, because the ending
    # grafts trimmed live footage onto it. Prefer counting to looking
    # (lessons 123).
    cut_s = sum((q["b"] - q["a"]) / (q.get("speed", 1.0) or 1.0)
                for q in json.load(open(f"{W}/pieces.json")))
    if nframes(BASE) / FPS > cut_s + 0.5:
        sys.exit(f"{os.path.basename(BASE)} is {nframes(BASE) / FPS:.2f}s against a "
                 f"{cut_s:.2f}s cut - it has already been finished. Re-run\n"
                 f"finalize.py to rebuild a clean base before finishing again.")

    print("=== 1. the base picture ===")
    pts_report(BASE, "final_base")
    n_base = nframes(BASE)
    scale = probe(["-select_streams", "v:0", "-show_entries", "stream=time_base"], BASE).split("/")[1]

    # ── 2. hook captions, VIDEO ONLY ────────────────────────────────────
    print("=== 2. hook captions (video only) ===")
    # NO HOOK, NO CAPTION SEAM. `nohook` in the project root says this build
    # carries no hook captions, which is true of a section cut on its own for
    # approval. Without it this stage splits at a keyframe past 60s and exits
    # on a 47-second end card that was never going to be captioned, and on a
    # longer one it re-encodes the first minute for an empty overlay.
    # project/finish.py reads the same marker.
    if os.path.exists(f"{E}/nohook"):
        print("  nohook: no hook captions, the picture passes through")
        caps = BASE
    else:
        split = keyframe_at_or_after(BASE, 60.0)
        if split is None:
            sys.exit("no keyframe at or after 60s")
        print(f"  splitting at keyframe {split:.3f}s")
        head, tail = f"{W}/_vh.mp4", f"{W}/_vt.mp4"
        # PAD THE CAPTION TRACK PAST THE SEAM, or overlay eats frames at its
        # EOF. The caption track is exactly 60.000s; the split lands on the
        # first keyframe at or after 60s, here 60.480s. `eof_action=pass` is
        # supposed to pass the main input through once the overlay ends, and it
        # does - but it loses two frames doing it: 3000 caption frames + 22
        # passthrough = 3022 where 3024 were asked for, so head + tail came to
        # 55956 against a 55958 base and this stage refused to write (rightly).
        # tpad clones the overlay's last frame past the seam so the filter never
        # reaches EOF inside the head. Cloning is free of consequence because
        # the captions stop long before the track does and its tail is fully
        # transparent - the padded frames composite to nothing.
        run(["ffmpeg", "-v", "error", "-t", f"{split:.6f}", "-i", BASE, "-i", CAPTRACK,
             "-filter_complex",
             "[1:v]tpad=stop_mode=clone:stop_duration=5[ov];"
             "[0:v][ov]overlay=0:0:eof_action=pass:shortest=0,format=yuv420p[v]",
             "-map", "[v]", "-an", "-c:v", "libx264", "-b:v", "46M", "-maxrate", "55M",
             "-bufsize", "90M", "-preset", "medium", "-pix_fmt", "yuv420p",
             "-video_track_timescale", scale, "-t", f"{split:.6f}", "-y", head])
        run(["ffmpeg", "-v", "error", "-ss", f"{split:.6f}", "-i", BASE,
             "-map", "0:v:0", "-c", "copy", "-avoid_negative_ts", "make_zero",
             "-video_track_timescale", scale, "-y", tail])
        nh, nt = nframes(head), nframes(tail)
        print(f"  head {nh} + tail {nt} = {nh + nt}  (base {n_base})")
        if nh + nt != n_base:
            sys.exit(f"seam would drop or repeat frames: {nh}+{nt} != {n_base}")
        lst = f"{W}/_vcat.txt"
        open(lst, "w").write(f"file '{head}'\nfile '{tail}'\n")
        caps = f"{W}/_vcaps.mp4"
        run(["ffmpeg", "-v", "error", "-f", "concat", "-safe", "0", "-i", lst,
             "-c", "copy", "-video_track_timescale", scale, "-y", caps])
        if not pts_report(caps, "with captions"):
            sys.exit("caption concat left irregular timestamps")
        os.remove(head); os.remove(tail); os.remove(lst)

    # ── 3. the ending, VIDEO ONLY ───────────────────────────────────────
    # One second of LIVE footage that the cut trimmed, then a fade to black.
    print("=== 3. ending (video only) ===")
    ps = json.load(open(f"{W}/pieces.json"))
    last = ps[-1]
    # raw/ may be FLAT. gdown creates a subfolder when it downloads a Drive
    # folder, but footage fetched any other way sits directly in raw/ - and
    # preview.py and matte_scene.py already allow for that while these did
    # not. The failure is silent and lands at the very end: no tail source
    # means no live second before the fade (lessons 116), and because the
    # preview and the master resolve it in SEPARATE files, one of them
    # finding it and the other not is exactly the class of bug lessons 184
    # is about.
    src = subprocess.run(["bash", "-c",
                          f"ls {E}/raw/*/{last['clip']}.* {E}/raw/{last['clip']}.* "
                          f"2>/dev/null | head -1"],
                         capture_output=True, text=True).stdout.strip()
    wj = json.load(open(f"{W}/words.aligned.json"))["transcription"]
    last_word = max(w["offsets"]["to"] for w in wj) / 1000.0
    # A word list from a LONGER film is still a valid word list (lessons 176).
    if last_word > n_base / FPS + 0.5:
        sys.exit(f"words.aligned.json ends at {last_word:.2f}s, past the picture "
                 f"({n_base / FPS:.2f}s) - it is stale, re-align before finishing")
    n_caps = nframes(caps)
    body_s = n_caps / FPS

    # THE MASTER'S ENDING MUST BE THE ENDING THAT WAS APPROVED.
    #
    # This block only ever EXTENDED. project/finish.py, which builds the
    # preview, holds HOLD seconds after the last word, fades for FADE, and then
    # TRIMS whatever black is left - so on any cut with spare footage after the
    # last word the two builds ended differently: measured on this film, the
    # preview faded 805.40 -> 806.40 and stopped at 806.50, while the master
    # held live picture to 807.78 and faded 0.55s to 808.78. Both are
    # internally consistent, which is exactly why nothing caught it; the
    # difference only exists when you put them side by side (lessons 122).
    #
    # So the numbers come from the preview's ending, not from this file's own
    # taste, and the case where the body already runs past the fade is a TRIM
    # rather than a one-directional extend (lessons 161).
    # AND THEY ARE READ FROM THE PREVIEW'S OWN FILE, NOT COPIED.
    #
    # "must match project/finish.py" was a comment, and a comment is not a
    # mechanism: a video that needs a shorter ending (a take where the presenter stands up
    # 0.35s after the last word) sets it there and this file silently keeps the
    # house numbers, which is lessons 248 arriving again by the route the fix
    # for lessons 248 left open. Parse them out of the project copy; fall back
    # to the house pair when a project predates it.
    HOLD, FADE = 0.55, 1.0
    try:
        import re as _re
        _src = open(f"{E}/finish.py").read()
        _m = _re.search(r"^\s*HOLD,\s*FADE\s*=\s*([0-9.]+)\s*,\s*([0-9.]+)",
                        _src, _re.M)
        if _m:
            HOLD, FADE = float(_m.group(1)), float(_m.group(2))
            print(f"  ending from project/finish.py: hold {HOLD}s, fade {FADE}s")
    except FileNotFoundError:
        print(f"  ending: project/finish.py not found, using {HOLD}/{FADE}")
    TAIL_PAD = 0.10
    want_end = (last_word + HOLD + FADE + TAIL_PAD) if last_word else body_s + 1.4
    ext = max(0.0, want_end - body_s)
    ext = min(ext, 4.5)
    trim_to = None if ext > 0 else want_end
    if trim_to is not None:
        print(f"  body {body_s:.2f}s, last word {last_word:.2f}s, "
              f"trimming to {want_end:.2f}s (fade from {last_word + HOLD:.2f}s)")
    else:
        print(f"  body {body_s:.2f}s, last word {last_word:.2f}s, extending {ext:.2f}s")
    tl = f"{W}/_vtail.mp4"
    if ext > 0:
        run(["ffmpeg", "-v", "error", "-ss", f"{last['b']:.6f}", "-t", f"{ext:.6f}", "-i", src,
             "-map", "0:v:0", "-an", "-vf", "scale=3840:2160,format=yuv420p",
             "-c:v", "libx264", "-b:v", "46M", "-maxrate", "55M", "-bufsize", "90M",
             "-preset", "medium", "-r", str(FPS), "-video_track_timescale", scale,
             "-t", f"{ext:.6f}", "-y", tl])
    # re-encode ONLY the last few seconds of the body together with the tail so
    # the fade can cross the join, then stream-copy everything before it
    keep_s = 3.0
    cut = keyframe_at_or_after(caps, max(0.0, body_s - keep_s - 2.0))
    n_pre = None
    pre, endpart = f"{W}/_vpre.mp4", f"{W}/_vend.mp4"
    n_cut = int(round(cut * FPS))
    run(["ffmpeg", "-v", "error", "-i", caps, "-map", "0:v:0",
         "-frames:v", str(n_cut), "-c", "copy",
         "-video_track_timescale", scale, "-y", pre])
    n_pre = nframes(pre)
    # Frame counts, never times: the pre part is a stream COPY and cannot be cut
    # at a time, so the end part is sized to whatever the copy actually
    # produced (lessons 137, 184).
    n_final = int(round((body_s + ext if ext > 0 else want_end) * FPS))
    n_end_want = n_final - n_pre
    fade_start_abs = (last_word + HOLD) if last_word else (n_final / FPS - FADE)
    fade_at = max(0.0, fade_start_abs - n_pre / FPS)
    if ext > 0:
        ins = ["-ss", f"{n_pre / FPS:.6f}", "-i", caps, "-i", tl]
        chain = ("[0:v]setpts=PTS-STARTPTS[a];[1:v]setpts=PTS-STARTPTS[b];"
                 f"[a][b]concat=n=2:v=1:a=0,fade=t=out:st={fade_at:.3f}:d={FADE},"
                 "format=yuv420p[v]")
    else:
        # the body already runs past the fade - no tail to graft, just fade and stop
        ins = ["-ss", f"{n_pre / FPS:.6f}", "-i", caps]
        chain = (f"[0:v]setpts=PTS-STARTPTS,fade=t=out:st={fade_at:.3f}:d={FADE},"
                 "format=yuv420p[v]")
    run(["ffmpeg", "-v", "error", *ins,
         "-filter_complex", chain,
         "-map", "[v]", "-an", "-c:v", "libx264", "-b:v", "46M", "-maxrate", "55M",
         "-bufsize", "90M", "-preset", "medium", "-video_track_timescale", scale,
         "-frames:v", str(n_end_want), "-y", endpart])
    print(f"  pre {n_pre} + end {nframes(endpart)} = {n_pre + nframes(endpart)} "
          f"(want {n_final})")
    lst2 = f"{W}/_vcat2.txt"
    open(lst2, "w").write(f"file '{pre}'\nfile '{endpart}'\n")
    pic = f"{W}/_vfinal.mp4"
    run(["ffmpeg", "-v", "error", "-f", "concat", "-safe", "0", "-i", lst2,
         "-c", "copy", "-video_track_timescale", scale, "-y", pic])
    if not pts_report(pic, "with ending"):
        sys.exit("ending concat left irregular timestamps")
    for f in (tl, pre, endpart, lst2, caps):
        if os.path.exists(f):
            os.remove(f)

    # ── 4. the mix, ONCE ────────────────────────────────────────────────
    print("=== 4. mix (one encode, at the end) ===")
    n_pic = nframes(pic)
    vd = float(probe(["-select_streams", "v:0", "-show_entries", "stream=duration"], pic))
    print(f"  picture {n_pic} frames, video track {vd:.3f}s, frames/fps {n_pic / FPS:.3f}")
    # apad first so the sound can never be short, then cap so it can never be
    # long; target the window that satisfies BOTH of verify_frames' tests
    target = n_pic / FPS
    run(["ffmpeg", "-v", "error", "-i", pic, "-i", MIX, "-map", "0:v:0", "-map", "1:a:0",
         "-c:v", "copy", "-c:a", "aac", "-b:a", "320k", "-ar", "48000",
         "-af", f"apad,atrim=end={target:.6f},asetpts=N/SR/TB",
         "-video_track_timescale", scale, "-movflags", "+faststart",
         "-y", f"{W}/_final.mp4"])
    ok = pts_report(f"{W}/_final.mp4", "FINAL")
    n = nframes(f"{W}/_final.mp4")
    vsd = float(probe(["-select_streams", "v:0", "-show_entries", "stream=duration"], f"{W}/_final.mp4"))
    ad = float(probe(["-select_streams", "a:0", "-show_entries", "stream=duration"], f"{W}/_final.mp4"))
    cd = float(probe(["-show_entries", "format=duration"], f"{W}/_final.mp4"))
    c1, c2 = abs(n - round(cd * FPS)), abs(ad - vsd)
    print(f"  frames {n}  vsd {vsd:.3f}  audio {ad:.3f}  container {cd:.3f}")
    print(f"  verify_frames cond1 |n-round(c*fps)|={c1} (<=1)  cond2 |a-vsd|={c2:.4f} (<0.05)")
    if not ok:
        sys.exit("FINAL has irregular timestamps")
    os.replace(f"{W}/_vfinal.mp4", f"{W}/_vfinal_used.mp4") if os.path.exists(f"{W}/_vfinal.mp4") else None
    os.replace(f"{W}/_final.mp4", MASTER)
    print(f"MASTER REBUILT  {cd:.2f}s")


if __name__ == "__main__":
    main()
