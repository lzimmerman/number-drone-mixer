// Phone-width check: no page may be wider than the screen (the right side must not run off it).
// Loads each page at three phone widths and lists any element that reaches past the right edge.
// usage: node mobile-layout.mjs
import { chromium } from "playwright-core";
const browser = await chromium.launch({ channel: "chrome", headless: true });
let failed = false;
for (const width of [320, 375, 414]) {
  for (const name of ["index", "number-station", "hacker", "camp", "mixer"]) {
    const page = await (await browser.newContext({ viewport: { width, height: 800 }, isMobile: true, hasTouch: true })).newPage();
    await page.goto(new URL(`../${name}.html`, import.meta.url).href);
    const r = await page.evaluate(() => {
      // a phone's voice list has very long names, so every dropdown gets one
      document.querySelectorAll("select").forEach((s) => { const o = document.createElement("option"); o.textContent = "Samantha Enhanced Premium (English (United States)) with a very long extra name"; s.appendChild(o); });
      const vw = document.documentElement.clientWidth, over = [];
      document.querySelectorAll("body *").forEach((e) => {
        const b = e.getBoundingClientRect();
        if (b.width && getComputedStyle(e).display !== "none" && b.right > vw + 1) over.push(e.tagName.toLowerCase() + (e.id ? "#" + e.id : ""));
      });
      return { scroll: document.documentElement.scrollWidth, vw, over };
    });
    const ok = r.scroll <= r.vw && r.over.length === 0;
    if (!ok) { failed = true; console.log(`FAIL ${name} at ${width}: page is ${r.scroll} wide; past the edge: ${r.over.slice(0, 8).join(", ")}`); }
    await page.close();
  }
}
console.log(failed ? "overflow found" : "no page is wider than the screen at 320, 375 and 414 px");
await browser.close();
process.exit(failed ? 1 : 0);
