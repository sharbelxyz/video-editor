#!/usr/bin/env python3
"""Which rendered-piece directory BUILT the video a gate was handed.

There are two: work/pieces holds the 4K renders, work/pvseg the preview's.
Both gates used to take whichever existed, preferring pieces/ - so verifying
PREVIEW.mp4 checked YESTERDAY'S 4K pieces against TODAY'S piece table. That
reported 212 segments with the wrong frame count and four animations
"RESTARTED FROM THE TOP", none of which were real: the preview was correct and
the stale directory simply had three extra pieces and a shifted numbering.

Two rules, and the second is the one that was missing:

  1. The directory must belong to the BUILD under test. A preview is assembled
     from pvseg; only a master is assembled from pieces.
  2. It must not predate the cut. A leftover directory is not a finding about
     the film, it is a stale artifact, and it must be reported as exactly that
     once - not as one finding per piece. A gate that turns a stale cache into
     hundreds of phantom defects trains you to ignore it.

Returns (dir, note). `dir` is None when there is nothing trustworthy to check,
and `note` is the one line to print instead.
"""
import json, os


def resolve(work, video, pieces=None):
    if pieces is None:
        pieces = json.load(open(f"{work}/pieces.json"))
    is_preview = "PREVIEW" in os.path.basename(video or "").upper()
    want = f"{work}/pvseg" if is_preview else f"{work}/pieces"
    built = "preview" if is_preview else "master"

    if not (os.path.isdir(want) and os.listdir(want)):
        return None, f"no {os.path.basename(want)}/ - nothing the {built} was built from"

    files = [f for f in os.listdir(want) if f.endswith((".mov", ".mp4"))]
    if len(files) != len(pieces):
        return None, (f"{os.path.basename(want)}/ holds {len(files)} pieces but the cut has "
                      f"{len(pieces)} - STALE, re-render before trusting this gate")

    newest = max(os.path.getmtime(os.path.join(want, f)) for f in files)
    cut = os.path.getmtime(f"{work}/pieces.json")
    if newest < cut - 1.0:
        return None, (f"{os.path.basename(want)}/ is older than the cut "
                      f"({(cut - newest) / 60:.0f} min) - STALE, re-render")
    return want, ""
