# Drone Mixer handoff

The state of the project, its design and its test numbers are in `PLAN.md`. This file is for the first minutes of the next session.

## Pick up here

Everything is committed. The last push was `57d3720`. Unpushed on `main`: the cave drips, the removal of Glory references (files renamed to `harp-music.js`, `HarpMusic`), the baseline tests. Commits made after it are listed by `git log origin/main..`.

1. Read `PLAN.md`, then `git log origin/main..` to see what is not pushed.
2. The user is testing the three pages on GitHub Pages and will report. Firefox and Safari work. The phone layout was fixed with `layout.css` (it ran off the right edge); the user has not yet seen the fix on a real phone. Fix what they find before starting anything new.
3. The number-station page is now `number-station.html`, and `index.html` is a landing page. Old links to the root address land on the landing page.
4. New sounds on the camp page (heard by the user: surf and steady noise are good; crickets are fine if soft, so they were turned down; the brook and the recorded fire sound good; the first recorded drip (limekiln) was too noisy, so the cave drips replaced it (`42d3501`, not yet heard); thunder not yet heard). The air conditioner (layer) and wind chimes (event) were added after: tested, not yet heard. The full list of other ideas, and the sampling candidates (fire crackle first), are in `PLAN.md`; the user may pick more.
5. **Master mixer** (agreed order: baseline, shared engine, sound registry `sounds.js`, `mixer.html`; the number station stays out of the first mixer, its Morse, buzzer and interval tune come later, and its voice would be live-only). Steps 1 and 2 are done: `tests/baseline.sh` and `tests/compare-wavs.py` (seeded renders match within 1 sample step), and `engine.js` (`createMixer(cfg)`: graph, Start/Stop, sliders, events, chunked render, with hooks for what a page owns), used by `hacker.html` and `camp.html`. The seeded renders after the move match the ones before it (197 and 156 of 7.9 million samples differ by 1). **Step 3a is done:** the sounds are in `sounds-camp.js` (`createCampSounds(store)`) and `sounds-hacker.js` (`createHackerSounds(store)`); each returns `{layers, events, clips, decode, render, setup(mx), mix, ...}` and the pages are thin (seeded renders still match). **Next, 3b and step 4:** give each layer and event a `group` and a `speaker` flag (the hacker events go through the old-speaker filter, the camp events do not, and the camp's thunder would lose its low end behind the 140 Hz high-pass), let the engine hold more than one bus, then build `mixer.html` from both lists (all at zero, grouped, one store prefix, mixes `page: "mixer"`). Tests reach the lists through `S` (`S.events`) and the engine through `mx`.
6. Then the choices in `PLAN.md`, "Next steps".

## Half done

Nothing. The camp and hacker pages have not been heard as rendered files, and the fire crackle and wind have not been heard by anyone.

## Last tests

All smoke, render and saved-mix tests pass (`tests/hacker-smoke.mjs`, `camp-smoke.mjs`, `mixes-test.mjs`, `index-mixes.mjs`; renders with `render-page.mjs` and `analyze.py`). The numbers are in `PLAN.md`.

## Before any push

Run the PII and secrets scan from the top-level `CLAUDE.md` first, and check the commit emails.
