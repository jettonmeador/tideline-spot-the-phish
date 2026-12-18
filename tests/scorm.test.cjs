#!/usr/bin/env node
/* End-to-end SCORM 1.2 test.
   Drives Spot the phish through the local test harness (harness/index.html)
   like a learner would: works through the story and the tells, sorts half the
   inbox, closes the window, relaunches and checks it resumes at the same spot,
   finishes the inbox, fails the check once, retakes it and passes. It checks
   every value the module sends to the LMS, then checks preview mode and the
   upload package.

   Usage: npm test  (needs Playwright with Chromium) */
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const { chromium } = require("playwright");
const { start } = require("../scripts/serve.cjs");

const ROOT = path.resolve(__dirname, "..");
const content = loadContent();
const TIMESPAN = /^\d{2,4}:\d{2}:\d{2}(\.\d{1,2})?$/;
const CMITIME = /^([01]\d|2[0-3]):[0-5]\d:[0-5]\d$/;
let passed = 0;
const results = [];

function check(name, fn) {
  return Promise.resolve()
    .then(fn)
    .then(() => {
      passed++;
      results.push(`  pass  ${name}`);
      console.log(`  pass  ${name}`);
    })
    .catch((e) => {
      console.log(`  FAIL  ${name}\n        ${e.message.split("\n").join("\n        ")}`);
      throw e;
    });
}

function loadContent() {
  const window = {};
  new Function("window", fs.readFileSync(path.join(ROOT, "assets/content.js"), "utf8"))(window);
  return window.STP;
}

