# Spot the Phish

A 10-minute phishing awareness module for front-line staff, packaged as **SCORM 1.2** so any LMS can track it. A Tideline Learning Studio project, built on the studio brand kit (`CLAUDE.md`, `tokens.css`, `components.css`, `scripts/check-a11y.cjs`).

**Milestone 1 of 3.**

| | |
|---|---|
| Upload to an LMS | [`dist/spot-the-phish-scorm12.zip`](dist/spot-the-phish-scorm12.zip) |
| Preview (no LMS) | `index.html`, served by GitHub Pages at the site root |
| Test harness | `harness/index.html`, a page that acts like an LMS and logs every call |

## What's in the module

1. **Why phishing works** (2 min): an illustrated five-scene story. Dana, at the fictional Harborview Credit Union, nearly falls for a fake IT email, pauses, and reports it.
2. **The five tells** (3 min): sender address, pressure to act now, a link that doesn't match, an unexpected attachment, a request for login or payment. Each has a worked example; the link example is live (hover, focus, or press and hold).
3. **Practice inbox** (4 min): a mock mail app with 8 emails (5 phishing, 3 safe). Learners open each, check the sender and links, then choose Mark safe or Report phishing. Each answer explains which tells were there and which checked out.
4. **Knowledge check** (2 min): 6 scenario questions with feedback. 80% to pass (5 of 6). Learners who don't pass can review and retake.

Every address uses reserved domains (`harborviewcu.example`, `*.test`). No real brands.

## SCORM 1.2 behavior

| Element | What the module does |
|---|---|
| `LMSInitialize("")` | On load. Finds `API` in parent frames, then the opener. |
| `cmi.core.lesson_status` | `incomplete` on first launch; `passed` or `failed` when the check ends. Never downgraded from `passed`. Not touched in `review`/`browse` mode. |
| `cmi.core.score.raw/min/max` | Percent on the check (0–100), with min 0 and max 100. |
| `cmi.student_data.mastery_score` | Read and used as the pass mark; 80 when the LMS gives none (also set in the manifest). |
| `cmi.core.lesson_location` | The current screen, e.g. `tells-3` or `inbox:e4`. |
| `cmi.suspend_data` | Compact JSON of progress (parts done, inbox answers, check answers, attempts). Well under the 4,096-character limit. |
| `cmi.core.entry` | `resume` brings the learner back to the exact screen, with a "Welcome back" note. |
| `cmi.core.session_time` | `HH:MM:SS.SS`, set once at the end of each session. |
| `cmi.core.exit` | `suspend` while unfinished or failed; `""` (normal) after passing. |
| `cmi.interactions.n.*` | One per inbox decision (`true-false`) and per check answer (`choice`), with id, type, response, correct pattern, result, weighting, and time. |
| `LMSCommit("")` | After every screen change and answer. |
| `LMSFinish("")` | From **Save and exit**, or automatically when the window closes (`pagehide`). Called once. |

Outside an LMS the module runs in **preview mode**: a banner says so, nothing is reported, and progress is kept in the browser's `localStorage`. Add `?preview=1` to force preview mode. In preview mode, review links such as `index.html?screen=inbox&open=e1` jump straight to a screen (used by the brand check and screenshots; they never save).

## Commands

```bash
npm install
```

```bash
npm run build    # regenerate imsmanifest.xml and dist/spot-the-phish-scorm12.zip
```

```bash
npm test         # end-to-end SCORM test through the harness (29 checks)
```

```bash
npm run check    # brand check: token contrast + axe-core WCAG A/AA at 1280px and 390px
```

```bash
npm run serve    # http://127.0.0.1:8080/ (module) and /harness/ (test harness)
```

```bash
npm run screenshots   # every screen at laptop and phone size, into screenshots/
```

Playwright with Chromium is needed for `test`, `check`, and `screenshots`.

## The test harness

`harness/lms.js` is a strict SCORM 1.2 LMS stand-in. It validates every call against the 1.2 data model (read-only and write-only elements, vocabularies, CMITimespan and CMITime formats, string limits, interaction ordering) and returns the standard error codes (101, 201, 202, 203, 301, 401–405). The learner record persists in `localStorage` between launches, like an LMS database. The page shows the course window, a live call log (errors marked with an icon and text), and the learner record. **Close course window** unloads the course the way an LMS would.

`tests/scorm.test.cjs` completes the module through the harness: story, tells, half the inbox (one answer by keyboard), close, relaunch and resume, finish the inbox (one wrong on purpose), fail the check (67%), retake and pass (83%), Save and exit, then relaunch once more. It checks every value sent, that no call returned an error, and that nothing is called after `LMSFinish`. It also checks preview mode, press-and-hold on a phone, reduced motion, the harness's own error codes, and the zip.

## Files

| Path | What it is |
|---|---|
| `index.html` | The module (the SCO) |
| `assets/content.js` | All course text: story, tells, emails, questions |
| `assets/illustrations.js` | Hand-drawn SVG scenes and outline icons |
| `assets/scorm.js` | SCORM 1.2 adapter and preview-mode stand-in |
| `assets/app.js` | Screens, navigation, bookmarking, scoring |
| `assets/module.css` | Module styles (tokens only) |
| `imsmanifest.xml` | Generated by `npm run build` |
| `harness/` | SCORM 1.2 test harness |
| `tests/scorm.test.cjs` | End-to-end test |
| `scripts/` | Build, brand check, local server, screenshots |
| `CLAUDE.md`, `tokens.css`, `components.css` | Copied from the Tideline brand kit. Tokens added for illustration skin tones, the mock mail app, and the dialog scrim. |
