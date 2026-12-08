#!/usr/bin/env python3
"""
Check every graphic TEMPORALLY, in the rendered video.

Stills cannot catch the defect this exists for. A b-roll span is split across the
cut pieces underneath it, and if each piece plays its animation from frame zero
the scene restarts every few seconds. In a still it looks perfect. In motion it
reads as constant flickering and glitching.

Two passes:

1. STRUCTURAL - walk the piece table. For each "ANIM:" span, the pieces must be
   consecutive and each one's `vo` must equal the previous piece's `vo` plus its
   duration. Any reset to 0 mid-span is the restart bug.

2. PERCEPTUAL - sample the rendered video across every graphic span and look for
   the scene going BACKWARDS: a frame that differs sharply from the one before it
   while closely matching a frame from earlier in the same span. Forward motion
   never does that; a restart always does.

Usage: verify_graphics.py [video]     (default out/PREVIEW.mp4)
"""
import json, os, subprocess, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import piecedir                                                    # noqa: E402
import numpy as np

ROOT = os.environ.get("EDIT_ROOT") or sys.exit("EDIT_ROOT not set")
WORK = f"{ROOT}/work"
FPS = 50
SAMPLE = 6.0        # frames per second to sample inside a span
JUMP = 14.0         # mean abs diff (0-255) that counts as a hard visual jump
MATCH = 6.0         # ...and this close to an earlier frame means it went back


def structural():
    pieces = json.load(open(f"{WORK}/pieces.json"))
    t, spans, bad = 0.0, {}, []
    for p in pieces:
        d = (p["b"] - p["a"]) / (p.get("speed", 1.0) or 1.0)
        if p.get("vfile"):
            spans.setdefault(p["vfile"], []).append((t, d, p.get("vo", 0.0)))
        t += d
    print(f"structural: {len(spans)} animation spans across {len(pieces)} pieces")
    for vf, allsegs in sorted(spans.items()):
        name = os.path.basename(vf)
        allsegs.sort()
        have = subprocess.run(
            ["ffprobe", "-v", "error", "-show_entries", "format=duration",
             "-of", "csv=p=0", vf], capture_output=True, text=True).stdout.strip()

        # One FILE can appear as several separate SCENES: a hook montage teases
        # animations that play again in full later. Grouping every piece of a
        # file into one scene made the second appearance look like a restart,
        # and made the durations sum across appearances so a correctly sized
        # animation was reported as too short. Split on a timeline gap; each
        # contiguous run is its own scene and is checked on its own.
        runs, cur = [], []
        for seg in allsegs:
            if cur and seg[0] - (cur[-1][0] + cur[-1][1]) > 1.5 / FPS:
                runs.append(cur); cur = []
            cur.append(seg)
        if cur:
            runs.append(cur)

        for r, segs in enumerate(runs):
            tag = name if len(runs) == 1 else f"{name} [scene {r + 1}/{len(runs)}]"
            # Seed from the FIRST piece, not from 0: a b-roll span can legitimately
            # begin a few frames inside its first piece, so the scene starts a little
            # in. What must hold is that each later piece continues where the last
            # one stopped.
            expect = segs[0][2]
            for i, (t0, d, vo) in enumerate(segs):
                if abs(vo - expect) > 1.5 / FPS:
                    bad.append(f"  {tag} piece {i + 1}/{len(segs)} at "
                               f"{int(t0 // 60)}:{t0 % 60:05.2f} starts {vo:.2f}s into the "
                               f"scene, expected {expect:.2f}s"
                               + ("  <-- RESTARTS FROM THE TOP" if vo < 0.02 and i else ""))
                expect = vo + d
            # a scene must fit from ITS OWN start offset, not from zero
            need = segs[0][2] + sum(d for _, d, _ in segs)
            if have and float(have) + 1.5 / FPS < need:
                bad.append(f"  {tag} is {float(have):.2f}s but has to reach {need:.2f}s")
    for b in bad:
        print(b)
    print("  clean" if not bad else f"  {len(bad)} PROBLEMS")
    return not bad


