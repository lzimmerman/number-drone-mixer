"use strict";
// Shared by hacker.html and camp.html. (number-station.html still has its own copy of the render code.)
// A classic script, not a module, so the pages work when opened from a file.

// ---------- small helpers ----------
const $ = (id) => document.getElementById(id);
const rand = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const mod = (a, n) => ((a % n) + n) % n;
function mulberry32(seed) { // a small seeded random generator, so that a sound made twice comes out the same
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function makeStore(prefix) {
  return {
    get(k, d) { try { const v = localStorage.getItem(prefix + k); return v === null ? d : v; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(prefix + k, v); } catch (e) { /* storage may be blocked */ } },
  };
}
const gainOf = (v) => (v / 100) * (v / 100);   // slider (0 to 100) to gain: squared, so the low end is finer

// ---------- noise ----------
function fillNoise(d, brown, rnd = Math.random) {
  let b0 = 0, b1 = 0, b2 = 0, last = 0;
  for (let i = 0; i < d.length; i++) {
    const w = rnd() * 2 - 1;
    if (brown) { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; continue; }
    b0 = 0.99765 * b0 + w * 0.0990460;
    b1 = 0.96300 * b1 + w * 0.2965164;
    b2 = 0.57000 * b2 + w * 1.0526913;
    d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.25; // pink-ish (Paul Kellet's simple filter)
  }
}
// During a render, the same data must come out in every chunk, so each looped buffer is made once and reused.
let bufferCache = null;
function useBufferCache(on) { bufferCache = on ? new Map() : null; }
function makeBuffer(c, key, seconds, fill) { // a mono buffer of the given length, filled by fill(Float32Array)
  const n = Math.round(c.sampleRate * seconds);
  let d = bufferCache && bufferCache.get(key);
  if (!d || d.length !== n) { d = new Float32Array(n); fill(d); if (bufferCache) bufferCache.set(key, d); }
  const b = c.createBuffer(1, n, c.sampleRate); b.copyToChannel(d, 0);
  return b;
}
// A looped buffer keeps its place across the chunks of a render.
const loopOffset = (env, seconds) => (env.render ? mod(env.tp, seconds) : 0);
const noiseBuffer = (c, key, seconds, brown) => makeBuffer(c, key, seconds, (d) => fillNoise(d, brown));

// ---------- planned random changes ----------
// A slow random walk, planned for the whole file so that every chunk agrees with the others.
// It follows setTargetAtTime's curve: at each time the value starts moving to a new target.
class Wander {
  constructor(init, period, tc, pickTarget, tEnd) {
    this.init = init; this.tc = tc; this.times = []; this.targets = [];
    for (let t = period; t < tEnd; t += period) { this.times.push(t); this.targets.push(pickTarget()); }
  }
  at(t) {
    let v = this.init, tgt = this.init, last = 0;
    for (let i = 0; i < this.times.length && this.times[i] <= t; i++) {
      v = tgt + (v - tgt) * Math.exp(-(this.times[i] - last) / this.tc);
      tgt = this.targets[i]; last = this.times[i];
    }
    return { v: tgt + (v - tgt) * Math.exp(-(Math.max(t, last) - last) / this.tc), tgt };
  }
  apply(param, tp, len) { // tp: the file time of the chunk's time zero
    const s = this.at(tp);
    param.setValueAtTime(s.v, 0);
    param.setTargetAtTime(s.tgt, 0, this.tc);
    for (let i = 0; i < this.times.length; i++) {
      const t = this.times[i] - tp;
      if (t > 0 && t < len) param.setTargetAtTime(this.targets[i], t, this.tc);
    }
  }
}

// A sum of sine waves whose phase follows the file time, so that chunks join without a step.
// parts: [[Hz, amplitude], ...]. Hz above 0.45 of the sample rate are left out.
function sineBuffer(c, parts, tp, n) {
  const sr = c.sampleRate, b = c.createBuffer(1, n, sr), d = b.getChannelData(0);
  const use = parts.filter(([f]) => f < sr * 0.45);
  for (let i = 0; i < n; i++) {
    const t = tp + i / sr; let s = 0;
    for (let k = 0; k < use.length; k++) s += use[k][1] * Math.sin(2 * Math.PI * ((use[k][0] * t) % 1));
    d[i] = s;
  }
  return b;
}

// ---------- the WAV file ----------
const HALF_PI = Math.PI / 2;
const OfflineCtx = window.OfflineAudioContext || window.webkitOfflineAudioContext;
function wavHeader(ch, sr, frames) {
  const bytes = frames * ch * 2, h = new DataView(new ArrayBuffer(44));
  const s = (o, str) => { for (let i = 0; i < str.length; i++) h.setUint8(o + i, str.charCodeAt(i)); };
  s(0, "RIFF"); h.setUint32(4, 36 + bytes, true); s(8, "WAVE"); s(12, "fmt ");
  h.setUint32(16, 16, true); h.setUint16(20, 1, true); h.setUint16(22, ch, true);
  h.setUint32(24, sr, true); h.setUint32(28, sr * ch * 2, true); h.setUint16(32, ch * 2, true); h.setUint16(34, 16, true);
  s(36, "data"); h.setUint32(40, bytes, true);
  return new Uint8Array(h.buffer);
}
function toPcm16(chans) { // interleaved 16-bit samples, with a little dither so very quiet parts stay smooth
  const ch = chans.length, n = chans[0].length, out = new Int16Array(n * ch);
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < ch; k++) {
      const v = chans[k][i] * 32767 + (Math.random() - Math.random());
      out[i * ch + k] = v > 32767 ? 32767 : v < -32768 ? -32768 : v;
    }
  }
  return out;
}

