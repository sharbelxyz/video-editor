#!/usr/bin/env python3
"""
Cut every piece of the tightened EDL to its own normalised file.

Master format is 3840x2160 at 50fps. Camera clips are already 4K 25p and
double cleanly to 50. The Screen Studio recordings are 3472x2160 at 60, so
they are scaled to fill the width and centre cropped, which keeps the frame
full instead of pillarboxed.

Camera pieces alternate between a flat framing and a 4 percent punch in, so
the silence-collapse jump cuts read as deliberate cuts rather than glitches.
"""
import hashlib
import json, os, subprocess, sys, cv2, numpy as np

ROOT = os.environ.get("EDIT_ROOT") or sys.exit(
    "EDIT_ROOT not set. Refusing to guess: a silent default here operates on\n"
    "the WRONG PROJECT, and ~/video-edit/current has never existed.")
if not os.path.isdir(ROOT):
    raise SystemExit(f"EDIT_ROOT not set or missing: {ROOT}")
SRC = next((os.path.join(ROOT, "raw", d) for d in sorted(os.listdir(f"{ROOT}/raw"))
            if os.path.isdir(os.path.join(ROOT, "raw", d))), f"{ROOT}/raw")
PIECES = f"{ROOT}/work/pieces"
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

W, H, FPS = 3840, 2160, 50
PUNCH = 1.045

# Which clips need their mic folded to centre is MEASURED per video by
# tools/channels.py, never assumed: the affected clip numbers change per shoot.
def _channels():
    p = f"{ROOT}/channels.json"
    return json.load(open(p)) if os.path.exists(p) else {}


CHANNELS = _channels()

EXT = {}                             # clip number -> actual filename


def find_sources():
    for f in os.listdir(SRC):
        if f.lower().endswith((".mp4",)):
            n = os.path.splitext(f)[0]
            if n.isdigit():
                EXT[int(n)] = f


def is_camera(clip, t):
    """Screen Studio frames have a bright blue wallpaper border; camera does not."""
    cap = cv2.VideoCapture(f"{SRC}/{EXT[clip]}")
    cap.set(cv2.CAP_PROP_POS_MSEC, t * 1000)
    ok, fr = cap.read()
    cap.release()
    if not ok:
        return False
    patch = fr[0:160, 0:160].astype(np.int16)      # top-left corner, BGR
    blue = patch[:, :, 0].mean() - patch[:, :, 2].mean()
    return bool(blue < 12)                          # camera walls are warm


def vf_for(clip, camera, punch, speed=1.0, crop=None, dur=None):
    """crop is (centre_x, centre_y, start_width) in source pixels: a framed
    punch-in that also drifts 6 percent closer across the shot, so a cutaway
    reads as deliberate camera move rather than a still."""
    if crop:
        cx, cy, w0 = crop
        d = max(0.4, dur or 1.5)
        wexpr = f"({w0})-({w0}*0.06)*min(t/{d:.3f}\\,1)"
        return (f"fps={FPS},crop=w='{wexpr}':h='({wexpr})*9/16'"
                f":x='{cx}-ow/2':y='{cy}-oh/2',"
                f"scale={W}:{H},setsar=1,tpad=stop_mode=clone:stop_duration=1")
    return _vf_plain(clip, camera, punch, speed)


_WIDTH = {}


def _native_width(clip):
    """Measured pixel width of a source clip."""
    if clip not in _WIDTH:
        _WIDTH[clip] = int(subprocess.run(
            ["ffprobe", "-v", "error", "-select_streams", "v:0",
             "-show_entries", "stream=width", "-of", "csv=p=0",
             f"{SRC}/{EXT[clip]}"], capture_output=True, text=True).stdout.strip())
    return _WIDTH[clip]


def _vf_plain(clip, camera, punch, speed=1.0):
    scale = PUNCH if punch else 1.0
    pad = "tpad=stop_mode=clone:stop_duration=1"
    # a speed ramp keeps screen navigation visible instead of cutting it away
    ramp = f",setpts=PTS/{speed},fps={FPS}" if speed and speed != 1.0 else ""
    # Branch on the clip's MEASURED width, not on a list of clip numbers. The
    # list here was carried from a previous video, where the camera happened to
    # be clips 2/3/5/7/16. It survived only because both branches happen to be
    # equivalent for a 16:9 source; on anything else it silently reframes.
    if _native_width(clip) == W:
        # already the master width
        if scale == 1.0:
            return f"fps={FPS},scale={W}:{H},setsar=1,{pad}{ramp}"
        return (f"fps={FPS},scale={int(W*scale/2)*2}:{int(H*scale/2)*2},"
                f"crop={W}:{H},setsar=1,{pad}{ramp}")
    # 3472x2160 screen recording, or camera framed inside one
    ow = int(W * scale / 2) * 2
    return (f"fps={FPS},scale={ow}:-2,crop={W}:{H},setsar=1,{pad}{ramp}")