def spans_to_check():
    """(label, t0, t1) for every graphic in the film."""
    out = []
    pieces = json.load(open(f"{WORK}/pieces.json"))
    t, cur = 0.0, None
    for p in pieces:
        d = (p["b"] - p["a"]) / (p.get("speed", 1.0) or 1.0)
        vf = p.get("vfile")
        if vf and cur and cur[0] == vf:
            cur = (vf, cur[1], t + d)
        elif vf:
            if cur:
                out.append((os.path.basename(cur[0]), cur[1], cur[2]))
            cur = (vf, t, t + d)
        elif cur:
            out.append((os.path.basename(cur[0]), cur[1], cur[2]))
            cur = None
        t += d
    if cur:
        out.append((os.path.basename(cur[0]), cur[1], cur[2]))
    # A video may place every graphic through broll.json and carry no
    # graphics.json at all - the Remotion slide path does exactly that. Missing
    # config must SKIP the extra spans, never crash the gate (lessons 100).
    pp = f"{WORK}/overlay_plan.json"
    gp = f"{ROOT}/graphics.json"
    if os.path.exists(pp):
        cards = json.load(open(gp)).get("cards", {}) if os.path.exists(gp) else {}
        for q in json.load(open(pp))["plan"]:
            dur = q.get("dur") or cards.get(q["name"], {}).get("dur", 4.0)
            out.append((q["name"], q["t"], q["t"] + dur))
    return sorted(out, key=lambda x: x[1])


