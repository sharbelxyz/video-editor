#!/usr/bin/env python3
"""A wordless camera sliver plays as a stray shot: "you kept a shot of me just
walking not saying anything for less than a second, so please remove it."

`add_broll` only absorbs slivers BETWEEN two cutaways. This handles the two
cases it leaves behind, and they are not the same job:

  SLIVER -> CUTAWAY   absorbed into the cutaway that follows, by shifting the
                      `vo` of that cutaway's WHOLE run (not only its first
                      piece: moving one piece makes the next jump back, which
                      `verify_graphics` catches). Free, because the cutaway
                      simply starts a little earlier in its own source.

  CUTAWAY -> SLIVER   NOT absorbable. Extending the cutaway that precedes it
                      needs picture past the end of a render that was cut to
                      length, which is how a shot ends up freezing its last
                      frame (lessons 228). This one has to become an explicit
                      kill, so the tool prints the `kills_spec.json` row and
                      says so. That is the round it cost: a 0.32s sliver after
                      a full-frame scene went out because nothing looked for it
                      and nothing could have absorbed it.

THE CAP IS 1.0s, the same number `add_broll` uses. It was 0.30s here, which is
why a 0.32s sliver and a 0.50s sliver both survived a delivery and arrived
together as one note. Two thresholds for one idea is one threshold too many.

Run after add_broll + derive_punch. Exits 1 when it finds a sliver it cannot
absorb, so the chain stops and the kill gets written instead of shipped.
"""
import glob, json, os, sys

E = os.environ["EDIT_ROOT"]
P = json.load(open(f"{E}/work/pieces.json"))

MAX = 1.0

W = {}
for f in glob.glob(f"{E}/work/transcript/*.aligned.json"):
    clip = os.path.basename(f).split(".")[0]
    if clip.isdigit():
        W[int(clip)] = [(w["offsets"]["from"] / 1000, w["offsets"]["to"] / 1000)
                        for w in json.load(open(f))["transcription"]]


def wordless(p):
    """Camera, short, and not a single word onset inside it."""
    if p.get("vfile") or p["b"] - p["a"] >= MAX:
        return False
    return not any(a < p["b"] and b > p["a"] for a, b in W.get(p["clip"], []))


n = 0
for i in range(len(P) - 1):
    s, nx = P[i], P[i + 1]
    d = s["b"] - s["a"]
    if not nx.get("vfile") or not wordless(s):
        continue
    f, v0 = nx["vfile"], nx.get("vo", 0.0)
    for k in ("vfile", "cam", "punch"):
        if k in nx:
            s[k] = nx[k]
    s["vo"] = v0            # the sliver plays the cutaway from where it began
    j = i + 1
    while j < len(P) and P[j].get("vfile") == f:
        P[j]["vo"] = round(P[j].get("vo", 0.0) + d, 3)
        j += 1
    n += 1
    print(f"absorbed piece {i} ({d:.2f}s) into {os.path.basename(f)}")

json.dump(P, open(f"{E}/work/pieces.json", "w"), indent=1)
print(f"{n} sliver(s) absorbed")

# ── WHAT IS LEFT HAS TO BE KILLED, AND THE TOOL SAYS SO IN kills_spec TERMS ──
left = []
t = 0.0
for i, p in enumerate(P):
    # NEXT TO A CUTAWAY, or at either end of the film. A sub-second wordless
    # camera piece BETWEEN two speaking pieces is a pause the dead-air cap
    # owns, and flagging those turns this into noise.
    touches_cut = ((i > 0 and P[i - 1].get("vfile"))
                   or (i + 1 < len(P) and P[i + 1].get("vfile")))
    if wordless(p) and (touches_cut or i == 0 or i == len(P) - 1):
        left.append((t, p))
    t += p["b"] - p["a"]

if left:
    print(f"\n!! {len(left)} wordless camera sliver(s) that cannot be absorbed.")
    print("   Add these to kills_spec.json, re-run make_kills.py, and re-cut:\n")
    for at, p in left:
        print(f'   {{"clip": {p["clip"]}, "from": {p["a"]:.2f}, '
              f'"to": {p["b"]:.2f}, "pin": true,'
              f'\n    "reason": "wordless camera sliver, '
              f'{p["b"] - p["a"]:.2f}s at {int(at // 60)}:{at % 60:05.2f} in the cut"}},')
    sys.exit(1)
