"use strict";
// The number station's own sounds, for the master mixer: a buzzer and a low hum (layers), and an interval tune and
// Morse beeps (sounds that come now and then). The voice reading numbers is not here: it uses the browser's speech,
// which cannot be rendered to a file, so it stays on number-station.html. Needs common.js.
// createStationSounds(store) returns {layers, events, render, setup(mx), mix}.
function createStationSounds(store) {
  // ---------- the low hum: a base tone with harmonics, a pitch, a grit and a throb ----------
  const HUM_PARTIALS = [[55.2, 0.3], [110.4, 0.6], [165.9, 0.5], [220.7, 0.4], [331.5, 0.2]];
  const HUM_GAIN = 0.6;
  // Grit adds the harmonics a sine hum lacks (the 5th, 7th and 8th to 12th multiples of 55.2 Hz), which makes the hum buzzy.
  // Throb makes the volume wobble at 28 Hz, up to a dip of 45 percent, which makes it growl.
  const GRIT_PARTIALS = [5, 7, 8, 9, 10, 11, 12].map((n) => [55.2 * n * (1 + 0.0003 * n), 1.6 / n]);
  const THROB_HZ = 28, THROB_MAX = 0.45;
  const HUM_TRIM = 0.4;   // brings the hum to about the loudness of the wind at the same slider
  const humSettings = () => ({ pitch: Number($("nh-pitch").value), grit: Number($("nh-grit").value) / 100, throb: Number($("nh-throb").value) / 100 });
  // Overall gain for the hum: grit adds energy, so the whole hum is turned down a little to keep its loudness.
  function humMix(s) {
    const depth = THROB_MAX * s.throb, comp = 1 / (1 + 0.25 * s.grit);
    return { base: comp * (1 - depth / 2), lfo: comp * depth / 2 };
  }
  const humOscs = [], humGrit = []; let humOut = null, humLfo = null;
  function buildHum(env, L) {
    const c = env.c;
    if (env.render) { // computed from the file time, so the hum has no step where two chunks join
      const s = env.render.station.hum, m = humMix(s), k = s.pitch / 55.2;
      const parts = HUM_PARTIALS.map(([f, a]) => [f * k, a * HUM_GAIN]).concat(GRIT_PARTIALS.map(([f, a]) => [f * k, a * HUM_GAIN * s.grit]));
      const buf = sineBuffer(c, parts, env.tp, env.n), d = buf.getChannelData(0), sr = c.sampleRate;
      for (let i = 0; i < d.length; i++) d[i] *= m.base + m.lfo * Math.sin(2 * Math.PI * ((THROB_HZ * (env.tp + i / sr)) % 1));
      const trim = c.createGain(); trim.gain.value = HUM_TRIM; trim.connect(L.input);
      const src = c.createBufferSource(); src.buffer = buf; src.connect(trim); src.start();
      return;
    }
    const s = humSettings(), m = humMix(s), k = s.pitch / 55.2;
    const trim = c.createGain(); trim.gain.value = HUM_TRIM; trim.connect(L.input);
    humOut = c.createGain(); humOut.gain.value = m.base; humOut.connect(trim);
    const lfo = c.createOscillator(); lfo.frequency.value = THROB_HZ;
    humLfo = c.createGain(); humLfo.gain.value = m.lfo;
    lfo.connect(humLfo); humLfo.connect(humOut.gain); lfo.start();
    const add = (f, a, isGrit) => {
      const o = c.createOscillator(); o.type = "sine"; o.frequency.value = f * k;
      const g = c.createGain(); g.gain.value = a * HUM_GAIN * (isGrit ? s.grit : 1);
      o.connect(g); g.connect(humOut); o.start();
      humOscs.push({ o, f });
      if (isGrit) humGrit.push({ g, a });
    };
    HUM_PARTIALS.forEach(([f, a]) => add(f, a, false));
    GRIT_PARTIALS.forEach(([f, a]) => add(f, a, true));
  }
  function setHumMix(mx) {
    if (!humOut) return;
    const s = humSettings(), m = humMix(s), t = mx.ctx.currentTime;
    humOut.gain.setTargetAtTime(m.base, t, 0.1); humLfo.gain.setTargetAtTime(m.lfo, t, 0.1);
    humGrit.forEach(({ g, a }) => g.gain.setTargetAtTime(a * HUM_GAIN * s.grit, t, 0.1));
  }
  function setHumPitch(mx) {
    const k = humSettings().pitch / 55.2;
    humOscs.forEach(({ o, f }) => o.frequency.setTargetAtTime(f * k, mx.ctx.currentTime, 0.1));
  }

  // ---------- the buzzer: a 1.2 second buzz every 2.4 seconds, as one loop ----------
  function buzzLoop(d, sr) {
    for (let i = 0; i < d.length; i++) {
      const t = i / sr - 0.05;
      let e = 0;
      if (t >= 0 && t < 1.2) e = t < 0.04 ? t / 0.04 : t < 1.1 ? 1 : 1 - (t - 1.1) / 0.1;
      d[i] = e * 0.5 * (2 * ((112 * t) % 1) - 1);   // a sawtooth at 112 Hz, starting its cycle with each buzz
    }
  }

  // ---------- the sounds that come now and then ----------
  const TUNE_NOTES = [392, 440, 392, 330, 392, 294, 330, 262]; // a plain made-up melody, in the spirit of an interval signal
  function tune(c, dest, t, rnd) {
    t += 0.1;
    TUNE_NOTES.forEach((f, i) => {
      const o = c.createOscillator(); o.type = "triangle"; o.frequency.value = f;
      const e = c.createGain();
      e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(0.63, t + 0.02);
      e.gain.exponentialRampToValueAtTime(0.001, t + 0.9);
      o.connect(e); e.connect(dest); o.start(t); o.stop(t + 1);
      t += i === 3 ? 0.9 : 0.6;
    });
  }
  function morse(c, dest, t0, rnd) { // one run of short and long beeps
    let t = t0 + 0.1;
    const n = Math.floor(8 + rnd() * 12);
    for (let i = 0; i < n; i++) {
      const len = rnd() < 0.5 ? 0.08 : 0.24;
      const o = c.createOscillator(); o.type = "sine"; o.frequency.value = 780;
      const e = c.createGain();
      e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(0.6, t + 0.01);
      e.gain.setValueAtTime(0.6, t + len); e.gain.linearRampToValueAtTime(0, t + len + 0.01);
      o.connect(e); e.connect(dest); o.start(t); o.stop(t + len + 0.05);
      t += len + 0.1 + (rnd() < 0.2 ? 0.25 : 0);
    }
  }

  const layers = [
    { id: "n-hum", name: "Low hum (pitch, grit and throb)", group: "Room and machine", init: 25, drift: 0.3,
      extra: `<div class="row"><label for="nh-pitch">Pitch</label><input type="range" id="nh-pitch" min="30" max="220" value="55"><output id="nh-pitch-o"></output></div>
      <div class="row"><label for="nh-grit">Grit</label><input type="range" id="nh-grit" min="0" max="100" value="0"><output id="nh-grit-o"></output></div>
      <div class="row"><label for="nh-throb">Throb</label><input type="range" id="nh-throb" min="0" max="100" value="0"><output id="nh-throb-o"></output></div>`,
      build: buildHum },
    { id: "n-buzz", name: "Buzzer", group: "Signals", init: 0, drift: 0.2,
      build(env, L) {
        const c = env.c, len = 2.4;
        const s = c.createBufferSource(); s.buffer = makeBuffer(c, "buzz", len, (d) => buzzLoop(d, c.sampleRate)); s.loop = true;
        s.start(0, loopOffset(env, len));
        const lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 900;
        const g = c.createGain(); g.gain.value = 0.75;   // about the loudness of the wind at the same slider
        s.connect(lp); lp.connect(g); g.connect(L.input);
      } },
  ];
  const events = [
    { id: "e-tune", name: "Interval tune", group: "Signals", init: 0, often: 33, synth: tune },
    { id: "e-morse", name: "Morse beeps", group: "Signals", init: 0, often: 56, synth: morse },
  ];
  const render = {
    start(R) { R.station = { hum: humSettings() }; },
    finish() { return { pre: 14 }; },   // the longest run of Morse beeps takes about 11 seconds
  };
  // Binds the controls that are the station's own. Call it after createMixer.
  function setup(mx) {
    mx.bindSlider("nh-pitch", () => setHumPitch(mx), (v) => v + " Hz");
    mx.bindSlider("nh-grit", () => setHumMix(mx));
    mx.bindSlider("nh-throb", () => setHumMix(mx));
  }
  const mix = { sliders: ["nh-pitch", "nh-grit", "nh-throb"], selects: [], checks: [] };
  return { layers, events, render, setup, mix };
}