// ---------- the Render panel ----------
// Puts the panel into box. options:
//   store: the page's store (for the length and format)
//   fileBase: start of the file name
//   prepare({minutes, sr, ch, seam, msg}): plans the whole file and returns
//        { renderChunk(aS, bS) -> Promise<Float32Array[]>, dispose() }
//        renderChunk gives samples aS to bS of the file, one array per channel, and may look past the end
//        of the file (the seam needs a little more, which it plans for).
const CHUNK = 120;   // seconds per chunk
const SEAM = 8;      // seconds over which the end of the file fades into its start
function mountRender(box, options) {
  const { store, fileBase } = options;
  box.innerHTML = `<div class="layer">
    <p class="note" style="margin-top:0">This turns the mix, as the sliders are now, into a WAV file. The end of the file fades into its start, so a player that repeats the file makes no audible seam. Rendering runs much faster than playing, and it works while the sound is off.</p>
    <div class="row"><label for="r-min">Length</label><input type="number" id="r-min" min="1" max="180" value="20" style="width:8ch"><span>minutes (1 to 180)</span></div>
    <div class="row"><label for="r-fmt">Format</label>
      <select id="r-fmt" style="flex:1">
        <option value="44100-1" selected>Mono, 44.1 kHz (5.3 MB per minute)</option>
        <option value="22050-1">Mono, 22.05 kHz (2.6 MB per minute)</option>
        <option value="44100-2">Stereo, 44.1 kHz (10.6 MB per minute)</option>
      </select></div>
    <div class="row"><label>File size</label><span id="r-size"></span></div>
    <div class="row"><button id="r-go" class="primary">Render to WAV</button><button id="r-cancel" disabled>Cancel</button></div>
    <progress id="r-prog" max="1" value="0"></progress>
    <p class="note" id="r-msg" role="status" style="margin-bottom:0"></p>
  </div>`;
  const formatChoice = () => { const [sr, ch] = $("r-fmt").value.split("-").map(Number); return { sr, ch }; };
  const showSize = () => {
    const { sr, ch } = formatChoice();
    const mins = Math.min(180, Math.max(1, Number($("r-min").value) || 1));
    const bytes = mins * 60 * sr * ch * 2;
    $("r-size").textContent = bytes >= 1e9 ? (bytes / 1e9).toFixed(2) + " GB" : Math.round(bytes / 1e6) + " MB";
  };
  ["r-min", "r-fmt"].forEach((id) => {
    const saved = store.get(id, null); if (saved !== null) $(id).value = saved;
    $(id).addEventListener("input", () => { store.set(id, $(id).value); showSize(); });
  });
  showSize();

  let running = null;
  $("r-cancel").addEventListener("click", () => { if (running) running.flag = true; });
  $("r-go").addEventListener("click", async () => {
    if (running) return;
    const msg = (t) => { $("r-msg").textContent = t; };
    if (!OfflineCtx) { msg("This browser cannot render audio offline."); return; }
    const minutes = Math.min(180, Math.max(1, Math.round(Number($("r-min").value) || 20)));
    $("r-min").value = minutes; showSize();
    const { sr, ch } = formatChoice();
    const fileName = `${fileBase}-${minutes}min.wav`;

    // Ask where to save first: the browser only allows the file dialog right after a click.
    let handle = null;
    if (window.showSaveFilePicker) {
      try {
        handle = await window.showSaveFilePicker({ suggestedName: fileName, types: [{ description: "WAV audio", accept: { "audio/wav": [".wav"] } }] });
      } catch (e) { if (e.name === "AbortError") return; handle = null; }
    }

    const state = { flag: false }; running = state;
    $("r-go").disabled = true; $("r-cancel").disabled = false; $("r-prog").value = 0;
    let writer = null, job = null;
    const t0 = Date.now();
    try {
      const DS = minutes * 60 * sr;                                  // the length of the file, in samples
      const Fs = Math.min(Math.round(SEAM * sr), Math.floor(DS / 4)); // the length of the end-to-start seam
      msg("Preparing …");
      job = await options.prepare({ minutes, sr, ch, seam: Fs / sr, msg });
      if (handle) {
        const w = await handle.createWritable();
        writer = { write: (x) => w.write(x), close: () => w.close(), abort: () => w.abort() };
      } else {
        const parts = [];
        writer = {
          write: (x) => { parts.push(x); },
          abort: () => { parts.length = 0; },
          close: () => {
            const a = document.createElement("a");
            a.href = URL.createObjectURL(new Blob(parts, { type: "audio/wav" })); a.download = fileName;
            document.body.appendChild(a); a.click(); a.remove();
            setTimeout(() => URL.revokeObjectURL(a.href), 60000);
          },
        };
      }
      await writer.write(wavHeader(ch, sr, DS));

      // The seam: the sound just past the end of the file is blended into the start of the file.
      // Render that piece first, then fold it in when the first chunk arrives.
      let tail = null;
      if (Fs > 0) { msg("Rendering the loop seam …"); tail = await job.renderChunk(DS, DS + Fs); }

      const step = CHUNK * sr;
      for (let a = 0; a < DS; a += step) {
        if (state.flag) throw new Error("cancelled");
        const b = Math.min(a + step, DS);
        const data = await job.renderChunk(a, b);
        if (a === 0 && tail) {
          for (let i = 0; i < Fs; i++) {
            const x = HALF_PI * (i / Fs), up = Math.sin(x), down = Math.cos(x);
            for (let k = 0; k < ch; k++) data[k][i] = data[k][i] * up + tail[k][i] * down;
          }
        }
        await writer.write(toPcm16(data));
        $("r-prog").value = b / DS;
        const done = (b / sr / 60).toFixed(1), took = Math.round((Date.now() - t0) / 1000);
        msg(`Rendered ${done} of ${minutes} minutes (${took} s so far).`);
        await new Promise((r) => setTimeout(r, 0));
      }
      await writer.close(); writer = null;
      const mb = Math.round((DS * ch * 2 + 44) / 1e6);
      msg(`Done in ${Math.round((Date.now() - t0) / 1000)} s: ${minutes} minutes, ${mb} MB. ${handle ? "The file is where you saved it." : "The file is in your Downloads folder."}`);
    } catch (err) {
      if (writer) { try { await writer.abort(); } catch (e2) { /* nothing to undo */ } }
      msg(err && err.message === "cancelled" ? "Cancelled. No file was saved." : "The render stopped: " + (err && err.message ? err.message : err));
    } finally {
      if (job && job.dispose) job.dispose();
      running = null; $("r-go").disabled = false; $("r-cancel").disabled = true;
    }
  });
}

