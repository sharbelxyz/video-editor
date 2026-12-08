#!/usr/bin/env python3
"""
Hook captions, chunked on breath rather than on a word counter.

Template captions look cheap for one reason: they treat every word as equal  - 
fixed 2-3 word groups on a timer, uniform size, uniform bounce. This does three
things differently, all of which are possible because the pipeline already has
per-token timings from whisper:

  1. Chunks break where the speaker ACTUALLY pauses, so caption rhythm follows
     delivery instead of fighting it. That is the biggest tell.
  2. One word per chunk carries the meaning and is emphasised; the rest is
     scaffolding. Template captions never do this.
  3. Every word carries its own onset, so it can land on its own frame rather
     than the chunk's start.

Writes captions.json in TIMELINE seconds, ready for the renderer.
"""
import json, os, re, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from timeline import Timeline

ROOT = os.environ.get("EDIT_ROOT") or sys.exit(
    "EDIT_ROOT not set. Refusing to guess: a silent default here operates on\n"
    "the WRONG PROJECT, and ~/video-edit/current has never existed.")
WORK = f"{ROOT}/work"

def _hook_end():
    """Where the hook ends: the timeline position of the FIRST SECTION CARD.

    THE DEFAULT WAS THE BUG. This was `float(os.environ.get("HOOK_END", "56"))`,
    and a number nobody passed is a number nobody checked: on a film whose hook
    ended at 0:40 the captions ran sixteen seconds into section 1, over the
    section card, with the music still under them. The note was "the hook ends
    here, yet you keep the subtitles and don't start section title 1, read the
    script". The script says exactly where it ends, and so does the cut -- the
    first section card is placed on the first line UNDER the first heading, so
    its position IS the end of the hook. Derive it; never default it.

    The environment variable still wins, for a film with no section cards at
    all, but with nothing to read and nothing passed this raises rather than
    guessing.
    """
    env = os.environ.get("HOOK_END")
    if env:
        return float(env)
    ov = f"{ROOT}/overlays.json"
    if not os.path.exists(ov):
        sys.exit("make_hook_captions: no overlays.json and no HOOK_END. The hook\n"
                 "ends where the first section card lands; run place.py first.")
    rows = json.load(open(ov))
    first = None
    try:
        sys.path.insert(0, ROOT)
        import plan
        rail = list(getattr(plan, "RAIL", []) or [])
        by = {r["id"]: r["t"] for r in rows}
        first = next((by[i] for i in rail if i in by), None)
    except Exception:
        pass
    if first is None:
        first = min((r["t"] for r in rows), default=None)
    if first is None:
        sys.exit("make_hook_captions: overlays.json is empty, so the hook has no end")
    return float(first)


HOOK_END = _hook_end()   # captions stop where section 1 starts, never at a default
GAP = 0.13          # a pause this long ends a chunk
MAX_WORDS = 4
MAX_CHUNK_S = 1.9

# words that can never be the emphasis: they carry no meaning on their own
STOP = set("""a an the and or but so if of to in on at by for with from as is am are was
were be been being it its it's this that these those i i'm you your you're we we're they
the presenter she the presenter her the presenter's my me our us them there here what when where how why can could would
should will just do does did done not no yes very really more most much many some any all
into out up down over under than then them""".split())


MAX_WORD_S = 0.95      # no single word is spoken for longer than this


# THE ON-SCREEN CAPTIONS GET THE LEXICON TOO. This module wrote captions.json
# straight from the raw whisper tokens, so terms.json - which make_captions.py
# applies to the .srt - never touched the text that is BURNED INTO THE PICTURE.
# The two caption paths disagreed: the sidecar said one thing and the frame said
# another, and only the frame is visible. See lessons 160.
def _terms():
    p = f"{ROOT}/terms.json"
    if not os.path.exists(p):
        return []
    out = []
    for k, v in json.load(open(p)).items():
        pat = r"[\s\-]+".join(re.escape(part) for part in re.split(r"[\s\-]+", k.strip()))
        out.append((r"\b" + pat + r"\b", v))
    return sorted(out, key=lambda kv: -len(kv[0]))


_TERMS = _terms()


def _multi():
    """Lexicon entries whose KEY is more than one word, longest first.

    Returns (token_count, [word, ...], replacement). Built from terms.json
    directly rather than from the compiled single-token patterns, so what is
    matched here is exactly what the author wrote.
    """
    p = f"{ROOT}/terms.json"
    if not os.path.exists(p):
        return []
    out = []
    for k, v in json.load(open(p)).items():
        parts = [w for w in re.split(r"[\s\-]+", k.strip()) if w]
        if len(parts) > 1:
            out.append((len(parts), [w.lower() for w in parts], v))
    return sorted(out, key=lambda x: -x[0])


_MULTI = _multi()


def polish(s):
    for pat, rep in _TERMS:
        s = re.sub(pat, rep, s, flags=re.I)
    return s


def join_clitics(toks):
    """Rejoin a contraction that the transcript split into two tokens.

    `whisper-cli --max-len 1` emits one token per WORD PIECE, and it treats a
    clitic as its own piece: "I" + "'m", "Let" + "'s", "don" + "'t". Burned into
    the picture that reads as `and I 'm going` and `Let 's get started` - which
    is the lessons-160 shape yet again, the visible path spelling ordinary
    English wrong.

    Enumerating every contraction in terms.json would work and would also be
    wrong: there is nothing video-specific about it, and the next video would
    start from the same broken default. So it is handled structurally instead  - 
    a token that STARTS with an apostrophe is never a word on its own, so it
    belongs to the token before it. The merged unit keeps the first onset and
    the last end, exactly as merge_terms does.
    """
    out = []
    for w, a, b in toks:
        if out and re.match(r"^['\u2019]\w", w):
            pw, pa, _ = out[-1]
            out[-1] = (pw + w, pa, b)
        else:
            out.append((w, a, b))
    return out


