#!/usr/bin/env python3
"""
Prove a re-cut changed ONLY what you meant it to change.

When the user has approved a cut and then asks for one fix, the danger is not
that the fix fails. It is that the re-cut quietly moves something else and
nobody notices until they watch the whole film again. "I only touched that one
bit" is a claim; this makes it a measurement.

It compares two piece tables at SOURCE level: for each clip, which intervals of
the original footage does each cut keep? Anything present in one and not the
other is a real change, wherever it ended up on the timeline. Timeline positions
shift on every edit, so comparing those would flag the whole film; source
coverage does not move.

Run it BEFORE rendering anything:

    cp work/pieces.json work/pieces_approved.json     # before you touch kills
    ... add kills, recut, add_broll ...
    diff_cut.py work/pieces_approved.json work/pieces.json --expect 5:105-107.6 11:236.3-239

--expect takes clip:from-to windows you intended to change. Any difference
outside them is reported as unexpected and the tool exits non-zero.
"""
import json, os, sys

ROOT = os.environ.get("EDIT_ROOT") or sys.exit("EDIT_ROOT not set")
MIN = 0.02          # ignore differences below a frame; they are rounding


def coverage(path):
    """clip -> merged list of source intervals this cut keeps."""
    out = {}
    for x in json.load(open(path)):
        out.setdefault(x["clip"], []).append((round(x["a"], 3), round(x["b"], 3)))
    for c, spans in out.items():
        spans.sort()
        merged = []
        for a, b in spans:
            if merged and a <= merged[-1][1] + 1e-6:
                merged[-1] = (merged[-1][0], max(b, merged[-1][1]))
            else:
                merged.append((a, b))
        out[c] = merged
    return out


def subtract(keep, minus):
    """intervals in `keep` that `minus` does not cover."""
    res = []
    for a, b in keep:
        cur = [(a, b)]
        for c, d in minus:
            nxt = []
            for x, y in cur:
                if d <= x or c >= y:
                    nxt.append((x, y))
                    continue
                if x < c:
                    nxt.append((x, c))
                if d < y:
                    nxt.append((d, y))
            cur = nxt
        res += [(x, y) for x, y in cur if y - x > MIN]
    return res


def parse_expect(args):
    """['5:105-107.6'] -> {5: [(105.0, 107.6)]}"""
    out = {}
    for a in args:
        clip, rng = a.split(":")
        lo, hi = rng.split("-")
        out.setdefault(int(clip), []).append((float(lo), float(hi)))
    return out


def main():
    argv = [a for a in sys.argv[1:] if not a.startswith("--")]
    old = argv[0] if argv else f"{ROOT}/work/pieces_approved.json"
    new = argv[1] if len(argv) > 1 else f"{ROOT}/work/pieces.json"
    exp = parse_expect(sys.argv[sys.argv.index("--expect") + 1:]) if "--expect" in sys.argv else {}

    for p in (old, new):
        if not os.path.exists(p):
            raise SystemExit(f"missing {p}")
    A, B = coverage(old), coverage(new)
    print(f"comparing SOURCE coverage\n  approved: {os.path.basename(old)}"
          f"\n  new:      {os.path.basename(new)}\n")

    if set(A) != set(B):
        print(f"  *** clip sets differ: only in approved {sorted(set(A)-set(B))}, "
              f"only in new {sorted(set(B)-set(A))}")

    removed = added = 0.0
    unexpected = []
    for c in sorted(set(A) | set(B)):
        for a, b in subtract(A.get(c, []), B.get(c, [])):
            removed += b - a
            ok = any(a >= lo - .05 and b <= hi + .05 for lo, hi in exp.get(c, []))
            print(f"  clip {c:>2}  REMOVED {a:9.2f} - {b:9.2f}  ({b-a:5.2f}s)"
                  f"{'' if ok else '   *** UNEXPECTED ***'}")
            if not ok:
                unexpected.append((c, a, b, "removed"))
        for a, b in subtract(B.get(c, []), A.get(c, [])):
            added += b - a
            ok = any(a >= lo - .05 and b <= hi + .05 for lo, hi in exp.get(c, []))
            print(f"  clip {c:>2}  ADDED   {a:9.2f} - {b:9.2f}  ({b-a:5.2f}s)"
                  f"{'' if ok else '   *** UNEXPECTED ***'}")
            if not ok:
                unexpected.append((c, a, b, "added"))

    if removed == added == 0:
        print("  the two cuts are identical")
    print(f"\nsource removed {removed:.2f}s, added {added:.2f}s")
    if exp:
        print("expected windows: " + ", ".join(
            f"clip {c} {lo}-{hi}" for c, v in exp.items() for lo, hi in v))
    if unexpected:
        print(f"\n*** {len(unexpected)} CHANGE(S) OUTSIDE THE EXPECTED WINDOWS ***")
        print("Do not render. Something other than the requested fix moved.")
        sys.exit(1)
    print("\nCUT DIFF OK" + (" - only the expected windows changed" if exp else ""))


if __name__ == "__main__":
    main()