def q(t):
    """Snap to a whole frame at the master rate."""
    return round(t * FPS) / FPS


# ---- face bubble -----------------------------------------------------------
# Identical to preview.py. The speaker never leaves the frame: a full-frame
# animation carries a circular cut of the live camera at the same timeline
# moment, bottom right. Fractions of frame width, never pixels, so the preview
# and this master place it in the same spot. See lessons.md item 28, and item 25
# for why this has to exist in BOTH cutters.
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


def main():
    find_sources()
    os.makedirs(PIECES, exist_ok=True)

    cached = f"{ROOT}/work/pieces.json"
    if os.path.exists(cached):
        jobs = json.load(open(cached))
        print(f"reusing piece table: {len(jobs)} pieces")
        # `cam` is only computed when building from an EDL. A table produced by
        # seed_pieces -> recut -> add_broll has no such field, so derive it here
        # rather than KeyError several hundred lines later.
        if jobs and "cam" not in jobs[0]:
            cam_run = 0
            for j in jobs:
                c = is_camera(j["clip"], j["a"] + min(0.3, (j["b"] - j["a"]) / 2))
                cam_run = cam_run + 1 if c else 0
                j["cam"] = c
                j.setdefault("punch", c and (cam_run % 2 == 0))
                j.setdefault("note", "")
            print(f"  derived cam for {len(jobs)} pieces "
                  f"({sum(1 for j in jobs if j['cam'])} camera)")
        if any(j.get("speed", 1.0) != 1.0 for j in jobs):
            render(jobs)
            return
    else:
        edl = json.load(open(f"{ROOT}/work/edl_tight.json"))
        jobs, idx, cam_run = [], 0, 0
        for seg in edl:
            clip = seg["clip"]
            for a, b in seg["pieces"]:
                cam = is_camera(clip, a + min(0.3, (b - a) / 2))
                cam_run = cam_run + 1 if cam else 0
                jobs.append({"i": idx, "clip": clip, "a": a, "b": b, "cam": cam,
                             "punch": cam and (cam_run % 2 == 0), "note": seg["note"]})
                idx += 1

    # Quantise every cut to a whole master frame. Without this the video is
    # rounded up to a frame boundary while the audio keeps its exact length,
    # and ~21ms of drift per cut accumulated into 6 seconds of desync.
    # Clamp to the source, otherwise the EDL's tail padding can run past the end
    # of a take: the video simply stops while apad keeps filling the audio, and
    # the piece ends up short of frames. The overrun is padded silence, so
    # trimming it costs nothing.
    srcdur = {}
    for n, f in EXT.items():
        srcdur[n] = float(subprocess.run(
            ["ffprobe", "-v", "error", "-show_entries", "format=duration",
             "-of", "csv=p=0", f"{SRC}/{f}"],
            capture_output=True, text=True).stdout.strip())

    clamped = 0
    for j in jobs:
        j["a"] = q(j["a"])
        limit = q(srcdur[j["clip"]] - 1.0 / FPS)
        b = q(j["b"])
        if b > limit:
            b = limit
            clamped += 1
        j["b"] = b
        if j["b"] - j["a"] < 2 / FPS:
            j["b"] = j["a"] + 2 / FPS
    if clamped:
        print(f"clamped {clamped} pieces to the end of their source clip")

    print(f"{len(jobs)} pieces, {sum(1 for j in jobs if j['cam'])} camera, "
          f"all cuts snapped to 1/{FPS}s")
    json.dump(jobs, open(cached, "w"), indent=2)

    render(jobs)


_CH = None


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


