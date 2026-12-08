#!/usr/bin/env python3
"""
Export every graphic in the film as a still image for the written version.

This does NOT pull frames out of the master. The master's copy of a graphic is
H.264, has the camera bubble composited into the corner, and may carry burnt-in
captions. The graphics are pure functions of t in HTML, so the honest way to get
a still is to re-render the same template at one moment and screenshot it. What
comes out is cleaner than anything the video contains.

Reads what the film already resolved:
  work/overlay_plan.json   cards, callouts and panels with their timeline `t`
  broll.json               ANIM: entries, which give scenes their slot
  graphics.json            the CONTENT, which becomes alt text
  scenes.json              scene aliases and beats

Writes:
  out/graphics/<name>.webp
  out/graphics.manifest.json

  export_stills.py [--force]
  export_stills.py --from-clips [name ...]
  export_stills.py --remotion [name ...]

`--from-clips` is the fallback for projects that predate graphics.json. Instead
of re-rendering from the template it picks the best frame out of the already
rendered work/anim/*.mov and work/overlays/*.mov, and crops it the same way.
Those clips are the animation alone, with no camera composited and no burnt
captions, so they are still far better than the master. Alt text is not
available in that mode: the content lives in graphics.json, which is the file
these projects do not have.
"""
import json, math, os, re, subprocess, sys

import cv2
import numpy as np
from playwright.sync_api import sync_playwright

ROOT = os.environ.get("EDIT_ROOT") or sys.exit(
    "EDIT_ROOT not set. Refusing to guess: a silent default here operates on\n"
    "the WRONG PROJECT, and ~/video-edit/current has never existed.")
if not os.path.isdir(ROOT):
    raise SystemExit(f"EDIT_ROOT not set or missing: {ROOT}")

OUT = f"{ROOT}/out/graphics"
TPL = os.path.join(os.path.dirname(os.path.abspath(__file__)), "overlay")
FORCE = "--force" in sys.argv

# Same viewports the motion renderers use. A still rendered at a different size
# is a different layout, not the same graphic smaller.
KINDS = {
    "card":    {"page": "card.html",    "w": 2550, "h": 690,  "dsf": 1, "alpha": True},
    "callout": {"page": "callout.html", "w": 2340, "h": 690,  "dsf": 1, "alpha": True},
    "panel":   {"page": "panel.html",   "w": 1300, "h": 880,  "dsf": 1, "alpha": True},
    # Scenes lay out at 1920 and rasterise at 2x for the film. A still is read at
    # about 900px, so 1x is already retina here and keeps the file honest.
    "scene":   {"page": "scenes.html",  "w": 1920, "h": 1080, "dsf": 1, "alpha": False},
}

MAX_WIDTH = 1600      # plenty for a 72ch column on a 2x display
SAMPLES = 14          # candidate moments per graphic


def load(name, default=None):
    path = f"{ROOT}/{name}"
    if not os.path.exists(path):
        if default is None:
            raise SystemExit(
                f"{name} is missing. Either the film's earlier stages have not run,\n"
                f"or this project predates graphics.json and has no still export path.")
        return default
    return json.load(open(path))


def alt_for(kind, name, cfg, graphics):
    """Alt text from the CONTENT, never from the file name.

    Every one of these graphics already carries its own words in graphics.json.
    Inventing a description with a model when the real text is sitting right
    here would be both slower and wrong.
    """
    if kind == "card":
        card = (graphics.get("cards") or {}).get(name, {})
        parts = [card.get("kicker", ""), (card.get("title") or "").replace("|", " ")]
        return " - ".join(p.strip() for p in parts if p.strip()) or name
    if kind == "callout":
        return (cfg.get("text") or "").strip() or name
    if kind == "panel":
        panel = (graphics.get("panels") or {}).get(name, {})
        # panel.html reads "rows". Guessing "items" here produced alt text that
        # described an empty panel, which is worse than no alt text at all.
        rows = panel.get("rows") or []
        head = panel.get("eyebrow") or name
        return f"{head}: " + "; ".join(str(r) for r in rows) if rows else head
    beats = cfg.get("beats") or []
    words = [b.get("text") for b in beats if isinstance(b, dict) and b.get("text")]
    return "; ".join(words) if words else cfg.get("scene", name)


