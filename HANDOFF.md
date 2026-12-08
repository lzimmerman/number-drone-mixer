# Drone Mixer handoff

The state of the project, its design and its test numbers are in `PLAN.md`. This file is for the first minutes of the next session.

## Pick up here

Everything is committed and pushed (last push `07e9a5b`). The live pages are at https://lzimmerman.github.io/number-drone-mixer/.

1. Read `PLAN.md`. The user is testing on GitHub Pages and will report. Fix what they find before starting anything new.
2. **The Master Mixer (`mixer.html`) is the main mixer.** The user has heard the new sounds (hum, buzzer, tune, Morse, recorded number voice, cave drips, air conditioner), the group sliders and the layout, and likes them. The sleep timer was being tested when this note was written. Not yet tried: a real phone, a locked screen, a Safari render.
3. The page has a "Main settings" box (Start, mono, master, speaker tone, sleep timer), then one collapsible box for each group. Each box starts closed. Its group slider is at the top, then its always-on sounds, then the sounds that come now and then. The group order is Fire, Air and water, Night, Music, Computers, Room and machine, Radio, Signals (the `ORDER` list in `mixer.html`).
4. Parts: `engine.js` (graph, Start/Stop, sliders, groups, events, chunked render, sleep timer, `mergeRender`); the sound sets `sounds-camp.js`, `sounds-hacker.js`, `sounds-station.js`; and `sounds-mixer.js` (sounds only in the mixer: the air conditioner `x-ac` and the recorded number voice `e-voice`, from `mixer-samples/`). Each sound has a `group`; hacker events have `speaker: true`. New mixer-only sounds go in `sounds-mixer.js`, which also has two guitar events in the Music group (`e-guitar-scale`, `e-guitar-riff`), made from the user's guitar recording (A Aeolian; the riff uses the recording's note order, the scale phrase only its range and key). `guitar-profile.js` is made by `tools/build-guitar-profile.py` (needs librosa) and holds only numbers; the recording is not in the repository. `e-guitar-scale` plays a four-part phrase (motif, answer, contour turned over, motif again, ending on a long A3 over a low A2), as Glory's tunes are built; the user heard it and is keeping it for now (commit e26b3d1). `e-guitar-riff` still follows the recording. The camp, hacker and number-station pages still work on their own.
5. The Conet Project recordings were not used, because no licence for reuse was found.
6. The camp and hacker renders matched the seeded baseline until the air conditioner moved. Dropping a layer changes the order of random draws, so take a new baseline before the next refactor.
7. Possible next, only on request: the sleep timer and collapsible groups on the camp and hacker pages; a mixer link on the old pages; more sounds from `PLAN.md` (frogs, loon, ticking clock); real recordings for the owl, bell and chimes.

## Half done

Nothing. Thunder and the wind chimes have not been heard in a render by anyone.

## Last tests

All pass: `tests/mixer-smoke.mjs`, `camp-smoke.mjs`, `hacker-smoke.mjs`, `mixes-test.mjs` (hacker, camp, mixer), `mobile-layout.mjs` (no page wider than the screen at 320, 375 and 414 px). A 4 minute mixed render was clean (wrap step 301, chunk edge 326, p99.9 step 722). The numbers are in `PLAN.md`.

## Before any push

Run the PII and secrets scan from the top-level `CLAUDE.md` first, and check the commit emails.
