#!/usr/bin/env node
/* Runs every test suite in order and stops with a non-zero exit if any fails. */
const { spawnSync } = require("child_process");
const path = require("path");

const SUITES = ["bookmark.test.cjs", "package.test.cjs", "scorm.test.cjs", "quirks.test.cjs", "scorm-again.test.cjs", "edge.test.cjs"];
const failed = [];
for (const s of SUITES) {
  console.log(`\n=== ${s} ===`);
  const r = spawnSync(process.execPath, [path.join(__dirname, s)], { stdio: "inherit" });
  if (r.status !== 0) failed.push(s);
}
console.log(failed.length ? `\nFailed: ${failed.join(", ")}` : `\nAll ${SUITES.length} suites passed.`);
process.exit(failed.length ? 1 : 0);
