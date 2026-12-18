/* Tideline SCORM 1.2 test harness · the LMS side
   A strict stand-in for an LMS. It exposes window.API with the eight SCORM 1.2
   functions, validates every call against the SCORM 1.2 run-time data model,
   keeps the learner's record in localStorage between launches (like an LMS
   database), and logs every call. Used by harness/index.html and by the
   automated test in tests/scorm.test.cjs. */
(function () {
  "use strict";

  const STORE = "tl-scorm12-harness:record";
  const ERR = {
    0: "No error",
    101: "General exception",
    201: "Invalid argument error",
    202: "Element cannot have children",
    203: "Element not an array. Cannot have count.",
    301: "Not initialized",
    401: "Not implemented error",
    402: "Invalid set value, element is a keyword",
    403: "Element is read only",
    404: "Element is write only",
    405: "Incorrect data type",
  };

  /* ---- Data types (SCORM 1.2 RTE section 3.4) ---- */
  const T = {
    timespan: /^\d{2,4}:\d{2}:\d{2}(\.\d{1,2})?$/,
    time: /^([01]\d|2[0-3]):[0-5]\d:[0-5]\d(\.\d{1,2})?$/,
    decimal: /^-?\d+(\.\d+)?$/,
    identifier: /^[^\s]{1,255}$/,
  };
  const score = (v) => v === "" || (T.decimal.test(v) && Number(v) >= 0 && Number(v) <= 100);
  const maxLen = (n) => (v) => v.length <= n;
  const vocab = (...words) => (v) => words.includes(v);
  const RESPONSE = {
    "true-false": /^[01tf]$/,
    choice: /^[0-9a-z](,[0-9a-z])*$/,
  };

  /* ro = read only, wo = write only, rw = read/write; check = validator for sets */
  const CORE = {
    "cmi._version": { a: "ro" },
    "cmi.core._children": { a: "ro" },
    "cmi.core.student_id": { a: "ro" },
    "cmi.core.student_name": { a: "ro" },
    "cmi.core.lesson_location": { a: "rw", check: maxLen(255) },
    "cmi.core.credit": { a: "ro" },
    "cmi.core.lesson_status": { a: "rw", check: vocab("passed", "completed", "failed", "incomplete", "browsed") },
    "cmi.core.entry": { a: "ro" },
    "cmi.core.score._children": { a: "ro" },
    "cmi.core.score.raw": { a: "rw", check: score },
    "cmi.core.score.min": { a: "rw", check: score },
    "cmi.core.score.max": { a: "rw", check: score },
    "cmi.core.total_time": { a: "ro" },
    "cmi.core.lesson_mode": { a: "ro" },
    "cmi.core.exit": { a: "wo", check: vocab("", "time-out", "suspend", "logout") },
    "cmi.core.session_time": { a: "wo", check: (v) => T.timespan.test(v) },
    "cmi.suspend_data": { a: "rw", check: maxLen(4096) },
    "cmi.launch_data": { a: "ro" },
    "cmi.comments": { a: "rw", check: maxLen(4096) },
    "cmi.comments_from_lms": { a: "ro" },
    "cmi.student_data._children": { a: "ro" },
    "cmi.student_data.mastery_score": { a: "ro" },
    "cmi.student_data.max_time_allowed": { a: "ro" },
    "cmi.student_data.time_limit_action": { a: "ro" },
    "cmi.interactions._children": { a: "ro" },
    "cmi.interactions._count": { a: "ro" },
  };
  const INTERACTION = {
    id: { a: "wo", check: (v) => T.identifier.test(v) },
    type: { a: "wo", check: vocab("true-false", "choice", "fill-in", "matching", "performance", "sequencing", "likert", "numeric") },
    student_response: { a: "wo", check: (v, it) => (RESPONSE[it.type] ? RESPONSE[it.type].test(v) : v.length <= 255) },
    result: { a: "wo", check: (v) => ["correct", "wrong", "unanticipated", "neutral"].includes(v) || T.decimal.test(v) },
    weighting: { a: "wo", check: (v) => T.decimal.test(v) },
    latency: { a: "wo", check: (v) => T.timespan.test(v) },
    time: { a: "wo", check: (v) => T.time.test(v) },
  };

  const blankRecord = () => ({
    student_id: "learner-0042",
    student_name: "Rivera, Sam",
    lesson_location: "",
    credit: "credit",
    lesson_status: "not attempted",
    entry: "ab-initio",
    score: { raw: "", min: "", max: "" },
    total_time: "0000:00:00.00",
    lesson_mode: "normal",
    suspend_data: "",
    launch_data: "",
    comments: "",
    mastery_score: "80",
    interactions: [],
    // the most recent session's write-only values, kept for inspection
    last: { exit: null, session_time: null },
    sessions: 0,
  });

  function load() {
    try {
      return Object.assign(blankRecord(), JSON.parse(localStorage.getItem(STORE) || "null") || {});
    } catch (e) {
      return blankRecord();
    }
  }

  function addTimespans(a, b) {
    const sec = (t) => {
      const [h, m, s] = t.split(":");
      return Number(h) * 3600 + Number(m) * 60 + Number(s);
    };
    const total = sec(a) + sec(b);
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = (total % 60).toFixed(2).padStart(5, "0");
    return `${String(h).padStart(4, "0")}:${String(m).padStart(2, "0")}:${s}`;
  }

  /* Busy-wait: a slow LMS blocks the course while each call runs. */
  function stall(ms) {
    const until = performance.now() + ms;
    while (performance.now() < until) { /* waiting on the "server" */ }
  }
  const SLOW_MS = { LMSInitialize: 400, LMSCommit: 300, LMSFinish: 300, LMSGetValue: 25, LMSSetValue: 25 };

  const LMS = {
    /* Quirks real LMSs have. Set from the harness page or a test.
       slow: API appears late and every call is slow
       limit255: keeps only the first 255 characters of cmi.suspend_data
       damageNext: cuts the stored bookmark short before the next launch */
    quirks: { slow: false, limit255: false, damageNext: false },
    record: load(),
    log: [],
    state: "not initialized", // not initialized | running | finished
    lastError: "0",
    session: null, // per-session write-only values
    listeners: [],

    on(fn) {
      this.listeners.push(fn);
    },
    emit(entry) {
      this.listeners.forEach((fn) => fn(entry, this));
    },
    persist() {
      localStorage.setItem(STORE, JSON.stringify(this.record));
    },
    reset() {
      localStorage.removeItem(STORE);
      this.record = blankRecord();
      this.log = [];
      this.state = "not initialized";
      this.lastError = "0";
      this.emit(null);
    },
    /* A new launch: the API starts uninitialized again. */
    prepareLaunch() {
      const r = this.record;
      if (this.quirks.damageNext && r.suspend_data) {
        const before = r.suspend_data.length;
        r.suspend_data = r.suspend_data.slice(0, Math.ceil(before * 0.6));
        this.quirks.damageNext = false;
        this.persist();
        this.note(`Damaged the stored bookmark: kept ${r.suspend_data.length} of ${before} characters`);
      }
      this.state = "not initialized";
      this.lastError = "0";
      this.session = { exit: "", session_time: "", launchedAt: Date.now() };
    },

    /* A harness event in the log (not an API call). */
    note(text) {
      const entry = { n: this.log.length + 1, at: new Date().toISOString(), fn: "HARNESS", args: [text], ret: "", error: "" };
      this.log.push(entry);
      this.emit(entry);
    },

    _call(fn, args, impl) {
      if (this.quirks.slow && SLOW_MS[fn]) stall(SLOW_MS[fn]);
      let ret;
      try {
        ret = impl();
      } catch (e) {
        this.lastError = "101";
        ret = "false";
      }
      const entry = { n: this.log.length + 1, at: new Date().toISOString(), fn, args, ret: String(ret), error: fn.startsWith("LMSGet") && fn !== "LMSGetValue" ? "" : this.lastError };
      this.log.push(entry);
      this.emit(entry);
      return String(ret);
    },
    _ok() {
      this.lastError = "0";
    },
    _fail(code, ret = "false") {
      this.lastError = String(code);
      return ret;
    },

    /* ---- The SCORM 1.2 API ---- */
    LMSInitialize(arg) {
      return this._call("LMSInitialize", [arg], () => {
        if (arg !== "") return this._fail(201);
        if (this.state === "running") return this._fail(101);
        if (!this.session) this.prepareLaunch();
        this.state = "running";
        this.record.sessions += 1;
        this._ok();
        return "true";
      });
    },

    LMSFinish(arg) {
      return this._call("LMSFinish", [arg], () => {
        if (arg !== "") return this._fail(201);
        if (this.state !== "running") return this._fail(301);
        const r = this.record;
        const s = this.session;
        r.last = { exit: s.exit, session_time: s.session_time };
        if (s.session_time) r.total_time = addTimespans(r.total_time, s.session_time);
        // what the next launch sees
        r.entry = s.exit === "suspend" ? "resume" : "";
        this.state = "finished";
        this.session = null;
        this.persist();
        this._ok();
        return "true";
      });
    },

    LMSCommit(arg) {
      return this._call("LMSCommit", [arg], () => {
        if (arg !== "") return this._fail(201);
        if (this.state !== "running") return this._fail(301);
        this.persist();
        this._ok();
        return "true";
      });
    },

    LMSGetValue(key) {
      return this._call("LMSGetValue", [key], () => {
        if (this.state !== "running") return this._fail(301, "");
        return this._get(String(key));
      });
    },

    LMSSetValue(key, value) {
      return this._call("LMSSetValue", [key, value], () => {
        if (this.state !== "running") return this._fail(301);
        if (typeof value !== "string") value = String(value);
        return this._set(String(key), value);
      });
    },

    LMSGetLastError() {
      return this._call("LMSGetLastError", [], () => this.lastError);
    },
    LMSGetErrorString(code) {
      return this._call("LMSGetErrorString", [code], () => ERR[code] || "");
    },
    LMSGetDiagnostic(code) {
      return this._call("LMSGetDiagnostic", [code], () => ERR[code || this.lastError] || "");
    },

    /* ---- Data model ---- */
    _get(key) {
      const r = this.record;
      const iv = /^cmi\.interactions\.(\d+)\.(.+)$/.exec(key);
      if (iv) {
        const n = Number(iv[1]);
        const field = iv[2];
        if (field === "correct_responses._count") return this._ok(), String((r.interactions[n] || { correct_responses: [] }).correct_responses.length);
        if (field === "objectives._count") return this._ok(), String((r.interactions[n] || { objectives: [] }).objectives.length);
        if (INTERACTION[field] || /^correct_responses\.\d+\.pattern$/.test(field) || /^objectives\.\d+\.id$/.test(field)) return this._fail(404, "");
        return this._fail(401, "");
      }
      const def = CORE[key];
      if (!def) {
        if (/\._(children|count)$/.test(key)) return this._fail(key.endsWith("_count") ? 203 : 202, "");
        return this._fail(key.startsWith("cmi.") ? 401 : 201, "");
      }
      if (def.a === "wo") return this._fail(404, "");
      this._ok();
      switch (key) {
        case "cmi._version": return "3.4";
        case "cmi.core._children": return "student_id,student_name,lesson_location,credit,lesson_status,entry,score,total_time,lesson_mode,exit,session_time";
        case "cmi.core.score._children": return "raw,min,max";
        case "cmi.student_data._children": return "mastery_score,max_time_allowed,time_limit_action";
        case "cmi.interactions._children": return "id,objectives,time,type,correct_responses,weighting,student_response,result,latency";
        case "cmi.interactions._count": return String(r.interactions.length);
        case "cmi.core.score.raw": return r.score.raw;
        case "cmi.core.score.min": return r.score.min;
        case "cmi.core.score.max": return r.score.max;
        case "cmi.student_data.mastery_score": return r.mastery_score;
        case "cmi.student_data.max_time_allowed": return "";
        case "cmi.student_data.time_limit_action": return "continue,no message";
        case "cmi.comments_from_lms": return "";
      }
      const field = key.replace(/^cmi\.(core\.)?/, "");
      return r[field] == null ? "" : String(r[field]);
    },

    _set(key, value) {
      const r = this.record;
      if (/\._(children|count|version)$/.test(key) || key === "cmi._version") return this._fail(402);
      const iv = /^cmi\.interactions\.(\d+)\.(.+)$/.exec(key);
      if (iv) {
        const n = Number(iv[1]);
        const field = iv[2];
        if (n > r.interactions.length) return this._fail(201);
        const it = r.interactions[n] || { id: "", type: "", student_response: "", result: "", weighting: "", latency: "", time: "", correct_responses: [], objectives: [] };
        const cr = /^correct_responses\.(\d+)\.pattern$/.exec(field);
        const ob = /^objectives\.(\d+)\.id$/.exec(field);
        if (cr) {
          const m = Number(cr[1]);
          if (m > it.correct_responses.length) return this._fail(201);
          if (RESPONSE[it.type] && !RESPONSE[it.type].test(value)) return this._fail(405);
          it.correct_responses[m] = value;
        } else if (ob) {
          const m = Number(ob[1]);
          if (m > it.objectives.length) return this._fail(201);
          if (!T.identifier.test(value)) return this._fail(405);
          it.objectives[m] = value;
        } else if (INTERACTION[field]) {
          if (!INTERACTION[field].check(value, it)) return this._fail(405);
          it[field] = value;
        } else {
          return this._fail(401);
        }
        r.interactions[n] = it;
        this._ok();
        return "true";
      }
      const def = CORE[key];
      if (!def) return this._fail(key.startsWith("cmi.") ? 401 : 201);
      if (def.a === "ro") return this._fail(403);
      if (def.check && !def.check(value)) return this._fail(405);
      switch (key) {
        case "cmi.core.score.raw": r.score.raw = value; break;
        case "cmi.core.score.min": r.score.min = value; break;
        case "cmi.core.score.max": r.score.max = value; break;
        case "cmi.core.exit": this.session.exit = value; break;
        case "cmi.core.session_time": this.session.session_time = value; break;
        case "cmi.suspend_data":
          r.suspend_data = this.quirks.limit255 ? value.slice(0, 255) : value;
          if (this.quirks.limit255 && value.length > 255) this.truncated = (this.truncated || 0) + 1;
          break;
        default: r[key.replace(/^cmi\.(core\.)?/, "")] = value;
      }
      this._ok();
      return "true";
    },
  };

  // The API object a SCO finds by walking up its frames
  window.API = {
    LMSInitialize: (a) => LMS.LMSInitialize(a),
    LMSFinish: (a) => LMS.LMSFinish(a),
    LMSCommit: (a) => LMS.LMSCommit(a),
    LMSGetValue: (k) => LMS.LMSGetValue(k),
    LMSSetValue: (k, v) => LMS.LMSSetValue(k, v),
    LMSGetLastError: () => LMS.LMSGetLastError(),
    LMSGetErrorString: (c) => LMS.LMSGetErrorString(c),
    LMSGetDiagnostic: (c) => LMS.LMSGetDiagnostic(c),
  };
  window.HarnessLMS = LMS;
  window.HarnessLMS.ERR = ERR;
})();