(async () => {
  const server = await start(0);
  const base = `http://127.0.0.1:${server.address().port}/`;
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1600, height: 1000 } });
  const page = await ctx.newPage();
  const pageErrors = [];
  page.on("pageerror", (e) => pageErrors.push(e.message));
  page.on("frameattached", () => {});

  await page.goto(base + "harness/index.html", { waitUntil: "networkidle" });
  await page.evaluate(() => window.harness.LMS.reset());

  const lms = () => page.evaluate(() => JSON.parse(JSON.stringify({ record: window.harness.LMS.record, log: window.harness.LMS.log, state: window.harness.LMS.state })));
  const course = () => page.frame({ name: "course" });

  async function launch() {
    await page.click("#launch");
    await page.waitForFunction(() => {
      const f = document.querySelector("#course");
      return f.contentWindow && f.contentWindow.document.querySelector("#main h1");
    });
    return course();
  }
  async function closeWindow() {
    await page.click("#close");
    await page.waitForFunction(() => window.harness.LMS.state === "finished");
  }
  const btn = (f, name) => f.getByRole("button", { name, exact: false }).first();

  console.log("SCORM 1.2 run through the harness");

  /* ---------- Session 1: start, story, tells, half the inbox, close ---------- */
  let f = await launch();
  let snap = await lms();
  await check("LMSInitialize(\"\") is the first call and succeeds", () => {
    assert.strictEqual(snap.log[0].fn, "LMSInitialize");
    assert.deepStrictEqual(snap.log[0].args, [""]);
    assert.strictEqual(snap.log[0].ret, "true");
  });
  await check("first launch sets lesson_status to incomplete", () => {
    const set = snap.log.find((e) => e.fn === "LMSSetValue" && e.args[0] === "cmi.core.lesson_status");
    assert.deepStrictEqual(set.args, ["cmi.core.lesson_status", "incomplete"]);
    assert.strictEqual(snap.record.lesson_status, "incomplete");
  });
  await check("module reads the learner name and mastery score from the LMS", async () => {
    const gets = snap.log.filter((e) => e.fn === "LMSGetValue").map((e) => e.args[0]);
    for (const k of ["cmi.core.student_name", "cmi.student_data.mastery_score", "cmi.core.entry", "cmi.suspend_data", "cmi.core.lesson_status", "cmi.core.lesson_mode"]) assert(gets.includes(k), `missing read of ${k}`);
    assert.match(await f.textContent("#main"), /Hi Sam\./);
  });
  await check("not in preview mode inside the LMS", async () => {
    assert.strictEqual(await f.isVisible("#preview-banner"), false);
    assert.strictEqual(await f.evaluate(() => document.documentElement.dataset.mode), "lms");
  });

  await btn(f, "Start the module").click();
  for (let i = 0; i < 4; i++) await btn(f, "Continue").click();
  await btn(f, "Start part 2").click();
  await check("story finished: part 2 unlocked and bookmarked", async () => {
    assert.strictEqual((await lms()).record.lesson_location, "tells-1");
    assert.match(await f.textContent("h1"), /The sender's address/);
  });

  // Keyboard: the practice link in tell 3 shows its real address on focus
  for (let i = 0; i < 2; i++) await btn(f, "Next tell").click();
  await check("tell 3: keyboard focus on the practice link reveals the real address", async () => {
    await f.focus(".sim-link");
    const tip = f.locator("#tip-tell");
    assert(await tip.isVisible(), "tooltip not visible on focus");
    assert.match(await tip.textContent(), /harborviewcu-benefits\.test/);
    await f.press(".sim-link", "Escape");
    assert(!(await tip.isVisible()), "Escape should hide the tooltip");
  });
  for (let i = 0; i < 2; i++) await btn(f, "Next tell").click();
  await btn(f, "Continue to the recap").click();
  await btn(f, "Start part 3").click();

  // Sort the first four emails correctly. Use the keyboard for one of them.
  const emails = content.emails;
  async function openEmail(id) {
    // On narrow screens the list hides while a message is open, like a phone mail app
    if (!(await f.isVisible(`.msg[data-open="${id}"]`))) await f.click(".reader__back");
    await f.click(`.msg[data-open="${id}"]`);
  }
  async function sort(e, answer, useKeyboard) {
    await openEmail(e.id);
    const decision = answer || (e.phish ? "R" : "S");
    if (useKeyboard) {
      await f.focus(`[data-answer="${decision}"]`);
      await page.keyboard.press("Enter");
    } else {
      await f.click(`[data-answer="${decision}"]`);
    }
    await f.waitForSelector("#verdict");
  }
  await check("hovering a link in an email shows where it really goes", async () => {
    await openEmail("e1");
    await f.hover(".reader .sim-link");
    const tip = f.locator(".reader .sim-tip").first();
    assert(await tip.isVisible());
    assert.match(await tip.textContent(), /harborviewcu-mail\.test/);
    // clicking a practice link does not navigate
    await f.click(".reader .sim-link");
    assert.match(f.url(), /index\.html$/);
  });
  for (let i = 0; i < 4; i++) await sort(emails[i], null, i === 2);
  await check("feedback names the tells and moves focus to the verdict", async () => {
    assert.strictEqual(await f.evaluate(() => document.activeElement.id), "verdict");
    assert.match(await f.textContent(".verdict"), /Correct\./);
  });

  await closeWindow();
  snap = await lms();
  const s1 = snap.log;
  await check("closing the window ends the session with LMSFinish(\"\")", () => {
    const fin = s1.filter((e) => e.fn === "LMSFinish");
    assert.strictEqual(fin.length, 1);
    assert.deepStrictEqual(fin[0].args, [""]);
    assert.strictEqual(fin[0].ret, "true");
    const finIdx = s1.indexOf(s1.find((e) => e.fn === "LMSFinish"));
    assert.strictEqual(s1.length - 1, finIdx, "no calls after LMSFinish");
  });
  await check("exit is suspend and session_time is a valid CMITimespan", () => {
    const exit = s1.filter((e) => e.args[0] === "cmi.core.exit");
    const st = s1.filter((e) => e.args[0] === "cmi.core.session_time");
    assert.strictEqual(exit.length, 1);
    assert.strictEqual(exit[0].args[1], "suspend");
    assert.strictEqual(st.length, 1);
    assert.match(st[0].args[1], TIMESPAN);
    assert.strictEqual(snap.record.last.exit, "suspend");
    assert.strictEqual(snap.record.entry, "resume");
    assert.notStrictEqual(snap.record.total_time, "0000:00:00.00");
  });
  await check("bookmark: lesson_location and suspend_data describe the spot", () => {
    assert.strictEqual(snap.record.lesson_location, "inbox:e4");
    assert(snap.record.suspend_data.length <= 255, "bookmark must fit a 255-character LMS");
    const sd = require("./lib.cjs").decode(snap.record.suspend_data);
    assert(sd, "bookmark does not decode");
    assert.deepStrictEqual(sd.ib, { e1: "R", e2: "S", e3: "R", e4: "S" });
    assert.deepStrictEqual(sd.done.sort(), ["story", "tells"]);
    assert.strictEqual(snap.record.lesson_status, "incomplete");
    assert.strictEqual(snap.record.score.raw, "");
  });
  await check("four inbox decisions recorded as true-false interactions", () => {
    assert.strictEqual(snap.record.interactions.length, 4);
    snap.record.interactions.forEach((it, i) => {
      const e = emails[i];
      assert.strictEqual(it.id, `inbox_${e.id}`);
      assert.strictEqual(it.type, "true-false");
      assert.strictEqual(it.student_response, e.phish ? "t" : "f");
      assert.deepStrictEqual(it.correct_responses, [e.phish ? "t" : "f"]);
      assert.strictEqual(it.result, "correct");
      assert.strictEqual(it.weighting, "1");
      assert.match(it.time, CMITIME);
    });
  });

  /* ---------- Session 2: resume, finish inbox, fail then pass the check ---------- */
  const before = snap.log.length;
  f = await launch();
  snap = await lms();
  await check("relaunch: entry is resume and the module returns to the same email", async () => {
    const entryGet = snap.log.slice(before).find((e) => e.fn === "LMSGetValue" && e.args[0] === "cmi.core.entry");
    assert.strictEqual(entryGet.ret, "resume");
    assert.match(await f.textContent("h1"), /Sort Harborview's inbox/);
    assert.match(await f.textContent(".notice"), /back where you left off: part 3/);
    assert.match(await f.textContent("#inbox-score"), /4\/8/);
    assert.match(await f.textContent(".reader__subject"), new RegExp(emails[3].subject.slice(0, 20)));
    // a resumed session must not reset status
    const statusSets = snap.log.slice(before).filter((e) => e.args[0] === "cmi.core.lesson_status" && e.fn === "LMSSetValue");
    assert.strictEqual(statusSets.length, 0);
  });

  // e7 is safe; report it to get one wrong on purpose
  for (let i = 4; i < 8; i++) await sort(emails[i], emails[i].id === "e7" ? "R" : null);
  await check("a wrong inbox answer says so with words, not only color", async () => {
    await openEmail("e7");
    assert.match(await f.textContent(".verdict__title"), /Not quite\. This email is safe\. You reported it\./);
  });
  await btn(f, "Start part 4").click();

  const LET = "abcd";
  async function takeCheck(answers) {
    for (let i = 0; i < answers.length; i++) {
      await f.check(`input[name="q${i + 1}"][value="${answers[i]}"]`);
      await btn(f, "Check my answer").click();
      await f.waitForSelector("#feedback");
      await btn(f, i === answers.length - 1 ? "See my results" : "Next question").click();
    }
  }
  await check("check: submitting without an answer shows an error linked to the question", async () => {
    await btn(f, "Check my answer").click();
    assert(await f.isVisible("#q-error"));
    assert.strictEqual(await f.getAttribute("fieldset", "aria-invalid"), "true");
    assert.strictEqual(await f.getAttribute("fieldset", "aria-describedby"), "q-error");
  });

  const attempt1 = [1, 2, 0, 0, 1, 0]; // q3 and q6 wrong: 4 of 6 = 67%
  await takeCheck(attempt1);
  snap = await lms();
  await check("4 of 6 correct: score.raw 67, lesson_status failed", async () => {
    assert.strictEqual(snap.record.score.raw, "67");
    assert.strictEqual(snap.record.score.min, "0");
    assert.strictEqual(snap.record.score.max, "100");
    assert.strictEqual(snap.record.lesson_status, "failed");
    assert.match(await f.textContent("h1"), /Not quite there yet/);
    assert.match(await f.textContent(".score"), /4 of 6 correct\. The pass mark is 80%/);
  });

  await btn(f, "Retake the check").click();
  const attempt2 = [1, 2, 0, 0, 1, 3]; // only q3 wrong: 5 of 6 = 83%
  await takeCheck(attempt2);
  snap = await lms();
  await check("retake with 5 of 6: score.raw 83, lesson_status passed", async () => {
    assert.strictEqual(snap.record.score.raw, "83");
    assert.strictEqual(snap.record.lesson_status, "passed");
    assert.match(await f.textContent("h1"), /You.ve finished/);
  });
  await check("all 20 interactions are valid and match the answers", () => {
    const its = snap.record.interactions;
    assert.strictEqual(its.length, 8 + 12);
    its.slice(8).forEach((it, k) => {
      const qi = k % 6;
      const ans = (k < 6 ? attempt1 : attempt2)[qi];
      const q = content.questions[qi];
      assert.strictEqual(it.id, `check_${q.id}`);
      assert.strictEqual(it.type, "choice");
      assert.strictEqual(it.student_response, LET[ans]);
      assert.deepStrictEqual(it.correct_responses, [LET[q.answer]]);
      assert.strictEqual(it.result, ans === q.answer ? "correct" : "wrong");
      assert.match(it.time, CMITIME);
    });
    assert.strictEqual(snap.record.interactions[6].result, "wrong", "e7 reported in error");
  });

  const beforeExit = snap.log.length;
  await btn(f, "Save and exit").first().click();
  await page.waitForFunction(() => window.harness.LMS.state === "finished");
  snap = await lms();
  await check("Save and exit after passing: exit is normal (\"\") and the session ends", async () => {
    const tail = snap.log.slice(beforeExit);
    const exit = tail.find((e) => e.args[0] === "cmi.core.exit");
    assert.strictEqual(exit.args[1], "");
    assert.match(tail.find((e) => e.args[0] === "cmi.core.session_time").args[1], TIMESPAN);
    assert.strictEqual(tail[tail.length - 1].fn, "LMSFinish");
    assert.strictEqual(snap.record.entry, "");
    assert.match(await f.textContent("h1"), /Your progress is saved/);
  });
  // closing the window after Save and exit must not call the API again
  const n = snap.log.length;
  await page.click("#close");
  await page.waitForTimeout(200);
  await check("no API calls after LMSFinish when the window then closes", async () => {
    assert.strictEqual((await lms()).log.length, n);
  });

  /* ---------- Session 3: relaunch after passing ---------- */
  const b3 = (await lms()).log.length;
  f = await launch();
  await closeWindow();
  snap = await lms();
  await check("relaunch after passing keeps passed and the score", () => {
    assert.strictEqual(snap.record.lesson_status, "passed");
    assert.strictEqual(snap.record.score.raw, "83");
    const sets = snap.log.slice(b3).filter((e) => e.fn === "LMSSetValue").map((e) => e.args[0]);
    assert(!sets.includes("cmi.core.lesson_status"), "status should not be rewritten");
    assert(!sets.includes("cmi.core.score.raw"), "score should not be rewritten");
  });

  await check("every call in all three sessions returned without error", () => {
    const bad = snap.log.filter((e) => e.error && e.error !== "0");
    assert.deepStrictEqual(bad, []);
    assert.strictEqual(snap.log.filter((e) => e.fn === "LMSInitialize").length, 3);
    assert.strictEqual(snap.log.filter((e) => e.fn === "LMSFinish").length, 3);
    assert(pageErrors.length === 0, "page errors: " + pageErrors.join("; "));
  });

  const counts = {};
  snap.log.forEach((e) => (counts[e.fn] = (counts[e.fn] || 0) + 1));
  const setKeys = {};
  snap.log.filter((e) => e.fn === "LMSSetValue").forEach((e) => {
    const k = e.args[0].replace(/\.\d+\./g, ".n.");
    setKeys[k] = (setKeys[k] || 0) + 1;
  });

  /* ---------- Harness strictness: it must catch bad calls ---------- */
  await check("harness rejects invalid calls with the right SCORM 1.2 error codes", async () => {
    const codes = await page.evaluate(() => {
      const L = window.harness.LMS;
      const api = window.API;
      const out = {};
      L.prepareLaunch();
      out.beforeInit = (api.LMSGetValue("cmi.core.lesson_status"), api.LMSGetLastError());
      api.LMSInitialize("");
      out.readOnly = (api.LMSSetValue("cmi.core.student_name", "X"), api.LMSGetLastError());
      out.writeOnly = (api.LMSGetValue("cmi.core.exit"), api.LMSGetLastError());
      out.badStatus = (api.LMSSetValue("cmi.core.lesson_status", "not attempted"), api.LMSGetLastError());
      out.badTime = (api.LMSSetValue("cmi.core.session_time", "5 minutes"), api.LMSGetLastError());
      out.keyword = (api.LMSSetValue("cmi.interactions._count", "3"), api.LMSGetLastError());
      out.gap = (api.LMSSetValue("cmi.interactions.99.id", "x"), api.LMSGetLastError());
      out.tooLong = (api.LMSSetValue("cmi.suspend_data", "x".repeat(4097)), api.LMSGetLastError());
      out.unknown = (api.LMSGetValue("cmi.core.favourite_color"), api.LMSGetLastError());
      api.LMSFinish("");
      out.afterFinish = (api.LMSCommit(""), api.LMSGetLastError());
      L.reset();
      return out;
    });
    assert.deepStrictEqual(codes, { beforeInit: "301", readOnly: "403", writeOnly: "404", badStatus: "405", badTime: "405", keyword: "402", gap: "201", tooLong: "405", unknown: "401", afterFinish: "301" });
  });

  /* ---------- Preview mode ---------- */
  const pv = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const pp = await pv.newPage();
  await pp.goto(base + "index.html", { waitUntil: "networkidle" });
  await check("preview: runs without an LMS and says so clearly", async () => {
    assert(await pp.isVisible("#preview-banner"));
    assert.match(await pp.textContent("#preview-banner"), /Preview mode/);
    assert.strictEqual(await pp.evaluate(() => document.documentElement.dataset.mode), "preview");
    assert(await pp.getByRole("button", { name: "Start over" }).isVisible());
  });
  await pp.getByRole("button", { name: "Start the module" }).click();
  await pp.getByRole("button", { name: "Continue" }).click();
  await pp.reload({ waitUntil: "networkidle" });
  await check("preview: progress survives a reload in the same browser", async () => {
    assert.match(await pp.textContent("h1"), /One email asks for a quick favor/);
  });
  await pp.goto(base + "index.html?screen=inbox&open=e1", { waitUntil: "networkidle" });
  await check("phone: press and hold a link reveals its real address", async () => {
    const link = pp.locator(".reader .sim-link");
    await link.scrollIntoViewIfNeeded();
    const box = await link.boundingBox();
    const cdp = await pv.newCDPSession(pp);
    const pt = { x: box.x + 10, y: box.y + box.height / 2 };
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [pt] });
    await pp.waitForTimeout(700);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    const tip = pp.locator(".reader .sim-tip").first();
    assert(await tip.isVisible(), "tooltip should show after a long press");
    assert.match(await tip.textContent(), /harborviewcu-mail\.test/);
  });
  await check("phone: sender address is behind a tap on the name, like a phone mail app", async () => {
    assert(!(await pp.isVisible("#sender-addr")));
    await pp.click(".sender");
    assert(await pp.isVisible("#sender-addr"));
    assert.strictEqual(await pp.getAttribute(".sender", "aria-expanded"), "true");
  });
  await pv.close();

  /* ---------- Reduced motion ---------- */
  const rm = await browser.newContext({ reducedMotion: "reduce" });
  const rp = await rm.newPage();
  await rp.goto(base + "index.html?screen=story-1", { waitUntil: "networkidle" });
  await check("reduced motion: no screen animation and motion tokens are 0ms", async () => {
    const r = await rp.evaluate(() => ({ anim: getComputedStyle(document.querySelector(".screen")).animationName, dur: getComputedStyle(document.documentElement).getPropertyValue("--duration-base").trim() }));
    assert.strictEqual(r.anim, "none");
    assert.strictEqual(r.dur, "0ms");
  });
  await rm.close();

  /* ---------- Opening screen, meter and printable card ---------- */
  const sc = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const sp = await sc.newPage();
  await sp.goto(base + "index.html?screen=welcome", { waitUntil: "networkidle" });
  await check("opening screen: time, parts, pass mark and four goals; meter at 0%", async () => {
    const facts = await sp.textContent(".facts");
    assert.match(facts, /About 10 minutes/);
    assert.match(facts, /80%/);
    assert.strictEqual(await sp.locator(".goals li").count(), 4);
    assert.strictEqual(await sp.getAttribute("#meter", "aria-valuenow"), "0");
    assert.strictEqual(await sp.locator(".meter__seg").count(), 4);
  });
  await sp.goto(base + "index.html?screen=results&quiz=1,2,3,0,1,0", { waitUntil: "networkidle" });
  await check("finished screen: meter at 100%, score, and a card that prints on its own", async () => {
    assert.strictEqual(await sp.getAttribute("#meter", "aria-valuenow"), "100");
    assert.match(await sp.textContent("h1"), /You.ve finished/);
    assert(await sp.getByRole("button", { name: "Print the card" }).isVisible());
    await sp.emulateMedia({ media: "print" });
    const shown = await sp.evaluate(() => {
      const vis = (el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== "hidden"; };
      return { card: vis(document.querySelector(".print-card")), header: vis(document.querySelector(".course-bar")), button: [...document.querySelectorAll("button")].some(vis) };
    });
    assert.deepStrictEqual(shown, { card: true, header: false, button: false });
  });
  await sc.close();

  /* ---------- Package ---------- */
  await check("upload package: imsmanifest.xml at the zip root lists every file", async () => {
    const { execFileSync } = require("child_process");
    const zip = path.join(ROOT, "dist", "spot-the-phish-scorm12.zip");
    assert(fs.existsSync(zip), "run npm run build first");
    const list = execFileSync("unzip", ["-Z1", zip], { encoding: "utf8" }).trim().split("\n");
    assert(list.includes("imsmanifest.xml"));
    const xml = execFileSync("unzip", ["-p", zip, "imsmanifest.xml"], { encoding: "utf8" });
    const parsed = await page.evaluate((x) => {
      const d = new DOMParser().parseFromString(x, "application/xml");
      if (d.querySelector("parsererror")) return { error: true };
      const q = (sel) => Array.from(d.getElementsByTagName(sel));
      return {
        schema: q("schema")[0].textContent,
        version: q("schemaversion")[0].textContent,
        mastery: q("adlcp:masteryscore")[0].textContent,
        scormtype: q("resource")[0].getAttribute("adlcp:scormtype"),
        href: q("resource")[0].getAttribute("href"),
        files: q("file").map((n) => n.getAttribute("href")),
      };
    }, xml);
    assert(!parsed.error, "manifest is not well-formed XML");
    assert.strictEqual(parsed.schema, "ADL SCORM");
    assert.strictEqual(parsed.version, "1.2");
    assert.strictEqual(parsed.mastery, "80");
    assert.strictEqual(parsed.scormtype, "sco");
    assert.strictEqual(parsed.href, "index.html");
    const content = list.filter((p) => !p.endsWith("/") && p !== "imsmanifest.xml");
    assert.deepStrictEqual([...parsed.files].sort(), [...content].sort());
    assert(!list.some((p) => /^(harness|tests|scripts|node_modules)\//.test(p)), "dev files leaked into the package");
    assert.strictEqual(fs.readFileSync(path.join(ROOT, "imsmanifest.xml"), "utf8"), xml, "committed manifest is out of date: run npm run build");
  });

  await browser.close();
  server.close();

  fs.mkdirSync(path.join(ROOT, "test-results"), { recursive: true });
  fs.writeFileSync(path.join(ROOT, "test-results", "scorm-calls.json"), JSON.stringify({ counts, setKeys, log: snap.log }, null, 2));
  console.log(`\nAPI calls across the three sessions: ${Object.entries(counts).map(([k, v]) => `${k} ${v}`).join(", ")}`);
  console.log(`\n${passed} checks passed.`);
})().catch((e) => {
  console.error("\nTest run failed.");
  if (!/assert/i.test(e.name || "")) console.error(e);
  process.exit(1);
});
