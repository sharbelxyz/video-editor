#!/usr/bin/env python3
"""
Frame-level integrity of a rendered film. Every frame, not a sample.

Contact sheets and 6fps sampling cannot see these. All three shipped at least once:

  1. A/V LOCK      frame count must equal round(duration x fps), and the audio
                   must be the same length. Video 1 accumulated 6.14s of drift
                   from per-cut rounding and nothing flagged it.
  2. SEGMENTS      every piece must hold exactly the frames its length requires,
                   so drift cannot creep in one cut at a time.
  3. BLACK/FREEZE  a hole in the timeline is black; a stuck cut is frozen. Freeze
                   spans INSIDE a full-frame animation are expected, because the
                   scene waits for the next spoken beat, so they are reported
                   separately from freezes in real footage, which are faults.

Usage: verify_frames.py [video]      (default out/<slug>_4K.mp4, else PREVIEW.mp4)
"""
import json, os, re, subprocess, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import piecedir                                                    # noqa: E402

ROOT = os.environ.get("EDIT_ROOT") or sys.exit("EDIT_ROOT not set")
WORK = f"{ROOT}/work"
SLUG = os.path.basename(ROOT.rstrip("/"))
FPS = 50
FREEZE_DB = "-58dB"
FREEZE_MIN = 0.4


def probe(args):
    return subprocess.run(["ffprobe", "-v", "error"] + args,
                          capture_output=True, text=True).stdout.strip()


def audio_provenance():
    """Was the mastered audio built from THIS cut?

    finalize muxes with -shortest, so an audio track left over from a previous
    edit is silently truncated to the video length. Every duration then agrees
    and the file looks correct, while the audio actually belongs to the old cut
    and drifts out of sync from the first changed frame. Compare master.wav
    against the piece table, which is the only thing that knows the truth.
    """
    mw = f"{WORK}/master.wav"
    if not os.path.exists(mw):
        print("AUDIO PROVENANCE\n  no master.wav")
        return True
    want = sum((p["b"] - p["a"]) / (p.get("speed", 1.0) or 1.0)
               for p in json.load(open(f"{WORK}/pieces.json")))
    have = float(probe(["-show_entries", "format=duration", "-of", "csv=p=0", mw]) or 0)
    ok = abs(have - want) < 0.05
    print("AUDIO PROVENANCE")
    print(f"  piece table {want:.3f}s   master.wav {have:.3f}s   delta {have-want:+.3f}s")
    print("  built from this cut" if ok else
          "  *** STALE - master.wav belongs to a different cut ***")
    return ok


def av_lock(video):
    n = probe(["-select_streams", "v:0", "-count_packets", "-show_entries",
               "stream=nb_read_packets", "-of", "csv=p=0", video])
    vd = probe(["-show_entries", "format=duration", "-of", "csv=p=0", video])
    ad = probe(["-select_streams", "a:0", "-show_entries", "stream=duration",
                "-of", "csv=p=0", video])
    n, vd = int(n), float(vd)
    ad = float(ad) if ad else vd
    # Compare the audio to the VIDEO STREAM, not to the container. An mp4's
    # container duration runs a frame or so past its video stream, so measuring
    # a stream against a container folds container rounding into a number that
    # is supposed to be about A/V alignment. Verified against a known-bad build:
    # the 0.16s bad-seam master fails this at 0.132s either way, so the stricter
    # subject does not cost the gate the defect it exists to catch (lessons 123).
    vsd = probe(["-select_streams", "v:0", "-show_entries", "stream=duration",
                 "-of", "csv=p=0", video])
    try:
        vsd = float(vsd)
    except (TypeError, ValueError):
        vsd = vd
    want = round(vd * FPS)
    drift = n / FPS - vd
    ok = abs(n - want) <= 1 and abs(ad - vsd) < 0.05
    print("A/V LOCK")
    print(f"  {n} frames at {FPS}fps = {n/FPS:.3f}s   container {vd:.3f}s   "
          f"audio {ad:.3f}s   drift {drift:+.3f}s")
    if not ok and abs(ad - vsd) >= 0.05:
        # DO NOT read this as trailing black without checking. The same signature
        # -- audio shorter than video -- is produced by a stream-copied segment
        # that began on the wrong keyframe, which puts every frame after that
        # seam late against the audio. That shipped once (lessons 123). Trailing
        # black is at the END; a bad seam is in the MIDDLE, and only comparing
        # picture-event times to sound-event times tells them apart.
        print(f"  audio is {vsd - ad:+.3f}s from the picture. If a segment was "
              "stream-copied, check the SEAM, not just the tail: lessons 123.")
    print(f"  {'locked' if ok else '*** OUT OF LOCK ***'}")
    return ok


