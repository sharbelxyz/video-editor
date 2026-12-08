#!/usr/bin/env python3
"""
Resolve, render and place the Remotion animations described in `anims.json`.

Each entry names a spoken phrase to sit on, a composition, and its props. This
tool turns that into a timeline position, a rendered 4K clip, a b-roll slot, and
 -  for anything with a `type` field - a keystroke cue on the exact frame each
character appears.

The keystroke timing is not a loop under the animation. `keyFrames()` in
Terminal.tsx computes the frame for every character, and this reimplements the
same weighting so the sound lands on the same frames the pixels do. That is the
whole reason the typing has an uneven rhythm: a metronome would be audible.

    python3 make_anims.py            # resolve and report, render nothing
    python3 make_anims.py --render   # render the clips
    python3 make_anims.py --write    # write anim_keys.json
    python3 make_anims.py --overlay  # install into the overlay plan (run AFTER timeline.py)

These are OVERLAYS, not b-roll. A b-roll entry REPLACES the picture - correct for
the hook shots and the roadmap, which are opaque full-frame scenes. These
components are transparent: a terminal panel, a chat bubble, a corner badge. Sent
down the b-roll path they would black out the camera for as long as they last,
which for fourteen list badges is over three minutes of the video.
"""
import json, os, subprocess, sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
ROOT = os.environ.get("EDIT_ROOT") or sys.exit(
    "EDIT_ROOT not set. Refusing to guess: a silent default here operates on\n"
    "the WRONG PROJECT, and ~/video-edit/current has never existed.")
WORK = f"{ROOT}/work"
ANIM = f"{WORK}/anim"
RE = f"{ROOT}/remotion"
FPS = 50

from timeline import Timeline  # noqa: E402


def key_frames(command, fps, type_for, start_frame=8):
    """Mirror of keyFrames() in Terminal.tsx. Any change must be made in both."""
    n = len(command)
    total = type_for * fps
    weights = []
    for i, ch in enumerate(command):
        w = 1.0
        if ch == " ":
            w = 1.8
        if ch in "-/.:":
            w = 1.5
        if i > 0 and command[i - 1] == " ":
            w = 1.3
        w *= 0.75 + ((i * 2654435761) % 1000) / 2000
        weights.append(w)
    acc = sum(weights) or 1.0
    out, run = [], 0.0
    for w in weights:
        run += w
        out.append(round(start_frame + (run / acc) * total))
    return out


def main():
    spec = json.load(open(f"{ROOT}/anims.json"))
    tl = Timeline()
    os.makedirs(ANIM, exist_ok=True)
    slots, keys, missing = [], [], []

    for a in spec:
        try:
            t = tl.find(a["clip"], a["anchor"])
        except Exception:
            t = None
        if t is None:
            missing.append(a["name"])
            print(f"  {a['name']:<14} ANCHOR NOT FOUND: {a['anchor']!r}")
            continue
        at = round(max(0.0, t - a.get("lead", 0.2)), 2)
        dur = a["dur"]
        slots.append({"kind": "anim", "name": a["name"], "t": at,
                      "x": 0, "y": 0, "dur": dur})
        m, s = divmod(at, 60)
        print(f"  {a['name']:<14} {int(m):02d}:{s:05.2f}  {dur:4.1f}s  {a['comp']}")

        # keystroke cues, on the frames the characters actually appear
        if a.get("type"):
            start = 10 if a["comp"] == "telegram" else (14 if a["comp"] == "cta" else 8)
            for f in key_frames(a["type"], FPS, a["props"].get("typeFor", 2.4), start):
                keys.append(round(at + f / FPS, 3))

        if "--render" in sys.argv:
            out = f"{ANIM}/{a['name']}.mov"
            if os.path.exists(out) and os.path.getsize(out) > 10000 and "--force" not in sys.argv:
                print(f"                 {os.path.basename(out)} exists, skipped")
                continue
            n = int(dur * FPS) - 1   # inclusive range, must stay inside the composition
            # PNG sequence, then encode. Rendering prores directly collides with
            # the --crf in remotion.config.ts, and these overlays need alpha so
            # h264 is not an option.
            seq = f"{WORK}/_seq_{a['name']}"
            import shutil
            shutil.rmtree(seq, ignore_errors=True)
            os.makedirs(seq)
            subprocess.run(
                ["npx", "remotion", "render", "src/index.ts", a["comp"], seq,
                 "--sequence", "--image-format=png",
                 f"--frames=0-{n}", f"--props={json.dumps(a['props'])}",
                 "--log=error"], cwd=RE, check=True)
            # Remotion pads the index to the width it needs; read it off disk
            names = sorted(f for f in os.listdir(seq) if f.endswith(".png"))
            w = len(names[0].split("-")[1].split(".")[0])
            subprocess.run(
                ["ffmpeg", "-v", "error", "-framerate", str(FPS),
                 "-i", f"{seq}/element-%0{w}d.png", "-c:v", "prores_ks",
                 "-profile:v", "4444", "-pix_fmt", "yuva444p10le",
                 "-alpha_bits", "8", "-y", out], check=True)
            shutil.rmtree(seq, ignore_errors=True)
            print(f"                 rendered {os.path.basename(out)} ({len(names)} frames)")

    print(f"\n{len(slots)} placed, {len(missing)} unresolved, {len(keys)} keystroke cues")
    if missing:
        print("  unresolved:", ", ".join(missing))

    if "--write" in sys.argv or "--overlay" in sys.argv:
        json.dump(sorted(keys), open(f"{ROOT}/anim_keys.json", "w"), indent=1)
        print(f"-> anim_keys.json ({len(keys)} keystrokes)")

    if "--overlay" in sys.argv:
        # the compositor reads work/overlays/<name>.mov, so put them there
        import shutil
        ov = f"{WORK}/overlays"
        os.makedirs(ov, exist_ok=True)
        for sl in slots:
            src = f"{ANIM}/{sl['name']}.mov"
            if os.path.exists(src):
                shutil.copy(src, f"{ov}/{sl['name']}.mov")
        pp = f"{WORK}/overlay_plan.json"
        d = json.load(open(pp))
        names = {sl["name"] for sl in slots}
        d["plan"] = [e for e in d["plan"] if e.get("name") not in names]
        d["plan"].extend({k: v for k, v in sl.items() if k != "dur"} for sl in slots)
        d["plan"].sort(key=lambda e: e["t"])
        json.dump(d, open(pp, "w"), indent=2)
        print(f"-> overlay_plan.json ({len(d['plan'])} entries, {len(slots)} animations)")


if __name__ == "__main__":
    main()
