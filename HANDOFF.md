# Drone Mixer handoff

## Pick up here

Three pages exist: `index.html` (number station), `hacker.html` and `camp.html`. The last two have a Stop button, a Render button and saved mixes (save, load, delete, export, import). Everything is pushed except the saved-mixes commit, and the user's first listen of the new pages was good. The test on GitHub Pages (phone, locked screen, Safari render) is still to do. Next steps:

1. Listen to `camp.html` (I have not heard the fire crackle or the wind; the numbers pass, but how real the fire sounds is your judgment): the fire crackle, the wind, the balance of the layers, the harp level. If the crackle sounds thin, cut 3 to 5 CC0 fire recordings from Freesound (the API key is in `~/.zshrc`; follow `tools/build-samples.py` and `samples/SOURCES.md`) and add them as a clip layer.
2. Listen to `hacker.html` (its 25 clips were chosen by title; delete weak ones from `samples/` and run `python3 tools/build-samples.py`) and to one rendered file of each page, including a seam.
3. Run the pre-push check from the top-level CLAUDE.md, then push (GitHub Pages serves the folder).
4. Optional: give `index.html` the shared `common.js` render and mix code (it still has its own copies).

## What exists

- `index.html`: the number-station page, with its own copy of the render code (chunks, seam, WAV writer), saved mixes and your own tracks. Dark theme with gold accents.
- `hacker.html`: an 80s/90s hacker room. Always-on layers (hum and fan, room tone, static, crackle, CRT whine), 11 event groups (9 recorded, 2 made by the page), speaker-tone filter. Start/Stop button, Render panel.
- `camp.html`: a campfire. Always-on layers (wind, leaves, fire rumble, fire crackle, rain, Glory harp tunes with tune/season/night controls), 4 events (ember snap, log settles, owl, bell), all made by the page. Start/Stop button, Render panel.
- `common.js`: shared by the two new pages: helpers, noise and buffer cache, `Wander`, `sineBuffer`, the WAV writer, `mountRender` (the panel, the file picker, the chunk loop, the loop seam, cancel) and `mountMixes` (saved mixes: `presets` in each page's `localStorage`, `{drone_mixer: 1, page, mixes}` export, each mix `{values, checks}`; it covers the sliders, selects and checkboxes a page lists, and refuses a file from another page).
- `glory-music.js`: made by `tools/build-glory-music.py` from `../glory/src/ui/music.js` (the commit is named in its first lines). The script fails if Glory's code no longer matches. Glory is not changed.
- `samples/`, `samples.js`, `tools/build-samples.py`: 25 CC0 or public-domain clips for the hacker page (sources in `samples/SOURCES.md`).
- `to-phone.sh`: WAV to m4a or mp3.
- `tests/`: `run.sh` (index.html render seams from audio files), `hacker-smoke.mjs`, `camp-smoke.mjs`, `mixes-test.mjs`, `render-page.mjs` (renders a WAV from hacker or camp, then `analyze.py` checks it).

## How the render of the new pages works

- A page gives `mountRender` a `prepare()` that plans the whole file and returns `renderChunk(aS, bS)`. Chunks are 120 s and start PRE seconds early (the lead-in is dropped). The first request is the seam: the sound just past the end of the file, blended into the start.
- Each looped noise buffer is made once per render (`makeBuffer` cache) and started at `tp mod length`, so it has no step at a chunk edge. The slow drift, the static's tuning and the wandering filters are `Wander` plans. The hum and the whine are computed from the file time (`sineBuffer`), so their phase continues.
- Events are planned once (time, clip, speed, pan, seed). Sounds made by the page take a seeded random generator, so a sound that falls in two chunks is the same in both.
- Camp music: Glory's tunes ring on, so they cannot be cut into chunks. `GloryMusic.renderGroup` renders whole tunes (about 3 minutes) in their own offline context. `camp.html` holds only the groups near the current chunk in memory. Music starts after the seam length and stops (faded) before the last seam length, PRE and 2 s, so the loop wrap has no music to join.
- Glory's code keeps its state in module variables. `renderGroup` schedules in one step and restores the variables before it waits, so a live performance survives a render (tested).
- Live music: `GloryMusic.live` schedules 30 s ahead on a 500 ms timer (Glory uses 2 s), and does not stop when the tab is hidden.
- Buttons: `Start sound` builds everything on the first click, then toggles `ctx.suspend()` / `ctx.resume()`. The event and drift timers check `started`.

## Tests so far

- `mixes-test.mjs`: both new pages pass save, load, export, delete, import, wrong-page and junk files rejected, and persistence after a reload, with no console errors. Not tested: loading a mix while the sound is on (the sliders send their usual input event, so the sound should follow).

- `hacker-smoke.mjs`: 25 of 25 clips decode, start/stop/start/stop works with nothing built twice, no console errors.
- `camp-smoke.mjs`: all events play (peak 0.10), the music alone peaks at 0.06 at its default, silence when its level is 0, the toggle works, no console errors.
- A 35 minute camp render (everything on, events "busy") took 181 s (about 5 s a minute, so a 2 hour file takes about 10 minutes): 17 chunk edges with a worst step of 418 against a p99.9 step of 1748, wrap step 134. A 15 minute music-only render with the frost, winter and night (the longest tune) had no cut-off phrase. The crackle loop was 24 s and its loudest pop came back on that clock, so it is now 60 s with softer peaks.
- Renders (5 and 6 minutes, many events "busy"): chunk-edge steps 52 to 376 against a p99.9 step of about 1000 (hacker 76 to 83 against 552), wrap steps 38 to 82. Hacker also in 22.05 kHz mono and in stereo, camp in 22.05 kHz mono: no errors. Camp music alone: silent for the first 10 s and the last 15 s, present between.
- A render started while the live camp music plays does not disturb the live music.
- Not tested: Firefox and Safari, the Chrome save dialog (`showSaveFilePicker`; the tests use the download fallback), renders over 6 minutes, a phone, and above all listening.

## index.html notes (from earlier work)

- Live mix: drift gain feeds a level gain (slider squared), then master and a limiter. Track sliders use a decibel curve (`levelGain`, 60 dB range).
- `humMix()` turns Grit and Throb into gains. `Looper` schedules overlapping track copies about 30 s ahead with equal-power fades. Saved mixes are `dm.presets` in `localStorage`. `renderRange` renders 120 s chunks with 12 s of lead-in, with the tracks and the hum mixed in JavaScript so that they continue across chunks.
- Checked by ear (user): the live mix, the voice at low volume, the hum and pitch slider, mono play, a rendered file and its seam, a 40 minute render on a phone.
- Not tested: the 22.05 kHz mono formats, the saved-mix buttons, a 6 hour mp3.

## Ideas, not started

- Camp: fire recordings (see step 1), crickets, a brook, a sleep timer that fades the sound out.
- A radio-style voice made with the Mac `say` command; a myNoise-style band mixer; a seeded random generator so a render can be repeated.

## Notes from user

- Let's create a master mixer, with all current generated sounds and their settings, grouped by type of sound or theme, as appropriate. (settings include drift, muffle, etc.)
- Let's ensure in the meantime that all mixer pages have import/export.
- Let's brainstorm new generated sounds that could be added. 
- Let's create a PLAN.md document for a summary (brief) of where the system stands, and next / future steps. This will free HANDOFF to be a short handoff doc only.