def segments(video):
    """Every rendered piece holds exactly the frames its length requires.

    Checked against the pieces that BUILT this video, never against whichever
    directory happens to exist - see piecedir.resolve.
    """
    pieces = json.load(open(f"{WORK}/pieces.json"))
    d, note = piecedir.resolve(WORK, video, pieces)
    if d is None:
        print(f"\nSEGMENTS\n  {note}")
        return "STALE" not in note
    bad, total = [], 0
    for p in pieces:
        f = next((x for x in (f"{d}/{p['i']:04d}.mov", f"{d}/{p['i']:04d}.mp4")
                  if os.path.exists(x)), None)
        if not f:
            continue
        n = probe(["-select_streams", "v:0", "-count_packets", "-show_entries",
                   "stream=nb_read_packets", "-of", "csv=p=0", f])
        if not n.isdigit():
            bad.append((p["i"], "unreadable"))
            continue
        total += int(n)
        want = round((p["b"] - p["a"]) / (p.get("speed", 1.0) or 1.0) * FPS)
        if abs(int(n) - want) > 1:
            bad.append((p["i"], f"{n} frames, wanted {want}"))
    print(f"\nSEGMENTS\n  {len(pieces)} pieces, {total} frames total "
          f"({total/FPS:.2f}s implied)")
    for i, why in bad[:10]:
        print(f"  piece {i:04d}: {why}")
    print("  every segment exact" if not bad else f"  *** {len(bad)} off ***")
    return not bad


# Every film ends with a held second fading to black (lessons.md 116). That
# tail is not part of the piece table, so it legitimately makes the render
# longer than the cut and legitimately ends in black frames and a freeze. The
# gate has to know the rule or it fails every correct delivery.
TAIL_S = 1.0


def _cut_duration():
    """Length of the CUT itself, i.e. the render minus the designed tail."""
    t = 0.0
    for p in json.load(open(f"{WORK}/pieces.json")):
        t += (p["b"] - p["a"]) / (p.get("speed", 1.0) or 1.0)
    return t


def _screen_spans():
    """Timeline spans where the picture is a screen recording, not the presenter's face.

    The inverse of camera_spans.json, projected onto the delivered timeline.
    Returns [] when the file is absent, so the check simply stays strict.
    """
    p = f"{ROOT}/camera_spans.json"
    if not os.path.exists(p):
        return []
    cam = json.load(open(p))
    out, t = [], 0.0
    for piece in json.load(open(f"{WORK}/pieces.json")):
        d = (piece["b"] - piece["a"]) / (piece.get("speed", 1.0) or 1.0)
        if not piece.get("vfile"):
            # THE PICTURE, NOT THE SOUND. `clip` is where a piece's AUDIO comes
            # from; `vclip` overrides its PICTURE. A cutaway to a homepage shot
            # is clip 1 for audio, so camera_spans said camera and a perfectly
            # still website screenshot was reported as a FROZEN CAMERA SHOT  - 
            # 29 of them on one film. The freeze check's whole discriminator is
            # "is this the presenter's face", and the presenter's face is not what is on screen here
            # (lessons 133, 158).
            src = piece.get("vclip") or piece["clip"]
            a0 = piece.get("va", piece["a"]) if piece.get("vclip") else piece["a"]
            mid = a0 + (piece["b"] - piece["a"]) / 2
            spans = cam.get(str(src), [])
            if not any(a <= mid <= b for a, b in spans):
                if out and t <= out[-1][1] + 0.05:
                    out[-1] = (out[-1][0], t + d)
                else:
                    out.append((t, t + d))
        t += d
    return out


def _duration(path):
    """Container duration of the DELIVERED file, in seconds."""
    out = subprocess.run(["ffprobe", "-v", "error", "-show_entries",
                          "format=duration", "-of", "csv=p=0", path],
                         capture_output=True, text=True).stdout.strip()
    try:
        return float(out)
    except ValueError:
        return None