def perceptual(video):
    ok = True
    print(f"\nperceptual: {video}")
    for label, t0, t1 in spans_to_check():
        n = max(3, int((t1 - t0) * SAMPLE))
        w = 160
        raw = subprocess.run(
            ["ffmpeg", "-v", "error", "-ss", f"{t0:.3f}", "-i", video,
             "-t", f"{t1 - t0:.3f}", "-vf", f"fps={SAMPLE},scale={w}:90,format=gray",
             "-f", "rawvideo", "-"], capture_output=True).stdout
        fr = np.frombuffer(raw, dtype=np.uint8)
        k = w * 90
        fr = fr[:len(fr) // k * k].reshape(-1, 90, w).astype(np.float32)
        if len(fr) < 3:
            continue
        diffs = np.abs(np.diff(fr, axis=0)).mean(axis=(1, 2))
        hits = []
        # Ignore the entrance and the exit. Every component eases in from
        # nothing and eases out to nothing, so its last frames necessarily
        # RESEMBLE its first frames - a fade-out matched a fade-in on the agenda
        # scene (distance 4.8, 0.12s before the end) and the gate called a
        # perfectly monotonic build a backwards scene. A real restart happens in
        # the BODY of a span, not in its designed transitions.
        head_n = int(0.30 * SAMPLE)
        tail_n = int(0.60 * SAMPLE)
        for i in np.nonzero(diffs > JUMP)[0]:
            j = i + 1
            if j < head_n or j >= len(fr) - tail_n:
                continue
            back = [np.abs(fr[j] - fr[e]).mean() for e in range(head_n, max(head_n, j - 2))]
            if back and min(back) < MATCH:
                hits.append((t0 + j / SAMPLE, float(min(back))))
        flag = "  <-- SCENE JUMPS BACKWARDS" if hits else ""
        print(f"  {label:<18} {int(t0//60)}:{t0%60:05.2f}-{int(t1//60)}:{t1%60:05.2f}  "
              f"peak jump {diffs.max():5.1f}{flag}")
        for at, d in hits[:4]:
            print(f"      at {int(at//60)}:{at%60:05.2f} it matches an earlier frame "
                  f"(distance {d:.1f})")
            ok = False
    return ok


# 4K y below which a talking-head frame holds no FACE.
#
# This was 1150, derived from wide shots. It is wrong for a close-up: measured
# on this shoot the camera pushes in until the chin sits at y~1574 and the
# collar at y~1670, so a graphic at 1150 lands across the mouth. The presenter
# reported it twice in one build ("it literally covers my face"). 1560 is just
# under the lowest chin measured across the footage; overlays are placed below
# it and bottom-anchored where they are tall. lessons.md 102.
SAFE_TOP = 1560

# Least amount a scene must change between frame 0 and a piece's `vo` for the
# restart test to mean anything. Measured: noise sits at 0.02-0.04, real offsets
# at 1.57 and up. See the comment at the test itself.
MIN_MOVE = 0.5


def rendered(video):
    """Does each rendered animation PIECE actually start where its vo says?

    The structural pass only proves the piece TABLE is right. It says nothing
    about what the cutter did with it, so a renderer that ignores `vo` sails
    through while every animation restarts on screen. This compares the piece's
    own first frame against the scene at `vo` and against the scene at zero: if
    it looks like frame zero when vo is not zero, the seek never happened.
    """
    import subprocess as sp
    pieces = json.load(open(f"{WORK}/pieces.json"))
    todo = [p for p in pieces if p.get("vfile") and p.get("vo", 0.0) > 0.25]
    if not todo:
        return True
    # The pieces that BUILT this video, not whichever directory exists. A stale
    # one reported four animations restarting that were provably fine.
    pdir, note = piecedir.resolve(WORK, video, pieces)
    print("\nrendered: each animation piece must start at its own offset")
    if pdir is None:
        print(f"  {note}")
        return "STALE" not in note

    # ONLY THE STAGE. The rendered piece has the live camera bubble composited
    # into the right-hand column; the source .mov does not. Comparing whole
    # frames therefore measures a face that is present in one image and absent
    # from the other, and on an animation's LAST piece - where the scene has
    # settled and the real difference is nearly nil - that contamination
    # decides the verdict. Two pieces were reported RESTARTED whose delivered
    # frames matched their `vo` frame exactly. The stage is left of SAFE_X and
    # is the only region either image agrees about.
    STAGE = int(192 * 2740 / 3840)

    def gray(path, t):
        raw = sp.run(["ffmpeg", "-v", "error", "-ss", f"{t:.3f}", "-i", path,
                      "-frames:v", "1", "-vf", "scale=192:108,format=gray",
                      "-f", "rawvideo", "-"], capture_output=True).stdout
        a = np.frombuffer(raw, dtype=np.uint8)
        if len(a) < 192 * 108:
            return None
        return a[:192 * 108].reshape(108, 192).astype(np.float32)[:, :STAGE]

    ok = True
    for p in todo:
        src = next((x for x in (f"{pdir}/{p['i']:04d}.mov", f"{pdir}/{p['i']:04d}.mp4")
                    if os.path.exists(x)), None)
        if not src:
            continue
        first = gray(src, 0.0)
        want = gray(p["vfile"], p["vo"])
        zero = gray(p["vfile"], 0.0)
        if first is None or want is None or zero is None:
            continue
        d_want = float(np.abs(first - want).mean())
        d_zero = float(np.abs(first - zero).mean())

        # CAN THIS TEST ANSWER ITS OWN QUESTION? It asks whether the piece began
        # at `vo` or replayed from frame 0, by seeing which it resembles more.
        # That is only answerable if those two frames LOOK DIFFERENT. A scene
        # that has barely started moving by `vo` gives d_want == d_zero to the
        # last decimal, and the verdict is decided by rounding noise: measured
        # here, cmachine moved 0.02 across its offset and was reported RESTARTED,
        # while loopring moved 0.04 and was reported ok. Neither was a finding.
        # Pieces that had genuinely moved scored 1.57 and 7.71, so the floor sits
        # far below anything real. State the precondition instead of guessing.
        moved = float(np.abs(want - zero).mean())
        if moved < MIN_MOVE:
            print(f"  piece {p['i']:>4} {os.path.basename(p['vfile']):<18} "
                  f"vo={p['vo']:>5.2f}s  cannot tell (scene has moved {moved:.2f} "
                  f"by its offset) - skipped")
            continue

        good = d_want < d_zero
        if not good:
            ok = False
        print(f"  piece {p['i']:>4} {os.path.basename(p['vfile']):<18} vo={p['vo']:>5.2f}s  "
              f"dist to vo {d_want:5.1f} vs to start {d_zero:5.1f}  "
              f"{'ok' if good else 'RESTARTED FROM THE TOP'}")
    return ok


_BBOX_CACHE = {}


def _content_bbox(mov):
    """Bounding box of the actually-visible pixels in an overlay clip.

    A transparent overlay is composited at 0,0 and positions its own content
    internally, so the plan's x/y describe the CANVAS, not the graphic. Two
    gates were reading those zeros and drawing the wrong conclusion:

      * `placement` called `_content_top`, which was never defined - a
        NameError that killed the whole gate before it could check a single
        overlay, so the rule protecting the speaker's face silently never ran.
      * `presence` measured a 1200x500 box at (0,0), which is empty canvas, and
        reported graphics that are plainly on screen as NOT ON SCREEN.

    Measured from the alpha channel where there is one, and from luma otherwise.
    Sampled across several frames because an overlay animates in: frame 0 of a
    card that wipes open is nearly empty.

    Returns (x0, y0, x1, y1) in 3840x2160 coordinates, or None.
    """
    if mov in _BBOX_CACHE:
        return _BBOX_CACHE[mov]
    if not os.path.exists(mov):
        _BBOX_CACHE[mov] = None
        return None
    pr = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0",
                         "-show_entries", "stream=width,height,pix_fmt",
                         "-of", "csv=p=0", mov], capture_output=True, text=True).stdout.strip()
    try:
        w, h, pix = pr.split(",")[:3]
        w, h = int(w), int(h)
    except ValueError:
        _BBOX_CACHE[mov] = None
        return None
    has_alpha = "a" in pix
    # extractplanes=a gives the alpha; otherwise fall back to luma
    vf = "format=yuva444p,extractplanes=a" if has_alpha else "format=gray"
    raw = subprocess.run(
        ["ffmpeg", "-v", "error", "-i", mov,
         "-vf", f"{vf},select='not(mod(n\\,7))'", "-vsync", "0",
         "-f", "rawvideo", "-"], capture_output=True).stdout
    n = len(raw) // (w * h)
    if n == 0:
        _BBOX_CACHE[mov] = None
        return None
    a = np.frombuffer(raw[: n * w * h], dtype=np.uint8).reshape(n, h, w)
    # union across sampled frames: the graphic is fully drawn only mid-clip
    mask = (a.max(axis=0) > 26)
    ys, xs = np.where(mask)
    if not len(ys):
        _BBOX_CACHE[mov] = None
        return None
    box = (int(xs.min() * 3840 / w), int(ys.min() * 2160 / h),
           int(xs.max() * 3840 / w), int(ys.max() * 2160 / h))
    _BBOX_CACHE[mov] = box
    return box



