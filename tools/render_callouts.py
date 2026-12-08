#!/usr/bin/env python3
"""Render the key-line callouts to transparent ProRes 4444 clips."""
import json, math, os, subprocess
import sys
from playwright.sync_api import sync_playwright

ROOT = os.environ.get("EDIT_ROOT") or sys.exit(
    "EDIT_ROOT not set. Refusing to guess: a silent default here operates on\n"
    "the WRONG PROJECT, and ~/video-edit/current has never existed.")
if not os.path.isdir(ROOT):
    raise SystemExit(f"EDIT_ROOT not set or missing: {ROOT}")
OUT = f"{ROOT}/work/overlays"
PAGE = "file://" + os.path.join(os.path.dirname(os.path.abspath(__file__)), "overlay", "callout.html")
FPS = 50
W, H = 2340, 690


def main():
    os.makedirs(OUT, exist_ok=True)
    plan = json.load(open(f"{ROOT}/work/overlay_plan.json"))["plan"]
    cos = [p for p in plan if p["kind"] == "callout"]

    with sync_playwright() as p:
        b = p.chromium.launch()
        page = b.new_page(viewport={"width": W, "height": H}, device_scale_factor=1)
        page.goto(PAGE)
        page.wait_for_timeout(400)

        for c in cos:
            out = f"{OUT}/{c['name']}.mov"
            if os.path.exists(out) and os.path.getsize(out) > 5000:
                print(f"skip {c['name']}")
                continue
            page.evaluate("cfg => setup(cfg)",
                          {"text": c["text"], "accent": c["accent"], "dur": c["dur"]})
            # Round UP to a whole frame, never truncate. int() alone loses a frame
            # whenever dur*FPS lands just under an integer in floating point
            # (4.6*50 is 229.99999999999997), and a clip one frame short of its
            # slot shows a black flash on the last frame. See lessons.md item 19.
            n = math.ceil(round(c["dur"] * FPS, 6))
            ff = subprocess.Popen([
                "ffmpeg", "-v", "error", "-y",
                "-f", "image2pipe", "-vcodec", "png", "-r", str(FPS), "-i", "-",
                "-c:v", "prores_ks", "-profile:v", "4444",
                "-pix_fmt", "yuva444p10le", "-alpha_bits", "8", out],
                stdin=subprocess.PIPE)
            for i in range(n):
                page.evaluate(f"render({i / FPS})")
                ff.stdin.write(page.screenshot(omit_background=True, type="png"))
            ff.stdin.close()
            ff.wait()
            print(f"{c['name']}: {n} frames")
        b.close()
    print("callouts done")


if __name__ == "__main__":
    main()
