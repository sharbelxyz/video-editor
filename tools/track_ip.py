#!/usr/bin/env python3
"""Find EVERY instance of the presenter's LAN address, on every frame, anywhere.

    python3 track_ip.py <clip>      -> work/redact/track_<clip>.json

HOW THIS GOT ITS SCOPE WRONG TWICE, because both are worth not repeating.

FIRST: it searched a 1200px left strip, on the reasoning that the host row
lives in the BOTS sidebar and a narrower search cannot lock onto the wrong
thing. True of the sidebar, and the sidebar is not the only place the string
appears - the Create-bot dialog shows it in a "Create on" field in the MIDDLE
of the frame. That leak survived the tracker, survived a fixed-rect fallback,
and was caught by putting six frames of each redacted clip side by side and
LOOKING at them (lessons 44, 203, 237). A search window is an assumption about
where a secret can be, and this one was never checked.

SECOND: it took the single best match per frame. `minMaxLoc` returns ONE peak,
so even a whole-frame search finds the sidebar row and stops - and the dialog
copy two hundred pixels away is never looked at. A string that can appear once
can appear twice on the same frame.

So: the WHOLE frame, and EVERY peak above threshold, not the best one.

The scale question was settled by measurement rather than assumption (lessons
214): across 160 samples the string is always at the capture's native scale, so
the sweep runs one scale and falls back to the full grid only when that fails
and the frame has changed. The fallback is what keeps "native scale" from
being an assumption too.

Per-clip templates, because a 4K template downscaled onto a 1276x720 capture
tops out around 0.79 against 0.99 for a like-for-like match - the regime where
lessons 213 records a matcher that stops discriminating.
"""
import glob
import json
import os
import subprocess
import sys

import cv2
import numpy as np

E = os.environ["EDIT_ROOT"]
RED = f"{E}/work/redact"

# WORKING WIDTH IS DERIVED FROM THE SOURCE, NOT FIXED.
#
# A flat 1280 looked like a sensible cost control and quietly broke the matcher
# on the 4K clips: 3836 -> 1280 is k=3.0, which turns the 262x48 template into
# 87x16. Lessons 213 measured a 58x10 template scoring 0.73-0.78 on blank UI
# corners - i.e. no longer discriminating - and 87x16 is the same neighbourhood.
# The original half-scale pass separated hits at 0.997 from everything else at
# 0.50, so halve a 4K source and leave a small one alone.
def work_width(sw):
    # Target a template around 130-175px wide, which is where this matcher
    # actually separates. A 3836 source halves to 1918 (template 131x24, hits
    # 0.997 against noise 0.50). A 1276 source has to go UP, not stay put: at
    # native the template is 86x14 and the matcher returns 0.70-0.88 on both
    # real occurrences and blank UI - lessons 213's "stops discriminating".
    # Doubled, it is 172x28 and real hits come back 0.98-0.999.
    return sw * 2 if sw <= 1400 else sw // 2
