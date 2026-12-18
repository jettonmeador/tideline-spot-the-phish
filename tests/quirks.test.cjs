#!/usr/bin/env node
/* Awkward-LMS tests. For each quirk the harness can play (a slow LMS, a popup
   window, an old frameset, a 255-character suspend_data limit, and a bookmark
   that comes back damaged) a learner works halfway through, closes the
   window, comes back, finishes and passes. Every value sent is checked.
   Usage: node tests/quirks.test.cjs */
const { chromium } = require("playwright");
const { start } = require("../scripts/serve.cjs");
const L = require("./lib.cjs");
const { assert, TIMESPAN, content, decode, CORRECT } = L;

const SCENARIOS = [
  { name: "Slow LMS (API appears late, every call slow)", opts: { slow: true } },
  { name: "Popup window", opts: { launch: "popup" } },
  { name: "Old frameset", opts: { launch: "frameset" } },
  { name: "Keeps only 255 characters of suspend_data", opts: { limit255: true } },
  { name: "Bookmark comes back damaged", opts: {}, damage: true },
];

(async () => {
  const server = await start(0);
  const base = `http://127.0.0.1:${server.address().port}/`;
  const browser = await chromium.launch();
  const { check, count } = L.runner("Quirk modes: quit halfway, resume, pass");
  const emails = content.emails;

  for (const sc of SCENARIOS) {
    console.log(`\n${sc.name}`);
    const ctx = await browser.newContext({ viewport: { width: 1600, height: 1000 } });
    const page = await ctx.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    ctx.on("page", (p) => p.on("pageerror", (e) => errors.push(e.message)));
    await L.openHarness(page, base, sc.opts);

    /* Session 1: halfway, then close */
    const t0 = Date.now();
    let { course: f, keyboard } = await L.launch(page);
    if (sc.opts.slow) {
      await check("waits for the late API instead of falling back to preview", async () => {
        assert.strictEqual(await f.evaluate(() => document.documentElement.dataset.mode), "lms");
        assert(Date.now() - t0 >= 1900, "should have waited about 2 seconds");
        const snap = await L.lms(page);
        const init = snap.log.find((e) => e.fn === "LMSInitialize");
        const ready = snap.log.find((e) => e.fn === "HARNESS" && /now available/.test(e.args[0]));
        assert(init.n > ready.n, "LMSInitialize must come after the API appeared");
      });
    }
    await L.storyAndTells(f);
    for (let i = 0; i < 4; i++) await L.sort(f, emails[i], { keyboard: i === 1 ? keyboard : null });
    await L.closeCourse(page);
    let snap = await L.lms(page);
    const s1 = snap.log;
    await check("closing ends the session: exit suspend, valid session_time, one LMSFinish", () => {
      assert.strictEqual(s1.filter((e) => e.fn === "LMSFinish").length, 1);
      assert.strictEqual(snap.record.last.exit, "suspend");
      assert.match(snap.record.last.session_time, TIMESPAN);
      assert.strictEqual(snap.record.entry, "resume");
    });
    await check("bookmark is short, intact and points at the same email", () => {
      const sends = s1.filter((e) => e.fn === "LMSSetValue" && e.args[0] === "cmi.suspend_data");
      assert(sends.length > 0);
      sends.forEach((e) => assert(e.args[1].length <= 255, `bookmark of ${e.args[1].length} characters`));
      assert.strictEqual(snap.record.lesson_location, "inbox:e4");
      const b = decode(snap.record.suspend_data);
      assert(b, "stored bookmark does not decode");
      assert.deepStrictEqual(b.ib, { e1: "R", e2: "S", e3: "R", e4: "S" });
    });
    await check("only changed values are sent, and commits are batched", () => {
      const sets = s1.filter((e) => e.fn === "LMSSetValue" && /^cmi\.(core\.lesson_location|suspend_data)$/.test(e.args[0]));
      // never the same value twice in a row for the same element
      const last = {};
      sets.forEach((e) => {
        assert.notStrictEqual(last[e.args[0]], e.args[1], `${e.args[0]} re-sent unchanged`);
        last[e.args[0]] = e.args[1];
      });
      const commits = s1.filter((e) => e.fn === "LMSCommit").length;
      // 21 screen changes and 4 answers happened; commits come only at key moments and in batches
      assert(commits <= 10, `${commits} commits`);
    });

    if (sc.damage) {
      await page.evaluate(() => window.harness.setup({ damageNext: true }));
    }

    /* Session 2: resume, finish, pass */
    const before = snap.log.length;
    ({ course: f, keyboard } = await L.launch(page));
    snap = await L.lms(page);
    if (sc.damage) {
      await check("damaged bookmark: falls back to the last location without crashing", async () => {
        assert(snap.log.slice(before).some((e) => e.fn === "HARNESS" && /Damaged/.test(e.args[0])));
        assert.match(await f.textContent(".notice"), /didn't return all of your saved progress/);
        assert.match(await f.textContent("h1"), /Sort Harborview's inbox/);
        assert.match(await f.textContent("#inbox-score"), /0\/8/);
        const done = await f.$$eval(".parts__btn.is-done", (b) => b.map((x) => x.dataset.part));
        assert.deepStrictEqual(done, ["story", "tells"]);
      });
      for (const e of emails) await L.sort(f, e);
    } else {
      await check("relaunch resumes at the same email with four answers kept", async () => {
        const entry = snap.log.slice(before).find((e) => e.fn === "LMSGetValue" && e.args[0] === "cmi.core.entry");
        assert.strictEqual(entry.ret, "resume");
        assert.match(await f.textContent(".notice"), /back where you left off: part 3/);
        assert.match(await f.textContent("#inbox-score"), /4\/8/);
        assert.match(await f.textContent(".reader__subject"), /Planned maintenance/);
      });
      for (let i = 4; i < 8; i++) await L.sort(f, emails[i]);
    }
    await L.btn(f, "Start part 4").click();
    await L.takeCheck(f, CORRECT);
    await L.btn(f, "Save and exit").click();
    await page.waitForFunction(() => window.harness.LMS.state === "finished");
    snap = await L.lms(page);
    await check("passes: status passed, score 100, exit normal", () => {
      assert.strictEqual(snap.record.lesson_status, "passed");
      assert.strictEqual(snap.record.score.raw, "100");
      assert.strictEqual(snap.record.last.exit, "");
      assert.strictEqual(snap.record.entry, "");
      assert.match(snap.record.last.session_time, TIMESPAN);
      assert(decode(snap.record.suspend_data), "final bookmark should decode");
      assert(snap.record.suspend_data.length <= 255);
    });
    await check("no API errors and no page errors", () => {
      assert.deepStrictEqual(L.apiErrors(snap.log), []);
      assert.strictEqual(snap.log.filter((e) => e.fn === "LMSInitialize").length, 2);
      assert.strictEqual(snap.log.filter((e) => e.fn === "LMSFinish").length, 2);
      assert.deepStrictEqual(errors, []);
    });
    if (await page.evaluate(() => window.harness.isOpen())) await page.click("#close");
    await ctx.close();
  }

  await browser.close();
  server.close();
  console.log(`\n${count()} checks passed.`);
})().catch((e) => {
  console.error("\nQuirk tests failed.");
  if (!/assert/i.test(e.name || "")) console.error(e);
  process.exit(1);
});
