// Smoke test for hacker.html in headless Chrome: loads, starts, decodes the clips, plays every event once.
// usage: node hacker-smoke.mjs
import { chromium } from "playwright-core";
const url = new URL("../hacker.html", import.meta.url).href;
const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--autoplay-policy=no-user-gesture-required"] });
const page = await (await browser.newContext()).newPage();
const problems = [];
page.on("pageerror", (e) => problems.push("PAGEERROR " + e.message));
page.on("console", (m) => { if (["error", "warning"].includes(m.type())) problems.push(m.type() + ": " + m.text()); });
await page.goto(url);
await page.click("#start");
await page.waitForFunction(() => document.getElementById("start").textContent === "Stop sound", null, { timeout: 30000 });
const r = await page.evaluate(async () => {
  const out = { clips: Object.keys(mx.clips).length, expected: Object.keys(window.SAMPLES).length, state: mx.ctx.state };
  // measure the output of the master gain while every event plays
  const an = mx.ctx.createAnalyser(); an.fftSize = 2048; mx.master.connect(an);
  for (const ev of S.events) mx.playEvent(ev);
  const peaks = [];
  for (let i = 0; i < 8; i++) {
    await new Promise((r) => setTimeout(r, 250));
    const d = new Float32Array(an.fftSize); an.getFloatTimeDomainData(d);
    peaks.push(Math.max(...d.map(Math.abs)).toFixed(3));
  }
  out.peaks = peaks;
  return out;
});
// stop, start, stop, start: the state must follow, and nothing may be built twice
const before = await page.evaluate(() => ({ layers: Object.keys(mx.layerNodes).length, drift: mx.drifting }));
const states = [];
for (let i = 0; i < 4; i++) {
  await page.click("#start");
  await page.waitForFunction((want) => document.getElementById("start").textContent === want, i % 2 === 0 ? "Start sound" : "Stop sound", { timeout: 5000 });
  states.push(await page.evaluate(() => ({ ctx: mx.ctx.state, started: mx.started, now: !document.getElementById("e-modem-now").disabled })));
}
const after = await page.evaluate(() => ({ layers: Object.keys(mx.layerNodes).length, drift: mx.drifting }));
const toggleOk = states.every((s, i) => (i % 2 === 0 ? s.ctx === "suspended" && !s.started && !s.now : s.ctx === "running" && s.started && s.now))
  && before.layers === after.layers && before.drift === after.drift;
r.toggle = toggleOk ? "ok" : { states, before, after };
console.log(JSON.stringify(r));
console.log("problems:", problems.length ? problems : "none");
await browser.close();
process.exit(problems.length || r.clips !== r.expected || r.state !== "running" || r.toggle !== "ok" ? 1 : 0);
