"use strict";
// Sounds that are only in the master mixer, not on the other pages. Needs common.js and guitar-profile.js.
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

  // ---- Guitar: a plucked string, and two generators that use what was found in a guitar recording (guitar-profile.js: the
  // scale, how often each note was played, and the order and timing of the notes). Each plays one phrase of up to 9 seconds.
  const gp = GUITAR_PROFILE, MODE_PCS = [9, 11, 0, 2, 4, 5, 7];   // A Aeolian
  const gpHz = (m) => 440 * 2 ** ((m - 69) / 12);
  const stringCache = new WeakMap();
  // A string by Karplus-Strong: noise fed round a delay whose length sets the pitch, with a tuning filter for the fraction of a sample.
  function guitarString(c, m) {
    let cache = stringCache.get(c); if (!cache) stringCache.set(c, cache = new Map());
    if (cache.has(m)) return cache.get(m);
    const sr = c.sampleRate, N = sr / gpHz(m), L = Math.floor(N - 0.5), F = N - 0.5 - L, ap = (1 - F) / (1 + F);
    const len = Math.round(sr * (m < 50 ? 4 : 3)), buf = c.createBuffer(1, len, sr), y = buf.getChannelData(0);
    const r = mulberry32(m * 7919), decay = m < 50 ? 0.9996 : 0.9993;
    let lp = 0;
    for (let i = 0; i < L + 1; i++) { lp += 0.5 * ((r() * 2 - 1) - lp); y[i] = lp; }   // a softened burst
    let zPrev = 0, sPrev = 0;
    for (let i = L + 1; i < len; i++) {
      const sm = 0.5 * (y[i - L] + y[i - L - 1]);
      const z = ap * (sm - zPrev) + sPrev; zPrev = z; sPrev = sm;
      y[i] = decay * z;
    }
    let pk = 0; for (let i = 0; i < len; i++) pk = Math.max(pk, Math.abs(y[i]));
    for (let i = 0; i < len; i++) y[i] /= pk;
    cache.set(m, buf);
    return buf;
  }
  function pluckNote(c, dest, m, t, amp) {
    const s = c.createBufferSource(); s.buffer = guitarString(c, m);
    const g = c.createGain(); g.gain.value = amp;
    const lp = filter(c, "lowpass", 2600 + 80 * (m - 40));
    s.connect(lp); lp.connect(g); g.connect(dest);
    s.start(t); s.stop(t + s.buffer.duration);
  }
  const pickBy = (rnd, items, weights) => {   // one of items, by weight
    let x = rnd() * weights.reduce((a, b) => a + b, 0);
    for (let i = 0; i < items.length; i++) if ((x -= weights[i]) <= 0) return items[i];
    return items[items.length - 1];
  };
  const MAX_PHRASE = 9;   // seconds; a string rings 4 more, and render.finish gives 14 seconds of lead-in

  // The scale: a walk along A Aeolian between the lowest and highest note played, mostly by steps, favouring the notes that
  // were played most (each pitch's own share, and a quarter of its pitch class's share in every octave).
  const scaleNotes = [];
  for (let m = gp.range[0]; m <= gp.range[1]; m++) if (MODE_PCS.includes(m % 12)) scaleNotes.push(m);
  const pcShare = {}; for (const [m, w] of Object.entries(gp.weights)) pcShare[m % 12] = (pcShare[m % 12] || 0) + w;
  const noteWeight = scaleNotes.map((m) => 0.03 + (gp.weights[m] || 0) + 0.25 * (pcShare[m % 12] || 0));
  // A phrase in four parts, as the tunes in Glory are built: a short motif (a rhythm and a contour of scale steps), the motif
  // answered a step lower, a contrasting part (the contour turned upside down, starting higher), and the motif again, which ends
  // on the long home note (A). A quiet low A starts it, so the notes have something to lean on.
  const RHYTHMS = [[1, 1, 2], [1.5, 0.5, 2], [1, 0.5, 0.5, 2], [2, 1, 1]];   // beats for each note of the motif
  const homeAt = (m) => { let best = 0; scaleNotes.forEach((x, i) => { if (Math.abs(x - m) < Math.abs(scaleNotes[best] - m)) best = i; }); return best; };
  function guitarScale(c, dest, t0, rnd) {
    const home = homeAt(gp.tonic), beat = 0.4 + rnd() * 0.1;
    const rhythm = RHYTHMS[Math.floor(rnd() * RHYTHMS.length)], n = rhythm.length;
    const contour = [0];   // steps up or down the scale from the first note, mostly by one
    for (let k = 1; k < n; k++) contour.push(contour[k - 1] + pickBy(rnd, [-2, -1, 1, 2], [0.15, 0.35, 0.35, 0.15]));
    const last = contour[n - 1], start = home + Math.floor(rnd() * 4) - last;   // so the first motif ends near home, never far from it
    const parts = [
      { from: start, c: contour },
      { from: start + (rnd() < 0.5 ? -1 : 1), c: contour },
      { from: start + 1, c: contour.map((x) => -x) },
      { from: home - last, c: contour },
    ];
    const top = scaleNotes.length - 1, clamp = (i) => (i < 0 ? -i : i > top ? 2 * top - i : i);   // a note past the end bounces back
    let t = t0 + 0.05;
    pluckNote(c, dest, scaleNotes[homeAt(gp.tonic - 12)], t, 0.18);
    parts.forEach((part, p) => part.c.forEach((x, k) => {
      const final = p === parts.length - 1 && k === n - 1;
      pluckNote(c, dest, scaleNotes[clamp(part.from + x)], t, final ? 0.5 : (k === 0 ? 0.42 : 0.34) + rnd() * 0.06);
      t += rhythm[k] * beat * (0.95 + rnd() * 0.1);
    }));
  }

  // The riff: the notes follow the recording. After a note, the next comes from what followed the same two notes there (or,
  // a quarter of the time, the same one note), so pieces of the riff come back in a new order, at the recorded pace.
  const seqLen = gp.seq.length;
  function nextPos(rnd, q) {
    const two = [], one = [];
    for (let j = 1; j < seqLen - 1; j++) if (gp.seq[j] === gp.seq[q]) {
      one.push(j + 1);
      if (q > 0 && gp.seq[j - 1] === gp.seq[q - 1]) two.push(j + 1);
    }
    const from = two.length && rnd() > 0.25 ? two : one;
    return from.length ? from[Math.floor(rnd() * from.length)] : Math.floor(rnd() * seqLen);
  }
  function guitarRiff(c, dest, t0, rnd) {
    let q = Math.floor(rnd() * seqLen), t = t0 + 0.05;
    const count = 8 + Math.floor(rnd() * 9);
    for (let k = 0; k < count && t - t0 < MAX_PHRASE; k++) {
      pluckNote(c, dest, gp.seq[q], t, 0.3 + rnd() * 0.2);
      t += Math.min(1.3, Math.max(0.3, gp.ioi[q])) * (0.85 + rnd() * 0.3);
      q = nextPos(rnd, q);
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
    { id: "e-guitar-scale", name: "Guitar, a phrase along the scale (A Aeolian)", group: "Music", init: 0, often: 70, synth: guitarScale },
    { id: "e-guitar-riff", name: "Guitar, the recorded riff (reshuffled)", group: "Music", init: 0, often: 70, synth: guitarRiff },
  ];
  const render = { finish() { return { pre: 14 }; } };   // the longest clip is 12 seconds
  return { layers, events, decode, render, setup() {}, mix: { sliders: [], selects: [], checks: [] } };
}
