#!/usr/bin/env python3
"""
Build the SRT and the chapter list from the finished timeline.

Word timings already exist per source clip, and every piece knows where it
landed, so captions are derived by mapping rather than re-transcribing. That
keeps them frame-accurate against the cut.
"""
import json, os, re
import sys

ROOT = os.environ.get("EDIT_ROOT") or sys.exit(
    "EDIT_ROOT not set. Refusing to guess: a silent default here operates on\n"
    "the WRONG PROJECT, and ~/video-edit/current has never existed.")
if not os.path.isdir(ROOT):
    raise SystemExit(f"EDIT_ROOT not set or missing: {ROOT}")
SLUG = os.path.basename(ROOT.rstrip("/"))
TXT = f"{ROOT}/work/transcript"
OUT = f"{ROOT}/out"

MAX_CHARS = 84          # two lines of ~42
MAX_DUR = 5.6
GAP_BREAK = 0.55        # start a new caption after a pause this long

# Genuinely GENERIC capitalisation only: tools and platforms any of these videos
# might mention. Anything specific to one video - product names, agent names,
# feature names - belongs in that project's terms.json, or it corrupts the next
# video's captions. "sage", "nox" and "pixel" were in here as proper nouns from a
# previous project, so any ordinary use of those words was being capitalised.
FIXES = [
    (r"\bpostgres\b", "Postgres"), (r"\bnotion\b", "Notion"),
    (r"\btelegram\b", "Telegram"), (r"\bgithub\b", "GitHub"),
    (r"\bvercel\b", "Vercel"), (r"\bmac mini\b", "Mac mini"),
    (r"\bcli\b", "CLI"), (r"\byoutube\b", "YouTube"),
    (r"\bai\b", "AI"), (r"\bos\b", "OS"), (r"\bsla\b", "SLA"),
    (r"\breddit\b", "Reddit"), (r"\btiktok\b", "TikTok"),
    (r"\bllm\b", "LLM"), (r"\bllms\b", "LLMs"), (r"\bapi\b", "API"),
    (r"\bapis\b", "APIs"), (r"\brss\b", "RSS"), (r"\bmit\b", "MIT"),
    (r"\bscrum jobs\b", "cron jobs"), (r"\bcrom jobs\b", "cron jobs"),
]


# Per-video vocabulary in $EDIT_ROOT/terms.json: {"cloud code": "Claude Code"}.
# Whisper mangles product names, and which names appear changes every video.
def _terms():
    p = f"{ROOT}/terms.json"
    if not os.path.exists(p):
        return []
    # SPACE AND HYPHEN ARE THE SAME SEPARATOR. Whisper hyphenates on a whim:
    # this video's lexicon had "ex account" -> "X account" and the transcript
    # said "ex-account", so the correction never fired and the film shipped a
    # burned-in caption reading "EX-ACCOUNT" for the presenter's X account. Build the
    # pattern so any run of spaces/hyphens in the KEY matches any run of
    # spaces/hyphens in the text.
    out = []
    for k, v in json.load(open(p)).items():
        pat = r"[\s\-]+".join(re.escape(part) for part in re.split(r"[\s\-]+", k.strip()))
        out.append((r"\b" + pat + r"\b", v))
    return out


FIXES = FIXES + _terms()


def polish(s):
    for pat, rep in FIXES:
        s = re.sub(pat, rep, s, flags=re.I)
    return s


def load_words(clip):
    # Prefer force-aligned timings. Whisper smears the opening tokens of a file
    # across its leading silence - "Hermes" was given 0.01s when the speaker
    # starts at 7.5s - and those words then fall before the first piece and are
    # dropped from the subtitles entirely.
    p_al = f"{TXT}/{clip}.aligned.json"
    d = json.load(open(p_al if os.path.exists(p_al) else f"{TXT}/{clip}.json"))
    return [{"w": w["text"].strip(),
             "a": w["offsets"]["from"] / 1000.0,
             "b": w["offsets"]["to"] / 1000.0}
            for w in d["transcription"] if w["text"].strip()]


def join_words(ws):
    """Join tokens into a readable line.

    The force aligner splits contractions into their own tokens -- "I" then
    "\'ll" -- because they are separate phoneme runs. A plain space join then
    ships "I \'ll see you in the next one". Attach any token that opens with an
    apostrophe, and never put a space before closing punctuation.
    """
    out = ""
    for w in ws:
        t = w["w"] if isinstance(w, dict) else w
        if out and not (t[:1] in "'\u2019" or t[:1] in ",.!?;:"):
            out += " "
        out += t
    return out


