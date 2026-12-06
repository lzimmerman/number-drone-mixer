#!/usr/bin/env python3
"""Reads a guitar recording and writes guitar-profile.js: the scale (mode), how often each note is played, and
the order and timing of the notes, for the two guitar sounds in sounds-mixer.js.

usage: build-guitar-profile.py RECORDING.m4a [OUT.js]

Needs ffmpeg and a Python with numpy and librosa (python3 -m venv venv; venv/bin/pip install numpy librosa).
Run it with `python -I`, since the recording is untrusted input. The recording is not kept in the repository,
only the numbers made from it.
"""
import json, os, subprocess, sys, tempfile
import numpy as np
import librosa

src = sys.argv[1]
out = sys.argv[2] if len(sys.argv) > 2 else os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "guitar-profile.js")
SR, HOP = 22050, 512
MIN_FRAMES = 6            # a note must last about 140 ms
MODE_PCS = {9, 11, 0, 2, 4, 5, 7}   # A B C D E F G: A Aeolian, the mode found in the recording

with tempfile.TemporaryDirectory() as d:
    wav = os.path.join(d, "rec.wav")
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", src, "-ac", "1", "-ar", str(SR), wav], check=True)
    y, _ = librosa.load(wav, sr=SR, mono=True)

f0, voiced, prob = librosa.pyin(y, fmin=60, fmax=1000, sr=SR, frame_length=2048, hop_length=HOP)
ok = voiced & (prob > 0.3)
midi = np.where(ok, librosa.hz_to_midi(np.where(ok, f0, 440.0)), np.nan)

# Notes: runs of frames with the same rounded pitch (a gap of up to 3 frames is bridged).
notes, cur = [], None
for i in np.where(ok)[0]:
    r = int(round(midi[i]))
    if cur and r == cur["m"] and i - cur["last"] <= 3:
        cur["last"] = i; cur["n"] += 1
    else:
        if cur: notes.append(cur)
        cur = {"m": r, "start": i, "last": i, "n": 1}
if cur: notes.append(cur)
notes = [n for n in notes if n["n"] >= MIN_FRAMES and n["m"] % 12 in MODE_PCS]

seq = [n["m"] for n in notes]
ioi = [round(min(2.0, max(0.15, (b["start"] - a["start"]) * HOP / SR)), 2) for a, b in zip(notes, notes[1:])]
ioi.append(0.6)

# How much of the playing each note has, as a share of the sounding time.
weight = {}
for n in notes: weight[n["m"]] = weight.get(n["m"], 0) + n["n"]
total = sum(weight.values())
weights = {str(m): round(w / total, 4) for m, w in sorted(weight.items())}

profile = {
    "mode": "A Aeolian", "tonic": 57,
    "range": [min(seq), max(seq)],
    "weights": weights,
    "seq": seq, "ioi": ioi,
}
with open(out, "w") as f:
    f.write("// Made by tools/build-guitar-profile.py from a guitar recording. Do not edit; run the script again.\n")
    f.write("// mode: the scale found; weights: the share of each note (MIDI number); seq and ioi: the notes in the order played and the\n")
    f.write("// seconds from each note to the next.\n")
    f.write("const GUITAR_PROFILE = " + json.dumps(profile, separators=(",", ":")) + ";\n")
print("notes", len(seq), "range", profile["range"], "weights", weights)
