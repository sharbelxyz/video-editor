#!/usr/bin/env python3
"""
Put the caption track and the sound layer onto a rendered 4K master.

`assemble.py` and `finalize.py` produce picture and voice. Everything the viewer
approved in the preview - burned-in hook captions and the sound effects - is
added here, so the master matches the preview rather than being a different
deliverable.

THREE THINGS THAT COST HOURS TO LEARN, all encoded below:

1. RE-ENCODE ONLY THE CAPTIONED HEAD. Hook captions occupy the first ~56s of a
   31-minute file. Re-encoding the whole master to burn them takes hours at
   46 Mbit/s and generation-losses 30 minutes of untouched video. Encode the
   head, stream-copy the tail, concat.

2. THE SEGMENTS MUST SHARE A TIMEBASE. A freshly encoded head defaults to
   1/12800 while a stream-copied tail keeps the master's 1/50000. `concat -c
   copy` adopts the FIRST file's timebase and reads the tail's timestamps in the
   wrong units: the frame count stays correct, ffmpeg reports success, and the
   container claims a 2-hour duration. Force `-video_track_timescale` to match.

3. VERIFY BEFORE REPLACING, AND NEVER CLEAN UP AFTER A FAILURE. Check the output
   duration and only then swap the master. A `rm -f` that runs after a failed
   step has deleted a 9.9GB intermediate here.

4. THE SPLIT MUST LAND ON A KEYFRAME, and the seam must be verified by looking
   at it. `-ss 60 -c copy` CANNOT cut mid-GOP: it snaps to the keyframe at or
   before 60s, so the tail begins with content the head already showed. On the
   film this was found in, the nearest keyframe was 0.16s early, so the master
   carried 8 DUPLICATED FRAMES at the seam and every frame afterwards ran 160ms
   late against its own audio - 19 minutes of a 20-minute talking-head video, at
   the edge of perceptible lip sync. Nothing caught it: the duration check
   tolerated it as "container rounding", both halves were internally perfect,
   and it is invisible unless you compare picture timing to sound timing.
   So: ask the file where its keyframes ARE and split on one, then prove
   afterwards that no frame after the seam repeats one from before it.

    python3 finish_master.py
"""
import json, os, subprocess, sys

ROOT = os.environ.get("EDIT_ROOT") or sys.exit(
    "EDIT_ROOT not set. Refusing to guess: a silent default here operates on\n"
    "the WRONG PROJECT, and ~/video-edit/current has never existed.")
WORK = f"{ROOT}/work"
OUT = f"{ROOT}/out"
SLUG = os.path.basename(ROOT.rstrip("/"))
MASTER = f"{OUT}/{SLUG}_4K.mp4"
# THE 4K CAPTION TRACK. This used to be the literal "captrack4k.mov" - a name
# NOTHING in the pipeline writes. finish.py names the track by its target width
# (captrack_960.mov for the preview, captrack_3840.mov for the master) and
# render_remotion writes compositions as <id>.mov. So the lookup never matched,
# and because it was guarded by a bare `if os.path.exists(CAPTRACK)` the master
# shipped with NO HOOK CAPTIONS and every stage still reported success. Same
# silent-skip family as the missing music bed. Resolve by the real convention,
# and if none is present that is a FAILURE, not a shrug. See lessons 159.
def _captrack():
    for n in ("captrack_3840.mov", "hookcaps.mov", "captrack4k.mov"):
        p = f"{WORK}/anim/{n}"
        if os.path.exists(p):
            return p
    return None


CAPTRACK = _captrack()
# PREFER THE NORMALISED MIX. finish.py runs loudnorm + a true-peak limiter over
# mix_with_sfx AFTER music and effects are in, and writes mix_pad.wav - that is
# the audio the preview was APPROVED at. Reading the raw mix here would ship a
# master at a different loudness from the film that was signed off, which is
# lessons 122 in the audio domain: two builds of one deliverable that only
# differ when you measure them side by side.
MIX = (f"{WORK}/mix_pad.wav" if os.path.exists(f"{WORK}/mix_pad.wav")
       else f"{WORK}/mix_with_sfx.wav")
SPLIT = 60.0            # comfortably past the end of the hook captions


