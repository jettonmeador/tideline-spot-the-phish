#!/usr/bin/env node
/* The upload package and the public preview page.
   - The zip matches the source (so it was rebuilt after the last change).
   - Nothing in the zip reaches outside the package: no tracking, no remote
     fonts or scripts, no preview-only tags or links. Checked in the files and
     again in a real browser, which records every request the module makes.
   - The preview page has its footer, Open Graph tags and share image.
   - Every HTML page in the repository carries a robots noindex tag.
   Usage: node tests/package.test.cjs (after npm run build) */
const os = require("os");
const { execFileSync } = require("child_process");
const http = require("http");
const { chromium } = require("playwright");
const { assert, fs, path, ROOT, runner } = require("./lib.cjs");
const { forPackage } = require("../scripts/package-filter.cjs");
const { start } = require("../scripts/serve.cjs");

const ZIP = path.join(ROOT, "dist", "spot-the-phish-scorm12.zip");
const PAGES_URL = "https://jettonmeador.github.io/tideline-spot-the-phish/";
const NOINDEX = /<meta name="robots" content="noindex, nofollow">/;

/* Links the module may contain as plain text: XML/SVG namespace names (never
   fetched), the font licence, and the practice emails' fake addresses on
   reserved .example and .test domains (shown, never opened). */
function allowedUrl(u) {
  const host = new URL(u).hostname;
  return (
    /^http:\/\/www\.w3\.org\//.test(u) ||
    /^http:\/\/www\.(imsproject|imsglobal|adlnet)\.org\/xsd\//.test(u) ||
    host.endsWith(".example") ||
    host.endsWith(".test")
  );
}

function htmlFiles(dir) {
  const skip = new Set(["node_modules", "test-results", "screenshots", "dist", ".git"]);
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
    if (skip.has(d.name)) return [];
    const abs = path.join(dir, d.name);
    if (d.isDirectory()) return htmlFiles(abs);
    return d.name.endsWith(".html") ? [abs] : [];
  });
}

