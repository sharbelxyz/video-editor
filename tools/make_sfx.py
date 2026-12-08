#!/usr/bin/env python3
"""
Place the sound-effect layer, then mix it under the voice.

Four rules, which is what separates a designed soundtrack from a peppered one:

1. MOTIVATED ONLY. A cue marks a visual event - a card landing, a b-roll
   entering, the roadmap arriving. Nothing is placed for texture.
2. SOUND LEADS PICTURE. Every cue fires LEAD_FRAMES before its visual. Perfectly
   aligned audio reads as late, because the ear resolves an transient faster
   than the eye resolves a cut.
3. DUCKED UNDER THE VOICE. Sidechain compression keyed on the dialogue, so the
   layer sits 18-24 dB down whenever the presenter is speaking and comes up in
   the gaps. Never a static mix.
4. ONE SOUND PER ROLE. Alternating variants was wrong: at nine cues in fifteen
   seconds the hook is a RHYTHM, and a rhythm needs the same sound every time.
   Two different page turns read as unstable, not as varied. Variants only help
   when cues are far enough apart to be heard as separate events, which in
   practice is almost never within a single sequence.

Reads `graphics.json`, `broll.json` and the piece table; writes `sfx.json` (the
placement, auditable before rendering) and `work/sfx_bed.wav`.
"""
import json, math, os, subprocess, sys

ROOT = os.environ.get("EDIT_ROOT") or sys.exit(
    "EDIT_ROOT not set. Refusing to guess: a silent default here operates on\n"
    "the WRONG PROJECT, and ~/video-edit/current has never existed.")
WORK = f"{ROOT}/work"
SFX = f"{ROOT}/sfx"
FPS = 50
LEAD_FRAMES = 2          # cue fires this many frames BEFORE its visual
SR = 48000

# role -> gain in dB relative to the bed. Set per role, not per file, so the
# palette stays balanced when a file is swapped.
# dB relative to a PEAK-NORMALISED cue. Normalising first is what makes these
# numbers meaningful: library samples vary by 20 dB or more in inherent
# loudness, so a raw gain per role produces an inconsistent mix.
# Callouts use the same sound as cards but need more level: they land while the
# presenter is talking, and at the card gain the sidechain buries them.
# A keystroke plays hundreds of times, so it sits far lower than any cue that
# marks a single event. It is texture under an animation, not an accent.
GAIN = {"camera1": -6.0, "camera2": 0.0, "callout": -1.0, "key": -24.0,
        # A soft tick for animations whose items land faster than a camera
        # shutter can breathe. The agenda drops a box every 0.30s; at the
        # shutter's 0.35s minimum gap most of them were being DEDUPED away
        # (ten boxes, four sounds) and the ones that survived read as too
        # heavy for what is a light, fast build.
        "tick": -15.0,
        # the glass UI palette (assets/sfx/README-glass.md): event sounds,
        # mixed under the voice; impacts and whooshes a touch lower than pops
        "pop": -9.0, "select": -14.0, "send": -11.0, "receive": -8.0,
        "glasswhoosh": -13.0, "whip": -12.0, "shimmer": -14.0,
        "impact": -10.0, "success": -12.0, "error": -13.0}

