/* Tideline SCORM 1.2 test harness · the page around the LMS */
(function () {
  "use strict";
  const LMS = window.HarnessLMS;
  const $ = (s) => document.querySelector(s);
  const frame = $("#course");
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const COURSE_URL = "../index.html";
  const NOISE = ["LMSGetLastError", "LMSGetErrorString", "LMSGetDiagnostic"];
  let open = false;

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
      ["cmi.suspend_data", short(r.suspend_data, 140)],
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
        const bad = e.error && e.error !== "0";
        return `<tr class="${bad ? "is-error" : ""}"><td>${e.n}</td><td><code>${e.fn}</code></td><td><code>${esc(e.args.map((a) => JSON.stringify(short(a))).join(", "))}</code></td><td><code>${esc(JSON.stringify(short(e.ret, 60)))}</code></td><td>${bad ? `<span class="h-err"><svg class="h-ico" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="M12 7v6M12 16.5v.5"/></svg>${e.error} ${esc(LMS.ERR[e.error] || "")}</span>` : e.error === "" ? "" : "0"}</td></tr>`;
      })
      .join("");
    const errors = LMS.log.filter((e) => e.error && e.error !== "0");
    $("#log-count").textContent = `(${LMS.log.length})`;
    $("#log-summary").textContent = LMS.log.length
      ? errors.length
        ? `${errors.length} call${errors.length > 1 ? "s" : ""} returned an error. They're marked in the log.`
        : "No errors so far: every call was valid."
      : "No calls yet.";
  }

  function renderStatus() {
    $("#api-status").textContent = `API: ${LMS.state}`;
    $("#launch").disabled = open;
    $("#close").disabled = !open;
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

  function launch() {
    if (open) return;
    LMS.prepareLaunch();
    open = true;
    frame.hidden = false;
    $("#frame-empty").hidden = true;
    frame.src = COURSE_URL;
    renderAll();
  }

  function close() {
    if (!open) return;
    frame.src = "about:blank"; // unloads the course: it should call LMSFinish
    open = false;
    setTimeout(() => {
      frame.hidden = true;
      $("#frame-empty").hidden = false;
      renderAll();
    }, 50);
    renderAll();
  }

  $("#launch").addEventListener("click", launch);
  $("#close").addEventListener("click", close);
  $("#reset").addEventListener("click", () => {
    if (open) close();
    LMS.reset();
    renderAll();
  });
  $("#show-errors").addEventListener("change", renderLog);
  $("#download").addEventListener("click", () => {
    const blob = new Blob([JSON.stringify({ record: LMS.record, log: LMS.log }, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "scorm-harness-log.json";
    a.click();
    URL.revokeObjectURL(a.href);
  });

  window.harness = { launch, close, LMS, isOpen: () => open, frame };
  renderAll();
  if (/[?&]autolaunch/.test(location.search)) launch();
})();
