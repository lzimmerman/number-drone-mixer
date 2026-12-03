# Drone Mixer handoff

## Pick up here

`hacker.html` (the Hacker Den Mixer) is written and passes its smoke test, but nobody has listened to its 25 clips yet. Nothing from it is committed. Next steps:

1. Listen to each group with the Play now buttons, then drop or re-cut weak clips (delete from `samples/`, run `python3 tools/build-samples.py`). The number-station clips (`numbers-1`, `numbers-2`) were chosen by title only.
2. Run the pre-push check from the top-level CLAUDE.md, then commit in small steps: `samples/` with `SOURCES.md`, then `hacker.html`, `samples.js` and `tools/`, then the README and test.
3. Decide whether to extract a shared `common.js` from `index.html` (mono, sliders, saved mixes, WAV render), so `hacker.html` can have saved mixes and a render.

## What exists

- `index.html`: the whole app (Web Audio API, `speechSynthesis`, `localStorage`). Dark theme with gold accents.
- `to-phone.sh`: WAV to m4a (afconvert) or mp3 (ffmpeg), tested on a 3 minute file.
- `README.md`: how to use all of it, with sizes and limits.
- `tests/`: `run.sh` renders 3 minutes from each audio file in headless Chrome and checks the loop seam and chunk boundaries.

- `hacker.html`: second page, an 80s/90s hacker room. Always-on layers: hum and fan (50/60 Hz), room tone, static, crackle, optional CRT whine. Random events: 11 groups, 9 of them recorded clips and 2 made by the page (phone dialing, tuning sweep). Each has a volume and a how-often slider (mean wait 10 s to 5 min, exponential random) and a Play now button. A speaker-tone lowpass sits on all events. Its code copies a few helpers from `index.html` and shares nothing yet. It has no saved mixes or render.
- `samples/*.mp3`: 25 clips (mono, 22.05 kHz, 48 kbit/s, 1 MB in all) from Wikimedia Commons and Freesound, all CC0 or public domain. `samples/SOURCES.md` has the source and cut of each. The Freesound ones came from the API (`FREESOUND_API_KEY` in `~/.zshrc`; the key is never committed). `tools/build-samples.py` packs them into `samples.js`, which `hacker.html` loads, so the page works from a file:// URL.
- `tests/hacker-smoke.mjs`: loads `hacker.html` in headless Chrome, starts it, checks every clip decodes, plays every event once, and fails on any console error or warning.

## How it works

- **Live mix:** each sound has a drift gain (slow random level) feeding a level gain (the slider squared), then a master gain and a limiter.
- **Track volume:** the track sliders use a decibel curve (`levelGain`, 60 dB range: slider 60 is -24 dB, 80 is -12 dB, 100 is 0 dB); the generated layers stay squared. Both the live mix and the renderer call `levelGain`. Mixes saved before this change sound quieter for tracks.
- **Hum:** `humMix()` turns the Grit and Throb sliders into gains for the live mix and the renderer. Grit adds harmonics 5, 7 and 8 to 12 of 55.2 Hz (`GRIT_PARTIALS`) and turns the whole hum down up to 20 percent to keep its loudness. Throb is a 28 Hz volume wobble of up to 45 percent. Both default to 0, which is the original hum. Not yet checked by ear.
- **Loop crossfade:** the `Looper` class schedules overlapping copies of a track on the audio clock, about 30 seconds ahead, with equal-power fade curves. The first copy starts at a random point.
- **Saved mixes:** `dm.presets` in `localStorage`, `{name: {values, checks, files, voice}}`. `MIX_IDS` and `MIX_CHECKS` list what a mix covers. Export and import use `{drone_mixer: 1, mixes}` JSON, and `cleanMix` filters it.
- **Render:** `renderRange` builds the same graph in an `OfflineAudioContext` for one chunk (120 s plus 12 s of lead-in that is discarded). Everything that spans chunks is planned once per render: `Wander` for the drift and the tuning, event lists for buzz, tune, and beeps, and a loop plan per track. Track audio is mixed in plain JavaScript (`trackSignal`) because gain curves cannot start before time zero. The hum is also computed in JavaScript so its phase continues across chunks.
- **Seam:** the render covers the file length plus one crossfade. The extra tail is rendered first and blended into the start of the first chunk with equal-power curves, so the file loops without a seam.
- **Shared functions:** `scheduleBuzz`, `scheduleTune`, `scheduleBurst`, `HUM_PARTIALS`, and `fillNoise` serve both the live page and the renderer. Change a sound in one place.

## Tests so far

- `hacker.html`: smoke test passes (25 of 25 clips decode, context running, no console errors, output peaks 0.11 to 0.13 with every event playing at once). Not checked by ear. The mono option, the saved sliders and the 50 Hz hum choice were not tested.


- Node syntax check passes.
- Headless Chrome : rendered 1 and 3 minute files with one 20 second pink-noise track plus buzz, tune, and beeps. The WAVs have the right length and format, and show no step larger than normal at the 120 second chunk boundary or at the loop wrap (a sample step of 59, against a typical step of 105). A 3 minute render took 4 seconds.
- Checked by ear by the user: the live mix, the voice at low volume (the cubed curve), the hum with its pitch slider, and mono play. Their note: with the settings as they are, the voice can sit low enough in the static that it no longer sounds computerized.
- Passed by ear (user): a rendered file, with the seam (the end flowing into the start) fine; a 40 minute render played on a phone, where parts of it and the end into the beginning sounded fine.
- Headless Chrome with real mp3s (the test is in `tests/`, see its README), 3 minute renders (static 1 hour, storm 1.5 hours, three Conet Project clips of 39 to 249 seconds, and 20 second mp3 excerpts that loop about 9 times): every wrap step was below the typical step (for example 25 against 251), the 120 second chunk boundary showed no jump, and no step was larger than the source files' own. A 1 hour mp3 decodes in about 8 seconds. A 6 hour mp3 (630 MB) was not tried, because the page would need many gigabytes to decode it.
- Fixed: the 8 second drift timer threw on the null `g-voice` layer, so layers after it never drifted in the live mix.
- Not tested: mono formats, the 22.05 kHz format, the Chrome save dialog (`showSaveFilePicker`), and the saved-mix buttons.

## Ideas, not started

- For `hacker.html`: more Freesound CC0 clips (a CRT switch-on, a modem handshake with more variety), an events-only mode, and a loopable CRT whine recording.

- A radio-style voice: generate digit clips with the Mac `say` command, then filter them in the page and include them in renders.
- A myNoise-style band mixer that splits one track into about ten frequency bands, with a slider for each.
- A sleep timer that fades the live sound out.
- A seeded random generator, so a render can be repeated exactly.