def _chrome():
    """plan.CHROME, if this project declares one."""
    import importlib.util
    p = os.path.join(ROOT, "plan.py")
    if not os.path.exists(p):
        return set()
    try:
        spec = importlib.util.spec_from_file_location("_plan", p)
        m = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(m)
        return set(getattr(m, "CHROME", set()) or set())
    except Exception:
        return set()


def _content_top(mov):
    b = _content_bbox(mov)
    return None if b is None else b[1]


# The column a centred talking head occupies, in 3840x2160 coordinates. Anything
# outside it is beside the speaker, not on the presenter, whatever its height.
HEAD_X0, HEAD_X1 = 1280, 2600


def _head_overlap(mov):
    """Fraction of the head region this overlay actually paints.

    The "must start below SAFE_TOP" rule assumes every overlay is a lower-third
    band. It is wrong for anything placed BESIDE the speaker - the logo tiles
    sit at y=421 in the empty margins either side of a centred head and cover
    nothing, but a top-of-content test reads them as covering the presenter's face.
    Measure what is painted inside the head column instead; that is the actual
    question. Returns None when the clip cannot be read.
    """
    if not os.path.exists(mov):
        return None
    pr = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0",
                         "-show_entries", "stream=width,height,pix_fmt",
                         "-of", "csv=p=0", mov], capture_output=True, text=True).stdout.strip()
    try:
        w, h, pix = pr.split(",")[:3]
        w, h = int(w), int(h)
    except ValueError:
        return None
    vf = ("format=yuva444p,extractplanes=a" if "a" in pix else "format=gray")
    raw = subprocess.run(
        ["ffmpeg", "-v", "error", "-i", mov, "-vf", f"{vf},select='not(mod(n\\,7))'",
         "-vsync", "0", "-f", "rawvideo", "-"], capture_output=True).stdout
    n = len(raw) // (w * h)
    if n == 0:
        return None
    a = np.frombuffer(raw[: n * w * h], dtype=np.uint8).reshape(n, h, w)
    m = a.max(axis=0) > 26
    x0 = int(HEAD_X0 * w / 3840); x1 = int(HEAD_X1 * w / 3840)
    y1 = int(SAFE_TOP * h / 2160)
    region = m[:y1, x0:x1]
    return float(region.mean()) if region.size else 0.0


