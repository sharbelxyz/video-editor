#!/bin/bash
# Extract 16k mono audio from every clip and transcribe with word-level timestamps.
set -u
: "${EDIT_ROOT:?EDIT_ROOT not set}"
ROOT="$EDIT_ROOT"
# Resolve our own directory ONCE, absolutely, BEFORE the cd below. `dirname $0`
# evaluated later resolves against the footage dir instead of the toolbox, so
# align_words.py was looked for at raw/./tools/ and the run died at the last
# line after transcribing everything. A script that cd's cannot find its
# siblings by relative path. See lessons.md 124.
SELF="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# The venv, not system python: torch and torchaudio only exist there, so the
# system interpreter fails alignment even when the path is right.
PY="${VIDEO_PY:-$HOME/.video-edit-venv/bin/python}"
[ -x "$PY" ] || PY=python3
SRC=$(find "$ROOT/raw" -mindepth 1 -maxdepth 1 -type d | head -1)
[ -z "$SRC" ] && SRC="$ROOT/raw"
WAV="$ROOT/work/wav"
TXT="$ROOT/work/transcript"
MODEL="${WHISPER_MODEL:-$HOME/video-edit/models/ggml-large-v3-turbo.bin}"
mkdir -p "$WAV" "$TXT"
cd "$SRC" || exit 1

for f in $(ls *.mp4 *.MP4 2>/dev/null | sort -V); do
  n="${f%.*}"
  [ -f "$WAV/$n.wav" ] || ffmpeg -v error -i "$f" -vn -ac 1 -ar 16000 -c:a pcm_s16le "$WAV/$n.wav" -y || continue
  if [ -f "$TXT/$n.json" ]; then echo "skip $n"; continue; fi
  echo "=== transcribing clip $n ==="
  whisper-cli -m "$MODEL" -f "$WAV/$n.wav" -l en -t 8 -ml 1 -sow -oj -of "$TXT/$n" -np 2>&1 | tail -1
done
echo "ALL TRANSCRIPTION DONE"

# Force-align every clip. Whisper's per-token offsets are a byproduct of
# decoding, not a measurement: on one video it placed the first word at 0.01s
# with a 3.8s duration when speech did not start until 7.32s. This writes
# <clip>.aligned.json alongside, which every downstream tool prefers.
# NOTE: `whisper-cli --dtw` does NOT fix this - verified byte-identical output.
# Fail LOUDLY. This used to be `|| echo "...falls back to whisper offsets"`,
# which turned a hard crash into a warning nobody read - and the fallback is
# exactly the estimated timings lesson 63 exists to avoid. If alignment cannot
# run, the run must stop here rather than anchor a whole video on guesses.
if ! "$PY" "$SELF/align_words.py"; then
  echo "!! align_words.py FAILED - refusing to continue on whisper's estimated" >&2
  echo "   offsets. Fix alignment (torch/torchaudio in the venv?) and re-run." >&2
  exit 1
fi
