/* Shared helpers for the Spot the phish tests. */
const assert = require("assert");
const fs = require("fs");
const path = require("path");

const ROOT = path.resolve(__dirname, "..");
const TIMESPAN = /^\d{2,4}:\d{2}:\d{2}(\.\d{1,2})?$/;
const CMITIME = /^([01]\d|2[0-3]):[0-5]\d:[0-5]\d$/;
const Bookmark = require("../assets/bookmark.js");

function loadContent() {
  const window = {};
  new Function("window", fs.readFileSync(path.join(ROOT, "assets/content.js"), "utf8"))(window);
  return window.STP;
}
const content = loadContent();
const EMAIL_IDS = content.emails.map((e) => e.id);
const decode = (s) => Bookmark.decode(s, EMAIL_IDS, content.questions.length, 4);
const CORRECT = content.questions.map((q) => q.answer);

/* A tiny test runner: named checks, a running count, stop at first failure. */
function runner(title) {
  let passed = 0;
  console.log(title);
  async function check(name, fn) {
    try {
      await fn();
      passed++;
      console.log(`  pass  ${name}`);
    } catch (e) {
      console.log(`  FAIL  ${name}\n        ${String(e.message).split("\n").join("\n        ")}`);
      throw e;
    }
  }
  return { check, count: () => passed };
}

/* ---- Driving the harness ---- */
async function openHarness(page, base, opts = {}) {
  await page.goto(base + "harness/index.html", { waitUntil: "networkidle" });
  await page.evaluate((o) => {
    window.harness.LMS.reset();
    window.harness.setup(Object.assign({ launch: "iframe", slow: false, limit255: false, damageNext: false }, o));
  }, opts);
}

const lms = (page) =>
  page.evaluate(() => JSON.parse(JSON.stringify({ record: window.harness.LMS.record, log: window.harness.LMS.log, state: window.harness.LMS.state, quirks: window.harness.LMS.quirks })));

/* Launch the course the way the harness is set up and return a handle that
   works like a Playwright Page for the course document. */
async function launch(page) {
  const mode = await page.evaluate(() => document.querySelector("#launch-mode input:checked").value);
  let course;
  let keyboard = page.keyboard;
  if (mode === "popup") {
    const [popup] = await Promise.all([page.waitForEvent("popup"), page.click("#launch")]);
    course = popup;
    keyboard = popup.keyboard;
  } else {
    await page.click("#launch");
    const name = mode === "frameset" ? "sco" : "course";
    await page.waitForFunction((n) => {
      const find = (w) => {
        for (let i = 0; i < w.frames.length; i++) {
          const f = w.frames[i];
          try {
            if (f.name === n && f.location.pathname.endsWith("/index.html")) return f;
          } catch (e) { /* not ready */ }
          const inner = find(f);
          if (inner) return inner;
        }
        return null;
      };
      return !!find(window);
    }, name, { timeout: 20000 });
    course = page.frame({ name });
  }
  await course.waitForSelector("#main h1", { timeout: 20000 });
  return { course, keyboard, mode };
}

async function closeCourse(page) {
  await page.click("#close");
  await page.waitForFunction(() => window.harness.LMS.state === "finished", null, { timeout: 20000 });
}

/* ---- Learner journeys ---- */
const btn = (f, name) => f.getByRole("button", { name, exact: false }).first();

async function storyAndTells(f) {
  await btn(f, "Start the module").click();
  for (let i = 0; i < 4; i++) await btn(f, "Continue").click();
  await btn(f, "Start part 2").click();
  for (let i = 0; i < 4; i++) await btn(f, "Next tell").click();
  await btn(f, "Continue to the recap").click();
  await btn(f, "Start part 3").click();
  await f.waitForSelector("#h-inbox");
}

async function openEmail(f, id) {
  // On narrow screens the list hides while a message is open, like a phone mail app
  if (!(await f.isVisible(`.msg[data-open="${id}"]`))) await f.click(".reader__back");
  await f.click(`.msg[data-open="${id}"]`);
}

async function sort(f, e, { answer, keyboard } = {}) {
  await openEmail(f, e.id);
  const decision = answer || (e.phish ? "R" : "S");
  if (keyboard) {
    await f.focus(`[data-answer="${decision}"]`);
    await keyboard.press("Enter");
  } else {
    await f.click(`[data-answer="${decision}"]`);
  }
  await f.waitForSelector("#verdict");
}

async function takeCheck(f, answers) {
  for (let i = 0; i < answers.length; i++) {
    await f.check(`input[name="q${i + 1}"][value="${answers[i]}"]`);
    await btn(f, "Check my answer").click();
    await f.waitForSelector("#feedback");
    await btn(f, i === answers.length - 1 ? "See my results" : "Next question").click();
  }
  await f.waitForSelector("#h-results");
}

function apiErrors(log) {
  return log.filter((e) => e.error && e.error !== "0");
}

module.exports = { assert, fs, path, ROOT, TIMESPAN, CMITIME, Bookmark, content, EMAIL_IDS, decode, CORRECT, runner, openHarness, lms, launch, closeCourse, btn, storyAndTells, openEmail, sort, takeCheck, apiErrors };