def _bubble_hole(name, mov):
    """Does this overlay punch a transparent hole where the face is?

    A full-frame DIMMING card legitimately has content at y=0 - it washes the
    whole frame - so the "start below the safe line" rule reads it as covering
    the speaker when it does the exact opposite: it cuts a hole in itself so the
    face comes through UNDIMMED and at full brightness. That hole is measured
    per card and stored in remotion/src/bubblewindows.json.

    So for those cards, check the thing the safe line is a PROXY for: that the
    face region is actually clear. Returns None when the card declares no
    window (rule does not apply), True when the hole is really there, and False
    when it is declared but not cut - which is a worse bug than the one the
    safe line catches, because the card then dims the presenter's face and nothing warns.
    """
    wins = f"{ROOT}/remotion/src/bubblewindows.json"
    if not os.path.exists(wins) or not os.path.exists(mov):
        return None
    win = json.load(open(wins)).get(name)
    if not isinstance(win, list) or len(win) != 4:
        return None
    bx, by, bw, bh = win
    # the alpha plane, at whatever size the .mov actually is
    out = subprocess.run(
        ["ffprobe", "-v", "error", "-select_streams", "v:0",
         "-show_entries", "stream=width,height", "-of", "csv=p=0", mov],
        capture_output=True, text=True).stdout.strip().split(",")
    W, H = int(out[0]), int(out[1])
    # SAMPLE THE MIDDLE, NOT FRAME ONE. The card animates in, so at frame 0 the
    # whole thing is transparent and the hole and the card read identically at
    # alpha 0 - which looks exactly like "the hole was never cut".
    dur = subprocess.run(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration",
         "-of", "csv=p=0", mov], capture_output=True, text=True).stdout.strip()
    mid = (float(dur) / 2) if dur else 0.0
    raw = subprocess.run(
        ["ffmpeg", "-v", "error", "-ss", f"{mid:.3f}", "-i", mov, "-frames:v", "1",
         "-vf", "format=yuva444p,alphaextract", "-f", "rawvideo",
         "-pix_fmt", "gray", "-"], capture_output=True).stdout
    if len(raw) < W * H:
        return None
    a = np.frombuffer(raw[:W * H], np.uint8).reshape(H, W).astype(float)
    sx, sy = W / 3840.0, H / 2160.0
    # well inside the hole, clear of the corner radius
    ix0, ix1 = int((bx + bw * 0.30) * sx), int((bx + bw * 0.70) * sx)
    iy0, iy1 = int((by + bh * 0.30) * sy), int((by + bh * 0.70) * sy)
    inside = a[iy0:iy1, ix0:ix1]
    # a strip to the LEFT of the hole, which must still be dimming
    ox1 = int((bx - 60) * sx)
    outside = a[iy0:iy1, max(0, ox1 - int(300 * sx)):ox1]
    if not inside.size or not outside.size:
        return None
    print(f"      hole alpha inside {inside.mean():5.1f}  "
          f"card alpha beside {outside.mean():5.1f}")
    return bool(inside.mean() < 24 and outside.mean() > inside.mean() + 24)


