// Render a page with only the named layers (at slider 40) and events (volume 40, how-often 80) on, for loudness checks.
// usage: node solo-render.mjs PAGE.html OUT_WAV MINUTES ID[,ID...]
import { chromium } from "playwright-core";
const [page_file, out, minutes, id] = process.argv.slice(2);
const browser = await chromium.launch({ channel: "chrome", headless: true });
const page = await (await browser.newContext({ acceptDownloads: true })).newPage();
const problems = [];
page.on("pageerror", (e) => problems.push("PAGEERROR " + e.message));
page.on("console", (m) => { if (["error", "warning"].includes(m.type())) problems.push(m.type() + ": " + m.text()); });
await page.addInitScript(() => { window.showSaveFilePicker = undefined; });
await page.goto(new URL("../" + page_file, import.meta.url).href);
await page.evaluate((ids) => document.querySelectorAll("input[type=range]").forEach((e) => {
  const base = e.id.replace(/-f$/, ""), isOften = e.id.endsWith("-f");
  if (!/^[cdenx]-/.test(e.id) || e.id.endsWith("colour")) return;
  e.value = ids.includes(base) ? (isOften ? 80 : 40) : (isOften ? e.value : 0);
  e.dispatchEvent(new Event("input", { bubbles: true }));
}), id.split(","));
await page.fill("#r-min", minutes);
const dl = page.waitForEvent("download", { timeout: 280000 });
await page.click("#r-go");
await (await dl).saveAs(out);
console.log("message:", await page.textContent("#r-msg"), "problems:", problems.length ? problems : "none");
await browser.close();
