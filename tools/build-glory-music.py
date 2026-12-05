#!/usr/bin/env python3
"""Turn Glory's music (glory/src/ui/music.js) into glory-music.js, a plain script that camp.html loads.

Glory's file is an ES module that plays through its own audio context and stops when the tab is hidden.
This script copies it, makes a few exact text changes, and adds a small interface at the end:

  GloryMusic.tunes                        the names of the camp tunes
  GloryMusic.live.start(ctx, dest, opts)  play forever into dest (a node of the page); opts: {tune, season, night}
  GloryMusic.live.set(opts)               change the tune, the season or the time of day (from the next phrase)
  GloryMusic.live.stop()
  GloryMusic.renderGroup(sr, seconds, opts)
        Promise of {left, right, contentEnd}: whole phrases, from time 0 until about `seconds`, rendered offline.

Glory itself is not changed. usage: python3 tools/build-glory-music.py [path to glory's music.js]
Run it again after the tunes change in Glory, then commit glory-music.js (GitHub Pages cannot reach the glory folder).
"""
import subprocess, sys
from pathlib import Path

here = Path(__file__).resolve().parent.parent
src = Path(sys.argv[1]) if len(sys.argv) > 1 else here.parent / "glory" / "src" / "ui" / "music.js"
text = src.read_text()


def replace_once(old, new, what):
    global text
    if text.count(old) != 1:
        sys.exit(f"Glory's music.js no longer matches what this script expects ({what}): {old[:60]!r}")
    text = text.replace(old, new)


# 1. Keep Glory's own settings (a different place in the browser's storage) out of the way.
replace_once("const PREF_KEY = 'glory-music';", "const PREF_KEY = 'drone-mixer-glory-music';", "storage key")

# 2. The page's own node takes the sound, not the speakers.
replace_once("function setUp(c) {\n  ctx = c;", "function setUp(c, dest) {\n  ctx = c;", "setUp")
replace_once("master.connect(limit).connect(ctx.destination);", "master.connect(limit).connect(dest || ctx.destination);", "output")

# 3. Glory starts its music on a tap and stops it when the tab is hidden. The mixer does neither.
a = text.index("// Browsers start sound only from a tap")
b = text.index("// For checking the levels without a speaker")
text = text[:a] + text[b:]

# 4. Take out the exports (the file becomes a plain script).
for old, new in [("export const ", "const "), ("export function ", "function "), ("export async function ", "async function ")]:
    text = text.replace(old, new)
if "export " in text.replace("// ", "//"):
    for line in text.splitlines():
        if line.startswith("export "):
            sys.exit("an export is left: " + line)

for needed in ["function playTune(", "const SCENES =", "function newBus()", "let onlyTune", "const TUNE_NAMES"]:
    if needed not in text:
        sys.exit(f"missing in Glory's music.js: {needed}")

commit = subprocess.run(["git", "-C", str(src.parent), "rev-parse", "--short", "HEAD"], capture_output=True, text=True).stdout.strip() or "unknown"

added = r"""
// ---- added by tools/build-glory-music.py: the interface the mixer uses ----
// Glory's code keeps its state in a few variables, so only one thing may use it at a time. A render
// schedules its notes in one step and puts the variables back before it waits, so a live performance
// is never disturbed.
const MASTER_LEVEL = 1.6 * 0.6 ** 2;   // what Glory's own renderScene uses
const LIVE_LOOKAHEAD = 30;             // seconds of music scheduled ahead (Glory uses 2), for a tab in the background
let liveTimer = null, liveOpts = {}, liveAt = 0;

function takeOptions(o) {
  if (o.season !== undefined) season = o.season;
  if (o.night !== undefined) night = !!o.night;
  if (o.tune !== undefined) onlyTune = o.tune ? tune(o.tune) : null;
}
function snapshot() { return { ctx, master, dry, wet, bus, unease, step, nextPicks, onlyTune, season, night, lastTune }; }
function restore(s) { ({ ctx, master, dry, wet, bus, unease, step, nextPicks, onlyTune, season, night, lastTune } = s); }

function liveTick() {
  if (!ctx || ctx.state === 'closed') return;
  takeOptions(liveOpts);
  while (liveAt < ctx.currentTime + LIVE_LOOKAHEAD) liveAt = playTune(liveAt);
}
const live = {
  start(c, dest, opts = {}) {
    live.stop();
    setUp(c, dest);
    master.gain.value = MASTER_LEVEL;
    unease = 0; bus = null; newBus(); step = 0; nextPicks = null; lastTune = null;
    liveOpts = { season: 'spring', night: false, tune: null, ...opts };
    liveAt = c.currentTime + 0.4;
    liveTick();
    liveTimer = setInterval(liveTick, 500);
  },
  set(opts) { liveOpts = { ...liveOpts, ...opts }; },
  stop() { clearInterval(liveTimer); liveTimer = null; },
};

// The longest a phrase can take from its start until its last note has died away: the most beats of any tune at its
// slowest pace (and the night's slowdown), then the rest of up to 9 s, the last bass note (3.5 s) and the hall (3.2 s).
const PHRASE_MAX = Math.ceil(Math.max(...TUNES.map((t) => t.bars.flat().reduce((sum, [, b]) => sum + b, 0) * t.pace[1] * 1.15)) + 9 + 7 + 2);

// Whole phrases, one after another from time 0, for as long as one starts before `seconds` has passed.
// Returns the sound, with its reverb's tail, and the time the last phrase ended.
function renderGroup(sr, seconds, opts = {}) {
  const saved = snapshot();
  const off = new OfflineAudioContext(2, Math.round(sr * (seconds + PHRASE_MAX)), sr);
  setUp(off);
  master.gain.value = MASTER_LEVEL;
  unease = 0; bus = null; newBus(); step = 0; nextPicks = null; lastTune = opts.lastTune || null;
  takeOptions({ season: 'spring', night: false, tune: null, ...opts });
  let t = 0.1;
  while (t < seconds) t = playTune(t);
  const end = t, lastUsed = lastTune;
  restore(saved);
  return off.startRendering().then((buf) => {
    const n = Math.min(buf.length, Math.round(sr * (end + 7)));
    if (n < Math.round(sr * (end + 7))) console.warn('GloryMusic: a phrase ran past the end of its render buffer');
    return { left: buf.getChannelData(0).slice(0, n), right: buf.getChannelData(1).slice(0, n), contentEnd: end, lastTune: lastUsed };
  });
}

window.GloryMusic = { tunes: TUNE_NAMES, live, renderGroup };
"""

out = f"""// Glory's music (soft harp tunes, made by the game itself), as a plain script for camp.html.
// Made by tools/build-glory-music.py from glory/src/ui/music.js (glory commit {commit}). Do not edit this file;
// change Glory's music.js and run the script again. The tunes and the sound are Glory's, by the project's author.
(function () {{
'use strict';
{text}
{added}
}})();
"""
(here / "glory-music.js").write_text(out)
print(f"wrote glory-music.js from glory commit {commit}, {len(out)} bytes")