def _multi_terms():
    """Lexicon entries that span MORE THAN ONE token, longest first."""
    import json as _j
    pth = f"{ROOT}/terms.json"
    if not os.path.exists(pth):
        return []
    out = []
    for k, v in _j.load(open(pth)).items():
        parts = re.split(r"[\s\-]+", k.strip())
        if len(parts) > 1:
            out.append((len(parts), [re.sub(r"[^a-z0-9]", "", x.lower()) for x in parts], v))
    out.sort(key=lambda x: -x[0])
    return out


def join_clitics(words):
    """Rejoin a contraction the transcript split in two - see the twin of this
    in make_hook_captions.py. `whisper-cli --max-len 1` emits "I" + "'m" as two
    tokens; a token starting with an apostrophe is never a word on its own, so
    it belongs to the one before it. Structural rather than a terms.json list,
    because nothing about it is specific to one video.
    """
    out = []
    for w in words:
        if out and re.match(r"^['\u2019]\w", w["w"]):
            out[-1] = {"w": out[-1]["w"] + w["w"], "a": out[-1]["a"], "b": w["b"]}
        else:
            out.append(dict(w))
    return out


def merge_terms(words):
    """Collapse a lexicon term that the transcript spread over several tokens.

    polish() runs on a finished caption LINE, so it can only fix a term whose
    parts land on the same card. "SQLMap" came back as "SQL" then "map", the
    chunker put the break between them, and the sidecar shipped a line ending
    "...passwords, SQL" and the next one opening "map finds that database".
    No amount of per-line polishing reaches across that boundary.

    So merge at the WORD level, before chunking: wherever the next few tokens
    JOIN to spell a lexicon key, collapse them into one displayable unit that
    keeps the first onset and the last end. A term is then physically incapable
    of being split across two cards.
    """
    multi = _multi_terms()
    if not multi:
        return words
    out, i, hits = [], 0, 0
    while i < len(words):
        hit = None
        for n, parts, rep in multi:
            if i + n > len(words):
                continue
            got = [re.sub(r"[^a-z0-9]", "", w["w"].lower()) for w in words[i:i + n]]
            if got == parts:
                hit = (n, rep)
                break
        if hit:
            n, rep = hit
            tail = words[i + n - 1]["w"]
            # keep whatever punctuation closed the last token, because the
            # chunker's sentence test reads exactly that character
            m = re.search(r"[.,!?;:]+$", tail)
            out.append({"w": rep + (m.group(0) if m else ""),
                        "a": words[i]["a"], "b": words[i + n - 1]["b"]})
            i += n
            hits += 1
        else:
            out.append(words[i])
            i += 1
    if hits:
        print(f"  merged {hits} multi-token term(s) so they cannot split across cards")
    return out


def ts(t):
    h, r = divmod(max(0.0, t), 3600)
    m, s = divmod(r, 60)
    return f"{int(h):02d}:{int(m):02d}:{s:06.3f}".replace(".", ",")


