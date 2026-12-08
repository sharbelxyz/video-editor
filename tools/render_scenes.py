#!/usr/bin/env python3
"""
Render full-frame brand scenes to 4K clips that sit in the timeline.

The scene list comes from the project's broll.json, not from this file. An
earlier renderer had the previous video's scene names and durations hardcoded,
so a new project either rendered the wrong scenes or crashed - and a scene whose
duration did not match its slot in broll.json got stretched by the assembler.
Reading both from one place makes that impossible.

Every "ANIM:<name>" entry in broll.json becomes work/anim/<name>.mov, exactly as
long as the slot it has to fill.
"""
import json, os, subprocess, sys
from playwright.sync_api import sync_playwright

ROOT = os.environ.get("EDIT_ROOT") or sys.exit("EDIT_ROOT not set")
OUT = f"{ROOT}/work/anim"
PAGE = "file://" + os.path.join(os.path.dirname(os.path.abspath(__file__)),
                                "overlay", "scenes.html")
FPS = 50


def wanted():
    """[(scene, duration)] from broll.json, longest slot wins on a repeat."""
    br = json.load(open(f"{ROOT}/broll.json"))
    seen = {}
    for a, b, src, *_ in (tuple(x) for x in br):
        if isinstance(src, str) and src.startswith("ANIM:"):
            name = src[5:]
            # round UP to a whole frame: a scene one frame short of its slot
            # shows a black flash on the last frame
            dur = (int((b - a) * FPS) + 1) / FPS
            seen[name] = max(seen.get(name, 0), dur)
    if not seen:
        raise SystemExit("no ANIM: entries in broll.json")
    return sorted(seen.items())


def main():
    os.makedirs(OUT, exist_ok=True)
    scenes = wanted()
    # scenes.json carries per-scene beats: the offset each element lands on,
    # measured from the cut's transcript. Optional.
    sp = f"{ROOT}/scenes.json"
    extra = json.load(open(sp)) if os.path.exists(sp) else {}
    force = "--force" in sys.argv
    with sync_playwright() as pw:
        b = pw.chromium.launch()
        # lay out at 1920 and rasterise at 2x, so type is genuinely 4K sharp
        page = b.new_page(viewport={"width": 1920, "height": 1080},
                          device_scale_factor=2)
        page.goto(PAGE)
        page.wait_for_timeout(400)
        known = page.evaluate("window.SCENE_NAMES")
        # An ANIM name may ALIAS a shared scene, by naming it in scenes.json:
        #   "rm07": {"scene": "roadmap", "index": 7, ...}
        # That is how one renderer serves fifteen roadmap marks with different
        # content. Resolve the alias before validating, or every instance looks
        # like a missing scene.
        def resolved(n):
            return (extra.get(n) or {}).get("scene", n)
        unknown = [n for n, _ in scenes if resolved(n) not in known]
        if unknown:
            raise SystemExit(f"broll.json wants scenes that do not exist: {unknown}\n"
                             f"available: {known}")
        for name, dur in scenes:
            dst = f"{OUT}/{name}.mov"
            n = int(round(dur * FPS))
            if not force and os.path.exists(dst):
                have = subprocess.run(
                    ["ffprobe", "-v", "error", "-select_streams", "v:0",
                     "-count_packets", "-show_entries", "stream=nb_read_packets",
                     "-of", "csv=p=0", dst], capture_output=True, text=True).stdout.strip()
                if have.isdigit() and int(have) == n:
                    print(f"skip {name} ({n} frames)")
                    continue
            cfg = {"scene": resolved(name), "dur": dur}
            cfg.update(extra.get(name, {}))
            page.evaluate("c => setup(c)", cfg)
            ff = subprocess.Popen(
                ["ffmpeg", "-v", "error", "-y", "-f", "image2pipe", "-vcodec", "png",
                 "-r", str(FPS), "-i", "-", "-c:v", "libx264", "-crf", "13",
                 "-preset", "medium", "-tune", "film", "-x264-params", "aq-mode=3",
                 "-pix_fmt", "yuv420p", dst], stdin=subprocess.PIPE)
            for i in range(n):
                page.evaluate(f"render({i / FPS})")
                ff.stdin.write(page.screenshot(type="png"))
            ff.stdin.close()
            ff.wait()
            print(f"{name}: {n} frames, {dur:.2f}s -> {dst}")
        b.close()


if __name__ == "__main__":
    main()
