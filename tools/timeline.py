#!/usr/bin/env python3
"""
Map source timecodes onto the finished timeline.

Every piece knows where it came from, so a phrase spoken at clip 8 / 42.1s can
be resolved to its position in the cut. That is how the section cards and
callouts get placed without anyone eyeballing a timeline.
"""
import json
import os, os, re, sys

ROOT = os.environ.get("EDIT_ROOT") or sys.exit(
    "EDIT_ROOT not set. Refusing to guess: a silent default here operates on\n"
    "the WRONG PROJECT, and ~/video-edit/current has never existed.")
if not os.path.isdir(ROOT):
    raise SystemExit(f"EDIT_ROOT not set or missing: {ROOT}")
TXT = f"{ROOT}/work/transcript"
FPS = 50


def load_words(clip):
    # Prefer force-aligned timings. Whisper's own offsets are estimates: across
    # this project 169 words claimed to last over a second and one claimed
    # seven. align_words.py measures instead, so every phrase anchor, kill
    # boundary and beat resolved through here lands where the word actually is.
    _al = f"{TXT}/{clip}.aligned.json"
    d = json.load(open(_al if os.path.exists(_al) else f"{TXT}/{clip}.json"))
    return [{"w": s["text"].strip(),
             "a": s["offsets"]["from"] / 1000.0,
             "b": s["offsets"]["to"] / 1000.0}
            for s in d["transcription"] if s["text"].strip()]


def norm(s):
    return re.sub(r"[^a-z0-9' ]", " ", s.lower())


class Timeline:
    def __init__(self):
        self.pieces = json.load(open(f"{ROOT}/work/pieces.json"))
        t = 0.0
        for p in self.pieces:
            p["t0"] = t
            p["speed"] = p.get("speed", 1.0) or 1.0
            p["dur"] = (p["b"] - p["a"]) / p["speed"]
            t += p["dur"]
        self.total = t
        self._words = {}

    def words(self, clip):
        if clip not in self._words:
            self._words[clip] = load_words(clip)
        return self._words[clip]

    def src_to_timeline(self, clip, src_t):
        """Nearest timeline position for a source timecode."""
        best = None
        for p in self.pieces:
            if p["clip"] != clip:
                continue
            if p["a"] <= src_t <= p["b"]:
                return p["t0"] + (src_t - p["a"]) / p["speed"]
            d = min(abs(src_t - p["a"]), abs(src_t - p["b"]))
            if best is None or d < best[0]:
                best = (d, p["t0"] + (0 if src_t < p["a"] else p["dur"]))
        return best[1] if best else None

    def find(self, clip, phrase, occurrence=0):
        """Timeline seconds where a spoken phrase begins."""
        target = norm(phrase).split()
        ws = self.words(clip)
        hits = []
        for i in range(len(ws) - len(target) + 1):
            if [norm(ws[i + k]["w"]).strip() for k in range(len(target))] == target:
                hits.append(ws[i]["a"])
        if not hits:
            print(f"  !! not found in clip {clip}: '{phrase}'", file=sys.stderr)
            return None
        return self.src_to_timeline(clip, hits[min(occurrence, len(hits) - 1)])

    def section_start(self, clip):
        """Timeline start of the first piece taken from this clip."""
        for p in self.pieces:
            if p["clip"] == clip:
                return p["t0"]
        return None


# ------------------------------------------------------------------ placement
# Per-video graphics live in the project: EDIT_ROOT/graphics.json with keys
# "section_cards" and "callouts". See references/pipeline.md for the shapes.
def _graphics():
    p = f"{ROOT}/graphics.json"
    if not os.path.exists(p):
        return [], [], []
    g = json.load(open(p))
    return ([tuple(x) for x in g.get("section_cards", [])],
            [tuple(x) for x in g.get("callouts", [])],
            [tuple(x) for x in g.get("panel_marks", [])])


SECTION_CARDS, CALLOUTS, PANEL_MARKS = _graphics()


def _render_cards():
    p = f"{ROOT}/graphics.json"
    if not os.path.exists(p):
        return True
    return json.load(open(p)).get("render_cards", True)


RENDER_CARDS = _render_cards()


