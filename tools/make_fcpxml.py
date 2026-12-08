#!/usr/bin/env python3
"""
Emit an FCPXML of the same edit so it can be opened and adjusted in Final Cut.

The spine references the ORIGINAL camera and screen files with in and out
points, not my rendered pieces, so every cut stays trimmable. The redacted
any redacted window points at its tracked blur render instead.

Title cards and callouts are connected clips on lane 1. In FCPXML a connected
clip is a CHILD of the storyline clip it anchors to, and its offset is stated in
that parent's own source timebase, so each one is attached to whichever spine
clip is live at its timeline position. Markers are written at the same points so
the graphics are easy to find even if a position needs nudging.
"""
import json, os, subprocess
import sys
from xml.sax.saxutils import escape

ROOT = os.environ.get("EDIT_ROOT") or sys.exit(
    "EDIT_ROOT not set. Refusing to guess: a silent default here operates on\n"
    "the WRONG PROJECT, and ~/video-edit/current has never existed.")
if not os.path.isdir(ROOT):
    raise SystemExit(f"EDIT_ROOT not set or missing: {ROOT}")
SLUG = os.path.basename(ROOT.rstrip("/"))
SRC = next((os.path.join(ROOT, "raw", d) for d in sorted(os.listdir(f"{ROOT}/raw"))
            if os.path.isdir(os.path.join(ROOT, "raw", d))), f"{ROOT}/raw")
WORK = f"{ROOT}/work"
OUT = f"{ROOT}/out/{SLUG}.fcpxml"

FPS = 50
SEQ_W, SEQ_H = 3840, 2160
# Redaction comes from $EDIT_ROOT/redact.json, same as render_pieces.py.
# It was two constants naming one clip of one video; a project without that file
# either referenced a nonexistent asset or pointed the timeline at raw footage
# that was supposed to be redacted, which is a privacy failure, not a glitch.
def _redactions():
    rp = f"{ROOT}/redact.json"
    if not os.path.exists(rp):
        return []
    out = []
    for r in json.load(open(rp)):
        f = r["file"] if os.path.isabs(r["file"]) else os.path.join(ROOT, r["file"])
        if not os.path.exists(f):
            raise SystemExit(f"redact.json points at a missing file: {f}")
        out.append((int(r["clip"]), float(r["from"]), float(r["to"]), f))
    return out


REDACT = _redactions()
PUNCH = 1.045


def t(sec, rate=FPS):
    return f"{round(sec * rate)}/{rate}s"


def probe(path):
    r = subprocess.run(
        ["ffprobe", "-v", "error", "-select_streams", "v:0",
         "-show_entries", "stream=width,height,r_frame_rate",
         "-show_entries", "format=duration", "-of", "json", path],
        capture_output=True, text=True)
    d = json.loads(r.stdout)
    if not d.get("streams"):
        dur = float(subprocess.run(
            ["ffprobe", "-v", "error", "-show_entries", "format=duration",
             "-of", "csv=p=0", path], capture_output=True, text=True).stdout)
        return {"w": 0, "h": 0, "fps": 0, "dur": dur}
    s = d["streams"][0]
    num, den = s["r_frame_rate"].split("/")
    return {"w": s["width"], "h": s["height"], "fps": round(int(num) / int(den)),
            "dur": float(d["format"]["duration"])}


