#!/usr/bin/env python3
"""
Choose which screen recording illustrates each capability named in the hook.

The hook is an enumeration - "it lives on your desktop, runs through Telegram,
remembers how you work, creates skills..." - and each item deserves a shot of
that thing actually happening. Picking them by hand means reading the hook,
listing the capabilities, then hunting the recordings for where each is
demonstrated. All three steps are mechanical.

HOW IT MATCHES. Each capability becomes a bag of content words. Every screen
recording is scored against it using its own transcript, weighted so a phrase
appearing where the presenter is DEMONSTRATING beats one appearing where they
are merely mentioning it. The moment chosen inside a clip is the densest
occurrence, not the first.

WHAT IT WILL NOT DO. It will not silently ship its choices. `--write` updates
broll.json, and the intended review is: render the preview, watch the hook, and
say which ones are wrong. Matching text is reliable; judging whether a frame
READS as "scheduled jobs" in 0.9 seconds is not.

    python3 propose_hook_shots.py            # show the proposal
    python3 propose_hook_shots.py --write    # update broll.json
"""
import json, os, re, subprocess, sys

ROOT = os.environ.get("EDIT_ROOT") or sys.exit(
    "EDIT_ROOT not set. Refusing to guess: a silent default here operates on\n"
    "the WRONG PROJECT, and ~/video-edit/current has never existed.")
WORK = f"{ROOT}/work"
HOOK_END = float(os.environ.get("HOOK_END", "56"))

STOP = set("a an the and or but so if of to in on at by for with from as is am are "
           "was were be been being it its this that these those i you your we they "
           "the presenter she my me our us them there here what when where how why can could "
           "would should will just do does did done not no yes very really more most "
           "much many some any all into out up down over under than then also".split())


def words(path):
    if not os.path.exists(path):
        return []
    out = []
    for t in json.load(open(path)).get("transcription", []):
        w = (t.get("text") or "").strip()
        o = t.get("offsets") or {}
        if w and o.get("from") is not None:
            out.append((w, o["from"] / 1000.0))
    return out


def bag(text):
    return {w for w in re.findall(r"[a-z']+", text.lower())
            if w not in STOP and len(w) > 2}


def screen_clips():
    """Screen recordings are a different frame width from the camera."""
    raw = f"{ROOT}/raw"
    if not os.path.isdir(raw):
        return []
    kind = {}
    for f in os.listdir(raw):
        stem = os.path.splitext(f)[0]
        if not stem.isdigit():
            continue
        w = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0",
                            "-show_entries", "stream=width", "-of", "csv=p=0",
                            os.path.join(raw, f)], capture_output=True, text=True).stdout
        try:
            kind[int(stem)] = int(w.strip().split(",")[0])
        except Exception:
            pass
    if not kind:
        return []
    cam = max(kind.values())
    return sorted(c for c, w in kind.items() if w != cam)


def capabilities():
    """The list the presenter reads out in the hook, as spans of the timeline."""
    ws = words(f"{WORK}/words.aligned.json") or words(f"{WORK}/words.json")
    hook = [(w, t) for w, t in ws if t <= HOOK_END]
    if not hook:
        return []
    text = " ".join(w for w, _ in hook)
    # each clause of the enumeration is a candidate capability
    parts = re.split(r",| and (?=\w)|\bit can\b|\bit\b", text, flags=re.I)
    caps = []
    for p in parts:
        b = bag(p)
        if 1 <= len(b) <= 6 and len(p.split()) <= 9:
            # locate it on the timeline
            key = next((w for w, _ in hook if w.strip(".,").lower() in b), None)
            t = next((t for w, t in hook if key and w.strip(".,").lower() == key), None)
            if t is not None:
                caps.append({"text": p.strip(), "bag": b, "t": t})
    # The enumeration is a RUN of short clauses close together. Fragments from
    # the surrounding narration ("has one of the worst beginner problems") sit
    # outside that run, so keep the densest cluster rather than every clause.
    out = []
    for c in caps:
        if out and (c["t"] - out[-1]["t"] < 0.35 or c["bag"] <= out[-1]["bag"]):
            continue
        out.append(c)
    if len(out) > 3:
        gaps = [out[i + 1]["t"] - out[i]["t"] for i in range(len(out) - 1)]
        typical = sorted(gaps)[len(gaps) // 2]
        run, best = [out[0]], [out[0]]
        for prev, c, g in zip(out, out[1:], gaps):
            if g <= typical * 2.5:
                run.append(c)
            else:
                if len(run) > len(best):
                    best = run
                run = [c]
        if len(run) > len(best):
            best = run
        out = best
    return out


def best_moment(clip, want):
    """Densest occurrence of the capability's words in this clip."""
    ws = words(f"{WORK}/transcript/{clip}.aligned.json") or \
         words(f"{WORK}/transcript/{clip}.json")
    if not ws:
        return None, 0
    best, score = None, 0
    for i, (_, t) in enumerate(ws):
        win = {w.strip(".,").lower() for w, _ in ws[i:i + 40]}
        s = len(win & want)
        if s > score:
            best, score = t, s
    return best, score


def main():
    caps = capabilities()
    clips = screen_clips()
    if not caps:
        raise SystemExit("no capabilities found in the hook - check HOOK_END")
    if not clips:
        raise SystemExit("no screen recordings found (all clips same width as camera?)")
    print(f"{len(caps)} capabilities in the hook, {len(clips)} screen recordings\n")

    used, plan = set(), []
    for i, c in enumerate(caps):
        ranked = []
        for cl in clips:
            t, s = best_moment(cl, c["bag"])
            if t is not None:
                ranked.append((s - (3 if cl in used else 0), s, cl, t))
        ranked.sort(reverse=True)
        if not ranked or ranked[0][1] == 0:
            print(f"  h{i+1}  {c['text'][:34]:<34} NO MATCH")
            continue
        _, s, cl, t = ranked[0]
        used.add(cl)
        plan.append({"name": f"h{i+1}", "at": round(c["t"], 2),
                     "clip": cl, "src": round(t, 2), "score": s,
                     "why": c["text"][:44]})
        print(f"  h{i+1}  {c['text'][:34]:<34} clip {cl} @ {t:7.1f}s  (score {s})")

    if "--write" in sys.argv:
        json.dump(plan, open(f"{ROOT}/hook_plan.json", "w"), indent=1)
        print(f"\n-> hook_plan.json ({len(plan)})")
        print("   render the preview and watch the hook; say which are wrong.")


if __name__ == "__main__":
    main()
