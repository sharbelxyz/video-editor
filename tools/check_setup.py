#!/usr/bin/env python3
"""What this machine is missing, and the one line that installs each thing.

Run this FIRST, before any editing work, on every machine. It touches nothing:
it probes, prints, and exits 1 if anything required is absent. Installing is
the agent's job, one `brew`/`pip` at a time, asking before each.

The reason it exists as a script rather than as a paragraph in SKILL.md: a
checklist an agent reads is a checklist an agent skips. Two of these are
version floors rather than presence checks (Node 18, Python 3.10), one is a
1.5GB model download that fails silently into a 'file not found' six stages
later, and the venv has eight packages whose absence each produce a different
unhelpful traceback. None of that survives being remembered.

    python3 tools/check_setup.py            # report
    python3 tools/check_setup.py --json     # same, machine-readable

Nothing here is macOS-specific except the `how` column, which assumes Homebrew.
On Linux swap in the distro's package manager; the probes are the same.
"""
import argparse, json, os, re, shutil, subprocess, sys

HOME = os.path.expanduser("~")
VENV = os.environ.get("VIDEO_EDIT_VENV", f"{HOME}/.video-edit-venv")
VPY = f"{VENV}/bin/python"
MODEL_DIR = f"{HOME}/video-edit/models"
MODEL = f"{MODEL_DIR}/ggml-large-v3-turbo.bin"
SKILL = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

OK, WARN, BAD = "ok", "optional", "missing"


def run(cmd):
    try:
        p = subprocess.run(cmd, capture_output=True, text=True, timeout=25)
        return (p.stdout + p.stderr).strip()
    except Exception:
        return ""


def ver_tuple(s):
    m = re.search(r"(\d+)\.(\d+)(?:\.(\d+))?", s or "")
    return tuple(int(g or 0) for g in m.groups()) if m else (0, 0, 0)


class Report:
    def __init__(self):
        self.rows = []

    def add(self, state, name, detail, how="", why=""):
        self.rows.append(dict(state=state, name=name, detail=detail, how=how, why=why))

    def missing(self):
        return [r for r in self.rows if r["state"] == BAD]

    def optional(self):
        return [r for r in self.rows if r["state"] == WARN]


def check_binary(rep, exe, label, why, how, min_ver=None, ver_cmd=None):
    path = shutil.which(exe)
    if not path:
        rep.add(BAD, label, f"`{exe}` is not on PATH", how, why)
        return False
    if min_ver:
        got = ver_tuple(run(ver_cmd or [exe, "--version"]))
        if got < min_ver:
            rep.add(BAD, label,
                    f"{'.'.join(map(str, got))} found, {'.'.join(map(str, min_ver))}+ needed",
                    how, why)
            return False
        rep.add(OK, label, f"{'.'.join(map(str, got))} at {path}")
        return True
    rep.add(OK, label, path)
    return True


def check_venv(rep):
    """The venv and its packages, probed by import rather than by pip list.

    `pip list` tells you what was installed; an import tells you what loads.
    They disagree whenever a wheel was built for the wrong architecture, which
    on Apple silicon is the common failure and prints nothing until the stage
    that needs it.
    """
    if not os.path.exists(VPY):
        rep.add(BAD, "python venv", f"no interpreter at {VPY}",
                f"python3 -m venv {VENV}",
                "every tool in tools/ runs against this interpreter")
        return
    rep.add(OK, "python venv", VPY)

    required = {
        "numpy": "frame maths in every gate",
        "scipy": "wav I/O and the alignment maths",
        "cv2": "frame analysis, blur detection, contact sheets",
        "torch": "forced alignment",
        "torchaudio": "forced alignment (MMS_FA bundle)",
        "playwright": "renders the HTML graphic templates",
        "PIL": "composites every overlay",
    }
    optional = {
        "rembg": "speaker cut-outs, skip it if you never use them",
        "onnxruntime": "rembg's runtime",
        "gdown": "pulling footage from a Google Drive folder",
    }
    pipname = {"cv2": "opencv-python-headless", "PIL": "pillow"}

    probe = ";".join(
        f"\ntry:\n import {m}\n print('{m} OK')\nexcept Exception as e:\n print('{m} FAIL')"
        for m in list(required) + list(optional)
    ).replace(";", "")
    out = run([VPY, "-c", probe])
    have = {line.split()[0] for line in out.splitlines() if line.endswith(" OK")}

    for mod, why in required.items():
        if mod in have:
            rep.add(OK, f"  {mod}", "imports")
        else:
            rep.add(BAD, f"  {mod}", "does not import",
                    f"{VENV}/bin/pip install {pipname.get(mod, mod)}", why)
    for mod, why in optional.items():
        if mod in have:
            rep.add(OK, f"  {mod}", "imports")
        else:
            rep.add(WARN, f"  {mod}", "not installed",
                    f"{VENV}/bin/pip install {pipname.get(mod, mod)}", why)

    if "playwright" in have:
        # Ask playwright where the binary IS and look for it, rather than
        # reading `playwright install --dry-run`: that prints every browser it
        # knows about whether or not it is on disk, so parsing it for the word
        # "chromium" reports the same answer in both directions.
        exe = run([VPY, "-c", "from playwright.sync_api import sync_playwright\n"
                             "with sync_playwright() as p: print(p.chromium.executable_path)"])
        exe = exe.splitlines()[-1].strip() if exe else ""
        if exe and os.path.exists(exe):
            rep.add(OK, "  playwright chromium", exe)
        else:
            rep.add(BAD, "  playwright chromium", "browser not downloaded",
                    f"{VENV}/bin/playwright install chromium",
                    "without it every HTML graphic renders as a blank frame")


