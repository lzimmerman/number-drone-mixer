# Drone Mixer plan

This file says where the project stands and what comes next. `HANDOFF.md` is only for the next session's first minutes.

## Where it stands

Three pages make calm background sound in the browser, each with sliders, a Start/Stop button, saved mixes (save, load, delete, export, import) and a render to a WAV file:

| Page | Mood | Sounds |
|---|---|---|
| `number-station.html` | Number station | static, hum, buzzer, number voice, tune, Morse beeps, and up to three of your own audio files |
| `hacker.html` | Hacker room, 80s and 90s | hum and fan, room tone, static, crackle, CRT whine, and 11 sounds now and then (9 recorded, 2 generated in the browser) |
| `mixer.html` | Master mixer: every sound of the camp, hacker and station sets, grouped, all at zero, with group volumes and a sleep timer | the sounds of `sounds-camp.js`, `sounds-hacker.js` and `sounds-station.js`; the generated number voice is not in it; a recorded voice (four short CC0 clips, `mixer-samples/`) is |
| `camp.html` | Campfire at night | wind, leaves, fire rumble and crackle, rain, a brook, surf, crickets, dripping, steady noise (brown to white), harp tunes, and 5 sounds now and then (including thunder) |

All three are on GitHub Pages. The user has listened to the live pages and found them good; nobody has yet listened to a rendered file of the two new pages, or tried them on a phone.

## What exists

