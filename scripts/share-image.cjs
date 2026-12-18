#!/usr/bin/env node
/* Renders social/share-source.html to social/share.png (1200 x 630), the
   Open Graph image for the preview page. Usage: npm run share-image */
const path = require("path");
const { chromium } = require("playwright");
const { start } = require("./serve.cjs");

(async () => {
  const server = await start(0);
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
  await page.goto(`http://127.0.0.1:${server.address().port}/social/share-source.html`, { waitUntil: "networkidle" });
  await page.evaluate(() => document.fonts.ready);
  const out = path.join(__dirname, "..", "social", "share.png");
  await page.screenshot({ path: out, clip: { x: 0, y: 0, width: 1200, height: 630 } });
  await browser.close();
  server.close();
  console.log("Wrote", out);
})();