def merge_terms(toks):
    """Apply MULTI-WORD lexicon entries across adjacent tokens.

    `polish` runs on ONE token at a time, so a key like "deep seek" -> DeepSeek
    can never match: whisper emits "Deep" and "Seek" as separate tokens and each
    is polished alone. The burned-in captions therefore shipped the product's
    own name as two words while the .srt sidecar, which polishes whole caption
    lines, spelled it correctly - lessons 160's exact shape, and again it is the
    visible path that was wrong.

    So: walk the tokens, and wherever the next few JOIN to form a lexicon key,
    collapse them into one word that keeps the FIRST token's onset and the LAST
    token's end. Same merge make_captions does for spelled-out numbers
    (lessons 67); a caption word must stay one displayable unit.

    Longest key first, so "deep seek harness" wins over "deep seek".
    """
    if not _MULTI:
        return toks
    out, i = [], 0
    while i < len(toks):
        hit = None
        for n, parts, rep in _MULTI:
            if i + n > len(toks):
                continue
            got = [re.sub(r"[^a-z0-9]", "", t[0].lower()) for t in toks[i:i + n]]
            want = [re.sub(r"[^a-z0-9]", "", w) for w in parts]
            if got == want:
                hit = (n, rep)
                break
        if hit:
            n, rep = hit
            a = toks[i][1]
            b = toks[i + n - 1][2]
            # KEEP THE LAST TOKEN'S TRAILING PUNCTUATION. The replacement is a
            # bare string, so merging "Cloud" + "Code," -> "Claude Code" DROPPED
            # the comma - and the chunker's sentence-break test reads exactly
            # that character. The result was "apps with Claude Code, building"
            # on one card: the end of one clause and the start of the next, the
            # thing the presenter has asked never to happen (lessons 107). Punctuation is
            # not decoration here, it is the break signal.
            tail = ""
            last = str(toks[i + n - 1][0]).rstrip()
            while last and last[-1] in ".,?!;:…":
                tail = last[-1] + tail
                last = last[:-1]
            out.append((rep + tail, a, b) + tuple(toks[i][3:]))
            i += n
        else:
            out.append(toks[i])
            i += 1
    return out


def _speech(clip):
    """Measured speech spans for a clip, from the VAD."""
    try:
        return [(float(a), float(b))
                for a, b in json.load(open(f"{WORK}/speechmap.json")).get(str(clip), [])]
    except Exception:
        return []


def tokens(clip):
    """(text, start_s, end_s) per whisper token for one clip.

    Whisper stretches the first tokens of a file across leading silence - the
    opening word can be given a 3.8s span starting at t=0 when the speaker does
    not begin until 7.3s. A caption built on that fires over dead air and then
    snaps. Every token is therefore constrained to the VAD's measured speech
    spans, and no word is allowed to last longer than a word can be spoken.
    """
    # Prefer force-aligned timings when they exist. Whisper's offsets are a
    # byproduct of decoding: on this video it put the first word at 0.01s with a
    # 3.8s duration when the speaker does not begin until 7.32s. align_words.py
    # measures instead of guessing, and the clamping below becomes a no-op.
    p = f"{WORK}/transcript/{clip}.aligned.json"
    aligned = os.path.exists(p)
    if not aligned:
        p = f"{WORK}/transcript/{clip}.json"
    if not os.path.exists(p):
        return []
    spans = [] if aligned else _speech(clip)
    out = []
    for t in json.load(open(p)).get("transcription", []):
        w = polish((t.get("text") or "").strip())
        if not w:
            continue
        o = t.get("offsets") or {}
        a, b = o.get("from"), o.get("to")
        if a is None or b is None:
            continue
        a, b = a / 1000.0, b / 1000.0
        if spans:
            # the END of a token is the reliable edge; place the word inside
            # whichever speech span actually contains it
            sp = next((s for s in spans if s[0] <= b <= s[1]), None)
            if sp is None:
                sp = min(spans, key=lambda s: min(abs(s[0] - b), abs(s[1] - b)))
                b = min(max(b, sp[0]), sp[1])
            a = max(a, sp[0])
        if b - a > MAX_WORD_S:          # trim a smeared span back to the word
            a = b - MAX_WORD_S
        if b <= a:
            # the whole span sat in silence; give the word a nominal length at
            # the speech onset rather than losing it from the caption
            b = a + 0.28
        out.append((w, a, b))
    # Collapse multi-word lexicon keys into one displayable word. Without this
    # the burned-in captions spell the product's own name as two words, because
    # `polish` only ever sees one token at a time (lessons 160).
    return merge_terms(join_clitics(out))


def emphasis(words):
    """The word a viewer should land on. Longest content word, ties to the later
    one, because the payload usually arrives at the end of a phrase."""
    best, bi = None, 0
    for i, w in enumerate(words):
        c = "".join(ch for ch in w.lower() if ch.isalnum())
        if not c or c in STOP or len(c) < 4:
            continue
        if best is None or len(c) >= len(best):
            best, bi = c, i
    return bi if best else max(range(len(words)), key=lambda i: len(words[i]))


