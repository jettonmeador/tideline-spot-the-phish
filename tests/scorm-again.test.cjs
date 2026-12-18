#!/usr/bin/env node
/* Second opinion: the whole learner journey against scorm-again's SCORM 1.2
   API (an independent, widely used implementation), not our own harness.
   Quits halfway, resumes, fails the check, retakes, passes, exits, and
   checks every value scorm-again accepted. scorm-again is a devDependency:
   it is used only here and never goes in the upload zip.
   Usage: node tests/scorm-again.test.cjs */
const { chromium } = require("playwright");
const { start } = require("../scripts/serve.cjs");
const L = require("./lib.cjs");
const { assert, TIMESPAN, CMITIME, content, decode, fs, path, ROOT } = L;

(async () => {
  const server = await start(0);
  const base = `http://127.0.0.1:${server.address().port}/`;
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await ctx.newPage();
  const pageErrors = [];
  page.on("pageerror", (e) => pageErrors.push(e.message));
  const { check, count } = L.runner("Full journey against scorm-again " + JSON.parse(fs.readFileSync(path.join(ROOT, "node_modules/scorm-again/package.json"), "utf8")).version);

  await page.goto(base + "tests/fixtures/scorm-again-lms.html", { waitUntil: "networkidle" });
  await page.evaluate(() => window.sa.reset());

  const state = () => page.evaluate(() => ({ log: window.sa.log, record: window.sa.record(), status: window.sa.state }));
  async function launch() {
    await page.evaluate(() => window.sa.launch());
    const f = page.frame({ name: "course" });
    await f.waitForURL(/index\.html$/);
    await f.waitForSelector("#main h1");
    return f;
  }
  async function close() {
    await page.evaluate(() => window.sa.close());
    await page.waitForFunction(() => window.sa.state === "finished");
  }
  const emails = content.emails;

  /* Session 1 */
  let f = await launch();
  await check("module finds scorm-again's API and starts tracking", async () => {
    assert.strictEqual(await f.evaluate(() => document.documentElement.dataset.mode), "lms");
    const s = await state();
    assert.deepStrictEqual(s.log[0], { fn: "LMSInitialize", args: [""], ret: "true", error: "0" });
    assert(s.log.some((e) => e.fn === "LMSSetValue" && e.args[0] === "cmi.core.lesson_status" && e.args[1] === "incomplete"));
  });
  await L.storyAndTells(f);
  for (let i = 0; i < 4; i++) await L.sort(f, emails[i]);
  await close();
  let s = await state();
  await check("halfway exit accepted by scorm-again: suspend, session_time, bookmark", () => {
    const v = s.record.values;
    assert.strictEqual(v["cmi.core.exit"], "suspend");
    assert.match(v["cmi.core.session_time"], TIMESPAN);
    assert.strictEqual(v["cmi.core.lesson_location"], "inbox:e4");
    assert(v["cmi.suspend_data"].length <= 255);
    assert.deepStrictEqual(decode(v["cmi.suspend_data"]).ib, { e1: "R", e2: "S", e3: "R", e4: "S" });
  });

  /* Session 2 */
  const before = s.log.length;
  f = await launch();
  await check("resume from scorm-again's data lands on the same email", async () => {
    const entry = (await state()).log.slice(before).find((e) => e.args[0] === "cmi.core.entry");
    assert.strictEqual(entry.ret, "resume");
    assert.match(await f.textContent("#inbox-score"), /4\/8/);
    assert.match(await f.textContent(".reader__subject"), /Planned maintenance/);
  });
  for (let i = 4; i < 8; i++) await L.sort(f, emails[i]);
  await L.btn(f, "Start part 4").click();
  const fail = [1, 2, 0, 0, 1, 0];
  await L.takeCheck(f, fail);
  await check("failing attempt recorded: failed, 67", async () => {
    const v = (await state()).log.filter((e) => e.fn === "LMSSetValue" && e.ret === "true");
    const last = (k) => v.filter((e) => e.args[0] === k).pop().args[1];
    assert.strictEqual(last("cmi.core.lesson_status"), "failed");
    assert.strictEqual(last("cmi.core.score.raw"), "67");
  });
  await L.btn(f, "Retake the check").click();
  const pass = [1, 2, 0, 0, 1, 3];
  await L.takeCheck(f, pass);
  await L.btn(f, "Save and exit").click();
  await page.waitForFunction(() => window.sa.state === "finished");
  s = await state();

  await check("final record: passed, 83 of 100, normal exit", () => {
    const v = s.record.values;
    assert.strictEqual(v["cmi.core.lesson_status"], "passed");
    assert.strictEqual(v["cmi.core.score.raw"], "83");
    assert.strictEqual(v["cmi.core.score.min"], "0");
    assert.strictEqual(v["cmi.core.score.max"], "100");
    assert.strictEqual(v["cmi.core.exit"], "");
    assert.match(v["cmi.core.session_time"], TIMESPAN);
  });
  await check("20 interactions, numbered in order across both sessions", () => {
    const v = s.record.values;
    for (let n = 0; n < 20; n++) {
      assert(v[`cmi.interactions.${n}.id`], `interaction ${n} missing`);
      assert.match(v[`cmi.interactions.${n}.time`], CMITIME);
      assert(["correct", "wrong"].includes(v[`cmi.interactions.${n}.result`]));
    }
    assert.strictEqual(v["cmi.interactions.20.id"], undefined);
    assert.strictEqual(v["cmi.interactions.0.id"], "inbox_e1");
    assert.strictEqual(v["cmi.interactions.8.id"], "check_q1");
    assert.strictEqual(v["cmi.interactions.19.result"], "correct");
  });
  await check("scorm-again reported no errors on any call", () => {
    const bad = s.log.filter((e) => e.error && e.error !== "0");
    assert.deepStrictEqual(bad, []);
    assert.strictEqual(s.log.filter((e) => e.fn === "LMSFinish").length, 2);
    assert.deepStrictEqual(pageErrors, []);
  });
  await check("scorm-again does reject bad values, so a clean log means something", async () => {
    await page.evaluate(() => window.sa.launch());
    const g = page.frame({ name: "course" });
    await g.waitForURL(/index\.html$/);
    await g.waitForSelector("#main h1");
    const codes = await page.evaluate(() => [
      (window.API.LMSSetValue("cmi.core.lesson_status", "nearly done"), window.sa.api.LMSGetLastError()),
      (window.API.LMSSetValue("cmi.core.session_time", "five minutes"), window.sa.api.LMSGetLastError()),
      (window.API.LMSSetValue("cmi.core.student_name", "X"), window.sa.api.LMSGetLastError()),
    ].map(String));
    assert(codes.every((c) => c !== "0"), `codes ${codes}`);
  });
  await check("scorm-again stays out of the upload zip", () => {
    const { execFileSync } = require("child_process");
    const list = execFileSync("unzip", ["-Z1", path.join(ROOT, "dist", "spot-the-phish-scorm12.zip")], { encoding: "utf8" });
    assert(!/scorm-again|node_modules|tests\//.test(list));
  });

  await browser.close();
  server.close();
  console.log(`\n${count()} checks passed.`);
})().catch((e) => {
  console.error("\nscorm-again test failed.");
  if (!/assert/i.test(e.name || "")) console.error(e);
  process.exit(1);
});