def _fold(clip):
    """Per-clip channel fold, from MEASURED levels in channels.json.

    Cameras often record the mic to one channel only, so a clip has to be folded
    from whichever side actually carries the voice. Never assume: measure with
    channels.py and read the result here.
    """
    global _CH
    if _CH is None:
        p = f"{ROOT}/channels.json"
        if not os.path.exists(p):
            raise SystemExit("channels.json missing; run tools/channels.py first")
        _CH = json.load(open(p))
    side = _CH.get(str(clip), "both")
    if side == "right":
        pan = "pan=stereo|c0=c1|c1=c1"
    elif side in ("left", "mono"):
        # MUST MATCH preview._fold. "mono" is a one-channel source (Screen
        # Studio records this way); c0 is the only channel, so the filter is
        # the same as "left" but the label does not invent a side.
        pan = "pan=stereo|c0=c0|c1=c0"
    else:
        pan = "pan=stereo|c0=0.5*c0+0.5*c1|c1=0.5*c0+0.5*c1"
    g = _clip_gain(clip)
    return f"{pan},volume={g:+.2f}dB" if abs(g) >= 0.05 else pan


def _picture_source(j):
    """The file this piece's PICTURE comes from, and the seek into it.

    One function, because "which file" is asked in two places that MUST agree:
    the ffmpeg command, and the piece signature. Redaction substitutes a file,
    so a signature that does not include this answer will happily keep a piece
    rendered before the blur existed - the leak surviving the fix.
    """
    if j.get("vfile"):
        return j["vfile"], j.get("vo", 0.0)
    vc = j.get("vclip") or j["clip"]
    vs = j["va"] if j.get("vclip") else j["a"]
    rf, ra = _redact_for(vc, vs, vs + (j["b"] - j["a"]))
    if rf:
        return rf, vs - ra
    return f"{SRC}/{EXT[vc]}", vs


