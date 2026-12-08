#!/usr/bin/env python3
"""
Cut away to the dashboard during the opening.

The first minute is where a viewer decides to stay, and sitting on one static
frame while naming five features wastes it. Each cutaway is framed on the thing
being named and drifts slightly closer across the shot.

Placements are given in FINISHED TIMELINE time and mapped back to source here.
Whisper's word times inside the camera takes are unusable for this - it merged
two takes of the same line - but timeline positions read off the finished cut
are reliable.
"""
import json, os

ROOT = os.environ.get("EDIT_ROOT") or os.sys.exit("EDIT_ROOT not set")
WORK = f"{ROOT}/work"
FPS = 50

# A cutback to camera shorter than this, sitting between two cutaways,
# is absorbed into the following cutaway. Below about a second a return
# to the speaker cannot read as intentional.
MIN_CUTBACK = 1.0

# (timeline from, to, video clip, video from, (centre x, centre y, width), note)
# Per-video cutaways live in the project: EDIT_ROOT/broll.json, a list of
# [timeline_from, timeline_to, source, va, crop, "note"] where source is either a
# clip number or "ANIM:<scene>" for a rendered full-frame animation.
def _load_broll():
    p = f"{WORK}/../broll.json"
    if not os.path.exists(p):
        return []
    out = []
    for x in json.load(open(p)):
        out.append((x[0], x[1], x[2], x[3], tuple(x[4]) if x[4] else None, x[5]))
    return out


BROLL = _load_broll()


def q(t):
    return round(t * FPS) / FPS


def main():
    pieces = json.load(open(f"{WORK}/pieces.json"))
    if any(p.get("vclip") or p.get("vfile") for p in pieces):
        print("b-roll already applied")
        return

    t = 0.0
    for p in pieces:
        p["t0"] = t
        t += (p["b"] - p["a"]) / (p.get("speed", 1.0) or 1.0)

    out, added = [], 0
    for p in pieces:
        span = (p["b"] - p["a"]) / (p.get("speed", 1.0) or 1.0)
        hits = [b for b in BROLL if b[0] < p["t0"] + span and b[1] > p["t0"]]
        if not hits or p.get("speed", 1.0) != 1.0:
            out.append({k: v for k, v in p.items() if k != "t0"})
            continue
        cur = p["a"]
        for ts, te, vc, va, crop, note in sorted(hits):
            # timeline -> this piece's source time
            sa = p["a"] + max(0.0, ts - p["t0"])
            sb = p["a"] + min(span, te - p["t0"])
            # Do NOT skip a short fragment: skipping leaves the camera showing
            # for those frames, and a 0.14s cutback between two animations reads
            # as a glitch, not an edit. Two frames is enough, because "vo" makes
            # the fragment continue the animation seamlessly.
            if sb - sa < 2 / FPS:
                continue
            if sa - cur > 0.10:
                out.append({k: v for k, v in p.items() if k != "t0"}
                           | {"a": q(cur), "b": q(sa)})
            # A b-roll span usually crosses several cut pieces, so it emits one
            # piece each - and every one of them would play the animation from
            # its first frame, restarting a 13s scene four times. "vo" is how
            # far into the animation THIS piece starts.
            vo = (p["t0"] + (sa - p["a"])) - ts
            # A RECORDING RESTARTS EXACTLY LIKE AN ANIMATION DOES. `vo` was
            # applied to ANIM sources only, so a screen recording crossing four
            # cut pieces played its first second four times over -- read on
            # delivery as "you re-run the same few seconds of the broll six
            # times in a row". The offset is the same number for both: advance
            # the source read head by how far into the span this piece begins.
            extra = ({"vfile": f"{WORK}/anim/{vc[5:]}.mov", "vo": q(max(0.0, vo))}
                     if isinstance(vc, str) and vc.startswith("ANIM:")
                     else {"vclip": vc, "va": q(va + max(0.0, vo)),
                           "crop": list(crop) if crop else None})
            out.append({k: v for k, v in p.items() if k != "t0"}
                       | {"a": q(sa), "b": q(sb), "note": note} | extra)
            added += 1
            cur = sb
        if p["b"] - cur > 0.10:
            out.append({k: v for k, v in p.items() if k != "t0"} | {"a": q(cur), "b": q(p["b"])})

    # A brief cutback to camera between two animations always reads as a fault.
    # It happens when a b-roll span lands a few frames short of the next one, or
    # when a cut piece boundary falls inside the join. Absorb any camera sliver
    # under MIN_CUTBACK that is sandwiched between two b-roll pieces, giving it
    # to the FOLLOWING animation so the run starts on time and "vo" stays right.
    absorbed = 0
    for i in range(1, len(out) - 1):
        cur, nxt, prv = out[i], out[i + 1], out[i - 1]
        if cur.get("vfile") or cur.get("vclip"):
            continue
        if not (prv.get("vfile") or prv.get("vclip")):
            continue
        if not (nxt.get("vfile") or nxt.get("vclip")):
            continue
        if cur["b"] - cur["a"] >= MIN_CUTBACK:
            continue
        grow = cur["b"] - cur["a"]
        for k in ("vfile", "vclip", "va", "crop", "note"):
            if k in nxt:
                cur[k] = nxt[k]
        # Absorbing a sliver starts the cutaway EARLIER, so its source has to
        # rewind by the same amount or the run repeats those frames. WHEN THERE
        # IS NOTHING TO REWIND INTO -- the usual case, because most cutaways
        # start at vo 0 -- the rewind clamps to zero and the following piece
        # then plays those same frames again: the graphics gate reported it as
        # "agenda.mov piece 2/2 starts 0.00s into the scene, expected 0.14s
        # <-- RESTARTS FROM THE TOP". So whatever the rewind could not absorb is
        # pushed onto the FOLLOWING piece instead, which keeps the run
        # continuous in every case and is a no-op when the rewind fits.
        for key in ("vo", "va"):
            if key == "vo" and "vfile" not in nxt:
                continue
            if key == "va" and ("vfile" in nxt or "va" not in nxt):
                continue
            start = nxt.get(key, 0.0)
            cur[key] = q(max(0.0, start - grow))
            nxt[key] = q(cur[key] + grow)
        absorbed += 1
    if absorbed:
        print(f"absorbed {absorbed} camera sliver(s) under {MIN_CUTBACK}s "
              "sitting between two cutaways")

    for i, x in enumerate(out):
        x["i"] = i
    json.dump(out, open(f"{WORK}/pieces.json", "w"), indent=1)

    t = 0.0
    print(f"inserted {added} cutaways")
    for x in out:
        if x.get("vclip") or x.get("vfile"):
            m, s = divmod(t, 60)
            src = x.get('vfile', '').split('/')[-1] or f"clip {x.get('vclip')}"
            off = f" +{x['vo']:.2f}s in" if x.get("vo") else ""
            print(f"   {int(m)}:{s:05.2f}  {src:<16}{off:<12} {x['note']}")
        t += (x["b"] - x["a"]) / (x.get("speed", 1.0) or 1.0)


if __name__ == "__main__":
    main()
