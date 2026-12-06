# Drone Mixer handoff

The state of the project, its design and its test numbers are in `PLAN.md`. This file is for the first minutes of the next session.

## Pick up here

Everything is committed. The last push was `57d3720`. Unpushed on `main`: the cave drips, the removal of Glory references (files renamed to `harp-music.js`, `HarpMusic`), the baseline tests. Commits made after it are listed by `git log origin/main..`.

1. Read `PLAN.md`, then `git log origin/main..` to see what is not pushed.
2. The user is testing the three pages on GitHub Pages and will report. Firefox and Safari work. The phone layout was fixed with `layout.css` (it ran off the right edge); the user has not yet seen the fix on a real phone. Fix what they find before starting anything new.
3. The number-station page is now `number-station.html`, and `index.html` is a landing page. Old links to the root address land on the landing page.
4. New sounds on the camp page (heard by the user: surf and steady noise are good; crickets are fine if soft, so they were turned down; the brook and the recorded fire sound good; the first recorded drip (limekiln) was too noisy, so the cave drips replaced it (`42d3501`, not yet heard); thunder not yet heard). The air conditioner (layer) and wind chimes (event) were added after: tested, not yet heard. The full list of other ideas, and the sampling candidates (fire crackle first), are in `PLAN.md`; the user may pick more.
5. **Master mixer, first version done** (`mixer.html`, pushed state: not yet). The steps were: a seeded baseline (`tests/baseline.sh`, `tests/compare-wavs.py`), the shared `engine.js`, the sounds in `sounds-camp.js` and `sounds-hacker.js` (each has `group`; hacker events have `speaker: true`), and `mixer.html`, which lists both sets, grouped, all at zero. The hacker and camp renders match the baseline after every step. `mixer.html` has a smoke test (`tests/mixer-smoke.mjs`), is in the saved-mix and phone-layout tests, and a 4 minute mixed render has clean seams. **Not done:** the number station's Morse, buzzer and interval tune as sounds in the library (its voice would stay live-only); the user has not yet used the page. The camp page still lists the air conditioner and wind chimes (the user plans to move the AC out later). Ideas for the mixer: a sleep timer, a per-group volume, and more of the sounds listed in `PLAN.md`.
6. Then the choices in `PLAN.md`, "Next steps".

## Half done

Nothing. The camp and hacker pages have not been heard as rendered files, and the fire crackle and wind have not been heard by anyone.

## Last tests

All smoke, render and saved-mix tests pass (`tests/hacker-smoke.mjs`, `camp-smoke.mjs`, `mixes-test.mjs`, `index-mixes.mjs`; renders with `render-page.mjs` and `analyze.py`). The numbers are in `PLAN.md`.

## Before any push

Run the PII and secrets scan from the top-level `CLAUDE.md` first, and check the commit emails.
