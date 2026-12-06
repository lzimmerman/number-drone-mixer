"use strict";
// Sounds that are only in the master mixer, not on the other pages. Needs common.js.
// createMixerSounds(store) returns {layers, events, decode, render, setup(mx), mix}. Its recordings are in mixer-samples.js.
function createMixerSounds(store) {
  const filter = (c, type, hz, q) => { const f = c.createBiquadFilter(); f.type = type; f.frequency.value = hz; if (q) f.Q.value = q; return f; };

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

  // The recordings: a numbers station voice (cuts of Freesound clips, see mixer-samples/SOURCES.md), played by the page's clip code.
  async function decode(c, into) {
    for (const name of Object.keys(MIXER_SAMPLES)) {
      try {
        const bin = atob(MIXER_SAMPLES[name].split(",")[1]);
        into[name] = await c.decodeAudioData(Uint8Array.from(bin, (ch) => ch.charCodeAt(0)).buffer);
      } catch (e) { console.warn("could not decode", name, e); }
    }
  }
  const layers = [
  { id: "x-ac", name: "Air conditioner", group: "Room and machine", init: 0, drift: 0.2,
    build(env, L) {
      const c = env.c, len = 120;
      const s = c.createBufferSource(); s.buffer = makeBuffer(c, "aircon", len, (d) => aircon(d, c.sampleRate)); s.loop = true;
      s.start(0, loopOffset(env, len));
      const lp = filter(c, "lowpass", 900), hp = filter(c, "highpass", 50), g = c.createGain(); g.gain.value = 1.3;
      s.connect(lp); lp.connect(hp); hp.connect(g); g.connect(L.input);
    } },
  ];
  const events = [
    { id: "e-voice", name: "Number station voice (recording)", group: "Signals", init: 0, often: 60, clips: Object.keys(MIXER_SAMPLES) },
  ];
  const render = { finish() { return { pre: 14 }; } };   // the longest clip is 12 seconds
  return { layers, events, decode, render, setup() {}, mix: { sliders: [], selects: [], checks: [] } };
}
