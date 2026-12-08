#!/usr/bin/env python3
"""
Find the delay each overlay needs so its whole window sits over CAMERA.

`timeline.py` FAILS the build when an overlay is less than 95% over the
presenter (the standing rule: graphics go on the presenter's face, never on a screen
recording). That is the right behaviour, but it leaves you nudging numbers by
hand - and the direction is not obvious, because an overlay can miss by
starting too early, by outliving its clip, or by landing in a two-second gap
between two camera stretches.

This computes the answer: for every card and callout, the smallest change in
`delay` that puts its entire window inside one camera span.

    python3 fit_overlays.py            # report what to change
    python3 fit_overlays.py --write    # apply it to graphics.json

Run it after `detect_camera_only.py --write`, then re-run `timeline.py`.
"""
import json, os, sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
ROOT = os.environ.get("EDIT_ROOT") or sys.exit("EDIT_ROOT not set")

import timeline as T  # noqa: E402


def main():
    tl = T.Timeline()
    cam = T._camera_timeline_spans(tl)
    if not cam:
        raise SystemExit("no camera_spans.json - run detect_camera_only.py --write first")

    g = json.load(open(f"{ROOT}/graphics.json"))
    cards = g.get("cards", {})
    rows = g.get("section_cards", [])
    changed, report = 0, []

    for row in rows:
        name, clip, phrase, delay = row[0], row[1], row[2], float(row[3])
        t0 = tl.find(clip, phrase) if phrase else tl.section_start(clip)
        if t0 is None:
            report.append((name, "ANCHOR NOT FOUND", None))
            continue
        dur = cards.get(name, {}).get("dur", 4.2)
        a = t0 + delay
        b = a + dur
        covered = sum(max(0.0, min(b, cb) - max(a, ca)) for ca, cb in cam)
        frac = covered / dur if dur else 1.0
        if frac >= 0.95:
            report.append((name, f"ok  {frac*100:.0f}%", None))
            continue
        # the nearest start, inside any camera span long enough to hold it
        best = None
        for ca, cb in cam:
            if cb - ca < dur:
                continue
            cand = min(max(a, ca), cb - dur)
            if best is None or abs(cand - a) < abs(best - a):
                best = cand
        if best is None:
            report.append((name, f"{frac*100:.0f}% - NO camera span >= {dur:.1f}s "
                                 "near it; shorten the card or move the anchor", None))
            continue
        nd = round(delay + (best - a), 2)
        report.append((name, f"{frac*100:.0f}% -> move {best - a:+.2f}s", nd))
        row[3] = nd
        changed += 1

    w = max(len(r[0]) for r in report) if report else 8
    for name, msg, nd in report:
        print(f"  {name:<{w}}  {msg}" + (f"   delay -> {nd}" if nd is not None else ""))

    if changed and "--write" in sys.argv:
        g["section_cards"] = rows
        json.dump(g, open(f"{ROOT}/graphics.json", "w"), indent=2)
        print(f"\n-> graphics.json ({changed} delay(s) changed). Re-run timeline.py.")
    elif changed:
        print(f"\n{changed} overlay(s) need moving; --write to apply")
    else:
        print("\nevery overlay already sits over camera")


if __name__ == "__main__":
    main()
