#!/usr/bin/env python3
"""
Force-align the transcript against the audio, replacing whisper's estimated
token offsets with measured ones.

Whisper's per-token timestamps are a byproduct of decoding, not a measurement.
On a 56s hook it gave one word a 3.8 second span starting at t=0 when the
speaker did not begin until 7.3s. `whisper-cli --dtw` is a no-op in the build
installed here (verified: output is byte-identical with and without it), so the
alignment is done properly instead: the TEXT is already known, so placing it
against the audio is a solved problem rather than an estimate.

Uses torchaudio's MMS_FA bundle - a CTC model trained for forced alignment.
Emits the same shape whisper does, so everything downstream is unchanged:

    work/transcript/<clip>.aligned.json   {"transcription": [{text, offsets}]}

Every consumer of word timings improves, not just captions: phrase-anchored
kills and the roadmap beats are built on these same numbers.
"""
import json, os, re, sys

ROOT = os.environ.get("EDIT_ROOT") or sys.exit(
    "EDIT_ROOT not set. Refusing to guess: a silent default here operates on\n"
    "the WRONG PROJECT, and ~/video-edit/current has never existed.")
WORK = f"{ROOT}/work"
SR = 16000


def load_words(clip):
    """Whisper's TEXT is reliable; only its timings are not. Keep the tokens."""
    p = f"{WORK}/transcript/{clip}.json"
    if not os.path.exists(p):
        return []
    out = []
    for t in json.load(open(p)).get("transcription", []):
        w = (t.get("text") or "").strip()
        if w:
            out.append(w)
    return out


_ONES = ("zero one two three four five six seven eight nine ten eleven twelve "
         "thirteen fourteen fifteen sixteen seventeen eighteen nineteen").split()
_TENS = ("  twenty thirty forty fifty sixty seventy eighty ninety").split()