# Roadmap pin arrivals, in timeline seconds. A pin landing is a visual event and
# earns a sound; without one the roadmap animates silently while everything
# around it is scored.
def _anim_beats():
    """Per-animation internal beats, so EVERY item that lands gets a cue.

    A single cue at the start of an animation is wrong for anything that builds:
    the presenter's note was exact - "for the fourth picture only a sound effect
    plays at the start but not when every item pops up on screen". A six-row
    list is six events, and a ten-box map is ten.

    This also replaces a hardcoded `PIN_TIMES` list of ten timecodes carried
    over from the PREVIOUS video's roadmap. Those landed on nothing here, and
    nothing complained, because a sound cue has no artifact to verify against  - 
    the same family as the section-count progress rail and the fifteen-waypoint
    roadmap. Beats now come from the project's own `anim_beats.json`:

        {"manualwork": [0.61, 2.28, ...], "roadmap": [0.35, 0.65, ...]}

    keyed by animation name, in seconds from the START of that animation's slot.
    The slot is found in broll.json (full-frame scenes) or the overlay plan
    (transparent overlays), so one file covers both paths.
    """
    import json as _j, os as _o
    bp = f"{ROOT}/anim_beats.json"
    if not _o.path.exists(bp):
        return []
    beats = _j.load(open(bp))
    starts = {}
    p = f"{ROOT}/broll.json"
    if _o.path.exists(p):
        for r in _j.load(open(p)):
            if isinstance(r, list) and len(r) >= 3 and str(r[2]).startswith("ANIM:"):
                starts[str(r[2])[5:]] = float(r[0])
    p = f"{WORK}/overlay_plan.json"
    if _o.path.exists(p):
        d = _j.load(open(p))
        for e in (d.get("plan", []) if isinstance(d, dict) else d):
            starts.setdefault(e.get("name"), float(e["t"]))
    out = []
    for name, spec in beats.items():
        if name not in starts:
            print(f"  !! anim_beats: no slot for {name!r}, skipped")
            continue
        # an entry is either a bare list of offsets, or {"beats": [...],
        # "role": "..."} when that animation wants its own sound
        offs = spec["beats"] if isinstance(spec, dict) else spec
        role = spec.get("role", "camera2") if isinstance(spec, dict) else "camera2"
        for o in offs:
            out.append((starts[name] + float(o), name, role))
    return sorted(out)


ANIM_BEATS = _anim_beats()


def seed_palette():
    """Copy the skill's default palette in when the project has no sounds yet,
    so a new video is scored without sourcing anything."""
    src = os.path.join(os.path.dirname(os.path.abspath(__file__)), "sfx")
    if not os.path.isdir(src):
        return
    os.makedirs(SFX, exist_ok=True)
    if any(f.endswith(".wav") for f in os.listdir(SFX)):
        return
    import shutil
    for f in sorted(os.listdir(src)):
        if f.endswith(".wav"):
            shutil.copy(os.path.join(src, f), os.path.join(SFX, f))
    print(f"  seeded default palette into {os.path.relpath(SFX, ROOT)}/")


# roles that are a re-voicing of another sound file
ALIAS = {"tick": "key"}


def variants(role):
    role = ALIAS.get(role, role)
    if not os.path.isdir(SFX):
        return []
    got = sorted(f for f in os.listdir(SFX)
                 if f.startswith(role) and f.endswith(".wav"))
    return [os.path.join(SFX, f) for f in got]


def load(name, default):
    p = f"{ROOT}/{name}"
    return json.load(open(p)) if os.path.exists(p) else default


