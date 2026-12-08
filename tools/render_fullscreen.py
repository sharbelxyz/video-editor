#!/usr/bin/env python3
"""Render full-frame motion graphics to 4K clips that sit in the timeline."""
import os, subprocess
import sys
from playwright.sync_api import sync_playwright

ROOT = os.environ.get("EDIT_ROOT") or sys.exit(
    "EDIT_ROOT not set. Refusing to guess: a silent default here operates on\n"
    "the WRONG PROJECT, and ~/video-edit/current has never existed.")
if not os.path.isdir(ROOT):
    raise SystemExit(f"EDIT_ROOT not set or missing: {ROOT}")
OUT = f"{ROOT}/work/anim"
FPS = 50
SCENES = [("oneScreen", 8.10), ("agents", 3.30), ("tease", 3.60)]


def main():
    os.makedirs(OUT, exist_ok=True)
    with sync_playwright() as pw:
        b = pw.chromium.launch()
        # layout at 1920 and rasterise at 2x, so text is genuinely 4K sharp
        page = b.new_page(viewport={"width": 1920, "height": 1080},
                          device_scale_factor=2)
        page.goto(f"file://{ROOT}/tools/overlay/fullscreen.html")
        page.wait_for_timeout(400)
        for name, dur in SCENES:
            dst = f"{OUT}/{name}.mov"
            page.evaluate("c => setup(c)", {"scene": name, "dur": dur})
            n = int(dur * FPS)
            ff = subprocess.Popen(
                ["ffmpeg", "-v", "error", "-y", "-f", "image2pipe", "-vcodec", "png",
                 "-r", str(FPS), "-i", "-", "-c:v", "libx264", "-crf", "14",
                 "-preset", "fast", "-tune", "film", "-pix_fmt", "yuv420p", dst],
                stdin=subprocess.PIPE)
            for i in range(n):
                page.evaluate(f"render({i / FPS})")
                ff.stdin.write(page.screenshot(type="png"))
            ff.stdin.close(); ff.wait()
            print(f"{name}: {n} frames, {dur}s -> {dst}")
        b.close()


if __name__ == "__main__":
    main()
