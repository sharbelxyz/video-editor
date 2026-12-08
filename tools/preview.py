#!/usr/bin/env python3
"""
Fast 540p preview of the current cut, for review before committing to a master.

Same edit decisions, same audio mix, same graphics, rendered from proxies in a
fraction of the time. Cuts, timing and wording are identical to the master, so
anything spotted here is real. Only picture quality differs.
"""
import hashlib
import json, os, subprocess, sys

ROOT = os.environ.get("EDIT_ROOT") or sys.exit(
    "EDIT_ROOT not set. Refusing to guess: a silent default here operates on\n"
    "the WRONG PROJECT, and ~/video-edit/current has never existed.")
if not os.path.isdir(ROOT):
    raise SystemExit(f"EDIT_ROOT not set or missing: {ROOT}")
WORK = f"{ROOT}/work"
PROXY = f"{WORK}/proxy"
OUT = f"{ROOT}/out/PREVIEW.mp4"
W, H, FPS = 960, 540, 50   # must match the master, or rounding drifts
# The MASTER's frame width, used only to ask the same question
# render_pieces._vf_plain asks: is this source already full width?
MASTER_W = 3840

# ── THE VOICE CHAIN IS PER PROJECT ────────────────────────────────────
# These tools are SHARED between every video, and two sessions editing two
# different films both reached for this one constant on the same afternoon:
# one stripped it to level-only, the other had a film that measured 5 dB boxy
# and needed an EQ. Whoever writes last wins, silently, in the other film.
#
# So the default lives here and a project can pin its own in
# $EDIT_ROOT/voice_chain.json:
#
#     {"chain": "highpass=f=85,...,loudnorm=I=-14:TP=-1.0:LRA=9",
#      "why":   "measured: the camera runs +14 dB of 150-600Hz over the mids"}
#
# preview.py and assemble.py MUST resolve it the same way, or the 4K does not
# sound like the preview the presenter approved.
def _voice_chain(default):
    import json as _j, os as _o
    p = f"{ROOT}/voice_chain.json" if "ROOT" in globals() else None
    if p and _o.path.exists(p):
        d = _j.load(open(p))
        c = d.get("chain")
        if c:
            print(f"  voice chain: this project's own ({d.get('why','no note')})")
            return c
    return default

def _channels():
    # Never default to "both". A camera that put the mic on one channel would
    # then pass through unfolded, and the preview plays hard left or right with
    # nothing complaining - the defect only surfaces at the 4K render, where
    # render_pieces.py does fail loudly. Fail here too. lessons.md 6.
    p = f"{ROOT}/channels.json"
    if not os.path.exists(p):
        raise SystemExit("channels.json missing; run tools/channels.py first")
    return json.load(open(p))


CHANNELS = _channels()


_LEVELS = None


def _clip_gain(clip):
    """Per-clip gain in dB from EDIT_ROOT/levels.json, written by levels.py.

    A shoot mixes sources and they do not arrive at the same level: 16.2 dB
    between the camera and the first screen recording on one video, heard as a
    drop at the cut. The master chain cannot fix it - loudnorm moves the whole
    finished track together, so a step BETWEEN clips survives inside it. It has
    to be evened out per clip, here, before the pieces are cut.
    """
    global _LEVELS
    if _LEVELS is None:
        import json as _json, os as _os
        p = f"{ROOT}/levels.json"
        _LEVELS = _json.load(open(p)) if _os.path.exists(p) else {}
    return float(_LEVELS.get(str(clip), 0.0))


# REDACTION, MIRRORED FROM render_pieces.
# It lived in the master cutter only, so a blur applied for privacy was
# invisible in every preview round and would first appear in the 4K - the
# reviewer approves a shot that still shows the thing being hidden. Same
# two-cutters gap as lessons 25 and 122.
# Redaction is PER PROJECT, in $EDIT_ROOT/redact.json:
#   [{"clip": 10, "from": 95.5, "to": 119.8, "file": "work/blur/clip10_blur.mov"}]
# where "file" is a pre-rendered tracked-blur clip covering exactly that range.
# This used to be two hardcoded constants naming one clip of one video, so the
# next project either substituted the wrong footage or died mid-render on a file
# it never needed. Absent file means no redaction.
def _redactions():
    p = f"{ROOT}/redact.json"
    if not os.path.exists(p):
        return []
    out = []
    for r in json.load(open(p)):
        f = r["file"] if os.path.isabs(r["file"]) else os.path.join(ROOT, r["file"])
        if not os.path.exists(f):
            raise SystemExit(f"redact.json points at a missing file: {f}\n"
                             "render it first, or remove the entry")
        out.append((int(r["clip"]), float(r["from"]), float(r["to"]), f))
    return out


REDACT = _redactions()


