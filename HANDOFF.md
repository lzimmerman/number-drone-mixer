# Drone Mixer handoff

## Pick up here

Features are written and the render has a headless-Chrome test. Nobody has listened to the result yet.

1. Open `index.html`, load a track or two, and listen to the live mix with a 4 second crossfade.
2. Render 20 minutes, play the WAV, and listen at the seam (the end flowing back into the start).
3. Convert it with `./to-phone.sh file.wav`, copy it to the phone, and try it there.
4. Decide on the next feature (see Ideas).

## What exists

- `index.html`: the whole app (Web Audio API, `speechSynthesis`, `localStorage`). Dark theme with gold accents.
- `to-phone.sh`: WAV to m4a (afconvert) or mp3 (ffmpeg), tested on a 3 minute file.
- `README.md`: how to use all of it, with sizes and limits.

## How it works

- **Live mix:** each sound has a drift gain (slow random level) feeding a level gain (the slider squared), then a master gain and a limiter.
- **Loop crossfade:** the `Looper` class schedules overlapping copies of a track on the audio clock, about 30 seconds ahead, with equal-power fade curves. The first copy starts at a random point.
- **Saved mixes:** `dm.presets` in `localStorage`, `{name: {values, checks, files, voice}}`. `MIX_IDS` and `MIX_CHECKS` list what a mix covers. Export and import use `{drone_mixer: 1, mixes}` JSON, and `cleanMix` filters it.
- **Render:** `renderRange` builds the same graph in an `OfflineAudioContext` for one chunk (120 s plus 12 s of lead-in that is discarded). Everything that spans chunks is planned once per render: `Wander` for the drift and the tuning, event lists for buzz, tune, and beeps, and a loop plan per track. Track audio is mixed in plain JavaScript (`trackSignal`) because gain curves cannot start before time zero. The hum is also computed in JavaScript so its phase continues across chunks.
- **Seam:** the render covers the file length plus one crossfade. The extra tail is rendered first and blended into the start of the first chunk with equal-power curves, so the file loops without a seam.
- **Shared functions:** `scheduleBuzz`, `scheduleTune`, `scheduleBurst`, `HUM_PARTIALS`, and `fillNoise` serve both the live page and the renderer. Change a sound in one place.

## Tests so far

- Node syntax check passes.
- Headless Chrome (playwright-core in a scratch folder, not in this project): rendered 1 and 3 minute files with one 20 second pink-noise track plus buzz, tune, and beeps. The WAVs have the right length and format, and show no step larger than normal at the 120 second chunk boundary or at the loop wrap (a sample step of 59, against a typical step of 105). A 3 minute render took 4 seconds.
- Checked by ear by the user: the live mix, the voice at low volume (the cubed curve), the hum with its pitch slider, and mono play. Their note: with the settings as they are, the voice can sit low enough in the static that it no longer sounds computerized.
- Not tested: a rendered file by ear, files over 3 minutes, mono formats, the 22.05 kHz format, the Chrome save dialog (`showSaveFilePicker`), the saved-mix buttons, and playback on a phone.

## Ideas, not started

- A radio-style voice: generate digit clips with the Mac `say` command, then filter them in the page and include them in renders.
- A myNoise-style band mixer that splits one track into about ten frequency bands, with a slider for each.
- A sleep timer that fades the live sound out.
- A seeded random generator, so a render can be repeated exactly.
