// Render a WAV from hacker.html or camp.html in headless Chrome, for the seam check in analyze.py.
// usage: node render-page.mjs PAGE.html OUT_WAV MINUTES [busy] [FORMAT]
// FORMAT is a value of the format list, such as 22050-1 or 44100-2.
// "busy" sets every how-often slider to 80, so that many sounds cross the chunk edges.
import { chromium } from "playwright-core";
const [page_file, out, minutes, busy, format] = process.argv.slice(2);
const url = new URL("../" + page_file, import.meta.url).href;
const browser = await chromium.launch({ channel: "chrome", headless: true });
const context = await browser.newContext({ acceptDownloads: true });
const page = await context.newPage();
const problems = [];
page.on("pageerror", (e) => problems.push("PAGEERROR " + e.message));
page.on("console", (m) => { if (["error", "warning"].includes(m.type())) problems.push(m.type() + ": " + m.text()); });
await page.addInitScript(() => { window.showSaveFilePicker = undefined; });
// SEED=1234 makes Math.random repeatable, so that two renders of the same page give the same file byte for byte.
if (process.env.SEED) await page.addInitScript((seed) => {
  let a = seed >>> 0;
  Math.random = () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}, Number(process.env.SEED));
await page.goto(url);
if (busy) await page.evaluate(() => document.querySelectorAll("input[type=range]").forEach((e) => {
  if (e.id.endsWith("-f")) { e.value = 80; e.dispatchEvent(new Event("input", { bubbles: true })); }
}));
await page.fill("#r-min", minutes);
if (format) await page.selectOption("#r-fmt", format);
const dl = page.waitForEvent("download", { timeout: 280000 });
dl.catch(() => {});
await page.click("#r-go");
try { const d = await dl; await d.saveAs(out); } catch (e) { console.log("NO DOWNLOAD:", e.message.split("\n")[0]); }
console.log("page message:", await page.textContent("#r-msg"));
console.log("problems:", problems.length ? problems : "none");
await browser.close();
process.exit(problems.length ? 1 : 0);
