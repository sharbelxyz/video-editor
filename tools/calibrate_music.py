#!/usr/bin/env python3
"""Set music.json's gain from THIS video's own voice, never from the docs.

A gain in dB is meaningless without the two levels it sits between. The
documented example carries -21, so that is what the next video copies - and on
one track that put the bed 24 dB under the voice, where the sidechain then
buried what was left. Every stage reported success and the note that came back
was "there is no hook music" (lessons 134).

    gain = voiceRMS - UNDER - trackRMS

Two measurement rules that came out of the same session:
  * measure the track over the part that actually PLAYS under most of the
    speech, not its mean. A track that opens near silent has its mean dragged
    down by the intro, so mean-matching overdrives the second half by the size
    of the build (lessons 147).
  * measure the VOICE over the hook window only, and speech-only, or the long
    quiet head of the take drags it down.

    EDIT_ROOT=... python3 calibrate_music.py [--write]
"""
import json, os, subprocess, sys
import numpy as np

E = os.environ["EDIT_ROOT"]
UNDER = 13.0          # how far under the voice the bed should sit
SETTLE = 4.0          # ignore this much of the track's entrance when measuring


def rms_db(path, ss, dur, speech_only=False):
    r = subprocess.run(
        ["ffmpeg", "-v", "error", "-ss", f"{ss}", "-t", f"{dur}", "-i", path,
         "-ac", "1", "-ar", "16000", "-f", "f32le", "-"],
        capture_output=True).stdout
    x = np.frombuffer(r, np.float32)
    if x.size < 1600:
        sys.exit(f"no audio from {path} at {ss}..{ss+dur}")
    if speech_only:
        # 20ms frames, keep everything within 25 dB of the loudest: that is
        # speech, and it excludes the gaps that would drag the mean down
        f = x[: len(x) // 320 * 320].reshape(-1, 320)
        d = 20 * np.log10(np.maximum(np.sqrt((f ** 2).mean(axis=1)), 1e-9))
        x = f[d > d.max() - 25].reshape(-1)
    return 20 * np.log10(max(float(np.sqrt((x ** 2).mean())), 1e-9))


def main():
    m = json.load(open(f"{E}/music.json"))[0]
    track = m["file"] if os.path.isabs(m["file"]) else f"{E}/music/{m['file']}"
    voice = next((p for p in (f"{E}/work/voice_from_cut.wav",
                              f"{E}/work/pv_audio.wav",
                              f"{E}/work/master.wav") if os.path.exists(p)), None)
    if not voice:
        sys.exit("no delivered voice track yet - run the preview first")
    hook = float(m.get("dur", 56.0))
    v = rms_db(voice, m.get("t", 0.0) + 1.0, hook - 1.0, speech_only=True)
    t = rms_db(track, m["in"] + SETTLE, hook - SETTLE)
    g = round(v - UNDER - t, 1)
    print(f"  voice (speech only, hook window) {v:6.1f} dBFS   [{os.path.basename(voice)}]")
    print(f"  track (settled part of window)   {t:6.1f} dBFS   [{os.path.basename(track)}]")
    print(f"  bed {UNDER:.0f} dB under the voice  ->  gain {g:+.1f} dB "
          f"(music.json currently {m.get('gain')})")
    if "--write" in sys.argv:
        d = json.load(open(f"{E}/music.json"))
        d[0]["gain"] = g
        json.dump(d, open(f"{E}/music.json", "w"), indent=1)
        print("  wrote music.json")


if __name__ == "__main__":
    main()