def _redact_for(clip, a, b):
    """The redacted source covering this piece, if there is one."""
    for c, ra, rb, f in REDACT:
        if c == clip and a >= ra and b <= rb:
            return f, ra
    return None, None


_AVOFF = None


def _av_offset(clip):
    """Seconds to hold this clip's AUDIO back, from EDIT_ROOT/av_offset.json.

    Screen Studio composites a webcam feed that carries capture latency, so the
    face inside a screen recording lags its own audio. Reported as "lips run
    behind the voice" across the whole first screen clip. Correcting it means
    reading the audio from slightly EARLIER in the source so it lands later
    against the picture.
    """
    global _AVOFF
    if _AVOFF is None:
        import json as _j, os as _o
        p = f"{ROOT}/av_offset.json"
        _AVOFF = {k: v for k, v in (_j.load(open(p)).items() if _o.path.exists(p) else [])
                  if not k.startswith("_")}
    return float(_AVOFF.get(str(clip), 0.0))


_WIDTH: dict = {}


def _native_width(clip):
    """Measured pixel width of the ORIGINAL clip.

    Crops are written in SOURCE pixels; the preview cuts from a 960-wide proxy.
    Mapping between the two needs the source's real width, which differs per
    clip on any shoot that mixes a camera with screen captures.
    """
    if clip not in _WIDTH:
        import glob as _g
        hits = (_g.glob(f"{ROOT}/raw/*/{clip}.*") or _g.glob(f"{ROOT}/raw/{clip}.*"))
        src = next((h for h in hits
                    if h.lower().endswith((".mp4", ".mov", ".m4v", ".mkv"))), None)
        out = subprocess.run(
            ["ffprobe", "-v", "error", "-select_streams", "v:0",
             "-show_entries", "stream=width", "-of", "csv=p=0",
             src or f"{PROXY}/{clip}.mp4"],
            capture_output=True, text=True).stdout.strip()
        _WIDTH[clip] = int(out.split(",")[0].split("\n")[0]) if out else W
    return _WIDTH[clip]


def _fold(clip):
    """Duplicate the live channel to both, or keep a centred clip as it is."""
    side = CHANNELS.get(str(clip), "both")
    if side == "right":
        pan = "pan=stereo|c0=c1|c1=c1"
    elif side in ("left", "mono"):
        # "mono" is a one-channel source (Screen Studio records this way).
        # Same filter as "left" - c0 is the only channel - but the label is
        # honest, so nothing downstream reasons about a side that never existed.
        pan = "pan=stereo|c0=c0|c1=c0"
    else:
        pan = "pan=stereo|c0=0.5*c0+0.5*c1|c1=0.5*c0+0.5*c1"
    g = _clip_gain(clip)
    return f"{pan},volume={g:+.2f}dB" if abs(g) >= 0.05 else pan


# MUST MATCH render_pieces.PUNCH. The master pushes in 4.5% on any piece the cut
# marked `punch`; for a long stretch of one framing that is the difference
# between a shot and a still. The preview did not apply it at all, so 35% of a
# 20-minute film was reviewed and APPROVED at a framing the master would not
# deliver - and it was only caught by comparing the two builds frame by frame
# after the master had been rendered. A preview that silently drops a picture
# decision is not a preview. See lessons.md 122.
PUNCH = 1.045


def _check_punch_matches_master():
    """Two copies of a number that must be equal is a defect waiting to happen.
    Read the master's value out of its source (by text, so importing it cannot
    run its clip discovery) and refuse to build a preview that would lie."""
    import re
    p = os.path.join(os.path.dirname(os.path.abspath(__file__)), "render_pieces.py")
    m = re.search(r"^PUNCH\s*=\s*([\d.]+)", open(p).read(), re.M)
    if m and abs(float(m.group(1)) - PUNCH) > 1e-9:
        sys.exit(f"preview.PUNCH={PUNCH} but render_pieces.PUNCH={m.group(1)}. "
                 "The preview would show a framing the master will not deliver. "
                 "Make them equal.")


# Bump when anything in the video filter chain below changes. The cache key is
# built from the PIECE, which does not change when the CODE does, so a filter fix
# leaves every cached segment in place and the next preview is byte-identical to
# the broken one. Same species as lessons 39.
VF_VERSION = 3   # 3: crop maps through the SOURCE's measured width, not 3472


def run(cmd):
    r = subprocess.run(cmd, capture_output=True, text=True)
    if r.returncode:
        print(" ".join(str(c) for c in cmd)[:300])
        print(r.stderr[-1500:])
        sys.exit("ffmpeg failed")
    return r


