# Drone Mixer

Drone Mixer is a single web page that makes calm background sound in the style of a shortwave number station. It generates static, a low hum, a buzzer, a voice reading numbers, a short tune, and Morse beeps, and you set the level of each one with a slider. It needs no server, no installation, and no network connection. If you like, you can also add up to three audio files of your own, which the page plays in a loop alongside the generated sounds. It works in the same spirit as myNoise.

Drone Mixer is now three pages, and `index.html` links them. This section and most of the others describe the number station, `number-station.html`. Two more pages in the same folder work the same way: `hacker.html` (a hacker room from the 80s and 90s) and `camp.html` (a campfire at night, with harp tunes). Their links are under **Use it**, and their sections are below.

Laura Zimmerman made this project with Claude Code.

## Use it

You can try the pages without downloading anything:

- All three, with links: https://lzimmerman.github.io/number-drone-mixer/
- Number station: https://lzimmerman.github.io/number-drone-mixer/number-station.html
- Hacker Den Mixer: https://lzimmerman.github.io/number-drone-mixer/hacker.html
- Campfire Mixer: https://lzimmerman.github.io/number-drone-mixer/camp.html

To run a page from your own computer, follow these steps. `index.html` is a small page that links the three. The steps below use `number-station.html`; the other two pages open the same way.

1. Open `number-station.html` in a browser. On a Mac, run `open number-station.html`. On Windows, run `start number-station.html`. On Linux, run `xdg-open number-station.html`. You can also double-click the file.
2. Click **Start sound**.
3. Raise the sliders of the sounds you want, and lower the others, until the mix sounds right. Only the static and the hum start at an audible volume.

The browser requires one click before it will play any sound, so the page is silent until you press **Start sound**.

## Sounds the page makes

These layers need no files. Each has a volume slider. The static, the hum, and the buzzer also drift slowly in level, so the mix changes over time.

| Layer | What you hear |
|---|---|
| Static | Filtered noise whose tuning wanders slowly |
| Low hum | Five soft sine tones, starting at 55 Hz by default and reaching 330 Hz. **Pitch** (30 to 220 Hz) moves them all together. **Grit** adds higher harmonics for a buzzier, reedier drone (0 is the soft hum). **Throb** makes the volume wobble about 28 times a second, up to a dip of 45 percent, for a growl |
| Buzzer | A low buzz of about one second every 2.4 seconds |
| Number voice | A voice reading groups of five digits, each series read twice |
| Interval tune | A short tune every one to three minutes |
| Morse beeps | A burst of short and long beeps every 20 to 70 seconds |

## Play in mono

The **Play in mono** box next to **Start sound** is on by default. It mixes both channels into one and sends that to both speakers or earbuds, so one ear hears the whole mix. Clear the box for stereo. The page remembers the choice.

## Example mix

The `examples` folder has **Static station**, a mix made only of sounds the page makes: static, a faint buzzer, a few Morse beeps, and a quiet voice reading numbers. It needs no audio files.

1. Press **Import** in the **Saved mixes** panel, and choose `examples/static-station.json`.
2. Choose **Static station** from the **Load a mix** list.
3. Press **Start sound**.

The mix asks for the voice "Grandpa (English (United Kingdom))", which is a Mac voice. On another system the page keeps whatever voice you have chosen. Pick a voice you like in the **Voice** panel.

## Hacker Den Mixer

`hacker.html` is a second page with an 80s and 90s hacker-room mood. Open it the same way as `number-station.html`.

