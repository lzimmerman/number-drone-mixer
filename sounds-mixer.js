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

  // ---- Harp: a dark fragment in A Aeolian, with now and then a break in D Dorian. It is made like the harp tunes of Glory
  // (src/ui/music.js): a softly plucked string (Karplus-Strong, dulled), an open fifth in the bass on each bar, bars in three,
  // and short phrases of scale steps. A Aeolian and D Dorian use the same notes, so the break moves the centre, not the key
  // signature: the home is A, the break leans on D and F, and the fragment always comes back to a long A.
  const pickBy = (rnd, items, weights) => {   // one of items, by weight
    let x = rnd() * weights.reduce((a, b) => a + b, 0);
    for (let i = 0; i < items.length; i++) if ((x -= weights[i]) <= 0) return items[i];
    return items[items.length - 1];
  };
  const harpHz = (m) => 440 * 2 ** ((m - 69) / 12);
  const WHITE = [53, 55, 57, 59, 60, 62, 64, 65, 67, 69, 71, 72, 74];   // F3 to D5
  const harpCache = new WeakMap();
  function harpString(c, m) {
    let cache = harpCache.get(c); if (!cache) harpCache.set(c, cache = new Map());
    if (cache.has(m)) return cache.get(m);
    const sr = 22050, p = Math.max(2, Math.floor(sr / harpHz(m) - 0.5)), n = Math.round(sr * (m < 55 ? 3.5 : 2.5));
    const buf = c.createBuffer(1, n, sr), d = buf.getChannelData(0), r = mulberry32(m * 104729);
    let soft = 0;
    for (let i = 0; i < p; i++) { soft = soft * 0.55 + (r() * 2 - 1) * 0.45; d[i] = soft; }   // a fingertip, not a plectrum
    for (let i = p; i < n; i++) d[i] = 0.4985 * (d[i - p] + (i > p ? d[i - p - 1] : 0));
    let pk = 0; for (let i = 0; i < n; i++) pk = Math.max(pk, Math.abs(d[i]));
    const tail = Math.round(sr * 0.25);
    for (let i = 0; i < n; i++) d[i] = (d[i] / (pk || 1)) * Math.min(1, (n - i) / tail);
    const string = { buf, rate: harpHz(m) * (p + 0.5) / sr };
    cache.set(m, string);
    return string;
  }
  function pluckHarp(c, dest, m, t, vol) {
    const { buf, rate } = harpString(c, m);
    const s = c.createBufferSource(); s.buffer = buf; s.playbackRate.value = rate;
    const lp = filter(c, "lowpass", 2000), g = c.createGain(); g.gain.value = vol;   // a little duller than Glory's 2400
    s.connect(lp); lp.connect(g); g.connect(dest);
    s.start(t); s.stop(t + buf.duration / rate);
  }
  const TEMPLATES = [[1, 1, 1], [2, 1], [1, 2], [1, 1, 1]];   // beats of the notes in a bar of three
  function harpFragment(c, dest, t0, rnd) {
    const beat = 0.8 + rnd() * 0.12, vol = 1;
    const idx = (m) => WHITE.indexOf(m), top = WHITE.length - 1;
    const bars = [{ d: false }, { d: rnd() < 0.35 }, { d: false }, { d: false, last: true }];
    if (bars[1].d) bars[2].d = rnd() < 0.5;   // the break lasts one bar or two
    else bars[2].d = rnd() < 0.2;             // or comes late, for one bar
    let cur = pickBy(rnd, [57, 64, 69, 72], [2, 3, 3, 1]), t = t0 + 0.05, prevD = false;
    bars.forEach((bar, bi) => {
      const root = bar.d ? 50 : 45;   // D3 or A2
      if (bar.last) {
        pluckHarp(c, dest, 45, t, 0.34 * vol); pluckHarp(c, dest, 52, t + 0.05, 0.22 * vol);
        pluckHarp(c, dest, 57, t + 0.02, 0.5 * vol);
        pluckHarp(c, dest, 45, t + 2.2 * beat, 0.14 * vol);
        t += 3 * beat; return;
      }
      pluckHarp(c, dest, root, t, 0.34 * vol); pluckHarp(c, dest, root + 7, t + 0.05, 0.22 * vol);
      if (rnd() < 0.4) pluckHarp(c, dest, root + 12, t + 2 * beat, 0.16 * vol);
      if (bar.d && !prevD) cur = pickBy(rnd, [62, 65, 69], [3, 2, 2]);   // enter the break on D, F or A
      const tpl = TEMPLATES[Math.floor(rnd() * TEMPLATES.length)];
      tpl.forEach((b, k) => {
        pluckHarp(c, dest, cur, t, (k === 0 ? 0.5 : 0.4 + rnd() * 0.06) * vol);
        t += b * beat * (0.96 + rnd() * 0.08);
        // the next note: a step or two along the notes, with a pull toward the bar's centre (A, or D in the break)
        const i = idx(cur), centre = bar.d ? idx(62) : idx(57) + (rnd() < 0.5 ? 0 : 4);
        let step = pickBy(rnd, [-2, -1, 1, 2], [0.15, 0.35, 0.35, 0.15]);
        if (rnd() < 0.3) step = Math.sign(centre - i) || step;
        cur = WHITE[Math.max(0, Math.min(top, i + step))];
      });
      // the bar before the return leans to E or C, so the A after it sounds like home
      if (bi === 2 || (bi === 1 && !bars[2].d)) cur = bar.d ? 64 : cur;
      prevD = bar.d;
    });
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
    { id: "e-harp-dark", name: "Harp, a dark fragment (A Aeolian, breaks in D Dorian)", group: "Music", init: 0, often: 70, synth: harpFragment },
  ];
  const render = { finish() { return { pre: 16 }; } };   // the longest clip is 12 seconds, a harp fragment about 10 and its ring 3.5
  return { layers, events, decode, render, setup() {}, mix: { sliders: [], selects: [], checks: [] } };
}
