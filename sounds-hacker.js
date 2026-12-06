"use strict";
// The hacker-room sounds: the layers that always play, the sounds that come now and then (clips and generated),
// and what the page needs for them (the speaker tone, the clips, the hum, the render hooks). Needs common.js and samples.js.
// createHackerSounds(store, buffers) returns (buffers: the object to keep decoded clips in; a page that mixes more sounds shares one) {layers, events, clips, decode, graph, eventNote, planClip, playClip, render, setup(mx), mix}.
function createHackerSounds(store, buffers = {}) {
const SAMPLES = window.SAMPLES || {};

// The speaker tone slider: lowpass cutoff from 1.2 kHz (muffled) to 9 kHz (bright), on a log scale.
const toneHz = (v) => 1200 * Math.pow(9000 / 1200, v / 100);

// The output chain, the same for the live page and for a render: a limiter, the master volume, and a bus
// for the sounds that come now and then, which goes through one old-speaker filter.
function buildGraph(c, masterGain, R) {
  const tone = R ? R.tone : toneHz(Number($("tone").value));
  const limiter = c.createDynamicsCompressor();
  limiter.threshold.value = -12; limiter.ratio.value = 8; limiter.connect(c.destination);
  const m = c.createGain(); m.gain.value = masterGain; m.connect(limiter);
  const b = c.createGain(); b.connect(m);   // for the sounds that do not go through the old speaker
  const sb = c.createGain();
  const hp = c.createBiquadFilter(); hp.type = "highpass"; hp.frequency.value = 140;
  const lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = tone;
  sb.connect(hp); hp.connect(lp); lp.connect(m);
  return { limiter, master: m, bus: b, speakerBus: sb, toneLp: lp };
}

// ---------- the room: layers that always play ----------
const HUM_PARTS = [[1, 0.5], [2, 0.4], [3, 0.25], [5, 0.12], [7, 0.06]];
const humFreq = (hz, n) => hz * n * (1 + 0.0004 * n);
const DRONE = [
  { id: "d-hum", name: "Mains hum and fan", group: "Room and machine", init: 45, drift: 0.25,
    extra: `<div class="row"><label for="hum-hz">Mains</label><select id="hum-hz" style="flex:1"><option value="60">60 Hz (North America)</option><option value="50">50 Hz (Europe)</option></select></div>`,
    build(env, L) {
      const c = env.c;
      if (env.render) { // computed from the file time, so the hum has no step where two chunks join
        const s = c.createBufferSource();
        s.buffer = sineBuffer(c, HUM_PARTS.map(([n, a]) => [humFreq(env.render.humHz, n), a * 0.6]), env.tp, env.n);
        s.connect(L.input); s.start();
      } else {
        const hz = () => Number($("hum-hz").value);
        const oscs = HUM_PARTS.map(([n, a]) => {
          const o = c.createOscillator(); o.type = "sine"; o.frequency.value = humFreq(hz(), n);
          const g = c.createGain(); g.gain.value = a * 0.6; o.connect(g); g.connect(L.input); o.start();
          return { o, n };
        });
        const set = () => { store.set("hum-hz", $("hum-hz").value); oscs.forEach(({ o, n }) => o.frequency.setTargetAtTime(humFreq(hz(), n), c.currentTime, 0.1)); };
        $("hum-hz").addEventListener("change", set); set();
      }
      // fan: low-passed noise
      const fan = c.createBufferSource(); fan.buffer = noiseBuffer(c, "fan", 6, true); fan.loop = true;
      const lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 260;
      const fg = c.createGain(); fg.gain.value = 0.35;
      fan.connect(lp); lp.connect(fg); fg.connect(L.input); fan.start(0, loopOffset(env, 6));
    } },
  { id: "d-room", name: "Room tone", group: "Room and machine", init: 30, drift: 0.4,
    build(env, L) {
      const c = env.c;
      const s = c.createBufferSource(); s.buffer = noiseBuffer(c, "room", 8, true); s.loop = true;
      const lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 500;
      s.connect(lp); lp.connect(L.input); s.start(0, loopOffset(env, 8));
    } },
  { id: "d-static", name: "Radio static", group: "Radio", init: 25, drift: 0.7,
    build(env, L) {
      const c = env.c;
      const s = c.createBufferSource(); s.buffer = noiseBuffer(c, "static", 6, false); s.loop = true;
      const bp = c.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = 1800; bp.Q.value = 0.5;
      const hp = c.createBiquadFilter(); hp.type = "highpass"; hp.frequency.value = 200;
      s.connect(bp); bp.connect(hp); hp.connect(L.input); s.start(0, loopOffset(env, 6));
      if (env.render) env.render.bpWander.apply(bp.frequency, env.tp, env.len);
      else setInterval(() => bp.frequency.setTargetAtTime(rand(900, 3200), c.currentTime, 4), 7000); // the tuning wanders
    } },
  { id: "d-crackle", name: "Line crackle and pops", group: "Radio", init: 20, drift: 0.5,
    build(env, L) {
      const c = env.c, len = 9;
      const buf = makeBuffer(c, "crackle", len, (d) => {
        for (let t = rand(0.05, 0.4); t < len - 0.01; t += rand(0.04, 1.6) * (Math.random() < 0.15 ? 0.1 : 1)) {
          const start = Math.floor(t * c.sampleRate), n = Math.floor(rand(0.0004, 0.003) * c.sampleRate), a = rand(0.2, 1);
          for (let i = 0; i < n && start + i < d.length; i++) d[start + i] = a * (Math.random() * 2 - 1) * (1 - i / n);
        }
      });
      const s = c.createBufferSource(); s.buffer = buf; s.loop = true;
      const hp = c.createBiquadFilter(); hp.type = "highpass"; hp.frequency.value = 1500;
      s.connect(hp); hp.connect(L.input); s.start(0, loopOffset(env, len));
    } },
  { id: "d-whine", name: "CRT whine (15.7 kHz, very high)", group: "Room and machine", init: 0, drift: 0.3,
    build(env, L) {
      const c = env.c, g = c.createGain(); g.gain.value = 0.06; g.connect(L.input);
      if (env.render) { const s = c.createBufferSource(); s.buffer = sineBuffer(c, [[15734, 1]], env.tp, env.n); s.connect(g); s.start(); return; }
      const o = c.createOscillator(); o.type = "sine"; o.frequency.value = 15734; o.connect(g); o.start();
    } },
];

// ---------- things that happen now and then ----------
const DTMF = { 1: [697, 1209], 2: [697, 1336], 3: [697, 1477], 4: [770, 1209], 5: [770, 1336], 6: [770, 1477],
               7: [852, 1209], 8: [852, 1336], 9: [852, 1477], 0: [941, 1336] };

function tone(c, dest, f, t, len, amp) {
  const o = c.createOscillator(); o.type = "sine"; o.frequency.value = f;
  const e = c.createGain();
  e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(amp, t + 0.004);
  e.gain.setValueAtTime(amp, t + len - 0.004); e.gain.linearRampToValueAtTime(0, t + len);
  o.connect(e); e.connect(dest); o.start(t); o.stop(t + len + 0.01);
}
// A sound generated in the browser takes the time it starts and a random generator, so that a render, which may build
// the same sound in two chunks, makes it the same way both times.
function dtmfDial(c, dest, t0, rnd) { // a dial tone, then a made-up number
  let t = t0 + 0.05;
  tone(c, dest, 350, t, 0.9, 0.12); tone(c, dest, 440, t, 0.9, 0.12);
  t += 1.1;
  const n = rnd() < 0.5 ? 7 : 10;
  for (let i = 0; i < n; i++) {
    const [lo, hi] = DTMF[Math.floor(rnd() * 10)];
    tone(c, dest, lo, t, 0.07, 0.12); tone(c, dest, hi, t, 0.07, 0.12);
    t += 0.07 + 0.05 + rnd() * 0.04;
  }
}
function seededNoise(c, seconds, rnd) {
  const b = c.createBuffer(1, Math.round(c.sampleRate * seconds), c.sampleRate);
  fillNoise(b.getChannelData(0), false, rnd);
  return b;
}
function tuningSweep(c, dest, t0, rnd) { // a tuner running across the dial, ending in a squelch burst
  const t = t0 + 0.05, dur = 0.9 + rnd() * 0.9;
  const s = c.createBufferSource(); s.buffer = seededNoise(c, 3, rnd);
  const bp = c.createBiquadFilter(); bp.type = "bandpass"; bp.Q.value = 8;
  const up = rnd() < 0.5;
  bp.frequency.setValueAtTime(up ? 300 : 3500, t); bp.frequency.exponentialRampToValueAtTime(up ? 3500 : 300, t + dur);
  const e = c.createGain();
  e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(0.5, t + 0.1);
  e.gain.setValueAtTime(0.5, t + dur - 0.05); e.gain.linearRampToValueAtTime(0, t + dur);
  s.connect(bp); bp.connect(e); e.connect(dest); s.start(t); s.stop(t + dur + 0.05);
  // squelch: a short burst of wide noise with a quick tail
  const q = c.createBufferSource(); q.buffer = seededNoise(c, 1, rnd);
  const lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 4000;
  const qe = c.createGain(); qe.gain.setValueAtTime(0, t + dur); qe.gain.linearRampToValueAtTime(0.6, t + dur + 0.01);
  qe.gain.exponentialRampToValueAtTime(0.001, t + dur + 0.35);
  q.connect(lp); lp.connect(qe); qe.connect(dest); q.start(t + dur); q.stop(t + dur + 0.4);
}

const clipsWith = (...prefixes) => Object.keys(SAMPLES).filter((k) => prefixes.some((p) => k.startsWith(p)));
const EVENTS = [
  { id: "e-modem", name: "Modem", group: "Computers", init: 50, often: 35, clips: clipsWith("modem-") },
  { id: "e-floppy", name: "Floppy drive", group: "Computers", init: 50, often: 40, clips: clipsWith("floppy-") },
  { id: "e-printer", name: "Dot-matrix printer", group: "Computers", init: 45, often: 25, clips: clipsWith("printer-") },
  { id: "e-hdd", name: "Hard drive seeking", group: "Computers", init: 45, often: 30, clips: clipsWith("hdd-") },
  { id: "e-keys", name: "Keyboard typing", group: "Computers", init: 40, often: 30, clips: clipsWith("keys-") },
  { id: "e-relay", name: "Relay clicks", group: "Computers", init: 45, often: 25, clips: clipsWith("relay-") },
  { id: "e-radio", name: "Shortwave radio", group: "Radio", init: 40, often: 25, clips: clipsWith("radio-", "tvstatic") },
  { id: "e-numbers", name: "Number station", group: "Radio", init: 35, often: 15, clips: clipsWith("numbers-") },
  { id: "e-chirp", name: "Minitel chirp and typewriter bell", group: "Computers", init: 40, often: 20, clips: clipsWith("minitel-", "typewriter-") },
  { id: "e-dtmf", name: "Phone dialing (generated in the browser)", group: "Radio", init: 40, often: 25, synth: dtmfDial },
  { id: "e-sweep", name: "Radio tuning sweep (generated in the browser)", group: "Radio", init: 45, often: 35, synth: tuningSweep },
];

async function decodeInto(c, into) {
  for (const name of Object.keys(SAMPLES)) {
    try {
      const bin = atob(SAMPLES[name].split(",")[1]);
      const bytes = Uint8Array.from(bin, (ch) => ch.charCodeAt(0));
      into[name] = await c.decodeAudioData(bytes.buffer);
    } catch (e) { console.warn("could not decode", name, e); }
  }
}

  const eventNote = (ev) => (ev.clips ? ` <span style="color:var(--dim);font-weight:400">(${ev.clips.length} clips)</span>` : "");
  // A clip event: which clip, and how fast it plays.
  function planClip(ev, available) {
    const names = ev.clips ? ev.clips.filter((n) => available[n]) : [];
    return { clip: names.length ? pick(names) : null, rate: rand(0.97, 1.03) };
  }
  function playClip(env, ev, t, plan, level) {
    const buf = (env.render ? env.render.clips : buffers)[plan.clip];
    if (!buf) return;
    const src = env.c.createBufferSource(); src.buffer = buf;
    src.playbackRate.value = plan.rate;
    src.connect(level); src.start(t);
  }
  const render = {
    start(R, { msg }) {
      msg("Reading the clips …");
      R.humHz = Number($("hum-hz").value);
      R.tone = toneHz(Number($("tone").value));
    },
    wanders(R, tEnd) { R.bpWander = new Wander(1800, 7, 4, () => rand(900, 3200), tEnd); },
    // The lead-in is the longest clip (at its slowest speed) and three seconds more.
    finish(R) {
      const longest = Math.max(1, ...Object.keys(R.clips).filter((k) => k in SAMPLES).map((k) => R.clips[k].duration)) / 0.96;   // only the page's own clips, not the loops of another set
      return { pre: Math.ceil(longest) + 3 };
    },
  };
  // Binds the controls that are the hacker room's own (the speaker tone and the mains frequency). Call it after createMixer.
  function setup(mx) {
    mx.bindSlider("tone", (v) => { if (mx.graph) mx.graph.toneLp.frequency.setTargetAtTime(toneHz(v), mx.ctx.currentTime, 0.05); },
      (v) => (v < 35 ? "muffled" : v > 75 ? "bright" : "middle"));
    $("hum-hz").value = store.get("hum-hz", "60");
  }
  const mix = { sliders: ["tone"], selects: ["hum-hz"], checks: [] };
  return { layers: DRONE, events: EVENTS.map((ev) => ({ ...ev, speaker: true })), clips: buffers, decode: decodeInto, graph: buildGraph, eventNote, planClip, playClip, render, setup, mix };
}
