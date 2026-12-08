#!/usr/bin/env python3
"""Measure panel and scene beats from the cut's own word timings.

The skill's rule: each element lands on the WORD that introduces it, and beats
come from the transcript, never from a guessed stagger. A stagger drifts out of
step with the voice within two items and reads as lag.

Input is a spec of the form:

    {"panels": {"p1": {"clip": 6, "anchor": "so my practical setup is this",
                       "triggers": ["one strong default model", "one cheap", ...]}}}

Each trigger is resolved to its word start in SOURCE seconds, then expressed as an
offset from the anchor. Offsets are what the renderer wants, because the overlay's
own clock starts when the overlay appears.

    ./make_beats.py <spec.json>          print resolved beats
    ./make_beats.py <spec.json> --write  merge them into $EDIT_ROOT/graphics.json
"""

import json
import os
import re
import sys
from pathlib import Path

ROOT = Path(os.environ.get("EDIT_ROOT", ""))
if not ROOT.is_dir():
    sys.exit("EDIT_ROOT not set or missing")

# Beats must be offsets on the TIMELINE clock, not the source clock. The overlay
# renders against its own elapsed time, and the cut removes silence between the
# rows, so a beat measured in source seconds lands progressively later than the
# word it belongs to. Reuse the skill's own source-to-timeline map rather than
# reimplementing it.
sys.path.insert(0, str(Path(__file__).resolve().parent))
from timeline import Timeline  # noqa: E402

TL = Timeline()


def to_timeline(clip, src_t):
    t = TL.src_to_timeline(clip, src_t)
    if t is None:
        sys.exit(f"clip {clip} {src_t:.2f}s does not map onto the cut")
    return t


def norm(text):
    return re.sub(r"[^a-z0-9 ]", " ", text.lower()).split()


def words(clip):
    data = json.loads((ROOT / "work" / "transcript" / f"{clip}.json").read_text())
    out = []
    for seg in data["transcription"]:
        text = seg["text"].strip()
        if not text:
            continue
        for token in norm(text):
            out.append((seg["offsets"]["from"] / 1000, token))
    return out


def find(ws, phrase, start_at=0.0):
    """Start time of the first word of phrase, at or after start_at."""
    target = norm(phrase)
    tokens = [w[1] for w in ws]
    for i in range(len(tokens) - len(target) + 1):
        if tokens[i:i + len(target)] == target and ws[i][0] >= start_at - 0.01:
            return ws[i][0]
    return None


def main():
    spec = json.loads(Path(sys.argv[1]).read_text())
    resolved, failures = {}, []

    for name, cfg in spec.get("panels", {}).items():
        ws = words(cfg["clip"])
        anchor_t = find(ws, cfg["anchor"])
        if anchor_t is None:
            failures.append(f"{name}: anchor not found: {cfg['anchor']}")
            continue
        anchor_tl = to_timeline(cfg["clip"], anchor_t)
        beats, cursor = [], anchor_t
        for trig in cfg["triggers"]:
            t = find(ws, trig, cursor)
            if t is None:
                failures.append(f"{name}: trigger not found after {cursor:.1f}s: {trig}")
                beats.append(None)
                continue
            beats.append(round(to_timeline(cfg["clip"], t) - anchor_tl, 2))
            cursor = t + 0.01
        end = cfg.get("end")
        end_t = find(ws, end, cursor) if end else None
        dur = (round(to_timeline(cfg["clip"], end_t) - anchor_tl + cfg.get("tail", 1.6), 2)
               if end_t else cfg.get("dur"))
        resolved[name] = {"anchor_src": round(anchor_t, 2),
                          "anchor_tl": round(anchor_tl, 2), "beats": beats, "dur": dur}
        print(f"\n{name}  clip {cfg['clip']}  source {anchor_t:.2f}s -> "
              f"timeline {anchor_tl:.2f}s  dur {dur}s")
        for trig, beat in zip(cfg["triggers"], beats):
            flag = "  <-- NOT FOUND" if beat is None else ""
            print(f"   {str(beat):>7}s  {trig[:56]}{flag}")

    if failures:
        print("\nUNRESOLVED:")
        for f in failures:
            print("  " + f)
        sys.exit(1)

    # Beats must be strictly increasing or two rows land together and the last
    # one appears to be missing.
    for name, data in resolved.items():
        beats = [b for b in data["beats"] if b is not None]
        if any(b <= a for a, b in zip(beats, beats[1:])):
            sys.exit(f"{name}: beats are not strictly increasing: {beats}")
        if data["dur"] and beats and beats[-1] > data["dur"] - 0.5:
            sys.exit(f"{name}: last beat {beats[-1]}s lands at or past dur {data['dur']}s")

    if "--write" not in sys.argv:
        print("\n[not written, pass --write to merge into graphics.json]")
        return

    gpath = ROOT / "graphics.json"
    graphics = json.loads(gpath.read_text()) if gpath.exists() else {}
    for name, data in resolved.items():
        panel = graphics.setdefault("panels", {}).setdefault(name, {})
        panel["beats"] = data["beats"]
        if data["dur"]:
            panel["dur"] = data["dur"]
    gpath.write_text(json.dumps(graphics, indent=1, ensure_ascii=False) + "\n")
    print(f"\nmerged beats for {len(resolved)} panel(s) into {gpath}")


if __name__ == "__main__":
    main()
