#!/usr/bin/env python3
"""Compare two WAV files sample by sample: python3 compare-wavs.py A.wav B.wav
Two renders of the same seeded page differ by at most 1 in a few hundred samples (rounding in the browser's audio engine).
Exits 0 when the lengths match and no sample differs by more than 1."""
import sys, wave
import numpy as np
def load(p):
    w = wave.open(p); return w.getparams(), np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype(int)
(pa, a), (pb, b) = load(sys.argv[1]), load(sys.argv[2])
if pa[:4] != pb[:4] or len(a) != len(b):
    print("DIFFERENT format or length:", pa[:4], pb[:4], len(a), len(b)); sys.exit(1)
d = np.abs(a - b)
print(f"{(d > 0).sum()} of {len(a)} samples differ; largest difference {d.max()}")
sys.exit(0 if d.max() <= 1 else 1)
