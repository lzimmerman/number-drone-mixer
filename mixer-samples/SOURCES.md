# Mixer sample sources

Clips from Freesound, all under CC0 (no attribution is required; the users are named anyway). Previews
(128 kbit/s mp3) came through the Freesound API. Each clip was cut, given a short fade at both ends, normalized to about
-20 LUFS, and saved as a mono 32 kHz, 64 kbit/s mp3.

| Clips | Freesound sound (user) | Cut |
|---|---|---|
| voice-1, voice-2, voice-3 | 396296 E07 aka English Man (blackvomit) | 4 to 16 s, 44 to 56 s, 84 to 96 s |
| voice-count | 854651 E07 Number Station Counting to 9 (42D) | 0 to 8.5 s |

Rebuild `mixer-samples.js` after any change to the clips: `python3 tools/build-mixer-samples.py`.