// ---------- saved mixes ----------
// Puts the Saved mixes panel into box: save, load and delete mixes in the browser's local storage, and export
// them all to a file or import them from one. The file format is the one number-station.html writes, with the name of
// the page added, so that a file from one page is not loaded into another.
// options: store, page (a short name), fileName, sliders / selects / checks (lists of element ids).
function mountMixes(box, options) {
  const { store, page, fileName } = options;
  const sliders = options.sliders || [], selects = options.selects || [], checks = options.checks || [];
  box.innerHTML = `<div class="layer">
    <div class="row"><label for="p-list">Load a mix</label><select id="p-list" style="flex:1"></select><button id="p-delete">Delete</button></div>
    <div class="row"><label for="p-name">Save as</label><input type="text" id="p-name" maxlength="40" placeholder="Name for this mix" style="flex:1"><button id="p-save">Save</button></div>
    <div class="row"><label>Move to a file</label><button id="p-export">Export all</button><button id="p-import">Import</button><input type="file" id="p-import-in" accept=".json,application/json" style="display:none"></div>
    <p class="note" id="p-msg" style="margin-bottom:0" role="status">A saved mix remembers every slider and choice on this page. Exporting writes every mix to one file, and importing adds the mixes from such a file.</p>
  </div>`;
  const say = (text) => { $("p-msg").textContent = text; };
  const load = () => { try { const m = JSON.parse(store.get("presets", "{}")); return m && typeof m === "object" ? m : {}; } catch (e) { return {}; } };
  const keep = (m) => store.set("presets", JSON.stringify(m));

  const current = () => {
    const values = {}, flags = {};
    sliders.concat(selects).forEach((id) => { values[id] = $(id).value; });
    checks.forEach((id) => { flags[id] = $(id).checked; });
    return { values, checks: flags };
  };
  const clean = (m) => { // only the known ids and plain values: the file may come from anywhere
    if (!m || typeof m !== "object") return null;
    const out = { values: {}, checks: {} };
    sliders.forEach((id) => {
      const v = Number(m.values && m.values[id]);
      if (m.values && m.values[id] !== "" && Number.isFinite(v)) out.values[id] = Math.min(Number($(id).max), Math.max(Number($(id).min), v));
    });
    selects.forEach((id) => {
      const v = m.values && m.values[id];
      if (typeof v === "string" && Array.from($(id).options).some((o) => o.value === v)) out.values[id] = v;
    });
    checks.forEach((id) => { if (m.checks && typeof m.checks[id] === "boolean") out.checks[id] = m.checks[id]; });
    return out;
  };
  const apply = (m) => {
    for (const id in m.values) {
      $(id).value = m.values[id];
      $(id).dispatchEvent(new Event(selects.includes(id) ? "change" : "input", { bubbles: true }));
    }
    for (const id in m.checks) { $(id).checked = m.checks[id]; $(id).dispatchEvent(new Event("change", { bubbles: true })); }
  };
  const refresh = (selected) => {
    const mixes = load(), sel = $("p-list");
    sel.innerHTML = "";
    const first = document.createElement("option");
    first.value = ""; first.textContent = Object.keys(mixes).length ? "Choose a saved mix" : "No saved mixes yet";
    sel.appendChild(first);
    Object.keys(mixes).sort().forEach((name) => { const o = document.createElement("option"); o.value = name; o.textContent = name; sel.appendChild(o); });
    if (selected && mixes[selected]) sel.value = selected;
  };
  refresh();

  $("p-save").addEventListener("click", () => {
    const name = $("p-name").value.trim().slice(0, 40);
    if (!name) { say("Type a name first."); return; }
    const mixes = load(), replacing = name in mixes;
    mixes[name] = current(); keep(mixes); refresh(name);
    say((replacing ? "Replaced the mix " : "Saved the mix ") + name + ".");
  });
  $("p-list").addEventListener("change", () => {
    const name = $("p-list").value; if (!name) return;
    const m = clean(load()[name]); if (!m) return;
    apply(m); $("p-name").value = name; say("Loaded " + name + ".");
  });
  $("p-delete").addEventListener("click", () => {
    const name = $("p-list").value;
    if (!name) { say("Choose a mix to delete first."); return; }
    if (!confirm("Delete the mix " + name + "?")) return;
    const mixes = load(); delete mixes[name]; keep(mixes); refresh();
    say("Deleted " + name + ".");
  });
  $("p-export").addEventListener("click", () => {
    const mixes = load();
    mixes["(current settings)"] = current();
    const blob = new Blob([JSON.stringify({ drone_mixer: 1, page, mixes }, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = fileName;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    say("Saved all mixes to " + fileName + " in your Downloads folder.");
  });
  $("p-import").addEventListener("click", () => $("p-import-in").click());
  $("p-import-in").addEventListener("change", async (e) => {
    const f = e.target.files[0]; e.target.value = ""; if (!f) return;
    try {
      const data = JSON.parse(await f.text());
      if (!data || data.drone_mixer !== 1 || typeof data.mixes !== "object") throw new Error("not a mix file");
      if (data.page !== page) { say(data.page ? `That file is from the ${data.page} page, not this one.` : "That file is from the number station page, not this one."); return; }
      const mixes = load(); let n = 0;
      Object.keys(data.mixes).slice(0, 200).forEach((name) => {
        const m = clean(data.mixes[name]);
        if (m && name.trim()) { mixes[name.trim().slice(0, 40)] = m; n++; }
      });
      keep(mixes); refresh();
      say(`Imported ${n} mix${n === 1 ? "" : "es"} from ${f.name}.`);
    } catch (err) { say("That file is not a Drone Mixer file."); }
  });
}