def _behind_ok(name, t0, dur):
    """A graphic composited BEHIND the presenter (plan.BEHIND): finish.py lays the presenter's matted
    cut-out back on top, so it may legitimately span the head column. The rule
    is still "nothing covers the presenter's face", so MEASURE that: wherever the cut-out is
    solid inside the head box, the delivered frame must equal the bare picture
    (work/final_base.mp4). Returns (ok, worst mean abs diff) or None if the
    artifacts are missing."""
    import glob
    fgs = sorted(glob.glob(f"{WORK}/anim/fg_{name}_*.mov"), key=os.path.getmtime)
    film, base = f"{ROOT}/out/PREVIEW.mp4", f"{WORK}/final_base.mp4"
    if not fgs or not os.path.exists(film) or not os.path.exists(base):
        return None
    fg = fgs[-1]
    def grab(path, t, fmt, ch):
        r = subprocess.run(["ffmpeg", "-v", "error", "-ss", f"{t:.3f}", "-i", path, "-frames:v", "1",
                            "-vf", "scale=480:270", "-f", "rawvideo", "-pix_fmt", fmt, "-"], capture_output=True).stdout
        return np.frombuffer(r, np.uint8).reshape(270, 480, ch).astype(np.int16) if len(r) == 480 * 270 * ch else None
    worst = 0.0
    for k in (1, 2, 3):
        dt = dur * k / 4
        a = grab(fg, dt, "rgba", 4); f = grab(film, t0 + dt, "rgb24", 3); b = grab(base, t0 + dt, "rgb24", 3)
        if a is None or f is None or b is None:
            return None
        x0, x1 = int(HEAD_X0 / 8), int(HEAD_X1 / 8); y1 = int(SAFE_TOP / 8)
        m = a[:y1, x0:x1, 3] > 250   # SOLID cut-out only: a motion-blurred hand is legitimately semi-transparent
        if m.sum() < 200:
            continue
        d = float(np.abs(f[:y1, x0:x1] - b[:y1, x0:x1]).mean(axis=2)[m].mean())
        worst = max(worst, d)
    return worst < 6.0, worst


def placement():
    """Overlays must sit in the lower half, where a face never is.

    Trying to detect the face and place around it does not work: an auto-framing
    camera pans and zooms while tracking, so a rectangle that clears the head in
    one frame covers the eyes eight seconds later, and a skin-tone detector
    cannot tell a warm olive wall from a cheek. A geometric rule holds whatever
    the camera does.
    """
    pp = f"{WORK}/overlay_plan.json"
    if not os.path.exists(pp):
        return True
    bad = []
    print("placement: every overlay must start below "
          f"y={SAFE_TOP} of 2160, where no face sits")
    for q in sorted(json.load(open(pp))["plan"], key=lambda z: z["t"]):
        # Full-frame b-roll has no placement - it IS the frame. Only entries
        # that declare a y are positioned overlays this check applies to.
        if "y" not in q:
            continue
        y = q["y"]
        # A full-frame transparent overlay is composited at 0,0 and places its
        # own content inside. Its plan y says nothing about where the graphic
        # sits, so measure the top of the actual opaque pixels instead of
        # trusting the offset - otherwise every one of them reads as y=0.
        f = f"{WORK}/overlays/{q['name']}.mov"
        if y == 0 and os.path.exists(f):
            top = _content_top(f)
            if top is not None:
                y = top
        # AN ANNOTATION ON A SCREEN RECORDING IS EXEMPT. This rule exists to
        # stop an overlay covering the presenter's face; a graphic that points
        # AT a capture has no face under it, and forcing it below the safe line
        # would make it point at the wrong part of the picture. plan.CHROME is
        # the same set place.py uses to skip the over-camera test.
        chrome = _chrome()
        if q["name"] in chrome:
            print(f"  {q['name']:<14} y={y:<5} ok (annotation on a screen recording)")
            continue
        ok = y >= SAFE_TOP
        note = "ok" if ok else "ABOVE THE SAFE LINE"
        if not ok:
            try:
                sys.path.insert(0, ROOT); import plan as _pl
                behind = set(getattr(_pl, "BEHIND", set()) or set())
            except Exception:
                behind = set()
            if q["name"] in behind:
                r = _behind_ok(q["name"], q["t"], q["dur"])
                if r is not None and r[0]:
                    ok, note = True, f"ok (behind the presenter: face pixels unchanged, mean diff {r[1]:.2f})"
                elif r is not None:
                    note = f"BEHIND THE PRESENTER BUT THE FACE CHANGED (mean diff {r[1]:.2f})"
        if not ok:
            # A dimming card with a measured face hole is the one legitimate
            # way to have content at y=0. Verify the hole rather than the line.
            hole = _bubble_hole(q["name"], f)
            if hole is True:
                ok, note = True, "ok (full-frame dim, face hole verified clear)"
            elif hole is False:
                note = "DECLARES A FACE HOLE BUT DOES NOT CUT IT"
        if not ok:
            # Second chance: it may be BESIDE the speaker rather than on the presenter.
            frac = _head_overlap(f)
            if frac is not None and frac < 0.005:
                ok, note = True, f"ok (beside the speaker, {frac*100:.2f}% of head area)"
        if not ok:
            bad.append(q["name"])
        print(f"  {q['name']:<14} y={y:<5} {note}")
    if bad:
        print(f"  {len(bad)} overlay(s) can be covered by the speaker: {bad}")
    return not bad