def plan():
    """Every cue, with the visual event that earns it."""
    cues = []

    # Cards and callouts are PHRASE-ANCHORED in graphics.json; their resolved
    # timeline positions live in the overlay plan, which is what the renderer
    # actually used. Read the plan, never re-resolve.
    plan_p = f"{WORK}/overlay_plan.json"
    entries = []
    if os.path.exists(plan_p):
        d = json.load(open(plan_p))
        entries = d.get("plan", d) if isinstance(d, dict) else d

    # PER-VIDEO ROLE OVERRIDES (sfx_roles.json): {"card": "glasswhoosh"} re-voices
    # a built-in cue, null turns it off - for a video whose components emit
    # their own event cues (extra_cues.json) and would otherwise be doubled.
    _rp = f"{ROOT}/sfx_roles.json"
    ROLE = {"card": "camera1", "broll": "camera1"}
    if os.path.exists(_rp):
        ROLE.update(json.load(open(_rp)))
    ncard = 0
    for e in entries:
        t, kind = e.get("t"), e.get("kind")
        if t is None:
            continue
        if kind == "card" and ROLE["card"]:
            # EVERY card gets the same sound. Singling the first one out reads
            # as an inconsistency, not as an announcement - the viewer has no
            # way to know it was deliberate.
            cues.append({"t": float(t), "role": ROLE["card"],
                         "why": f"card {e.get('name')}"})
            ncard += 1
        elif kind in ("callout", "chip"):
            cues.append({"t": float(t), "role": "callout",
                         "why": f"{kind} {e.get('name')}"})

    # b-roll: a whoosh ON THE WAY IN only. A cue on the way out doubles the
    # count and reads as fussy.
    for r in load("broll.json", []):
        if isinstance(r, list) and len(r) >= 3:
            label = str(r[2])
            # no cue on the roadmap entry itself: the riser was doing nothing
            # for it and the pin taps carry the sequence instead
            if "topomap" in label:
                continue
            if not ROLE["broll"]:
                continue
            cues.append({"t": float(r[0]), "role": ROLE["broll"], "why": f"broll {label}"})

    # one cue per item that lands, inside every animation that declares beats
    for t, name, role in ANIM_BEATS:
        cues.append({"t": float(t), "role": role, "why": f"{name} item"})

    # Animations that declare a cue get one at their start. Not every animation
    # wants a sound - the badges appear under continuous speech and would clutter
    # - so it is opt-in per entry in anims.json rather than automatic.
    ap = f"{ROOT}/anims.json"
    pp = f"{WORK}/overlay_plan.json"
    if os.path.exists(ap) and os.path.exists(pp):
        want = {a["name"]: a["cue"] for a in json.load(open(ap)) if a.get("cue")}
        d = json.load(open(pp))
        for e in (d.get("plan", []) if isinstance(d, dict) else d):
            if e.get("name") in want:
                cues.append({"t": float(e["t"]), "role": want[e["name"]],
                             "why": f"anim {e['name']}"})

    # keystrokes, one per character, on the frames the characters appear
    kp = f"{ROOT}/anim_keys.json"
    if os.path.exists(kp):
        for t in json.load(open(kp)):
            cues.append({"t": float(t), "role": "key", "why": "keystroke"})

    # Absolute-time cues, for anything composited AFTER the b-roll plan and so
    # having no slot in it - the comment/like/subscribe overlays are the case
    # this was written for. [{"t": 123.4, "role": "camera2", "why": "..."}]
    xp = f"{ROOT}/extra_cues.json"
    if os.path.exists(xp):
        for e in json.load(open(xp)):
            cues.append({"t": float(e["t"]), "role": e.get("role", "camera2"),
                         "why": e.get("why", "extra cue")})

    cues.sort(key=lambda c: c["t"])

    # Never two cues within 0.7s - that is a stutter, not an accent.
    # The stutter guard is PER ROLE: two of the same sound inside the gap is a
    # stutter; a "send" and the "receive" half a second later is a conversation,
    # and a global guard silently ate the reply. Different roles only need to
    # clear each other by 0.12s.
    out, last = [], {}
    for c in cues:
        gap = {"key": 0.0, "tick": 0.10, "select": 0.10, "camera2": 0.35, "pop": 0.18,
               "error": 0.2, "success": 0.2}.get(c["role"], 0.7)
        if c["t"] - last.get(c["role"], -9) < gap:
            continue
        if c["role"] != "key" and out and any(o["role"] != "key" and abs(c["t"] - o["t"]) < 0.12 for o in out[-4:]):
            continue
        out.append(c); last[c["role"]] = c["t"]

    # ONE file per role, always the same one - see rule 4.
    for c in out:
        v = variants(c["role"])
        c["file"] = v[0] if v else None
        c["t"] = round(max(0.0, c["t"] - LEAD_FRAMES / FPS), 3)
    return [c for c in out if c["file"]]