# ---- face bubble -----------------------------------------------------------
# The speaker is never fully absent from frame. A full-frame animation carries a
# circular cut of the live camera at the same timeline moment, bottom right, so
# the lips still match the voice. Sizes are FRACTIONS of frame width so the
# preview and the 4K master place it identically: 620px and a 150px margin at
# 3840 wide. See lessons.md.
BUBBLE_FRAC = 620 / 3840
BUBBLE_MARGIN_FRAC = 150 / 3840

# THE DEFAULT BUBBLE, in 3840x2160 master coordinates.
#
# It used to be a small circle in the bottom-right corner. The presenter has
# rejected that twice now - "why is the bubble so small, we agreed it'd be
# bigger from now on, centre right instead of bottom right, and not a small
# circle". So the default is now the same large, vertically-centred right-hand
# panel that shots WITH a measured rect use, and a full-frame animation looks
# the same whether or not it happens to have a bubbles.json entry.
#
# Vertically centred by construction: (2160 - 1564) / 2 = 298. Every scene
# component already reserves x >= ~2560 as a no-draw zone (SAFE_X), so nothing
# is covered by it.
DEFAULT_BUBBLE = (2784, 298, 884, 1564)


_CAMSPANS = None
def _picture_is_face(j):
    """Is the UNDERLYING clip showing the presenter's face at this piece's moment?

    The bubble exists to keep the presenter in frame while a full-frame scene
    plays. It takes its picture from the clip the piece came from - so when that
    clip is a screen recording, the "live camera" is a squashed, illegible
    thumbnail of a web page, which is noise rather than a face. Measured from
    camera_spans.json, the same file that decides where overlays may sit.
    """
    global _CAMSPANS
    import json as _json, os as _os
    if _CAMSPANS is None:
        p = f"{ROOT}/camera_spans.json"
        _CAMSPANS = _json.load(open(p)) if _os.path.exists(p) else {}
    if not _CAMSPANS:
        return True                      # unmeasured: keep the old behaviour
    spans = _CAMSPANS.get(str(j.get("clip")), [])
    mid = (j["a"] + j["b"]) / 2.0
    return any(a <= mid <= b for a, b in spans)

def _source_bubble(j):
    """The presenter's OWN Screen Studio bubble inside a screen recording, in that clip's
    SOURCE pixels, from EDIT_ROOT/source_bubbles.json.

    When a full-frame scene sits over a screen recording, the underlying clip
    has no full-frame face - but it usually still carries the camera bubble,
    composited by Screen Studio. Cropping THAT and putting it in the panel gives
    a real, lip-synced face at native resolution (measured here at ~900x1450
    against an 884x1564 panel, so there is no upscale). Without it the choice is
    a squashed thumbnail of a web page or no bubble at all.
    """
    import json as _json, os as _os
    p = f"{ROOT}/source_bubbles.json"
    if not _os.path.exists(p):
        return None
    r = _json.load(open(p)).get(str(j.get("clip")))
    # FRACTIONS of the frame, not pixels: the preview cuts from proxies and the
    # master from the originals, so a pixel rect is only valid in one of them.
    return tuple(float(v) for v in r) if isinstance(r, list) and len(r) == 4 else None

def _bubble_rect(j):
    """Per-animation bubble geometry from EDIT_ROOT/bubbles.json.

    {"h5": [2785, 178, 973, 1804]}  in FINAL 3840x2160 frame coordinates,
    the animation's name. Absent name -> DEFAULT_BUBBLE, same shape and place. Measured per
    shot: the presenter's own bubble is not in the same place in every recording.
    """
    import json as _json, os as _os
    p = f"{ROOT}/bubbles.json"
    if not j.get("vfile"):
        return None
    name = _os.path.splitext(_os.path.basename(j["vfile"]))[0]

    # A MATTED SCENE ALREADY CONTAINS THE PRESENTER. NEVER GIVE IT A BUBBLE.
    #
    # matte_scene.py exists precisely to put the presenter INSIDE the picture,
    # so a live cut of the presenter drawn on top of one is two of the presenter on screen at once.
    # bubbles.json can say so with an explicit null, but the name it must use is
    # the MATTED one, and the obvious entry ("moneyrain": null) silently stops
    # matching the moment the cut is repointed at moneyrain_matted.mov. That is
    # what put two of the presenter's face in the money shot. The suffix is the pipeline's
    # own, so trust it rather than a config line somebody has to remember.
    if name.endswith("_matted"):
        return "none"
    data = _json.load(open(p)) if _os.path.exists(p) else {}

    # AN EXPLICIT NULL WINS OVER EVERYTHING, and must be tested FIRST.
    #
    # "name": null means NO BUBBLE AT ALL, which is different from "not listed"
    # (that means the default rect). A scene that already contains the presenter's face  - 
    # their own phone footage, say - must not also carry a live cut of the presenter.
    # Ordering this after the picture test put the lake shot's two faces back:
    # the screen-recording branch answered first and never reached the null.
    if name in data and not data[name]:
        return "none"

    if not _picture_is_face(j):
        # a screen recording: crop their own Screen Studio bubble out of it if we
        # measured one, otherwise draw nothing rather than a squashed thumbnail
        # of a web page
        return None if _source_bubble(j) else "none"
    if not data:
        return None
    r = data.get(name)
    if not r:
        return None
    # source 3472x2160 -> the master frame, matching how the shot is placed
    return tuple(r)   # already in 3840x2160 frame coordinates

