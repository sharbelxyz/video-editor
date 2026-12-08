#!/usr/bin/env python3
"""Resolve a spoken phrase to a position on the DELIVERED timeline.

Shared by place.py and rebeat.py. Everything is anchored to words the presenter actually
says, never to a clock time: a clock time drifts on every re-cut, a phrase does
not (lessons 27).

Force-aligned timings are preferred everywhere; whisper's own offsets are a
byproduct of decoding and were out by seconds on this footage (lessons 63).
"""
import json, os, re, sys

E = os.environ.get("EDIT_ROOT") or sys.exit("EDIT_ROOT not set")

_pieces = None
_words: dict[int, list] = {}


def pieces():
    global _pieces
    if _pieces is None:
        _pieces = json.load(open(f"{E}/work/pieces.json"))
        t = 0.0
        for p in _pieces:
            p["t0"] = t
            t += (p["b"] - p["a"]) / (p.get("speed", 1.0) or 1.0)
    return _pieces


def runtime():
    ps = pieces()
    return ps[-1]["t0"] + (ps[-1]["b"] - ps[-1]["a"]) if ps else 0.0


def norm(s):
    return re.sub(r"[^a-z0-9 ]", " ", s.lower()).split()


def words(clip):
    if clip not in _words:
        p = f"{E}/work/transcript/{clip}.aligned.json"
        if not os.path.exists(p):
            p = f"{E}/work/transcript/{clip}.json"
        d = json.load(open(p))
        out = []
        for w in d["transcription"]:
            a, b = w["offsets"]["from"] / 1000, w["offsets"]["to"] / 1000
            for tok in norm(w["text"]):
                out.append((a, b, tok))
        _words[clip] = out
    return _words[clip]


def find_source(clip, phrase, after=0.0):
    """Source seconds at which `phrase` begins on `clip`, at or after `after`.

    `after` is not optional in practice. A beat phrase like "switching models"
    occurs several times in a 7-minute take, and matching the FIRST one put an
    element's beat 59 seconds before its own animation started. Beats are
    always searched forward from the scene's own cue.
    """
    ws = words(clip)
    flat = [w[2] for w in ws]
    tgt = norm(phrase)
    if not tgt:
        return None
    for i in range(len(flat) - len(tgt) + 1):
        if ws[i][0] < after:
            continue
        if flat[i:i + len(tgt)] == tgt:
            return ws[i][0]
    return None


def to_timeline(clip, src):
    """Source time -> timeline time. A cue inside a killed span maps to the
    start of the next surviving piece, which is where the sentence resumes."""
    best = None
    for p in pieces():
        if p["clip"] != clip:
            continue
        if p["a"] <= src < p["b"]:
            return p["t0"] + (src - p["a"]) / (p.get("speed", 1.0) or 1.0)
        if p["a"] >= src and (best is None or p["a"] < best["a"]):
            best = p
    return best["t0"] if best else None


def cue(clip, phrase):
    """Timeline seconds at which `phrase` is spoken, or None."""
    s = find_source(clip, phrase)
    if s is None:
        return None
    return to_timeline(clip, s)


def mmss(t):
    return f"{int(t // 60)}:{t % 60:05.2f}"
