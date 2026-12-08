#!/usr/bin/env python3
"""
Preflight the disk before a 4K render, by MEASURING this project.

A 4K mux that runs out of space leaves a file with no moov atom: unplayable, and
it looks like a render bug rather than a full disk. It cost a full render once
because the estimate came from the PREVIOUS video's file sizes, and denser footage
at the same CRF is simply bigger (4.7 GB of pieces there, 8.3 GB here).

So sample this project's own pieces and extrapolate. Run before render_pieces.py.

Usage: check_space.py
"""
import json, os, shutil, sys

ROOT = os.environ.get("EDIT_ROOT") or sys.exit("EDIT_ROOT not set")
WORK = f"{ROOT}/work"
GB = 1024 ** 3
HEADROOM = 1.20          # never plan to finish with a full disk


def main():
    pieces = json.load(open(f"{WORK}/pieces.json"))
    total = sum((p["b"] - p["a"]) / (p.get("speed", 1.0) or 1.0) for p in pieces)

    have = [(f"{WORK}/pieces/{p['i']:04d}.mov", p) for p in pieces]
    have = [(f, p) for f, p in have if os.path.exists(f) and os.path.getsize(f) > 1000]
    if len(have) < 8:
        print(f"only {len(have)} pieces rendered so far.\n"
              "Render ~20 first, then run this again: the estimate has to come "
              "from THIS video's footage, not a previous one.")
        return 0

    secs = sum((p["b"] - p["a"]) / (p.get("speed", 1.0) or 1.0) for _, p in have)
    size = sum(os.path.getsize(f) for f, _ in have)
    rate = size / max(secs, 0.001)                    # bytes per second of film

    pieces_gb = rate * total / GB
    # finalize burns ~15% of pieces at a slightly higher rate, then concatenates
    # and muxes in one stream-copy pass straight to the master
    burn_gb = pieces_gb * 0.18
    master_gb = pieces_gb * 1.02
    # finish_master's caption burn is the peak, not the master. It writes a
    # re-encoded head, a stream-copied tail (nearly the whole film), and their
    # concatenation - roughly TWO more copies live at once - and then the
    # ending writes another. Leaving them out of the estimate is how a run that
    # "had enough space" died on ENOSPC halfway through the ending. See 163.
    finish_gb = master_gb * 2.0
    need = (pieces_gb + burn_gb + master_gb + finish_gb) * HEADROOM
    already = sum(os.path.getsize(f) for f, _ in have) / GB
    free = shutil.disk_usage(ROOT).free / GB

    print(f"measured from {len(have)} rendered pieces ({secs:.0f}s of film)")
    print(f"  {rate/1e6:.1f} MB per second of finished video\n")
    print(f"  all pieces      {pieces_gb:6.1f} GB   ({already:.1f} GB already on disk)")
    print(f"  burned copies   {burn_gb:6.1f} GB")
    print(f"  final master    {master_gb:6.1f} GB")
    print(f"  finish temps    {finish_gb:6.1f} GB   (caption burn + ending)")
    print(f"  needed total    {need:6.1f} GB   (includes {int((HEADROOM-1)*100)}% headroom)")
    print(f"  free now        {free:6.1f} GB")

    short = need - already - free
    if short > 0:
        print(f"\n*** SHORT BY {short:.1f} GB. Free space before rendering. ***")
        print("Reclaimable without losing work:")
        for d in ("work/pvseg", "work/burn", "work/proxy", "work/video_only.mp4"):
            p = os.path.join(ROOT, d)
            if os.path.exists(p):
                sz = (sum(os.path.getsize(os.path.join(r, x))
                          for r, _, fs in os.walk(p) for x in fs)
                      if os.path.isdir(p) else os.path.getsize(p)) / GB
                print(f"  {d:<22} {sz:5.1f} GB   regenerable")
        return 1
    print("\nenough space")
    return 0


if __name__ == "__main__":
    sys.exit(main())
