// Saved-mix test for hacker.html, camp.html and mixer.html: save, change, load, export, delete, import, a file from another
// page, and the mixes surviving a reload. usage: node mixes-test.mjs
import { chromium } from "playwright-core";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "mixes-"));
const browser = await chromium.launch({ channel: "chrome", headless: true });
const results = {}; let failed = false;
const PAGES = {
  hacker: { file: "hacker.html", slider: "d-hum", other: "camp", select: ["hum-hz", "50", "60"] },
  camp: { file: "camp.html", slider: "c-wind", other: "hacker", select: ["m-season", "winter", "autumn"], check: ["m-night", false, true] },
  mixer: { file: "mixer.html", slider: "c-wind", other: "camp", select: ["m-season", "winter", "autumn"], check: ["m-night", false, true] },
};
for (const [name, p] of Object.entries(PAGES)) {
  const url = new URL("../" + p.file, import.meta.url).href;
  const page = await (await browser.newContext({ acceptDownloads: true })).newPage();
  const problems = [];
  page.on("pageerror", (e) => problems.push(e.message));
  page.on("console", (m) => { if (["error", "warning"].includes(m.type())) problems.push(m.text()); });
  page.on("dialog", (d) => d.accept());
  await page.goto(url);
  const set = (id, v) => page.evaluate(([id, v]) => { const e = document.getElementById(id); e.value = v; e.dispatchEvent(new Event(e.tagName === "SELECT" ? "change" : "input", { bubbles: true })); }, [id, v]);
  const get = (id) => page.evaluate((id) => document.getElementById(id).value, id);
  const setCheck = (id, v) => page.evaluate(([id, v]) => { const e = document.getElementById(id); e.checked = v; e.dispatchEvent(new Event("change", { bubbles: true })); }, [id, v]);
  const msg = () => page.textContent("#p-msg");
  const ok = {};
  await set(p.slider, 77); await set(p.select[0], p.select[1]); if (p.check) await setCheck(p.check[0], p.check[1]);
  await page.fill("#p-name", "one"); await page.click("#p-save");
  ok.saved = (await msg()).startsWith("Saved the mix one");
  await set(p.slider, 10); await set(p.select[0], p.select[2]); if (p.check) await setCheck(p.check[0], p.check[2]);
  await page.selectOption("#p-list", "one");
  ok.loaded = (await get(p.slider)) === "77" && (await get(p.select[0])) === p.select[1]
    && (!p.check || (await page.evaluate((id) => document.getElementById(id).checked, p.check[0])) === p.check[1])
    && (await page.textContent("#" + p.slider + "-o")).length > 0;
  const dl = page.waitForEvent("download"); await page.click("#p-export");
  const file = path.join(dir, name + ".json"); await (await dl).saveAs(file);
  const data = JSON.parse(fs.readFileSync(file, "utf8"));
  ok.exported = data.drone_mixer === 1 && data.page === name && "one" in data.mixes && "(current settings)" in data.mixes;
  await page.selectOption("#p-list", "one"); await page.click("#p-delete");
  ok.deleted = (await page.$$eval("#p-list option", (o) => o.map((x) => x.value))).join() === "";
  await page.setInputFiles("#p-import-in", file);
  await page.waitForFunction(() => /^Imported/.test(document.getElementById("p-msg").textContent));
  ok.imported = (await page.$$eval("#p-list option", (o) => o.map((x) => x.value))).includes("one");
  const wrong = path.join(dir, "wrong.json"); fs.writeFileSync(wrong, JSON.stringify({ drone_mixer: 1, page: p.other, mixes: { x: { values: {}, checks: {} } } }));
  await page.setInputFiles("#p-import-in", wrong);
  await page.waitForFunction(() => /not this one/.test(document.getElementById("p-msg").textContent));
  const junk = path.join(dir, "junk.json"); fs.writeFileSync(junk, "{not json");
  await page.setInputFiles("#p-import-in", junk);
  await page.waitForFunction(() => /not a Drone Mixer file/.test(document.getElementById("p-msg").textContent));
  ok.rejected = !(await page.$$eval("#p-list option", (o) => o.map((x) => x.value))).includes("x");
  await page.reload();
  ok.persisted = (await page.$$eval("#p-list option", (o) => o.map((x) => x.value))).includes("one");
  ok.noErrors = problems.length === 0; if (problems.length) ok.problems = problems;
  results[name] = ok;
  if (Object.values(ok).some((v) => v === false)) failed = true;
  await page.close();
}
console.log(JSON.stringify(results));
await browser.close();
process.exit(failed ? 1 : 0);
