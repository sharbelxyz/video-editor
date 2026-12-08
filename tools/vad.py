#!/usr/bin/env python3
"""
Voice activity detection that separates speech from NOISE, not loud from quiet.

A level threshold cannot do this job. Measured on real footage, chair movement
and body noise reach -24 dBFS - louder than plenty of real speech - so any
"remove what is quiet" rule keeps every thump and breath. What separates them is
WHERE the energy sits:

    movement / thumps   -24 to -44 dBFS   1-9%  of energy in 300-3400 Hz
    actual speech       -15 to -35 dBFS  45-99% of energy in 300-3400 Hz

So a frame counts as speech when it is both audible and spectrally shaped like
speech. Unvoiced fricatives (/s/, /f/) break the narrow-band test because their
energy sits above 3400 Hz, so the band runs to 7800 Hz to include them, and a
majority vote over a short window plus hysteresis stops single frames from
splitting a word.
"""
import json, os, sys, wave
import numpy as np

ROOT = os.environ.get("EDIT_ROOT") or sys.exit("EDIT_ROOT not set")
WORK = f"{ROOT}/work"

HOP = 0.025          # 25 ms frames
BAND = (250, 7800)   # speech, including fricatives; excludes low-frequency thumps
# Two thresholds, because it takes more evidence to START an utterance than to
# CONTINUE one. A sentence trailing off into creaky voice drops to 12-40% in-band
# while still being speech; isolated chair movement sits at 12-21% and never
# rises. Lowering the band floor to catch the creak is NOT an option - at 120 Hz
# movement measures 95% in-band and becomes indistinguishable from speech.
MIN_RATIO_OPEN = 0.35    # to begin an utterance
MIN_RATIO_KEEP = 0.15    # to carry on through a trailing word
LOOKBACK = 0.35          # a continuation must have had real speech this recently
HANGOVER = 0.18          # do not end an utterance on a brief dip. A quiet syllable
                         # between two short pauses ("...blog post FROM 2006")
                         # otherwise falls out of the cut entirely.
FLOOR_MARGIN = 8.0   # dB above the clip's own noise floor
ABS_FLOOR = -46.0    # and never below this absolute level: a very quiet
                     # noise floor otherwise lets room tone pass the test
VOTE = 0.15          # majority vote window, seconds
OPEN, CLOSE = 0.55, 0.35    # hysteresis on the vote
MIN_SPEECH = 0.20    # a delivered word lasts longer than this; a lip smack does not
PEAK_BELOW = 18.0    # an utterance must peak within this many dB of how loud the
                     # speaker actually talks in THIS clip. A relative gate,
                     # because clip levels vary by 13 dB across a single shoot,
                     # so an absolute one would reject quiet real speech.
# The tail is ADAPTIVE, not fixed. Measured across 482 utterances, a fixed 0.11s
# pad was entirely silent 82% of the time - dead air before every cut - while the
# other 18% genuinely needed it for a final consonant. So it extends only while
# there is still sound, plus a tiny cushion.
MAX_TAIL = 0.16      # never hold longer than this after the last audible frame
MAX_LEAD = 0.12      # nor reach back further than this for a soft onset
CUSHION = 0.03       # a frame or two of air so the cut does not feel clipped

_cache = {}


def frames(clip):
    """(level dBFS, in-band energy ratio) per frame."""
    if clip in _cache:
        return _cache[clip]
    w = wave.open(f"{WORK}/wav/{clip}.wav")
    sr = w.getframerate()
    x = np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype(np.float32)
    n = int(HOP * sr)
    m = len(x) // n * n
    fr = x[:m].reshape(-1, n)

    rms = np.sqrt((fr ** 2).mean(axis=1) + 1e-9)
    db = 20 * np.log10(rms / 32768 + 1e-12)

    win = fr * np.hanning(n)
    sp = np.abs(np.fft.rfft(win, axis=1)) ** 2
    f = np.fft.rfftfreq(n, 1 / sr)
    inband = sp[:, (f >= BAND[0]) & (f <= BAND[1])].sum(axis=1)
    ratio = inband / (sp.sum(axis=1) + 1e-9)

    _cache[clip] = (db, ratio)
    return _cache[clip]


def speech_intervals(clip):
    """[(start, end)] seconds where someone is actually speaking."""
    db, ratio = frames(clip)
    floor = np.percentile(db, 12)
    gate = max(floor + FLOOR_MARGIN, ABS_FLOOR)
    strong = (db > gate) & (ratio > MIN_RATIO_OPEN)
    weak = (db > gate) & (ratio > MIN_RATIO_KEEP)

    k = max(1, int(VOTE / HOP))
    vote = np.convolve(strong.astype(float), np.ones(k) / k, mode="same")
    vote_keep = np.convolve(weak.astype(float), np.ones(k) / k, mode="same")
    look = max(1, int(LOOKBACK / HOP))
    recent = np.convolve(strong.astype(float), np.ones(look), mode="same") > 0

    # how loud this speaker actually is here, and the floor an utterance must reach
    talk = float(np.percentile(db, 92))
    need = talk - PEAK_BELOW

    def keep(a_i, b_i):
        if (b_i - a_i) * HOP < MIN_SPEECH:
            return False
        return float(db[a_i:b_i].max()) >= need

    hang = max(1, int(HANGOVER / HOP))
    out, st, on, low = [], None, False, 0
    for i in range(len(vote)):
        if not on and vote[i] >= OPEN:
            on, st, low = True, i, 0
        elif on:
            if vote_keep[i] < CLOSE or not recent[i]:
                low += 1
                if low >= hang:                # sustained, so the utterance is over
                    on = False
                    end = i - low + 1
                    if keep(st, end):
                        out.append((st * HOP, end * HOP))
            else:
                low = 0
    if on and keep(st, len(vote)):
        out.append((st * HOP, len(vote) * HOP))

    def grow(a_t, b_t):
        """Extend the edges only while the audio is still audible."""
        i = int(b_t / HOP)
        lim = i + int(MAX_TAIL / HOP)
        while i < min(len(db), lim) and db[i] > gate:
            i += 1
        b_t = i * HOP + CUSHION
        j = int(a_t / HOP)
        floor_j = j - int(MAX_LEAD / HOP)
        while j > max(0, floor_j) and db[j - 1] > gate:
            j -= 1
        return max(0.0, j * HOP - CUSHION), b_t

    padded = []
    for a, b in out:
        a, b = grow(a, b)
        if padded and a <= padded[-1][1]:
            padded[-1] = (padded[-1][0], max(b, padded[-1][1]))
        else:
            padded.append((a, b))
    return padded


if __name__ == "__main__":
    import glob
    clips = [int(c) for c in sys.argv[1:]] or sorted(
        int(os.path.basename(f)[:-4]) for f in glob.glob(f"{WORK}/wav/*.wav")
        if os.path.basename(f)[:-4].isdigit())
    out = {}
    for c in clips:
        iv = speech_intervals(c)
        out[str(c)] = iv
        print(f"  clip {c:>2}: {len(iv):>3} utterances, "
              f"{sum(b - a for a, b in iv):6.1f}s of speech")
    json.dump(out, open(f"{WORK}/vad.json", "w"), indent=1)
    print(f"\nwrote {WORK}/vad.json")