def check_model(rep):
    if os.path.exists(MODEL):
        gb = os.path.getsize(MODEL) / 1e9
        if gb < 1.0:
            rep.add(BAD, "whisper model", f"{MODEL} is only {gb:.2f}GB, truncated download",
                    f"rm {MODEL} and download it again",
                    "a truncated model loads and then transcribes silence")
        else:
            rep.add(OK, "whisper model", f"{gb:.2f}GB at {MODEL}")
        return
    rep.add(BAD, "whisper model", f"not at {MODEL}",
            f"mkdir -p {MODEL_DIR} && curl -L -o {MODEL} "
            "https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-large-v3-turbo.bin",
            "1.5GB. Nothing transcribes without it, and the failure surfaces "
            "six stages later as a missing JSON")


def check_brand(rep):
    p = f"{SKILL}/brand/brand-guidelines.md"
    if not os.path.exists(p):
        rep.add(BAD, "brand", "brand/brand-guidelines.md is gone", "restore it from the repo",
                "every graphic reads its colours and type from that file")
        return
    head = open(p, encoding="utf-8").read(900)
    if "STATUS: PLACEHOLDER" in head:
        rep.add(BAD, "brand", "still the placeholder",
                "run brand/SETUP.md with the user, then set STATUS: CONFIGURED",
                "editing against the placeholder gives a finished-looking render "
                "in a stranger's palette, which is worse than no render")
    else:
        rep.add(OK, "brand", "configured")


def check_fonts(rep):
    """Whatever the brand names, is it actually installed?

    Fonts are the one requirement the repo cannot ship, so this reads the
    configured brand rather than looking for a fixed family.
    """
    p = f"{SKILL}/brand/brand-guidelines.md"
    if not os.path.exists(p):
        return
    text = open(p, encoding="utf-8").read()
    if "STATUS: PLACEHOLDER" in text[:900]:
        return
    names = set(re.findall(r"`([A-Z][A-Za-z0-9 ]{2,30})`", text))
    if not names:
        return
    dirs = [f"{HOME}/Library/Fonts", "/Library/Fonts", "/System/Library/Fonts",
            f"{HOME}/.local/share/fonts", "/usr/share/fonts"]
    on_disk = ""
    for d in dirs:
        if os.path.isdir(d):
            for root, _, files in os.walk(d):
                on_disk += " ".join(files).lower() + " "
    for n in sorted(names):
        key = n.replace(" ", "").lower()
        if len(key) < 4:
            continue
        if key in on_disk.replace(" ", "").replace("-", "").replace("_", ""):
            rep.add(OK, f"  font {n}", "installed")
        else:
            rep.add(WARN, f"  font {n}", "named in the brand, not found on this machine",
                    "install it, or change the brand file to a face you have",
                    "a missing face silently falls back and every card changes shape")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--json", action="store_true")
    args = ap.parse_args()

    rep = Report()
    check_binary(rep, "ffmpeg", "ffmpeg", "every cut, render and measurement",
                 "brew install ffmpeg")
    check_binary(rep, "ffprobe", "ffprobe", "measuring every source file",
                 "brew install ffmpeg")
    check_binary(rep, "whisper-cli", "whisper-cpp", "transcription",
                 "brew install whisper-cpp")
    check_binary(rep, "node", "node", "Remotion renders the graphics",
                 "brew install node", (18, 0, 0), ["node", "--version"])
    check_binary(rep, "npx", "npx", "running Remotion", "brew install node")
    if sys.version_info < (3, 10):
        rep.add(BAD, "python3", f"{sys.version.split()[0]} found, 3.10+ needed",
                "brew install python@3.12", "the pipeline uses 3.10+ syntax")
    else:
        rep.add(OK, "python3", sys.version.split()[0])
    check_model(rep)
    check_venv(rep)
    check_brand(rep)
    check_fonts(rep)

    if args.json:
        print(json.dumps(rep.rows, indent=2))
        return 1 if rep.missing() else 0

    mark = {OK: "  ok ", BAD: "MISS ", WARN: "note "}
    print("\nSETUP")
    for r in rep.rows:
        print(f"  {mark[r['state']]} {r['name']:<24} {r['detail']}")

    if rep.optional():
        print("\nOPTIONAL, not blocking")
        for r in rep.optional():
            print(f"  {r['name'].strip()}: {r['why']}")
            print(f"    {r['how']}")

    if not rep.missing():
        print("\nREADY. Nothing missing.\n")
        return 0

    print(f"\n{len(rep.missing())} thing(s) missing. Ask before installing each one.\n")
    for r in rep.missing():
        print(f"  {r['name'].strip()}")
        if r["why"]:
            print(f"    why:  {r['why']}")
        print(f"    fix:  {r['how']}\n")
    return 1


if __name__ == "__main__":
    sys.exit(main())
