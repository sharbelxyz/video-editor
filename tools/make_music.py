#!/usr/bin/env python3
"""
Original intro bed for the Mission Control video.
Minimal, cinematic, tech-premium. Written from scratch with numpy so it is
100 percent copyright clean: no samples, no libraries of licensed audio.

Structure (100 BPM, bar = 2.4s):
  bar 1-2   pad fades in, sub enters
  bar 3-4   heartbeat pulse enters, arp starts
  bar 5-6   full bed, arp doubles
  bar 7-8   riser into a soft impact, tail out
"""
import numpy as np
import wave, struct, sys, os

SR = 48000
BPM = 100.0
BEAT = 60.0 / BPM          # 0.6 s
BAR = BEAT * 4             # 2.4 s
BARS = 8
TAIL = 4.0
DUR = BAR * BARS + TAIL
N = int(DUR * SR)
t = np.arange(N) / SR

rng = np.random.default_rng(7)


def note(name):
    """Note name to frequency, e.g. A2, C#4."""
    semis = {"C": 0, "D": 2, "E": 4, "F": 5, "G": 7, "A": 9, "B": 11}
    p = semis[name[0]]
    i = 1
    if len(name) > 1 and name[1] in "#b":
        p += 1 if name[1] == "#" else -1
        i = 2
    octv = int(name[i:])
    midi = 12 * (octv + 1) + p
    return 440.0 * 2 ** ((midi - 69) / 12.0)


def place(buf, sig, start_s, gain=1.0):
    s = int(start_s * SR)
    e = min(s + len(sig), len(buf))
    if s >= len(buf) or e <= s:
        return
    buf[s:e] += sig[: e - s] * gain


def adsr(n, a, d, s_lvl, r):
    """Simple ADSR over n samples, times in seconds."""
    a_n, d_n, r_n = int(a * SR), int(d * SR), int(r * SR)
    s_n = max(0, n - a_n - d_n - r_n)
    env = np.concatenate([
        np.linspace(0, 1, a_n, endpoint=False) ** 1.6,
        np.linspace(1, s_lvl, d_n, endpoint=False),
        np.full(s_n, s_lvl),
        np.linspace(s_lvl, 0, r_n) ** 1.4,
    ])
    return env[:n] if len(env) >= n else np.pad(env, (0, n - len(env)))


def onepole_lp(x, cutoff_hz):
    """Time varying one pole lowpass. cutoff_hz may be scalar or array."""
    c = np.atleast_1d(cutoff_hz)
    if len(c) == 1:
        c = np.full(len(x), c[0])
    alpha = 1.0 - np.exp(-2.0 * np.pi * c / SR)
    y = np.empty_like(x)
    acc = 0.0
    for i in range(len(x)):
        acc += alpha[i] * (x[i] - acc)
        y[i] = acc
    return y


def saw(freq, n, phase=0.0):
    ph = (np.arange(n) * freq / SR + phase) % 1.0
    return 2.0 * ph - 1.0


def pad_voice(freq, dur_s, detune=0.006, cut_start=420, cut_end=2100):
    n = int(dur_s * SR)
    v = np.zeros(n)
    for k, d in enumerate((-detune, 0.0, detune)):
        v += saw(freq * (1 + d), n, phase=rng.random())
    v /= 3.0
    v += 0.5 * np.sin(2 * np.pi * freq * 0.5 * np.arange(n) / SR)  # sub octave body
    sweep = np.linspace(cut_start, cut_end, n) * np.linspace(1.0, 0.75, n)
    v = onepole_lp(v, sweep)
    return v * adsr(n, 0.9, 0.5, 0.72, dur_s * 0.45)


def pluck(freq, dur_s=1.1):
    """Bell-ish FM pluck, the 'signal' motif."""
    n = int(dur_s * SR)
    tt = np.arange(n) / SR
    env = np.exp(-tt * 5.5)
    mod = np.sin(2 * np.pi * freq * 2.0 * tt) * np.exp(-tt * 11.0) * 2.4
    v = np.sin(2 * np.pi * freq * tt + mod) * env
    v += 0.28 * np.sin(2 * np.pi * freq * 2.01 * tt) * np.exp(-tt * 9.0)
    return v


def thump(f0=58.0, dur_s=0.7):
    """Soft heartbeat pulse, felt not heard."""
    n = int(dur_s * SR)
    tt = np.arange(n) / SR
    f = f0 * np.exp(-tt * 9.0) + 34.0
    ph = 2 * np.pi * np.cumsum(f) / SR
    body = np.sin(ph) * np.exp(-tt * 6.0)
    click = rng.normal(0, 1, n) * np.exp(-tt * 260.0) * 0.06
    return body * 0.9 + click