(async () => {
  const { check, count } = runner("Upload package and preview page");
  assert(fs.existsSync(ZIP), "run npm run build first");
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "stp-zip-"));
  execFileSync("unzip", ["-q", ZIP, "-d", tmp]);
  const files = execFileSync("unzip", ["-Z1", ZIP], { encoding: "utf8" }).trim().split("\n");
  const text = files.filter((f) => /\.(html|css|js|xml|svg)$/.test(f));

  await check("the zip is up to date with the source files", () => {
    for (const f of files) {
      if (f === "imsmanifest.xml") continue;
      const want = forPackage(f, fs.readFileSync(path.join(ROOT, f)));
      assert(want.equals(fs.readFileSync(path.join(tmp, f))), `${f} differs: run npm run build`);
    }
  });

  await check("the zip leaves out preview-only tags and links", () => {
    const html = fs.readFileSync(path.join(tmp, "index.html"), "utf8");
    assert(!/og:|twitter:/.test(html), "Open Graph tags in the package");
    assert(!/manager\.html|dist\/|\.zip/.test(html), "links to the guide or the zip in the package");
    assert(!files.some((f) => /^(manager|social|harness|tests|scripts|node_modules)\b/.test(f)), "non-module files in the zip");
  });

  await check("no web address in the package points outside it, except namespaces and practice addresses", () => {
    const bad = [];
    for (const f of text) {
      const src = fs.readFileSync(path.join(tmp, f), "utf8");
      for (const m of src.matchAll(/https?:\/\/[^\s"'`)<>\\]+/g)) if (!allowedUrl(m[0].replace(/[.,]$/, ""))) bad.push(`${f}: ${m[0]}`);
    }
    assert.deepStrictEqual(bad, []);
  });

  await check("no tracking or network code: no fetch, beacons, sockets, analytics, @import or remote scripts", () => {
    const pattern = /\bfetch\(|XMLHttpRequest|sendBeacon|WebSocket|EventSource|gtag|google-analytics|googletagmanager|analytics|@import|<script[^>]+src="(https?:)?\/\/|<iframe/i;
    const hits = text.filter((f) => pattern.test(fs.readFileSync(path.join(tmp, f), "utf8")));
    assert.deepStrictEqual(hits, []);
  });

  await check("fonts ship in the package with their licences", () => {
    for (const f of ["fraunces-latin.woff2", "fraunces-italic-latin.woff2", "inter-latin.woff2", "OFL-Fraunces.txt", "OFL-Inter.txt"]) {
      assert(files.includes(`assets/fonts/${f}`), `missing assets/fonts/${f}`);
    }
  });

  await check("every file in the zip is used by the module (apart from the manifest and font licences)", () => {
    const code = text.filter((f) => f !== "imsmanifest.xml").map((f) => fs.readFileSync(path.join(tmp, f), "utf8")).join("\n");
    const unused = files.filter((f) => f !== "imsmanifest.xml" && f !== "index.html" && !/^assets\/fonts\/OFL-/.test(f) && !code.includes(path.posix.basename(f)));
    assert.deepStrictEqual(unused, []);
  });

  // Serve only the unzipped package and record every request the browser makes.
  const pkgServer = http.createServer((req, res) => {
    const p = path.join(tmp, decodeURIComponent(new URL(req.url, "http://x").pathname));
    if (!p.startsWith(tmp) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
    const type = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".svg": "image/svg+xml", ".woff2": "font/woff2" }[path.extname(p)] || "application/octet-stream";
    res.writeHead(200, { "Content-Type": type });
    fs.createReadStream(p).pipe(res);
  });
  await new Promise((r) => pkgServer.listen(0, "127.0.0.1", r));
  const pkgBase = `http://127.0.0.1:${pkgServer.address().port}/`;
  const browser = await chromium.launch();

  await check("in a browser, the package makes no request outside itself and its fonts load", async () => {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    const outside = [];
    const missing = [];
    page.on("request", (r) => { if (!r.url().startsWith(pkgBase) && !r.url().startsWith("data:")) outside.push(r.url()); });
    page.on("response", (r) => { if (r.status() >= 400) missing.push(r.url()); });
    for (const screen of ["", "?screen=story-3", "?screen=tells-3", "?screen=inbox&open=e5", "?screen=results&quiz=1,2,3,0,1,0"]) {
      await page.goto(pkgBase + "index.html" + (screen ? screen + "&preview=1" : ""), { waitUntil: "networkidle" });
    }
    const fonts = await page.evaluate(async () => { await document.fonts.ready; return ["Fraunces", "Inter"].map((f) => document.fonts.check(`500 16px "${f}"`)); });
    const links = await page.evaluate(() => [...document.querySelectorAll("a[href]")].map((a) => a.href).filter((h) => !h.startsWith(location.origin)));
    await page.close();
    assert.deepStrictEqual(outside, [], "requests outside the package");
    assert.deepStrictEqual(missing, [], "files the package asked for but does not have");
    assert.deepStrictEqual(fonts, [true, true], "Fraunces and Inter loaded from the package");
    assert.deepStrictEqual(links, [], "links that leave the package");
  });

  await check("the packaged footer names Tideline Learning Studio and the version", async () => {
    const page = await browser.newPage();
    await page.goto(pkgBase + "index.html?preview=1", { waitUntil: "networkidle" });
    const foot = await page.textContent("footer");
    await page.close();
    assert.match(foot, /made by Tideline Learning Studio/);
    const v = require(path.join(ROOT, "package.json")).version.split(".").slice(0, 2).join(".");
    assert.match(foot, new RegExp(`Version ${v.replace(".", "\\.")}\\.`));
    assert(!/Guide for training managers|Download/.test(foot), "preview links in the packaged footer");
  });

  // The public preview, as served from the repository
  const server = await start(0);
  const base = `http://127.0.0.1:${server.address().port}/`;
  await check("preview footer names the studio and links the manager guide and the zip", async () => {
    const page = await browser.newPage();
    await page.goto(base + "index.html", { waitUntil: "networkidle" });
    assert.match(await page.textContent("footer"), /made by Tideline Learning Studio/);
    for (const href of ["manager.html", "dist/spot-the-phish-scorm12.zip"]) {
      const res = await page.request.get(base + href);
      assert.strictEqual(res.status(), 200, `${href} not served`);
      assert.strictEqual(await page.locator(`footer a[href="${href}"]`).count(), 1, `no footer link to ${href}`);
    }
    await page.close();
  });

  await check("preview page has Open Graph title, description and a 1200 x 630 share image", async () => {
    const page = await browser.newPage();
    await page.goto(base + "index.html", { waitUntil: "networkidle" });
    const og = await page.evaluate(() => Object.fromEntries([...document.querySelectorAll('meta[property^="og:"], meta[name^="twitter:"]')].map((m) => [m.getAttribute("property") || m.getAttribute("name"), m.content])));
    await page.close();
    assert.match(og["og:title"], /Spot the Phish/);
    assert(og["og:description"].length > 40 && og["og:description"].length < 200, "og:description length");
    assert.strictEqual(og["og:url"], PAGES_URL);
    assert.strictEqual(og["og:image"], PAGES_URL + "social/share.png");
    assert(og["og:image:alt"], "og:image:alt");
    assert.strictEqual(og["twitter:card"], "summary_large_image");
    const png = fs.readFileSync(path.join(ROOT, "social", "share.png"));
    assert.deepStrictEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [1200, 630]);
    assert(png.length < 300 * 1024, "share image under 300 KB");
  });

  await check("every HTML page in the repository, and the packaged one, says noindex", async () => {
    const pages = htmlFiles(ROOT);
    assert(pages.length >= 8, `found only ${pages.length} pages`);
    const missing = pages.filter((p) => !NOINDEX.test(fs.readFileSync(p, "utf8"))).map((p) => path.relative(ROOT, p));
    assert.deepStrictEqual(missing, []);
    assert(NOINDEX.test(fs.readFileSync(path.join(tmp, "index.html"), "utf8")), "packaged index.html");
    // and really there once the browser has parsed each page
    const page = await browser.newPage();
    for (const p of pages) {
      await page.goto(base + path.relative(ROOT, p).split(path.sep).join("/"), { waitUntil: "domcontentloaded" });
      const robots = await page.evaluate(() => document.querySelector('meta[name="robots"]')?.content);
      assert.strictEqual(robots, "noindex, nofollow", path.relative(ROOT, p));
    }
    await page.close();
  });

  await browser.close();
  server.close();
  pkgServer.close();
  fs.rmSync(tmp, { recursive: true, force: true });
  console.log(`\n${count()} checks passed.`);
})().catch(() => process.exit(1));
