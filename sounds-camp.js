"use strict";
// The camp sounds: the layers that always play, the sounds that come now and then, and what the camp page needs for them
// (the recordings, the music, and the render hooks). Needs common.js, harp-music.js and camp-samples.js.
// createCampSounds(store, clips) returns (clips: the object to keep decoded clips in; a page that mixes more sounds shares one) {layers, events, clips, decode, render, setup(mx), mix}.
function createCampSounds(store, clips = {}) {

// A filter's cutoff that wanders slowly: the wind's tone changes as the gusts come and go.
const FREQ = {
  "c-wind": { init: 350, lo: 200, hi: 650, period: 9, tc: 5 },
  "c-leaves": { init: 2200, lo: 1400, hi: 3600, period: 7, tc: 4 },
  "c-rain": { init: 3000, lo: 2400, hi: 3800, period: 11, tc: 6 },
};
function wanderFreq(env, id, param) {
  const f = FREQ[id];
  if (env.render) { env.render.freq[id].apply(param, env.tp, env.len); return; }
  param.value = f.init;
  setInterval(() => param.setTargetAtTime(rand(f.lo, f.hi), env.c.currentTime, f.tc), f.period * 1000);
}
// A looped noise source, started where the file time says it should be.
function noiseSource(env, key, seconds, brown, shape) {
  const c = env.c;
  const buf = makeBuffer(c, key, seconds, (d) => { fillNoise(d, brown); if (shape) shape(d, c.sampleRate); });
  const s = c.createBufferSource(); s.buffer = buf; s.loop = true;
  s.start(0, loopOffset(env, seconds));
  return s;
}
function filter(c, type, hz, q) { const f = c.createBiquadFilter(); f.type = type; f.frequency.value = hz; if (q) f.Q.value = q; return f; }

// A fire's low roar is never steady: the noise swells and falls a few times a second.
function flutter(d, sr) {
  let a = 0, target = 0.5;
  for (let i = 0; i < d.length; i++) {
    if (i % Math.round(sr / 9) === 0) target = rand(0.25, 1);
    a += (target - a) * 0.0006 * (44100 / sr);
    d[i] *= 0.35 + a;
  }
}
// One crackle: a very short burst of noise, dulled by a one-pole filter of random strength, dying away fast.
function addPop(d, sr, t, amp, long) {
  const start = Math.floor(t * sr), n = Math.floor(rand(0.0008, long ? 0.02 : 0.009) * sr), soft = rand(0.1, 0.92);
  let x = 0;
  for (let i = 0; i < n && start + i < d.length; i++) {
    x = soft * x + (1 - soft) * (Math.random() * 2 - 1);
    d[start + i] += amp * x * (1 - i / n) ** 2;
  }
}
// Fire crackle: pops of all sizes (most are small), now and then in a quick run of several.
function crackle(d, sr) {
  const len = d.length / sr;
  for (let t = rand(0.02, 0.2); t < len - 0.05; t += -Math.log(1 - Math.random()) * 0.22) {
    const run = Math.random() < 0.2 ? 2 + Math.floor(Math.random() * 5) : 1;
    for (let k = 0; k < run; k++) addPop(d, sr, t + k * rand(0.004, 0.035), (0.1 + 0.9 * Math.random() ** 4) * 0.9, Math.random() < 0.1);
  }
}

// Surf: waves that build over a few seconds and fall away more slowly. The noise grows louder and brighter as
// a wave builds. The waves wrap round the end of the buffer, so the loop has no gap.
function surf(d, sr) {
  const n = d.length, env = new Float32Array(n);
  for (let t = rand(1, 4); t < n / sr; t += rand(8, 14)) {
    const rise = rand(3, 5), fall = rand(5, 8), peak = rand(0.5, 1);
    for (let i = Math.floor(t * sr); i < (t + rise + fall) * sr; i++) {
      const x = i / sr - t, e = peak * (x < rise ? Math.sin(HALF_PI * x / rise) ** 2 : Math.exp(-3 * (x - rise) / fall));
      env[i % n] = Math.max(env[i % n], e);
    }
  }
  let y = 0;
  for (let i = 0; i < n; i++) {
    y += (0.02 + 0.45 * env[i]) * (d[i] - y);
    d[i] = y * (0.15 + 1.6 * env[i]) * 4;
  }
}
// Crickets: four insects, each with its own pitch and speed. A chirp is a short run of pulses of a high tone.
function crickets(d, sr) {
  const len = d.length / sr;
  for (let v = 0; v < 4; v++) {
    const f = rand(4300, 5300), rate = rand(30, 42), pulses = 3 + Math.floor(Math.random() * 3), every = rand(0.45, 0.9), amp = rand(0.5, 1) * 0.35;
    for (let t = rand(0, every); t < len - 0.3; t += every * rand(0.85, 1.2)) {
      if (Math.random() < 0.03) t += rand(2, 6);   // now and then one stops for a few seconds
      for (let k = 0; k < pulses; k++) {
        const s0 = Math.floor((t + k / rate) * sr), n = Math.floor(0.011 * sr);
        for (let i = 0; i < n && s0 + i < d.length; i++) d[s0 + i] += amp * Math.sin(2 * Math.PI * f * i / sr) * Math.sin(Math.PI * i / n) ** 2;
      }
    }
  }
}
// Recorded clips (CC0 from Freesound, see camp-samples/SOURCES.md): the brook, dripping and a campfire. Each is made into
// a loop by blending its end into its start (equal power over `fade` seconds), so the loop has no seam.
async function decodeInto(c, into) {
  for (const name of Object.keys(CAMP_SAMPLES)) {
    try {
      const bin = atob(CAMP_SAMPLES[name].split(",")[1]);
      into[name] = await c.decodeAudioData(Uint8Array.from(bin, (ch) => ch.charCodeAt(0)).buffer);
    } catch (e) { console.warn("could not decode", name, e); }
  }
}
function clipLoop(env, name, fade, gain) {
  const c = env.c, src = (env.render ? env.render.clips : clips)[name];
  const sr = src.sampleRate, N = src.length - Math.round(fade * sr), X = src.length - N;
  const s = c.createBufferSource(); s.loop = true;
  s.buffer = makeBuffer(c, "clip-" + name, N / sr, (d) => {
    const a = src.getChannelData(0);
    for (let i = 0; i < N; i++) d[i] = a[i];
    for (let i = 0; i < X; i++) { const th = (Math.PI / 2) * (i / X); d[i] = a[i] * Math.sin(th) + a[N + i] * Math.cos(th); }
  });
  s.start(0, loopOffset(env, N / sr));
  const g = c.createGain(); g.gain.value = gain; s.connect(g);
  return g;
}
// An air conditioner: a fan's low rush and a mains hum (60, 120 and 180 Hz fit the loop whole, so it wraps cleanly). Over
// the 120 seconds it winds down, stays off for a while, clicks and winds up again, which is its cycle.
function aircon(d, sr) {
  const n = d.length, down = 40, off = 48, up = 56, ramp = 5;
  const level = (t) => {
    if (t < down) return 1;
    if (t < down + ramp) return 1 - 0.98 * (t - down) / ramp;
    if (t < off + 0.4) return 0.02;
    if (t < up) return 0.02;
    if (t < up + ramp) return 0.02 + 0.98 * (t - up) / ramp;
    return 1;
  };
  for (let i = 0; i < n; i++) {
    const t = i / sr, e = level(t), w = 2 * Math.PI * t;
    const hum = 0.05 * Math.sin(w * 60) + 0.1 * Math.sin(w * 120) + 0.04 * Math.sin(w * 180 + 1);
    d[i] = (Math.random() * 2 - 1) * 0.5 * e + hum * e * e;
  }
  const thunk = (t0, amp) => {   // the relay and the compressor stopping or starting
    for (let i = 0; i < 0.25 * sr; i++) d[(Math.floor(t0 * sr) + i) % n] += amp * Math.sin(2 * Math.PI * 62 * i / sr) * Math.exp(-i / (0.05 * sr));
  };
  thunk(down + ramp, 0.5); thunk(off + 0.4, 0.7);
}
// Steady noise comes in three colours: brown is deep, pink is even, white is bright. The Colour slider blends them.
let noiseGains = null;
// (each colour is scaled so that all three are about as loud as the wind at the same slider)
const noiseWeights = (v) => [0.5 * Math.max(0, 1 - v / 50), 0.23 * Math.max(0, 1 - Math.abs(v - 50) / 50), 0.5 * Math.max(0, (v - 50) / 50)];
const colourText = (v) => (v < 20 ? "brown" : v < 40 ? "brown to pink" : v < 60 ? "pink" : v < 80 ? "pink to white" : "white");

const DRONE = [
  { id: "c-wind", name: "Gentle wind", group: "Air and water", init: 40, drift: 0.75,
    build(env, L) {
      const s = noiseSource(env, "wind", 10, true);
      const lp = filter(env.c, "lowpass", FREQ["c-wind"].init, 0.7);
      wanderFreq(env, "c-wind", lp.frequency);
      s.connect(lp); lp.connect(L.input);
    } },
  { id: "c-leaves", name: "Wind in the leaves", group: "Air and water", init: 30, drift: 0.85,
    build(env, L) {
      const s = noiseSource(env, "leaves", 8, false);
      const hp = filter(env.c, "highpass", 700), bp = filter(env.c, "bandpass", FREQ["c-leaves"].init, 0.6);
      wanderFreq(env, "c-leaves", bp.frequency);
      const g = env.c.createGain(); g.gain.value = 0.7;
      s.connect(hp); hp.connect(bp); bp.connect(g); g.connect(L.input);
    } },
  { id: "c-rumble", name: "Fire rumble", group: "Fire", init: 30, drift: 0.3,
    build(env, L) {
      const s = noiseSource(env, "rumble", 12, true, flutter);
      const lp = filter(env.c, "lowpass", 230, 0.5);
      const g = env.c.createGain(); g.gain.value = 0.9;
      s.connect(lp); lp.connect(g); g.connect(L.input);
    } },
  { id: "c-crackle", name: "Fire crackle", group: "Fire", init: 55, drift: 0.4,
    build(env, L) {
      const c = env.c, len = 120;   // a long loop, so that the loudest pop does not come back on a clock
      const s = c.createBufferSource(); s.buffer = makeBuffer(c, "crackle", len, (d) => crackle(d, c.sampleRate)); s.loop = true;
      s.start(0, loopOffset(env, len));
      const hp = filter(c, "highpass", 500);
      s.connect(hp); hp.connect(L.input);
    } },
  { id: "c-rain", name: "Soft rain", group: "Air and water", init: 0, drift: 0.4,
    build(env, L) {
      const s = noiseSource(env, "rain", 8, false);
      const hp = filter(env.c, "highpass", 600), bp = filter(env.c, "bandpass", FREQ["c-rain"].init, 0.3);
      wanderFreq(env, "c-rain", bp.frequency);
      s.connect(hp); hp.connect(bp); bp.connect(L.input);
    } },
  { id: "c-brook", name: "Brook (recording)", group: "Air and water", init: 0, drift: 0.25,
    build(env, L) { clipLoop(env, "brook", 3, 2.3).connect(L.input); } },
  { id: "c-surf", name: "Surf", group: "Air and water", init: 0, drift: 0.3,
    build(env, L) {
      const s = noiseSource(env, "surf", 64, false, surf);
      const lp = filter(env.c, "lowpass", 5000), g = env.c.createGain(); g.gain.value = 0.13;
      s.connect(lp); lp.connect(g); g.connect(L.input);
    } },
  { id: "c-crickets", name: "Crickets", group: "Night", init: 0, drift: 0.5,
    build(env, L) {
      const c = env.c, len = 60;
      const s = c.createBufferSource(); s.buffer = makeBuffer(c, "crickets", len, (d) => crickets(d, c.sampleRate)); s.loop = true;
      s.start(0, loopOffset(env, len));
      const hp = filter(c, "highpass", 2500), g = c.createGain(); g.gain.value = 0.9;
      s.connect(hp); hp.connect(g); g.connect(L.input);
    } },
  { id: "c-noise", name: "Steady noise", group: "Air and water", init: 0, drift: 0,
    extra: `<div class="row"><label for="c-noise-colour">Colour</label><input type="range" id="c-noise-colour" min="0" max="100" value="50"><output id="c-noise-colour-o"></output></div>
      <p class="note" style="margin:6px 0 0">Brown noise is deep, like a distant waterfall. Pink noise is even, like steady rain. White noise is bright, like a hiss.</p>`,
    build(env, L) {
      const c = env.c, w = noiseWeights(Number($("c-noise-colour").value));
      const white = (d) => { for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * 0.35; };
      const gains = [["n-brown", true, null], ["n-pink", false, null], ["n-white", false, white]].map(([key, brown, shape], i) => {
        const s = noiseSource(env, key, 10, brown, shape), g = c.createGain();
        g.gain.value = w[i]; s.connect(g); g.connect(L.input);
        return g;
      });
      if (!env.render) noiseGains = gains;
    } },
  { id: "c-drip", name: "Dripping (recording)", group: "Air and water", init: 0, drift: 0.3,
    build(env, L) { clipLoop(env, "drip", 2, 1.4).connect(L.input); } },
  { id: "c-firerec", name: "Fire (recording)", group: "Fire", init: 0, drift: 0.3,
    build(env, L) { clipLoop(env, "fire", 2, 1.8).connect(L.input); } },
  { id: "c-ac", name: "Air conditioner", group: "Room and machine", init: 0, drift: 0.2,
    build(env, L) {
      const c = env.c, len = 120;
      const s = c.createBufferSource(); s.buffer = makeBuffer(c, "aircon", len, (d) => aircon(d, c.sampleRate)); s.loop = true;
      s.start(0, loopOffset(env, len));
      const lp = filter(c, "lowpass", 900), hp = filter(c, "highpass", 50), g = c.createGain(); g.gain.value = 1.3;
      s.connect(lp); lp.connect(hp); hp.connect(g); g.connect(L.input);
    } },
  { id: "c-music", name: "Harp tunes", group: "Music", init: 55, drift: 0,
    extra: `<div class="row"><label for="m-tune">Tune</label><select id="m-tune" style="flex:1"></select></div>
      <div class="row"><label for="m-season">Season</label><select id="m-season" style="flex:1"><option value="spring">Spring</option><option value="summer">Summer</option><option value="autumn">Autumn</option><option value="winter">Winter</option></select></div>
      <div class="row"><label for="m-night">Time</label><label style="min-width:0; color:var(--text)"><input type="checkbox" id="m-night"> Night (the lullaby plays most often)</label></div>
      <p class="note" style="margin:6px 0 0">With "Mixed", the page picks a tune by the season and the time, and never the same tune twice running. A change starts with the next tune.</p>`,
    build(env, L) {
      if (env.render) { // the music was rendered in whole phrases beforehand: see prepareRender
        const m = env.music;
        if (!m) return;
        const b = env.c.createBuffer(2, env.n, env.c.sampleRate);
        b.copyToChannel(m.left, 0); b.copyToChannel(m.right, 1);
        const s = env.c.createBufferSource(); s.buffer = b; s.connect(L.input); s.start();
        return;
      }
      HarpMusic.live.start(env.c, L.input, musicOptions());
    } },
];
const musicOptions = () => ({ tune: $("m-tune").value || null, season: $("m-season").value, night: $("m-night").checked });

// ---------- things that happen now and then ----------
// A sound generated in the browser takes the time it starts and a random generator, so that a render, which may build
// the same sound in two chunks, makes it the same way both times.
function pop(c, dest, t, amp, rnd, ms) { // a short, dull burst of noise
  const n = Math.max(8, Math.round(c.sampleRate * ms / 1000)), b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0);
  const soft = 0.1 + rnd() * 0.8; let x = 0;
  for (let i = 0; i < n; i++) { x = soft * x + (1 - soft) * (rnd() * 2 - 1); d[i] = x * (1 - i / n) ** 2; }
  const s = c.createBufferSource(); s.buffer = b;
  const g = c.createGain(); g.gain.value = amp;
  s.connect(g); g.connect(dest); s.start(t);
}
function thud(c, dest, t, amp) { // a log settling: a low knock
  const o = c.createOscillator(); o.type = "sine";
  o.frequency.setValueAtTime(95, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.18);
  const g = c.createGain(); g.gain.setValueAtTime(amp, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
  o.connect(g); g.connect(dest); o.start(t); o.stop(t + 0.35);
}
function emberSnap(c, dest, t0, rnd) { // one loud pop, and a few small ones after it
  const t = t0 + 0.05;
  pop(c, dest, t, 2.2, rnd, 14);
  for (let k = 0, n = 1 + Math.floor(rnd() * 4); k < n; k++) pop(c, dest, t + 0.05 + rnd() * 0.5, 0.5 + rnd() * 0.8, rnd, 6 + rnd() * 6);
}
function logSettles(c, dest, t0, rnd) { // a knock, then a shower of small crackles
  const t = t0 + 0.05;
  thud(c, dest, t, 0.9);
  pop(c, dest, t, 1.4, rnd, 25);
  for (let k = 0, n = 8 + Math.floor(rnd() * 8); k < n; k++) pop(c, dest, t + 0.08 + rnd() * 0.9, 0.3 + rnd() * 1.0, rnd, 4 + rnd() * 9);
}
function owl(c, dest, t0, rnd) { // "hoo, hoo-hoo, hooo", far off
  const f0 = 330 + rnd() * 70, lp = filter(c, "lowpass", 900);
  lp.connect(dest);
  let t = t0 + 0.05;
  [[0.5, 0.0], [0.28, 0.1], [0.28, 0.12], [0.8, 0.3]].forEach(([len, gap], i) => {
    t += gap + (i === 3 ? 0.15 : 0);
    const o = c.createOscillator(); o.type = "sine";
    o.frequency.setValueAtTime(f0 * 1.04, t); o.frequency.exponentialRampToValueAtTime(f0 * 0.92, t + len);
    const o2 = c.createOscillator(); o2.type = "sine"; o2.frequency.setValueAtTime(f0 * 2.08, t); o2.frequency.exponentialRampToValueAtTime(f0 * 1.84, t + len);
    const g2 = c.createGain(); g2.gain.value = 0.25; o2.connect(g2);
    const e = c.createGain();
    e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(0.3, t + 0.09);
    e.gain.setValueAtTime(0.3, t + len * 0.55); e.gain.linearRampToValueAtTime(0, t + len);
    o.connect(e); g2.connect(e); e.connect(lp);
    o.start(t); o.stop(t + len + 0.02); o2.start(t); o2.stop(t + len + 0.02);
    t += len;
  });
}
function bell(c, dest, t0, rnd) { // one soft, distant bell
  const f = 420 + rnd() * 160, lp = filter(c, "lowpass", 1500);
  lp.connect(dest);
  const t = t0 + 0.05;
  [[1, 0.5, 6], [2.0, 0.22, 4], [2.76, 0.2, 3], [4.07, 0.08, 2]].forEach(([r, a, dec]) => {
    const o = c.createOscillator(); o.type = "sine"; o.frequency.value = f * r;
    const e = c.createGain(); e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(a, t + 0.006);
    e.gain.exponentialRampToValueAtTime(0.0005, t + dec);
    o.connect(e); e.connect(lp); o.start(t); o.stop(t + dec + 0.05);
  });
}

function brownNoise(c, seconds, rnd) {
  const b = c.createBuffer(1, Math.round(c.sampleRate * seconds), c.sampleRate);
  fillNoise(b.getChannelData(0), true, rnd);
  return b;
}
// Distant thunder: low noise that swells and falls in several rolls over seven to eleven seconds, and grows duller as it goes.
function thunder(c, dest, t0, rnd) {
  const dur = 7 + rnd() * 4, t = t0 + 0.05;
  const s = c.createBufferSource(); s.buffer = brownNoise(c, dur + 0.5, rnd);
  const lp = filter(c, "lowpass", 420, 0.7);
  lp.frequency.setValueAtTime(420, t); lp.frequency.exponentialRampToValueAtTime(70, t + dur);
  const e = c.createGain();
  e.gain.setValueAtTime(0, t);
  e.gain.linearRampToValueAtTime(0.5 + rnd() * 0.4, t + 0.5 + rnd() * 0.8);   // the first, loudest roll
  const rolls = 3 + Math.floor(rnd() * 4);
  for (let k = 1; k <= rolls; k++) {
    const at = t + (k / (rolls + 1)) * dur * (0.8 + rnd() * 0.2);
    e.gain.linearRampToValueAtTime((0.1 + rnd() * 0.5) * (1 - k / (rolls + 2)), at);
  }
  e.gain.linearRampToValueAtTime(0, t + dur);
  const boost = c.createGain(); boost.gain.value = 4.5;   // low noise is quiet to the ear and to the meter; this lifts it above the fire
  s.connect(lp); lp.connect(e); e.connect(boost); boost.connect(dest); s.start(t); s.stop(t + dur + 0.1);
}

// Wind chimes: three to six metal tubes struck one after another by a breeze, from a pentatonic set. A tube rings with
// partials at 1, 2.76 and 5.4 times its pitch.
function chimes(c, dest, t0, rnd) {
  const scale = [784, 880, 1047, 1175, 1319, 1568, 1760], hits = 3 + Math.floor(rnd() * 4);
  const lp = filter(c, "lowpass", 5500); lp.connect(dest);
  let t = t0 + 0.05;
  for (let k = 0; k < hits; k++) {
    const f = scale[Math.floor(rnd() * scale.length)], amp = 0.25 + rnd() * 0.4, dec = 2.5 + rnd() * 2.5;
    [[1, 1, 1], [2.76, 0.35, 0.5], [5.4, 0.12, 0.25]].forEach(([r, a, dm]) => {
      const o = c.createOscillator(); o.type = "sine"; o.frequency.value = f * r;
      const e = c.createGain(); e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(amp * a, t + 0.003);
      e.gain.exponentialRampToValueAtTime(0.0003, t + dec * dm);
      o.connect(e); e.connect(lp); o.start(t); o.stop(t + dec * dm + 0.05);
    });
    t += 0.15 + rnd() * rnd() * 1.6;
  }
}

const EVENTS = [
  { id: "e-snap", name: "Ember snap", group: "Fire", init: 45, often: 45, synth: emberSnap },
  { id: "e-log", name: "A log settles", group: "Fire", init: 50, often: 20, synth: logSettles },
  { id: "e-owl", name: "Owl, far off", group: "Night", init: 40, often: 12, synth: owl },
  { id: "e-bell", name: "Distant bell", group: "Night", init: 35, often: 8, synth: bell },
  { id: "e-chimes", name: "Wind chimes", group: "Night", init: 35, often: 10, synth: chimes },
  { id: "e-thunder", name: "Distant thunder", group: "Air and water", init: 40, often: 6, synth: thunder },
];

const PRE = 16;   // seconds of lead-in for each render chunk; longer than any sound that comes now and then (the longest, thunder, takes 11)
  const render = {
    wanders(R, tEnd) {
      R.freq = {};
      for (const id in FREQ) { const f = FREQ[id]; R.freq[id] = new Wander(f.init, f.period, f.tc, () => rand(f.lo, f.hi), tEnd); }
    },
    // The music cannot be cut into chunks, because a tune's notes ring on. It is rendered in groups of whole
    // tunes, each in its own offline context. Only the groups near the chunk being made are kept in memory.
    // The music is silent for the first and last seconds, so that the file loops without a seam.
    async finish(R, { minutes, sr, seam, msg, total }) {
      const mopts = musicOptions(), mStart = seam + 2, mLimit = total - seam - PRE - 2;
      const musicOn = R.levels["c-music"] > 0 && mLimit - mStart > 40;
      let groups = [], musicEnd = mStart, musicDone = !musicOn, lastTune = null;
      const ensureMusic = async (upTo) => {
        while (!musicDone && musicEnd < Math.min(upTo, mLimit)) {
          const seconds = Math.min(180, mLimit - musicEnd - 20);
          if (seconds <= 0) { musicDone = true; break; }
          msg(`Making the music (${Math.round(musicEnd / 60)} of ${minutes} minutes) …`);
          const g = await HarpMusic.renderGroup(sr, seconds, { ...mopts, lastTune });
          lastTune = g.lastTune;
          const s0 = Math.round(musicEnd * sr);
          for (let i = 0; i < g.left.length; i++) { // the last tune that fits is faded out at the limit
            const f = Math.min(1, Math.max(0, (mLimit - (s0 + i) / sr) / 4));
            if (f < 1) { g.left[i] *= f; g.right[i] *= f; }
          }
          groups.push({ s0, left: g.left, right: g.right });
          musicEnd += g.contentEnd;
        }
      };
      const musicSlice = async (tpS, n) => {
        if (!musicOn || tpS / sr >= mLimit) return null;
        await ensureMusic((tpS + n) / sr);
        groups = groups.filter((g) => g.s0 + g.left.length > tpS);
        const out = { left: new Float32Array(n), right: new Float32Array(n) };
        let any = false;
        for (const g of groups) {
          const from = Math.max(0, g.s0 - tpS), to = Math.min(n, g.s0 + g.left.length - tpS);
          for (let i = from; i < to; i++) { out.left[i] += g.left[i + tpS - g.s0]; out.right[i] += g.right[i + tpS - g.s0]; any = true; }
        }
        return any ? out : null;
      };
      return { pre: PRE, chunk: async (tpS, n) => ({ music: await musicSlice(tpS, n) }), dispose() { groups = []; } };
    },
  };
  // Binds the controls that are the camp's own (the music settings and the noise colour). Call it after createMixer.
  function setup(mx) {
  // The tune list, and the music settings, which take effect at once while the sound is on.
  $("m-tune").innerHTML = `<option value="">Mixed (by season and time)</option>` + HarpMusic.tunes.map((n) => `<option value="${n}">${n}</option>`).join("");
  $("m-tune").value = store.get("m-tune", ""); if ($("m-tune").value !== store.get("m-tune", "")) $("m-tune").value = "";
  $("m-season").value = store.get("m-season", "autumn");
  $("m-night").checked = store.get("m-night", "1") === "1";
  ["m-tune", "m-season", "m-night"].forEach((id) => $(id).addEventListener("change", () => {
    store.set(id, id === "m-night" ? ($(id).checked ? "1" : "0") : $(id).value);
    if (mx.started) HarpMusic.live.set(musicOptions());
  }));

  mx.bindSlider("c-noise-colour", (v) => {
    if (noiseGains) noiseWeights(v).forEach((w, i) => noiseGains[i].gain.setTargetAtTime(w, mx.ctx.currentTime, 0.1));
  }, colourText);
  }
  const mix = { sliders: ["c-noise-colour"], selects: ["m-tune", "m-season"], checks: ["m-night"] };
  return { layers: DRONE, events: EVENTS, clips, decode: decodeInto, render, setup, mix };
}
