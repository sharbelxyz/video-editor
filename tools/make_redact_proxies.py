#!/usr/bin/env python3
"""Proxy-sized copies of every redacted render, for the PREVIEW path.

preview.py substitutes `<file>_proxy.mp4` beside each redact.json entry and
refuses to fall back to the raw proxy - because that fallback once put the
UNREDACTED footage into every preview the presenter reviewed, while the master
path was correct and every gate passed (lessons 25, 90, 159). So the proxy has
to exist, and it has to come from the redacted master.

    EDIT_ROOT=... python3 make_redact_proxies.py
"""
import json, os, subprocess, sys

ROOT = os.environ["EDIT_ROOT"]
missing = []
for r in json.load(open(f"{ROOT}/redact.json")):
    src = r["file"] if os.path.isabs(r["file"]) else os.path.join(ROOT, r["file"])
    if not os.path.exists(src):
        missing.append(src)
        continue
    dst = os.path.splitext(src)[0] + "_proxy.mp4"
    if os.path.exists(dst) and os.path.getsize(dst) > 100_000 \
            and os.path.getmtime(dst) > os.path.getmtime(src):
        print(f"  {os.path.basename(dst)} current")
        continue
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", src,
                    "-vf", "scale=960:-2", "-r", "25",
                    "-c:v", "h264_videotoolbox", "-b:v", "3M", "-an", dst],
                   check=True)
    print(f"  {os.path.basename(dst)}  {os.path.getsize(dst)/1e6:.0f} MB")
if missing:
    print("\nNOT RENDERED YET:")
    for m in missing:
        print("  " + m)
    sys.exit(1)
print("redacted proxies ready")