def no_caption_spans():
    """Timeline spans where a caption must not appear.

    Three sources. First, b-roll shots, which carry their own label. Second,
    every stretch showing a screen recording rather than the presenter - a
    screen share already has text on it, so a caption over it is double-reading.
    Third, any alpha overlay whose content reaches into the caption's own band:
    both are bottom-anchored, and nothing else in the pipeline compares them.

    That second test used to classify by SOURCE RESOLUTION, per clip. Two things
    were wrong with it. It listed `raw/` directly while the clips actually live
    in `raw/<folder>/`, so the stem was never a digit, the map came back empty,
    and the whole branch silently did nothing. And even repaired it is per-FILE,
    while this presenter cuts to a full-frame camera shot WITHOUT stopping the
    screen recording - 67% of one 5-minute capture here is plain talking head,
    in stretches as short as 3.4s. A per-clip verdict suppresses captions across
    all of it.

    So the truth comes from `camera_spans.json` (detect_camera_only.py), which
    measures the picture rather than the container, and the source spans are
    mapped through the piece table onto the timeline."""
    spans = []
    bp = f"{ROOT}/broll.json"
    if os.path.exists(bp):
        for r in json.load(open(bp)):
            if isinstance(r, list) and len(r) >= 3:
                spans.append((float(r[0]), float(r[1])))

    # THE PICTURE, FROM THE CUT ITSELF. The presenter's rule, given with some force: "there
    # should not be hook captions during brolls or animations in the hook".
    #
    # broll.json is not the truth about the picture. It is a PLAN, and it is
    # rewritten wholesale by place.py, so a real-footage cutaway merged in by
    # add_footage.py can vanish from it while the cut still shows it: on the
    # one video every hook caption from 0:05 to 0:15 was drawn over the presenter's
    # screenshot b-roll. The camera test below cannot catch it either, because
    # it asks whether the AUDIO clip is the presenter's face, and under a cutaway it is.
    #
    # A piece whose picture comes from somewhere else (vclip: footage, vfile: an
    # animation) is not the presenter's face, whatever broll.json says. Same question as
    # lessons 288, asked of the captions instead of the redaction.
    pp = f"{WORK}/pieces.json"
    if os.path.exists(pp):
        t = 0.0
        for pc in json.load(open(pp)):
            dur = (pc["b"] - pc["a"]) / (pc.get("speed", 1.0) or 1.0)
            if pc.get("vclip") is not None or pc.get("vfile"):
                spans.append((round(t, 3), round(t + dur, 3)))
            t += dur

    # THIRD SOURCE: alpha overlays that sit in the caption's OWN BAND.
    #
    # The caption track is bottom-anchored and so is every add-on in this
    # library, and nothing coordinated the two - so a hook whose graphics carry
    # the numbers the presenter is saying drew the caption straight across the plate and
    # made both unreadable. It survived every gate: verify_graphics checks an
    # overlay against the FACE, not against the caption track, and the caption
    # track is composited last, after every check has run.
    #
    # MEASURED, not listed. An add-on's region is a property of the component
    # (a logo strip lives in the right margin, a ratio in the bottom band), so
    # read the alpha bbox off the rendered .mov rather than keeping a name list
    # that the next video invalidates (lessons 19).
    op = f"{ROOT}/overlays.json"
    if os.path.exists(op):
        import subprocess as _sp
        for o in json.load(open(op)):
            mov = f"{WORK}/anim/{o['id']}.mov"
            if not os.path.exists(mov):
                continue
            try:
                import numpy as _np
                r = _sp.run(["ffmpeg", "-v", "error", "-ss", str(o["dur"] / 2),
                             "-i", mov, "-frames:v", "1", "-f", "rawvideo",
                             "-pix_fmt", "rgba", "-"], capture_output=True)
                a = _np.frombuffer(r.stdout, dtype=_np.uint8)
                h = a.size // (3840 * 4)
                if h < 100:
                    continue
                ys, _xs = _np.where(a.reshape(h, 3840, 4)[:, :, 3] > 24)
                if len(ys) and ys.max() > h * 0.81:      # reaches the caption band
                    spans.append((float(o["t"]), float(o["t"]) + float(o["dur"])))
            except Exception:
                continue

    cp = f"{ROOT}/camera_spans.json"
    if os.path.exists(cp):
        cam = {int(k): [tuple(s) for s in v] for k, v in json.load(open(cp)).items()}
        t = 0.0
        for pc in json.load(open(f"{WORK}/pieces.json")):
            speed = pc.get("speed", 1.0) or 1.0
            dur = (pc["b"] - pc["a"]) / speed
            got = cam.get(int(pc["clip"]))
            if got is None:
                t += dur
                continue
            # the parts of this piece that are NOT camera, in timeline seconds
            cursor = pc["a"]
            for ca, cb in sorted(got):
                if cb <= pc["a"] or ca >= pc["b"]:
                    continue
                ca, cb = max(ca, pc["a"]), min(cb, pc["b"])
                if ca > cursor:
                    spans.append((round(t + (cursor - pc["a"]) / speed, 3),
                                  round(t + (ca - pc["a"]) / speed, 3)))
                cursor = max(cursor, cb)
            if cursor < pc["b"]:
                spans.append((round(t + (cursor - pc["a"]) / speed, 3),
                              round(t + dur, 3)))
            t += dur

    # merge
    spans.sort()
    out = []
    for a, b in spans:
        if b - a <= 0:
            continue
        if out and a - out[-1][1] < 0.4:
            out[-1] = (out[-1][0], max(out[-1][1], b))
        else:
            out.append((a, b))
    return out