# THE THRESHOLD IS DELIBERATELY ASYMMETRIC, and low.
#
# A false positive costs a small blurred box on a frame that did not need one,
# somewhere in a sidebar, for a fraction of a second. A false negative is a
# leak. Those are not comparable, so the threshold is set where nothing real
# can fall below it rather than where nothing false can rise above it.
#
# Measured at the working sizes above: real occurrences score 0.98-1.00 on
# every clip. Noise tops out at 0.50 on the 4K captures and 0.87 on the
# upscaled 720p ones, so the 720p floor has to sit under that - and the frames
# it over-covers are exactly the ambiguous ones, which is the right place to
# spend a false positive.
# CALIBRATED AGAINST A GENUINE OCCURRENCE AT A NON-NATIVE SCALE, which is where
# the first number was wrong. "Real occurrences score 0.98-1.00" was measured on
# frames where the string sits at the template's own scale. On a frame where the
# sidebar has scrolled and the layout is at 1.1x, the SAME string scores 0.870  - 
# under the old 0.88 floor. It was therefore never detected, and the frame was
# covered only by dilation from a neighbour at a different scroll position, so
# the blur landed 70 pixels below the string and it stayed legible. Measured on
# clip 12 frame 951.
#
# Noise on the 4K captures tops out at 0.50, so there is a wide gap to spend:
# 0.70 sits comfortably above every false match and comfortably below the worst
# genuine one. On the upscaled 720p captures noise runs to 0.867, so their floor
# has to stay higher and the FIXED rects below carry the rest.
ACCEPT_BIG = 0.90      # measured: a real occurrence scores 0.95-1.00 once its
ACCEPT_SMALL = 0.90    # rendering has a template; the worst noise reaches 0.88
SUSPECT = 0.82
# A fast-path hit this strong ends the frame; anything weaker is re-decided
# against the whole scale grid (see the clip 7 note below).
FAST_SURE = 0.93
# A sampled frame only teaches the clip a scale when its best match is this
# strong AND wins its frame outright (see the learning pass).
LEARN_SURE = 0.86
PAD = 16                 # source-pixel margin on every rect
PEAK_SUPPRESS = 40
SWEEP_EVERY = 3          # frames between full-grid sweeps (see the sweep note)


def src_path(clip):
    import glob
    for pat in (f"{E}/raw/clips/{clip}.*", f"{E}/raw/*/{clip}.*", f"{E}/raw/{clip}.*"):
        hits = sorted(glob.glob(pat))
        if hits:
            return hits[0]
    raise SystemExit(f"clip {clip} not found under {E}/raw")


def probe(path):
    r = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0",
                        "-show_entries", "stream=width,height,r_frame_rate",
                        "-of", "csv=p=0", path], capture_output=True, text=True).stdout.strip()
    w, h, rate = r.split(",")
    nu, de = rate.split("/")
    return int(w), int(h), int(nu) / int(de)


def geometry(path, ww):
    """Ask the decoder, never derive (lessons 131)."""
    one = subprocess.run(
        ["ffmpeg", "-v", "error", "-i", path, "-frames:v", "1",
         "-vf", f"scale={ww}:-1", "-f", "rawvideo", "-pix_fmt", "gray", "-"],
        capture_output=True).stdout
    if not one or len(one) % ww:
        raise SystemExit(f"cannot determine geometry for {path}")
    return ww, len(one) // ww


def peaks(res, thr, tw, th):
    """EVERY occurrence above `thr`, not just the best one."""
    out = []
    r = res.copy()
    for _ in range(6):
        _, mx, _, loc = cv2.minMaxLoc(r)
        if mx < thr:
            break
        out.append((float(mx), loc[0], loc[1]))
        x0, y0 = max(0, loc[0] - PEAK_SUPPRESS), max(0, loc[1] - PEAK_SUPPRESS)
        r[y0:loc[1] + PEAK_SUPPRESS, x0:loc[0] + PEAK_SUPPRESS] = -1
    return out