def build(cues, total):
    """Lay every cue onto a silent bed at its own gain."""
    if not cues:
        print("no cues placed - is sfx/ populated?"); return None
    inputs, filters, labels = [], [], []
    for i, c in enumerate(cues):
        inputs += ["-i", c["file"]]
        g = GAIN.get(c["role"], -8.0)
        filters.append(
            f"[{i}:a]aformat=sample_fmts=fltp:sample_rates={SR}:channel_layouts=stereo,"
            f"dynaudnorm=f=75:g=5:p=0.9,"          # even out the sample itself
            f"volume={g}dB,adelay={int(c['t']*1000)}|{int(c['t']*1000)}[s{i}]")
        labels.append(f"[s{i}]")
    fc = ";".join(filters) + ";" + "".join(labels) + \
         f"amix=inputs={len(cues)}:normalize=0:duration=longest[bed]"
    out = f"{WORK}/sfx_bed.wav"
    subprocess.run(["ffmpeg", "-v", "error", *inputs, "-filter_complex", fc,
                    "-map", "[bed]", "-t", str(total), "-ar", str(SR),
                    "-ac", "2", "-y", out], check=True)
    return out


def music_bed(total):
    """An optional licensed music bed, from $EDIT_ROOT/music.json.

    Kept OUT of the effects bed and mixed as its own layer, because the two want
    different treatment: an effect is a transient that only has to get out of
    the way of the next syllable, while music sits under speech continuously and
    needs deeper, slower ducking or it fights every sentence.

    music.json is a list of placements:
        [{"file": "hook.wav", "t": 0.0, "in": 0.0, "dur": 53.0,
          "gain": -21, "fade_in": 0.8, "fade_out": 3.0}]

    `t` is where it lands on the timeline, `in` is where to start inside the
    source file. Returns a wav the length of the film, or None.
    """
    spec = f"{ROOT}/music.json"
    if not os.path.exists(spec):
        return None
    places = json.load(open(spec))
    if not places:
        return None
    args, filt, labels = [], [], []
    for i, m in enumerate(places):
        src = m["file"]
        if not os.path.isabs(src):
            src = f"{ROOT}/music/{src}"
        if not os.path.exists(src):
            # NEVER a warning. A missing bed silently ships a film with no
            # music and every other stage still reports success, which on the
            # previous video reached the presenter as "you said you used
            # Mindscape but there is no hook music". Note the resolution rule:
            # a RELATIVE name resolves against $EDIT_ROOT/music/, NOT the shared
            # asset library, so a track downloaded to ~/video-edit/assets/music
            # has to be copied in (or named with an absolute path).
            raise SystemExit(
                f"\n!! music: {src} does not exist.\n"
                f"   music.json names {m['file']!r}; a relative name resolves\n"
                f"   against {ROOT}/music/. Copy the track there, or put an\n"
                f"   absolute path in music.json.")
        args += ["-i", src]
        fi, fo = float(m.get("fade_in", 0.8)), float(m.get("fade_out", 2.5))
        d = float(m["dur"])
        filt.append(
            f"[{len(labels)}:a]atrim=start={float(m.get('in', 0)):.3f}:"
            f"duration={d:.3f},asetpts=PTS-STARTPTS,"
            f"aformat=sample_fmts=fltp:sample_rates={SR}:channel_layouts=stereo,"
            f"volume={float(m.get('gain', -21)):.1f}dB,"
            f"afade=t=in:st=0:d={fi:.2f},afade=t=out:st={max(0, d - fo):.2f}:d={fo:.2f},"
            f"adelay={int(float(m['t']) * 1000)}|{int(float(m['t']) * 1000)}[m{i}]")
        labels.append(f"[m{i}]")
    if not labels:
        return None
    out = f"{WORK}/music_bed.wav"
    mixdown = ("".join(labels) + f"amix=inputs={len(labels)}:normalize=0,"
               if len(labels) > 1 else labels[0])
    chain = ";".join(filt) + ";" + (mixdown if len(labels) > 1 else f"{labels[0]}a" + "null,")
    chain += f"apad=whole_dur={total:.3f}[mus]"
    subprocess.run(["ffmpeg", "-v", "error", *args, "-filter_complex", chain,
                    "-map", "[mus]", "-t", f"{total:.3f}", "-ar", str(SR),
                    "-ac", "2", "-y", out], check=True)
    print(f"  music: {len(labels)} placement(s) -> {os.path.basename(out)}")
    return out