def keyframe_at_or_after(path, t, window=30.0):
    """The first keyframe at or after `t`. See note 4: a stream copy can only
    begin on a keyframe, so this is the only split point that neither drops nor
    repeats a frame."""
    r = subprocess.run(
        ["ffprobe", "-v", "error", "-select_streams", "v:0", "-skip_frame", "nokey",
         "-show_entries", "frame=pts_time", "-of", "csv=p=0",
         "-read_intervals", f"{max(0, t - 1)}%{t + window}", path],
        capture_output=True, text=True)
    ks = sorted(float(x) for x in r.stdout.split() if x.replace(".", "", 1).isdigit())
    return next((k for k in ks if k >= t - 1e-6), None)


def keyframe_before(path, t, window=40.0):
    """The last keyframe at or before `t`. The mirror of keyframe_at_or_after:
    a stream copy can only END cleanly where the next segment can BEGIN."""
    r = subprocess.run(
        ["ffprobe", "-v", "error", "-select_streams", "v:0", "-skip_frame", "nokey",
         "-show_entries", "frame=pts_time", "-of", "csv=p=0",
         "-read_intervals", f"{max(0, t - window)}%{t + 0.5}", path],
        capture_output=True, text=True)
    # Filter to numeric tokens FIRST, exactly as keyframe_at_or_after does.
    # ffprobe emits a trailing comma on some rows ("0.020000,") and a bare
    # float() on that raises - which killed the caller instead of returning
    # None. Two parsers for one output format is how they drift apart.
    ks = [float(x) for x in r.stdout.replace(",", " ").split()
          if x.replace(".", "", 1).isdigit()]
    ks = [k for k in ks if k <= t + 1e-6]
    return max(ks) if ks else None


def _ending_fast(src, mix, tail_src, last_b, d, kf, final):
    """Encode only the last few seconds; stream-copy everything before.

    Returns `final` on success, or None if anything about the join does not
    add up - in which case the caller re-encodes the whole film instead.
    Never raises: this is an optimisation, and an optimisation that can break
    the deliverable is not one.
    """
    head, endp, lst = f"{OUT}/_ehead.mp4", f"{OUT}/_eend.mp4", f"{OUT}/_ecat.txt"
    try:
        tb = timebase(src)
        scale = tb.split("/")[1] if "/" in tb else "50000"
        # everything up to the keyframe, untouched
        run(["ffmpeg", "-v", "error", "-t", f"{kf:.6f}", "-i", src,
             "-c", "copy", "-avoid_negative_ts", "make_zero", "-y", head])

        # LET THE STREAM COPY DECIDE THE SPLIT, THEN PIN THE RE-ENCODE TO IT.
        #
        # `-t` on a STREAM COPY is not frame-exact - asked for 85.140s on a real
        # master it produced 85.180s, two frames long, and copy/copy halves then
        # summed to two frames MORE than the source. (The caption path above does
        # not hit this because its head is re-encoded, and `-t` on an encode is
        # exact.) So measure what the copy actually produced, start the encode
        # exactly there, and give it an explicit frame count so head + end equals
        # the source by construction rather than by hope. lessons 123.
        n_src, n_head = nframes(src), nframes(head)
        if not n_src or not n_head or n_head >= n_src:
            print(f"  fast ending: head {n_head} of {n_src} frames, cannot split")
            return None
        split_at = n_head / FPS
        want_end = n_src - n_head + int(round(TAIL_S * FPS))

        # the last stretch: picture + the live tail, faded, with the mix under it
        run(["ffmpeg", "-v", "error",
             "-ss", f"{split_at:.6f}", "-i", src,
             "-ss", f"{split_at:.6f}", "-i", mix,
             "-ss", f"{last_b:.3f}", "-t", f"{TAIL_S:.3f}", "-i", tail_src,
             "-filter_complex",
             f"[0:v]fps=50,scale=3840:2160,setsar=1[main];"
             f"[2:v]fps=50,scale=3840:2160,setsar=1,format=yuv420p[tl];"
             f"[main][tl]concat=n=2:v=1:a=0,fade=t=out:st={d - split_at:.3f}:d={FADE_S}[v];"
             f"[2:a]aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo,"
             f"volume=-8dB[ta];"
             f"[1:a][ta]concat=n=2:v=0:a=1,afade=t=out:st={d - split_at:.3f}:d={FADE_S}[a]",
             "-map", "[v]", "-map", "[a]", "-frames:v", str(want_end),
             "-c:v", "libx264", "-b:v", "46M",
             "-maxrate", "55M", "-bufsize", "90M", "-preset", "medium",
             "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "320k",
             "-video_track_timescale", scale, "-y", endp])
        if timebase(head) != timebase(endp):
            print(f"  fast ending: timebase {timebase(head)} vs {timebase(endp)}")
            return None
        with open(lst, "w") as fh:
            fh.write(f"file '{head}'\nfile '{endp}'\n")
        run(["ffmpeg", "-v", "error", "-f", "concat", "-safe", "0", "-i", lst,
             "-c", "copy", "-movflags", "+faststart", "-y", final])
        # COUNT, do not look (lessons 123's coda). head + end must equal the
        # join exactly, and the join must be the master plus the tail.
        nh, ne, nf = nframes(head), nframes(endp), nframes(final)
        want = n_src + int(round(TAIL_S * FPS))
        if not all((nh, ne, nf)) or nh + ne != nf or abs(nf - want) > 1:
            print(f"  fast ending rejected: {nh}+{ne}={nh + ne if nh and ne else '?'} "
                  f"joined {nf}, expected {want}")
            return None
        print(f"  ending: encoded the last {d - split_at:.1f}s, stream-copied {split_at:.1f}s "
              f"({nh} + {ne} = {nf} frames)")
        return final
    # SystemExit, NOT just Exception. `run()` raises SystemExit on a non-zero
    # ffmpeg, and SystemExit inherits from BaseException - so `except Exception`
    # would let it straight through and kill the script at the very last step of
    # a three-hour pipeline, which is the exact opposite of a fallback. Caught
    # here so a failed fast path degrades to the proven whole-film encode.
    # KeyboardInterrupt is deliberately NOT caught: a person pressing ctrl-C
    # means stop, not "try the slow way".
    except (Exception, SystemExit) as e:        # noqa: BLE001 - optimisation only
        print(f"  fast ending failed ({str(e)[:160]})")
        return None
    finally:
        for f in (head, endp, lst):
            if os.path.exists(f) and f != final:
                os.remove(f)


