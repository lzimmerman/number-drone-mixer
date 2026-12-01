#!/usr/bin/env bash
# Render each audio file given as an argument (3 minutes) and check its seams.
# usage: tests/run.sh OUT_DIR FILE.mp3 [FILE2.mp3 ...]
# Setup once:  cd tests && npm install && python3 -m venv venv && ./venv/bin/pip install numpy
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
abs() { echo "$(cd "$(dirname "$1")" && pwd)/$(basename "$1")"; }
args=()
out="${1:?Usage: run.sh OUT_DIR FILE [FILE ...]}"; mkdir -p "$out"; out="$(cd "$out" && pwd)"; shift
for f in "$@"; do args+=("$(abs "$f")"); done
cd "$here"
[ -s "$HOME/.nvm/nvm.sh" ] && { source "$HOME/.nvm/nvm.sh"; nvm use 24 >/dev/null; }
for f in "${args[@]}"; do
  name="$(basename "$f")"; name="${name%.*}"
  echo "=== $name"
  node render.mjs "$f" "$out/$name.wav" 3 2>&1
  ./venv/bin/python -I analyze.py "$out/$name.wav"
done
