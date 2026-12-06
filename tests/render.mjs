// Render a drone-mixer WAV in headless Chrome, with one audio file on track 1 and the generated sounds off.
// usage: node render.mjs AUDIO_FILE OUT_WAV MINUTES [XFADE_SECONDS]
import { chromium } from "playwright-core";
import { fileURLToPath } from "node:url";
const [audio, out, minutes, xfade] = process.argv.slice(2);
const page_url = new URL("../number-station.html", import.meta.url).href;
const browser = await chromium.launch({ channel: "chrome", headless: true });
const ctx = await browser.newContext({ acceptDownloads: true });
const page = await ctx.newPage();
page.on("pageerror", (e) => console.log("PAGEERROR", e.message));
await page.addInitScript(() => { window.showSaveFilePicker = undefined; });
await page.goto(page_url);
await page.setInputFiles("#t0-in", audio);
await page.waitForFunction(() => /\(\d+:\d\d\)/.test(document.getElementById("t0-file").textContent), null, { timeout: 280000 });
await page.evaluate((x) => {
  const set = (id, v) => { const e = document.getElementById(id); e.value = v; e.dispatchEvent(new Event("input", { bubbles: true })); };
  document.querySelectorAll('input[type=range]').forEach((e) => { if (e.id.startsWith("g-")) set(e.id, 0); });
  set("t0", 100); set("t0-lp", 0);
  if (x) set("xfade", x);
}, xfade || "");
await page.fill("#r-min", minutes);
const dl = page.waitForEvent("download", { timeout: 240000 });
dl.catch(() => {});
await page.click("#r-go");
try { const d = await dl; await d.saveAs(out); }
catch (e) { console.log("NO DOWNLOAD:", e.message.split("\n")[0]); }
console.log("page message:", await page.textContent("#r-msg"));
await browser.close();
