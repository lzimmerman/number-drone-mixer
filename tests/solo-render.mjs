// Render a page with only the named layer (at slider 40) or event (how-often 80) on, for loudness checks.
// usage: node solo-render.mjs PAGE.html OUT_WAV MINUTES ID
import { chromium } from "playwright-core";
const [page_file, out, minutes, id] = process.argv.slice(2);
const browser = await chromium.launch({ channel: "chrome", headless: true });
const page = await (await browser.newContext({ acceptDownloads: true })).newPage();
const problems = [];
page.on("pageerror", (e) => problems.push("PAGEERROR " + e.message));
page.on("console", (m) => { if (["error", "warning"].includes(m.type())) problems.push(m.type() + ": " + m.text()); });
await page.addInitScript(() => { window.showSaveFilePicker = undefined; });
await page.goto(new URL("../" + page_file, import.meta.url).href);
await page.evaluate((id) => document.querySelectorAll("input[type=range]").forEach((e) => {
  const want = e.id === id ? 40 : e.id === id + "-f" ? 80 : (e.id.startsWith("c-") && !e.id.endsWith("colour")) || (e.id.startsWith("e-") && !e.id.endsWith("-f")) ? 0 : null;
  if (e.id.startsWith("e-") && e.id === id) e.value = 40;
  else if (want !== null) e.value = want;
  else return;
  e.dispatchEvent(new Event("input", { bubbles: true }));
}), id);
await page.fill("#r-min", minutes);
const dl = page.waitForEvent("download", { timeout: 280000 });
await page.click("#r-go");
await (await dl).saveAs(out);
console.log("message:", await page.textContent("#r-msg"), "problems:", problems.length ? problems : "none");
await browser.close();