def ink(shot: np.ndarray, alpha: bool) -> int:
    """How much of the frame is actually drawn on.

    Picking the last frame does not work: a card spends its final half second
    animating OUT, so `dur` lands on an empty plate. Picking the middle does not
    work either, because a scene builds its beats progressively and the middle
    is half a diagram. Scoring the frames and taking the fullest one is the only
    rule that holds for every template, including ones written later.
    """
    if alpha and shot.shape[2] == 4:
        return int((shot[:, :, 3] > 8).sum())
    grey = cv2.cvtColor(shot[:, :, :3], cv2.COLOR_BGR2GRAY)
    background = int(np.median(grey))
    return int((np.abs(grey.astype(np.int16) - background) > 24).sum())


def _content_mask(img: np.ndarray) -> np.ndarray:
    """Where the graphic actually draws, ignoring the field it draws on.

    A full-frame scene is composed around the camera bubble: the right of the
    stage is a no-draw zone, and the scene's own background (blobs, vignette,
    114deg hatch) fills it. Those are smooth or very low contrast, so
    subtracting a heavily blurred copy leaves type, bars, rules and pasted
    screenshots behind and drops the field. Thresholding raw brightness instead
    would keep the hatch and crop nothing.
    """
    f = img[:, :, :3].astype(np.float32)
    field = cv2.GaussianBlur(f, (0, 0), 25)
    detail = np.abs(f - field).max(axis=2)
    mask = (detail > 26).astype(np.uint8)
    # Grain and hatch survive as single pixels; opening removes them without
    # touching type, which is many pixels wide.
    mask = cv2.morphologyEx(mask, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
    return cv2.dilate(mask, np.ones((9, 9), np.uint8))


def close_gaps(img: np.ndarray, mask: np.ndarray) -> np.ndarray:
    """Collapse empty bands running across the whole still.

    Cropping only removes space at the edges. A scene that puts a screenshot at
    the top and a label at the bottom left, with the camera bubble filling the
    middle right, leaves a hole through the centre that no crop can reach. In
    the film that hole is the presenter's head. In an article it is a reader deciding
    the image is broken.

    Only fully empty bands are closed, and each is left a small gutter so the
    parts do not collide. Anything that would remove more than a third of the
    picture is refused: a still that has been quietly restructured is worse than
    one with a gap.
    """
    height = mask.shape[0]
    rows = mask.sum(axis=1) >= max(2, int(mask.shape[1] * 0.002))
    min_band = max(60, int(height * 0.10))
    gutter = max(16, int(height * 0.035))

    keep, run_start, removed = [], None, 0
    for y in range(height + 1):
        empty = y < height and not rows[y]
        if empty and run_start is None:
            run_start = y
        elif not empty and run_start is not None:
            run = y - run_start
            if run >= min_band:
                keep.append((run_start, run_start + gutter))
                removed += run - gutter
            else:
                keep.append((run_start, y))
            run_start = None
        if not empty and y < height:
            keep.append((y, y + 1))

    if removed <= 0 or removed > height * 0.34:
        return img

    bands = [img[a:b] for a, b in keep if b > a]
    return np.vstack(bands) if bands else img


def crop_to_content(img: np.ndarray, pad_ratio: float = 0.025) -> np.ndarray:
    """Trim a still down to the graphic itself.

    Two different kinds of dead space, one rule. Transparent templates size
    their plate to the content, so a three-row panel leaves a third of the frame
    empty. Full-frame scenes reserve the right of the stage for the camera
    bubble, so the artwork sits off to one side with nothing beside it. On the
    timeline both are filled by the video. In an article both read as a broken
    image, which is what shipped: a chart floating in a wide black rectangle.
    """
    if img.shape[2] == 4:
        mask = (img[:, :, 3] > 8).astype(np.uint8)
    else:
        mask = _content_mask(img)

    height, width = mask.shape
    # A row counts as content only if enough of it is drawn on, so one stray
    # speck cannot hold the whole frame open.
    min_row = max(2, int(width * 0.002))
    min_col = max(2, int(height * 0.002))
    rows = np.where(mask.sum(axis=1) >= min_row)[0]
    cols = np.where(mask.sum(axis=0) >= min_col)[0]
    if not len(rows) or not len(cols):
        return img

    pad_y = int(height * pad_ratio)
    pad_x = int(width * pad_ratio)
    y0, y1 = max(0, rows[0] - pad_y), min(height, rows[-1] + pad_y + 1)
    x0, x1 = max(0, cols[0] - pad_x), min(width, cols[-1] + pad_x + 1)

    # If the crop is implausibly aggressive the detector has misread the
    # artwork. Keeping the whole frame is a worse image; shipping a sliver of
    # one is a broken article.
    if (y1 - y0) * (x1 - x0) < height * width * 0.04:
        print("  (crop looked wrong, keeping the full frame)")
        return img

    cropped = img[y0:y1, x0:x1]
    return close_gaps(cropped, mask[y0:y1, x0:x1])


def decode(png: bytes, alpha: bool) -> np.ndarray:
    flag = cv2.IMREAD_UNCHANGED if alpha else cv2.IMREAD_COLOR
    return cv2.imdecode(np.frombuffer(png, np.uint8), flag)


def best_moment(page, dur, alpha, forced=None):
    """Render candidates across the graphic's life, keep the fullest frame."""
    if forced is not None:
        page.evaluate(f"render({float(forced)})")
        return float(forced), decode(page.screenshot(omit_background=alpha, type="png"), alpha)

    best_t, best_img, best_score = 0.0, None, -1
    for i in range(SAMPLES):
        # Skip the first and last 8%: that is the animation in and out.
        t = dur * (0.08 + 0.84 * i / max(1, SAMPLES - 1))
        page.evaluate(f"render({t})")
        img = decode(page.screenshot(omit_background=alpha, type="png"), alpha)
        if img is None:
            continue
        score = ink(img, alpha)
        # >= so a later, equally full frame wins: for a scene that builds up,
        # the last complete state is the one that reads as finished.
        if score >= best_score:
            best_t, best_img, best_score = t, img, score
    return best_t, best_img


def work_list():
    """[(kind, name, t, dur, cfg)] in timeline order."""
    graphics = load("graphics.json")
    scenes_extra = load("scenes.json", {})
    plan = load("work/overlay_plan.json")["plan"]
    items, unknown = [], []

    for entry in plan:
        kind = entry.get("kind")
        if kind not in ("card", "callout", "panel"):
            # Older projects predate graphics.json and write plan entries with
            # no kind. Skipping in silence looks exactly like "the graphic never
            # made it into the article", so say which ones went.
            unknown.append(entry.get("name", "?"))
            continue
        name = entry["name"]
        if kind == "card":
            cfg = dict((graphics.get("cards") or {}).get(name, {}))
            cfg.setdefault("dur", 4.0)
            cfg.setdefault("railTotal", 0)
            cfg.setdefault("railIndex", -1)
        elif kind == "callout":
            cfg = {"text": entry.get("text", ""), "accent": entry.get("accent", []),
                   "dur": entry.get("dur", 4.0)}
        else:
            cfg = dict((graphics.get("panels") or {}).get(name, {}))
            cfg.setdefault("dur", entry.get("dur", 8.0))
        items.append(("card" if kind == "card" else kind, name, entry["t"],
                      float(cfg.get("dur", 4.0)), cfg))

    for a, b, src, *_ in (tuple(x) for x in load("broll.json", [])):
        if isinstance(src, str) and src.startswith("ANIM:"):
            name = src[5:]
            dur = (int((b - a) * 50) + 1) / 50
            cfg = {"scene": (scenes_extra.get(name) or {}).get("scene", name), "dur": dur}
            cfg.update(scenes_extra.get(name, {}))
            items.append(("scene", name, float(a), dur, cfg))

    if unknown:
        print(f"skipping {len(unknown)} plan entr{'y' if len(unknown)==1 else 'ies'} "
              f"with no kind (pre-graphics.json): {', '.join(unknown)}\n")

    items.sort(key=lambda i: i[2])
    return items, graphics


def clip_paths(names):
    """name -> rendered clip, preferring anim over overlays."""
    found = {}
    for folder in (f"{ROOT}/work/anim", f"{ROOT}/work/overlays"):
        if not os.path.isdir(folder):
            continue
        for f in sorted(os.listdir(folder)):
            stem, ext = os.path.splitext(f)
            if ext.lower() in (".mov", ".mp4") and stem not in found:
                found[stem] = os.path.join(folder, f)
    return {n: found[n] for n in names if n in found} if names else found


def still_from_clip(path, samples=SAMPLES):
    """The fullest frame in a rendered clip, by the same ink rule."""
    cap = cv2.VideoCapture(path)
    total = int(cap.get(cv2.CAP_PROP_FRAME_COUNT) or 0)
    if total <= 0:
        cap.release()
        return None
    best, best_score = None, -1
    for i in range(samples):
        # Same window as a re-render: skip the animation in and out.
        pos = int(total * (0.08 + 0.84 * i / max(1, samples - 1)))
        cap.set(cv2.CAP_PROP_POS_FRAMES, min(pos, total - 1))
        ok, frame = cap.read()
        if not ok or frame is None:
            continue
        score = int(_content_mask(frame).sum())
        if score >= best_score:
            best, best_score = frame, score
    cap.release()
    return best


def from_clips(names):
    os.makedirs(OUT, exist_ok=True)
    clips = clip_paths(names)
    missing = [n for n in names if n not in clips]
    if missing:
        print(f"no clip found for: {', '.join(missing)}")
    if not clips:
        raise SystemExit("nothing to do")

    for name, path in clips.items():
        img = still_from_clip(path)
        if img is None:
            print(f"FAILED {name}: could not read {os.path.basename(path)}")
            continue
        img = crop_to_content(img)
        if img.shape[1] > MAX_WIDTH:
            scale = MAX_WIDTH / img.shape[1]
            img = cv2.resize(img, (MAX_WIDTH, round(img.shape[0] * scale)),
                             interpolation=cv2.INTER_AREA)
        dst = f"{OUT}/{name}.webp"
        cv2.imwrite(dst, img, [cv2.IMWRITE_WEBP_QUALITY, 92])
        print(f"{name:<14} {img.shape[1]}x{img.shape[0]}  {os.path.getsize(dst)//1024}kb"
              f"  <- {os.path.basename(path)}")
    print(f"\nstills -> {OUT}")
    print("no manifest written: alt text and timings live in graphics.json,\n"
          "which this project does not have. Keep the alt text already in article.md.")


def frame_size():
    """The composition's frame width, so stillSafeX can retire the safe area."""
    theme = f"{ROOT}/remotion/src/theme.ts"
    if os.path.exists(theme):
        m = re.search(r"export const W\s*=\s*(\d+)", open(theme).read())
        if m:
            return int(m.group(1))
    return 3840


def best_frame_index(path):
    """Which frame of a rendered clip is fullest, by the same ink rule."""
    cap = cv2.VideoCapture(path)
    total = int(cap.get(cv2.CAP_PROP_FRAME_COUNT) or 0)
    best, best_score = 0, -1
    for i in range(SAMPLES):
        idx = int(total * (0.08 + 0.84 * i / max(1, SAMPLES - 1)))
        cap.set(cv2.CAP_PROP_POS_FRAMES, min(idx, max(0, total - 1)))
        ok, frame = cap.read()
        if not ok or frame is None:
            continue
        score = int(_content_mask(frame).sum())
        if score >= best_score:
            best, best_score = idx, score
    cap.release()
    return best


def from_remotion(names):
    """Re-render each graphic composed for the whole frame, then crop.

    The two do different jobs and both are needed. Re-rendering with
    stillSafeX fixes the composition: the layout centres on the full frame
    instead of on the stage left of the camera bubble. Cropping then removes
    whatever dead space the composition still leaves at its edges, which is
    usually the band under a bottom-anchored caption.
    """
    project = f"{ROOT}/remotion"
    entry = f"{project}/src/index.ts"
    if not os.path.exists(entry):
        raise SystemExit(f"no Remotion project at {project}")
    if not os.path.exists(f"{project}/src/stillsafe.ts"):
        raise SystemExit(
            "This project's components still hardcode SAFE_X.\n"
            "Add src/stillsafe.ts and route each `const SAFE_X = N` through\n"
            "`safeX(N)`, or use --from-clips instead.")

    os.makedirs(OUT, exist_ok=True)
    clips = clip_paths(names)
    full = frame_size()
    tmp = f"{ROOT}/work/_stills"
    os.makedirs(tmp, exist_ok=True)

    # No names means "every graphic", which is what clip_paths already returned.
    # Iterating `names` instead of `clips` made the no-argument form -- the one
    # the docs show -- print its destination and export nothing, which reads
    # exactly like the renderer failing.
    # stills.json applies to THIS path too. It was only read by the Playwright
    # path, so an override written to fix a mid-build frame changed nothing and
    # looked like the override syntax was wrong.
    overrides = load("stills.json", {})
    fps = FPS if "FPS" in globals() else 50

    for name in (names or sorted(clips)):
        over = overrides.get(name, {})
        if over.get("skip"):
            print(f"skip {name} (stills.json)")
            continue
        # The clip and the composition share a timeline at the same fps, so the
        # cheap local search picks the frame and Remotion only renders that one.
        if "t" in over:
            index = int(round(float(over["t"]) * fps))
            print(f"{name:<14} frame from stills.json t={over['t']}s")
        else:
            index = best_frame_index(clips[name]) if name in clips else None
        png = f"{tmp}/{name}.png"
        # STILL-SAFE WIDTH, PER GRAPHIC. Retiring the safe area entirely is
        # right for a layout that CENTRES on it, and wrong for one that spans
        # LX..SAFE_X: those reserve a left inset and let the camera bubble be
        # the right margin, so at the full frame width the content runs to the
        # last pixel. The crop cannot add a margin that the composition never
        # drew, so `pairings` bled off the right edge and `memopts` lost the
        # "4 PROVIDERS" footer. stills.json can name a narrower one:
        #     {"memopts": {"safeX": 3690}}      // 3840 minus its own LX
        safe = int(over.get("safeX", full))
        cmd = ["npx", "remotion", "still", "src/index.ts", name, png,
               f"--props={json.dumps({'stillSafeX': safe})}", "--log=error"]
        if index is not None:
            cmd.insert(-1, f"--frame={index}")
        if subprocess.call(cmd, cwd=project) != 0:
            print(f"FAILED {name}: remotion still returned non-zero")
            continue

        img = cv2.imread(png, cv2.IMREAD_UNCHANGED)
        if img is None:
            print(f"FAILED {name}: could not read {png}")
            continue
        img = crop_to_content(img)
        if img.shape[1] > MAX_WIDTH:
            scale = MAX_WIDTH / img.shape[1]
            img = cv2.resize(img, (MAX_WIDTH, round(img.shape[0] * scale)),
                             interpolation=cv2.INTER_AREA)
        dst = f"{OUT}/{name}.webp"
        cv2.imwrite(dst, img, [cv2.IMWRITE_WEBP_QUALITY, 92])
        print(f"{name:<14} frame {str(index):>4}  {img.shape[1]}x{img.shape[0]}"
              f"  {os.path.getsize(dst)//1024}kb")

    print(f"\nstills -> {OUT}")


def main():
    if "--remotion" in sys.argv:
        names = [a for a in sys.argv[1:] if not a.startswith("-")]
        return from_remotion(names)

    if "--from-clips" in sys.argv:
        names = [a for a in sys.argv[1:] if not a.startswith("-")]
        return from_clips(names)

    os.makedirs(OUT, exist_ok=True)
    items, graphics = work_list()
    if not items:
        raise SystemExit("no graphics found; nothing to export")

    overrides = load("stills.json", {})
    manifest, failed = [], []

    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        pages = {}
        for kind, spec in KINDS.items():
            page = browser.new_page(viewport={"width": spec["w"], "height": spec["h"]},
                                    device_scale_factor=spec["dsf"])
            page.goto("file://" + os.path.join(TPL, spec["page"]))
            page.wait_for_timeout(400)
            pages[kind] = page

        for kind, name, t, dur, cfg in items:
            over = overrides.get(name, {})
            if over.get("skip"):
                print(f"skip {name} (stills.json)")
                continue

            dst = f"{OUT}/{name}.webp"
            spec = KINDS[kind]
            if not FORCE and os.path.exists(dst) and os.path.getsize(dst) > 2000:
                print(f"have {name}")
            else:
                # One graphic with a malformed config must not cost the other
                # fourteen. A template throwing inside setup() used to abort the
                # whole export; now it costs exactly one image, and says so.
                try:
                    page = pages[kind]
                    page.evaluate("c => setup(c)", cfg)
                    at, img = best_moment(page, dur, spec["alpha"], over.get("t"))
                except Exception as e:
                    failed.append(name)
                    print(f"FAILED {name} ({kind}): {str(e).splitlines()[0][:120]}")
                    continue
                if img is None:
                    failed.append(name)
                    print(f"FAILED {name}: nothing rendered")
                    continue
                if over.get("crop") is not False:
                    img = crop_to_content(img)
                if img.shape[1] > MAX_WIDTH:
                    scale = MAX_WIDTH / img.shape[1]
                    img = cv2.resize(img, (MAX_WIDTH, round(img.shape[0] * scale)),
                                     interpolation=cv2.INTER_AREA)
                cv2.imwrite(dst, img, [cv2.IMWRITE_WEBP_QUALITY, 92])
                print(f"{name:<10} {kind:<8} {int(t//60)}:{t%60:05.2f}  "
                      f"still@{at:.2f}s  {img.shape[1]}x{img.shape[0]}  "
                      f"{os.path.getsize(dst)//1024}kb")

            shape = cv2.imread(dst, cv2.IMREAD_UNCHANGED)
            manifest.append({
                "name": name,
                "kind": kind,
                "file": f"graphics/{name}.webp",
                "timestamp": round(t, 2),
                "width": int(shape.shape[1]),
                "height": int(shape.shape[0]),
                "transparent": bool(spec["alpha"]),
                "alt": alt_for(kind, name, cfg, graphics),
            })

        browser.close()

    chapters = load("work/chapters_raw.json", [])
    json.dump({"graphics": manifest, "chapters": chapters},
              open(f"{ROOT}/out/graphics.manifest.json", "w"), indent=2)
    if failed:
        print(f"\n{len(failed)} graphic(s) produced no still: {', '.join(failed)}")
    print(f"\n{len(manifest)} stills -> {OUT}")
    print(f"manifest -> {ROOT}/out/graphics.manifest.json")


if __name__ == "__main__":
    main()
