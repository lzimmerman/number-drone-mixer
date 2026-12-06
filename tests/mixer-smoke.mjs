// Smoke test for mixer.html in headless Chrome: loads with every volume at zero, starts, raises one sound from each
// group, plays every event once, and stops and starts again.
// usage: node mixer-smoke.mjs
import { chromium } from "playwright-core";
const url = new URL("../mixer.html", import.meta.url).href;
const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--autoplay-policy=no-user-gesture-required"] });
const page = await (await browser.newContext()).newPage();
const problems = [];
page.on("pageerror", (e) => problems.push("PAGEERROR " + e.message));
page.on("console", (m) => { if (["error", "warning"].includes(m.type())) problems.push(m.type() + ": " + m.text()); });
await page.goto(url);
const start = await page.evaluate(() => ({
  layers: layers.length, events: events.length, groups: [...new Set(layers.concat(events).map((s) => s.group))].length,
  allZero: layers.concat(events).every((s) => document.getElementById(s.id).value === "0"),
  clash: layers.concat(events).length - new Set(layers.concat(events).map((s) => s.id)).size,
}));
await page.click("#start");
await page.waitForFunction(() => document.getElementById("start").textContent === "Stop sound", null, { timeout: 30000 });
const r = await page.evaluate(async () => {
  for (const id of ["c-wind", "c-crickets", "d-room", "d-static", "c-music", "c-firerec", "n-hum", "n-buzz", "x-ac"]) { const el = document.getElementById(id); el.value = 40; el.dispatchEvent(new Event("input", { bubbles: true })); }
  const an = mx.ctx.createAnalyser(); an.fftSize = 2048; mx.master.connect(an);
  for (const ev of events) mx.playEvent(ev);
  const peaks = [];
  for (let i = 0; i < 8; i++) {
    await new Promise((r) => setTimeout(r, 250));
    const d = new Float32Array(an.fftSize); an.getFloatTimeDomainData(d);
    peaks.push(Math.max(...d.map(Math.abs)));
  }
  return { state: mx.ctx.state, clips: Object.keys(clips).length, peak: Math.max(...peaks).toFixed(3) };
});
const states = [];
for (let i = 0; i < 2; i++) {
  await page.click("#start");
  await page.waitForFunction((want) => document.getElementById("start").textContent === want, i % 2 === 0 ? "Start sound" : "Stop sound", { timeout: 5000 });
  states.push(await page.evaluate(() => mx.ctx.state));
}
// group volume: the master output must fall when the fire group is turned to zero, and the layers must follow
const grp = await page.evaluate(async () => {
  const levelOf = (id) => mx.layerNodes[id].level.gain.value;
  const before = levelOf("c-firerec");
  const g = document.getElementById("grp-fire"); g.value = 0; g.dispatchEvent(new Event("input", { bubbles: true }));
  await new Promise((r) => setTimeout(r, 600));
  const zero = levelOf("c-firerec");
  g.value = 100; g.dispatchEvent(new Event("input", { bubbles: true }));
  await new Promise((r) => setTimeout(r, 600));
  return { before, zero, back: levelOf("c-firerec"), other: levelOf("c-wind") };
});
const groupOk = grp.before > 0.01 && grp.zero < 0.001 && Math.abs(grp.back - grp.before) < 0.002 && grp.other > 0.01;
// sleep timer: a 3 second timer (an option added for the test) fades the sound and stops it
const sleep = await page.evaluate(async () => {
  const sel = document.getElementById("sleep"); const o = document.createElement("option"); o.value = "0.05"; o.textContent = "3 s"; sel.appendChild(o);
  sel.value = "0.05"; sel.dispatchEvent(new Event("change", { bubbles: true }));
  await new Promise((r) => setTimeout(r, 5500));
  return { state: mx.ctx.state, button: document.getElementById("start").textContent, msg: document.getElementById("sleep-left").textContent };
});
const sleepOk = sleep.state === "suspended" && sleep.button === "Start sound" && /timer/.test(sleep.msg);
console.log(JSON.stringify({ start, ...r, toggle: states, grp, groupOk, sleep, sleepOk }));
console.log("problems:", problems.length ? problems : "none");
await browser.close();
const ok = !problems.length && start.allZero && !start.clash && r.state === "running" && Number(r.peak) > 0.02 && r.clips === 28 && states[0] === "suspended" && states[1] === "running" && groupOk && sleepOk;
process.exit(ok ? 0 : 1);