def riser(dur_s=2.4):
    n = int(dur_s * SR)
    tt = np.arange(n) / SR
    noise = rng.normal(0, 1, n)
    cut = 260 * (1 + 26 * (tt / dur_s) ** 2.6)
    v = onepole_lp(noise, cut)
    v -= onepole_lp(v, 180)                       # crude bandpass, drop the mud
    return v * (tt / dur_s) ** 2.2 * 0.9


def impact(dur_s=2.6):
    n = int(dur_s * SR)
    tt = np.arange(n) / SR
    sub = np.sin(2 * np.pi * (44 * np.exp(-tt * 3.0) + 30) * tt) * np.exp(-tt * 2.2)
    air = onepole_lp(rng.normal(0, 1, n), 1400) * np.exp(-tt * 5.0) * 0.22
    return sub * 0.85 + air


# ---------------------------------------------------------------- arrangement
# Am9 -> Fmaj7 -> Cmaj9 -> Gsus2, two cycles. Warm, unresolved, forward leaning.
CHORDS = [
    ("A2", ["A3", "C4", "E4", "B4"]),
    ("F2", ["F3", "A3", "C4", "G4"]),
    ("C2", ["C3", "E3", "G3", "D4"]),
    ("G2", ["G2", "B3", "D4", "A4"]),
]

pad = np.zeros(N)
sub = np.zeros(N)
arp = np.zeros(N)
pulse = np.zeros(N)
fx = np.zeros(N)

for bar in range(BARS):
    start = bar * BAR
    root, tones = CHORDS[bar % 4]
    ring = BAR * 1.9

    # pad swells, brighter as the arrangement opens up
    open_amt = min(1.0, 0.45 + bar * 0.11)
    for tone in tones:
        place(pad, pad_voice(note(tone), ring, cut_start=380 * open_amt,
                             cut_end=1500 + 900 * open_amt), start, 0.16)

    # sub bass, one per bar
    place(sub, pad_voice(note(root), BAR * 1.1, detune=0.0015,
                         cut_start=140, cut_end=320), start, 0.30)

    # heartbeat from bar 3
    if bar >= 2:
        for b in (0, 2):
            place(pulse, thump(), start + b * BEAT, 0.34 if b == 0 else 0.22)

    # arp from bar 3, doubles from bar 5
    if bar >= 2:
        step = BEAT / 2 if bar >= 4 else BEAT
        seq = [tones[0], tones[2], tones[1], tones[3]]
        k = 0
        pos = 0.0
        while pos < BAR - 1e-6:
            f = note(seq[k % len(seq)])
            if k % 4 == 3:
                f *= 2.0
            place(arp, pluck(f), start + pos, 0.085 if bar >= 4 else 0.07)
            # a soft dotted echo, cheap depth
            place(arp, pluck(f, 0.8), start + pos + BEAT * 0.75, 0.030)
            pos += step
            k += 1

# riser through the last bar, impact on the final downbeat
place(fx, riser(BAR * 1.6), BAR * (BARS - 1.6), 0.11)
place(fx, impact(), BAR * BARS, 0.42)

# --------------------------------------------------------------------- mixdown
# sidechain: pad and sub breathe against the pulse
env = np.abs(pulse)
win = int(0.02 * SR)
env = np.convolve(env, np.ones(win) / win, mode="same")
if env.max() > 0:
    env /= env.max()
duck = 1.0 - 0.34 * env
pad *= duck
sub *= duck

mix = pad + sub + arp + pulse * 0.8 + fx

# gentle stereo: haas on the arp, pad widened by a short delay
d = int(0.011 * SR)
left = mix + np.roll(arp, d) * 0.35 + np.roll(pad, d // 2) * 0.18
right = mix + np.roll(arp, -d) * 0.35 + np.roll(pad, -d // 2) * 0.18

stereo = np.stack([left, right], axis=1)

# fade in and long fade out
fi = int(0.35 * SR)
fo = int(2.6 * SR)
stereo[:fi] *= np.linspace(0, 1, fi)[:, None] ** 1.5
stereo[-fo:] *= np.linspace(1, 0, fo)[:, None] ** 1.6

# soft clip, then leave headroom. Final loudness is set in ffmpeg.
stereo = np.tanh(stereo * 0.85)
peak = np.abs(stereo).max()
stereo = stereo / peak * 0.72

out = sys.argv[1] if len(sys.argv) > 1 else "intro_bed_dry.wav"
os.makedirs(os.path.dirname(out) or ".", exist_ok=True)
data = (stereo * 32767).astype(np.int16)
with wave.open(out, "w") as w:
    w.setnchannels(2)
    w.setsampwidth(2)
    w.setframerate(SR)
    w.writeframes(data.tobytes())

print(f"wrote {out}  {DUR:.1f}s  {BPM:.0f} BPM  Am9 Fmaj7 Cmaj9 Gsus2")
