#!/usr/bin/env python3
"""
Build the master without re-encoding the whole film.

The pieces are already clean. A full second encode was what wrecked the flat
walls: its deblocking filter scrubbed the fine texture that hides block edges,
leaving them 5x stronger than their surroundings.

Only about 80 seconds of the runtime actually has a graphic on it. So the
pieces an overlay touches are re-encoded with the overlay composited, at a high
quality with tune=film to keep texture, and every other piece is copied through
untouched at first generation. Then the whole thing is concatenated by stream
copy and muxed with the mastered audio.
"""
import json, os, subprocess, sys, glob

ROOT = os.environ.get("EDIT_ROOT") or sys.exit(
    "EDIT_ROOT not set. Refusing to guess: a silent default here operates on\n"
    "the WRONG PROJECT, and ~/video-edit/current has never existed.")
if not os.path.isdir(ROOT):
    raise SystemExit(f"EDIT_ROOT not set or missing: {ROOT}")
SLUG = os.path.basename(ROOT.rstrip("/"))
WORK = f"{ROOT}/work"
OUT = f"{ROOT}/out/{SLUG}_4K.mp4"
BURN = f"{WORK}/burn"
FPS = 50


def run(cmd):
    r = subprocess.run(cmd, capture_output=True, text=True)
    if r.returncode != 0:
        print(" ".join(str(c) for c in cmd)[:500])
        print(r.stderr[-2500:])
        sys.exit("ffmpeg failed")
    return r


def dur_of(p):
    return float(run(["ffprobe", "-v", "error", "-show_entries", "format=duration",
                      "-of", "csv=p=0", p]).stdout.strip())