def _spell(n):
    """Digits have to be spelled out: MMS_FA's dictionary is letters only, so a
    numeric token normalises to the empty string and the word is DROPPED from
    the alignment entirely - which silently removed every number, including
    '95%', from the captions."""
    n = int(n)
    if n < 20:
        return _ONES[n]
    if n < 100:
        return _TENS[n // 10 - 2] + ("" if n % 10 == 0 else " " + _ONES[n % 10])
    if n < 1000:
        rest = "" if n % 100 == 0 else " " + _spell(n % 100)
        return _ONES[n // 100] + " hundred" + rest
    return " ".join(_ONES[int(d)] for d in str(n))


def norm(w):
    """MMS_FA's dictionary is lowercase letters and apostrophes."""
    w = w.lower()
    w = re.sub(r"\d+", lambda m: " " + _spell(m.group()) + " ", w)
    w = w.replace("%", " percent ").replace("&", " and ")
    s = re.sub(r"[^a-z' ]", "", w).strip()
    s = re.sub(r"\s+", " ", s)
    return s or None


_MODEL = None


def align(clip, words, seg=None):
    import torch
    import torchaudio
    from torchaudio.pipelines import MMS_FA as BUNDLE

    # scipy, not torchaudio.load: torchaudio 2.11 routes load() through
    # TorchCodec, which is a further heavy dependency. These are plain PCM wavs.
    import numpy as np
    from scipy.io import wavfile

    wav_path = (f"{WORK}/render_audio.wav" if clip == "__master__"
                else f"{WORK}/wav/{clip}.wav")
    sr, data = wavfile.read(wav_path)
    data = data.astype(np.float32)
    if data.dtype != np.float32 or data.max() > 1.5:
        data = data / 32768.0
    if data.ndim > 1:
        data = data.mean(axis=1)
    if seg is not None:                 # only the window, not the whole file
        data = data[int(seg[0] * sr):int(seg[1] * sr)]
    wave = torch.from_numpy(data).unsqueeze(0)
    if sr != SR:
        wave = torchaudio.functional.resample(wave, sr, SR)

    device = "cpu"      # MPS lacks some ops the aligner needs; CPU is reliable
    # BUILD THE MODEL ONCE PER PROCESS. A windowed alignment calls this a few
    # hundred times across a shoot, and re-instantiating the bundle every window
    # is most of the wall clock for work that is identical every time.
    global _MODEL
    if _MODEL is None:
        _MODEL = (BUNDLE.get_model().to(device), BUNDLE.get_tokenizer(),
                  BUNDLE.get_aligner())
    model, tokenizer, aligner = _MODEL

    # A word may expand to SEVERAL alignment tokens ("95%" -> ninety five
    # percent). Align them all, then merge their spans back into the one word
    # that gets displayed. Dropping unrepresentable words silently is what
    # deleted every number from the captions.
    keep, norms, counts = [], [], []
    for w in words:
        n = norm(w)
        if not n:
            continue
        parts = n.split()
        keep.append(w); norms.append(parts); counts.append(len(parts))
    flat = [q for parts in norms for q in parts]

    with torch.inference_mode():
        emission, _ = model(wave.to(device))
        spans = aligner(emission[0], tokenizer(flat))

    ratio = wave.shape[1] / emission.shape[1] / SR
    out, k = [], 0
    for w, n in zip(keep, counts):
        grp = spans[k:k + n]
        k += n
        if not grp:
            continue
        a = round(grp[0][0].start * ratio, 3)
        b = round(grp[-1][-1].end * ratio, 3)
        out.append({
            "text": f" {w}",
            "offsets": {"from": int(a * 1000), "to": int(b * 1000)},
            "timestamps": {"from": "", "to": ""},
        })
    return out


def align_master(window=90.0, pad=6.0):
    """Force-align the FINISHED audio against its own transcript, in windows.

    A 31-minute file is ~30M samples; one forward pass through the CTC model
    needs more memory than the machine has and the process is OOM-killed with
    no traceback. Align in overlapping windows instead: partition the words by
    whisper's ROUGH timings (good to a few seconds, which is all that is needed
    to decide which window a word belongs to), align each window precisely, and
    offset the measured spans back onto the timeline.

    Per-clip alignment fixes anchors and kills, but anything placed on the
    TIMELINE - captions, quotes, beats measured after assembly - reads
    `work/words.json`, which is a plain whisper pass over the assembled audio
    and carries the same estimated timings. Aligning the finished audio gives
    frame-accurate word positions directly in timeline seconds.
    """
    src = f"{WORK}/words.json"
    raw = []
    for t in json.load(open(src)).get("transcription", []):
        w = (t.get("text") or "").strip()
        o = t.get("offsets") or {}
        if w and o.get("from") is not None:
            raw.append((w, o["from"] / 1000.0))
    if not raw:
        print("no words"); return
    end = raw[-1][1] + 5.0

    # THE WORDS AND THE AUDIO MUST BE THE SAME RENDER.
    #
    # `align()` reads work/render_audio.wav for the master, while the words come
    # from work/words.json - two files, written by two different stages, with
    # nothing tying them together. When a re-cut refreshed words.json but left
    # render_audio.wav from the previous build, every window aligned the new
    # transcript against the old sound and the result was uniformly wrong: at
    # 450s the alignment said "Zapier is $19.99" while the audio said "thing to
    # a Zapier clone that exists". It does not fail, it does not warn, and the
    # output is a perfectly well-formed word list. The only symptom downstream
    # was captions landing on the wrong words.
    import subprocess as _sp
    _ap = f"{WORK}/render_audio.wav"
    if os.path.exists(_ap):
        _ad = float(_sp.run(["ffprobe", "-v", "error", "-show_entries",
                             "format=duration", "-of", "csv=p=0", _ap],
                            capture_output=True, text=True).stdout or 0)
        if abs(_ad - end) > 15.0:
            raise SystemExit(
                f"render_audio.wav is {_ad:.2f}s but words.json ends at "
                f"{raw[-1][1]:.2f}s - they are different renders.\n"
                f"Rebuild {_ap} from the CURRENT cut's audio before aligning.")

    toks = []
    start = 0.0
    while start < end:
        stop = start + window
        chunk = [w for w, t in raw if start <= t < stop]
        if chunk:
            a = max(0.0, start - pad)
            b = min(end, stop + pad)
            got = align("__master__", chunk, seg=(a, b))
            for g in got:
                g["offsets"]["from"] += int(a * 1000)
                g["offsets"]["to"] += int(a * 1000)
            toks.extend(got)
            print(f"  {start:7.1f}-{stop:7.1f}s  {len(chunk):4} words", flush=True)
        start = stop
    toks = _restore_punctuation(src, toks)
    dst = f"{WORK}/words.aligned.json"
    json.dump({"transcription": toks}, open(dst, "w"))
    d = [(t["offsets"]["to"] - t["offsets"]["from"]) / 1000 for t in toks]
    over = sum(1 for x in d if x > 1.0)
    med = sorted(d)[len(d) // 2] if d else 0
    print(f"master: {len(toks)} words  median {med*1000:.0f}ms  over-1s {over}  -> {os.path.basename(dst)}")


def _wav_duration(path):
    import subprocess as _sp
    out = _sp.run(["ffprobe", "-v", "error", "-show_entries", "format=duration",
                   "-of", "csv=p=0", path], capture_output=True, text=True).stdout.strip()
    try:
        return float(out)
    except ValueError:
        return 0.0


# A SINGLE FORWARD PASS OVER A LONG CLIP CANNOT FIT IN MEMORY.
#
# lessons 70 records this for the MASTER and the fix went in there only, because
# every clip that had been met until then was a few minutes long. A video filmed
# as ONE CONTINUOUS TAKE hands this path a 21-minute clip: wav2vec2's attention
# is quadratic in frames, 1289s is ~64,000 frames, and the attention matrix
# alone is 16 GB - so the process either thrashes for hours or is OOM-killed
# with an EMPTY log, which looks exactly like a silent hang.
#
# The per-clip path now windows exactly as align_master does. Below the
# threshold nothing changes, so every earlier project aligns identically.
LONG_CLIP = 150.0


def _quiet_boundaries(path, nominal, reach=12.0, hop=0.05, floor=-45.0):
    """Move each window boundary to a MEASURED silence near it.

    A boundary that lands mid-sentence is where the windowed aligner does its
    worst work: the last word of a window is stretched to the end of its padded
    audio and the first word of the next starts before the previous one ended,
    so two neighbouring tokens come out overlapping and out of order. It is only
    a word or two per seam, and a kill or a cue written on one of those words is
    wrong by seconds.

    The film already knows where nobody is talking. Snap each seam into the
    middle of the nearest silent run and the artifact has no speech to damage.
    """
    import numpy as np
    from scipy.io import wavfile
    sr, x = wavfile.read(path)
    if x.ndim > 1:
        x = x.mean(axis=1)
    x = x.astype(np.float32)
    n = int(hop * sr)
    m = len(x) // n * n
    db = 20 * np.log10(np.sqrt((x[:m].reshape(-1, n) ** 2).mean(axis=1)) / 32768 + 1e-12)
    quiet = db < floor
    runs, i = [], 0
    while i < len(quiet):
        if quiet[i]:
            j = i
            while j < len(quiet) and quiet[j]:
                j += 1
            if (j - i) * hop >= 0.30:
                runs.append(((i + j) / 2 * hop, (j - i) * hop))
            i = j
        else:
            i += 1
    out = []
    for t in nominal:
        near = [(abs(c - t), c) for c, d in runs if abs(c - t) <= reach]
        out.append(min(near)[1] if near else t)
    return out


def align_clip_windowed(clip, window=90.0, pad=6.0):
    """Align one long clip in overlapping windows, on the clip's own clock.

    Words are partitioned by whisper's ROUGH offsets, which are wrong by
    seconds but never by a minute - and deciding which 90s window a word
    belongs to is all they are asked to do here. Each window is then aligned
    precisely and its spans offset back onto the clip.
    """
    raw = []
    for t in json.load(open(f"{WORK}/transcript/{clip}.json")).get("transcription", []):
        w = (t.get("text") or "").strip()
        o = t.get("offsets") or {}
        if w and o.get("from") is not None:
            raw.append((w, o["from"] / 1000.0))
    if not raw:
        return []
    wav = f"{WORK}/wav/{clip}.wav"
    end = max(raw[-1][1] + 5.0, _wav_duration(wav))
    nominal = [k * window for k in range(1, int(end // window) + 2) if k * window < end]
    edges = [0.0] + _quiet_boundaries(wav, nominal) + [end + window]
    toks = []
    for start, stop in zip(edges, edges[1:]):
        chunk = [w for w, t in raw if start <= t < stop]
        if chunk:
            a = max(0.0, start - pad)
            b = min(end, stop + pad)
            got = align(clip, chunk, seg=(a, b))
            for g in got:
                g["offsets"]["from"] += int(a * 1000)
                g["offsets"]["to"] += int(a * 1000)
            toks.extend(got)
            print(f"    {start:7.1f}-{stop:7.1f}s  {len(chunk):4} words", flush=True)
    return toks


def _restore_punctuation(src, toks):
    """Make the aligned stream mirror whisper's own tokens, with better times.

    A forced aligner matches PHONEMES, so it does two things to the word list:

      * it DROPS a token that is nothing but "." -- there is no sound to align,
        so every full stop disappears and anything downstream asking "did this
        word end a sentence?" silently answers no. That is what put two
        sentences on one caption card.
      * it SPLITS a word across phoneme runs. Whisper writes "Nmap"; the
        aligner returns "N" then "map", and the subtitle ships "N map is the
        tool that walks the whole building". Same for "Wireshark" -> "W ires h
        ark" and "mitmproxy" -> "MIT M Pro xy".

    Both are fixed by the same walk: step through the raw whisper stream and
    the aligned stream together, consuming as many aligned tokens as it takes
    to spell each raw token. Emit ONE token carrying whisper's spelling and
    punctuation, the FIRST fragment's onset and the LAST fragment's end. The
    timings stay the aligner's, which is the reason to align at all; only the
    text goes back to what was actually said.
    """
    import re as _re

    def key(w):
        return _re.sub(r"[^a-z0-9]", "", w.lower())

    raw = [(t.get("text") or "").strip()
           for t in json.load(open(src)).get("transcription", [])]
    raw = [w for w in raw if w]
    out, i, merged, marks = [], 0, 0, 0
    for word in raw:
        k = key(word)
        if not k:
            # a bare punctuation token: hang it on the word just emitted
            if out:
                out[-1]["text"] = out[-1]["text"].rstrip() + word
                marks += 1
            continue
        got, first, last = "", None, None
        while i < len(toks) and got != k:
            frag = toks[i]
            fk = key(frag.get("text", ""))
            if not fk:
                i += 1
                continue
            if first is None:
                first = frag
            got += fk
            last = frag
            i += 1
            if len(got) > len(k):          # lost sync, do not eat the stream
                break
        if first is None or last is None or got != k:
            continue
        if last is not first:
            merged += 1
        out.append({"text": word,
                    "offsets": {"from": first["offsets"]["from"],
                                "to": last["offsets"]["to"]}})
    # MAKE THE TIMES AGREE WITH THE ORDER THE WORDS WERE SAID IN.
    #
    # The aligner can hand back a wildly wrong span for one word: "orders." came
    # back as 449.98 -> 454.08, four seconds for a two-syllable word, and its
    # onset landed AFTER the word that follows it. Anything that sorts by onset
    # then reorders the sentence, and the subtitle shipped "...passwords, SQL"
    # on one card and "orders. map finds" on the next.
    #
    # The SEQUENCE is never in doubt: it is whisper's, and the walk above just
    # locked this stream to it. So the sequence is the truth and the timings
    # must be made to respect it. Force onsets non-decreasing, then end each
    # word where the next one starts so no word can swallow its neighbours.
    fixed = 0
    for k in range(1, len(out)):
        prev, cur = out[k - 1], out[k]
        if cur["offsets"]["from"] < prev["offsets"]["from"]:
            cur["offsets"]["from"] = prev["offsets"]["from"]
            fixed += 1
    for k in range(len(out) - 1):
        cur, nxt = out[k], out[k + 1]
        cap = nxt["offsets"]["from"]
        if cur["offsets"]["to"] > cap:
            cur["offsets"]["to"] = max(cap, cur["offsets"]["from"] + 80)
            fixed += 1
    print(f"  reconciled to whisper's tokens: {merged} split word(s) rejoined, "
          f"{marks} punctuation mark(s) restored, {fixed} out-of-order timing(s) "
          f"repaired, {len(out)} words")
    return out


def main():
    if sys.argv[1:2] == ["--master"]:
        align_master(); return
    clips = sys.argv[1:]
    if not clips:
        # The clip list comes from the TRANSCRIPTS, not from pieces.json.
        # pieces.json is written by the `seed` stage, which runs AFTER
        # transcribe.sh calls this - so deriving from it meant that on a fresh
        # project alignment raised FileNotFoundError, transcribe.sh printed
        # "falls back to whisper offsets", and the whole video was anchored on
        # estimated timings. Every clip with a transcript is alignable.
        clips = sorted(
            (f[:-5] for f in os.listdir(f"{WORK}/transcript")
             if f.endswith(".json") and not f.endswith(".aligned.json")),
            key=lambda c: int(c) if c.isdigit() else 0)
        if not clips:
            raise SystemExit(f"no transcripts in {WORK}/transcript")
    for c in clips:
        words = load_words(c)
        if not words:
            print(f"clip {c}: no transcript, skipped")
            continue
        if _wav_duration(f"{WORK}/wav/{c}.wav") > LONG_CLIP:
            print(f"clip {c}: long take, aligning in windows", flush=True)
            toks = align_clip_windowed(c)
        else:
            toks = align(c, words)
        dst = f"{WORK}/transcript/{c}.aligned.json"
        json.dump({"transcription": toks}, open(dst, "w"))
        d = [(t["offsets"]["to"] - t["offsets"]["from"]) / 1000 for t in toks]
        over = sum(1 for x in d if x > 1.0)
        med = sorted(d)[len(d) // 2] if d else 0
        print(f"clip {c}: {len(toks)} words  median {med*1000:.0f}ms  "
              f"over-1s {over}  -> {os.path.basename(dst)}")


if __name__ == "__main__":
    main()