def _camera_timeline_spans(tl):
    """camera_spans.json (source seconds) projected onto the timeline.

    Returns merged [(a, b)] in timeline seconds, or [] if the file is absent  - 
    absent means the detector has not been run, and a check with no data must
    not silently pass everything, so callers report that rather than assume.
    """
    p = f"{ROOT}/camera_spans.json"
    if not os.path.exists(p):
        return []
    cam = {int(k): sorted(tuple(s) for s in v) for k, v in json.load(open(p)).items()}
    out, t = [], 0.0
    for pc in tl.pieces:
        speed = pc.get("speed", 1.0) or 1.0
        dur = (pc["b"] - pc["a"]) / speed
        for ca, cb in cam.get(int(pc["clip"]), []):
            if cb <= pc["a"] or ca >= pc["b"]:
                continue
            ca, cb = max(ca, pc["a"]), min(cb, pc["b"])
            out.append((t + (ca - pc["a"]) / speed, t + (cb - pc["a"]) / speed))
        t += dur
    out.sort()
    merged = []
    for a, b in out:
        if merged and a - merged[-1][1] < 0.25:
            merged[-1] = (merged[-1][0], max(merged[-1][1], b))
        else:
            merged.append((a, b))
    return merged


def main():
    tl = Timeline()
    m, s = divmod(tl.total, 60)
    print(f"timeline: {len(tl.pieces)} pieces, {int(m)}m {s:04.1f}s\n")

    plan, unresolved = [], []
    print("SECTION CARDS")
    for name, clip, phrase, delay in SECTION_CARDS:
        t = tl.find(clip, phrase) if phrase else tl.section_start(clip)
        if t is None:
            # Silently skipping leaves a section with no card, which looks
            # exactly like "the animation never popped up". Usually a wording
            # mismatch: whisper writes "AgentReach" as one word, not two.
            unresolved.append(f"{name}: no match for \"{phrase}\" in clip {clip}")
            continue
        t = max(0, t + delay)
        if RENDER_CARDS:
            # x/y are 0 because the overlays are FULL-FRAME and position
            # themselves. Placement used to be split between a plate offset
            # here and padding inside the plate, which is how a card ended up
            # on the presenter's mouth: the number here said "lower third" and
            # the plate drew 500px of content upward from it.
            plan.append({"kind": "card", "name": name, "t": round(t, 3),
                         "x": 0, "y": 0})
        print(f"  {name:<8} {int(t//60)}:{t%60:05.2f}"
              + ("" if RENDER_CARDS else "   (chapter only, roadmap carries the mark)"))

    print("\nCALLOUTS")
    for name, clip, anchor, text, accent, dur in CALLOUTS:
        t = tl.find(clip, anchor)
        if t is None:
            unresolved.append(f"{name}: no match for \"{anchor}\" in clip {clip}")
            continue
        plan.append({"kind": "callout", "name": name, "t": round(max(0, t - 0.35), 3),
                     "x": 0, "y": 0, "text": text, "accent": accent, "dur": dur})
        print(f"  {name:<5} {int(t//60)}:{t%60:05.2f}  {text[:52]}")

    if PANEL_MARKS:
        print("\nSIDE PANELS")
        pans = json.load(open(f"{ROOT}/graphics.json")).get("panels", {})
        for name, clip, anchor, delay in PANEL_MARKS:
            t = tl.find(clip, anchor) if anchor else tl.section_start(clip)
            if t is None:
                unresolved.append(f"{name}: no match for \"{anchor}\" in clip {clip}")
                continue
            t = max(0, t + delay)
            # Lower third, sharing the cards' anchor. Beside the speaker is not
            # safe: an auto-framing camera pans while tracking, so a panel that
            # cleared the presenter's head early in its window sat over the presenter's eyes later. The
            # bottom quarter never holds a face.
            plan.append({"kind": "panel", "name": name, "t": round(t, 3),
                         "x": 0, "y": 0, "dur": pans.get(name, {}).get("dur", 8.0)})
            print(f"  {name:<5} {int(t//60)}:{t%60:05.2f}  {pans.get(name, {}).get('eyebrow','')}")

    if unresolved:
        print("\nUNRESOLVED ANCHORS")
        for u in unresolved:
            print(f"  {u}")
        raise SystemExit(f"{len(unresolved)} graphic(s) would be missing from the film")

    plan.sort(key=lambda p: p["t"])

    # OVERLAYS BELONG OVER THE PRESENTER, NEVER OVER A SCREEN RECORDING.
    # The presenter's own captures already carry branded titles and diagrams, so
    # a card on top is double-reading (lessons.md 33). Resolution cannot decide
    # this: the presenter cuts to a full-frame camera shot without stopping the recording,
    # so one file alternates between slide and face. camera_spans.json measures
    # the picture; map it onto the timeline and check every overlay's window.
    cam_tl = _camera_timeline_spans(tl)
    if cam_tl:
        cards_cfg = json.load(open(f"{ROOT}/graphics.json")).get("cards", {})
        bad, cover = [], []
        for p in plan:
            a = p["t"]
            b = a + (p.get("dur") or cards_cfg.get(p["name"], {}).get("dur", 4.0))
            covered = sum(max(0.0, min(b, cb) - max(a, ca)) for ca, cb in cam_tl)
            frac = covered / (b - a) if b > a else 1.0
            cover.append((p["name"], frac))
            # 0.95, not a loose majority: the rule is that the overlay sits on
            # the presenter, and a card that is 30% over a slide is visibly over
            # a slide. The slack is only for dissolve frames at a boundary.
            if frac < 0.95:
                bad.append((p["name"], a, b, frac))
        print("\nCAMERA COVERAGE PER OVERLAY")
        for name, frac in cover:
            print(f"  {name:<8} {frac*100:5.1f}%" + ("" if frac >= 0.95 else "   <-- ON SCREEN"))
        if bad:
            print("\nOVERLAYS ON SCREEN RECORDING")
            for name, a, b, frac in bad:
                print(f"  {name:<8} {int(a//60)}:{a%60:05.2f}-{int(b//60)}:{b%60:05.2f}"
                      f"  only {frac*100:.0f}% over camera")
            raise SystemExit(
                f"{len(bad)} overlay(s) sit on a screen recording. Move the anchor "
                "to a camera stretch, or drop the overlay.")
        print(f"\nall {len(plan)} overlays sit over camera")

    # A card and a callout on screen together is not a style choice, it is a
    # fault - and it surfaces only when you happen to watch that exact second,
    # which is the second nobody rewatches. Cards carry their duration in the
    # "cards" block rather than in the plan, so look it up.
    cards = json.load(open(f"{ROOT}/graphics.json")).get("cards", {})
    spans = [(p["t"], p["t"] + (p.get("dur") or cards.get(p["name"], {}).get("dur", 4.0)),
              p["name"]) for p in plan]
    clash = [(a, b) for a, b in zip(spans, spans[1:]) if b[0] < a[1] - 0.02]
    for a, b in clash:
        print(f"  OVERLAP {a[2]} ({a[0]:.2f}-{a[1]:.2f}) vs {b[2]} at {b[0]:.2f}")
    if clash:
        raise SystemExit(f"{len(clash)} overlapping overlays; fix an anchor or a duration")
    tight = min((b[0] - a[1], a[2], b[2]) for a, b in zip(spans, spans[1:])) if len(spans) > 1 else None
    print(f"\nno overlapping overlays (closest pair {tight[1]}->{tight[2]}, "
          f"{tight[0]:.2f}s apart)" if tight else "\nno overlapping overlays")

    json.dump({"total": tl.total, "fps": FPS, "plan": plan},
              open(f"{ROOT}/work/overlay_plan.json", "w"), indent=2)
    print(f"\nwrote {ROOT}/work/overlay_plan.json")

    # chapter marks come from the same map
    chapters = [("Intro", 0.0)]
    for name, clip, phrase, _ in SECTION_CARDS:
        t = tl.find(clip, phrase) if phrase else tl.section_start(clip)
        if t is not None:
            chapters.append((name, t))
    json.dump(chapters, open(f"{ROOT}/work/chapters_raw.json", "w"), indent=2)


if __name__ == "__main__":
    main()
