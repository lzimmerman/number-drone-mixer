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
await page.waitForFunction(() => document.getElementById("start").textContent === "Sound is on", null, { timeout: 30000 });
const r = await page.evaluate(async () => {
  const out = { clips: Object.keys(buffers).length, expected: Object.keys(SAMPLES).length, state: ctx.state };
  // measure the output of the master gain while every event plays
  const an = ctx.createAnalyser(); an.fftSize = 2048; master.connect(an);
  for (const ev of EVENTS) playEvent(ev);
  const peaks = [];
  for (let i = 0; i < 8; i++) {
    await new Promise((r) => setTimeout(r, 250));
    const d = new Float32Array(an.fftSize); an.getFloatTimeDomainData(d);
    peaks.push(Math.max(...d.map(Math.abs)).toFixed(3));
  }
  out.peaks = peaks;
  return out;
});
console.log(JSON.stringify(r));
console.log("problems:", problems.length ? problems : "none");
await browser.close();
process.exit(problems.length || r.clips !== r.expected || r.state !== "running" ? 1 : 0);
