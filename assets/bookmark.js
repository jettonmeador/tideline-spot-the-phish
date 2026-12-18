/* Spot the phish · bookmark format
   The learner's progress, packed into a short string for cmi.suspend_data.
   Some LMSs keep only 255 characters, so the format stays well under that
   (about 60 characters). A checksum at the end lets the module notice when
   an LMS hands back a damaged or cut-off bookmark, so it can fall back to
   cmi.core.lesson_location instead of trusting bad data.

   Format, fields joined with "_":
     B2  at  done  inbox  seen  open  answers  checked  attempt  score  result  interactions  last  checksum
   e.g. B2_i_3_rsr-----_07_3_------_00_1_-_-_3_56c_k2x9f                  */
(function (root) {
  "use strict";

  const PARTS = ["story", "tells", "inbox", "check"];
  const MAX = 255;

  function checksum(s) {
    let h = 0x811c9dc5; // FNV-1a
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    return h.toString(36).padStart(7, "0");
  }

  function atCode(at) {
    if (at === "welcome") return "w";
    if (at === "results") return "r";
    if (at === "inbox") return "i";
    const m = /^(story|tells|check)-(\d)$/.exec(at);
    if (!m) throw new Error("unknown location " + at);
    return m[1][0] + m[2];
  }
  function atFromCode(c) {
    if (c === "w") return "welcome";
    if (c === "r") return "results";
    if (c === "i") return "inbox";
    const m = /^([stc])(\d)$/.exec(c);
    if (!m) throw new Error("bad location");
    return { s: "story", t: "tells", c: "check" }[m[1]] + "-" + m[2];
  }
  const bits = (flags) => flags.reduce((n, f, i) => n | (f ? 1 << i : 0), 0).toString(16);
  const unbits = (hex, len) => {
    if (!/^[0-9a-f]+$/.test(hex)) throw new Error("bad bits");
    const n = parseInt(hex, 16);
    if (n >= 1 << len) throw new Error("bits out of range");
    return Array.from({ length: len }, (_, i) => !!(n & (1 << i)));
  };
  const int = (s, min, max) => {
    if (!/^\d{1,4}$/.test(s)) throw new Error("bad number");
    const n = Number(s);
    if (n < min || n > max) throw new Error("number out of range");
    return n;
  };

  /* state -> string */
  function encode(state, emailIds, qCount) {
    const lp = (part) => {
      const v = state.lp && state.lp[part];
      if (!v) return "0";
      if (v === "results") return "r";
      return v.split("-")[1] || "0";
    };
    const body = [
      "B2",
      atCode(state.at),
      bits(PARTS.map((p) => state.done.includes(p))),
      emailIds.map((id) => (state.ib[id] === "R" ? "r" : state.ib[id] === "S" ? "s" : "-")).join(""),
      bits(emailIds.map((id) => state.seen.includes(id))),
      state.open ? String(emailIds.indexOf(state.open) + 1) : "0",
      state.q.map((a) => (a == null ? "-" : String(a))).join(""),
      bits(state.qk.map(Boolean)),
      String(state.att),
      state.score == null ? "-" : String(state.score),
      state.res ? state.res[0] : "-",
      String(state.ic),
      lp("story") + lp("tells") + lp("check"),
    ].join("_");
    const out = body + "_" + checksum(body);
    if (out.length > MAX) throw new Error("bookmark too long");
    return out;
  }

  /* string -> state, or null if it is missing, damaged or from elsewhere */
  function decode(str, emailIds, qCount, maxOptions) {
    try {
      if (typeof str !== "string" || !str.startsWith("B2_")) return null;
      const cut = str.lastIndexOf("_");
      const body = str.slice(0, cut);
      if (checksum(body) !== str.slice(cut + 1)) return null;
      const f = body.split("_");
      if (f.length !== 13) return null;
      const [, at, done, inbox, seen, open, q, qk, att, score, res, ic, lp] = f;
      if (inbox.length !== emailIds.length || !/^[rs-]+$/.test(inbox)) return null;
      if (q.length !== qCount || !new RegExp(`^[0-${maxOptions - 1}-]+$`).test(q)) return null;
      if (!/^[0-9r]{3}$/.test(lp)) return null;
      const doneFlags = unbits(done, PARTS.length);
      const seenFlags = unbits(seen, emailIds.length);
      const ib = {};
      inbox.split("").forEach((c, i) => {
        if (c !== "-") ib[emailIds[i]] = c === "r" ? "R" : "S";
      });
      const openN = int(open, 0, emailIds.length);
      const lpOut = {};
      const lpDecode = (c, part) => (c === "0" ? null : c === "r" ? "results" : `${part}-${c}`);
      [["story", lp[0]], ["tells", lp[1]], ["check", lp[2]]].forEach(([p, c]) => {
        const v = lpDecode(c, p);
        if (v) lpOut[p] = v;
      });
      if (ib && Object.keys(ib).length) lpOut.inbox = "inbox";
      return {
        v: 2,
        at: atFromCode(at),
        done: PARTS.filter((p, i) => doneFlags[i]),
        ib,
        seen: emailIds.filter((id, i) => seenFlags[i]),
        open: openN ? emailIds[openN - 1] : null,
        q: q.split("").map((c) => (c === "-" ? null : Number(c))),
        qk: unbits(qk, qCount).map((b) => (b ? 1 : 0)),
        att: int(att, 1, 999),
        score: score === "-" ? null : int(score, 0, 100),
        res: res === "p" ? "passed" : res === "f" ? "failed" : res === "-" ? null : (() => { throw new Error("bad result"); })(),
        ic: int(ic, 0, 9999),
        lp: lpOut,
      };
    } catch (e) {
      return null;
    }
  }

  const api = { encode, decode, checksum, MAX, PARTS };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.STP = root.STP || {};
  root.STP.Bookmark = api;
})(typeof window !== "undefined" ? window : globalThis);
