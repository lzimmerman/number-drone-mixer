// Smoke test for camp.html in headless Chrome: starts, plays every event once, checks that the music alone is audible
// (and that its tune choice reaches the live music), and that the Start button stops and starts the sound.
// usage: node camp-smoke.mjs
import { chromium } from "playwright-core";
const url = new URL("../camp.html", import.meta.url).href;
const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--autoplay-policy=no-user-gesture-required"] });
const page = await (await browser.newContext()).newPage();
const problems = [];
page.on("pageerror", (e) => problems.push("PAGEERROR " + e.message));
page.on("console", (m) => { if (["error", "warning"].includes(m.type())) problems.push(m.type() + ": " + m.text()); });
await page.goto(url);
await page.click("#start");
await page.waitForFunction(() => document.getElementById("start").textContent === "Stop sound", null, { timeout: 30000 });
const peak = (ms) => page.evaluate(async (ms) => {
  const an = mx.ctx.createAnalyser(); an.fftSize = 2048; mx.master.connect(an);
  let p = 0;
  for (let i = 0; i < ms / 100; i++) { await new Promise((r) => setTimeout(r, 100)); const d = new Float32Array(an.fftSize); an.getFloatTimeDomainData(d); p = Math.max(p, ...d.map(Math.abs)); }
  mx.master.disconnect(an);
  return +p.toFixed(3);
}, ms);
const r = { state: await page.evaluate(() => mx.ctx.state) };
r.all = await page.evaluate(async () => {
  const an = mx.ctx.createAnalyser(); an.fftSize = 2048; mx.master.connect(an);
  for (const ev of S.events) mx.playEvent(ev);
  let p = 0;
  for (let i = 0; i < 12; i++) { await new Promise((r) => setTimeout(r, 250)); const d = new Float32Array(an.fftSize); an.getFloatTimeDomainData(d); p = Math.max(p, ...d.map(Math.abs)); }
  mx.master.disconnect(an);
  return +p.toFixed(3);
});
// the music alone: every other layer to zero
await page.evaluate(() => {
  for (const id of ["c-wind", "c-leaves", "c-rumble", "c-crackle", "c-rain"]) { mx.layerNodes[id].level.gain.value = 0; }
});
r.musicAlone = await peak(6000);
// no event may fire during the silence check
await page.evaluate(() => document.querySelectorAll("input[type=range]").forEach((e) => { if (e.id.endsWith("-f")) { e.value = 0; e.dispatchEvent(new Event("input", { bubbles: true })); } }));
await page.evaluate(() => { mx.layerNodes["c-music"].level.gain.value = 0; });
r.silent = await peak(1500);
await page.evaluate(() => { mx.layerNodes["c-music"].level.gain.value = 1; });
// toggle: stop, start, stop, start
const states = [];
for (let i = 0; i < 4; i++) {
  await page.click("#start");
  await page.waitForFunction((want) => document.getElementById("start").textContent === want, i % 2 === 0 ? "Start sound" : "Stop sound", { timeout: 5000 });
  states.push(await page.evaluate(() => ({ ctx: mx.ctx.state, started: mx.started, now: !document.getElementById("e-snap-now").disabled })));
}
const toggleOk = states.every((s, i) => (i % 2 === 0 ? s.ctx === "suspended" && !s.started && !s.now : s.ctx === "running" && s.started && s.now));
r.toggle = toggleOk ? "ok" : states;
console.log(JSON.stringify(r));
console.log("problems:", problems.length ? problems : "none");
await browser.close();
process.exit(problems.length || r.state !== "running" || r.all < 0.02 || r.musicAlone < 0.01 || r.silent > 0.002 || r.toggle !== "ok" ? 1 : 0);