def render(jobs):
    for j in jobs:
        out = f"{PIECES}/{j['i']:04d}.mov"
        # Same content-addressed key as preview.py. An existence-only check here
        # is worse than in preview: this is the 4K MASTER, so a stale piece ships.
        _vf = j.get("vfile")
        _vstat = None
        if _vf and os.path.exists(_vf):
            _st = os.stat(_vf)
            _vstat = [int(_st.st_size), int(_st.st_mtime)]
        # the PICTURE SOURCE, which redaction can substitute. Without this a
        # piece rendered from the raw file survives redact.json gaining a
        # window, and the master ships the leak the preview does not have.
        _psrc = _picture_source(j)[0]
        _pstat = None
        if os.path.exists(_psrc):
            _ps = os.stat(_psrc)
            _pstat = [_psrc, int(_ps.st_size), int(_ps.st_mtime)]
        _ovsig = []
        _ovd = f"{ROOT}/work/overlays"
        if os.path.isdir(_ovd):
            for _f in sorted(os.listdir(_ovd)):
                if _f.endswith(".mov"):
                    _s2 = os.stat(os.path.join(_ovd, _f))
                    _ovsig.append([_f, int(_s2.st_size), int(_s2.st_mtime)])
        sig = hashlib.sha1(json.dumps(
            [j, _bubble_rect(j), _vstat, _pstat, _ovsig], sort_keys=True, default=str
        ).encode()).hexdigest()[:16]
        sigf = f"{PIECES}/{j['i']:04d}.sig"
        if (os.path.exists(out) and os.path.getsize(out) > 10000
                and os.path.exists(sigf) and open(sigf).read().strip() == sig):
            continue
        clip, a, b = j["clip"], j["a"], j["b"]

        speed = j.get("speed", 1.0) or 1.0
        dur = (b - a) / speed

        # A full frame animation stands in for the picture. "vo" is how far into
        # that animation THIS piece starts: a b-roll span is split across the cut
        # pieces under it, and without the seek every fragment replays the scene
        # from frame zero, so a 13s animation restarts four times and reads as
        # constant flickering. See lessons.md item 22.
        if j.get("vfile"):
            # input 1 is the speaker's own clip: audio, and picture for the
            # face bubble composited over the animation.
            cmd = ["ffmpeg", "-v", "error", "-y",
                   "-ss", f"{j.get('vo', 0.0):.4f}", "-i", j["vfile"],
                   "-ss", f"{a:.4f}", "-i", f"{SRC}/{EXT[clip]}"]
        # a b-roll piece keeps this clip's audio but takes picture from another
        elif j.get("vclip"):
            # THE REDACTION QUESTION IS ABOUT THE PICTURE CLIP, NOT THE AUDIO
            # ONE. This branch used to read the raw file unconditionally, and
            # the `elif _redact_for(clip, ...)` below it could never fire for a
            # cutaway because this branch already matched. A clip that appears
            # ONLY as b-roll - which is exactly how a screen recording of client
            # data appears - therefore shipped unblurred in the 4K master while
            # preview.py, which asks about `vclip`, showed it blurred and got
            # approved. preview.py's own comment says the blur must be "visible
            # in the REVIEW, not first in the 4K"; the master was the half that
            # never got the fix. See lessons 288.
            _vsrc, _vseek = _picture_source(j)
            cmd = ["ffmpeg", "-v", "error", "-y",
                   "-ss", f"{_vseek:.4f}", "-i", _vsrc,
                   "-ss", f"{a:.4f}", "-i", f"{SRC}/{EXT[clip]}",
                   "-map", "0:v:0", "-map", "1:a:0"]
        # a redacted render stands in for the raw footage inside its window
        elif _redact_for(clip, a, b)[0]:
            cmd = ["ffmpeg", "-v", "error", "-y",
                   "-ss", f"{a - _redact_for(clip, a, b)[1]:.4f}",
                   "-i", _redact_for(clip, a, b)[0],
                   "-ss", f"{a:.4f}", "-i", f"{SRC}/{EXT[clip]}",
                   "-map", "0:v:0", "-map", "1:a:0"]
        else:
            off = _av_offset(clip)
            if abs(off) > 0.001:
                cmd = ["ffmpeg", "-v", "error", "-y",
                       "-ss", f"{a:.4f}", "-i", f"{SRC}/{EXT[clip]}",
                       "-ss", f"{max(0.0, a - off):.4f}", "-i", f"{SRC}/{EXT[clip]}",
                       "-map", "0:v:0", "-map", "1:a:0"]
            else:
                cmd = ["ffmpeg", "-v", "error", "-y",
                       "-ss", f"{a:.4f}", "-i", f"{SRC}/{EXT[clip]}",
                       "-map", "0:v:0", "-map", "0:a:0"]

        # -t on the output trims BOTH streams to the same length; apad
        # guarantees the audio reaches it. That is what locks A/V together.
        if speed != 1.0:
            # the ramped stretches are silence by construction, so the audio is
            # replaced rather than pitch shifted
            cmd = [c for c in cmd if c not in ("-map",)]
            cmd = ["ffmpeg", "-v", "error", "-y",
                   "-ss", f"{a:.4f}", "-i", f"{SRC}/{EXT[clip]}",
                   "-f", "lavfi", "-i", "anullsrc=r=48000:cl=stereo",
                   "-map", "0:v:0", "-map", "1:a:0"]
        cmd += ["-t", f"{dur:.4f}"]
        if j.get("vfile"):
            _rect = _bubble_rect(j)
            _vf_anim = f"fps={FPS},scale={W}:{H},setsar=1"
            if _rect == "none":
                # picture from the animation, sound still from the camera clip
                cmd += ["-vf", _vf_anim, "-map", "0:v:0", "-map", "1:a:0"]
            else:
                _src = None if _picture_is_face(j) else _source_bubble(j)
                cmd += ["-filter_complex", _bubble_filter(_vf_anim, _rect, _src),
                        "-map", "[v]", "-map", "1:a:0"]
        else:
            cmd += ["-vf", vf_for(j.get("vclip") or clip,
                                  False if j.get("vclip") else j["cam"],
                                  j["punch"], speed, j.get("crop"), dur)]
        cmd += ["-fps_mode", "cfr",
                "-af", (_fold(clip) + ","
                        + "aresample=48000:async=1,apad"),
                # tune=film keeps the deblocking filter from scrubbing sensor
                # grain. Without it the flat walls lost 85% of their texture and
                # block edges became visible as banding.
                "-c:v", "libx264", "-crf", "16", "-preset", "fast",
                "-tune", "film", "-x264-params", "aq-mode=3",
                "-pix_fmt", "yuv420p",
                "-c:a", "pcm_s16le", "-ar", "48000", "-ac", "2",
                "-video_track_timescale", str(FPS * 1000), out]

        r = subprocess.run(cmd, capture_output=True, text=True)
        if r.returncode != 0:
            print(f"FAIL piece {j['i']} clip {clip} {a}-{b}\n{r.stderr[:400]}")
            sys.exit(1)
        if j["i"] % 20 == 0:
            print(f"  piece {j['i']}/{len(jobs)}", flush=True)

    print("all pieces rendered")


if __name__ == "__main__":
    main()