def main():
    os.makedirs(BURN, exist_ok=True)
    pieces = json.load(open(f"{WORK}/pieces.json"))
    t = 0.0
    for p in pieces:
        p["t0"] = t
        # retimed length, otherwise every graphic after a speed ramp drifts late
        p["len"] = (p["b"] - p["a"]) / (p.get("speed", 1.0) or 1.0)
        t += p["len"]
    total = t

    _pp = f"{WORK}/overlay_plan.json"
    plan = json.load(open(_pp))["plan"] if os.path.exists(_pp) else []
    # MASTER_RAW=1: picture and voice ONLY, for a project whose finish.py
    # composites the overlays (the GLASS style: behind-the presenter mattes are cut from
    # the clean picture). Burning them here as well put every graphic on the
    # master twice and the matte lifted cards that sat over the presenter's face.
    if os.environ.get("MASTER_RAW") == "1":
        plan = []
        print("MASTER_RAW=1: no overlays burned; finish.py composites them")
    overlays = []
    for o in plan:
        f = f"{WORK}/overlays/{o['name']}.mov"
        if not os.path.exists(f):
            print(f"  missing overlay {o['name']}")
            continue
        overlays.append({**o, "file": f, "t0": o["t"], "t1": o["t"] + dur_of(f)})

    # which pieces does each overlay touch
    for p in pieces:
        p["ovs"] = [o for o in overlays
                    if o["t1"] > p["t0"] and o["t0"] < p["t0"] + p["len"]]

    touched = [p for p in pieces if p["ovs"]]
    secs = sum(p["len"] for p in touched)
    print(f"{len(overlays)} overlays touch {len(touched)}/{len(pieces)} pieces "
          f"({secs:.1f}s of {total:.1f}s, {secs/total*100:.1f}%)")
    print(f"{len(pieces)-len(touched)} pieces pass through at first generation\n")

    # ---------------------------------------------------------- burn overlays
    for n, p in enumerate(touched, 1):
        src = f"{WORK}/pieces/{p['i']:04d}.mov"
        dst = f"{BURN}/{p['i']:04d}.mov"
        # A CACHE WITHOUT INVALIDATION IS A TRAP. This used to skip on mere
        # existence, so a re-cut reused burned pieces from an EARLIER cut whose
        # indices meant different content: 30 stale files, each the wrong
        # length, and the concat silently produced a master 8.3s SHORTER than
        # the piece table. Nothing failed - finalize reported success and the
        # shortfall only surfaced two gates later. Re-burn whenever the source
        # piece or any overlay it carries is newer than the burn. See 176.
        if os.path.exists(dst) and os.path.getsize(dst) > 10000:
            _dt = os.path.getmtime(dst)
            _srcs = [src] + [o["file"] for o in p["ovs"]
                             if isinstance(o, dict) and o.get("file")]
            if all(os.path.exists(x) and os.path.getmtime(x) <= _dt for x in _srcs):
                continue
            print(f"  re-burning {p['i']:04d}: a source is newer than the burn")
        inputs, parts, base = ["-i", src], [], "0:v"
        for k, o in enumerate(p["ovs"]):
            idx = len(inputs) // 2
            inputs += ["-i", o["file"]]
            # overlay time expressed inside this piece
            a = o["t0"] - p["t0"]
            b = o["t1"] - p["t0"]
            # yuva444p, not 420. The master needs no scaling, but 4:2:0
            # averages the chroma of an alpha layer over a 2x2 block, so the
            # black of the transparent pixels bleeds one pixel into every
            # glyph edge. Milder than the preview's scaler bug, same defect.
            parts.append(f"[{idx}:v]format=yuva444p,setpts=PTS-STARTPTS+({a})/TB[o{k}];")
            parts.append(f"[{base}][o{k}]overlay={o['x']}:{o['y']}:"
                         f"enable='between(t,{a:.3f},{b:.3f})':"
                         f"eof_action=pass:repeatlast=0[b{k}];")
            base = f"b{k}"
        fc = "".join(parts).rstrip(";")
        run(["ffmpeg", "-v", "error", "-y"] + inputs +
            ["-filter_complex", fc, "-map", f"[{base}]", "-map", "0:a",
             "-c:v", "libx264", "-crf", "15", "-preset", "fast", "-tune", "film",
             "-x264-params", "aq-mode=3", "-profile:v", "high", "-level", "5.2",
             "-pix_fmt", "yuv420p",
             "-c:a", "pcm_s16le", "-video_track_timescale", str(FPS * 1000), dst])
        print(f"  burned {n}/{len(touched)}  piece {p['i']:04d} "
              f"({', '.join(o['name'] for o in p['ovs'])})")

    # -------------------------------------------------------------- assemble
    lst = f"{WORK}/final_concat.txt"
    with open(lst, "w") as fh:
        for p in pieces:
            f = f"{BURN}/{p['i']:04d}.mov" if p["ovs"] else f"{WORK}/pieces/{p['i']:04d}.mov"
            fh.write(f"file '{f}'\n")

    # Concatenate AND mux in one pass, straight to the master. Writing a
    # video_only intermediate first doubles the peak disk requirement for no
    # benefit: both steps are stream copies, so the result is identical and the
    # master is still first generation. A 4K mux that runs out of disk leaves a
    # file with no moov atom, which is unplayable and looks like a render bug.
    print("\nconcatenating and muxing by stream copy")
    run(["ffmpeg", "-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", lst,
         "-i", f"{WORK}/master.wav",
         "-map", "0:v", "-map", "1:a", "-c:v", "copy",
         "-c:a", "aac", "-b:a", "320k", "-ar", "48000",
         "-movflags", "+faststart", "-shortest", OUT])

    v = run(["ffprobe", "-v", "error", "-select_streams", "v:0",
             "-show_entries", "stream=duration,nb_frames", "-of", "csv=p=0", OUT]).stdout.strip()
    a = run(["ffprobe", "-v", "error", "-select_streams", "a:0",
             "-show_entries", "stream=duration", "-of", "csv=p=0", OUT]).stdout.strip()
    print(f"\nvideo {v}   audio {a}")
    print(f"size {os.path.getsize(OUT)/1e9:.2f} GB")
    print("MASTER READY")


if __name__ == "__main__":
    main()
