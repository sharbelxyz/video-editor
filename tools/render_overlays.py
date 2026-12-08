#!/usr/bin/env python3
"""
Render each animated overlay to a transparent ProRes 4444 clip.

The animation is a pure function of t in card.html, so Chromium can be stepped
frame by frame and the result is deterministic. Only the card element is
rendered, not a full 4K frame, which keeps this fast and the text crisp.
"""
import hashlib, json, os, subprocess, sys
from playwright.sync_api import sync_playwright

ROOT = os.environ.get("EDIT_ROOT") or sys.exit(
    "EDIT_ROOT not set. Refusing to guess: a silent default here operates on\n"
    "the WRONG PROJECT, and ~/video-edit/current has never existed.")
if not os.path.isdir(ROOT):
    raise SystemExit(f"EDIT_ROOT not set or missing: {ROOT}")
OUT = f"{ROOT}/work/overlays"
# the template lives with the skill, not in the project
PAGE = "file://" + os.path.join(os.path.dirname(os.path.abspath(__file__)),
                                "overlay", "card.html")
FPS = 50
W, H = 2550, 690

def cards():
    """name -> card config, read from the project's graphics.json.

    Card CONTENT belongs to the video, not the engine. An earlier version had
    the previous video's section titles baked in here, so every new project
    silently rendered the wrong cards.

    graphics.json:
      {"cards": {"sec0": {"kicker": "...", "title": "TWO|LINES",
                          "sub": "...", "railTotal": 7, "railIndex": 0,
                          "dur": 4.2, "mode": "warn"}},
       "section_cards": [["sec0", 3, null, 1.0]]}

    "|" in a title is an explicit line break. Omit "sub" on a railed card and it
    shows NN / NN instead.
    """
    g = json.load(open(f"{ROOT}/graphics.json"))
    c = g.get("cards")
    if not c:
        raise SystemExit("graphics.json has no 'cards' block; nothing to render")
    named = {n for n, *_ in (tuple(x) for x in g.get("section_cards", []))}
    missing = named - set(c)
    if missing:
        raise SystemExit(f"section_cards references cards with no content: {sorted(missing)}")
    for n, cfg in c.items():
        cfg.setdefault("dur", 4.0)
        cfg.setdefault("railTotal", 0)
        cfg.setdefault("railIndex", -1)
    return c


def _tpl_sig():
    """Hash of the templates that draw an overlay. Editing card.html has to
    invalidate every card, or the edit silently never reaches the video."""
    h = hashlib.sha1()
    d = os.path.join(os.path.dirname(os.path.abspath(__file__)), "overlay")
    for f in sorted(os.listdir(d)):
        if f.endswith((".html", ".css", ".js")):
            h.update(f.encode())
            h.update(open(os.path.join(d, f), "rb").read())
    return h.hexdigest()[:16]


TPL_SIG = _tpl_sig()


def render_one(page, name, cfg):
    out = f"{OUT}/{name}.mov"
    # Cache key covers the template AND the card config, not just existence.
    sig = hashlib.sha1(
        (TPL_SIG + json.dumps(cfg, sort_keys=True, default=str)).encode()
    ).hexdigest()[:16]
    sigf = f"{OUT}/{name}.sig"
    if (os.path.exists(out) and os.path.getsize(out) > 5000
            and os.path.exists(sigf) and open(sigf).read().strip() == sig):
        print(f"skip {name}")
        return
    page.evaluate("cfg => setup(cfg)", cfg)
    n = int(cfg["dur"] * FPS)
    ff = subprocess.Popen([
        "ffmpeg", "-v", "error", "-y",
        "-f", "image2pipe", "-vcodec", "png", "-r", str(FPS), "-i", "-",
        "-c:v", "prores_ks", "-profile:v", "4444", "-pix_fmt", "yuva444p10le",
        "-alpha_bits", "8", out], stdin=subprocess.PIPE)
    for i in range(n):
        page.evaluate(f"render({i / FPS})")
        ff.stdin.write(page.screenshot(omit_background=True, type="png"))
    ff.stdin.close()
    ff.wait()
    open(sigf, 'w').write(sig)
    print(f"{name}: {n} frames -> {out}")


def main():
    os.makedirs(OUT, exist_ok=True)
    cfgs = cards()
    json.dump({k: v for k, v in cfgs.items()}, open(f"{ROOT}/work/cards.json", "w"), indent=2)
    with sync_playwright() as p:
        b = p.chromium.launch()
        page = b.new_page(viewport={"width": W, "height": H},
                          device_scale_factor=1)
        page.goto(PAGE)
        page.wait_for_timeout(400)
        for name, cfg in cfgs.items():
            render_one(page, name, cfg)
        b.close()
    print("overlays done")


if __name__ == "__main__":
    main()
