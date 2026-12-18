#!/usr/bin/env node
/* Rough edges found by taking the module as a busy learner and as a training
   manager: an LMS that stops saving, review mode, learner names in odd
   formats, and instructions that match the device.
   Usage: node tests/edge.test.cjs */
const { chromium } = require("playwright");
const { assert, runner, openHarness, lms, launch, closeCourse, btn, apiErrors } = require("./lib.cjs");
const { start } = require("../scripts/serve.cjs");

(async () => {
  const { check, count } = runner("Edge cases from the fresh-eyes review");
  const server = await start(0);
  const base = `http://127.0.0.1:${server.address().port}/`;
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await ctx.newPage();

  /* ---- The LMS stops accepting saves (a timed-out session) ---- */
  await openHarness(page, base);
  let { course: f } = await launch(page);
  await check("saving normally: no warning", async () => {
    assert.strictEqual(await f.isVisible("#save-warning"), false);
  });
  await page.evaluate(() => {
    window.__commit = window.API.LMSCommit;
    window.API.LMSCommit = () => "false";
  });
  await btn(f, "Start the module").click();
  for (let i = 0; i < 4; i++) await btn(f, "Continue").click();
  await btn(f, "Start part 2").click(); // finishing a part saves at once
  await check("when the LMS stops saving, a warning says so in words and says what to do", async () => {
    await f.waitForSelector("#save-warning:not([hidden])", { timeout: 3000 });
    const t = await f.textContent("#save-warning");
    assert.match(t, /progress isn't saving/);
    assert.match(t, /Save and exit/);
    assert.strictEqual(await f.getAttribute("#save-warning", "role"), "alert");
  });
  await page.evaluate(() => { window.API.LMSCommit = window.__commit; });
  await check("it retries by itself and the warning goes once saving works again", async () => {
    await f.waitForSelector("#save-warning", { state: "hidden", timeout: 15000 });
    const { record } = await lms(page);
    assert.strictEqual(record.lesson_location, "tells-1");
  });
  await closeCourse(page);

  /* ---- Review mode: every part open, nothing written ---- */
  await page.evaluate(() => { window.harness.LMS.record.lesson_mode = "review"; window.harness.LMS.persist(); });
  const before = (await lms(page)).log.length;
  ({ course: f } = await launch(page));
  await check("review mode: a banner says so, and every part can be opened", async () => {
    assert(await f.isVisible("#preview-banner"));
    assert.match(await f.textContent("#preview-banner"), /Review mode/);
    assert.strictEqual(await f.locator(".parts__btn[aria-disabled]").count(), 0);
    await f.click('.parts__btn[data-part="check"]');
    await f.waitForSelector(".check-form");
  });
  await closeCourse(page);
  await check("review mode leaves the record alone: no LMSSetValue except exit and session time", async () => {
    const { log, record } = await lms(page);
    const sets = log.slice(before).filter((e) => e.fn === "LMSSetValue");
    const keys = [...new Set(sets.map((e) => e.args[0]))];
    assert(keys.every((k) => k === "cmi.core.exit" || k === "cmi.core.session_time"), `set: ${keys.join(", ")}`);
    assert.strictEqual(record.lesson_location, "tells-1");
    assert.deepStrictEqual(apiErrors(log), []);
  });

  /* ---- Learner names ---- */
  for (const [raw, want] of [["RIVERA, SAM", "Hi Sam. "], ["sam.rivera@harborviewcu.example", ""], ["learner-0042", ""], ["Okafor, Jordan", "Hi Jordan. "]]) {
    await openHarness(page, base);
    await page.evaluate((n) => { window.harness.LMS.record.student_name = n; window.harness.LMS.persist(); }, raw);
    ({ course: f } = await launch(page));
    await check(`greeting for "${raw}": ${want ? `"${want.trim()}"` : "none"}`, async () => {
      const lede = await f.textContent(".screen--welcome .tl-lede");
      assert(want ? lede.startsWith(want) : /^Most cyberattacks/.test(lede), lede);
    });
    await closeCourse(page);
  }

  /* ---- Instructions match the device ---- */
  const phone = await browser.newContext({ viewport: { width: 360, height: 640 }, isMobile: true, hasTouch: true });
  const pp = await phone.newPage();
  await pp.goto(base + "index.html?screen=inbox", { waitUntil: "networkidle" });
  await check("on a touch screen the inbox says press and hold, not rest your pointer", async () => {
    const t = await pp.textContent(".screen--inbox, main");
    assert.match(t, /press and hold a link/);
    assert(!/rest your pointer/.test(t));
  });
  await pp.goto(base + "index.html?screen=welcome&preview=1", { waitUntil: "networkidle" });
  await check("small phone: the Start button is on the first screen", async () => {
    const box = await pp.getByRole("button", { name: "Start the module" }).boundingBox();
    assert(box && box.y + box.height <= 640, `button bottom at ${box && box.y + box.height}px`);
  });
  await pp.goto(base + "index.html?screen=story-2", { waitUntil: "networkidle" });
  await check("small phone: each story scene's heading starts on the first screen", async () => {
    const box = await pp.locator("#h-story").boundingBox();
    assert(box.y < 640, `heading at ${box.y}px`);
  });
  await page.goto(base + "index.html?screen=inbox", { waitUntil: "networkidle" });
  await check("with a mouse the inbox says rest your pointer", async () => {
    assert.match(await page.textContent("main"), /rest your pointer on a link/);
  });

  await browser.close();
  server.close();
  console.log(`\n${count()} checks passed.`);
})().catch((e) => { if (!/^FAIL/.test(String(e))) console.error(e); process.exit(1); });