def mix(bed, total):
    """Sidechain the bed to the dialogue so it never competes with the voice."""
    # Take the voice from the VIDEO'S OWN track. Any separate wav on disk may
    # belong to a different build - pv_audio.wav was 2.02s shorter than the cut
    # it was mixed against, which drifts the audio out of lip sync. Extracting
    # from the delivered file makes desync structurally impossible.
    # (render_audio.wav is also wrong for a second reason: 16kHz MONO.)
    src_video = f"{ROOT}/out/PREVIEW.mp4"
    voice = f"{WORK}/voice_from_cut.wav"
    if os.path.exists(src_video):
        subprocess.run(["ffmpeg", "-v", "error", "-i", src_video, "-vn",
                        "-ar", str(SR), "-ac", "2", "-c:a", "pcm_s16le",
                        "-y", voice], check=True)
    else:
        voice = f"{WORK}/pv_audio.wav"
    sr_probe = subprocess.run(
        ["ffprobe", "-v", "error", "-select_streams", "a",
         "-show_entries", "stream=sample_rate,channels", "-of", "csv=p=0", voice],
        capture_output=True, text=True).stdout.strip()
    print(f"  voice source: {os.path.basename(voice)} ({sr_probe})")
    out = f"{WORK}/mix_with_sfx.wav"
    mus = music_bed(total)
    if mus:
        # Music gets its OWN duck - an effect ducks for a syllable, music has
        # to stay under a whole sentence without pumping up between words. But
        # deeper is not better: a 6:1 ratio at a 0.05 threshold ducked the bed
        # so hard it was inaudible whenever the presenter was talking, which in a hook is
        # always. 3.2:1 from a higher threshold leaves it present underneath.
        # apad ON THE OUTPUT, not just on the bed. Every merge in this graph
        # ends at its SHORTEST input, and `-t total` can only trim - it cannot
        # extend - so the mix came out 0.26s under the picture and finish.py
        # rejected it as stale. It was not stale; it was a filter-length
        # rounding of a few hundred milliseconds. Padding to infinity and then
        # trimming with -t makes the output exactly `total` by construction,
        # which is what the mix-covers-the-cut assertion is entitled to assume.
        subprocess.run([
            "ffmpeg", "-v", "error", "-i", voice, "-i", bed, "-i", mus,
            "-filter_complex",
            f"[0:a]aformat=sample_fmts=fltp:sample_rates={SR}:channel_layouts=stereo,"
            f"asplit=3[vo][k1][k2];"
            f"[1:a]aformat=sample_fmts=fltp:sample_rates={SR}:channel_layouts=stereo,"
            f"apad=whole_dur={total}[sfx];"
            f"[sfx][k1]sidechaincompress=threshold=0.12:ratio=2.2:attack=15:release=220:makeup=1[duck];"
            f"[2:a][k2]sidechaincompress=threshold=0.10:ratio=3.2:attack=12:release=360:makeup=1[mduck];"
            f"[vo][duck]amerge=inputs=2,pan=stereo|c0=c0+c2|c1=c1+c3[stage];"
            f"[stage][mduck]amerge=inputs=2,pan=stereo|c0=c0+c2|c1=c1+c3,"
            f"alimiter=limit=0.97:level=disabled,apad[m]",
            "-map", "[m]", "-t", str(total), "-ar", str(SR), "-ac", "2", "-y", out
        ], check=True)
        return out
    subprocess.run([
        "ffmpeg", "-v", "error", "-i", voice, "-i", bed, "-filter_complex",
        # split the voice: one copy is the mix, one is the sidechain key
        "[0:a]aformat=sample_fmts=fltp:sample_rates=%d:channel_layouts=stereo,asplit=2[vo][key];"
        # apad is NOT optional: amerge stops at its SHORTEST input, and the bed
        # ends after the last cue. Without this the voice - and therefore the
        # video - is truncated at the final sound effect.
        "[1:a]aformat=sample_fmts=fltp:sample_rates=%d:channel_layouts=stereo,"
        "apad=whole_dur=%s[sfx];"
        # 18-24 dB of ducking, fast attack so the cue is out of the way of the
        # first syllable, slow release so it does not pump back up mid-sentence
        "[sfx][key]sidechaincompress=threshold=0.12:ratio=2.2:attack=15:release=220:makeup=1[duck];"
        # amerge+pan, NOT amix: amix attenuates even with normalize=0 (measured
        # 3 dB down), which would quietly turn the whole video down just for
        # adding a sound layer. This sums the two exactly and leaves the
        # mastered voice at its own level.
        "[vo][duck]amerge=inputs=2,pan=stereo|c0=c0+c2|c1=c1+c3,"
        "alimiter=limit=0.97:level=disabled,apad[m]" % (SR, SR, total),
        "-map", "[m]", "-t", str(total), "-ar", str(SR), "-ac", "2", "-y", out
    ], check=True)
    return out


