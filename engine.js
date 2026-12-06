"use strict";
// The engine that hacker.html and camp.html share (and the master mixer will use): the audio graph, the Start/Stop
// button, the layer and event sliders, the sounds that come now and then, and the chunked render.
// A sound may be marked `group` (its heading, with `groups`) and, for an event, `speaker` (it goes through the speaker bus of the graph).
// A page gives it a list of layers (always on) and events (now and then), and a few hooks for what is its own.
//
// createMixer({
//   store,                       the page's makeStore(...)
//   layers, events,              the sound lists; a layer is {id, name, init, drift, extra, build(env, L)}
//                                and an event is {id, name, init, often, synth(c, dest, t, rnd) or a clip list}
//   groups                       optional: true to put a heading before the first sound of each group (sort the lists by group first)
//   graph(c, masterGain, R)      optional: the output chain, as {limiter, master, bus, ...}; R is the render plan, or null when live
//   clips                        optional: the object the page keeps decoded clips in (for the live page)
//   decode(c, into)              optional, async: decode the page's clips for context c into `into`
//   planClip(ev, available)      optional: what a clip event needs in its plan ({clip, rate}); drawn before the pan and seed
//   playClip(env, ev, t, plan, level)   optional: play a clip event at time t into the node `level`
//   eventNote(ev)                optional: extra HTML for an event's heading
//   render: {                    optional hooks for the render
//     start(R, info)             async, before anything is planned (the clips are decoded after it, with cfg.decode)
//     wanders(R, tEnd)           plan more slow changes for the whole file
//     finish(R, info)            async: after the plan; returns {pre, chunk(tpS, n), dispose()}: the lead-in in seconds, extra
//                                properties of each chunk's env (async), and a clean-up
//   }
// })
// It returns {ctx, master, bus, graph, started, layerNodes, clips, liveEnv, bindSlider, playEvent, prepareRender}
// (ctx, master, bus, graph and started are read through getters, because they change).
function createMixer(cfg) {
  const { store, layers, events } = cfg;
  const mx = { layerNodes: {}, clips: cfg.clips || {} };
  let ctx = null, outNode = null, started = false, built = false, busy = false;
  const live = { master: null, bus: null, speakerBus: null, graph: null };
  const drift = []; // {gain, range}, for the live page
  // With groups, a slider for each group (in #groups) scales the volume of every sound in it.
  const groupNames = cfg.groups ? [...new Set(layers.concat(events).map((s) => s.group))] : [];
  const groupId = (name) => "grp-" + name.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  mx.groupIds = groupNames.map(groupId);
  const groupLevel = (s) => (cfg.groups && s.group ? gainOf(Number($(groupId(s.group)).value)) : 1);
  Object.defineProperties(mx, {
    drifting: { get: () => drift.length }, ctx: { get: () => ctx }, started: { get: () => started },
    master: { get: () => live.master }, bus: { get: () => live.bus }, graph: { get: () => live.graph },
  });

  function applyMono() {
    if (!outNode) return;
    outNode.channelCountMode = "explicit";
    outNode.channelInterpretation = "speakers";
    outNode.channelCount = $("mono").checked ? 1 : 2;
  }
  $("mono").checked = store.get("mono", "1") === "1";
  $("mono").addEventListener("change", () => { store.set("mono", $("mono").checked ? "1" : "0"); applyMono(); });

  // The output chain, the same for the live page and for a render: a limiter and the master volume.
  // The sounds that come now and then go through a bus of their own.
  function defaultGraph(c, masterGain) {
    const limiter = c.createDynamicsCompressor();
    limiter.threshold.value = -12; limiter.ratio.value = 8; limiter.connect(c.destination);
    const m = c.createGain(); m.gain.value = masterGain; m.connect(limiter);
    const b = c.createGain(); b.connect(m);
    return { limiter, master: m, bus: b };
  }
  const makeGraph = (c, masterGain, R) => (cfg.graph || defaultGraph)(c, masterGain, R);
  function getCtx() {
    if (!ctx) {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      const g = makeGraph(ctx, Number($("master").value) / 100, null);
      if ($("sleep")) { // a fade node between the master volume and the limiter, for the sleep timer (live only)
        sleepFade = ctx.createGain(); g.master.disconnect(); g.master.connect(sleepFade); sleepFade.connect(g.limiter);
      }
      live.master = g.master; live.bus = g.bus; live.speakerBus = g.speakerBus; live.graph = g; outNode = g.limiter; applyMono();
    }
    return ctx;
  }
  // What a sound is built into: the live page, or one chunk of a render (env.render is the plan for the file).
  const liveEnv = () => ({ c: getCtx(), master: live.master, bus: live.bus, speakerBus: live.speakerBus, tp: 0, len: Infinity, n: 0, render: null });
  mx.liveEnv = liveEnv;

  function bindSlider(id, onInput, fmt) {
    const el = $(id), out = $(id + "-o");
    const saved = store.get(id, null);
    if (saved !== null) el.value = saved;
    const show = () => { if (out) out.textContent = fmt ? fmt(Number(el.value)) : el.value; };
    el.addEventListener("input", () => { store.set(id, el.value); show(); onInput && onInput(Number(el.value)); });
    show();
  }
  mx.bindSlider = bindSlider;
  bindSlider("master", (v) => { if (live.master) live.master.gain.setTargetAtTime(v / 100, ctx.currentTime, 0.05); });

  // ---------- the layers that always play ----------
  function makeDroneLayer(env, id, range) {
    const c = env.c;
    const level = c.createGain(), dr = c.createGain();
    dr.connect(level); level.connect(env.master); level.gain.value = 0;
    if (env.render) env.render.wander[id].apply(dr.gain, env.tp, env.len);
    else if (range > 0) drift.push({ gain: dr, range });
    return { level, input: dr };
  }
  setInterval(() => {
    if (!ctx || !started) return;
    drift.forEach((d) => d.gain.gain.setTargetAtTime(rand(1 - d.range, 1), ctx.currentTime, 6));
  }, 8000);

  // ---------- the sounds that come now and then ----------
  // "How often" slider (0 to 100) to the average wait in seconds: never at 0, 5 minutes at 1, 10 seconds at 100.
  const meanWait = (v) => (v <= 0 ? Infinity : 300 * Math.pow(10 / 300, (v - 1) / 99));
  const oftenText = (v) => {
    if (v <= 0) return "never";
    const s = meanWait(v);
    return s >= 90 ? "every ~" + Math.round(s / 60) + " min" : "every ~" + Math.round(s) + " s";
  };
  const nextWait = (v) => Math.max(1.5, -Math.log(1 - Math.random()) * meanWait(v)); // random, but about this often on average

  // What one occurrence of an event will sound like: a clip and its speed (for a clip event), where in the stereo
  // field, and a seed for the sounds the page makes.
  function makePlan(ev, available) {
    const clip = cfg.planClip ? cfg.planClip(ev, available) : {};
    return { ...clip, pan: rand(-0.6, 0.6), seed: Math.floor(Math.random() * 2 ** 31) };
  }
  function playAt(env, ev, t, plan) {
    const c = env.c, R = env.render;
    const level = c.createGain(); level.gain.value = R ? R.levels[ev.id] : gainOf(Number($(ev.id).value)) * groupLevel(ev);
    const pan = c.createStereoPanner();
    pan.pan.value = plan.pan; level.connect(pan); pan.connect(ev.speaker && env.speakerBus ? env.speakerBus : env.bus);   // a sound marked `speaker` goes through the page's old-speaker filter
    if (ev.synth) ev.synth(c, level, t, mulberry32(plan.seed));
    else if (cfg.playClip) cfg.playClip(env, ev, t, plan, level);
  }
  function playEvent(ev) {
    const env = liveEnv();
    playAt(env, ev, env.c.currentTime, makePlan(ev, mx.clips));
  }
  mx.playEvent = playEvent;
  function scheduleEvent(ev) {
    const loop = () => {
      const v = Number($(ev.id + "-f").value);
      if (v <= 0) { setTimeout(loop, 2000); return; }
      setTimeout(() => {
        if (started && Number($(ev.id).value) > 0) playEvent(ev);
        loop();
      }, nextWait(v) * 1000);
    };
    loop();
  }

  // ---------- build the page ----------
  // With groups, each group is a collapsible box: its slider first, then its always-on sounds, then those that come now and then.
  const boxes = {};
  if (cfg.groups) {
    groupNames.forEach((name) => {
      const d = document.createElement("details"); d.className = "grp";
      const n = layers.concat(events).filter((s) => s.group === name).length;
      d.innerHTML = `<summary>${name} <span class="count">${n} sound${n === 1 ? "" : "s"}</span></summary>
        <div class="row"><label for="${groupId(name)}">Group volume</label><input type="range" id="${groupId(name)}" min="0" max="100" value="100"><output id="${groupId(name)}-o"></output></div>
        <div class="always"></div><div class="often"></div>`;
      $("groups").appendChild(d);
      boxes[name] = { always: d.querySelector(".always"), often: d.querySelector(".often") };
    });
    if ($("groups-open")) {
      const all = (open) => document.querySelectorAll("#groups details").forEach((d) => { d.open = open; });
      $("groups-open").addEventListener("click", () => all(true));
      $("groups-close").addEventListener("click", () => all(false));
    }
  }
  const place = (kind, s) => (cfg.groups ? boxes[s.group][kind] : $(kind === "always" ? "drone" : "events"));
  const layerBox = (parent, html) => { const d = document.createElement("div"); d.className = "layer"; d.innerHTML = html; parent.appendChild(d); };
  layers.forEach((g) => { layerBox(place("always", g), `<div class="head"><span class="name">${g.name}</span></div>
    <div class="row"><label for="${g.id}">Volume</label><input type="range" id="${g.id}" min="0" max="100" value="${g.init}"><output id="${g.id}-o"></output></div>${g.extra || ""}`); });
  events.forEach((ev) => {
    const note = cfg.eventNote ? cfg.eventNote(ev) : "";
    layerBox(place("often", ev), `<div class="head"><span class="name">${ev.name}${note}</span><button class="small" id="${ev.id}-now" disabled>Play now</button></div>
    <div class="row"><label for="${ev.id}">Volume</label><input type="range" id="${ev.id}" min="0" max="100" value="${ev.init}"><output id="${ev.id}-o"></output></div>
    <div class="row"><label for="${ev.id}-f">How often</label><input type="range" id="${ev.id}-f" min="0" max="100" value="${ev.often}"><output id="${ev.id}-f-o"></output></div>`);
  });
  // The page binds its own extra controls after this call (the rest, after the layers exist).
  mx.bindControls = () => {
    layers.forEach((g) => bindSlider(g.id, (v) => { const L = mx.layerNodes[g.id]; if (L) L.level.gain.setTargetAtTime(gainOf(v) * groupLevel(g), ctx.currentTime, 0.05); }));
    groupNames.forEach((name) => bindSlider(groupId(name), () => {
      layers.forEach((g) => { const L = mx.layerNodes[g.id]; if (L && g.group === name) L.level.gain.setTargetAtTime(gainOf(Number($(g.id).value)) * groupLevel(g), ctx.currentTime, 0.05); });
    }));
    events.forEach((ev) => {
      bindSlider(ev.id);
      bindSlider(ev.id + "-f", null, oftenText);
      $(ev.id + "-now").addEventListener("click", () => playEvent(ev));
    });
  };

  // Start builds everything on the first click. After that the button stops the sound (the audio clock is
  // suspended, so the music and the sounds already playing pause too) and starts it again.
  const setNow = (on) => events.forEach((ev) => { $(ev.id + "-now").disabled = !on; });
  $("start").addEventListener("click", async () => {
    if (busy) return;
    busy = true;
    try {
      if (!built) {
        $("start").disabled = true; $("start").textContent = "Starting...";
        const env = liveEnv();
        await env.c.resume();
        if (cfg.decode) await cfg.decode(env.c, mx.clips);
        layers.forEach((g) => {
          const L = makeDroneLayer(env, g.id, g.drift);
          mx.layerNodes[g.id] = L; g.build(env, L);
          L.level.gain.value = gainOf(Number($(g.id).value)) * groupLevel(g);
        });
        built = true;
        events.forEach((ev) => scheduleEvent(ev));
      } else if (started) {
        if ($("sleep")) sleepClear();
        await stopSound();
        return;
      } else {
        if (sleepFade) { sleepFade.fading = false; sleepFade.gain.cancelScheduledValues(0); sleepFade.gain.value = 1; }
        await ctx.resume();
      }
      started = true; setNow(true);
      $("start").textContent = "Stop sound"; $("start").classList.remove("primary");
      if ($("sleep")) sleepArm();
    } finally { busy = false; $("start").disabled = false; }
  });

  // ---------- the sleep timer (live only): the sound fades out over the last 30 seconds, then stops ----------
  // It needs a select #sleep (minutes, 0 for off) and an output #sleep-left on the page. It counts while the sound plays.
  const FADE = 30;
  let sleepFade = null, sleepEnd = null, sleepTick = null;
  function stopSound() {
    started = false;
    $("start").textContent = "Start sound"; $("start").classList.add("primary"); setNow(false);
    return ctx.suspend();
  }
  function sleepClear() { clearInterval(sleepTick); sleepTick = null; sleepEnd = null; if (sleepFade) { sleepFade.gain.cancelScheduledValues(0); sleepFade.gain.value = 1; } if ($("sleep-left")) $("sleep-left").textContent = ""; }
  function sleepArm() {
    sleepClear();
    const min = Number($("sleep").value);
    if (!min || !started) return;
    sleepEnd = Date.now() + min * 60000;
    sleepTick = setInterval(async () => {
      const left = (sleepEnd - Date.now()) / 1000;
      if (left > 0) {
        $("sleep-left").textContent = left >= 90 ? Math.ceil(left / 60) + " min left" : Math.ceil(left) + " s left";
        if (left <= FADE && sleepFade && sleepFade.gain.value === 1 && !sleepFade.fading) { sleepFade.fading = true; sleepFade.gain.setValueAtTime(1, ctx.currentTime); sleepFade.gain.linearRampToValueAtTime(0, ctx.currentTime + left); }
        return;
      }
      clearInterval(sleepTick); sleepTick = null;
      await stopSound();
      sleepClear(); if (sleepFade) sleepFade.fading = false;
      $("sleep-left").textContent = "Stopped by the timer.";
    }, 1000);
  }
  if ($("sleep")) {
    $("sleep").value = store.get("sleep", "0"); if ($("sleep").value !== store.get("sleep", "0")) $("sleep").value = "0";
    $("sleep").addEventListener("change", () => { store.set("sleep", $("sleep").value); if (sleepFade) sleepFade.fading = false; sleepArm(); });
  }

  // ---------- render to a WAV file ----------
  // The file is rendered in chunks with the browser's offline audio engine. Each chunk starts `pre` seconds early,
  // so that filters and the limiter settle and no sound that began earlier is missed; those seconds are thrown away.
  // Everything that must carry across chunks is planned once for the whole file: the looped noise (made once and
  // started at the right place), the slow drift, and the time and look of every event. The page's hooks add the rest.
  mx.prepareRender = async function prepareRender({ minutes, sr, ch, seam, msg }) {
    useBufferCache(true);
    try {
      const total = minutes * 60, tEnd = total + seam + 40, hooks = cfg.render || {};
      const info = { minutes, sr, ch, seam, msg, total, tEnd };
      const R = { levels: {}, wander: {}, plan: [], clips: {}, masterGain: Number($("master").value) / 100 };
      if (hooks.start) await hooks.start(R, info);
      if (cfg.decode) await cfg.decode(new OfflineCtx(1, 1, sr), R.clips);
      layers.forEach((g) => {
        R.levels[g.id] = gainOf(Number($(g.id).value)) * groupLevel(g);
        R.wander[g.id] = new Wander(1, 8, 6, () => rand(1 - g.drift, 1), tEnd);
      });
      if (hooks.wanders) hooks.wanders(R, tEnd);
      events.forEach((ev) => {
        R.levels[ev.id] = gainOf(Number($(ev.id).value)) * groupLevel(ev);
        const v = Number($(ev.id + "-f").value);
        if (R.levels[ev.id] <= 0 || v <= 0) return;
        for (let t = nextWait(v); t < tEnd; t += nextWait(v)) R.plan.push({ ev, t, ...makePlan(ev, R.clips) });
      });
      if (!Object.values(R.levels).some((x) => x > 0)) throw new Error("Every volume is at zero, so there is nothing to render.");
      const fin = (hooks.finish ? await hooks.finish(R, info) : null) || {};
      const PRE = fin.pre;
      return {
        dispose() { useBufferCache(false); if (fin.dispose) fin.dispose(); },
        async renderChunk(aS, bS) {
          const tpS = aS - PRE * sr, n = bS - tpS, tp = tpS / sr, len = n / sr;
          const extra = fin.chunk ? await fin.chunk(tpS, n) : {};
          const c = new OfflineCtx(ch, n, sr);
          const g = makeGraph(c, R.masterGain, R);
          const env = { c, master: g.master, bus: g.bus, speakerBus: g.speakerBus, tp, len, n, render: R, ...extra };
          layers.forEach((d) => {
            if (R.levels[d.id] <= 0) return;
            const L = makeDroneLayer(env, d.id, d.drift);
            d.build(env, L);
            L.level.gain.value = R.levels[d.id];
          });
          R.plan.forEach((p) => { if (p.t >= tp && p.t < tp + len && R.levels[p.ev.id] > 0) playAt(env, p.ev, p.t - tp, p); });
          const rendered = await c.startRendering();
          const skip = n - (bS - aS);
          return Array.from({ length: ch }, (_, i) => rendered.getChannelData(i).slice(skip));
        },
      };
    } catch (e) { useBufferCache(false); throw e; }
  };
  return mx;
}

// Joins the render hooks of several sets of sounds into one (for a page that mixes them): each hook runs for every set,
// the lead-in is the longest of the sets, and the extras of a chunk are combined.
function mergeRender(list) {
  return {
    async start(R, info) { for (const h of list) if (h.start) await h.start(R, info); },
    wanders(R, tEnd) { for (const h of list) if (h.wanders) h.wanders(R, tEnd); },
    async finish(R, info) {
      const fins = [];
      for (const h of list) if (h.finish) fins.push(await h.finish(R, info));
      return {
        pre: Math.max(...fins.map((f) => f.pre || 0)),
        async chunk(tpS, n) { let out = {}; for (const f of fins) if (f.chunk) out = { ...out, ...(await f.chunk(tpS, n)) }; return out; },
        dispose() { fins.forEach((f) => f.dispose && f.dispose()); },
      };
    },
  };
}