def main():
    tl = Timeline()
    pieces = json.load(open(f"{WORK}/pieces.json"))
    clips = sorted({p["clip"] for p in pieces}, key=lambda c: int(c))

    # Every token that survives the cut, on the TIMELINE clock.
    #
    # PREFER THE MASTER ALIGNMENT. work/words.aligned.json is a forced alignment
    # of the DELIVERED CUT's own audio, already in timeline seconds, so it needs
    # no mapping and cannot disagree with what the viewer hears. Building the
    # list per clip and projecting each word through the piece table stacks two
    # approximations: on this video that put "agent." 0.4s later than it is
    # actually spoken, which left it on screen for 0.03s before the caption
    # changed - the presenter reported the word never appearing. Same principle
    # as lessons.md 74: measure the cut you are delivering, not its ingredients.
    live = []
    master = f"{WORK}/words.aligned.json"
    if os.path.exists(master):
        # TWO PATHS BUILD THESE CAPTIONS AND BOTH NEED THE LEXICON. The
        # per-clip fallback below got merge_terms and this one - the path that
        # actually runs - did not, so the fix landed in the branch nobody
        # executes. That is lessons 160 twice over in the same file: it is
        # always the visible path that is left untested.
        raw = []
        for t in json.load(open(master)).get("transcription", []):
            w = polish((t.get("text") or "").strip())
            o = t.get("offsets") or {}
            if not w or o.get("from") is None:
                continue
            raw.append((w, o["from"] / 1000.0, o["to"] / 1000.0))
        for w, a, b in merge_terms(join_clitics(raw)):
            if a >= HOOK_END:
                continue
            live.append({"w": w, "a": round(a, 3), "b": round(b, 3)})
    else:
        print("  (no words.aligned.json; falling back to per-clip timings - "
              "run align_words.py --master for accurate caption timing)")
        for c in clips:
            for w, a, b in tokens(c):
                t0 = tl.src_to_timeline(c, a)
                t1 = tl.src_to_timeline(c, b)
                if t0 is None or t1 is None:      # this word was cut
                    continue
                if t0 >= HOOK_END:
                    continue
                live.append({"w": w, "a": round(t0, 3), "b": round(t1, 3)})
    live.sort(key=lambda x: x["a"])

    # Drop stutters. The cut already removed the repeated take, but alignment
    # can place both tokens inside kept footage, so the caption shows a
    # duplicate the edit does not contain ("HERMES DOES DOES"). The window is
    # generous because a kill between two takes shortens the gap unpredictably;
    # two ADJACENT identical words in a caption always read as an error, even
    # when the repeat was deliberate.
    dedup = []
    for tok in live:
        if dedup:
            same = (tok["w"].strip().lower().strip(".,!?") ==
                    dedup[-1]["w"].strip().lower().strip(".,!?"))
            if same and tok["a"] - dedup[-1]["a"] < 1.6:
                dedup[-1]["b"] = max(dedup[-1]["b"], tok["b"])
                continue
        dedup.append(tok)
    live = dedup

    # WHISPER EMITS PUNCTUATION AS ITS OWN TOKEN when it is asked for one word
    # per segment: "own" | "." | "Both". The sentence-break test below reads the
    # PREVIOUS word's tail, so it never fired and two sentences were put on one
    # card -- "the captions need to finish and start as full sentences, in this
    # example 'on its own' is one sentence, and 'Both' is the start of another".
    # Fold each bare mark back onto the word it belongs to and the existing
    # test is correct again.
    folded = []
    for tok in live:
        w = tok["w"].strip()
        if folded and w and all(c in ".,?!;:…" for c in w):
            folded[-1] = dict(folded[-1],
                              w=folded[-1]["w"].rstrip() + w,
                              b=max(folded[-1]["b"], tok["b"]))
            continue
        folded.append(tok)
    live = folded

    # chunk on breath
    chunks, cur = [], []
    for tok in live:
        if cur:
            gap = tok["a"] - cur[-1]["b"]
            span = tok["b"] - cur[0]["a"]
            lead = "".join(c for c in tok["w"].lower() if c.isalnum())
            # a chunk should not END on a connector; carry it forward instead
            tail = "".join(c for c in cur[-1]["w"].lower() if c.isalnum())
            # A chunk must never carry the end of one sentence and the start
            # of the next: the viewer reads them as one statement.
            prev = cur[-1]["w"].strip()
            # A comma ends a chunk as well as a full stop. Whisper punctuates a
            # real sentence break as a COMMA often enough that relying on
            # ". ? !" alone is not sufficient: "You are the agent. Claude is
            # just the worker" came back as "...the agent, Claude is..." and the
            # two sentences were put on screen together - exactly what the
            # presenter asked never to happen. Breaking at commas costs nothing
            # (chunks are short bursts anyway) and removes the whole class.
            sentence_end = prev.endswith((".", "?", "!", "…", ",", ";", ":"))
            # BREAK ON ONSETS, NOT ON THE PREVIOUS WORD'S END.
            #
            # `gap` is measured to cur[-1]["b"], and a word's end can be
            # inflated to reach the next surviving word once the words between
            # them have been suppressed. That is exactly what happened in the
            # hook: "I'll show you the five most insane things GPT-6 can do.
            # Let's get into it." was dropped under the roadmap scene, "video"
            # therefore ended where "The" began, `gap` came out near zero, and
            # the chunker cheerfully joined a word to one SEVEN SECONDS and one
            # sentence later. On screen that read "SO IN THIS VIDEO THE".
            #
            # An onset cannot be inflated by a removal, so measure the break on
            # onsets and no hole can ever be bridged.
            onset_gap = tok["a"] - cur[-1]["a"]
            hard = (sentence_end or gap > GAP * 2.2 or span > MAX_CHUNK_S
                    or onset_gap > 1.20)
            chars = sum(len(c["w"].strip()) for c in cur) + len(cur)
            soft = gap > GAP or len(cur) >= MAX_WORDS or chars >= 26
            if hard or (soft and tail not in STOP and lead not in ("a", "the")):
                chunks.append(cur); cur = []
        cur.append(tok)
    if cur:
        chunks.append(cur)

    # A chunk made only of connectors ("of the") is an orphan on screen; fold it
    # into whichever neighbour it reads with.
    #
    # THREE BUGS LIVED HERE, and together they produced exactly what the
    # presenter had already asked never to happen - "sentence structure has to
    # make sense, don't put the beginning of another sentence along with the end
    # of another on the same screen":
    #
    #  1. `merged` was built and then THROWN AWAY: the next pass iterated
    #     `chunks`. All the work below was invisible.
    #  2. Both branches mutated the chunk lists IN PLACE (`merged[-1].extend`
    #     and `nxt[:0] =`), and because those are the same list objects that
    #     live in `chunks`, the discarded pass still corrupted it - a folded
    #     word ended up in BOTH chunks, so "an" was shown twice in a row.
    #  3. Neither branch checked for a sentence boundary, so a stopword chunk
    #     starting a new sentence ("You") was appended to the chunk that ended
    #     the previous one ("agent."), putting "an agent. You" on screen.
    #
    # Rebuilt without mutation, and refusing to fold across a full stop.
    # ONE BOUNDARY RULE, USED EVERYWHERE.
    #
    # The chunker breaks on ", ; :" as well as ". ? !" (lessons 107), but the two
    # tidy passes below only refused to fold across ". ? ! …" - so a short chunk
    # was folded straight back over a comma the chunker had just broken at, and
    # "apps with Claude Code, building" went on screen as one card: the end of
    # one clause and the start of the next, which the presenter has asked never to happen.
    # A split rule and a join rule that disagree cancel out; they have to be the
    # same predicate.
    BOUNDARY = (".", "?", "!", "…", ",", ";", ":")

    def _ends_sentence(ch):
        return ch[-1]["w"].strip().endswith(BOUNDARY)

    def _all_stop(ch):
        return all("".join(c for c in t["w"].lower() if c.isalnum()) in STOP for t in ch)

    merged, i = [], 0
    while i < len(chunks):
        ch = list(chunks[i])
        if _all_stop(ch) and merged and not _ends_sentence(merged[-1]) \
                and len(merged[-1]) + len(ch) <= MAX_WORDS + 1:
            merged[-1] = merged[-1] + ch          # new list, never in place
        elif _all_stop(ch) and len(ch) <= 2 and i + 1 < len(chunks) \
                and not _ends_sentence(ch):
            chunks[i + 1] = ch + list(chunks[i + 1])
        else:
            merged.append(ch)
        i += 1

    # A one-word or sub-half-second chunk reads as a flicker. Fold it BACKWARD
    # into the previous chunk - never forward, because the previous chunk is
    # part of the same sentence whereas the next one may not be.
    # A short chunk folds BACKWARD by default, because the previous chunk is
    # usually the same clause. But when the previous chunk ENDS AT A BOUNDARY the
    # short one is the OPENING of the next clause, not the tail of the last  - 
    # "building" after "...Claude Code," belongs to "building million dollar
    # tools overnight". Folding it backward is what put two clauses on one card;
    # refusing to fold at all leaves a one-word flicker. So it folds FORWARD.
    tidy, carry = [], []
    for ch in merged:
        ch = carry + list(ch)
        carry = []
        short = len(ch) == 1 or (ch[-1]["b"] - ch[0]["a"]) < 0.45
        if not short:
            tidy.append(ch)
            continue
        prev_boundary = bool(tidy) and tidy[-1][-1]["w"].strip().endswith(BOUNDARY)
        can_back = (tidy and not prev_boundary
                    and len(tidy[-1]) + len(ch) <= MAX_WORDS + 1)
        if can_back:
            tidy[-1] = tidy[-1] + ch
        elif not ch[-1]["w"].strip().endswith(BOUNDARY):
            carry = ch                      # opens the next clause: send it on
        else:
            tidy.append(ch)
    if carry:
        tidy.append(carry) if not tidy else tidy.append(carry)
    chunks = tidy

    # ── NEVER END A CHUNK ON THE WORD THAT OPENS THE NEXT SENTENCE ───────
    #
    # The sentence-break rule above keys on punctuation, and the timeline word
    # track has NONE - it is a bare `-ml 1` whisper pass, all lowercase, no full
    # stops. So on this footage every hard break (a pause longer than 2.2x the
    # gap) fired without the tail guard the soft break has, and chunks came out
    # reading "life but", "years but", "source of traffic so": the end of one
    # sentence carrying the conjunction that begins the next. That is precisely
    # what the user asked never to happen, arriving by a route punctuation cannot fix.
    #
    # A connector belongs to what FOLLOWS it, so carry it forward. This runs
    # after every break path, hard and soft, which is the point.
    CARRY = {"but", "so", "and", "or", "because", "then", "if", "when",
             "while", "yet", "which", "that", "as", "though", "although"}
    for i in range(len(chunks) - 1):
        while (len(chunks[i]) > 1
               and "".join(c for c in chunks[i][-1]["w"].lower() if c.isalnum()) in CARRY
               and not chunks[i][-1]["w"].strip().endswith((".", "?", "!", "…"))):
            chunks[i + 1] = [chunks[i][-1]] + chunks[i + 1]
            chunks[i] = chunks[i][:-1]

    out = []
    for ch in chunks:
        words = [c["w"] for c in ch]
        a0, b0 = ch[0]["a"], ch[-1]["b"]
        # Distribute the words evenly across the chunk's own span, weighted by
        # length. Individual whisper onsets jitter; the chunk's overall span is
        # far more reliable, and even spacing reads as tighter than jittered
        # "accurate" onsets do.
        # Each word carries its OWN measured onset. This used to distribute the
        # words evenly across the chunk by character width, which contradicted
        # the whole point of having force-aligned timings and had a visible
        # failure: the last word of a chunk was scheduled near the chunk's end,
        # so "agent." in "you're not really using an agent." appeared for a few
        # frames and the caption cut away before anyone could read it. The
        # presenter reported it as the word never popping up at all.
        # Clamped into the chunk so a word can never be scheduled after the
        # chunk has left the screen.
        ws = []
        for w in ch:
            at = min(max(float(w["a"]), a0), max(a0, b0 - 0.06))
            ws.append({"w": w["w"], "a": round(at, 3)})
        out.append({
            "a": round(a0, 3),
            "b": round(b0 + 0.10, 3),
            "words": ws,
            "hi": emphasis(words),
        })

    # never caption over a b-roll shot: the shot's own label already carries text
    broll = no_caption_spans()
    # THE CAPTION IS ON EXACTLY WHEN THE PICTURE IS THE PRESENTER'S FACE. The presenter's rule, given
    # four times on one film and in these words: "when there is no B-roll or no
    # animation on screen, there needs to be hook captions... The moment a
    # B-roll starts playing, the hook caption stops. The moment it stops
    # playing, it starts. That's how it should be."
    #
    # THIS USED TO DROP, AND DROPPING IS WHY THE HOOK WENT BARE. There were
    # three filters here -- suppress a sentence wholly under a shot, then drop
    # any chunk whose midpoint is in a shot, then drop any chunk that touches
    # one at all -- each added to stop a caption colliding with a shot's own
    # label. Together they threw away the whole sentence for the sake of the
    # words at its end: on a hook that is 80% cutaway, THREE chunks survived
    # 66 seconds, leaving eleven bare holes, and the presenter flagged four of them by
    # timestamp ("here as well, there is no hook caption even though there's
    # not a B-roll playing right now").
    #
    # A chunk that runs into a shot is not a collision, it is a chunk that has
    # not been CUT yet. So clip it: subtract the shot spans and keep whatever
    # falls in the gaps, with the words whose onsets land there. The caption
    # still never shares a frame with a shot's label -- it ends on the frame
    # the shot begins -- and the gaps between shots are no longer silent.
    MIN_FRAG = 0.35      # shorter than this reads as a flash, not a caption
    LEAD_IN = 5          # words of run-up a short fragment may borrow

    def _gaps(a0, b0):
        """[a0,b0] minus every b-roll span, in order."""
        free, cursor = [], a0
        for st, e in sorted(broll):
            if e <= cursor or st >= b0:
                continue
            if st > cursor:
                free.append((cursor, min(st, b0)))
            cursor = max(cursor, e)
            if cursor >= b0:
                break
        if cursor < b0:
            free.append((cursor, b0))
        return [(x, y) for x, y in free if y - x > 0.01]

    # THE SENTENCE SO FAR, as one flat list, so a fragment can borrow its own
    # run-up. Chunk boundaries and cutaway boundaries are set by different
    # things and never line up, so a 1s gap in a hook that is 80% cutaway
    # almost always holds the TAIL of a sentence and nothing else.
    _flat = []
    for _i, _c in enumerate(out):
        for _w in _c["words"]:
            _flat.append((_w, _c["words"][-1]["w"].strip().endswith((".", "?", "!", "\u2026"))))
    _pos = {}
    _n = 0
    for _i, _c in enumerate(out):
        for _j, _w in enumerate(_c["words"]):
            _pos[id(_w)] = _n
            _n += 1

    def _runup(first_w, want):
        """Up to `want` words immediately before `first_w`, stopping at the
        start of its sentence. They were SPOKEN under the cutaway; showing
        them now is what turns an orphan into a phrase."""
        i = _pos.get(id(first_w))
        if i is None:
            return []
        out_ws, j = [], i - 1
        while j >= 0 and len(out_ws) < want:
            w = _flat[j][0]
            out_ws.insert(0, w)
            if w["w"].strip().endswith((".", "?", "!", "\u2026")):
                out_ws.pop(0)
                break
            j -= 1
        return out_ws

    # THE GAP IS THE UNIT, NOT THE CHUNK. Chunk boundaries come from the presenter's
    # breathing and cutaway boundaries come from the edit, so they never line
    # up: gap 4.37-5.62 held the last 0.31s of one chunk and the whole of the
    # next, and clipping each chunk separately produced a 0.31s sliver that
    # failed the minimum and an orphan "telling you." that failed the tail
    # rule -- so the gap went out bare, which is the note. Gather every word
    # the gap contains, then decide once.
    _all_gaps = _gaps(0.0, HOOK_END)
    kept = []
    for _gi, (g0, g1) in enumerate(_all_gaps):
        if g1 - g0 < MIN_FRAG:
            continue
        inside = [(ci, w) for ci, c in enumerate(out)
                  for w in c["words"] if g0 - 0.02 <= w["a"] < g1]
        if not inside:
            # A GAP CAN HOLD NO ONSET AND STILL HOLD SPEECH. The presenter lands on a
            # long word just before the cutaway ends and is still on it when
            # the picture comes back -- "conversation." spans 18.0 to 19.4
            # across a gap of 18.33-19.35, so an onset test finds nothing and
            # the gap goes bare. Take the word IN PROGRESS instead.
            live = [(ci, w) for ci, c in enumerate(out)
                    for w in c["words"] if w["a"] < g0 <= w["a"] + 1.4]
            if not live:
                continue
            inside = live[-1:]
        # A short gap is ONE caption. Splitting three words across two cards
        # inside a 1.2s window is a flicker, not a read.
        groups = [[w for _ci, w in inside]] if len(inside) <= 7 else None
        if groups is None:
            groups, cur, last = [], [], inside[0][0]
            for ci, w in inside:
                if ci != last and len(cur) >= 2:
                    groups.append(cur); cur = []
                cur.append(w); last = ci
            if cur:
                if groups and len(cur) < 2:
                    groups[-1].extend(cur)
                else:
                    groups.append(cur)
        for _k, ws in enumerate(groups):
            # THE FIRST CARD OF A GAP BORROWS ITS RUN-UP when it would
            # otherwise be an orphan. This is the other half of the note that
            # produced the tail rule: "telling you." on its own is a caption of
            # a sentence the viewer never saw start. Clipped to a 1.2s gap it
            # is all the gap holds, so the choice is an orphan or a bare
            # screen -- and the presenter has asked for neither. The words in front of it
            # were spoken under the cutaway; printing them now makes it read
            # as "not what they're telling you.", which is a phrase.
            if _k == 0 and len(ws) < 5:
                lead = _runup(ws[0], LEAD_IN - len(ws) + 1)
                if lead:
                    ws = [{"w": w["w"], "a": round(g0, 3)} for w in lead] + ws
            # A TRAILING WORD THAT ONLY STARTS THE NEXT SENTENCE IS NOISE.
            # The gap ends mid-breath, so the first word of whatever comes
            # after it often has its onset just inside: "a GPT killer. Some",
            # "Let's get started. Okay,". One dangling word is worse than
            # stopping on the full stop.
            while (len(ws) > 2
                   and ws[-2]["w"].strip().endswith((".", "?", "!", "\u2026"))):
                ws = ws[:-1]
            if len(ws) < 2:
                continue
            a0 = round(max(g0, ws[0]["a"] if _k else g0), 3)
            # THE LAST CARD OF A GAP RUNS TO THE CUTAWAY. The presenter's rule is that the
            # caption stops when the b-roll starts, not 0.6s before it -- and
            # a card timed off its final word's onset can be 0.35s long while
            # the gap is 1.0s, which puts a bare screen back where the note
            # was.
            b0 = (round(g1, 3) if _k == len(groups) - 1
                  else round(min(g1, ws[-1]["a"] + 0.62), 3))
            if b0 - a0 < MIN_FRAG:
                continue
            kept.append({"a": a0, "b": b0, "words": ws,
                         "hi": emphasis([w["w"] for w in ws]),
                         # provenance, for the tail rule below
                         "_src": inside[0][0], "_head": _k == 0})

    # Final guard, AFTER chunking: two identical words adjacent on screen read
    # as an error regardless of how far apart they were in the source. The
    # earlier pass works on original timings, but the chunker redistributes word
    # positions, so a stutter can still end up side by side here.
    for c in kept:
        ws, seen = [], None
        for w in c["words"]:
            key = w["w"].strip().lower().strip(".,!?'\"")
            if key and key == seen:
                continue
            seen = key
            ws.append(w)
        if len(ws) != len(c["words"]):
            hi = min(c["hi"], len(ws) - 1)
            c["words"], c["hi"] = ws, max(0, hi)

    # Overlap resolution. A chunk whose neighbour starts before it ends gets
    # clamped, and a one-word chunk can be crushed to almost nothing - after
    # which the minimum-duration filter DELETED IT, silently losing a word from
    # the captions. "you're not really using an" was followed straight by "You
    # are the agent", with the "agent." that ends the first sentence simply
    # gone. Losing a spoken word is far worse than a slightly short chunk, so
    # fold instead of dropping: backward when the neighbour is in the same
    # sentence, forward otherwise. Nothing is discarded.
    MIN_ON_SCREEN = 0.22

    def _ends_sent(c):
        return c["words"][-1]["w"].strip().endswith((".", "?", "!", "\u2026"))

    i = 0
    while i < len(kept) - 1:
        nxt_a = kept[i + 1]["a"]
        kept[i]["b"] = round(min(kept[i]["b"], nxt_a - 0.02), 3)
        if kept[i]["b"] - kept[i]["a"] <= MIN_ON_SCREEN:
            # ...unless the neighbours are on opposite sides of a cutaway.
            # Folding across one would put the fragment's words back on screen
            # during the shot, which is the thing the clip just prevented. A
            # sub-0.22s fragment stranded on its own is a flash; drop it.
            if any(kept[i]["b"] <= st + 0.06 and kept[i + 1]["a"] >= e - 0.06
                   for st, e in broll):
                kept.pop(i)
                continue
            c = kept.pop(i)
            if i > 0 and not _ends_sent(kept[i - 1]):
                kept[i - 1]["words"].extend(c["words"])
                kept[i - 1]["b"] = max(kept[i - 1]["b"], c["b"])
                i -= 1
            else:
                kept[i]["words"][:0] = c["words"]
                kept[i]["a"] = min(kept[i]["a"], c["a"])
            kept[max(0, i)]["hi"] = emphasis(
                [w["w"] for w in kept[max(0, i)]["words"]])
            continue
        i += 1
    if kept and kept[-1]["b"] - kept[-1]["a"] <= MIN_ON_SCREEN and len(kept) > 1:
        c = kept.pop()
        kept[-1]["words"].extend(c["words"])
        kept[-1]["b"] = max(kept[-1]["b"], c["b"])
        kept[-1]["hi"] = emphasis([w["w"] for w in kept[-1]["words"]])

    # ── NOTHING ON SCREEN WHILE A FULL-FRAME SCENE IS ──────────────────
    #
    # The presenter's rule: "the hook caption shouldn't still be on screen at the same time
    # as the onscreen full screen animation of the roadmap (or any other full
    # screen animation)". A scene replaces the picture and carries its own
    # headline, so a caption over one is two headlines at once.
    #
    # A CHUNK EITHER FITS IN AN ON-CAMERA GAP OR IT DOES NOT APPEAR.
    #
    # Clamping the outpoint instead was tried and is worse. In a hook that is
    # 85% full-frame animation almost every chunk straddles a boundary, so
    # clamping does not produce shorter captions, it produces FRAGMENTS:
    # "GPT-6 just dropped" became "GPT-6", and "and it can even" became "and it
    # can". A fragment reads as a graphic that failed. Dropping loses the line
    # and keeps the film clean, which is the right trade for a track that is
    # decoration over a hook the animations already carry.
    import json as _json
    _scenes = []
    _bp = f"{ROOT}/broll.json"
    if os.path.exists(_bp):
        for r in _json.load(open(_bp)):
            if isinstance(r, list) and len(r) >= 3 and str(r[2]).startswith("ANIM:"):
                _scenes.append((float(r[0]), float(r[1])))
    _before = len(kept)
    kept = [c for c in kept
            if not any(c["b"] > st and c["a"] < e for st, e in _scenes)]
    print(f"  scenes: {_before - len(kept)} chunk(s) dropped for overlapping a "
          f"full-frame animation")

    # ── AND NOTHING THAT IS ONLY THE STRAY TAIL OF A SENTENCE ────────
    #
    # A sentence can lose its head to a cutaway and keep its tail, which leaves
    # a correct caption of a sentence the viewer never saw the start of: this
    # hook shipped "telling you.", "of AI.", "pay for." and "clawed." that way.
    #
    # CAPITALISATION IS NOT THE TEST -- "Claude." passes it and is still only
    # the tail of "So no, this is not a smarter Claude." The test is whether
    # the viewer was reading when the sentence began: this fragment starts a
    # sentence if the chunk before it in the UNFILTERED sequence ended one, or
    # if that chunk was itself on screen.
    #
    # IT MATCHES ON PROVENANCE, NOT ON id(). It used to compare id(c) against
    # the surviving objects -- which worked only while the filters DROPPED
    # chunks and every survivor was the same object. Clipping builds new dicts,
    # so every id() missed, the rule discarded the entire track, and the hook
    # went out with zero captions. Each fragment now carries `_src`.
    #
    # And it only fires on a SHORT stray. A clipped fragment is a partial
    # sentence by design -- that is what stopping on the cutaway means -- so
    # dropping every one of them would empty the track again. Three words or
    # fewer, ending a sentence, with an unseen start: that is a stray.
    _ENDS = (".", "?", "!", "\u2026")
    _seen_src = set()
    _final = []
    for c in kept:
        src = c["_src"]
        ok = True
        if c["_head"] and src > 0 and len(c["words"]) <= 2 \
                and c["words"][-1]["w"].strip().endswith(_ENDS):
            prev = out[src - 1]
            ok = (prev["words"][-1]["w"].strip().endswith(_ENDS)
                  or (src - 1) in _seen_src)
        elif not c["_head"]:
            ok = True          # a later fragment of a chunk already on screen
        if ok:
            _seen_src.add(src)
            _final.append(c)
    if len(_final) != len(kept):
        print(f"  tails: {len(kept) - len(_final)} stray sentence-tail "
              f"fragment(s) dropped")
    kept = [{k: v for k, v in c.items() if not k.startswith("_")}
            for c in _final]

    json.dump(kept, open(f"{ROOT}/captions.json", "w"), indent=1)
    drop = len(out) - len(kept)
    print(f"{len(kept)} caption chunks over {HOOK_END:.0f}s "
          f"({drop} suppressed under b-roll)")
    for c in kept[:6]:
        ws = " ".join(w["w"] for w in c["words"])
        print(f"  {c['a']:6.2f}-{c['b']:6.2f}  {ws}   [hi={c['words'][c['hi']]['w'].strip()}]")


if __name__ == "__main__":
    main()
