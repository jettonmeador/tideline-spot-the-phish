/* Spot the phish · module logic
   One page, several screens. The learner's place (cmi.core.lesson_location)
   and progress (cmi.suspend_data) are saved so a learner who leaves comes
   back to the same spot. Saving is kind to slow or fussy LMSs: a value is
   only sent when it changed, key moments (an answer, a finished part, the
   score) are committed straight away, and everything else is committed in
   batches. */
(function () {
  "use strict";

  const S = window.STP;
  const { Scorm, Bookmark, icon, scenes } = S;
  const BATCH_MS = 4000; // commit ordinary progress at most this often
  const EMAIL_IDS = S.emails.map((e) => e.id);
  const PASS_DEFAULT = 80;
  const STORY_N = S.story.length;
  const TELLS_N = S.tells.length + 1; // five tells and a recap
  const Q_N = S.questions.length;
  const LETTERS = ["a", "b", "c", "d", "e", "f"];
  /* Touch screens get "press and hold"; mouse users get "rest your pointer". */
  const touch = () => window.matchMedia && matchMedia("(hover: none) and (pointer: coarse)").matches;
  const TELL_LABEL = { sender: "Sender address", urgency: "Pressure to act now", link: "Link doesn't match", attachment: "Unexpected attachment", request: "Login or payment request" };

  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const nl = (s) => esc(s).replace(/\n/g, "<br>");
  const $ = (sel, el) => (el || document).querySelector(sel);
  const $$ = (sel, el) => Array.from((el || document).querySelectorAll(sel));

  const fresh = () => ({ v: 2, at: "welcome", done: [], ib: {}, seen: [], open: null, q: Array(Q_N).fill(null), qk: Array(Q_N).fill(0), att: 1, score: null, res: null, ic: 0, lp: {} });

  let state = fresh();
  let mastery = PASS_DEFAULT;
  let learner = "";
  let qa = false; // preview-only review links (?screen=…) do not save
  let mobileView = "list";
  let exited = false;
  let tracking = true; // false in LMS review/browse mode

  const mainEl = () => $("#main");

  /* ---------------- Persistence ---------------- */

  function lessonLocation() {
    return state.at === "inbox" && state.open ? `inbox:${state.open}` : state.at;
  }

  /* Values last sent to the LMS, so unchanged values are never re-sent. */
  const sent = {};
  let needCommit = false;
  let batchTimer = null;

  function put(key, value) {
    value = String(value);
    if (sent[key] === value) return true;
    if (Scorm.set(key, value)) {
      sent[key] = value;
      needCommit = true;
      return true;
    }
    return false;
  }

  /* If the LMS stops accepting saves (often a timed-out session after the
     learner steps away), say so plainly and keep retrying quietly. */
  const RETRY_MS = 10000;
  let saveProblem = false;
  function setSaveProblem(on) {
    if (on === saveProblem) return;
    saveProblem = on;
    const el = document.getElementById("save-warning");
    if (!el) return;
    el.hidden = !on;
    el.innerHTML = on
      ? `<div class="save-warning__inner">${icon("cross")}<p><strong>Your progress isn't saving right now.</strong> Your learning system may have timed out. Choose Save and exit, then open the module again. You'll pick up from your last saved point.</p></div>`
      : "";
    if (!on) announce("Your progress is saving again.");
  }

  /* Record progress. urgent: send and commit now (an answer, a finished part,
     the score). Otherwise: send and commit together within BATCH_MS. */
  function save({ urgent = false } = {}) {
    if (qa || exited || !tracking) return; // review and browse modes leave the record alone
    if (urgent) return flush();
    if (!batchTimer) batchTimer = setTimeout(flush, BATCH_MS);
  }

  function flush({ commit = true } = {}) {
    clearTimeout(batchTimer);
    batchTimer = null;
    if (qa || exited || !tracking) return; // review and browse modes leave the record alone
    let ok = put("cmi.core.lesson_location", lessonLocation());
    ok = put("cmi.suspend_data", Bookmark.encode(state, EMAIL_IDS, Q_N)) && ok;
    if (commit && needCommit) {
      if (Scorm.commit()) needCommit = false;
      else ok = false;
    }
    if (Scorm.mode !== "lms") return;
    setSaveProblem(!ok);
    if (!ok && !batchTimer) batchTimer = setTimeout(flush, RETRY_MS);
  }

  /* Returns "resumed", "recovered" (bookmark damaged, rebuilt from the
     location), "lost" (nothing usable) or "" (a first visit). */
  function restore() {
    const raw = Scorm.get("cmi.suspend_data");
    const loc = Scorm.get("cmi.core.lesson_location");
    sent["cmi.suspend_data"] = raw;
    sent["cmi.core.lesson_location"] = loc;
    if (!raw && !loc) return "";
    let s = Bookmark.decode(raw, EMAIL_IDS, Q_N, 4) || fromV1(raw);
    if (s) {
      state = Object.assign(fresh(), s);
      // lesson_location wins if it disagrees with the saved snapshot
      const [at, open] = (loc || "").split(":");
      if (validLocation(at)) {
        state.at = at;
        if (open && EMAIL_IDS.includes(open)) state.open = open;
      }
      if (!validLocation(state.at) || !unlocked(partOf(state.at))) state.at = "welcome";
      return "resumed";
    }
    if (loc && validLocation(loc.split(":")[0])) {
      fromLocation(loc.split(":")[0]);
      return "recovered";
    }
    return "lost";
  }

  /* Bookmarks written by milestone 1 (JSON) still resume. */
  function fromV1(raw) {
    if (!raw || raw[0] !== "{") return null;
    try {
      const s = JSON.parse(raw);
      return s && s.v === 1 && Array.isArray(s.done) ? s : null;
    } catch (e) {
      return null;
    }
  }

  /* The bookmark was damaged: rebuild what we can from the location alone.
     Parts before it count as done; answers inside the current part are lost,
     so the learner restarts that part. A recorded result is kept. */
  function fromLocation(at) {
    state = fresh();
    const part = partOf(at);
    const order = S.parts.map((p) => p.id);
    order.slice(0, Math.max(0, order.indexOf(part))).forEach(markDone);
    state.at = { story: at, tells: at, inbox: "inbox", check: "check-1" }[part] || "welcome";
    const status = Scorm.get("cmi.core.lesson_status");
    const raw = parseInt(Scorm.get("cmi.core.score.raw"), 10);
    if ((status === "passed" || status === "failed") && Number.isFinite(raw)) {
      order.forEach(markDone);
      state.res = status;
      state.score = raw;
      state.at = "results";
    }
    state.ic = parseInt(Scorm.get("cmi.interactions._count"), 10) || 0;
  }

  function validLocation(loc) {
    if (loc === "welcome" || loc === "results" || loc === "inbox") return true;
    const m = /^(story|tells|check)-(\d+)$/.exec(loc || "");
    if (!m) return false;
    const n = Number(m[2]);
    return n >= 1 && n <= { story: STORY_N, tells: TELLS_N, check: Q_N }[m[1]];
  }

  /* ---------------- Parts and progress ---------------- */

  function partOf(loc) {
    if (!loc || loc === "welcome") return null;
    if (loc === "results") return "check";
    return loc.split("-")[0];
  }

  function unlocked(partId) {
    if (!partId || !tracking) return true; // review and browse modes open every part
    const i = S.parts.findIndex((p) => p.id === partId);
    return i <= 0 || state.done.includes(S.parts[i - 1].id);
  }

  function markDone(partId) {
    if (!state.done.includes(partId)) state.done.push(partId);
  }

  /* How far through each part the learner is, from 0 to 1. */
  function partProgress() {
    const loc = state.at;
    const n = Number(loc.split("-")[1] || 0);
    const frac = (part, steps, current) => (state.done.includes(part) ? 1 : current / steps);
    return {
      story: frac("story", STORY_N, partOf(loc) === "story" ? n - 1 : 0),
      tells: frac("tells", TELLS_N, partOf(loc) === "tells" ? n - 1 : 0),
      inbox: frac("inbox", S.emails.length, Object.keys(state.ib).length),
      check: frac("check", Q_N, state.qk.filter(Boolean).length),
    };
  }

  /* Overall percent, weighted by the number of steps in each part, from the
     same numbers the meter segments show. */
  function progressPercent() {
    const pp = partProgress();
    const steps = { story: STORY_N, tells: TELLS_N, inbox: S.emails.length, check: Q_N };
    const total = Object.values(steps).reduce((a, b) => a + b, 0);
    return Math.round((Object.keys(steps).reduce((n, k) => n + pp[k] * steps[k], 0) / total) * 100);
  }

  /* ---------------- Navigation ---------------- */

  function go(loc, opts = {}) {
    state.at = loc;
    const part = partOf(loc);
    if (part) state.lp[part] = loc;
    render(opts);
    save({ urgent: !!opts.urgent });
  }

  function goPart(partId) {
    if (!unlocked(partId)) {
      const i = S.parts.findIndex((p) => p.id === partId);
      announce(`Part ${i + 1} is locked. Finish part ${i} first.`);
      return;
    }
    if (partId === "check" && state.res) return go("results");
    const first = { story: "story-1", tells: "tells-1", inbox: "inbox", check: "check-1" }[partId];
    go(state.lp[partId] || first);
  }

  function announce(msg) {
    const a = $("#announcer");
    a.textContent = "";
    setTimeout(() => (a.textContent = msg), 50);
  }

  /* ---------------- Header ---------------- */

  function renderHeader() {
    const current = partOf(state.at);
    $("#parts").innerHTML = S.parts
      .map((p, i) => {
        const isDone = state.done.includes(p.id);
        const isOpen = unlocked(p.id);
        const status = isDone ? "done" : isOpen ? (current === p.id ? "in progress" : "not started") : "locked";
        return `<li><button type="button" class="parts__btn${isDone ? " is-done" : ""}${!isOpen ? " is-locked" : ""}" data-part="${p.id}"
          ${current === p.id ? 'aria-current="step"' : ""} ${!isOpen ? 'aria-disabled="true"' : ""}>
          <span class="parts__n" aria-hidden="true">${isDone ? icon("check") : !isOpen ? icon("lock") : p.n}</span>
          <span class="parts__label"><span class="tl-visually-hidden">Part ${p.n}: </span>${esc(p.short)}</span>
          <span class="tl-visually-hidden">, ${status}</span>
        </button></li>`;
      })
      .join("");
    const pp = partProgress();
    const pct = progressPercent();
    const cur = S.parts.find((p) => p.id === current);
    const meter = $("#meter");
    meter.setAttribute("aria-valuenow", String(pct));
    meter.setAttribute("aria-valuetext", `${pct}% complete${cur ? `, part ${cur.n} of 4: ${cur.title}` : ""}`);
    $("#meter-parts").innerHTML = S.parts
      .map((p) => `<span class="meter__seg${current === p.id ? " is-current" : ""}"><span class="meter__fill" style="width:${Math.round(pp[p.id] * 100)}%"></span></span>`)
      .join("");
    $("#meter-text").textContent = `${pct}%`;
  }

  /* ---------------- Screens ---------------- */

  function stepNav({ back, next, nextLabel, count }) {
    return `<div class="stepnav">
      ${back ? `<button type="button" class="tl-btn tl-btn--secondary" data-go="${back}">${icon("back")}Go back</button>` : "<span></span>"}
      ${count ? `<p class="stepnav__count">${count}</p>` : ""}
      ${next ? `<button type="button" class="tl-btn tl-btn--primary" data-go="${next}">${esc(nextLabel || "Continue")}${icon("next")}</button>` : ""}
    </div>`;
  }

  /* "Rivera, Sam" -> "Sam"; "SAM RIVERA" -> "Sam". No greeting for IDs,
     email addresses or anything that doesn't look like a name. */
  function greetingName(raw) {
    const name = String(raw || "").trim();
    if (!name || /[@\d_]/.test(name)) return "";
    const part = (name.includes(",") ? name.split(",")[1] : name).trim().split(/\s+/)[0] || "";
    if (!/^\p{L}[\p{L}'’.-]*$/u.test(part) || part.length < 2 || part.length > 30) return "";
    return part === part.toUpperCase() ? part.charAt(0) + part.slice(1).toLowerCase() : part;
  }

  function overline(partId) {
    const p = S.parts.find((x) => x.id === partId);
    return `<p class="tl-overline">Part ${p.n} · ${esc(p.title)}</p>`;
  }

  function screenWelcome() {
    const resume = state.done.length || state.at !== "welcome";
    const firstName = learner;
    return `<section class="screen screen--welcome" aria-labelledby="h-welcome">
      <div class="split">
        <div class="split__text">
          <p class="tl-overline">Security awareness</p>
          <h1 class="tl-display" id="h-welcome" tabindex="-1">Spot the <em>Phish</em></h1>
          <p class="tl-lede">${firstName ? `Hi ${esc(firstName)}. ` : ""}Most cyberattacks start with an email. In about ten minutes you'll learn how to spot one, and what to do when you do.</p>
          <dl class="facts">
            <div><dt>Time</dt><dd>About 10 minutes</dd></div>
            <div><dt>Parts</dt><dd>4, in order</dd></div>
            <div><dt>To pass</dt><dd>${mastery}% on the check</dd></div>
          </dl>
          <div class="tl-btn-group welcome-start">
            <button type="button" class="tl-btn tl-btn--primary" data-action="start">${resume ? "Continue where you left off" : "Start the module"}${icon("next")}</button>
          </div>
          <p class="tl-small">Your place is saved as you go, so you can stop and come back. It works on a phone too.</p>
          <h2 class="welcome-h">By the end, you'll be able to</h2>
          <ul class="goals">${S.goals.map((g) => `<li>${icon("check")}<span>${esc(g)}</span></li>`).join("")}</ul>
          <h2 class="welcome-h">What's inside</h2>
          <ol class="part-list">
            ${S.parts.map((p) => `<li><span class="part-list__n" aria-hidden="true">${p.n}</span><span class="part-list__title">${esc(p.title)}</span><span class="part-list__min">${p.minutes} min</span></li>`).join("")}
          </ol>
        </div>
        <div class="split__art">${scenes.welcome()}</div>
      </div>
    </section>`;
  }

  function screenStory(n) {
    const s = S.story[n - 1];
    const last = n === STORY_N;
    return `<section class="screen screen--story" aria-labelledby="h-story">
      <div class="split split--story">
        <figure class="split__art">${scenes[s.art](s.alt)}</figure>
        <div class="split__text">
          ${overline("story")}
          <p class="eyebrow">${esc(s.overline)}</p>
          <h1 class="tl-h2" id="h-story" tabindex="-1">${esc(s.title)}</h1>
          ${s.body.map((p) => `<p class="tl-body">${esc(p)}</p>`).join("")}
          ${s.key ? `<div class="tl-callout tl-callout--key">${icon("info")}<p class="tl-callout__title">Worth remembering</p><p class="tl-callout__body">${esc(s.key)}</p></div>` : ""}
          ${stepNav({ back: n > 1 ? `story-${n - 1}` : "welcome", next: last ? "@story-done" : `story-${n + 1}`, nextLabel: last ? "Start part 2: the five tells" : "Continue", count: `Scene ${n} of ${STORY_N}` })}
        </div>
      </div>
    </section>`;
  }

  function simLink(text, href, id, cls = "") {
    return `<span class="sim-link-wrap"><a class="sim-link ${cls}" href="${esc(href)}" data-tip="${id}" aria-describedby="${id}">${esc(text)}</a><span class="sim-tip" role="tooltip" id="${id}" hidden><span class="sim-tip__label">Real address</span><span class="sim-tip__url">${esc(href)}</span><span class="sim-tip__note">Practice email: links don't open.</span></span></span>`;
  }

  function tellExample(kind) {
    const mark = (s) => `<mark class="tell-mark">${esc(s)}</mark>`;
    const note = (s) => `<p class="anno">${icon("next", "anno__icon")}<span>${s}</span></p>`;
    switch (kind) {
      case "sender":
        return `<div class="mini">
            <div class="mini__from"><span class="avatar" aria-hidden="true">IT</span><div><p class="mini__name">IT Service Desk</p><p class="mini__addr">it-support@${mark("harborviewcu-helpdesk.test")}</p></div></div>
            ${note("Extra words joined to the real name. Harborview's address is <strong>harborviewcu.example</strong>.")}
          </div>
          <div class="mini">
            <div class="mini__from"><span class="avatar" aria-hidden="true">PT</span><div><p class="mini__name">Payroll Team</p><p class="mini__addr">payroll@harborviewcu.example.${mark("payroll-update.test")}</p></div></div>
            ${note("The real domain is always at the very end. This one belongs to payroll-update.test.")}
          </div>`;
      case "urgency":
        return `<div class="mini">
            <p class="mini__subject">FINAL NOTICE: your mailbox will be locked ${mark("in 2 hours")}</p>
            <p class="mini__text">${mark("Act now")} to avoid losing access to your email. ${mark("Don't share this message.")}</p>
            ${note("A short deadline, a threat, and secrecy. Real teams give you time and don't ask you to hide things.")}
          </div>`;
      case "link":
        return `<div class="mini">
            <p class="mini__text">To review your benefits, go to ${simLink("intranet.harborviewcu.example/benefits", "http://harborviewcu-benefits.test/login", "tip-tell")}.</p>
            ${note("The text shows the intranet. The real address belongs to harborviewcu-benefits.test.")}
          </div>`;
      case "attachment":
        return `<div class="mini">
            <p class="mini__text">Please see the attached invoice and pay today.</p>
            <div class="attach attach--static">${icon("file")}<span><span class="attach__name">${mark("Invoice_4471.zip")}</span><span class="attach__meta">Compressed folder · 212 KB</span></span></div>
            ${note("A .zip file from a supplier who doesn't usually send one. Compressed files can hide harmful programs.")}
          </div>`;
      case "request":
        return `<div class="mini">
            <p class="mini__text">To keep your account active, please ${mark("confirm your username and password")} on the next page.</p>
          </div>
          <div class="mini">
            <p class="mini__text">Could you ${mark("buy five $100 gift cards")} and send me the codes?</p>
            ${note("Passwords, bank details, money, and gift cards are what attackers are after.")}
          </div>`;
    }
    return "";
  }

  function screenTell(n) {
    if (n === TELLS_N) return screenTellRecap();
    const t = S.tells[n - 1];
    return `<section class="screen screen--tell" aria-labelledby="h-tell">
      <div class="wrap">
        ${overline("tells")}
        <ol class="tell-strip" aria-label="Your progress through the five tells">
          ${S.tells.map((x, i) => `<li class="${i + 1 < n ? "is-past" : i + 1 === n ? "is-now" : ""}"${i + 1 === n ? ' aria-current="step"' : ""}><span class="tl-visually-hidden">Tell ${i + 1}: </span>${icon(x.icon)}<span class="tell-strip__name">${esc(x.name)}</span></li>`).join("")}
        </ol>
        <div class="tell">
          <div class="tell__text">
            <p class="eyebrow">Tell ${n} of ${S.tells.length}</p>
            <h1 class="tl-h2" id="h-tell" tabindex="-1">${esc(t.name)}</h1>
            <p class="tl-body">${esc(t.lead)}</p>
            <div class="tl-callout tl-callout--note">${icon("check")}<p class="tl-callout__title">What to do</p><p class="tl-callout__body">${esc(t.check)}</p></div>
            ${t.phone ? `<p class="tl-small tell__phone">${esc(touch() ? t.phoneTouch : t.phone)}</p>` : ""}
          </div>
          <div class="tell__example">
            <p class="example-label">Example</p>
            ${tellExample(t.example)}
          </div>
        </div>
        ${stepNav({ back: n > 1 ? `tells-${n - 1}` : "story-" + STORY_N, next: `tells-${n + 1}`, nextLabel: n === S.tells.length ? "Continue to the recap" : "Next tell", count: `Tell ${n} of ${S.tells.length}` })}
      </div>
    </section>`;
  }

  function screenTellRecap() {
    return `<section class="screen screen--tell" aria-labelledby="h-recap">
      <div class="wrap wrap--narrow">
        ${overline("tells")}
        <h1 class="tl-h2" id="h-recap" tabindex="-1">One tell is <em>enough</em></h1>
        <p class="tl-lede">You don't need to find all five. If you see even one, don't click, don't reply, and report the email.</p>
        <ul class="recap">
          ${S.tells.map((t) => `<li>${icon(t.icon)}<span><strong>${esc(t.name)}.</strong> ${esc(t.check.split(".")[0])}.</span></li>`).join("")}
        </ul>
        <div class="tl-callout tl-callout--tip">${icon("flag")}<p class="tl-callout__title">Not sure? Report it anyway.</p><p class="tl-callout__body">The security team would rather check a safe email than miss a real attack. Reporting never gets you in trouble.</p></div>
        ${stepNav({ back: `tells-${S.tells.length}`, next: "@tells-done", nextLabel: "Start part 3: practice inbox" })}
      </div>
    </section>`;
  }

  /* ---- Inbox simulator ---- */

  function initials(name) {
    const first = name.split(/\s+/)[0];
    if (/^[A-Z]{2,3}$/.test(first)) return first;
    return name
      .replace(/&/g, "")
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0])
      .join("")
      .toUpperCase();
  }

  function isCorrect(e) {
    const a = state.ib[e.id];
    return a && (a === "R") === e.phish;
  }

  function inboxCounts() {
    const sorted = S.emails.filter((e) => state.ib[e.id]);
    return { sorted: sorted.length, correct: sorted.filter(isCorrect).length, total: S.emails.length };
  }

  function listItem(e) {
    const unread = !state.seen.includes(e.id);
    const a = state.ib[e.id];
    const status = a
      ? `<span class="msg__status ${isCorrect(e) ? "is-correct" : "is-incorrect"}">${icon(a === "R" ? "flag" : "shield")}${a === "R" ? "Reported" : "Marked safe"}<span class="msg__result">· ${isCorrect(e) ? "Correct" : "Not quite"}</span></span>`
      : "";
    return `<li><button type="button" class="msg${unread ? " is-unread" : ""}" data-open="${e.id}" ${state.open === e.id ? 'aria-current="true"' : ""}>
      <span class="avatar" aria-hidden="true">${esc(initials(e.fromName))}</span>
      <span class="msg__main">
        <span class="msg__row">${unread ? '<span class="msg__dot" aria-hidden="true"></span><span class="tl-visually-hidden">Unread. </span>' : ""}<span class="msg__from">${esc(e.fromName)}</span><span class="tl-visually-hidden">. </span><span class="msg__time">${esc(e.time)}</span></span>
        <span class="tl-visually-hidden">. </span><span class="msg__subject">${esc(e.subject)}</span>
        <span class="tl-visually-hidden">. </span><span class="msg__preview">${esc(e.preview)}</span>
        ${status ? `<span class="tl-visually-hidden">. </span>${status}` : ""}
      </span>
    </button></li>`;
  }

  function verdict(e) {
    const a = state.ib[e.id];
    const ok = isCorrect(e);
    const what = e.phish ? "This is phishing" : "This email is safe";
    const did = a === "R" ? "You reported it." : "You marked it safe.";
    const rows = S.tellIds
      .map((id) => {
        const present = e.phish && e.tells[id];
        const clearNote = !e.phish && e.clear && e.clear[id];
        if (present) return `<li class="is-present">${icon("flag")}<span><strong>${TELL_LABEL[id]}: found.</strong> ${esc(present)}</span></li>`;
        if (clearNote) return `<li class="is-clear">${icon("check")}<span><strong>${TELL_LABEL[id]}: checks out.</strong> ${esc(clearNote)}</span></li>`;
        return `<li class="is-absent">${icon("check")}<span><strong>${TELL_LABEL[id]}:</strong> not in this email.</span></li>`;
      })
      .join("");
    const next = S.emails.find((x) => !state.ib[x.id]);
    return `<div class="verdict ${ok ? "verdict--correct" : "verdict--incorrect"}">
      <p class="verdict__title" id="verdict" tabindex="-1">${icon(ok ? "check" : "cross")}<span><strong>${ok ? "Correct." : "Not quite."}</strong> ${what}. ${did}</span></p>
      <p class="verdict__summary">${esc(e.summary)}</p>
      <h3 class="verdict__h">${e.phish ? "Tells in this email" : "What you can check"}</h3>
      <ul class="tellcheck">${rows}</ul>
      <div class="tl-btn-group">
        ${next ? `<button type="button" class="tl-btn tl-btn--primary" data-open="${next.id}">Open the next email${icon("next")}</button>` : `<button type="button" class="tl-btn tl-btn--primary" data-go="@inbox-done">Start part 4: knowledge check${icon("next")}</button>`}
        <button type="button" class="tl-btn tl-btn--text mail__back-inline" data-action="back-to-list">Back to inbox</button>
      </div>
    </div>`;
  }

  function reader(e) {
    if (!e) {
      const c = inboxCounts();
      return `<div class="reader reader--empty">${icon("inbox", "reader__empty-icon")}<p class="reader__empty-title">${c.sorted === c.total ? "All emails sorted" : "Select an email to read it"}</p><p class="tl-small">${c.sorted} of ${c.total} sorted</p></div>`;
    }
    const wide = window.matchMedia("(min-width: 48rem)").matches;
    let tip = 0;
    const body = e.body
      .map((b) => {
        if (b.p) return `<p>${nl(b.p)}</p>`;
        if (b.link) return `<p>${simLink(b.link, b.href, `tip-${e.id}-${tip++}`)}</p>`;
        if (b.button) return `<p>${simLink(b.button, b.href, `tip-${e.id}-${tip++}`, "sim-link--button")}</p>`;
        if (b.attachment) {
          const id = `tip-${e.id}-${tip++}`;
          return `<div class="sim-link-wrap"><button type="button" class="attach" data-tip="${id}" aria-describedby="${id}">${icon("file")}<span><span class="attach__name">${esc(b.attachment)}</span><span class="attach__meta">${esc(b.kind)} · ${esc(b.size)}</span></span></button><span class="sim-tip" role="tooltip" id="${id}" hidden><span class="sim-tip__label">Attachment</span><span class="sim-tip__url">${esc(b.attachment)}</span><span class="sim-tip__note">Practice email: files don't open.</span></span></div>`;
        }
        return "";
      })
      .join("");
    const answered = state.ib[e.id];
    return `<article class="reader" aria-labelledby="reader-subject">
      <button type="button" class="tl-btn tl-btn--text reader__back" data-action="back-to-list">${icon("back")}Back to inbox</button>
      <h2 class="reader__subject" id="reader-subject" tabindex="-1">${esc(e.subject)}</h2>
      <div class="reader__head">
        <span class="avatar avatar--lg" aria-hidden="true">${esc(initials(e.fromName))}</span>
        <div class="reader__who">
          <button type="button" class="sender" aria-expanded="${wide}" aria-controls="sender-addr">
            <span class="sender__name">${esc(e.fromName)}</span><span class="tl-visually-hidden">, show sender's address</span>
            <svg class="ico sender__chev" viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg>
          </button>
          <p class="sender__addr" id="sender-addr" ${wide ? "" : "hidden"}><span class="tl-visually-hidden">Address: </span>&lt;${esc(e.fromAddr)}&gt;</p>
          <p class="reader__to">To: ${esc(S.me)}</p>
        </div>
        <p class="reader__date">${esc(e.date)}</p>
      </div>
      <div class="reader__body">${body}</div>
      ${answered
        ? verdict(e)
        : `<div class="decide" role="group" aria-labelledby="decide-label">
            <p class="decide__label" id="decide-label">What would you do with this email?</p>
            <div class="decide__btns">
              <button type="button" class="tl-btn tl-btn--secondary decide__btn" data-answer="S">${icon("shield")}Mark safe</button>
              <button type="button" class="tl-btn tl-btn--secondary decide__btn decide__btn--report" data-answer="R">${icon("flag")}Report phishing</button>
            </div>
          </div>`}
    </article>`;
  }

  function screenInbox() {
    const c = inboxCounts();
    const open = S.emails.find((e) => e.id === state.open);
    const unread = S.emails.filter((e) => !state.seen.includes(e.id)).length;
    return `<section class="screen screen--inbox" aria-labelledby="h-inbox">
      <div class="wrap wrap--wide">
        <div class="inbox-intro">
          <div>
            ${overline("inbox")}
            <h1 class="tl-h2" id="h-inbox" tabindex="-1">Sort Harborview's <em>inbox</em></h1>
            <p class="tl-body">You work at Harborview Credit Union. Open each email and look for the tells. ${touch() ? "Tap the sender's name to see the address, and press and hold a link to see where it really goes." : "Check the sender's address, and rest your pointer on a link to see where it really goes."} Then decide.</p>
          </div>
          <p class="inbox-score" id="inbox-score"><span class="inbox-score__n">${c.sorted}<span class="inbox-score__of">/${c.total}</span></span><span class="inbox-score__label">emails sorted${c.sorted ? `, ${c.correct} correct` : ""}</span></p>
        </div>
        <div class="mail" data-view="${open && mobileView === "message" ? "message" : "list"}">
          <div class="mail__bar">
            <span class="mail__app">${icon("inbox")}<span>Mail</span></span>
            <span class="mail__account">${esc(S.me)}</span>
          </div>
          <div class="mail__body">
            <div class="mail__folders" aria-hidden="true">
              <p class="mail__folder is-active">${icon("inbox")}Inbox<span class="mail__count">${unread || ""}</span></p>
              <p class="mail__folder">${icon("next")}Sent</p>
              <p class="mail__folder">${icon("file")}Archive</p>
              <p class="mail__folder">${icon("flag")}Reported</p>
            </div>
            <div class="mail__list">
              <h2 class="mail__list-h">Inbox <span class="tl-visually-hidden">, ${unread} unread</span></h2>
              <ul class="msgs">${S.emails.map(listItem).join("")}</ul>
            </div>
            <div class="mail__reader">${reader(open)}</div>
          </div>
        </div>
        ${c.sorted === c.total ? `<div class="inbox-done"><p class="tl-body"><strong>You've sorted all ${c.total} emails, ${c.correct} correctly.</strong> Next, a short check of six questions.</p>${stepNav({ next: "@inbox-done", nextLabel: "Start part 4: knowledge check" })}</div>` : ""}
      </div>
    </section>`;
  }

  /* ---- Knowledge check ---- */

  function screenCheck(n) {
    const i = n - 1;
    const q = S.questions[i];
    const chosen = state.q[i];
    const checked = !!state.qk[i];
    const ok = checked && chosen === q.answer;
    const opts = q.options
      .map((o, j) => {
        let cls = "";
        let st = "";
        if (checked && j === chosen) {
          cls = ok ? " is-correct" : " is-incorrect";
          st = ok ? `<span class="tl-quiz__status">${icon("check")}Correct</span>` : `<span class="tl-quiz__status">${icon("cross")}Not quite</span>`;
        } else if (checked && j === q.answer) {
          cls = " is-correct is-answer";
          st = `<span class="tl-quiz__status">${icon("check")}Right answer</span>`;
        }
        return `<label class="tl-quiz__option${cls}"><input type="radio" name="${q.id}" value="${j}" ${chosen === j ? "checked" : ""} ${checked ? "disabled" : ""}><span class="tl-quiz__letter" aria-hidden="true">${LETTERS[j]}</span><span class="tl-quiz__text">${esc(o)}</span>${st}</label>`;
      })
      .join("");
    const last = n === Q_N;
    return `<section class="screen screen--check" aria-labelledby="h-check">
      <div class="wrap wrap--narrow">
        ${overline("check")}
        <h1 class="eyebrow eyebrow--h" id="h-check" tabindex="-1">Question ${n} of ${Q_N}${state.att > 1 ? ` · Attempt ${state.att}` : ""}</h1>
        <ol class="qdots" aria-hidden="true">${S.questions.map((x, j) => `<li class="${state.qk[j] ? "is-done" : ""}${j === i ? " is-now" : ""}"></li>`).join("")}</ol>
        <form class="check-form" novalidate>
          <fieldset class="tl-quiz" ${!checked ? 'aria-describedby="q-error"' : ""}>
            <legend class="tl-quiz__question">${esc(q.q)}</legend>
            ${opts}
          </fieldset>
          <p class="tl-error-msg" id="q-error" hidden>${icon("info")}Choose an answer first.</p>
          <div class="check-feedback" id="q-feedback" aria-live="polite">${checked ? `<p class="tl-quiz__feedback${ok ? "" : " tl-quiz__feedback--incorrect"}" id="feedback" tabindex="-1"><strong>${ok ? "Correct." : "Not quite."}</strong> ${esc(q.why)}</p>` : ""}</div>
          <div class="stepnav">
            ${n > 1 ? `<button type="button" class="tl-btn tl-btn--secondary" data-go="check-${n - 1}">${icon("back")}Go back</button>` : "<span></span>"}
            ${checked
              ? `<button type="button" class="tl-btn tl-btn--primary" data-go="${last ? "@check-done" : `check-${n + 1}`}">${last ? "See my results" : "Next question"}${icon("next")}</button>`
              : `<button type="submit" class="tl-btn tl-btn--primary">Check my answer</button>`}
          </div>
        </form>
      </div>
    </section>`;
  }

  function screenResults() {
    const passed = state.res === "passed";
    const correct = state.q.filter((a, i) => a === S.questions[i].answer).length;
    const review = S.questions
      .map((q, i) => {
        const ok = state.q[i] === q.answer;
        return `<li class="${ok ? "is-correct" : "is-incorrect"}">${icon(ok ? "check" : "cross")}<span><span class="review__status">${ok ? "Correct" : "Not quite"}</span><span class="review__q">${esc(q.q)}</span>${ok ? "" : `<span class="review__a">Right answer: ${esc(q.options[q.answer])}</span>`}</span></li>`;
      })
      .join("");
    const exitBtn = Scorm.mode === "lms" ? `<button type="button" class="tl-btn tl-btn--primary" data-action="exit">${icon("exit")}Save and exit</button>` : "";
    const answered = state.q.some((a) => a != null);
    const card = S.card;
    const cardHtml = `<section class="print-card" aria-labelledby="card-h">
          <p class="print-card__brand">Harborview Credit Union · Spot the Phish</p>
          <h2 class="print-card__title" id="card-h">${esc(card.title)}</h2>
          <ol class="print-card__steps">${card.steps.map((st, i) => `<li><span class="print-card__n" aria-hidden="true">${i + 1}</span><span><strong>${esc(st.name)}.</strong> ${esc(st.text)}</span></li>`).join("")}</ol>
          <p class="print-card__clicked">${icon("info")}<span>${esc(card.clicked)}</span></p>
        </section>`;
    return `<section class="screen screen--results" aria-labelledby="h-results">
      <div class="wrap wrap--narrow">
        ${passed ? `<p class="tl-overline">Finished</p>` : overline("check")}
        <h1 class="tl-h2" id="h-results" tabindex="-1">${passed ? "You've <em>finished</em>" : "Not quite there yet"}</h1>
        <div class="score ${passed ? "score--pass" : "score--fail"}">
          <p class="score__n">${state.score}<span>%</span></p>
          <p class="score__text"><span class="score__badge">${icon(passed ? "check" : "cross")}${passed ? "Passed" : "Not passed yet"}</span>
          ${correct} of ${Q_N} correct. The pass mark is ${mastery}%.</p>
        </div>
        <p class="tl-lede">${passed
          ? "Well done. You know the five tells and what to do when you spot one: don't click, report it. That pause protects you, your coworkers, and Harborview's members."
          : `You need ${mastery}% to pass. Review the questions below, look back at the five tells if you like, then try the check again.`}</p>
        ${passed
          ? `<h2 class="tl-h4 card-h">Keep this card handy</h2>
             <p class="tl-body">Print it for your desk, or save it as a PDF from the print window.</p>
             ${cardHtml}
             <div class="tl-btn-group card-actions">
               <button type="button" class="tl-btn tl-btn--secondary" data-action="print">${icon("file")}Print the card</button>
               ${exitBtn}
             </div>`
          : `<div class="tl-btn-group">
               <button type="button" class="tl-btn tl-btn--primary" data-action="retake">${icon("restart")}Retake the check</button>
               <button type="button" class="tl-btn tl-btn--secondary" data-go="tells-1">Review the five tells</button>
             </div>`}
        ${answered ? `<h2 class="tl-h4 review-h">Your answers</h2>
        <ol class="review">${review}</ol>` : ""}
      </div>
    </section>`;
  }

  function screenClosed() {
    return `<section class="screen screen--closed" aria-labelledby="h-closed">
      <div class="wrap wrap--narrow">
        <h1 class="tl-h2" id="h-closed" tabindex="-1">Your progress is <em>saved</em></h1>
        <p class="tl-lede">You can close this window now. ${state.res === "passed" ? "Your result has been sent to your learning system." : "When you open the module again, you'll pick up right where you left off."}</p>
      </div>
    </section>`;
  }

  function screenFor(loc) {
    if (loc === "welcome") return screenWelcome();
    if (loc === "inbox") return screenInbox();
    if (loc === "results") return screenResults();
    const [p, n] = loc.split("-");
    if (p === "story") return screenStory(Number(n));
    if (p === "tells") return screenTell(Number(n));
    if (p === "check") return screenCheck(Number(n));
    return screenWelcome();
  }

  /* ---------------- Render ---------------- */

  function render({ focus = "heading", notice } = {}) {
    renderHeader();
    const main = mainEl();
    main.innerHTML = (notice ? `<div class="wrap wrap--notice"><div class="tl-callout tl-callout--note notice" role="status">${icon("restart")}<p class="tl-callout__title">${esc(notice.title)}</p><p class="tl-callout__body">${esc(notice.body)}</p></div></div>` : "") + screenFor(state.at);
    main.dataset.screen = partOf(state.at) || "welcome";
    document.title = `${titleFor(state.at)} · Spot the Phish`;
    if (focus === "heading") {
      const h = $("h1[tabindex]", main);
      if (h) h.focus({ preventScroll: true });
      window.scrollTo(0, 0);
    } else if (focus) {
      const el = $(focus, main);
      if (el) el.focus();
    }
  }

  function titleFor(loc) {
    const part = partOf(loc);
    if (!part) return "Welcome";
    const p = S.parts.find((x) => x.id === part);
    return `Part ${p.n}: ${p.title}`;
  }

  /* ---------------- Inbox actions ---------------- */

  function openEmail(id, { focusTarget } = {}) {
    state.open = id;
    if (!state.seen.includes(id)) state.seen.push(id);
    mobileView = "message";
    render({ focus: focusTarget || "#reader-subject" });
    save();
  }

  /* The LMS's interaction count is read once at launch; after that the
     module counts for itself (state.ic travels in the bookmark). */
  let lmsInteractions = 0;
  function nextInteractionIndex() {
    return Math.max(lmsInteractions, state.ic);
  }

  function recordInteraction({ id, type, response, correct, result }) {
    if (!tracking) return;
    const n = nextInteractionIndex();
    const k = `cmi.interactions.${n}.`;
    Scorm.set(k + "id", id);
    Scorm.set(k + "type", type);
    Scorm.set(k + "student_response", response);
    Scorm.set(k + "correct_responses.0.pattern", correct);
    Scorm.set(k + "result", result);
    Scorm.set(k + "weighting", "1");
    Scorm.set(k + "time", Scorm.clockTime(new Date()));
    state.ic = n + 1;
    needCommit = true;
  }

  function answerEmail(answer) {
    const e = S.emails.find((x) => x.id === state.open);
    if (!e || state.ib[e.id]) return;
    state.ib[e.id] = answer;
    recordInteraction({ id: `inbox_${e.id}`, type: "true-false", response: answer === "R" ? "t" : "f", correct: e.phish ? "t" : "f", result: isCorrect(e) ? "correct" : "wrong" });
    if (inboxCounts().sorted === S.emails.length) markDone("inbox");
    render({ focus: "#verdict" });
    save({ urgent: true });
  }

  /* Reveal the real address of a practice link or attachment. */
  let pinned = null;
  function showTip(trigger, pin) {
    const tip = document.getElementById(trigger.dataset.tip);
    if (!tip) return;
    $$(".sim-tip").forEach((t) => {
      if (t !== tip) t.hidden = true;
    });
    tip.hidden = false;
    tip.classList.toggle("is-pinned", !!pin);
    if (pin) pinned = tip;
    // keep it inside the viewport
    tip.style.removeProperty("--tip-shift");
    const r = tip.getBoundingClientRect();
    const over = r.right - (document.documentElement.clientWidth - 8);
    if (over > 0) tip.style.setProperty("--tip-shift", `${-over}px`);
    else if (r.left < 8) tip.style.setProperty("--tip-shift", `${8 - r.left}px`);
  }
  function hideTip(trigger, force) {
    const tip = document.getElementById(trigger.dataset.tip);
    if (!tip) return;
    if (!force && tip === pinned) return;
    tip.hidden = true;
    if (tip === pinned) pinned = null;
  }
  function hideAllTips() {
    $$(".sim-tip").forEach((t) => (t.hidden = true));
    pinned = null;
  }

  function longPressMs() {
    const v = getComputedStyle(document.documentElement).getPropertyValue("--long-press").trim();
    return parseFloat(v) || 450;
  }

  /* ---------------- Events ---------------- */

  function special(target) {
    if (target === "@story-done") {
      markDone("story");
      return go("tells-1", { urgent: true });
    }
    if (target === "@tells-done") {
      markDone("tells");
      return go("inbox", { urgent: true });
    }
    if (target === "@inbox-done") {
      markDone("inbox");
      return go("check-1", { urgent: true });
    }
    if (target === "@check-done") return finishCheck();
  }

  function finishCheck() {
    if (state.qk.some((x) => !x)) {
      const i = state.qk.findIndex((x) => !x);
      return go(`check-${i + 1}`);
    }
    const correct = state.q.filter((a, i) => a === S.questions[i].answer).length;
    const score = Math.round((correct / Q_N) * 100);
    const passed = score >= mastery;
    state.score = score;
    state.res = passed ? "passed" : "failed";
    markDone("check");
    if (tracking) {
      const prior = Scorm.get("cmi.core.lesson_status");
      Scorm.set("cmi.core.score.min", "0");
      Scorm.set("cmi.core.score.max", "100");
      Scorm.set("cmi.core.score.raw", String(score));
      Scorm.set("cmi.core.lesson_status", prior === "passed" ? "passed" : state.res);
      needCommit = true;
    }
    go("results", { urgent: true });
  }

  function bind() {
    document.addEventListener("click", (ev) => {
      const t = ev.target.closest("[data-go],[data-action],[data-open],[data-answer],[data-part],.sim-link,.attach:not(.attach--static),.sender");
      if (!t) {
        if (pinned && !ev.target.closest(".sim-tip")) hideAllTips();
        return;
      }
      if (t.matches(".sim-link,.attach")) {
        ev.preventDefault();
        if (t._longPressed) {
          t._longPressed = false;
          return;
        }
        const tip = document.getElementById(t.dataset.tip);
        if (tip && !tip.hidden && tip === pinned) hideTip(t, true);
        else showTip(t, true);
        return;
      }
      if (t.matches(".sender")) {
        const open = t.getAttribute("aria-expanded") !== "true";
        t.setAttribute("aria-expanded", String(open));
        $("#sender-addr").hidden = !open;
        return;
      }
      if (t.dataset.part) return goPart(t.dataset.part);
      if (t.dataset.go) {
        const g = t.dataset.go;
        return g[0] === "@" ? special(g) : go(g);
      }
      if (t.dataset.open) return openEmail(t.dataset.open);
      if (t.dataset.answer) return answerEmail(t.dataset.answer);
      const a = t.dataset.action;
      if (a === "start") return state.at === "welcome" ? go(state.done.length ? nextStop() : "story-1") : go(state.at);
      if (a === "back-to-list") {
        mobileView = "list";
        const id = state.open;
        render({ focus: `[data-open="${id}"].msg` });
        return;
      }
      if (a === "retake") {
        state.q = Array(Q_N).fill(null);
        state.qk = Array(Q_N).fill(0);
        state.att += 1;
        state.lp.check = "check-1";
        state.res = state.res === "passed" ? "passed" : "failed";
        state.done = state.done.filter((d) => d !== "check");
        return go("check-1", { urgent: true });
      }
      if (a === "exit") return saveAndExit();
      if (a === "print") return window.print();
      if (a === "restart") return confirmRestart();
    });

    document.addEventListener("change", (ev) => {
      const r = ev.target;
      if (r.type === "radio" && r.closest(".check-form")) {
        const i = Number(state.at.split("-")[1]) - 1;
        state.q[i] = Number(r.value);
        $("#q-error").hidden = true;
        r.closest("fieldset").removeAttribute("aria-invalid");
      }
    });

    document.addEventListener("submit", (ev) => {
      const form = ev.target.closest(".check-form");
      if (!form) return;
      ev.preventDefault();
      const i = Number(state.at.split("-")[1]) - 1;
      const q = S.questions[i];
      if (state.q[i] == null) {
        $("#q-error").hidden = false;
        const fs = $("fieldset", form);
        fs.setAttribute("aria-invalid", "true");
        const first = $("input", form);
        if (first) first.focus();
        return;
      }
      state.qk[i] = 1;
      const ok = state.q[i] === q.answer;
      recordInteraction({ id: `check_${q.id}`, type: "choice", response: LETTERS[state.q[i]], correct: LETTERS[q.answer], result: ok ? "correct" : "wrong" });
      render({ focus: "#feedback" });
      save({ urgent: true });
    });

    // Hover and keyboard focus reveal the real address
    document.addEventListener("mouseover", (ev) => {
      const t = ev.target.closest(".sim-link,.attach:not(.attach--static)");
      if (t) showTip(t, false);
    });
    document.addEventListener("mouseout", (ev) => {
      const wrap = ev.target.closest(".sim-link-wrap");
      if (wrap && !wrap.contains(ev.relatedTarget)) {
        const t = $(".sim-link,.attach", wrap);
        if (t) hideTip(t, false);
      }
    });
    document.addEventListener("focusin", (ev) => {
      const t = ev.target.closest && ev.target.closest(".sim-link,.attach:not(.attach--static)");
      if (t) showTip(t, false);
    });
    document.addEventListener("focusout", (ev) => {
      const t = ev.target.closest && ev.target.closest(".sim-link,.attach:not(.attach--static)");
      if (t) hideTip(t, true);
    });
    document.addEventListener("keydown", (ev) => {
      if (ev.key === "Escape") hideAllTips();
    });

    // Press and hold on touch screens
    let timer = null;
    document.addEventListener("pointerdown", (ev) => {
      const t = ev.target.closest(".sim-link,.attach:not(.attach--static)");
      if (!t || ev.pointerType === "mouse") return;
      t._longPressed = false;
      clearTimeout(timer);
      timer = setTimeout(() => {
        t._longPressed = true;
        showTip(t, true);
      }, longPressMs());
    });
    ["pointerup", "pointercancel", "pointerleave"].forEach((type) =>
      document.addEventListener(type, () => clearTimeout(timer))
    );
    document.addEventListener("contextmenu", (ev) => {
      if (ev.target.closest(".sim-link,.attach")) ev.preventDefault();
    });

    window.addEventListener("resize", () => {
      const sender = $(".sender");
      if (sender && window.matchMedia("(min-width: 48rem)").matches) {
        sender.setAttribute("aria-expanded", "true");
        $("#sender-addr").hidden = false;
      }
    });

    // Leaving the page by any route ends the session cleanly
    const leave = () => {
      if (exited || qa) return;
      flush({ commit: false });
      Scorm.finish(state.res === "passed" ? "" : "suspend");
    };
    window.addEventListener("pagehide", leave);
    window.addEventListener("beforeunload", leave);
    window.addEventListener("unload", leave);
    // Phones may never fire pagehide when a tab is swiped away: save on hide
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "hidden") flush();
    });
  }

  function nextStop() {
    for (const p of S.parts) {
      if (!state.done.includes(p.id)) return state.lp[p.id] || { story: "story-1", tells: "tells-1", inbox: "inbox", check: "check-1" }[p.id];
    }
    return "results";
  }

  function saveAndExit() {
    flush({ commit: false });
    Scorm.finish(state.res === "passed" ? "" : "suspend");
    exited = true;
    $("#course-actions").hidden = true;
    $$(".parts__btn").forEach((b) => b.setAttribute("aria-disabled", "true"));
    mainEl().innerHTML = screenClosed();
    $("#h-closed").focus();
  }

  function confirmRestart() {
    const d = $("#restart-dialog");
    if (d && d.showModal) {
      d.showModal();
    } else if (window.confirm("Start over? This clears your progress in this preview.")) {
      doRestart();
    }
  }

  function doRestart() {
    Scorm.clearPreview();
    state = fresh();
    Scorm.set("cmi.core.lesson_status", "incomplete");
    mobileView = "list";
    render();
    save({ urgent: true });
  }

  /* ---------------- Preview-only review links ---------------- */
  function applyReviewParams() {
    const p = new URLSearchParams(window.location.search);
    const screen = p.get("screen");
    if (Scorm.mode !== "preview" || !screen || !validLocation(screen)) return false;
    qa = true;
    state = fresh();
    const part = partOf(screen);
    const order = S.parts.map((x) => x.id);
    order.slice(0, Math.max(0, order.indexOf(part))).forEach(markDone);
    state.at = screen;
    const sorted = Number(p.get("sorted") || 0);
    S.emails.slice(0, sorted).forEach((e) => {
      state.ib[e.id] = e.phish ? "R" : "S";
      state.seen.push(e.id);
    });
    if (sorted >= S.emails.length) markDone("inbox");
    if (p.get("open")) {
      state.open = p.get("open");
      state.seen.push(state.open);
      mobileView = "message";
      if (p.get("answer")) state.ib[state.open] = p.get("answer");
    }
    if (p.get("quiz")) {
      p.get("quiz").split(",").forEach((v, i) => {
        if (v !== "" && i < Q_N) {
          state.q[i] = Number(v);
          state.qk[i] = 1;
        }
      });
    }
    if (screen === "results") {
      const correct = state.q.filter((a, i) => a === S.questions[i].answer).length;
      state.score = Math.round((correct / Q_N) * 100);
      state.res = state.score >= mastery ? "passed" : "failed";
      markDone("check");
    }
    return true;
  }

  /* ---------------- Start ---------------- */

  async function start() {
    bind();
    const main = mainEl();
    // An LMS may add its API a moment after the course loads
    const waiting = setTimeout(() => {
      main.innerHTML = `<div class="wrap wrap--narrow"><p class="tl-body connecting" role="status">Connecting to your learning system…</p></div>`;
    }, 400);
    await Scorm.init();
    clearTimeout(waiting);
    document.documentElement.dataset.mode = Scorm.mode;

    const ms = parseFloat(Scorm.get("cmi.student_data.mastery_score"));
    if (Number.isFinite(ms) && ms > 0 && ms <= 100) mastery = ms;

    const name = Scorm.get("cmi.core.student_name");
    learner = greetingName(name);

    const mode = Scorm.get("cmi.core.lesson_mode");
    tracking = !(mode === "review" || mode === "browse");

    const status = Scorm.get("cmi.core.lesson_status");
    if (tracking && (status === "not attempted" || status === "")) {
      Scorm.set("cmi.core.lesson_status", "incomplete");
      needCommit = true;
    }
    lmsInteractions = parseInt(Scorm.get("cmi.interactions._count"), 10) || 0;

    if (Scorm.mode === "preview") $("#preview-banner").hidden = false;
    else if (!tracking) {
      const b = $("#preview-banner");
      $("p", b).innerHTML = `<strong>${mode === "browse" ? "Browse" : "Review"} mode.</strong> Every part is open, and nothing you do here changes your record.`;
      b.hidden = false;
    }
    $("#course-actions").innerHTML =
      Scorm.mode === "lms"
        ? `<button type="button" class="tl-btn tl-btn--secondary tl-btn--sm" data-action="exit">${icon("exit")}<span class="course-bar__action-label">Save and exit</span></button>`
        : `<button type="button" class="tl-btn tl-btn--secondary tl-btn--sm" data-action="restart">${icon("restart")}<span class="course-bar__action-label">Start over</span></button>`;

    const dlg = $("#restart-dialog");
    if (dlg) {
      dlg.addEventListener("close", () => {
        if (dlg.returnValue === "restart") doRestart();
      });
    }

    if (applyReviewParams()) {
      render({ focus: null });
      return;
    }

    const entry = Scorm.get("cmi.core.entry");
    const outcome = restore();
    const p = S.parts.find((x) => x.id === partOf(state.at));
    if (outcome === "resumed" && p) {
      render({ notice: { title: "Welcome back", body: `You're back where you left off: part ${p.n}, ${p.title.toLowerCase()}.` } });
      announce(`Welcome back. You're on part ${p.n}, ${p.title}.`);
    } else if (outcome === "recovered") {
      const where = state.at === "results" ? "your results" : `the start of part ${p.n}, ${p.title.toLowerCase()}`;
      render({ notice: { title: "Welcome back", body: `Your learning system didn't return all of your saved progress, so we've taken you to ${where}. Parts you finished are still marked done.` } });
      announce(`Welcome back. Some saved progress couldn't be loaded. You're at ${where}.`);
    } else if (outcome === "lost") {
      render({ notice: { title: "Welcome back", body: "Your learning system didn't return your saved place, so you're starting from the beginning. It only takes about ten minutes." } });
    } else {
      render({ focus: null });
    }
    save({ urgent: true });
    S._debug = { get state() { return state; }, entry, outcome };
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
