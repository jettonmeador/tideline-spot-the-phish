/* Tideline SCORM 1.2 test harness · the page around the LMS */
(function () {
  "use strict";
  const LMS = window.HarnessLMS;
  const $ = (s) => document.querySelector(s);
  const frame = $("#course");
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const COURSE = { iframe: "../index.html", frameset: "frameset.html", popup: "../index.html" };
  const NOISE = ["LMSGetLastError", "LMSGetErrorString", "LMSGetDiagnostic"];
  const API = window.API;
  let open = false;
  let mode = "iframe";
  let popup = null;
  let popupWatch = null;
  let lateTimer = null;

  function short(v, n = 90) {
    v = String(v);
    return v.length > n ? v.slice(0, n) + `… (${v.length} characters)` : v;
  }

  function renderRecord() {
    const r = LMS.record;
    const rows = [
      ["cmi.core.student_id", r.student_id],
      ["cmi.core.student_name", r.student_name],
      ["cmi.core.lesson_status", r.lesson_status],
      ["cmi.core.score.raw", r.score.raw],
      ["cmi.core.score.min / max", `${r.score.min} / ${r.score.max}`],
      ["cmi.core.lesson_location", r.lesson_location],
      ["cmi.core.entry (next launch)", r.entry],
      ["cmi.core.total_time", r.total_time],
      ["cmi.core.exit (last session)", r.last.exit == null ? "" : JSON.stringify(r.last.exit)],
      ["cmi.core.session_time (last session)", r.last.session_time || ""],
      ["cmi.student_data.mastery_score", r.mastery_score],
      ["cmi.suspend_data", `${short(r.suspend_data, 140)} (${r.suspend_data.length} characters)`],
      ["cmi.interactions._count", r.interactions.length],
      ["Sessions launched", r.sessions],
    ];
    r.interactions.forEach((it, i) => rows.push([`cmi.interactions.${i}`, `${it.id} · ${it.type} · response ${it.student_response} · correct ${it.correct_responses.join(",")} · ${it.result} · ${it.time}`]));
    $("#record tbody").innerHTML = rows.map(([k, v]) => `<tr><th scope="row"><code>${esc(k)}</code></th><td>${esc(v)}</td></tr>`).join("");
  }

  function renderLog() {
    const showAll = $("#show-errors").checked;
    const items = LMS.log.filter((e) => showAll || !NOISE.includes(e.fn));
    $("#log tbody").innerHTML = items
      .slice(-400)
      .reverse()
      .map((e) => {
        if (e.fn === "HARNESS") return `<tr class="is-note"><td>${e.n}</td><td colspan="4">${esc(e.args[0])}</td></tr>`;
        const bad = e.error && e.error !== "0";
        const call = e.fn.replace(/^LMS/, "");
        const [key, value] = e.args;
        const args = e.args.length === 2 ? `<code class="h-key">${esc(key)}</code> <code class="h-val">${esc(JSON.stringify(short(value)))}</code>` : `<code>${esc(e.args.map((a) => JSON.stringify(short(a))).join(", "))}</code>`;
        const err = bad
          ? `<span class="h-err"><svg class="h-ico" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="M12 7v6M12 16.5v.5"/></svg>Error ${e.error}: ${esc(LMS.ERR[e.error] || "")}</span>`
          : "";
        return `<tr class="${bad ? "is-error" : ""}"><td class="h-n">${e.n}</td><td class="h-call"><code title="${e.fn}">${call}</code></td><td class="h-args">${args}${err ? `<br>${err}` : ""}</td><td class="h-ret"><code>${esc(JSON.stringify(short(e.ret, 40)))}</code></td></tr>`;
      })
      .join("");
    const errors = LMS.log.filter((e) => e.error && e.error !== "0");
    $("#log-count").textContent = `(${LMS.log.filter((e) => e.fn !== "HARNESS").length})`;
    $("#log-summary").textContent = LMS.log.length
      ? errors.length
        ? `${errors.length} call${errors.length > 1 ? "s" : ""} returned an error. They're marked in the log.`
        : "No errors so far: every call was valid."
      : "No calls yet.";
  }

  function renderStatus() {
    const how = { iframe: "embedded frame", popup: "popup window", frameset: "old frameset" }[mode];
    $("#api-status").textContent = `API: ${LMS.state}${open ? ` · ${how}` : ""}`;
    $("#launch").disabled = open;
    $("#close").disabled = !open;
    document.querySelectorAll("#launch-mode input").forEach((i) => (i.disabled = open));
    $("#q-slow").disabled = open;
  }

  function renderAll() {
    renderRecord();
    renderLog();
    renderStatus();
  }

  let pending = false;
  LMS.on(() => {
    if (pending) return;
    pending = true;
    requestAnimationFrame(() => {
      pending = false;
      renderAll();
    });
  });

  function readOptions() {
    mode = document.querySelector('#launch-mode input:checked').value;
    LMS.quirks.slow = $("#q-slow").checked;
    LMS.quirks.limit255 = $("#q-limit").checked;
    LMS.quirks.damageNext = $("#q-damage").checked;
  }

  let endTimer = null;
  function launch() {
    if (open) return;
    clearTimeout(endTimer); // a quick relaunch must not be hidden by the last close
    readOptions();
    LMS.prepareLaunch();
    $("#q-damage").checked = LMS.quirks.damageNext;
    if (LMS.quirks.slow) {
      // The API shows up late, as on a slow LMS
      delete window.API;
      LMS.note("Slow LMS: the API will appear in 2 seconds");
      clearTimeout(lateTimer);
      lateTimer = setTimeout(() => {
        window.API = API;
        LMS.note("Slow LMS: the API is now available");
      }, 2000);
    } else {
      window.API = API;
    }
    open = true;
    if (mode === "popup") {
      popup = window.open(COURSE.popup, "stp-course", "width=1100,height=820");
      $("#frame-empty").hidden = false;
      $("#frame-empty-text").textContent = popup ? "The course is open in a popup window. Close it there, or select Close course window." : "The browser blocked the popup. Allow popups for this page and try again.";
      if (!popup) open = false;
      clearInterval(popupWatch);
      popupWatch = setInterval(() => {
        if (popup && popup.closed) {
          clearInterval(popupWatch);
          popup = null;
          ended();
        }
      }, 300);
    } else {
      frame.hidden = false;
      $("#frame-empty").hidden = true;
      frame.src = COURSE[mode];
    }
    renderAll();
  }

  function ended() {
    open = false;
    frame.hidden = true;
    $("#frame-empty").hidden = false;
    $("#frame-empty-text").textContent = "Select Launch course to open it, the way a learner would from an LMS.";
    renderAll();
  }

  function close() {
    if (!open) return;
    if (mode === "popup") {
      if (popup && !popup.closed) popup.close(); // the course should call LMSFinish as it unloads
      clearInterval(popupWatch);
      popup = null;
      ended();
      return;
    }
    frame.src = "about:blank"; // unloads the course: it should call LMSFinish
    open = false;
    endTimer = setTimeout(ended, 50);
    renderAll();
  }

  $("#launch").addEventListener("click", launch);
  $("#close").addEventListener("click", close);
  $("#reset").addEventListener("click", () => {
    if (open) close();
    LMS.reset();
    renderAll();
  });
  $("#q-limit").addEventListener("change", (e) => (LMS.quirks.limit255 = e.target.checked));
  $("#q-damage").addEventListener("change", (e) => (LMS.quirks.damageNext = e.target.checked));
  $("#show-errors").addEventListener("change", renderLog);
  $("#download").addEventListener("click", () => {
    const blob = new Blob([JSON.stringify({ record: LMS.record, log: LMS.log }, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "scorm-harness-log.json";
    a.click();
    URL.revokeObjectURL(a.href);
  });

  /* For tests: harness.setup({ launch: "popup", slow: true, limit255: true }) */
  function setup(opts = {}) {
    if (opts.launch) document.querySelector(`#launch-mode input[value="${opts.launch}"]`).checked = true;
    if ("slow" in opts) $("#q-slow").checked = !!opts.slow;
    if ("limit255" in opts) $("#q-limit").checked = !!opts.limit255;
    if ("damageNext" in opts) $("#q-damage").checked = !!opts.damageNext;
    readOptions();
  }

  window.harness = { launch, close, setup, LMS, isOpen: () => open, frame, get popup() { return popup; } };

  const params = new URLSearchParams(location.search);
  setup({ launch: params.get("launch") || undefined, slow: params.has("slow"), limit255: params.has("limit255") });
  renderAll();
  if (params.has("autolaunch")) launch();
})();
