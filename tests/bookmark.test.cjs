#!/usr/bin/env node
/* Unit tests for the bookmark format (assets/bookmark.js). */
const L = require("./lib.cjs");
const { assert, Bookmark, EMAIL_IDS, decode, content } = L;
const Q = content.questions.length;
const { check, count } = L.runner("Bookmark format");

const base = () => ({ v: 2, at: "welcome", done: [], ib: {}, seen: [], open: null, q: Array(Q).fill(null), qk: Array(Q).fill(0), att: 1, score: null, res: null, ic: 0, lp: {} });

(async () => {
  const states = [];
  states.push(base());
  states.push(Object.assign(base(), { at: "tells-6", done: ["story"], lp: { story: "story-5", tells: "tells-6" } }));
  states.push(Object.assign(base(), { at: "inbox", done: ["story", "tells"], ib: { e1: "R", e2: "S", e3: "R" }, seen: ["e1", "e2", "e3", "e4"], open: "e4", ic: 3, lp: { story: "story-5", tells: "tells-6" } }));
  // worst case: everything filled with the longest values
  states.push(Object.assign(base(), { at: "results", done: ["story", "tells", "inbox", "check"], ib: Object.fromEntries(EMAIL_IDS.map((id) => [id, "R"])), seen: EMAIL_IDS.slice(), open: "e8", q: Array(Q).fill(3), qk: Array(Q).fill(1), att: 999, score: 100, res: "passed", ic: 9999, lp: { story: "story-5", tells: "tells-6", check: "results" } }));

  await check("round trip: every state decodes to what was encoded", () => {
    for (const s of states) {
      const str = Bookmark.encode(s, EMAIL_IDS, Q);
      const back = decode(str);
      assert(back, `failed to decode ${str}`);
      for (const k of ["at", "ib", "open", "q", "qk", "att", "score", "res", "ic"]) assert.deepStrictEqual(back[k], s[k], `${k} in ${str}`);
      assert.deepStrictEqual(back.done.sort(), s.done.slice().sort());
      assert.deepStrictEqual(back.seen.sort(), s.seen.slice().sort());
      for (const p of ["story", "tells", "check"]) assert.strictEqual(back.lp[p], s.lp[p], `lp.${p}`);
    }
  });

  await check("worst case is far under 255 characters", () => {
    const longest = Math.max(...states.map((s) => Bookmark.encode(s, EMAIL_IDS, Q).length));
    assert(longest <= 80, `longest bookmark is ${longest} characters`);
  });

  await check("any cut-off bookmark is rejected", () => {
    const str = Bookmark.encode(states[2], EMAIL_IDS, Q);
    for (let n = 0; n < str.length; n++) assert.strictEqual(decode(str.slice(0, n)), null, `accepted ${n} characters`);
  });

  await check("any single changed character is rejected", () => {
    const str = Bookmark.encode(states[3], EMAIL_IDS, Q);
    const alphabet = "abcdefghijklmnopqrstuvwxyz0123456789_-";
    for (let i = 0; i < str.length; i++) {
      for (const c of alphabet) {
        if (c === str[i]) continue;
        const bad = str.slice(0, i) + c + str.slice(i + 1);
        assert.strictEqual(decode(bad), null, `accepted ${bad}`);
      }
    }
  });

  await check("junk, JSON from milestone 1, and empty values are not mistaken for a bookmark", () => {
    for (const junk of ["", "null", "{}", '{"v":1}', "B2_", "B2_w_0", "%%%", "B2_w_0_--------_0_0_------_0_1_-_-_0_000_zzzzzzz"]) assert.strictEqual(decode(junk), null, junk);
  });

  console.log(`\n${count()} checks passed.`);
})().catch(() => process.exit(1));