def _bubble_filter(base_vf, rect=None, src=None):
    """Composite the live camera over a full-frame animation.

    rect = (x, y, w, h) in 3840x2160 master coordinates puts the bubble exactly
    there as a rounded rectangle. That is for shots standing in for a screen
    recording: the presenter's own camera bubble is already part of that
    composition, so the live one goes in the same place and covers it, instead
    of adding a second face in the corner.

    rect = None uses DEFAULT_BUBBLE - the same large, vertically-centred
    right-hand panel, NOT a corner circle. One geometry for every case, so a
    full-frame animation looks the same whether or not it happens to have a
    measured entry in bubbles.json.

    The alpha ramps across ~1.7px. A binary mask gives a 1-bit staircase edge at
    every resolution, master included.
    """
    rx, ry, rw, rh = rect if rect is not None else DEFAULT_BUBBLE
    bx, by = round(rx * W / 3840), round(ry * H / 2160)
    bw, bh = round(rw * W / 3840 / 2) * 2, round(rh * H / 2160 / 2) * 2
    # match Screen Studio's own corner: measured at ~0.23 of the short side
    rad = max(8.0, 260.0 * bw / 884.0)   # 260px at the reference bubble width
    # OPTIONAL per-project corner radius, in 3840x2160 master px:
    # EDIT_ROOT/bubble_style.json {"radius": 24}. news-edit writes it for its
    # small Nick-style PiP, where the width-scaled default reads as a pill.
    # Absent file -> the default above, so every other project is unchanged.
    _bs = os.path.join(ROOT, "bubble_style.json")
    if os.path.exists(_bs):
        _r = json.load(open(_bs)).get("radius")
        if _r:
            rad = max(4.0, float(_r) * W / 3840.0)
    # distance to the rounded rectangle, so the corners are as smooth as the
    # edges: push X,Y into the inner box, then measure.
    dx = f"max(0,max({rad:.1f}-X,X-({bw}-{rad:.1f})))"
    dy = f"max(0,max({rad:.1f}-Y,Y-({bh}-{rad:.1f})))"
    alpha = (f"a='clip(255*({rad:.1f}-pow(pow({dx},2.6)+pow({dy},2.6),1/2.6))/1.7,0,255)'")
    return (
        f"[0:v]{base_vf}[base];"
        f"[1:v]setpts=PTS-STARTPTS,fps={FPS},"
        # crop THE PRESENTER'S BUBBLE out of the screen recording first, in source pixels,
        # instead of normalising the whole screen into the panel
        + (f"crop=iw*{src[2]:.4f}:ih*{src[3]:.4f}:iw*{src[0]:.4f}:ih*{src[1]:.4f},"
           if src else f"scale={W}:-2,crop={W}:{H},") +
        f"crop='min(iw,ih*{bw}/{bh})':'min(ih,iw*{bh}/{bw})',"
        f"scale={bw}:{bh},setsar=1,format=rgba,"
        f"geq=r='r(X,Y)':g='g(X,Y)':b='b(X,Y)':{alpha}[bub];"
        f"[base][bub]overlay={bx}:{by}:eof_action=repeat:shortest=0[v]"
    )


def _check_punch_is_decided(pieces):
    """Refuse to build a preview whose framing the master will not deliver.

    _check_punch_matches_master only proves the two CONSTANTS are equal. It
    says nothing about whether the flag exists yet - and it did not: the punch
    was derived inside render_pieces.main(), i.e. inside the MASTER stage, and
    written back to pieces.json as a side effect. The preview runs first, read
    j.get("punch") -> None, and rendered 174 of 350 pieces flat. The presenter
    approved that framing; the master then delivered a 4.5% punch on every one
    of them. See lessons 157. derive_punch.py now runs in the cut, so by the
    time a preview is built the answer is already on disk."""
    missing = [j["i"] for j in pieces if "punch" not in j]
    if missing:
        sys.exit(
            f"{len(missing)} of {len(pieces)} pieces have no 'punch' flag, so "
            "this preview would show a framing the master will not deliver.\n"
            "Run tools/derive_punch.py (the 'broll' stage does it) first.")


