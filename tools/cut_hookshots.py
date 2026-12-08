#!/usr/bin/env python3
"""Cut b-roll segments into remotion/public/hook/ for HookShot to frame.

WHY THIS EXISTS AT ALL. A screen recording dropped in as a full-frame cutaway
REPLACES the presenter. The presenter's standing note, given on two videos: "we have a
broll system where my face is still showing on screen, why didn't you use
that, instead you put the brolls full screen." HookShot is that system: it
frames the capture inside the brand and the cutter composites the live camera
bubble beside it, so the shot and the presenter's face share the frame.

EVERY SEGMENT COMES FROM THE REDACTED RENDER WHERE ONE EXISTS. redact.json
names them; a clip listed there must never be cut from raw/, or the redaction
is bypassed for exactly the shots that needed it. This is enforced here rather
than left to the caller.

    EDIT_ROOT=... python3 cut_hookshots.py

Config, $EDIT_ROOT/hookshots.json:

    [{"id": "pulse", "clip": 8, "from": 26.5, "to": 30.5,
      "label": "The client pulse",
      "crop": [0, 0, 2877, 2160]}]      # optional, SOURCE pixels

`id` is the composition name and the file stem. The aspect is measured off the
source, not assumed: HookShot's `ar` must match or the shot is letterboxed
inside its own frame.
"""
import json, os, subprocess, sys

ROOT = os.environ.get("EDIT_ROOT") or sys.exit("EDIT_ROOT not set")
SRC = next(os.path.join(ROOT, "raw", d) for d in os.listdir(f"{ROOT}/raw")
           if os.path.isdir(os.path.join(ROOT, "raw", d)))
OUT = f"{ROOT}/remotion/public/hook"


def redacted():
    p = f"{ROOT}/redact.json"
    if not os.path.exists(p):
        return {}
    return {int(r["clip"]): os.path.join(ROOT, r["file"]) for r in json.load(open(p))}


_dur_cache = {}


def src_duration(path):
    if path not in _dur_cache:
        _dur_cache[path] = float(subprocess.run(
            ["ffprobe", "-v", "error", "-show_entries", "format=duration",
             "-of", "csv=p=0", path], capture_output=True, text=True).stdout.strip() or 0)
    return _dur_cache[path]


def probe(path):
    o = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0",
                        "-show_entries", "stream=width,height", "-of", "csv=p=0", path],
                       capture_output=True, text=True).stdout.strip().split(",")
    return int(o[0]), int(o[1])


def main():
    spec = json.load(open(f"{ROOT}/hookshots.json"))
    red = redacted()
    os.makedirs(OUT, exist_ok=True)
    rows = []
    for s in spec:
        clip = int(s["clip"])
        src = red.get(clip) or f"{SRC}/{clip}.mp4"
        if clip in red:
            tag = "redacted"
        elif any(clip == c for c in red):
            sys.exit(f"!! clip {clip} is in redact.json but its render is missing")
        else:
            tag = "raw"
        dst = f"{OUT}/{s['id']}.mp4"
        dur = round(float(s["to"]) - float(s["from"]), 3)
        # OPTIONAL CROP, and on a Screen Studio capture it is not optional in
        # practice: the recording already contains THEIR OWN camera bubble, and
        # the cutter composites the LIVE bubble beside the framed shot. Leave
        # the recorded one in and there are two of the presenter in frame (lessons 40,
        # 305). Crop takes [x, y, w, h] in SOURCE pixels.
        #
        # Crop only the side the bubble is on, and never rebalance by cropping
        # the other: the capture is composed around its own bubble, so taking a
        # slice off one edge moves the optical centre of everything the presenter laid out
        # (lessons 41).
        vf = []
        # OPTIONAL OUTPUT WIDTH. A body cutaway is drawn inside the branded
        # frame at roughly two thirds of frame width, so a 4K source is decoded
        # at four times the resolution anything will ever be seen at -- and
        # Remotion decodes it per frame, for every shot, on every render. Cut
        # it to the size it is actually drawn and the render stops being the
        # slow part. Never below what it is drawn at: that is a visible loss.
        if s.get("crop"):
            cx, cy, cw, ch = (int(v) for v in s["crop"])
            vf.append(f"crop={cw}:{ch}:{cx}:{cy}")
        # `live` = how many seconds of REAL source to use before holding.
        # tpad alone only pads at end-of-file, and a window often ends for a
        # different reason: an iOS long-press blurs the rest of the capture,
        # a scroll starts, the recording moves on to something that must not
        # be shown. Reading the input for `live` and padding to `dur` is the
        # only way to end a shot on a held frame at a chosen moment.
        live = float(s.get("live") or dur)
        cmd = ["ffmpeg", "-v", "error", "-y", "-ss", str(s["from"]),
               "-i", src, "-t", str(min(live, dur)), "-an"]
        if s.get("w"):
            vf.append(f"scale={int(s['w'])}:-2:flags=lanczos")
        # HOLD THE LAST FRAME RATHER THAN COMING OUT SHORT.
        #
        # When a shot asks for more than its source has left, ffmpeg writes a
        # shorter file and says nothing: the cut is silently clipped, the
        # renderer runs the composition for its declared length against a .mov
        # that ends early, and the first anyone knows is the note "you cut
        # this broll too short". The source runs out for real reasons -- an
        # iOS long-press blurs the rest of the clip, a capture simply stops --
        # and the presenter's own instruction for that case is: "if the video
        # is too short to keep playing, you can freeze the last frame so that
        # it stays until then."
        #
        # tpad clones the final frame; the -t above then trims to exactly dur,
        # so a shot that has enough source is untouched and one that does not
        # ends on a held frame instead of a hard stop.
        vf.append(f"tpad=stop_mode=clone:stop_duration={dur:.3f}")
        if vf:
            cmd += ["-vf", ",".join(vf)]
        cmd += ["-c:v", "libx264", "-preset", "veryfast", "-crf", "16",
                "-pix_fmt", "yuv420p", dst]
        subprocess.run(cmd, check=True)
        w, h = probe(dst)
        # how much of this cut is a held frame, so a shot that is mostly
        # freeze is visible here rather than only in the delivered film
        avail = min(float(s.get("live") or 1e9),
                    max(0.0, src_duration(src) - float(s["from"])))
        held = max(0.0, dur - avail)
        rows.append({"id": s["id"], "ar": round(w / h, 4), "dur": dur,
                     "label": s.get("label", ""),
                     **({"held": round(held, 2)} if held > 0.04 else {})})
        print(f"  {s['id']:14} clip {clip:2d} {tag:8} {s['from']:6.1f}-{s['to']:6.1f}s "
              f"({dur:4.1f}s)  {w}x{h}  ar {w/h:.3f}"
              + (f"   HOLDS LAST FRAME {held:.2f}s" if held > 0.04 else ""))
    json.dump(rows, open(f"{ROOT}/hookshots_built.json", "w"), indent=1)
    print(f"\n{len(rows)} shot(s) -> {OUT}")
    print("Register one HookShot composition per id, passing its measured `ar`:\n"
          "leaving `ar` defaulted letterboxes the shot inside its own frame.")


if __name__ == "__main__":
    main()
