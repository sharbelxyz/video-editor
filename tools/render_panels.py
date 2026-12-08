#!/usr/bin/env python3
"""
Render side panels to transparent ProRes 4444, one per entry in graphics.json.

A panel is the middle option between a callout (one line) and a full-frame scene
(the speaker disappears). Use it when the line is an enumeration and the delivery
is worth keeping on screen.

Content lives in graphics.json under "panels"; placement under "panel_marks".
The compositor is generic - it reads work/overlays/<name>.mov and the plan's x/y -
so nothing downstream needs to know panels exist.
"""
import json, os, subprocess, sys
from playwright.sync_api import sync_playwright

ROOT = os.environ.get("EDIT_ROOT") or sys.exit("EDIT_ROOT not set")
OUT = f"{ROOT}/work/overlays"
PAGE = "file://" + os.path.join(os.path.dirname(os.path.abspath(__file__)),
                                "overlay", "panel.html")
FPS = 50
W, H = 1300, 880


def main():
    os.makedirs(OUT, exist_ok=True)
    g = json.load(open(f"{ROOT}/graphics.json"))
    panels = g.get("panels") or {}
    if not panels:
        print("no panels in graphics.json")
        return
    placed = {n for n, *_ in (tuple(x) for x in g.get("panel_marks", []))}
    missing = placed - set(panels)
    if missing:
        raise SystemExit(f"panel_marks references panels with no content: {sorted(missing)}")

    force = "--force" in sys.argv
    with sync_playwright() as pw:
        b = pw.chromium.launch()
        page = b.new_page(viewport={"width": W, "height": H}, device_scale_factor=1)
        page.goto(PAGE)
        page.wait_for_timeout(400)
        for name, cfg in sorted(panels.items()):
            dst = f"{OUT}/{name}.mov"
            n = int(round(cfg.get("dur", 8.0) * FPS))
            if not force and os.path.exists(dst) and os.path.getsize(dst) > 5000:
                print(f"skip {name}")
                continue
            page.evaluate("c => setup(c)", cfg)
            ff = subprocess.Popen([
                "ffmpeg", "-v", "error", "-y", "-f", "image2pipe", "-vcodec", "png",
                "-r", str(FPS), "-i", "-",
                "-c:v", "prores_ks", "-profile:v", "4444", "-pix_fmt", "yuva444p10le",
                "-alpha_bits", "8", dst], stdin=subprocess.PIPE)
            for i in range(n):
                page.evaluate(f"render({i / FPS})")
                ff.stdin.write(page.screenshot(omit_background=True, type="png"))
            ff.stdin.close()
            ff.wait()
            print(f"{name}: {n} frames, {cfg.get('dur')}s -> {dst}")
        b.close()


if __name__ == "__main__":
    main()
