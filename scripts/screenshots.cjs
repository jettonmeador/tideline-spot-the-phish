#!/usr/bin/env node
/* Screenshots of every screen at laptop (1366) and phone (390) widths, for review.
   Usage: node scripts/screenshots.cjs [outDir] [filter] */
const path = require("path");
const fs = require("fs");
const { chromium } = require("playwright");
const { start } = require("./serve.cjs");

const OUT = path.resolve(process.argv[2] || path.join(__dirname, "..", "screenshots"));
const FILTER = process.argv[3] || "";
const SHOTS = [
  ["welcome", "index.html?preview=1&screen=welcome"],
  ...[1, 2, 3, 4, 5].map((n) => [`story-${n}`, `index.html?screen=story-${n}`]),
  ...[1, 2, 3, 4, 5, 6].map((n) => [`tells-${n}`, `index.html?screen=tells-${n}`]),
  ["inbox-empty", "index.html?screen=inbox"],
  ["inbox-open", "index.html?screen=inbox&open=e1"],
  ["inbox-answered", "index.html?screen=inbox&sorted=2&open=e1&answer=R"],
  ["inbox-wrong", "index.html?screen=inbox&sorted=3&open=e6&answer=S"],
  ["inbox-done", "index.html?screen=inbox&sorted=8&open=e8"],
  ["check-1", "index.html?screen=check-1"],
  ["check-2-answered", "index.html?screen=check-2&quiz=1,0"],
  ["results-pass", "index.html?screen=results&quiz=1,2,3,0,1,0"],
  ["results-fail", "index.html?screen=results&quiz=1,2,0,0,0,0"],
  ["harness", "harness/index.html"],
  ["harness-running", "harness/index.html?autolaunch=1", 1500],
  ["manager", "manager.html"],
];

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const server = await start(0);
  const base = `http://127.0.0.1:${server.address().port}/`;
  const browser = await chromium.launch();
  for (const [w, h, tag] of [[1366, 768, "laptop"], [390, 844, "phone"]]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, hasTouch: tag === "phone", isMobile: tag === "phone" });
    const page = await ctx.newPage();
    page.on("pageerror", (e) => console.log("PAGE ERROR", e.message));
    for (const [name, url, wait = 250] of SHOTS) {
      if (FILTER && !name.includes(FILTER)) continue;
      await page.goto(base + url, { waitUntil: "networkidle" });
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(wait);
      const file = path.join(OUT, `${tag}-${name}.png`);
      await page.screenshot({ path: file, fullPage: true });
    }
    await ctx.close();
  }
  await browser.close();
  server.close();
  console.log("Saved to", OUT);
})();
