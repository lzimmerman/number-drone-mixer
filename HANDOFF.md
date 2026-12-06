# Drone Mixer handoff

The state of the project, its design and its test numbers are in `PLAN.md`. This file is for the first minutes of the next session.

## Pick up here

Everything is committed. The last push was `57d3720`. Unpushed on `main`: the cave drips, the removal of Glory references (files renamed to `harp-music.js`, `HarpMusic`), the baseline tests. Commits made after it are listed by `git log origin/main..`.

1. Read `PLAN.md`, then `git log origin/main..` to see what is not pushed.
2. The user is testing the three pages on GitHub Pages and will report. Firefox and Safari work. The phone layout was fixed with `layout.css` (it ran off the right edge); the user has not yet seen the fix on a real phone. Fix what they find before starting anything new.
3. The number-station page is now `number-station.html`, and `index.html` is a landing page. Old links to the root address land on the landing page.
4. New sounds on the camp page (heard by the user: surf and steady noise are good; crickets are fine if soft, so they were turned down; the brook and the recorded fire sound good; the first recorded drip (limekiln) was too noisy, so the cave drips replaced it (`42d3501`, not yet heard); thunder not yet heard). The air conditioner (layer) and wind chimes (event) were added after: tested, not yet heard. The full list of other ideas, and the sampling candidates (fire crackle first), are in `PLAN.md`; the user may pick more.
5. **Master mixer built** (a recorded number station voice, event `e-voice`, from `mixer-samples/`, replaces the generated voice there; the Conet Project clips in the user's Music folder were not used because no licence for reuse was found) (the air conditioner moved out of the camp page into `sounds-mixer.js`, id `x-ac`, mixer only; new mixer-only sounds go in that file) (`mixer.html`; the first version is pushed, the station sounds, group volumes and sleep timer are committed after it). Its parts: `engine.js` (graph, Start/Stop, sliders, events, chunked render, group volumes, sleep timer, `mergeRender`), and the sound sets `sounds-camp.js`, `sounds-hacker.js` and `sounds-station.js` (buzzer, hum with pitch/grit/throb, interval tune, Morse). Each sound has a `group`; hacker events have `speaker: true`. The hacker and camp renders match the seeded baseline (`tests/baseline.sh`, `tests/compare-wavs.py`). Tests: `tests/mixer-smoke.mjs` (all at zero, start, group volume, a 3 s sleep timer), the saved-mix and phone-layout tests include the mixer. The station sounds were levelled to the wind (rms about 460 at slider 40 for the hum and buzzer; the tune and Morse peak at 2800 and 3800). **Not heard by the user yet.** The number station's voice stays live-only on its own page. Possible next: the sleep timer on the hacker and camp pages too, a mixer link on the old pages, moving the AC out of the camp page when the user wants it, more sounds from `PLAN.md`.
6. Then the choices in `PLAN.md`, "Next steps".

## Half done

Nothing. The camp and hacker pages have not been heard as rendered files, and the fire crackle and wind have not been heard by anyone.

## Last tests

All smoke, render and saved-mix tests pass (`tests/hacker-smoke.mjs`, `camp-smoke.mjs`, `mixes-test.mjs`, `index-mixes.mjs`; renders with `render-page.mjs` and `analyze.py`). The numbers are in `PLAN.md`.

## Before any push

Run the PII and secrets scan from the top-level `CLAUDE.md` first, and check the commit emails.
