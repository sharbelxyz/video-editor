#!/usr/bin/env python3
"""
Run the four verification gates against a render, and report as one result.

    python3 run_gates.py out/PREVIEW.mp4

This existed as a name in run_all.py's `gates` stage and as a row in the docs,
but the file was never written - so the stage crashed with "No such file", and
nothing had ever exercised how the four gates want to be CALLED. They do not
agree: three take the video, and `verify_cut.py` takes a whisper JSON of the
RENDERED AUDIO, because the only ground truth for what the cut says is the cut
itself (lessons.md 2 - whisper collapses repeated takes in the source, so a
transcript-driven check is blind to exactly what you need to find).

So this transcribes the render once, caches that next to the video, and hands
each gate what it actually wants.

Exit status is the number of gates that failed, so a caller can branch on it.
"""
import os
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.environ.get("EDIT_ROOT") or sys.exit("EDIT_ROOT not set")
WORK = f"{ROOT}/work"
PY = os.environ.get("VIDEO_PY", os.path.expanduser("~/.video-edit-venv/bin/python"))
MODEL = os.environ.get(
    "WHISPER_MODEL", os.path.expanduser("~/video-edit/models/ggml-large-v3-turbo.bin"))


def transcribe(video):
    """Whisper the rendered audio. Cached: this is the slow part of the gates."""
    stem = os.path.join(WORK, "render_" + os.path.splitext(os.path.basename(video))[0])
    js, wav = stem + ".json", stem + ".wav"
    vt = os.path.getmtime(video)
    if os.path.exists(js) and os.path.getmtime(js) >= vt:
        print(f"  (reusing {os.path.basename(js)})")
        return js
    print(f"  transcribing {os.path.basename(video)} ...", flush=True)
    subprocess.run(["ffmpeg", "-v", "error", "-i", video, "-vn", "-ac", "1",
                    "-ar", "16000", "-c:a", "pcm_s16le", "-y", wav], check=True)
    # IN CHUNKS, NOT ONE PASS OVER THE WHOLE FILM.
    #
    # A single whisper-cli call on a 15-minute render silently DROPPED ~49
    # words and closed the gap without leaving a hole in the timestamps, so
    # the transcript simply ran six seconds ahead from that point on. Two true
    # phrases came back from verify_cut as "*** CLIPPED ***" on three
    # consecutive runs, and the same transcript is copied to work/words.json,
    # which feeds align_words --master and therefore the .srt - so the drop
    # would have reached the sidecar captions too.
    #
    # Overlapping chunks fix it: each pass is short enough not to drift, and
    # the overlap is resolved by cutting at its midpoint, so no word is
    # doubled and none is lost at a seam.
    _chunk_transcribe(wav, stem, js)

    # Also publish under the canonical names the rest of the pipeline expects.
    # `align_words.py --master` wants work/words.json + work/render_audio.wav,
    # and without these it dies with FileNotFoundError even though the exact
    # same transcription was just done here under a different name. Two tools
    # transcribing the delivered cut separately is wasted minutes AND a chance
    # for them to disagree about which render they measured (lessons.md 74).
    import shutil
    shutil.copyfile(js, os.path.join(WORK, "words.json"))
    shutil.copyfile(wav, os.path.join(WORK, "render_audio.wav"))
    return js



CHUNK_S = 240.0      # per pass
OVERLAP_S = 12.0     # so a word is never cut in half at a seam


def _wav_duration(wav):
    r = subprocess.run(["ffprobe", "-v", "0", "-show_entries", "format=duration",
                        "-of", "csv=p=0", wav], capture_output=True, text=True)
    return float(r.stdout.strip())


