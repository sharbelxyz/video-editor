#!/usr/bin/env python3
"""
Automated defect sweep over a finished master.

Catches the three classes of problem that kept reaching the viewer:

  duplicates  the same audio playing twice, found by correlating log energy
              envelopes of every window against every other. Raw waveform
              correlation is useless here because it needs sub-millisecond
              alignment; the envelope does not.
  gaps        stretches with no speech, which is dead air left in the cut.
  balance     one channel louder than the other, which is how the camera's
              right-only mic reached the master unnoticed.

Whisper is not trusted for any of this: it silently collapses repeated takes,
which is exactly why duplicates survived several rounds of review.
"""
import json, os, re, subprocess, sys, wave
import numpy as np

ROOT = os.environ.get("EDIT_ROOT") or sys.exit(
    "EDIT_ROOT not set. Refusing to guess: a silent default here operates on\n"
    "the WRONG PROJECT, and ~/video-edit/current has never existed.")
if not os.path.isdir(ROOT):
    raise SystemExit(f"EDIT_ROOT not set or missing: {ROOT}")
SLUG = os.path.basename(ROOT.rstrip("/"))
MASTER = sys.argv[1] if len(sys.argv) > 1 else f"{ROOT}/out/{SLUG}_4K.mp4"
TMP = os.environ.get("CLAUDE_JOB_DIR", "/tmp") + "/tmp"

WIN = 3.0          # seconds per comparison window
STEP = 0.25        # window hop
HOP = 160          # 10 ms envelope frames at 16 kHz
DUP_CORR = 0.78    # candidate threshold before lag refinement
MAX_REFINE = 400   # only the strongest candidates get the expensive pass
DUP_FINAL = 0.86   # refined correlation that counts as the same audio
MIN_SEP = 3.0      # ignore matches closer together than this


def at(t):
    m, s = divmod(t, 60)
    return f"{int(m)}:{s:05.2f}"


def audio(path):
    os.makedirs(TMP, exist_ok=True)
    w = f"{TMP}/verify.wav"
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", path, "-vn",
                    "-ac", "1", "-ar", "16000", w], check=True)
    f = wave.open(w)
    x = np.frombuffer(f.readframes(f.getnframes()), dtype=np.int16).astype(np.float32)
    return x, f.getframerate()


def envelope(x):
    n = len(x) // HOP * HOP
    e = np.sqrt((x[:n].reshape(-1, HOP) ** 2).mean(axis=1) + 1e-9)
    return np.log(e + 1e-6)


def duplicates(env, fps=100, quiet_spans=()):
    w = int(WIN * fps)
    step = int(STEP * fps)
    starts = np.arange(0, len(env) - w, step)
    M = np.stack([env[s:s + w] for s in starts])
    M = (M - M.mean(axis=1, keepdims=True)) / (M.std(axis=1, keepdims=True) + 1e-9)
    # drop near-silent windows, they correlate with each other meaninglessly
    floor = np.percentile(env, 40)
    loud = np.array([np.percentile(env[s:s + w], 30) for s in starts]) > floor
    # a window touching dead air is excluded outright: silence matches silence
    for qa, qb in quiet_spans:
        lo, hi = (qa - WIN) * fps, qb * fps
        loud &= ~((starts >= lo) & (starts <= hi))
    C = (M @ M.T) / w
    n = len(starts)
    mask = np.triu(np.ones((n, n), bool), k=int(MIN_SEP / STEP))
    mask &= loud[:, None] & loud[None, :]
    mask &= C >= DUP_CORR
    ii, jj = np.nonzero(mask)
    hits = [(float(C[i, j]), starts[i] / fps, starts[j] / fps) for i, j in zip(ii, jj)]
    # Refine each candidate with a lag search over a longer window. A fixed
    # window rarely lines up with a phrase, which is how a real duplicate can
    # score below threshold while merely similar cadence scores above it.
    def refine(a, b):
        L = int(4.5 * fps)
        best = -1.0
        for lag in range(-int(1.2 * fps), int(1.2 * fps) + 1, 2):
            ia, ib = int(a * fps), int(b * fps) + lag
            if ia < 0 or ib < 0 or ia + L > len(env) or ib + L > len(env):
                continue
            u, v = env[ia:ia + L], env[ib:ib + L]
            u = (u - u.mean()) / (u.std() + 1e-9)
            v = (v - v.mean()) / (v.std() + 1e-9)
            best = max(best, float(u @ v / L))
        return best

    hits.sort(reverse=True)
    hits = hits[:MAX_REFINE]
    out = []
    for c, a, b in hits:
        if any(abs(a - x) < WIN and abs(b - y) < WIN for _, x, y in out):
            continue
        r = refine(a, b)
        if r >= DUP_FINAL:
            out.append((r, a, b))
    out.sort(reverse=True)
    return out[:25]