def nframes(path):
    r = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0",
                        "-count_packets", "-show_entries", "stream=nb_read_packets",
                        "-of", "csv=p=0", path], capture_output=True, text=True)
    return int(r.stdout.strip() or 0)


def seam_is_clean(master, head, tail, joined):
    """Count frames. Head plus tail must equal the master exactly, and so must
    the join: a stream copy that started on the wrong keyframe repeats frames,
    and one that started late drops them. Either shows up here as a non-zero
    difference, in whole frames, with no threshold to argue about.

    This started life as a pixel test -- does any frame after the seam repeat one
    from before it -- and that test CANNOT WORK. Where this film's seam landed,
    the shot is momentarily still, so post-seam frames legitimately matched
    pre-seam frames exactly and it reported 3 duplicates in a join that was
    provably perfect. It is the same trap as the animation-restart check in
    verify_graphics: a comparison between two pictures says nothing when the two
    pictures are meant to be identical. Durations are no better -- containers
    round, and this one reported 1210.747s for exactly 60534 frames.

    Frame counts are integers and they are the truth. Prefer counting to looking.
    """
    m, h, t, j = (nframes(x) for x in (master, head, tail, joined))
    return (h + t == m and j == m), {"master": m, "head": h, "tail": t,
                                     "head+tail": h + t, "joined": j}

# EVERY VIDEO ENDS THE SAME WAY: one second of held frame, fading to black.
# A hard cut to nothing on the last spoken syllable reads as the file ending
# rather than the video ending, and it gives YouTube's end screen nothing to
# sit against. The presenter asked for this as a standing rule.
FPS = 50


def frame_count(path):
    """Packets in the video stream. The only honest length for a picture:
    a container can DECLARE a duration its frames do not add up to."""
    r = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0",
                        "-count_packets", "-show_entries", "stream=nb_read_packets",
                        "-of", "csv=p=0", path], capture_output=True, text=True)
    try:
        return int(r.stdout.strip().rstrip(","))
    except (ValueError, AttributeError):
        return None

TAIL_S = 1.0
FADE_S = 0.9


def dur_stream(path, stream):
    """Duration of ONE stream. The container's own duration is the longer of the
    two and hides exactly the mismatch worth finding."""
    r = subprocess.run(["ffprobe", "-v", "error", "-select_streams", stream,
                        "-show_entries", "stream=duration", "-of", "csv=p=0", path],
                       capture_output=True, text=True)
    try:
        return float(r.stdout.strip().split("\n")[0])
    except ValueError:
        return None