- **The room** always plays: mains hum and fan (50 or 60 Hz), room tone, radio static, line crackle, and an optional 15.7 kHz CRT whine.
- **Now and then** sounds play at random times: modem, floppy drive, hard drive, dot-matrix printer, keyboard, relay clicks, shortwave radio, a number station, a Minitel chirp and typewriter bell, phone dialing, and a radio tuning sweep. The last two are generated in the browser. Each has a volume slider, a how-often slider, and a Play now button. The speaker tone slider muffles all of them.
- **The clips** are in `samples/`, cut from public-domain and CC0 files on Wikimedia Commons (see `samples/SOURCES.md`). `tools/build-samples.py` packs them into `samples.js`, which the page loads, so the page still works without a server. Run the script again after you add or delete a clip.
- **Stop and start:** the **Start sound** button turns into **Stop sound**. Stopping pauses everything, including clips that are playing, and the Play now buttons are disabled until you start again.
- **Render:** the **Render a sound file** panel at the end of the page writes the mix to a WAV file, as `number-station.html` does (see below). It plans every random event for the whole file, so a clip that crosses a two-minute chunk boundary is the same clip on both sides. The render drops the 15.7 kHz whine in the 22.05 kHz format, which cannot hold it.
- **Saved mixes:** a **Saved mixes** panel works as in `number-station.html` (see below). A mix covers every slider and the mains choice, and **Export all** writes `hacker-den-mixes.json`.
- **Tests:** `node tests/mobile-layout.mjs` checks that no page is wider than a phone screen at 320, 375 and 414 px. `node tests/index-mixes.mjs` and `node tests/mixes-test.mjs` check the saved mixes of the three pages (save, load, delete, export, import, a file from the wrong page, a reload). `node tests/hacker-smoke.mjs` loads the page in headless Chrome, plays every event once, stops and starts the sound, and reports errors. `node tests/render-page.mjs hacker.html OUT.wav 5 busy` renders a file for `tests/analyze.py` to check.

## Campfire Mixer

`camp.html` is a third page, with a quiet camp at night. Open it the same way as `number-station.html`. It uses `common.js`, `harp-music.js` and `camp-samples.js`, which must be in the same folder.

- **The camp** always plays: gentle wind, wind in the leaves, fire rumble, fire crackle, and the harp tunes. The page generates all of these in the browser.
- **Recordings:** the brook, the dripping and a second fire (Fire (recording)) are short CC0 recordings from Freesound, joined end to start so that they repeat without a break. The credits are in `camp-samples/SOURCES.md`. Everything else on the page is generated in the browser.
- **Off at first:** soft rain, a brook, surf, crickets, dripping, the recorded fire, and steady noise. Raise a slider to hear one. The **Colour** slider on steady noise blends three kinds of noise: brown is deep, like a distant waterfall; pink is even, like steady rain; white is bright, like a hiss. A render uses the colour you have set when you press Render.
- **Harp tunes:** these are generated in the browser with the Web Audio API and never recorded. The page picks a tune by the season and the time of day, never the same tune twice running, and each tune varies a little every time it plays, so the music does not repeat. The **Tune**, **Season** and **Night** controls take effect from the next tune. Choose one tune to hear it alone.
- **Now and then:** an ember snap, a log settling, an owl far off, a distant bell, and distant thunder (rare, with a long, low roll). Each has a volume slider, a how-often slider, and a Play now button.
- **Saved mixes:** the **Saved mixes** panel works as in `number-station.html` (see below). A mix covers every slider, the tune, the season and the night box, and **Export all** writes `campfire-mixes.json`.
- **Stop and render:** the Start button stops and starts the sound, and the **Render a sound file** panel writes a WAV file, as on the Hacker page. The music is rendered in groups of whole tunes, and it is silent for the first and last few seconds of a file, so that the file loops without a seam. A render takes about 5 seconds for each minute of the file, so a two-hour file takes about 10 minutes. Each render has its own performance of the tunes.
- **Updating the music:** `harp-music.js` is made from the author's music source by `python3 tools/build-harp-music.py`. The script stops with an error if the source no longer matches what it expects. Run it again after the tunes change, then commit the new file, because GitHub Pages cannot reach the source folder.
- **Tests:** `node tests/camp-smoke.mjs` starts the page, plays every event, checks that the music alone is audible, and stops and starts the sound. `node tests/render-page.mjs camp.html OUT.wav 6 busy` renders a file for `tests/analyze.py`.