def main():
    pieces = json.load(open(f"{WORK}/pieces.json"))
    plan = json.load(open(f"{WORK}/overlay_plan.json"))["plan"]

    src_path = {}
    for f in os.listdir(SRC):
        n = os.path.splitext(f)[0]
        if n.isdigit():
            src_path[int(n)] = f"{SRC}/{f}"

    # ------------------------------------------------------------ resources
    assets, ids, formats = [], {}, {}

    def fmt_id(w, h, fps):
        key = (w, h, fps)
        if key not in formats:
            formats[key] = f"r-fmt{len(formats) + 1}"
        return formats[key]

    def asset(path, kind="av"):
        if path in ids:
            return ids[path]
        info = probe(path)
        aid = f"r-a{len(ids) + 1}"
        ids[path] = aid
        if info["w"]:
            fmt_id(info["w"], info["h"], info["fps"])
        assets.append((aid, path, info, kind))
        return aid

    for n in sorted(src_path):
        asset(src_path[n])
    redact_ids = {f: asset(f) for _, _, _, f in REDACT}
    for p in plan:
        f = f"{WORK}/overlays/{p['name']}.mov"
        if os.path.exists(f):
            asset(f, "video")
    music = f"{ROOT}/audio/intro_bed.wav"
    music_id = asset(music, "audio") if os.path.exists(music) else None

    seq_fmt = fmt_id(SEQ_W, SEQ_H, FPS)

    L = ['<?xml version="1.0" encoding="UTF-8"?>', '<!DOCTYPE fcpxml>',
         '<fcpxml version="1.10">', '  <resources>']
    for (w, h, fps), fid in formats.items():
        L.append(f'    <format id="{fid}" name="FFVideoFormat{h}p{fps}" '
                 f'frameDuration="1/{fps}s" width="{w}" height="{h}" '
                 f'colorSpace="1-1-1 (Rec. 709)"/>')
    for aid, path, info, kind in assets:
        url = "file://" + path.replace(" ", "%20").replace("&", "&amp;")
        name = escape(os.path.basename(path))
        attrs = [f'id="{aid}"', f'name="{name}"', 'start="0s"',
                 f'duration="{t(info["dur"])}"']
        if kind != "audio":
            attrs += ['hasVideo="1"',
                      f'format="{formats[(info["w"], info["h"], info["fps"])]}"']
        if kind != "video":
            attrs += ['hasAudio="1"', 'audioSources="1"', 'audioChannels="2"',
                      'audioRate="48000"']
        L.append(f'    <asset {" ".join(attrs)}>')
        L.append(f'      <media-rep kind="original-media" src="{url}"/>')
        L.append('    </asset>')
    L += ['  </resources>', '  <library>', '    <event name="Mission Control">',
          '      <project name="Mission Control - assembly">',
          f'        <sequence format="{seq_fmt}" tcStart="0s" tcFormat="NDF" '
          f'audioLayout="stereo" audioRate="48k">', '          <spine>']

    # ---------------------------------------------------------------- spine
    spine = []
    offset = 0.0
    for p in pieces:
        clip, a, b = p["clip"], p["a"], p["b"]
        speed = p.get("speed", 1.0) or 1.0
        dur = (b - a) / speed
        hit = next(((ra, f) for c, ra, rb, f in REDACT
                    if c == clip and a >= ra and b <= rb), None)
        if hit:
            ref, sstart = redact_ids[hit[1]], a - hit[0]
        else:
            ref, sstart = ids[src_path[clip]], a
        spine.append({"ref": ref, "off": offset, "start": sstart, "dur": dur,
                      "name": f"clip{clip} {a:.2f}", "punch": p.get("punch"),
                      "speed": speed, "src": b - a, "kids": []})
        offset += dur
    total = offset

    def host(tl_time):
        """The spine clip live at a timeline position."""
        for i, c in enumerate(spine):
            if c["off"] <= tl_time < c["off"] + c["dur"]:
                return i
        return 0

    # ------------------------------------------- connected graphics + music
    for p in plan:
        f = f"{WORK}/overlays/{p['name']}.mov"
        if not os.path.exists(f):
            continue
        info = probe(f)
        i = host(p["t"])
        parent = spine[i]
        # a child's offset is stated in the parent's source timebase
        child_off = parent["start"] + (p["t"] - parent["off"])
        # FCP position is pixels from frame centre, Y positive upwards
        cx = p["x"] + info["w"] / 2 - SEQ_W / 2
        cy = -(p["y"] + info["h"] / 2 - SEQ_H / 2)
        parent["kids"].append(
            f'              <video name="{p["name"]}" ref="{ids[f]}" lane="1" '
            f'offset="{t(child_off)}" start="0s" duration="{t(info["dur"])}">\n'
            f'                <adjust-transform position="{cx:.1f} {cy:.1f}"/>\n'
            f'              </video>')
        parent["kids"].append(
            f'              <marker start="{t(child_off)}" duration="{t(0.2)}" '
            f'value="{escape(p["name"])}"/>')

    if music_id:
        mdur = probe(music)["dur"]
        p0 = spine[0]
        p0["kids"].insert(0,
            f'              <audio name="intro bed" ref="{music_id}" lane="-1" '
            f'offset="{t(p0["start"])}" start="{t(4.64)}" '
            f'duration="{t(mdur - 4.64)}" role="music"/>')

    for c in spine:
        body = ""
        if c.get("speed", 1.0) != 1.0:
            # a retime is expressed as a two point time map in FCPXML
            body += (f'\n              <timeMap>'
                     f'\n                <timept time="0s" value="0s" interp="linear"/>'
                     f'\n                <timept time="{t(c["dur"])}" '
                     f'value="{t(c["src"])}" interp="linear"/>'
                     f'\n              </timeMap>')
        if c["punch"]:
            body += (f'\n              <adjust-transform '
                     f'scale="{PUNCH} {PUNCH}"/>')
        if c["kids"]:
            body += "\n" + "\n".join(c["kids"])
        if body:
            L.append(f'            <asset-clip name="{escape(c["name"])}" '
                     f'ref="{c["ref"]}" offset="{t(c["off"])}" '
                     f'start="{t(c["start"])}" duration="{t(c["dur"])}" '
                     f'audioRole="dialogue">{body}\n            </asset-clip>')
        else:
            L.append(f'            <asset-clip name="{escape(c["name"])}" '
                     f'ref="{c["ref"]}" offset="{t(c["off"])}" '
                     f'start="{t(c["start"])}" duration="{t(c["dur"])}" '
                     f'audioRole="dialogue"/>')

    L += ['          </spine>', '        </sequence>', '      </project>',
          '    </event>', '  </library>', '</fcpxml>']

    os.makedirs(f"{ROOT}/out", exist_ok=True)
    open(OUT, "w").write("\n".join(L))
    m, s = divmod(total, 60)
    n_kids = sum(len(c["kids"]) for c in spine)
    print(f"wrote {OUT}")
    print(f"  {len(spine)} spine clips, {n_kids} connected elements, "
          f"{int(m)}m {s:04.1f}s")


if __name__ == "__main__":
    main()