def _chunk_transcribe(wav, stem, js):
    """Whisper `wav` in overlapping chunks and merge into one token list."""
    import json as _json
    total = _wav_duration(wav)
    starts, t = [], 0.0
    while t < total:
        starts.append(t)
        t += CHUNK_S - OVERLAP_S
    print(f"    {len(starts)} chunk(s) of {CHUNK_S:.0f}s "
          f"(+{OVERLAP_S:.0f}s overlap) over {total:.0f}s", flush=True)

    merged, prev_cut = [], 0.0
    for i, st in enumerate(starts):
        part = f"{stem}.part{i}"
        pw = part + ".wav"
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-ss", f"{st}",
                        "-t", f"{CHUNK_S}", "-i", wav, "-c", "copy", pw],
                       check=True)
        r = subprocess.run(["whisper-cli", "-m", MODEL, "-f", pw, "-l", "en",
                            "-ml", "1", "-sow", "-oj", "-of", part, "-np"],
                           capture_output=True, text=True)
        if r.returncode or not os.path.exists(part + ".json"):
            raise SystemExit(f"whisper failed on {pw}\n{r.stderr[-400:]}")
        toks = _json.load(open(part + ".json")).get("transcription", [])
        # where this chunk takes over from the previous one
        lo = prev_cut
        hi = (st + CHUNK_S - OVERLAP_S / 2.0) if i + 1 < len(starts) else 1e9
        for w in toks:
            o = w.get("offsets") or {}
            if o.get("from") is None:
                continue
            a = st + o["from"] / 1000.0
            b = st + o["to"] / 1000.0
            if not (lo <= a < hi):
                continue
            w = dict(w)
            w["offsets"] = {"from": int(round(a * 1000)),
                            "to": int(round(b * 1000))}
            w.pop("timestamps", None)
            merged.append(w)
        prev_cut = hi
        for ext in (".wav", ".json"):
            try: os.remove(part + ext)
            except OSError: pass

    _json.dump({"transcription": merged}, open(js, "w"))
    print(f"    merged {len(merged)} tokens -> {os.path.basename(js)}",
          flush=True)

def run(name, *args):
    print(f"\n{'='*64}\n{name}\n{'='*64}", flush=True)
    r = subprocess.run([PY, os.path.join(HERE, name)] + list(args))
    return r.returncode


def main():
    if len(sys.argv) < 2:
        raise SystemExit("usage: run_gates.py <render.mp4>")
    video = sys.argv[1]
    if not os.path.exists(video):
        raise SystemExit(f"no such render: {video}")

    # FIRST, and before the multi-minute transcription: a container whose
    # packets are out of order has the right duration and the right pictures, so
    # all five gates pass it while the film visibly glitches. This one answers
    # in about twenty seconds (lessons 181-182, 270).
    ts = run("check_timestamps.py", video)
    if ts:
        print("\n!! TIMESTAMPS ARE BROKEN. Fix the container before reading\n"
              "   the other gates - they cannot see this and will all pass.\n"
              "   Masters are finished with finish_master_clean.py for exactly\n"
              "   this reason.")

    tj = transcribe(video)

    results = {
        "check_timestamps.py": ts,
        "verify_frames.py":   run("verify_frames.py", video),
        "verify_master.py":   run("verify_master.py", video),
        "verify_cut.py":      run("verify_cut.py", tj),
        "verify_graphics.py": run("verify_graphics.py", video),
        # takes no video: it reads the scene .mov files directly, because
        # the question is what the SCENE draws, not what survived the cut
        "verify_safe_zone.py": run("verify_safe_zone.py"),
        # takes the video, and MUST: its predecessor measured the redacted
        # renders instead and passed a master that shipped client names in
        # full (lessons 288-290)
        "verify_redaction_delivered.py": run("verify_redaction_delivered.py", video),
        # listens in 20s windows for "let me repeat that" and friends, which a
        # whole-film transcript collapses away (lessons 296)
        "scan_retakes.py": run("scan_retakes.py", video),
    }

    print(f"\n{'='*64}\nGATES\n{'='*64}")
    for k, v in results.items():
        print(f"  {'PASS' if v == 0 else 'FAIL':<5} {k}")
    failed = sum(1 for v in results.values() if v)
    print(f"\n{'ALL GATES PASS' if not failed else f'{failed} GATE(S) FAILED'}")
    return failed


if __name__ == "__main__":
    sys.exit(main())