def black_and_freeze(video):
    out = subprocess.run(
        ["ffmpeg", "-v", "info", "-i", video, "-vf",
         f"blackdetect=d=0.04:pix_th=0.06,freezedetect=n={FREEZE_DB}:d={FREEZE_MIN}",
         "-an", "-f", "null", "-"], capture_output=True, text=True).stderr

    black = re.findall(r"black_start:([0-9.]+)", out)
    fz, cur = [], None
    for m in re.finditer(r"freeze_(start|duration): ([0-9.]+)", out):
        if m.group(1) == "start":
            cur = float(m.group(2))
        elif cur is not None:
            fz.append((cur, cur + float(m.group(2))))
            cur = None

    # freezes inside a full-frame animation are the scene waiting for the next
    # spoken beat, which is design, not a fault
    anim, t = [], 0.0
    for p in json.load(open(f"{WORK}/pieces.json")):
        d = (p["b"] - p["a"]) / (p.get("speed", 1.0) or 1.0)
        if p.get("vfile"):
            if anim and t <= anim[-1][1] + 0.05:
                anim[-1] = (anim[-1][0], t + d)
            else:
                anim.append((t, t + d))
        t += d
    outside = [s for s in fz if not any(s[0] >= a - .15 and s[1] <= b + .15
                                        for a, b in anim)]

    # A SCREEN RECORDING OF A STILL PANEL IS LEGITIMATELY STATIC.
    #
    # The presenter narrates over a motionless /context panel for half a second and
    # freezedetect calls it frozen, correctly by its own definition - the
    # picture really is not changing. But the defect this gate exists to catch
    # is a HELD OR DUPLICATED frame, and on a talking head that is unmistakable
    # because a face never stops moving. So a static stretch is only a fault
    # where the picture is the presenter's face.
    #
    # This is not a widened tolerance (lessons 123): the discriminator is
    # camera_spans.json, which is measured from the picture, and a frozen
    # camera shot still fails. Verified on the case that prompted it - per-frame
    # mean abs difference across the flagged span was 0.04-0.17, never zero, so
    # no frame was actually repeated.
    screen = _screen_spans()
    if screen:
        kept = []
        for s in outside:
            mid = (s[0] + s[1]) / 2
            if not any(a <= mid <= b for a, b in screen):
                kept.append(s)
        on_screen = len(outside) - len(kept)
        outside = kept
    else:
        on_screen = 0

    # BLACK INSIDE THE DESIGNED TAIL IS THE FADE-OUT, NOT A DEFECT - and the
    # window has to be anchored to the DELIVERED FILE, not to the cut.
    #
    # This measured against `_cut_duration()`, i.e. the length of the piece
    # table. That is not the length of the film: finish.py fades over the last
    # second and now also trims the black that used to sit after the fade, so
    # the delivered file is SHORTER than its cut. The end fade therefore landed
    # well inside "cut_end - 0.35" and was reported as a black run in the body
    # every single time - a gate failing a film for its own designed ending.
    #
    # Anchoring to the real end is stricter, not looser (lessons 154): the
    # exempt window is now exactly the fade the ending pass draws, wherever the
    # film actually stops, so black anywhere before it still fails.
    FADE = 1.0                      # must match finish.py's FADE
    film_end = _duration(video) or _cut_duration()
    body_end = film_end - (FADE + 0.35)
    tail_black = [b for b in black if float(b) >= body_end]
    black = [b for b in black if float(b) < body_end]
    outside = [s for s in outside if s[0] < body_end]

    # A DARK SCREEN RECORDING IS NOT A BLACK FRAME.
    #
    # Exactly the freeze check's problem, one block up, arriving through a
    # different threshold. A terminal capture on a dark desktop measures mean
    # luma 1.34 with 0.15% of its pixels marked - blacker than most "black"
    # frames - while plainly showing a shell prompt and several lines of text.
    # blackdetect cannot tell that from an empty frame, so it failed a build for
    # a cutaway that was completely correct.
    #
    # The discriminator is the same one the freeze check already uses and is
    # measured rather than guessed: where the picture is a SCREEN RECORDING,
    # near-black is legitimate footage; where it is the presenter's FACE, black is always a
    # defect and still fails. This is lessons 133 applied to the other
    # threshold in the same function, and lessons 132's warning that a luma test
    # cannot read this palette.
    if screen and black:
        # EPS because a black run at the very START of a cutaway lands exactly on
        # the span boundary, and the two numbers are computed by different
        # accumulations: the span began at 139.2400000000001 and the run at
        # 139.24, so a bare `a <= t` missed by 1e-13 and failed the build.
        EPS = 0.04                       # two frames at 50fps
        on_screen_black = [b for b in black
                           if any(a - EPS <= float(b) <= z + EPS for a, z in screen)]
        black = [b for b in black if b not in on_screen_black]
    else:
        on_screen_black = []
    print(f"\nBLACK FRAMES\n  {len(black)} runs" +
          ("" if not black else "  at " + ", ".join(black[:6])) +
          (f"   ({len(tail_black)} in the end fade, by design)" if tail_black else "") +
          (f"   ({len(on_screen_black)} on a dark screen recording, by design)"
           if on_screen_black else ""))
    print(f"\nFROZEN VIDEO\n  {len(fz)} spans, "
          f"{len(fz)-len(outside)-on_screen} inside animations (by design), "
          f"{on_screen} over a still screen recording (by design), "
          f"{len(outside)} on CAMERA")
    for a, b in outside[:6]:
        print(f"    {int(a//60)}:{a%60:05.2f} - {int(b//60)}:{b%60:05.2f}")
    if fz:
        lo = max(fz, key=lambda s: s[1] - s[0])
        print(f"  longest static stretch {lo[1]-lo[0]:.2f}s at "
              f"{int(lo[0]//60)}:{lo[0]%60:05.2f}")
    return not black and not outside


def main():
    video = sys.argv[1] if len(sys.argv) > 1 else None
    if not video:
        for c in (f"{ROOT}/out/{SLUG}_4K.mp4", f"{ROOT}/out/PREVIEW.mp4"):
            if os.path.exists(c):
                video = c
                break
    if not video or not os.path.exists(video):
        raise SystemExit("no video to check")
    print(f"frame integrity: {os.path.basename(video)}\n")
    ok = all([audio_provenance(), av_lock(video), segments(video), black_and_freeze(video)])
    print("\nFRAMES OK" if ok else "\nFRAMES HAVE PROBLEMS")
    sys.exit(0 if ok else 1)


if __name__ == "__main__":
    main()