def dur(path):
    for args in (["format=duration"], ["stream=duration"]):
        sel = ["-select_streams", "v:0"] if args[0].startswith("stream") else []
        r = subprocess.run(["ffprobe", "-v", "error", *sel, "-show_entries", args[0],
                            "-of", "csv=p=0", path], capture_output=True, text=True)
        v = r.stdout.strip().split("\n")[0]
        try:
            f = float(v)
            if f > 0:
                return f
        except ValueError:
            pass
    return None


def timebase(path):
    r = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0",
                        "-show_entries", "stream=time_base", "-of", "csv=p=0", path],
                       capture_output=True, text=True)
    return r.stdout.strip()


def run(cmd):
    r = subprocess.run(cmd, capture_output=True, text=True)
    if r.returncode:
        raise SystemExit(f"\n!! {' '.join(cmd[:6])}...\n{r.stderr.strip()[:400]}")


def main():
    for p in (MASTER, MIX):
        if not os.path.exists(p):
            raise SystemExit(f"missing {p}")
    total = dur(MASTER)
    print(f"master {total:.2f}s  {os.path.getsize(MASTER) / 2**30:.2f} GB")

    # PUT THE MIX IN FIRST. finalize muxes work/master.wav - the assembled
    # VOICE, no music and no effects - and finish_master used to apply MIX only
    # in the whole-film re-encode and in the ending. The FAST ending stream-
    # copies the body, so once that path started succeeding the mix reached
    # ONLY THE LAST TWO SECONDS and every master shipped voiceover-only sound
    # (lessons 164). Swap the audio once, up front, with the video stream-copied:
    # everything downstream then copies the right track.
    withmix = f"{OUT}/_withmix.mp4"
    run(["ffmpeg", "-v", "error", "-i", MASTER, "-i", MIX,
         "-map", "0:v", "-c:v", "copy", "-map", "1:a", "-c:a", "aac", "-b:a", "320k",
         "-shortest", "-movflags", "+faststart", "-y", withmix])
    if not dur(withmix) or abs(dur(withmix) - dur(MASTER)) > 1.5:
        raise SystemExit(f"audio swap produced {dur(withmix)}s, expected ~{dur(MASTER):.1f}s")
    os.replace(withmix, MASTER)
    print(f"  mix muxed into the master ({os.path.basename(MIX)}), video stream-copied")

    src = MASTER
    # --no-hook-captions: for a master whose opening is going to be REPLACED
    # (youtube-intro splices its own intro over the first ~58s), burning hook
    # captions into that head is work whose output is discarded -- a Remotion
    # render, a 60s 4K encode, and a full head/tail concat copy of a 17GB file.
    # The default is unchanged: absent this flag a missing track is still a
    # hard failure, because a silent skip shipped a caption-less master once
    # (lessons 159).
    skip_caps = "--no-hook-captions" in sys.argv
    if skip_caps:
        print("  --no-hook-captions: skipping the caption burn and the "
              "head/tail concat. The opening is being replaced downstream.")
    if CAPTRACK is None and not skip_caps:
        raise SystemExit(
            "\n!! no 4K caption track in work/anim/ (looked for captrack_3840.mov,\n"
            "   hookcaps.mov, captrack4k.mov). The master would ship with no hook\n"
            "   captions. Render it first:\n"
            "     python3 tools/render_remotion.py hookcaps\n"
            "   (or pass --no-hook-captions if the opening is being replaced)")
    if CAPTRACK and os.path.exists(CAPTRACK) and not skip_caps:
        tb = timebase(MASTER)                      # e.g. "1/50000"
        scale = tb.split("/")[1] if "/" in tb else "50000"
        head, tail = f"{OUT}/_head.mp4", f"{OUT}/_tail.mp4"
        # Split where the file can actually be cut, not where we would like to.
        split = keyframe_at_or_after(MASTER, SPLIT)
        if split is None:
            raise SystemExit(f"no keyframe at or after {SPLIT}s in {MASTER}; "
                             "cannot stream-copy the tail without repeating or "
                             "dropping frames (see note 4)")
        print(f"  burning captions into the first {split:.3f}s "
              f"(keyframe; asked for {SPLIT:.0f}s, timescale {scale})")
        SPLIT_AT = split
        run(["ffmpeg", "-v", "error", "-t", f"{split:.6f}", "-i", MASTER, "-i", CAPTRACK,
             "-filter_complex",
             "[0:v][1:v]overlay=0:0:eof_action=pass:shortest=0,format=yuv420p[v]",
             "-map", "[v]", "-map", "0:a", "-c:v", "libx264", "-b:v", "46M",
             "-maxrate", "55M", "-bufsize", "90M", "-preset", "medium",
             "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "320k",
             "-video_track_timescale", scale,
             # AN OUTPUT -t, NOT ONLY THE INPUT ONE. The `-t` above sits before
             # `-i`, so it caps how much of the MASTER is READ - and the audio
             # obeyed it while the filtered video did not: overlay with
             # eof_action=pass/shortest=0 kept emitting past it, and the head
             # came out 66.300s of video against 60.600s of audio. That is 285
             # stray frames, which is exactly the 5.7s by which the concat then
             # overshot. Capping the OUTPUT cannot be misread by a filter.
             "-t", f"{split:.6f}", "-y", head])
        run(["ffmpeg", "-v", "error", "-ss", f"{SPLIT_AT:.6f}", "-i", MASTER, "-c", "copy",
             "-avoid_negative_ts", "make_zero", "-y", tail])
        if timebase(head) != timebase(tail):
            raise SystemExit(f"timebase mismatch: head {timebase(head)} tail {timebase(tail)}")
        lst = f"{OUT}/_cat.txt"
        with open(lst, "w") as fh:
            fh.write(f"file '{head}'\nfile '{tail}'\n")
        src = f"{OUT}/_withcaps.mp4"
        run(["ffmpeg", "-v", "error", "-f", "concat", "-safe", "0", "-i", lst,
             "-c", "copy", "-movflags", "+faststart", "-y", src])
        d = dur(src)
        if not d or abs(d - total) > 5:
            raise SystemExit(f"concat produced {d}s, expected ~{total:.1f}s "
                             "(timebase mismatch is the usual cause)")
        # A duration within 5s proves nothing about the SEAM; 0.16s of repeated
        # picture hides comfortably inside that. Count the frames.
        clean, n = seam_is_clean(MASTER, head, tail, src)
        if not clean:
            raise SystemExit(
                f"seam at {SPLIT_AT:.3f}s is wrong: {n}. head+tail must equal the "
                f"master ({n['head+tail'] - n['master']:+d} frames) and so must the "
                f"join ({n['joined'] - n['master']:+d} frames). A stream copy that "
                "began on the wrong keyframe repeats picture the head already "
                "showed, and every frame after it runs that far late against the "
                "audio. See lessons 123.")
        print(f"  captions in, {d:.2f}s, seam exact "
              f"({n['head']} + {n['tail']} = {n['master']} frames)")
        # FREE THE HALVES NOW, NOT AT THE END. _head + _tail duplicate the whole
        # film, and holding them until the final os.replace stacks them against
        # the ending's own temporaries and the finished file. This path filled a
        # disk mid-render: the fast ending failed on ENOSPC, fell back to
        # re-encoding the whole film, and ran out again. They are consumed the
        # moment _withcaps passes its seam check. See lessons 163.
        for _f in (head, tail, lst):
            if os.path.exists(_f):
                os.remove(_f)

    d = dur(src)

    # THE MIX MUST COVER THE PICTURE. apad will happily fill a short mix with
    # silence, which mutes the end of the film and looks like a fade bug rather
    # than a stale artifact - it cost a round on the preview. lessons.md 117.
    # Two different scales live here. Concatenating the captioned head to the
    # stream-copied tail moves the duration by ~0.15s of container rounding,
    # which is harmless. A mix built against an EARLIER, shorter cut is short by
    # a second or more, and that is the one that silently mutes the end of the
    # film. Tolerate the first, catch the second.
    md = dur(MIX)
    if md and md < d - 0.30:
        raise SystemExit(f"mix is {d - md:.2f}s SHORTER than the picture; "
                         "re-run make_sfx.py before finishing the master")

    # THE ENDING: one second of LIVE footage, fading to black. Not a frozen
    # frame - holding the last frame reads as the video hanging (lessons.md
    # 116). The cut almost always ends before its source clip runs out, so the
    # tail is simply footage that was trimmed.
    import json as _json
    pieces = _json.load(open(f"{WORK}/pieces.json"))
    last = pieces[-1]
    raw_dir = next((os.path.join(ROOT, "raw", x) for x in sorted(os.listdir(f"{ROOT}/raw"))
                    if os.path.isdir(os.path.join(ROOT, "raw", x))), f"{ROOT}/raw")
    tail_src = next((os.path.join(raw_dir, f) for f in os.listdir(raw_dir)
                     if os.path.splitext(f)[0] == str(last["clip"])), None)
    have_tail = tail_src and (dur(tail_src) or 0) > last["b"] + TAIL_S + 0.1
    if not have_tail:
        print("  no footage left after the cut; ending on the last frame instead")

    final = f"{OUT}/_final.mp4"
    if have_tail:
        # RE-ENCODE ONLY THE END, NOT THE WHOLE FILM.
        #
        # This used to be one filter_complex over the entire master: 70 minutes
        # at 46 Mbit/s, and a second generation for all 19 minutes of a film
        # that was otherwise first-generation - to add ONE SECOND. It is the
        # same waste the caption burn already avoids, so it takes the same
        # route: split on a keyframe, stream-copy everything before it, and
        # encode only the last few seconds with the tail and the fade.
        #
        # The fast path VERIFIES ITSELF by frame count and falls back to the
        # whole-file encode if the arithmetic does not come out. A wrong ending
        # on a three-hour pipeline is worth far more than the hour saved, so
        # the slow path stays as the backstop rather than being deleted.
        fade_from = d - FADE_S
        kf = keyframe_before(src, fade_from - 1.0)
        fast = None
        if kf is not None and kf > 5.0:
            fast = _ending_fast(src, MIX, tail_src, last["b"], d, kf, final)
        if fast is None:
            print("  fast ending unavailable, re-encoding the whole film")
            run(["ffmpeg", "-v", "error", "-i", src, "-i", MIX,
                 "-ss", f"{last['b']:.3f}", "-t", f"{TAIL_S:.3f}", "-i", tail_src,
                 "-filter_complex",
                 f"[0:v]fps=50,scale=3840:2160,setsar=1[main];"
                 f"[2:v]fps=50,scale=3840:2160,setsar=1,format=yuv420p[tl];"
                 f"[main][tl]concat=n=2:v=1:a=0,fade=t=out:st={d:.3f}:d={FADE_S}[v];"
                 f"[2:a]aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo,"
                 f"volume=-8dB[ta];"
                 f"[1:a][ta]concat=n=2:v=0:a=1,afade=t=out:st={d:.3f}:d={FADE_S}[a]",
                 "-map", "[v]", "-map", "[a]", "-c:v", "libx264", "-b:v", "46M",
                 "-maxrate", "55M", "-bufsize", "90M", "-preset", "medium",
                 "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "320k",
                 "-movflags", "+faststart", "-y", final])
        total += TAIL_S
    else:
        run(["ffmpeg", "-v", "error", "-i", src, "-i", MIX,
             "-filter_complex", f"[1:a]apad=whole_dur={d}[a]",
             "-map", "0:v", "-map", "[a]", "-c:v", "copy", "-c:a", "aac", "-b:a", "320k",
             "-movflags", "+faststart", "-y", final])
    d2 = dur(final)
    if not d2 or abs(d2 - total) > 5:
        raise SystemExit(f"mux produced {d2}s, expected ~{total:.1f}s. Master untouched.")

    # LOCK THE LAST FRAME TO THE LAST SAMPLE. The tail is built by decoding ~1s
    # of source footage and converting it to 50fps, which lands on a whole frame
    # while its audio does not: the picture came out 2 frames longer than the
    # sound, all of it inside the fade to black. Harmless to watch and still
    # wrong - `verify_frames` fails the build for it, correctly, because the same
    # signature is produced by a genuinely misaligned stream copy (lessons 123)
    # and a gate that is routinely ignored stops being a gate. Trim the trailing
    # frames the audio does not reach. Stream copy, so nothing is re-encoded.
    # ...AND IT CUTS BOTH WAYS. This test used to be `0 < va[0] - va[1]`, i.e.
    # picture-longer-than-sound only, because that is what the tail produces.
    # The CAPTION BURN produces the opposite: its head is re-encoded to AAC,
    # which pads to whole 1024-sample frames, so the audio finishes ~70ms after
    # the last video frame. That path had never actually run (the caption track
    # it needed was looked up under a name nothing writes, lessons 159), so the
    # one-directional test had never been tested against it - and the first
    # master that really burned captions failed verify_frames with
    # "drift -0.090s". Trim whichever stream overruns. See lessons 161.
    # TAKE THE VIDEO'S LENGTH FROM ITS FRAME COUNT, NOT ITS DECLARED DURATION.
    # verify_frames does exactly that (frames / fps) and it is the truthful
    # number: a concat can leave a stream DECLARING 810.617s while holding
    # 40526 frames, which is 810.520s of picture. Comparing declared-to-declared
    # made this block measure a 3ms difference and skip, while the gate measured
    # 97ms and failed the master. Same class as lessons 162 - take the number
    # from the verifier, never one of your own.
    _vn = frame_count(final)
    _vd = (_vn / FPS) if _vn else dur_stream(final, "v:0")
    va = _vd, dur_stream(final, "a:0")
    if all(va) and abs(va[0] - va[1]) > 0.02:
        # -shortest, not -t: a stream copy cuts on a packet boundary, so asking
        # for the other stream's exact length leaves the remainder that the
        # 20ms video grid rounds up to. And verify against the GATE's tolerance
        # (0.05s), not a looser one of our own. See lessons 162.
        trimmed = f"{OUT}/_locked.mp4"
        run(["ffmpeg", "-v", "error", "-i", final, "-c", "copy", "-shortest",
             "-movflags", "+faststart", "-y", trimmed])
        _n2 = frame_count(trimmed)
        v2 = (_n2 / FPS) if _n2 else dur_stream(trimmed, "v:0")
        a2 = dur_stream(trimmed, "a:0")
        if all((v2, a2)) and abs(v2 - a2) < 0.05:
            print(f"  locked: {va[0]-va[1]:+.3f}s -> {v2-a2:+.3f}s picture vs sound")
            os.replace(trimmed, final)
        else:
            print(f"  !! lock did not converge ({v2} vs {a2}); leaving as-is")
            if os.path.exists(trimmed):
                os.remove(trimmed)

    os.replace(final, MASTER)
    # only now, with the new master verified in place
    for f in ("_head.mp4", "_tail.mp4", "_cat.txt", "_withcaps.mp4", "_withmix.mp4"):
        p = f"{OUT}/{f}"
        if os.path.exists(p):
            os.remove(p)
    # PROVE THE SOUND SURVIVED, not just the frame count. The fast ending
    # checks picture arithmetic and says nothing about audio content, which is
    # how a voiceover-only master passed every gate (lessons 164). Compare the
    # 30-120 Hz band against the mix: speech has almost nothing there and a
    # music bed has most of its power, so a missing bed shows as a 10 dB+ hole.
    try:
        import numpy as _np

        def _band(path, t, d=6.0, lo=30.0, hi=120.0):
            raw = subprocess.run(
                ["ffmpeg", "-v", "error", "-i", path, "-ss", f"{t}", "-t", f"{d}",
                 "-ac", "1", "-ar", "16000", "-f", "f32le", "-"],
                capture_output=True).stdout
            x = _np.frombuffer(raw, _np.float32)
            if len(x) < 16000:
                return None
            X = _np.abs(_np.fft.rfft(x * _np.hanning(len(x)))) ** 2
            f = _np.fft.rfftfreq(len(x), 1 / 16000)
            return 10 * _np.log10(X[(f >= lo) & (f < hi)].sum() + 1e-12)

        worst = 0.0
        for t in (12, 24, 36, 300):
            a, b = _band(MASTER, t), _band(MIX, t)
            if a is None or b is None:
                continue
            worst = min(worst, a - b)
        if worst < -4.0:
            raise SystemExit(
                f"\n!! the master's sound is {abs(worst):.1f} dB under the mix in the "
                "30-120 Hz band.\n   The music/effects bed did not make it in. "
                "Master left in place for inspection.")
        print(f"  sound verified against the mix (worst band delta {worst:+.1f} dB)")
    except ImportError:
        print("  (numpy unavailable; skipped the sound check)")

    print(f"MASTER FINISHED  {dur(MASTER):.2f}s  "
          f"{os.path.getsize(MASTER) / 2**30:.2f} GB")


if __name__ == "__main__":
    main()
