#!/usr/bin/env bash
# Seeded 3 minute renders of hacker.html and camp.html.
# Run it before and after a change that must not alter the sound (a refactor), into two new folders, then compare:
#   tests/venv/bin/python tests/compare-wavs.py BEFORE/camp.wav AFTER/camp.wav   (and hacker.wav)
# usage: tests/baseline.sh OUT_DIR   (a new, empty folder)
set -euo pipefail
OUT="$1"; cd "$(dirname "$0")"
for page in hacker camp; do
  SEED=1234 node render-page.mjs $page.html "$OUT/$page.wav" 3 busy | tail -1
done
