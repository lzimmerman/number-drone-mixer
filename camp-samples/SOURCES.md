# Camp sample sources

Three recordings from Freesound, all under CC0 (no attribution is required; the users are named anyway). Previews
(128 kbit/s mp3) came through the Freesound API. Each clip was cut, normalized to about -20 LUFS, and saved as a mono
32 kHz, 96 kbit/s mp3. `camp.html` blends the end of each clip into its start, so each plays as a seamless loop.

| Clip | Freesound sound (user) | Cut |
|---|---|---|
| brook | 231536 Creek 06 (loop) (VKProduktion) | whole file, 36 s |
| drip | 337618 Dripping ceiling in an old limekiln (borralbi) | 10 to 58 s |
| fire | 508110 fire ambience, flames, crackles, pops, burning (ahriik) | whole file, 27 s |

Rebuild `camp-samples.js` after any change to the clips: `python3 tools/build-camp-samples.py`.