- `index.html`: a landing page that links the three pages.
- `number-station.html`: the number-station page, with its own copy of the render code (chunks, seam, WAV writer), saved mixes and your own tracks. Dark theme with gold accents.
- `hacker.html`: an 80s/90s hacker room. Always-on layers (hum and fan, room tone, static, crackle, CRT whine), 11 event groups (9 recorded, 2 generated in the browser), speaker-tone filter. Start/Stop button, Render panel.
- `camp.html`: a campfire. Always-on layers (wind, leaves, fire rumble, fire crackle, a recorded fire, rain, a recorded brook, surf, crickets, recorded dripping, steady noise with a colour slider, harp tunes with tune/season/night controls; rain, brook, surf, crickets and noise start at zero), 6 events (ember snap, log settles, owl, bell, wind chimes, thunder). Everything is generated in the browser except the three recordings (`camp-samples/`, packed into `camp-samples.js` by `tools/build-camp-samples.py`; credits in `camp-samples/SOURCES.md`). Start/Stop button, Render panel.
- `engine.js`: `createMixer(cfg)`, shared by `hacker.html` and `camp.html`: the output graph, Start/Stop, the layer and event sliders, scheduling, and the chunked render. A page supplies its layers, events and hooks (`graph`, `decode`, `planClip`, `playClip`, `eventNote`, `render.start/wanders/finish`). Tests reach it through `mx` (`mx.ctx`, `mx.master`, `mx.layerNodes`, `mx.started`, `mx.playEvent`).
- `common.js`: shared by the two new pages: helpers, noise and buffer cache, `Wander`, `sineBuffer`, the WAV writer, `mountRender` (the panel, the file picker, the chunk loop, the loop seam, cancel) and `mountMixes` (saved mixes: `presets` in each page's `localStorage`, `{drone_mixer: 1, page, mixes}` export, each mix `{values, checks}`; it covers the sliders, selects and checkboxes a page lists, and refuses a file from another page).
- `harp-music.js`: made by `tools/build-harp-music.py` from the author's music source (`../../games/glory/src/ui/music.js`). The script fails if that code no longer matches. The source is not changed.
- `samples/`, `samples.js`, `tools/build-samples.py`: 25 CC0 or public-domain clips for the hacker page (sources in `samples/SOURCES.md`).
- `layout.css`: phone layout rules shared by the three mixer pages (labels above controls, selects that shrink, rows that wrap). Colours stay in each page.
- `to-phone.sh`: WAV to m4a or mp3.
- `tests/`: `run.sh` (number-station.html render seams from audio files), `hacker-smoke.mjs`, `camp-smoke.mjs`, `mixes-test.mjs`, `index-mixes.mjs`, `mobile-layout.mjs`, `render-page.mjs` (renders a WAV from hacker or camp, then `analyze.py` checks it).

## How the render of the new pages works

- A page gives `mountRender` a `prepare()` that plans the whole file and returns `renderChunk(aS, bS)`. Chunks are 120 s and start PRE seconds early (the lead-in is dropped). The first request is the seam: the sound just past the end of the file, blended into the start.
- Each looped noise buffer is made once per render (`makeBuffer` cache) and started at `tp mod length`, so it has no step at a chunk edge. The slow drift, the static's tuning and the wandering filters are `Wander` plans. The hum and the whine are computed from the file time (`sineBuffer`), so their phase continues.
- Events are planned once (time, clip, speed, pan, seed). Sounds generated in the browser take a seeded random generator, so a sound that falls in two chunks is the same in both.
- Camp music: the tunes ring on, so they cannot be cut into chunks. `HarpMusic.renderGroup` renders whole tunes (about 3 minutes) in their own offline context. `camp.html` holds only the groups near the current chunk in memory. Music starts after the seam length and stops (faded) before the last seam length, PRE and 2 s, so the loop wrap has no music to join.
- The music code keeps its state in module variables. `renderGroup` schedules in one step and restores the variables before it waits, so a live performance survives a render (tested).
- Live music: `HarpMusic.live` schedules 30 s ahead on a 500 ms timer (the source uses 2 s), and does not stop when the tab is hidden.
- Buttons: `Start sound` builds everything on the first click, then toggles `ctx.suspend()` / `ctx.resume()`. The event and drift timers check `started`.

## Tests

- `mobile-layout.mjs`: no page is wider than the screen at 320, 375 and 414 px, with a very long option added to every dropdown (a phone's voice list has long names). Before `layout.css`, every mixer page was 516 px wide at 375 px, so the right side ran off the screen: the long dropdowns (the voice list and the render format), the fixed-width labels and the value readouts caused it. The first fix still let the dropdowns run off on the user's phone, which Chrome and WebKit emulation did not reproduce, so the dropdowns now have a flex width of zero (the row decides their width) and the body cannot scroll sideways.
- `mixes-test.mjs`, `index-mixes.mjs`: all three pages pass save, load, export, delete, import, wrong-page and junk files rejected, and persistence after a reload, with no console errors. Not tested: loading a mix while the sound is on (the sliders send their usual input event, so the sound should follow).

- `hacker-smoke.mjs`: 25 of 25 clips decode, start/stop/start/stop works with nothing built twice, no console errors.
- `camp-smoke.mjs`: all events play (peak 0.10), the music alone peaks at 0.06 at its default, silence when its level is 0, the toggle works, no console errors.
- A 35 minute camp render (everything on, events "busy") took 181 s (about 5 s a minute, so a 2 hour file takes about 10 minutes): 17 chunk edges with a worst step of 418 against a p99.9 step of 1748, wrap step 134. A 15 minute music-only render with the frost, winter and night (the longest tune) had no cut-off phrase. The crackle loop was 24 s and its loudest pop came back on that clock, so it is now 60 s with softer peaks.
- Renders (5 and 6 minutes, many events "busy"): chunk-edge steps 52 to 376 against a p99.9 step of about 1000 (hacker 76 to 83 against 552), wrap steps 38 to 82. Hacker also in 22.05 kHz mono and in stereo, camp in 22.05 kHz mono: no errors. Camp music alone: silent for the first 10 s and the last 15 s, present between.
- A render started while the live camp music plays does not disturb the live music.
- Not tested: Firefox and Safari, the Chrome save dialog (`showSaveFilePicker`; the tests use the download fallback), renders over 6 minutes, a phone, and above all listening.

## Notes on number-station.html

- Live mix: drift gain feeds a level gain (slider squared), then master and a limiter. Track sliders use a decibel curve (`levelGain`, 60 dB range).
- `humMix()` turns Grit and Throb into gains. `Looper` schedules overlapping track copies about 30 s ahead with equal-power fades. Saved mixes are `dm.presets` in `localStorage`. `renderRange` renders 120 s chunks with 12 s of lead-in, with the tracks and the hum mixed in JavaScript so that they continue across chunks.
- Checked by ear (user): the live mix, the voice at low volume, the hum and pitch slider, mono play, a rendered file and its seam, a 40 minute render on a phone.
- Not tested: the 22.05 kHz mono formats and a 6 hour mp3. The saved-mix buttons pass `tests/index-mixes.mjs`.

## Next steps

1. **Try the pages on GitHub Pages** (user, away from the Mac): the Stop button, saved mixes, one render, a locked phone screen, Safari.
2. **Listen and tune.** The user has approved crickets, the air conditioner, the brook and the fire (generated and recorded) on `camp.html`. Still to hear: thunder, wind chimes, the new drip. Listen to the hacker clips too, and drop the weak ones.
3. **Master mixer** (started; see "Master mixer" below for the steps).
4. **More generated sounds:** the user picks one or two from the list under "New sounds".
5. **Sleep timer** that fades the sound out, for all pages.

## Harp season "Random"

The season list has a fifth choice, Random: every tune is as likely as any other, never the same twice running, and the lullaby only when Night is ticked. It is a patch in `tools/build-harp-music.py` (step 5) to `chooseTune`; the Glory source is unchanged. Tested: 2000 draws each, all tunes even (about 250 to 310), no repeats.

## Guitar sounds (mixer only)

- The user's recording (about 1 minute of guitar) was read with pYIN pitch tracking. Its notes are A, B, C, D, E, F and G, with A as the tonic (lowest note, most played, the phrases end on it), so the mode is A Aeolian. The range is F2 to D4, and the guitar was about 12 cents flat (the sounds use A440). The recording is a riff of about 20 notes played three times, not a scale run.
- `tools/build-guitar-profile.py` writes `guitar-profile.js`: the share of each note, the notes in order, and the seconds between them.
- `e-guitar-scale` plays a phrase in four parts along A Aeolian, as Glory's tunes are built: a short motif (a rhythm and a contour of scale steps), the motif answered a step away, the contour turned upside down, and the motif again, ending on a long A3 over a quiet low A2. The notes are not weighted by the recording any more. `e-guitar-riff` picks each next note from what followed the same two notes in the recording (a quarter of the time, the same one note), at the recorded pace. Each plays one phrase of up to 9 seconds, from a Karplus-Strong string, so the render lead-in of 14 seconds covers it.
- Tested: a 3 minute solo render of each (no errors; pitch tracking finds only A Aeolian notes, within 2 cents of equal temperament; level about the same as the wind chimes and bell), `mixer-smoke.mjs`, `mixes-test.mjs` and `mobile-layout.mjs` pass with 22 events. Not tested: listening.

## Master mixer (built; the number station's voice is not in it)

The idea: one page with every generated sound, grouped by type or theme, and every setting of each sound (volume, drift, muffle, how often, and the like). The three pages then become starting mixes of that page. The user confirmed the goal: after the sound checks, anyone can freely combine sounds from any group (Morse with frogs, for instance).

Groups, as a first guess:

- **Air and water:** wind, leaves, rain, a brook, surf, steady noise, dripping, thunder.
- **Night:** crickets, the owl, wind chimes, frogs and loons (when added).
- **Room and machine:** air conditioner (mixer only), room tone, static.
- **Fire:** fire rumble, fire crackle, ember snap, a log settles.
- **Hums and tones:** mains hum and fan, the low hum with grit and throb, CRT whine.
- **Signals and voice:** buzzer, number voice, Morse beeps, the interval tune, dial tones, a radio sweep.
- **Music:** the harp tunes.
- **Now and then:** the bell, and the recorded clips (modem, floppy, printer, and the others).

What it needs:

- **A sound library.** Each sound becomes an entry with a name, a group, its settings and a `build(env)` function, as the layer lists in `hacker.html` and `camp.html` already are. The pages then list which entries they use and at what level. Moving the code into one file (`sounds.js`) is the main work, and each page's render keeps working through the same `env` object.
- **One file format** for saved mixes that names its sounds, and still loads the files that exist now.
- **Decisions:** how the number voice fits (it uses the browser's speech and cannot be rendered); whether `number-station.html` moves to the shared render code first; whether a mix lists only the sounds it uses.

**Done in the meantime:** the number-station page moved to `number-station.html`, and `index.html` is now a landing page that links the three pages (and can link the master mixer later). The saved settings use the prefix `dm.` and are not affected.

## New sounds

**Done on the camp page** (generated in the browser, so they render): a brook (noise that flutters, with small rising bubbles), surf (waves that build and fall, wrapping round the loop), crickets (four insects, each with its own pitch and speed), and steady noise (brown, pink or white, blended by a Colour slider). Each was scaled to about the loudness of the wind at the same slider (rms 290 to 430 alone at slider 40). After listening, the user finds surf and steady noise good, crickets acceptable if soft (the gain is now 0.9, down from 1.6), and the brook and dripping in need of recordings.

**Chosen next and done:** dripping (a layer: single drops at uneven intervals, each a short tone that rises in pitch, with two echoes; a 60 second loop) and distant thunder (a rare sound now and then: low noise that swells and falls in several rolls over 7 to 11 seconds and grows duller; peaks at about 5000 at volume 40, so that it rises above the fire). The render's lead-in is now 16 seconds, because thunder is the longest sound that comes now and then (11 s).

The fire crackle loop is now 120 seconds with a lower cap on the loudest pop. At 24 and then 60 seconds its loudest pop returned on that clock, which the render analysis showed as a step recurring at the loop length.

**Chosen after listening, and done:** an air conditioner (now only in the mixer, in `sounds-mixer.js`; a layer: fan rush and mains hum in a 120 second loop; it winds down, clicks off, stays off about 16 seconds, then starts again) and wind chimes (a sound now and then: three to six struck tubes from a pentatonic set). Loudness alone at slider 40: air conditioner rms 340 (wind 460), chimes peak 1700 before the gain change. A 5 minute busy render had chunk-edge steps of 107 and 140 and a wrap step of 4; the air conditioner alone had a wrap step of 23.

**Still to choose from** (the user picks one or two more; air conditioner and wind chimes are taken):

- **Water:** lapping waves, rain on a window.
- **Night:** frogs, a loon, a tent flap, pine-needle hush, snow hush.
- **Room and machine:** fluorescent light buzz, a CRT degauss thump, a ticking clock, a UPS beep, a dial tone, a fax screech, a power supply's coil whine, hard drive spin-up.
- **Radio:** a heterodyne whistle between stations, a teletype, a carrier tone that fades in and out, Morse at other speeds, reversed speech.
- **Calm tones for sleep:** a singing bowl, a slow sine pad, binaural beats (stereo only, so not in mono).
- **Music:** more scenes from the same source as music layers (the depths, a choir), with the camp tunes as they are. The music is not written by AI, so no new tunes.

## Candidates for real recordings (sampling)

Generated sounds are rendered easily and never repeat, but some sounds may be better as recordings (CC0 or public domain, cut and packed as the hacker clips are; see `tools/build-samples.py`).

- **Fire crackle:** the generated crackle is already pretty good (the user's verdict), so this is only a candidate, to compare against.
- **Owl, and other birds or animals:** the synthesized owl is simple.
- **Brook, dripping and a fire: done.** The generated brook and dripping did not work, so recordings replaced them (same layer ids, so saved mixes still load). The user chose Freesound clips 2, 3 and 6 from six candidates, then found clip 3's dripping too noisy (a dense wash: its quiet floor is only 7 dB under its peaks, so a noise gate could not help) and the cave drips (clip 4) replaced it (floor 40 to 60 dB under the peaks; gain 1.4, solo rms about 146, wrap step 11 against p99.9 339); the generated fire crackle stays, and the recorded fire is a second layer to compare. Each recording is a loop with its end blended into its start (3 s for the brook, 2 s for the others). Solo at slider 40: brook rms 451, drip 378, fire 444 (wind 463); wrap steps 131, 76 and 9 against p99.9 steps of 1100 to 1300.
- **Distant bell** and **wind chimes:** real metal has a richer decay.
- **Frogs and loons:** hard to generate well.
- **Rain on a window, and thunder.**

## Later

- A radio-style number voice made with the Mac `say` command, filtered by the page and so renderable.
- A myNoise-style band mixer that splits one track into about ten bands.
- A seeded random generator, so a render can be repeated.