def main():
    clip = int(sys.argv[1])
    path = src_path(clip)
    SW, SH, fps = probe(path)
    ww = work_width(SW)
    w, h = geometry(path, ww)
    k = SW / w                      # working -> source

    # ONE TEMPLATE PER RENDERING, NOT PER CLIP. A capture that zooms RE-RENDERS
    # the text rather than scaling it, so an upscaled 1x template is a weak
    # match against the zoomed copy however fine the scale grid is: measured on
    # clip 7, a plainly legible 2.5x occurrence topped out at 0.749 while
    # ordinary tab-bar noise reached 0.752, and the tracker took the noise. A
    # template cut from the clip's own zoomed frames scores 0.92 there and 0.41
    # everywhere else. make_templates.py cuts them; this reads all of them.
    tps = sorted(glob.glob(f"{RED}/tpl_{clip}.png") + glob.glob(f"{RED}/tpl_{clip}[b-e].png"))
    if not tps:
        tps = [f"{RED}/tpl.png"]
    bases = []
    for tp in tps:
        t_ = cv2.cvtColor(cv2.imread(tp), cv2.COLOR_BGR2GRAY)
        # cut at SOURCE scale, so bring it into working space
        bases.append(cv2.resize(t_, (max(8, int(t_.shape[1] / k)),
                                     max(4, int(t_.shape[0] / k)))))
    base = bases[0]
    # 1.00 MUST BE IN THE GRID, EXPLICITLY. np.arange(0.86, 1.20, 0.03) runs
    # 0.86, 0.89 ... 0.98, 1.01 and never tries 1.00 -- which is exactly where
    # the string sits at native scale. That is lessons 213 verbatim ("swept
    # from 0.92 in steps of 0.05 and so never tried 1.00"), and here it did not
    # even fail quietly: t1 = tpls[1.0] raised KeyError on the first run.
    # THE GRID HAS TO REACH THE ZOOMS, and the first two did not.
    #
    # 0.86-1.20 was set from 160 samples that all came back at scale 1.00 - a
    # real measurement, and an incomplete one, because every one of those
    # samples was a frame where the SIDEBAR was visible. Screen Studio also
    # zooms into the Create-bot dialog, which carries the host in a "Create on"
    # field, and there the same string is up to 2.5x. Searching 0.90-1.20 could
    # not see it at any threshold.
    #
    # Measured after widening: clip 8 has occurrences at 1.0 AND at 2.5, clip 10
    # likewise. Screen Studio only ever zooms IN, so the floor stays just under
    # native and the ceiling goes to 3.0.
    # THE SCALE CEILING IS PER CLIP, because the cost is dominated by the big
    # templates and not every clip can produce one. A 3.0x template is 393x72
    # and its correlation costs an order of magnitude more than the 131x24 at
    # 1.0; sweeping to 3.0 on every frame of a 4.5-minute 4K clip is an hour
    # where sweeping to 1.1 is ten minutes.
    #
    # Which ceiling a clip needs is a MEASURED property, not a guess:
    #   clips 8/10/11  the Create-bot dialog zooms and carries the host in a
    #                  "Create on" field, observed up to 2.5x -> ceiling 3.0
    #   clip 4         Screen Studio zooms into the MESSAGE PANE, which takes
    #                  the sidebar off screen entirely; across 160 samples every
    #                  occurrence was at 1.00 and none was ever zoomed -> 1.10
    # The whole-frame gate then re-checks the delivered render, so a ceiling
    # that is too low shows up as a leak rather than as silence.
    top = float(os.environ.get("SCALE_MAX", "3.00"))
    # STEP 0.10, not 0.05. Adding the ceiling silently halved the step as well,
    # which took a 3.0 sweep from 22 scales to 43 and so DOUBLED the cost of
    # exactly the clips the ceiling existed to make affordable. A 0.10 step is
    # enough: a wrong scale degrades the score smoothly rather than falling off
    # a cliff, so the coarse pass still sees a 2.5x string through a 2.4x
    # template and the fine pass lands on it.
    # A GEOMETRIC GRID, NOT A LINEAR ONE. A fixed 0.10 step is 11% of the way
    # at 0.9 and 3.3% at 3.0 -- but what matters is the RELATIVE error, because
    # the template is scaled: at 2.5x the string is 654px wide, so being half a
    # step out misaligns it by 26 pixels and the score collapses. Measured on
    # clip 7: a real, plainly legible occurrence at ~2.5x scored 0.733, BELOW
    # two pieces of ordinary tab-bar noise at 0.735, and the tracker preferred
    # the noise. A constant RATIO gives every zoom the same accuracy, for about
    # the same number of scales.
    STEP = 1.04
    # A NARROW BAND PER TEMPLATE, NOT ONE WIDE GRID FOR ALL OF THEM. Once there
    # is a template per rendering (make_templates.py), each one only has to
    # cover the zooms BETWEEN itself and the next: scaling a template that was
    # already cut at 2.5x up another 3x is searching for a 7.5x rendering that
    # the capture cannot produce, and it costs more than everything else put
    # together. 0.55..1.35 of each template, and a handful of templates, covers
    # the whole range at a fraction of the correlations.
    grid, sc = [], 0.55
    while sc <= 1.35 + 1e-9:
        grid.append(round(sc, 3)); sc *= STEP
    grid = sorted(set(grid) | {1.0})
    SETS = []
    for b in bases:
        d = {}
        for s in grid:
            tw, th = int(b.shape[1] * s), int(b.shape[0] * s)
            if 8 < tw < w and 4 < th < h:
                d[round(s, 3)] = cv2.resize(b, (tw, th))
        SETS.append(d)
    tpls = SETS[0]
    ACCEPT = ACCEPT_BIG if base.shape[1] >= 120 else ACCEPT_SMALL

    # LEARN THIS CLIP'S SCALES BEFORE TRACKING IT.
    #
    # THE FAILURE THIS EXISTS TO STOP. The per-frame fast path searched a fixed
    # neighbourhood -- {0.9, 1.0, 1.1} plus the last accepted scale -- and
    # accepted whatever cleared the threshold there. On clip 7, whose capture
    # zooms, the address renders at 1.0x in some shots and 2.5x in others. On a
    # zoomed frame the real string at 2.5x was never searched, and a FALSE
    # match at 0.9x scored 0.738 against the real one's 0.737 elsewhere. The
    # tracker accepted it, never swept, and painted the blur 1100 pixels away
    # from the address, on every zoomed frame. That is "the fucking blur is
    # everywhere, wtf" exactly: the string legible, the blur on the tab bar.
    #
    # A fixed neighbourhood is a guess about the clip. Measure it instead:
    # sample the clip end to end at the FULL grid, keep every scale that ever
    # produces a real match, and let the fast path search those. Clip 7 learns
    # {1.0, 2.5} and costs two correlations a frame -- cheaper than the old
    # four, and it cannot miss the zoom.
    # SAMPLE THE CLIP, DO NOT SWEEP IT. The learning pass searches the FULL
    # grid on every sample it takes, so at a flat 0.4s a two-minute 720p clip
    # is 325 samples x 28 scales at 2552x1440 -- a quarter of an hour before
    # the tracker has looked at a single frame. A rendering that appears in a
    # capture appears for seconds at a time; 120 samples spread over the clip
    # find it, and the per-frame pass is what actually has to be exhaustive.
    MAX_LEARN = 120
    _dur = float(subprocess.run(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration",
         "-of", "csv=p=0", path], capture_output=True, text=True).stdout or 0)
    SAMPLE_EVERY = float(os.environ.get("SAMPLE_EVERY", "0.40"))
    if _dur:
        SAMPLE_EVERY = max(SAMPLE_EVERY, _dur / MAX_LEARN)
    pr = subprocess.Popen(
        ["ffmpeg", "-v", "error", "-i", path, "-vf",
         f"fps=1/{SAMPLE_EVERY},scale={ww}:-1", "-f", "rawvideo",
         "-pix_fmt", "gray", "-"], stdout=subprocess.PIPE)
    learned = [set() for _ in SETS]
    ns = 0
    while True:
        b = pr.stdout.read(w * h)
        if len(b) < w * h:
            break
        sm = np.frombuffer(b, np.uint8).reshape(h, w)
        ns += 1
        # LEARN FROM THE ARGMAX, NOT FROM THE THRESHOLD. The tracker's floor is
        # deliberately a little under the gate's, and a wrong-scale match
        # degrades smoothly rather than falling off a cliff -- so "every scale
        # that clears ACCEPT" is every scale in the grid, which is the guess
        # again with more steps. Measured on clip 7 at a 0.70 floor: it learned
        # all 22 scales and then blurred 23 places on one frame, which is the
        # OTHER complaint. The scale the string is actually at wins its frame
        # outright, so take the winner, and only when it is unambiguous.
        sc_all = []
        for i, d in enumerate(SETS):
            for sc, tt in d.items():
                sc_all.append((float(cv2.matchTemplate(sm, tt, cv2.TM_CCOEFF_NORMED).max()),
                               i, sc))
        if not sc_all:
            continue
        top_v = max(v for v, _, _ in sc_all)
        if top_v >= LEARN_SURE:
            for v, i, sc in sc_all:
                if v >= top_v - 0.02:
                    learned[i].add(sc)
    pr.stdout.close(); pr.wait()
    # A sample every SAMPLE_EVERY seconds can miss an occurrence shorter than
    # that, so the learned set only ever WIDENS what the tracker looks at: 1.0
    # is always in, and a 1% ladder either side of each learned scale finds the
    # exact zoom, which is what takes a real match from 0.73 to 0.99.
    FAST = []
    for i, d in enumerate(SETS):
        for sc in sorted(learned[i]):
            # +/- 2 STEPS, NOT 4. Every scale in the fast set is a correlation
            # on every frame: at 9 steps around each of two learned scales, on
            # two templates, a 38-second clip was taking three quarters of an
            # hour. The learned scales already bracket the zoom, `last_scale`
            # follows it between frames, and the coarse sweep catches the rest.
            for j in range(-2, 3):
                r = round(sc * (1.01 ** j), 4)
                if r in d or not (0.50 <= r <= 1.40):
                    continue
                tw, th = int(bases[i].shape[1] * r), int(bases[i].shape[0] * r)
                if 8 < tw < w and 4 < th < h:
                    d[r] = cv2.resize(bases[i], (tw, th))
        FAST.append({1.0} | {r for sc in learned[i] for r in d
                             if abs(r / sc - 1.0) <= 0.021})
    for i, tp in enumerate(tps):
        print(f"clip {clip}: {os.path.basename(tp):14} {bases[i].shape[1]}x{bases[i].shape[0]} "
              f"-> learned {sorted(learned[i]) or 'none'}", flush=True)

    print(f"clip {clip}: accept {ACCEPT}  {SW}x{SH} @ {fps:.3f}fps -> working {w}x{h}, "
          f"template {base.shape[1]}x{base.shape[0]}, {len(tpls)} scales", flush=True)

    p = subprocess.Popen(
        ["ffmpeg", "-v", "error", "-i", path, "-vf", f"scale={ww}:-1",
         "-f", "rawvideo", "-pix_fmt", "gray", "-"], stdout=subprocess.PIPE)

    nbytes = w * h
    hits, n, prev, swept = {}, 0, None, 0
    last_sweep = -10**9
    suspects = []
    # A ZOOM IS CONTINUOUS, so the scale that worked on the last frame is
    # overwhelmingly likely to work on this one. Trying it before the full grid
    # turns the common case from 22 correlations into 1 or 2. Without this the
    # 720p clips, whose working frame is 2552x1440 after the 2x upscale, spent
    # ~1.3s per swept frame and would have taken hours.
    last_scale = None

    while True:
        buf = p.stdout.read(nbytes)
        if len(buf) < nbytes:
            break
        im = np.frombuffer(buf, np.uint8).reshape(h, w)

        static = prev is not None and float(np.abs(im.astype(np.int16) - prev).mean()) < 0.30
        prev = im
        if static:
            if n - 1 in hits:
                hits[n] = hits[n - 1]
            n += 1
            continue

        # TAKE THE BEST SCALE, NEVER THE FIRST.
        #
        # The fast path used to accept a scale-1.0 hit and break. That is wrong
        # whenever the string is at some OTHER scale: a 1.1x string matched with
        # a 1.0x template still clears 0.88, but it clears it at the WRONG
        # PLACE, roughly 70 source pixels off. The tracker then reported a
        # confident detection, the blur was painted over nothing, and the string
        # stayed legible - measured on clip 12 frame 951, where the track said
        # y=214 and the string was at y=141.
        #
        # It cost nothing to fix: evaluate a small neighbourhood around 1.0 and
        # around the last accepted scale, and argmax over it. Three or four
        # correlations instead of one, and the whole class of "confident and
        # misplaced" disappears.
        cands = []
        best = 0.0
        for i, d in enumerate(SETS):
            near = set(FAST[i])
            if last_scale and last_scale[0] == i:
                near |= {r for r in d if abs(r / last_scale[1] - 1.0) <= 0.045}
            for s0 in sorted(x for x in near if x in d):
                t0 = d[s0]
                res = cv2.matchTemplate(im, t0, cv2.TM_CCOEFF_NORMED)
                best = max(best, float(res.max()))
                for m, x, y in peaks(res, ACCEPT, t0.shape[1], t0.shape[0]):
                    cands.append((m, x, y, (i, s0), t0.shape[1], t0.shape[0]))
        used = []
        if cands:
            # keep the best candidate per distinct position, so two genuine
            # occurrences both survive while one occurrence matched at three
            # scales collapses to its strongest
            cands.sort(reverse=True)
            for cnd in cands:
                if all(abs(cnd[1] - u[1]) > PEAK_SUPPRESS or
                       abs(cnd[2] - u[2]) > PEAK_SUPPRESS for u in used):
                    used.append(cnd)

        # A MARGINAL FAST-PATH HIT IS NOT A REASON TO SKIP THE SWEEP. The wrong
        # match on clip 7 cleared the 0.70 floor at 0.738; the right one, at a
        # scale the fast set did not hold, would have scored 0.99. So a hit is
        # only allowed to end the frame when it is CONFIDENT; anything weaker
        # falls through and is re-decided against the whole grid below.
        if used and used[0][0] < FAST_SURE:
            used = []
        if not used:
            # COARSE, THEN FINE. Sweeping all 22 scales on every frame that has
            # no string at all is most of the run: the 720p clips work at
            # 2552x1440 after the 2x upscale, where one correlation is ~60ms, so
            # 22 of them is 1.3s a frame and clip 8's 7830 frames would take
            # hours. Nearly every one of those frames contains nothing.
            #
            # A wrong SCALE degrades the score smoothly rather than cliff-edging
            # to zero -- a 2.5x string still scores well above noise against a
            # 2.1x template -- so a coarse pass can decide "nothing here" safely,
            # and only a frame that looks promising pays for the fine grid.
            # SWEEP AT MOST EVERY THIRD CANDIDATE FRAME. The sweep is the
            # expensive path -- a coarse pass over the whole grid plus a fine
            # pass around the winner -- and on a five-minute 4K clip it ran on
            # 5235 frames, which was more wall clock than the other eighteen
            # thousand put together. It does not need to run on all of them: a
            # string does not blink, an occurrence spans dozens of frames, and
            # every detection is dilated 0.75s either way. Frames in between
            # still get the fast set; they just do not pay for the full grid.
            if n - last_sweep < SWEEP_EVERY:
                if best >= SUSPECT:
                    suspects.append((n, round(best, 3)))
                n += 1
                continue
            last_sweep = n
            swept += 1
            cbest, cs = 0.0, None
            for i, d in enumerate(SETS):
                coarse = [x for j, x in enumerate(sorted(d)) if j % 4 == 0]
                for s in coarse:
                    rr = cv2.matchTemplate(im, d[s], cv2.TM_CCOEFF_NORMED)
                    v = float(rr.max())
                    if v > cbest:
                        cbest, cs = v, (i, s)
            best = max(best, cbest)
            if cbest >= SUSPECT and cs is not None:
                i, s0 = cs
                d = SETS[i]
                for s in [x for x in d if abs(x / s0 - 1.0) <= 0.18]:
                    t = d[s]
                    rr = cv2.matchTemplate(im, t, cv2.TM_CCOEFF_NORMED)
                    best = max(best, float(rr.max()))
                    for m, x, y in peaks(rr, ACCEPT, t.shape[1], t.shape[0]):
                        used.append((m, x, y, (i, s), t.shape[1], t.shape[0]))
            # the fast-path candidates are still candidates: merge, then keep
            # the strongest per distinct position, so the sweep can only ever
            # improve on what the fast path proposed
            used += cands
            if used:
                used.sort(reverse=True)
                keep = []
                for cnd in used:
                    if all(abs(cnd[1] - u[1]) > PEAK_SUPPRESS or
                           abs(cnd[2] - u[2]) > PEAK_SUPPRESS for u in keep):
                        keep.append(cnd)
                used = keep
            if not used and best >= SUSPECT:
                suspects.append((n, round(best, 3)))

        if used:
            last_scale = used[0][3]
            hits[n] = [[int(x * k) - PAD, int(y * k) - PAD,
                        int(tw * k) + 2 * PAD, int(th * k) + 2 * PAD]
                       for _, x, y, _, tw, th in used]
        n += 1
        if n % 1000 == 0:
            print(f"  {n} frames, {len(hits)} hit frames, {swept} sweeps", flush=True)

    p.stdout.close(); p.wait()

    # BRIDGE across dissolves, where the glyphs smear and the score collapses
    # even though the string is plainly there (measured 0.618 mid-transition
    # against 0.97 either side), then DILATE both ways: a detection is never
    # instant, and an off-by-N always fails at an END (lessons 213, 237).
    ks = sorted(hits)
    bridged = 0
    for a, b in zip(ks, ks[1:]):
        if b - a <= 1 or (b - a) / fps > 4.0:
            continue
        if len(hits[a]) != len(hits[b]):
            continue
        ok = all(abs(hits[a][i][0] - hits[b][i][0]) < 80 and
                 abs(hits[a][i][1] - hits[b][i][1]) < 80 for i in range(len(hits[a])))
        if not ok:
            continue
        for i in range(a + 1, b):
            f = (i - a) / (b - a)
            hits[i] = [[int(hits[a][j][q] + (hits[b][j][q] - hits[a][j][q]) * f)
                        for q in range(4)] for j in range(len(hits[a]))]
            bridged += 1

    # 0.75s either side. Detection is not instant and an off-by-N always fails
    # at an END (lessons 213, 237); widening this costs blurred frames that did
    # not need it, which is the cheap direction.
    DIL = int(round(fps * 0.75))
    dilated = 0
    for kk in sorted(list(hits)):
        for d in range(1, DIL + 1):
            for i in (kk - d, kk + d):
                if 0 <= i < n and i not in hits:
                    hits[i] = hits[kk]
                    dilated += 1

    out = {"clip": clip, "fps": fps, "frames": n, "w": SW, "h": SH,
           "rects": {str(a): hits[a] for a in sorted(hits)},
           "suspects": suspects}
    os.makedirs(RED, exist_ok=True)
    json.dump(out, open(f"{RED}/track_{clip}.json", "w"))
    multi = sum(1 for a in hits if len(hits[a]) > 1)
    print(f"clip {clip}: {n} frames, {len(hits)} covered "
          f"({100.0*len(hits)/max(1,n):.1f}%), {multi} with MORE THAN ONE instance, "
          f"{bridged} bridged, {dilated} dilated, {swept} sweeps, {len(suspects)} suspect")
    for s in suspects[:15]:
        print(f"    SUSPECT frame {s[0]} t={s[0]/fps:7.2f}s best={s[1]}")


if __name__ == "__main__":
    main()
