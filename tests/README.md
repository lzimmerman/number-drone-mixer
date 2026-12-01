# Render tests

These tests render a 3 minute WAV from one audio file in headless Chrome. They then report the step at the loop wrap, the step at each 120 second chunk boundary, and the level near the seams. A good result has a wrap step well below the "p99.9 step" the report prints, and no jump at the chunk boundaries.

## Set up once

1. Install Chrome and Node 24 (`nvm use 24`).
2. Run `cd tests && npm install`.
3. Run `python3 -m venv venv && ./venv/bin/pip install numpy`.

## Run

`tests/run.sh OUT_DIR song1.mp3 song2.mp3`

The script writes one WAV per input file to `OUT_DIR` and prints the report for each. It uses `render.mjs` (the browser part) and `analyze.py` (the numbers).
