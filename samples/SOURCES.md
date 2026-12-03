# Sample sources

Every clip is cut from a file on Wikimedia Commons or Freesound that is in the public domain or under CC0, so no
attribution is required (the Freesound users are named below anyway). Each clip is mono, 22.05 kHz, 48 kbit/s mp3, normalized to about -20 LUFS,
with a short fade at both ends.

| Clips | Commons file | Licence | Cut |
|---|---|---|---|
| modem-dialing, modem-answer, modem-handshake | Dial up modem noises.ogg (William Termini) | Public domain | 1.2 to 4.1 s, 6.3 to 9.4 s, 10 to 18 s |
| modem-screech | Dial up connection (short).oga (PDSounds) | CC0 | whole file, 9.5 s |
| minitel-chirp | Fake Minitel sound.ogg | CC0 | whole file |
| floppy-seek-1, -2, -3 | Floppy drive sounds.ogg | CC0 | 0 to 5 s, 8 to 13 s, 17 to 22 s |
| floppy-scratch | 5.25 inch Floppy Disk making scratching sounds while being read by drive.wav | CC0 | 6 to 12 s |
| printer-1, -2, -3 | Star-LC-10-printer-01.ogg (Priwo) | Public domain | 2 to 7 s, 14 to 19 s, 28 to 33 s |
| typewriter-ding | 406243 stubb typewriter-ding-near-mono.wav (_stubb) | CC0 | whole file |

## From Freesound (CC0)

Previews (128 kbit/s mp3) downloaded through the Freesound API. Clips with `keys`, `relay`, `hdd` and
`tvstatic` in the name are scaled to a -3 dB peak; the others are normalized to about -20 LUFS.

| Clips | Freesound sound (user) | Cut |
|---|---|---|
| keys-1, keys-2 | 432432 Cherry MX Brown Mechanical Keyboard Sound (NickTHH) | 2 to 8 s, 14 to 20 s |
| keys-3 | 677658 Fast Typying (zekybomb) | 0 to 4.5 s |
| relay-1 | 384701 Relay and loud click (bassmosphere) | whole file |
| relay-2 | 112844 rotary_swich_relay (xdrav) | whole file |
| radio-1 | 717474 Shortwave radio FX001 (knasterask1) | 0 to 10.5 s |
| radio-2 | 724709 AM Radio Tuning - Industrial SFX (9voltplasma) | 2 to 10 s |
| numbers-1 | 208627 number station (dcf77) | 0 to 8.3 s |
| numbers-2 | 420888 4625 kHz (FiftySimulated) | 0 to 12 s |
| hdd-1 | 155882 Conner CFS420a - 3600rpm - BB (Klerrp) | 2 to 8 s |
| hdd-2 | 155880 Conner Cougar - 4500rpm - BB (Klerrp) | 3 to 9 s |
| tvstatic | 881756 TV Static Burst (Qvantor) | 0 to 0.85 s |

The cuts were chosen from the file lengths and silences, not by ear. Delete the clips you dislike from
`samples/` and run `python3 tools/build-samples.py` to rebuild `samples.js`.
