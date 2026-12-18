/* Spot the phish · SCORM 1.2 adapter
   Finds the LMS's API object (window.API in a parent frame or the opener).
   If there is none, the module runs in preview mode: the same calls are
   answered by a small store in this browser's localStorage, and nothing is
   reported anywhere. The course code only ever talks to this adapter. */
(function () {
  "use strict";

  const PREVIEW_KEY = "tl-spot-the-phish:preview";

  function findAPI(win) {
    let tries = 0;
    try {
      while (win && !win.API && win.parent && win.parent !== win && tries < 500) {
        tries++;
        win = win.parent;
      }
      return win && win.API ? win.API : null;
    } catch (e) {
      return null; // a cross-origin frame in the chain
    }
  }

  const forcePreview = () => /[?&]preview(=1|=true)?(&|$)/.test(window.location.search);

  /* Inside a frame or a popup an LMS is probably there, even if its API is
     not ready yet. A page opened on its own (GitHub Pages) is a preview. */
  function launchedByLMS() {
    try {
      return window.parent !== window || !!window.opener;
    } catch (e) {
      return true;
    }
  }

  function locateAPI() {
    if (forcePreview()) return null;
    let api = findAPI(window);
    if (!api) {
      try {
        if (window.opener) api = findAPI(window.opener);
      } catch (e) {
        api = null;
      }
    }
    return api;
  }

  /* A stand-in for an LMS so the module can run by itself. It keeps only the
     values the module uses and saves them in localStorage. */
  function previewAPI() {
    let data;
    try {
      data = JSON.parse(localStorage.getItem(PREVIEW_KEY) || "null");
    } catch (e) {
      data = null;
    }
    const fresh = !data;
    data = data || {
      "cmi.core.lesson_status": "not attempted",
      "cmi.core.lesson_location": "",
      "cmi.suspend_data": "",
      "cmi.core.score.raw": "",
      "cmi.core.entry": "ab-initio",
    };
    if (!fresh) data["cmi.core.entry"] = data["cmi.suspend_data"] ? "resume" : "";
    let interactions = 0;
    const save = () => {
      try {
        localStorage.setItem(PREVIEW_KEY, JSON.stringify(data));
      } catch (e) {
        /* storage full or blocked: preview still works for this visit */
      }
    };
    return {
      LMSInitialize: () => "true",
      LMSFinish: () => (save(), "true"),
      LMSCommit: () => (save(), "true"),
      LMSGetValue: (k) => {
        if (k === "cmi.interactions._count") return String(interactions);
        if (k === "cmi.core.student_name") return "";
        if (k === "cmi.core.lesson_mode") return "normal";
        if (k === "cmi.student_data.mastery_score") return "";
        return data[k] == null ? "" : String(data[k]);
      },
      LMSSetValue: (k, v) => {
        const m = /^cmi\.interactions\.(\d+)\.id$/.exec(k);
        if (m) interactions = Math.max(interactions, Number(m[1]) + 1);
        data[k] = String(v);
        return "true";
      },
      LMSGetLastError: () => "0",
      LMSGetErrorString: () => "No error",
      LMSGetDiagnostic: () => "",
      clear: () => {
        try {
          localStorage.removeItem(PREVIEW_KEY);
        } catch (e) {
          /* ignore */
        }
      },
    };
  }

  /* CMITimespan for SCORM 1.2: HHHH:MM:SS.SS (hours may be 2 to 4 digits). */
  function timespan(ms) {
    const total = Math.max(0, ms) / 1000;
    const h = Math.min(9999, Math.floor(total / 3600));
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60;
    const ss = s.toFixed(2).padStart(5, "0");
    return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${ss === "60.00" ? "59.99" : ss}`;
  }

  /* CMITime: a time of day, HH:MM:SS */
  function clockTime(d) {
    const p = (n) => String(n).padStart(2, "0");
    return `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
  }

  const Scorm = {
    mode: "preview",
    api: null,
    active: false,
    finished: false,
    started: 0,
    errors: [],

    /* Finds the LMS. Slow LMSs can add their API after the course has
       loaded, so inside a frame or popup keep looking for up to waitMs. */
    async init({ waitMs = 10000, everyMs = 200 } = {}) {
      let lms = locateAPI();
      if (!lms && !forcePreview() && launchedByLMS()) {
        const until = Date.now() + waitMs;
        while (!lms && Date.now() < until) {
          await new Promise((r) => setTimeout(r, everyMs));
          lms = locateAPI();
        }
      }
      this.mode = lms ? "lms" : "preview";
      this.api = lms || previewAPI();
      this.started = Date.now();
      const ok = String(this.api.LMSInitialize("")) === "true";
      this.active = ok;
      if (!ok) this._error("LMSInitialize");
      return ok;
    },

    get(key) {
      if (!this.active) return "";
      const v = this.api.LMSGetValue(key);
      this._check("LMSGetValue", key);
      return v == null ? "" : String(v);
    },

    set(key, value) {
      if (!this.active) return false;
      const ok = String(this.api.LMSSetValue(key, String(value))) === "true";
      if (!ok) this._error("LMSSetValue", key);
      return ok;
    },

    commit() {
      if (!this.active) return false;
      const ok = String(this.api.LMSCommit("")) === "true";
      if (!ok) this._error("LMSCommit");
      return ok;
    },

    /* Ends the session. Safe to call more than once. */
    finish(exitValue) {
      if (!this.active || this.finished) return;
      this.finished = true;
      this.set("cmi.core.exit", exitValue);
      this.set("cmi.core.session_time", timespan(Date.now() - this.started));
      this.commit();
      const ok = String(this.api.LMSFinish("")) === "true";
      if (!ok) this._error("LMSFinish");
      this.active = false;
    },

    clearPreview() {
      if (this.mode === "preview" && this.api.clear) this.api.clear();
    },

    _check(fn, key) {
      const code = String(this.api.LMSGetLastError());
      // 401 (not implemented) and 0 are fine for optional values we only read
      if (code !== "0" && code !== "401") this._error(fn, key, code);
    },

    _error(fn, key, code) {
      code = code || String(this.api.LMSGetLastError());
      const msg = this.api.LMSGetErrorString ? this.api.LMSGetErrorString(code) : "";
      this.errors.push({ fn, key, code, msg });
      if (window.console) console.warn(`SCORM ${fn}${key ? " " + key : ""} failed: ${code} ${msg}`);
    },

    timespan,
    clockTime,
  };

  window.STP = window.STP || {};
  window.STP.Scorm = Scorm;
})();
