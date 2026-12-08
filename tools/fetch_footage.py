#!/usr/bin/env python3
"""
Pull the raw footage into $EDIT_ROOT/raw.

Referenced by run_all.py's `fetch` stage and never written - the same gap as
run_gates.py. The stage crashed with "No such file" on any project that had not
already been downloaded by hand.

    python3 fetch_footage.py <drive-folder-url>
    python3 fetch_footage.py /path/to/local/folder
    python3 fetch_footage.py            # reads "drive" from brief.json

Afterwards it PROBES what arrived, because a download that half-finished looks
exactly like one that worked until the transcribe stage tries to read a
truncated file.
"""
import json, os, re, shutil, subprocess, sys

ROOT = os.environ.get("EDIT_ROOT") or sys.exit("EDIT_ROOT not set")
RAW = f"{ROOT}/raw"
GDOWN = os.path.expanduser("~/.video-edit-venv/bin/gdown")


def source():
    if len(sys.argv) > 1:
        return sys.argv[1]
    p = f"{ROOT}/brief.json"
    if os.path.exists(p):
        d = json.load(open(p))
        if d.get("drive"):
            return d["drive"]
    raise SystemExit("no source given and no 'drive' in brief.json")


def probe(path):
    r = subprocess.run(
        ["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries",
         "stream=width,height,r_frame_rate,codec_name", "-show_entries",
         "format=duration", "-of", "csv=p=0", path],
        capture_output=True, text=True)
    return r.stdout.strip().replace("\n", "  ") if r.returncode == 0 else None


def main():
    src = source()
    os.makedirs(RAW, exist_ok=True)

    if src.startswith("http"):
        # gdown puts the folder's contents in a subdirectory of cwd. Note there
        # is no --remaining-ok flag; passing one makes gdown exit with a usage
        # error and print nothing useful.
        if not os.path.exists(GDOWN):
            raise SystemExit(f"gdown not found at {GDOWN}; pip install gdown in the venv")
        print(f"downloading {src}")
        r = subprocess.run([GDOWN, "--folder", src], cwd=RAW)
        if r.returncode:
            raise SystemExit("gdown failed - is the folder shared as "
                             "'anyone with the link'?")
    else:
        src = os.path.expanduser(src)
        if not os.path.isdir(src):
            raise SystemExit(f"no such folder: {src}")
        dst = os.path.join(RAW, os.path.basename(src.rstrip("/")))
        if not os.path.exists(dst):
            print(f"copying {src}")
            shutil.copytree(src, dst)

    # VERIFY WHAT ARRIVED. A partial download is indistinguishable from a good
    # one until something tries to decode it.
    clips = {}
    for dirpath, _, files in os.walk(RAW):
        for f in files:
            m = re.match(r"(\d+)\.(mp4|MP4|mov|MOV)$", f)
            if m:
                clips[int(m.group(1))] = os.path.join(dirpath, f)
    if not clips:
        raise SystemExit(f"no numbered clips under {RAW}. Clips must be named "
                         "1.mp4, 2.mp4 ... - the numbers are the running order.")

    print(f"\n{len(clips)} clips")
    bad, total = [], 0.0
    for n in sorted(clips):
        info = probe(clips[n])
        if not info:
            bad.append(n)
            print(f"  clip {n:>2}  UNREADABLE - likely a truncated download")
            continue
        parts = info.split(",")
        try:
            total += float(parts[-1].split()[-1])
        except (ValueError, IndexError):
            pass
        print(f"  clip {n:>2}  {info}")
    if bad:
        raise SystemExit(f"\n{len(bad)} clip(s) unreadable: {bad}. Re-download.")
    print(f"\n{total/60:.1f} min of footage, {len(clips)} clips")
    print("next: channels.py  (mic-on-one-channel check, before anything reads audio)")


if __name__ == "__main__":
    main()