## Master Mixer

`mixer.html` is a fourth page with every sound from `camp.html`, `hacker.html` and the number station in one list, in eight groups (air and water, fire, night, room and machine, radio, signals, computers, music). Every volume starts at zero, so you raise the sounds you want and can mix any of them: a fire, an owl and a modem together, for example. It has its own saved settings and mixes (`dx.`), its own export file (`master-mixer-mixes.json`) and a render panel.

- **Groups:** each group is a box that opens and closes (Open all and Close all are above the list). The group's volume slider is at the top of its box. It scales every sound in the group, the always-on layers and the sounds that come now and then. The groups run from the camp (fire, air and water, night, harp music) to the machines (computers, room and machine, radio, signals). A saved mix and a render include the group sliders.
- **Sleep timer:** choose a time from 15 minutes to 3 hours. The sound fades out over the last 30 seconds and then stops. The timer counts while the sound plays, so stopping the sound cancels it, and the next Start begins it again. A render does not use it, because a file has a fixed length.
- **Speaker tone:** the slider muffles the computer and radio sounds that come now and then.
- **Number station voice (recording):** four short clips of an English-speaking numbers station, cut from two CC0 Freesound recordings (credits in `mixer-samples/SOURCES.md`). It plays now and then, like the other recorded clips, and a render includes it.
- **Only in the mixer:** an air conditioner (a fan's rush and a mains hum that winds down, clicks off for a while, and starts again). It is in `sounds-mixer.js`, the file for sounds that are not on the other pages.
- **From the number station:** the low hum (with its pitch, grit and throb), the buzzer, the interval tune and the Morse beeps. The generated voice reading numbers is not in the mixer, because it uses the browser's speech, which cannot be saved to a file. It stays on `number-station.html`. The mixer has a recorded voice instead (see the next item).
- **Files:** it loads the same files as the pages it draws from, plus `engine.js`, `sounds-camp.js`, `sounds-hacker.js`, `sounds-station.js`, `sounds-mixer.js` and `mixer-samples.js` (made from `mixer-samples/` by `python3 tools/build-mixer-samples.py`).

## Saved settings

The page saves every slider position in the browser's local storage and restores it on the next visit. It cannot save your audio files, because a browser does not let a page reopen a file without your help. Choose the files again at each visit.

## Saved mixes

The **Saved mixes** panel stores named mixes.

- **Save:** type a name and press **Save**. The mix stores every slider, the drift checkboxes, the voice, and the names of your three files. A name that already exists is replaced.
- **Load:** choose a mix from the list. The sliders move at once. The page shows the file names under each track, and you choose those files again.
- **Delete:** choose a mix and press **Delete**.
- **Export all** writes every mix, plus the current settings, to `drone-mixer-mixes.json` in your Downloads folder. **Import** reads such a file and adds its mixes to the list. Use these two buttons to back up your mixes or to move them to another computer.

The page stores mixes in the browser's local storage, so clearing the site data erases them. Each page has its own list of mixes. An exported file names its page, and a page refuses a file from another page. Export them first if they matter to you.

## Render a sound file

The **Render a sound file** panel writes the current mix to a WAV file. It includes your tracks and the generated sounds, but not the voice, because the browser gives a page no way to capture speech.

1. Set the sliders until the mix sounds right.
2. Choose a length (1 to 180 minutes) and a format.
3. Press **Render to WAV**, and choose where to save the file.

A test render of 3 minutes took 4 seconds, so two hours should take about three minutes.

| Format | Size per minute | Size for 2 hours |
|---|---|---|
| Mono, 44.1 kHz (the default) | 5.3 MB | 635 MB |
| Mono, 22.05 kHz | 2.6 MB | 318 MB |
| Stereo, 44.1 kHz | 10.6 MB | 1.27 GB |

A mono render mixes a stereo track down to one channel, so both ears hear the whole mix.

- The page renders in chunks of two minutes and writes each chunk at once. In Chrome and Edge the file goes straight to disk. In other browsers the whole file builds in memory and then downloads, so the file should be under about 1 GB.
- The end of the file fades into its start over the crossfade time. A player that repeats the file makes no audible seam, and a long file needs no repeating at all.
- Every chunk starts 12 seconds early and drops that lead-in, so the filters, the drift, and the limiter continue across chunk boundaries without a click.
- Drift, the beeps, and the tune are random. Each render is different, and a render cannot be repeated exactly.
- Your audio files are read again at the render's sample rate. A track of 60 minutes needs about 1.3 GB of memory at 44.1 kHz in stereo, so long tracks and long renders together may run out of memory.

## Put it on your phone

A two-hour WAV is large. Convert it to a small file first with `to-phone.sh`, which is in the same folder as `number-station.html`. On a Mac it uses the built-in `afconvert` program. On Windows (in WSL or Git Bash) and on Linux it uses `ffmpeg`, so install that first:

```
./to-phone.sh drone-mix-120min.wav            # m4a (AAC), 96 kbps; afconvert on a Mac, ffmpeg elsewhere
./to-phone.sh drone-mix-120min.wav m4a 64     # smaller
./to-phone.sh drone-mix-120min.wav mp3 128    # mp3, needs ffmpeg
```

At 96 kbps, two hours come to about 83 MB. Copy the result to the phone with AirDrop (iPhone), a USB cable, or a cloud folder. For sleep, render the full length you need instead of relying on a player's repeat button, because some phone players pause briefly between repeats.

## Your own tracks (optional)

The page works without any audio file. To add your own sound, such as rain, a room, or a field recording, each of the three slots takes an mp3, wav, or ogg file and plays it in a loop, starting at a random point. A slot has three controls:

- **Volume** sets the loudness of the track. The slider is a decibel scale: each step changes the loudness by the same ratio, from silence at 0 to full volume at 100, with a range of 60 dB. Slider 80 is 12 dB below full volume, and slider 60 is 24 dB below.
- **Muffle** dulls the track, as if it came from another room.
- **Drift** lets the volume wander slowly, so the mix changes over time.

Files of different lengths move in and out of step. Three files of 3, 5, and 7 minutes take 105 minutes to line up again.

## Loop crossfade

Each track plays as overlapping copies. When a copy nears its end, the next copy fades in while the old one fades out. The **Loop crossfade** slider sets this time (0 to 20 seconds, 4 by default). Equal-power curves make the loudness the same through the overlap. At zero the track repeats with no fade, but still without a gap. A fade never takes more than a third of a file, so a short file gets a shorter fade.

This suits drones, rooms, and noise. It blends two unrelated moments, so it does not suit music with a beat or a melody.

## Known limits

- The browser plays speech without any filter, so the voice sounds clean instead of like a radio. Raise the static to blend it in. The voice is not part of a rendered file.
- The speech voices come from the operating system, so the list differs from one computer to the next.

## Other systems

- **Browsers:** the page was tested only in Chrome on a Mac. It uses standard Web Audio features, so Edge, Firefox, and Safari should work, but they are untested. Chrome and Edge write a rendered file straight to disk. Other browsers build it in memory first.
- **Windows and Linux:** open `number-station.html` as described above. Use `ffmpeg` instead of `afconvert` to make a small file for a phone. The command `ffmpeg -i drone-mix.wav -c:a aac -b:a 96k drone-mix.m4a` does what `to-phone.sh` does.
- **Voices:** the speech voices come from the operating system, so the list and the sound of each voice differ between Mac, Windows, Linux, and Android.
- **Tests:** the render tests in `tests/` need Node.js, Chrome, and Python with numpy. The `tests/README.md` file has the steps.