def gaps(env, fps=100, thresh_pct=30, min_len=0.6):
    q = np.percentile(env, thresh_pct)
    quiet = env < q
    out, run = [], None
    for i, v in enumerate(quiet):
        if v and run is None:
            run = i
        elif not v and run is not None:
            if (i - run) / fps >= min_len:
                out.append((run / fps, i / fps))
            run = None
    return out


def balance(path):
    def mean_db(ch):
        r = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-i", path,
                            "-af", f"pan=mono|c0=c{ch},volumedetect", "-f", "null", "-"],
                           capture_output=True, text=True).stderr
        m = re.search(r"mean_volume: (-?[\d.]+)", r)
        return float(m.group(1)) if m else 0.0
    return mean_db(0), mean_db(1)


def main():
    print(f"verifying {os.path.basename(MASTER)}\n")
    x, sr = audio(MASTER)
    env = envelope(x)
    dur = len(x) / sr
    print(f"runtime {at(dur)}\n")

    L, R = balance(MASTER)
    ok = abs(L - R) < 1.0
    print(f"CHANNEL BALANCE   left {L:.1f} dB   right {R:.1f} dB   "
          f"{'centred' if ok else 'IMBALANCED'}")

    g_all = gaps(env)
    d = duplicates(env, quiet_spans=g_all)
    print(f"\nDUPLICATED AUDIO  {len(d)} confirmed pairs (refined corr >= {DUP_FINAL})")
    for c, a, b in d[:12]:
        print(f"  {at(a)}  and  {at(b)}   corr {c:.3f}")
    if not d:
        print("  none")

    g = [x for x in g_all if x[1] - x[0] >= 0.6]
    print(f"\nSILENT STRETCHES  {len(g)} over 0.6s")
    for a, b in g[:20]:
        print(f"  {at(a)} - {at(b)}   {b-a:.1f}s")
    if not g:
        print("  none")

    # transcript level checks: adjacent repeats and clipped word fragments
    tj = f"{ROOT}/work/v_audit.json"
    if os.path.exists(tj):
        ws = [(x["offsets"]["from"] / 1000, x["text"].strip())
              for x in json.load(open(tj))["transcription"] if x["text"].strip()]
        toks = [re.sub(r"[^a-z']", "", w.lower()) for _, w in ws]
        rep = []
        for n in (5, 4, 3):
            for i in range(len(toks) - 2 * n):
                a, b = toks[i:i + n], toks[i + n:i + 2 * n]
                if a == b and all(a) and ws[i + 2 * n - 1][0] - ws[i][0] < 15:
                    rep.append((ws[i][0], " ".join(a)))
            if rep:
                break
        print(f"\nADJACENT REPEATS  {len(rep)}")
        for t_, ph in rep[:10]:
            print(f"  {at(t_)}  \"{ph}\" twice")
        if not rep:
            print("  none")

        frag = [(ws[i][0], toks[i], toks[i + 1]) for i in range(len(toks) - 1)
                if 2 <= len(toks[i]) <= 4 and len(toks[i + 1]) > len(toks[i]) + 2
                and toks[i + 1].startswith(toks[i])]
        print(f"\nCLIPPED WORD FRAGMENTS  {len(frag)}")
        for t_, a, b in frag[:10]:
            print(f"  {at(t_)}  '{a}' then '{b}'")
        if not frag:
            print("  none")


if __name__ == "__main__":
    main()