def main():
    pieces = json.load(open(f"{ROOT}/work/pieces.json"))
    t0 = 0.0
    for p in pieces:
        p["t0"] = t0
        p["speed"] = p.get("speed", 1.0) or 1.0
        t0 += (p["b"] - p["a"]) / p["speed"]

    # A word belongs to the piece its onset falls in. Whisper stretches a word's
    # end across the following silence, so ends are clamped. Whisper also drifts
    # an onset into a collapsed silence, so a word landing in a short gap is
    # snapped to the next piece. Long gaps are removed sections, and stay cut.
    SNAP_GAP = 1.6
    cache, words = {}, []
    by_clip = {}
    for p in pieces:
        by_clip.setdefault(p["clip"], []).append(p)

    # PREFER THE TRANSCRIPT OF THE FILM WE ARE ACTUALLY SHIPPING.
    #
    # The per-clip path below transcribes the RAW take and maps each word
    # forward through the cut. That inherits every mistake whisper made on the
    # source -- including words from a removed retake -- and no amount of
    # mapping can remove them: the delivered subtitle ended
    # "...coming your way and channel anyway", where "and channel" came from a
    # line the edit had already cut.
    #
    # align_words.py --master transcribes and force-aligns the FINISHED audio,
    # so its words are the words in the film and its times are already timeline
    # seconds. When it exists, it is strictly better (lessons 74: measure the
    # cut you are delivering, not its ingredients).
    master_words = f"{ROOT}/work/words.aligned.json"
    if os.path.exists(master_words):
        d = json.load(open(master_words))
        words = [{"w": w["text"].strip(),
                  "a": w["offsets"]["from"] / 1000.0,
                  "b": w["offsets"]["to"] / 1000.0}
                 for w in d["transcription"] if w["text"].strip()]
        words.sort(key=lambda w: w["a"])
        print(f"  captions from the delivered audio: {len(words)} words")
        by_clip = {}

    for clip, ps in by_clip.items():
        if clip not in cache:
            cache[clip] = load_words(clip)
        for w in cache[clip]:
            for i, p in enumerate(ps):
                if w["a"] >= p["b"]:
                    continue
                if w["a"] >= p["a"] - 0.02:
                    end = min(w["b"], p["b"])
                    words.append({"w": w["w"],
                                  "a": p["t0"] + (w["a"] - p["a"]) / p["speed"],
                                  "b": p["t0"] + (max(end, w["a"] + 0.08) - p["a"]) / p["speed"]})
                elif i and (p["a"] - ps[i - 1]["b"]) <= SNAP_GAP:
                    words.append({"w": w["w"], "a": p["t0"],
                                  "b": p["t0"] + min(0.4, max(0.1, w["b"] - w["a"]))})
                break
    words.sort(key=lambda w: w["a"])
    words = merge_terms(join_clitics(words))

    # group into captions
    caps, cur = [], []
    for w in words:
        if cur:
            text = join_words(cur)
            too_long = len(text) + 1 + len(w["w"]) > MAX_CHARS
            too_slow = w["b"] - cur[0]["a"] > MAX_DUR
            paused = w["a"] - cur[-1]["b"] > GAP_BREAK
            ended = cur[-1]["w"].endswith((".", "?", "!")) and len(text) > 34
            if too_long or too_slow or paused or ended:
                caps.append(cur)
                cur = []
        cur.append(w)
    if cur:
        caps.append(cur)

    # snapped words share a timestamp and can leave a one-word runt behind;
    # fold anything too short back into its neighbour
    merged = []
    for c in caps:
        short = len(c) < 3 or (c[-1]["b"] - c[0]["a"]) < 1.2
        fits = merged and len(join_words(merged[-1] + c)) <= MAX_CHARS
        if short and fits:
            merged[-1].extend(c)
        else:
            merged.append(c)
    caps = merged

    lines = []
    for i, c in enumerate(caps, 1):
        text = polish(join_words(c)).strip()
        if not text:
            continue
        # wrap to two balanced lines
        if len(text) > 44:
            mid, best = len(text) // 2, None
            for m in re.finditer(r" ", text):
                d = abs(m.start() - mid)
                if best is None or d < best[0]:
                    best = (d, m.start())
            text = text[:best[1]] + "\n" + text[best[1] + 1:]
        end = c[-1]["b"] + 0.12
        if i < len(caps):
            end = min(end, caps[i][0]["a"] - 0.02)
        lines.append(f"{i}\n{ts(c[0]['a'])} --> {ts(max(end, c[0]['a'] + 0.4))}\n{text}\n")

    os.makedirs(OUT, exist_ok=True)
    open(f"{OUT}/{SLUG}.srt", "w").write("\n".join(lines))
    print(f"wrote {len(lines)} captions -> {OUT}/{SLUG}.srt")

    # ---------------------------------------------------------- chapters
    # SOURCE OF TRUTH IS sections.json, which finish.py re-derives against the
    # DELIVERED cut every run, so a chapter time can never drift from the card
    # the viewer actually sees. It used to read work/chapters_raw.json, written
    # by timeline.py - but timeline.py is not one of the pipeline's stages and
    # resolves its own SECTION_CARDS table, so on a project that uses the
    # sections mechanism the file is simply never created and the whole master
    # stage died on FileNotFoundError AFTER the 4K had finished rendering.
    secs = f"{ROOT}/sections.json"
    raw = None
    if os.path.exists(secs):
        raw = [("Intro", 0.0)] + [(x["title"], float(x["t"]))
                                  for x in json.load(open(secs))]
    elif os.path.exists(f"{ROOT}/work/chapters_raw.json"):
        # legacy projects driven by timeline.py's SECTION_CARDS
        g = json.load(open(f"{ROOT}/graphics.json"))
        names = {"Intro": "Intro"}
        for n, cfg in g.get("cards", {}).items():
            names[n] = str(cfg.get("title", n)).replace("|", " ").strip()
        raw = [(names.get(k, k), t)
               for k, t in json.load(open(f"{ROOT}/work/chapters_raw.json"))]
    if not raw:
        print("no sections.json and no chapters_raw.json: skipping chapters")
        return
    # YouTube requires the list to start at 0:00 and to be in ascending order
    raw = sorted(raw, key=lambda r: r[1])
    out = []
    for title, t in raw:
        m, s = divmod(int(round(t)), 60)
        out.append(f"{m}:{s:02d} {str(title).replace('|', ' ').strip()}")
    open(f"{OUT}/chapters.txt", "w").write("\n".join(out) + "\n")
    print("\n".join(out))


if __name__ == "__main__":
    main()