def presence(video):
    """Is each graphic actually ON SCREEN where the plan says it is?

    The failure this catches: an anchor phrase that does not match the source
    transcript, so the graphic is silently dropped and a whole section has no
    card. Compare a frame from inside the graphic's window against one from
    just before it, in the rectangle the graphic occupies. If almost nothing
    changed, it never appeared.
    """
    ok = True
    print("\npresence: each graphic must visibly change its own region")
    pp = f"{WORK}/overlay_plan.json"
    if not os.path.exists(pp):
        return True
    # A video may place every graphic through broll.json and have no
    # graphics.json at all - the Remotion slide path does exactly that. Missing
    # config must SKIP this check, never crash the gate (lessons 100).
    gp = f"{ROOT}/graphics.json"
    if not os.path.exists(gp):
        return True          # nothing to check is a PASS, not a falsy []
    cards = json.load(open(gp)).get("cards", {})
    probe = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0",
                            "-show_entries", "stream=width,height", "-of", "csv=p=0",
                            video], capture_output=True, text=True).stdout.strip()
    VW, VH = [int(x) for x in probe.split(",")[:2]]

    def frame(t):
        raw = subprocess.run(["ffmpeg", "-v", "error", "-ss", f"{t:.3f}", "-i", video,
                              "-frames:v", "1", "-vf", "format=gray", "-f", "rawvideo", "-"],
                             capture_output=True).stdout
        a = np.frombuffer(raw, dtype=np.uint8)
        return a[:VW * VH].reshape(VH, VW).astype(np.float32) if len(a) >= VW * VH else None

    for q in sorted(json.load(open(pp))["plan"], key=lambda z: z["t"]):
        dur = q.get("dur") or cards.get(q["name"], {}).get("dur", 4.0)
        before, during = frame(max(0.0, q["t"] - 0.55)), frame(q["t"] + dur * 0.62)
        if before is None or during is None:
            continue
        # The region this graphic occupies, in video pixels. Prefer the MEASURED
        # content box of the overlay clip: a full-frame transparent overlay is
        # composited at 0,0 and the plan's x/y describe the canvas, so a fixed
        # box at the origin samples blank pixels and the graphic reads as
        # missing when it is plainly on screen.
        box = _content_bbox(f"{WORK}/overlays/{q['name']}.mov")
        if box:
            bx0, by0, bx1, by1 = box
            x0, y0 = int(bx0 * VW / 3840), int(by0 * VH / 2160)
            x1, y1 = min(VW, int(bx1 * VW / 3840) + 1), min(VH, int(by1 * VH / 2160) + 1)
        else:
            x0 = int(q["x"] * VW / 3840)
            y0 = int(q["y"] * VH / 2160)
            x1 = min(VW, x0 + int(1200 * VW / 3840))
            y1 = min(VH, y0 + int(500 * VH / 2160))
        if x1 - x0 < 4 or y1 - y0 < 4:
            continue
        d = float(np.abs(during[y0:y1, x0:x1] - before[y0:y1, x0:x1]).mean())
        verdict = "" if d > 6.0 else "   <-- NOT ON SCREEN"
        if verdict:
            ok = False
        print(f"  {q['name']:<6} {int(q['t']//60)}:{q['t']%60:05.2f}  "
              f"region change {d:5.1f}{verdict}")
    return ok


def main():
    video = sys.argv[1] if len(sys.argv) > 1 else f"{ROOT}/out/PREVIEW.mp4"
    a = structural()
    if not os.path.exists(video):
        print(f"\nno {video} yet")
        sys.exit(0 if a else 1)
    b = perceptual(video)
    c = presence(video)
    d = placement()
    e = rendered(video)
    ok = a and b and c and d and e
    print("\nGRAPHICS OK" if ok else "\nGRAPHICS HAVE PROBLEMS")
    sys.exit(0 if ok else 1)


if __name__ == "__main__":
    main()