def main():
    _check_punch_matches_master()
    # compare against the clips this video actually has, not a fixed count
    need = {str(p["clip"]) for p in json.load(open(f"{WORK}/pieces.json"))}
    have = {os.path.splitext(f)[0] for f in os.listdir(PROXY)} if os.path.isdir(PROXY) else set()
    if need - have:
        sys.exit(f"proxies missing for clips {sorted(need - have, key=int)}; "
                 "run tools/make_proxies.py")
    pieces = json.load(open(f"{WORK}/pieces.json"))
    _check_punch_is_decided(pieces)
    seg = f"{WORK}/pvseg"
    os.makedirs(seg, exist_ok=True)
    # DROP SEGMENTS BEYOND THE CURRENT CUT. The cache is content-addressed so a
    # stale segment is never REUSED, but it is left on disk and verify_frames
    # counts the directory: after a re-cut that shortened the film, pvseg held
    # 297 files against 272 pieces and the gate failed a perfectly good preview
    # as STALE. A gate that cries wolf is a gate that gets skipped
    # (lessons 189, 190).
    for _f in os.listdir(seg):
        _b = _f.split(".")[0]
        if _b.isdigit() and int(_b) >= len(pieces):
            os.remove(os.path.join(seg, _f))
    os.makedirs(seg, exist_ok=True)
    os.makedirs(os.path.dirname(OUT), exist_ok=True)

    for j in pieces:
        dst = f"{seg}/{j['i']:04d}.mp4"
        # Cache key must cover everything that changes the pixels, not just the
        # piece index. bubbles.json used to be invisible here, so editing a
        # bubble rect left every cached segment in place and the preview came
        # back byte-identical while reporting success.
        # Identity of the b-roll/animation file itself, not just its path: a
        # re-rendered topomap.mov has the same name, so without this the cache
        # happily serves segments built from the previous animation.
        # Overlay clips are composited into these same segments, so their
        # identity belongs in the key too. Without this, re-rendering a card
        # changes nothing: the segments are served from cache and the preview
        # comes back with the old graphics.
        _ovsig = []
        _ovd = f"{WORK}/overlays"
        if os.path.isdir(_ovd):
            for _f in sorted(os.listdir(_ovd)):
                if _f.endswith(".mov"):
                    _s2 = os.stat(os.path.join(_ovd, _f))
                    _ovsig.append([_f, int(_s2.st_size), int(_s2.st_mtime)])
        _vf = j.get("vfile")
        _vstat = None
        if _vf and os.path.exists(_vf):
            _st = os.stat(_vf)
            _vstat = [int(_st.st_size), int(_st.st_mtime)]
        # AND THE PROXY THIS PIECE IS ACTUALLY CUT FROM. The key covered
        # `vfile` -- the cutaway .mov -- but not work/proxy/<n>.mp4, which is
        # what a plain camera piece reads. Re-conforming a clip changes
        # neither its times nor its name, so every segment was served from
        # cache and the delivered film kept the old picture and sound while
        # every log line said the preview had been rebuilt.
        #
        # (The same build also proved the other half of it: re-conforming
        # raw/clips/<n> and NOT re-running make_proxies leaves the proxy --
        # and therefore the preview -- on the old file entirely. Rebuild the
        # proxy whenever a source clip changes.)
        _srcstat = None
        try:
            _sp = f"{PROXY}/{int(j['clip'])}.mp4"
            if os.path.exists(_sp):
                _ss = os.stat(_sp)
                _srcstat = [int(_ss.st_size), int(_ss.st_mtime)]
        except Exception:
            pass
        # THE REDACTED PROXY IS A SOURCE TOO, AND IT HAS TO BE IN THE KEY.
        # _srcstat stats work/proxy/<clip>.mp4 only. A piece inside a redaction
        # window is cut from <file>_proxy.mp4 instead, so switching redaction ON
        # - or re-rendering the blur after moving a rect - changed nothing the
        # signature could see, every segment was served from cache, and the
        # preview the presenter reviewed still showed the string in full while the work
        # files were all correct. That is lessons 25/90/159 arriving through the
        # cache instead of through the cutter.
        _redstat = None
        try:
            _rvc = j.get("vclip") or j["clip"]
            _rvs = j.get("va", j["a"])
            _rf, _ = _redact_for(_rvc, _rvs, _rvs + (j["b"] - j["a"]))
            if _rf:
                _rp = os.path.splitext(_rf)[0] + "_proxy.mp4"
                for _c in (_rp, _rf):
                    if os.path.exists(_c):
                        _rs = os.stat(_c)
                        _redstat = [os.path.basename(_c), int(_rs.st_size),
                                    int(_rs.st_mtime)]
                        break
        except Exception:
            pass
        sig = hashlib.sha1(json.dumps(
            [j, _bubble_rect(j), _vstat, _srcstat, _redstat, _ovsig,
             W, H, FPS, VF_VERSION],
            sort_keys=True, default=str
        ).encode()).hexdigest()[:16]
        sigf = f"{seg}/{j['i']:04d}.sig"
        if (os.path.exists(dst) and os.path.getsize(dst) > 2000
                and os.path.exists(sigf)
                and open(sigf).read().strip() == sig):
            continue
        a, b = j["a"], j["b"]
        dur = (b - a) / (j.get("speed", 1.0) or 1.0)
        vclip = j.get("vclip") or j["clip"]
        vstart = j.get("va", a)
        _redacted_v = False
        if j.get("vfile"):
            cmd = ["ffmpeg", "-v", "error", "-y",
                   "-ss", f"{j.get('vo', 0.0):.3f}", "-i", j["vfile"]]
            vclip = None
        else:
            # a redacted render stands in for the proxy inside its window, so a
            # blur applied for privacy is visible in the REVIEW, not first in
            # the 4K. Uses a proxy-sized copy: `_proxy` beside the master file.
            _rf, _ra = _redact_for(vclip, vstart, vstart + (j["b"] - j["a"]))
            if _rf:
                import os as _os
                _pf = _os.path.splitext(_rf)[0] + "_proxy.mp4"
                if not _os.path.exists(_pf):
                    # NEVER fall back to the raw proxy here. This used to do
                    # exactly that, silently, and the consequence is the worst
                    # one this pipeline has: redact.json existed, render_pieces
                    # honoured it, every gate passed - and every PREVIEW the
                    # presenter reviewed showed the UNREDACTED footage, because
                    # only the master path had a redacted source to read. The presenter
                    # reported real client names and email addresses on screen
                    # in a build whose redaction was, in fact, correct.
                    # A missing privacy artifact is fatal, not a shrug
                    # (lessons 25, 90, 159).
                    raise SystemExit(
                        f"redact.json covers clip {vclip} but the proxy-sized "
                        f"copy is missing:\n    {_pf}\n"
                        f"Build it, or the preview shows the unredacted frames:\n"
                        f"    ffmpeg -i {_rf} -vf scale=960:-2 -r 25 "
                        f"-c:v h264_videotoolbox -b:v 3M -an {_pf}")
                cmd = ["ffmpeg", "-v", "error", "-y",
                       "-ss", f"{vstart - _ra:.3f}", "-i", _pf]
                _redacted_v = True
            else:
                cmd = ["ffmpeg", "-v", "error", "-y",
                       "-ss", f"{vstart:.3f}", "-i", f"{PROXY}/{vclip}.mp4"]
        if vclip != j["clip"]:
            # input 1 is the speaker's own clip: its audio always, and for a
            # full-frame animation its video too, for the face bubble.
            cmd += ["-ss", f"{a:.3f}", "-i", f"{PROXY}/{j['clip']}.mp4"]
            if not j.get("vfile"):
                cmd += ["-map", "0:v:0", "-map", "1:a:0"]
        elif _redacted_v:
            # A REDACTED RENDER CARRIES NO AUDIO. Both redaction tools write
            # video-only files (`-an`), as does the skill's blur template, so
            # the sound has to come from the untouched proxy as a second input.
            # This branch had never executed: until a MAIN piece needed
            # redacting, redact.json only ever reached the b-roll path, which
            # already takes its audio from input 1. The result was ffmpeg
            # exiting on "Error parsing options" at piece 0000 with no clue why.
            off = _av_offset(j["clip"])
            cmd += ["-ss", f"{max(0.0, a - off):.3f}", "-i", f"{PROXY}/{j['clip']}.mp4",
                    "-map", "0:v:0", "-map", "1:a:0"]
        else:
            off = _av_offset(j["clip"])
            if abs(off) > 0.001:
                # hold the audio back to meet a late picture: read it from
                # earlier in the SAME source as a second input
                cmd += ["-ss", f"{max(0.0, a - off):.3f}", "-i", f"{PROXY}/{j['clip']}.mp4",
                        "-map", "0:v:0", "-map", "1:a:0"]
            else:
                cmd += ["-map", "0:v:0", "-map", "0:a:0"]
        if j.get("vfile"):
            vf = f"fps={FPS},scale={W}:{H},setsar=1"
        elif j.get("crop"):
            # same framed punch-in as the master, scaled to the preview frame
            # THE FACTOR IS THE SOURCE'S OWN WIDTH, NOT A NUMBER.
            #
            # A crop is written in SOURCE pixels and the preview cuts from a
            # 960-wide proxy, so the two are related by the proxy's scale - and
            # that was hardcoded to 3472, the screen-recording width of the
            # video this path was written for. On a 3836-wide capture every
            # crop lands 10% off, on a 3840-wide camera 11%, and nothing
            # reports it: the master crops correctly from the original, so the
            # two builds simply frame the shot differently and only
            # compare_builds can see it. Exactly lessons 25's hardcoded clip
            # list, and lessons 122's preview/master gap, in one line.
            _sw = _native_width(j.get("vclip") or j["clip"])
            cx, cy, w0 = [v * W / _sw for v in j["crop"]]
            wexpr = f"({w0:.1f})-({w0*0.06:.2f})*min(t/{max(0.4,dur):.3f}\\,1)"
            vf = (f"fps={FPS},scale={W}:-2,crop=w='{wexpr}':h='({wexpr})*9/16'"
                  f":x='{cx:.1f}-ow/2':y='{cy:.1f}-oh/2',scale={W}:{H},setsar=1")
        else:
            # The master's _vf_plain, in preview coordinates. A proxy is a pure
            # downscale of its source (scale=960:-2), so one expression covers a
            # 16:9 camera clip and a 3472x2160 screen recording alike: widen by
            # the punch factor, then centre-crop back to frame.
            #
            # EXCEPT THAT IT DOES NOT, AND THE MASTER ALREADY KNEW. A source
            # that is ALREADY the master width but SHORT of 16:9 -- Screen
            # Studio writes 3840x2152 -- cannot be cropped back to frame: the
            # proxy is 960x538 and `crop=960:540` is 2px taller than its own
            # input, so ffmpeg refuses with "Invalid too big or non positive
            # size" and the preview writes nothing at all. render_pieces._vf_plain
            # has branched on the measured native width since lessons 25 and
            # stretches those to the frame; this path never got the branch, so
            # the two programs conformed the same clip differently -- which is
            # lessons 122 and 158 exactly, caught here only because the
            # mismatch happened to be fatal rather than silent.
            _s = PUNCH if j.get("punch") else 1.0
            _ow = int(W * _s / 2) * 2
            if _native_width(j.get("vclip") or j["clip"]) == MASTER_W:
                if _s == 1.0:
                    vf = f"fps={FPS},scale={W}:{H},setsar=1"
                else:
                    vf = (f"fps={FPS},scale={int(W * _s / 2) * 2}:{int(H * _s / 2) * 2},"
                          f"crop={W}:{H},setsar=1")
            else:
                vf = f"fps={FPS},scale={_ow}:-2,crop={W}:{H},setsar=1"
        if (j.get("speed", 1.0) or 1.0) != 1.0:
            vf += f",setpts=PTS/{j['speed']},fps={FPS}"
        pan = _fold(j["clip"])
        cmd += ["-t", f"{dur:.3f}"]
        if j.get("vfile"):
            # A full-frame animation removes the speaker entirely, and 20 seconds
            # with no face is a long time to hold in an opening. Composite the
            # live camera at this exact timeline moment into a circle, so the
            # lips still match the voice. Input 1 is already the camera clip,
            # mapped for its audio, so it costs no extra decode.
            _rect = _bubble_rect(j)
            if _rect == "none":
                # picture from the animation, sound still from the camera clip
                cmd += ["-vf", vf, "-map", "0:v:0", "-map", "1:a:0"]
            else:
                _src = None if _picture_is_face(j) else _source_bubble(j)
                cmd += ["-filter_complex", _bubble_filter(vf, _rect, _src),
                        "-map", "[v]", "-map", "1:a:0"]
        else:
            cmd += ["-vf", vf]
        cmd += ["-fps_mode", "cfr",
                "-af", f"{pan},aresample=48000,apad",
                "-c:v", "libx264", "-crf", "26", "-preset", "ultrafast",
                "-pix_fmt", "yuv420p", "-c:a", "pcm_s16le", dst]
        run(cmd)
        open(sigf, 'w').write(sig)

    lst = f"{WORK}/pv.txt"
    with open(lst, "w") as fh:
        for j in pieces:
            fh.write(f"file '{seg}/{j['i']:04d}.mp4'\n")

    vid = f"{WORK}/pv_video.mp4"
    run(["ffmpeg", "-v", "error", "-y", "-f", "concat", "-safe", "0",
         "-i", lst, "-c", "copy", vid])

    # audio built from these same segments, so picture and sound can never
    # come from different versions of the cut
    pav = f"{WORK}/pv_audio.wav"
    # LEVEL ONLY, NO VOICE PROCESSING.
    #
    # The presenter's instruction: "maybe remove all voice/audio editing, only audio level
    # adjustment if any, but not muffling or whatever."
    #
    # What used to be here and is gone: highpass=f=75, adeclip, a -2.2 dB bell
    # at 210, a +1.6 dB bell at 3200, deesser, afftdn=nf=-50 and
    # acompressor=2.8:1:makeup=2. Each one was added to fix something real and
    # measured, and together they are the reason the film did not sound like the
    # room: a denoiser smears consonants, a compressor plus makeup gain raises
    # the floor it is then asked to hide, and two bells at 210 and 3200 are a
    # tilt whether or not the fit was right. The presenter heard the result as muffled, and
    # a chain nobody asked for is not worth defending.
    #
    # loudnorm and alimiter stay because they are the level adjustment, not an
    # edit: one puts the film at -14 LUFS so it matches every other upload, the
    # other stops a transient clipping. THE SAME TWO FILTERS IN THE SAME ORDER
    # IN preview.py AND assemble.py, or the 4K does not sound like the preview
    # the presenter approved.
    vchain = _voice_chain("loudnorm=I=-14:TP=-1.0:LRA=9,alimiter=limit=0.97")
    run(["ffmpeg", "-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", lst,
         "-vn", "-af", vchain, "-ac", "2", "-ar", "48000",
         "-c:a", "pcm_s16le", pav])

    # graphics, scaled to the preview frame
    # OVERLAYS ARE COMPOSITED BY finish.py, NOT HERE - WHEN THAT PATH IS IN USE.
    #
    # work/overlay_plan.json is written by sound.py as a SOUND artifact (so a
    # card can get a shutter cue) and read by the placement gate. preview.py
    # treated it as a compositing plan, so on any project that also runs
    # finish.py every alpha overlay was drawn TWICE - once here and once there.
    # It does not look broken, it looks slightly wrong: each semi-transparent
    # plate is laid over itself, so it renders denser than designed. Measured on
    # one frame, the list plate came out at luma 46.6 against the 53.3 it was
    # drawn at.
    #
    # overlays.json only exists on the finish.py path, so its presence is the
    # signal. Projects that predate it keep the old behaviour.
    _pp = f"{WORK}/overlay_plan.json"
    _finish_owns = os.path.exists(f"{ROOT}/overlays.json")
    plan = [] if _finish_owns else (
        json.load(open(_pp))["plan"] if os.path.exists(_pp) else [])
    if _finish_owns:
        print("  overlays: left to finish.py (overlays.json present)")
    inputs, parts, base = ["-i", vid], [], "0:v"
    k = 1
    for i, p in enumerate(plan):
        f = f"{WORK}/overlays/{p['name']}.mov"
        if not os.path.exists(f):
            continue
        d = float(run(["ffprobe", "-v", "error", "-show_entries", "format=duration",
                       "-of", "csv=p=0", f]).stdout)
        inputs += ["-i", f]
        sx, sy = p["x"] * W // 3840, p["y"] * H // 2160
        # PREMULTIPLY BEFORE SCALING. `scale` interpolates R, G, B and A
        # independently, and every transparent pixel of an alpha layer
        # carries RGB=(0,0,0). Downscaling 3840 -> 960 averages 16 source
        # pixels, most of them transparent black near a glyph edge, so the
        # colour is dragged toward black while alpha stays partly opaque:
        # a black halo the master does not have, in the build the presenter reviews.
        # In PREMULTIPLIED space transparent-black is the correct identity,
        # so the interpolation is right. yuva444p, not 420: subsampling the
        # chroma of an alpha layer bleeds the same black one pixel out.
        parts.append(f"[{k}:v]format=rgba,premultiply=inplace=1,"
                     f"scale={W}*iw/3840:-2:flags=bicubic,"
                     f"unpremultiply=inplace=1,format=yuva444p,"
                     f"setpts=PTS-STARTPTS+{p['t']}/TB[o{i}];")
        parts.append(f"[{base}][o{i}]overlay={sx}:{sy}:"
                     f"enable='between(t,{p['t']:.3f},{p['t']+d:.3f})':"
                     f"eof_action=pass:repeatlast=0[b{i}];")
        base = f"b{i}"
        k += 1
    fc = "".join(parts).rstrip(";")

    cmd = ["ffmpeg", "-v", "error", "-stats", "-y"] + inputs + \
          ["-i", pav]
    if fc:
        cmd += ["-filter_complex", fc, "-map", f"[{base}]"]
    else:
        cmd += ["-map", "0:v"]
    cmd += ["-map", f"{k}:a", "-c:v", "libx264", "-crf", "24",
            "-preset", "veryfast", "-pix_fmt", "yuv420p",
            "-c:a", "aac", "-b:a", "160k", "-movflags", "+faststart", OUT]
    run(cmd)
    dur = float(run(["ffprobe", "-v", "error", "-show_entries", "format=duration",
                     "-of", "csv=p=0", OUT]).stdout)
    m, s = divmod(dur, 60)
    print(f"PREVIEW READY  {int(m)}:{s:05.2f}  {os.path.getsize(OUT)/1e6:.0f} MB")
    print(OUT)


if __name__ == "__main__":
    main()