def _probe(path):
    out = subprocess.run(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration",
         "-of", "csv=p=0", path], capture_output=True, text=True).stdout.strip()
    return float(out) if out else None


def drop_orphans(cues):
    """A sound effect with nothing on screen is a noise, not an effect.

    THE PRESENTER'S NOTE, GIVEN FIVE TIMES: "you put a sound effect but there is no
    animation on screen, remove it bro". Cues are planned from the SCRIPT's
    beats, so a beat whose graphic was later moved or cut leaves its sound
    behind -- audible, unexplained, and impossible to spot in a waveform.

    Anything on screen counts: a full-frame scene, a cutaway, or an overlay.
    """
    import json as _json
    spans = []
    try:
        for a, b, src, *_ in _json.load(open(f"{ROOT}/broll.json")):
            spans.append((a, b))
    except Exception:
        pass
    try:
        for o in _json.load(open(f"{ROOT}/overlays.json")):
            spans.append((o["t"], o["t"] + o["dur"]))
    except Exception:
        pass
    if not spans:
        return cues
    keep, dropped = [], []
    for c in cues:
        t = c.get("t")
        if t is None or any(a - 0.25 <= t <= b for a, b in spans):
            keep.append(c)
        else:
            dropped.append(t)
    if dropped:
        print(f"dropped {len(dropped)} cue(s) with nothing on screen: "
              + ", ".join(f"{int(t // 60)}:{t % 60:05.2f}" for t in dropped[:10]))
    return keep


def main():
    # LENGTH COMES FROM THE DELIVERED CUT, exactly like the voice does.
    #
    # This used to size the whole mix from `render_audio.wav`, which is the
    # 16kHz mono transcription copy - the very file lesson 74 says not to mix
    # against. It is written once for alignment and then never updated, so
    # after a re-cut the bed was built to the OLD runtime and `-t total`
    # truncated the mix 2.68s short of the picture. The finish step's
    # mix-covers-the-cut assertion caught it (lessons 117), but only because
    # that assertion exists; before it, apad would have filled the difference
    # with silence and the film would simply have gone mute early.
    dur = _probe(f"{ROOT}/out/PREVIEW.mp4") or _probe(f"{WORK}/render_audio.wav")
    if dur is None:
        raise SystemExit("cannot determine the cut's duration")
    seed_palette()
    cues = plan()
    cues = drop_orphans(cues)
    json.dump(cues, open(f"{ROOT}/sfx.json", "w"), indent=1)
    per_min = len(cues) / (dur / 60)
    print(f"{len(cues)} cues over {dur/60:.1f} min  ({per_min:.1f}/min)")
    by = {}
    for c in cues:
        by[c["role"]] = by.get(c["role"], 0) + 1
    print("  " + "  ".join(f"{k}={v}" for k, v in sorted(by.items())))
    bed = build(cues, dur)
    if bed:
        m = mix(bed, dur)
        print(f"-> {os.path.relpath(m, ROOT)}")


if __name__ == "__main__":
    main()
