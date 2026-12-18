# Spot the Phish

A 10-minute phishing awareness module for front-line staff, from Tideline Learning Studio. Learners hear a short story about why phishing works, learn five tells, sort a pretend inbox of eight emails, and take a six-question check. It is packaged as **SCORM 1.2**, so any LMS can launch it and record who passed.

| | |
|---|---|
| **Upload to an LMS** | [`dist/spot-the-phish-scorm12.zip`](dist/spot-the-phish-scorm12.zip) (about 460 KB) |
| **Preview it** | The GitHub Pages site for this repository, or `npm run serve` locally |
| **Guide for training managers** | [`manager.html`](manager.html): checking it, assigning it, reading results, a 5-minute team huddle |
| **Test it in SCORM Cloud** | [`SCORM-CLOUD-TEST.md`](SCORM-CLOUD-TEST.md) |
| **Test plan** | [`TEST-PLAN.md`](TEST-PLAN.md): what's tested automatically, and what to check by hand |

Version 1.0. Built on the Tideline brand kit (`CLAUDE.md`, `tokens.css`, `components.css`, `scripts/check-a11y.cjs`).

## What the module is

- **Opening screen:** the time (about 10 minutes), the four parts, the pass mark, and four goals.
- **1. Why phishing works** (2 min): an illustrated five-scene story. Dana, at the fictional Harborview Credit Union, nearly falls for a fake IT email, pauses, and reports it.
- **2. The five tells** (2 min):
  - the sender's address;
  - pressure to act now;
  - a link that doesn't match;
  - an attachment you didn't expect;
  - a request for login or payment.

  Each tell has a worked example. The link example is live: rest the pointer on it, tab to it, or press and hold it.
- **3. Practice inbox** (4 min): a mock mail app with 8 emails (5 phishing, 3 safe). The learner opens each one, checks the sender and links, and chooses Mark safe or Report phishing. Each answer explains which tells were there.
- **4. Knowledge check** (2 min): 6 scenario questions, with feedback after each one. 80% to pass (5 of 6). Learners who don't pass can retake the check straight away.
- **Finished screen:** the score and a printable "When you spot a phish" card. Only the card prints.

A progress meter across the header fills as the learner goes. Their place is saved as they go, so they can stop between customers and pick up later. It works at 320px wide, at 200% zoom, with a keyboard, and with reduced motion, and every screen is checked automatically against WCAG 2.2 AA.

Everything in it is fictional. Every address uses reserved domains (`harborviewcu.example`, `*.test`), and there are no real brands. The package loads nothing from the internet and has no tracking: its fonts (Fraunces and Inter, SIL Open Font License) are inside the zip.

## Preview it

**Online:** the GitHub Pages site for this repository serves `index.html` as a preview. **Locally:**

```bash
npm install
```

```bash
npm run serve
```

Then open http://127.0.0.1:8080/ for the module, http://127.0.0.1:8080/manager.html for the manager guide, and http://127.0.0.1:8080/harness/ for the test harness.

Outside an LMS the module runs in **preview mode**:
- a banner says so, and nothing is reported;
- progress is kept in the browser's `localStorage`;
- **Start over** (top right) clears it;
- add `?preview=1` to force preview mode.

**Review links** jump straight to any screen and never save. They're handy for checking content, and the brand check and screenshots use them:

| Link | Opens |
|---|---|
| `index.html?screen=welcome` | Opening screen |
| `index.html?screen=story-1` … `story-5` | The story |
| `index.html?screen=tells-1` … `tells-6` | The tells and the recap |
| `index.html?screen=inbox&open=e5` | The inbox, with an email open |
| `index.html?screen=check-1` | The knowledge check |
| `index.html?screen=results&quiz=1,2,3,0,1,3` | The finished screen (answers as option numbers, 0 = a) |

The preview page also has Open Graph tags and a share image (`social/share.png`, rebuilt with `npm run share-image`). Every page has `noindex, nofollow`, so search engines leave it alone.

## Build the zip

```bash
npm run build
```

This writes `imsmanifest.xml` and `dist/spot-the-phish-scorm12.zip`.
- **What goes in:** `index.html`, `tokens.css`, `components.css`, `favicon.svg` and `assets/`, with the manifest at the root.
- **What's left out:** the preview-only parts of `index.html`, which are the Open Graph tags and the footer links to the manager guide and the zip. They sit between `<!-- preview-only -->` markers.
- **Repeatable:** the same source always gives the same zip, byte for byte.

The manager guide, harness, tests, scripts and share image never go in the zip.

To change the course text, edit `assets/content.js`, then rebuild. That covers the story, tells, emails, questions, the printed card, and the help desk extension (4400).

## Load it into an LMS

1. Download `dist/spot-the-phish-scorm12.zip`. **Don't unzip it.**
2. In the LMS, add a new course or activity of type **SCORM package** (sometimes "SCORM 1.2" or "e-learning package") and upload the zip.
3. Settings:
   - launch in a **new window** or **embedded** (both work);
   - completion **passed / failed**, as reported by the content;
   - pass mark 80, which comes from the manifest. If the LMS sends its own mastery score, the module uses that instead;
   - one LMS attempt, because retakes happen inside the module.
4. Launch it once as yourself. Close it partway through, open it again, and check that it resumes. Then assign it.

[`manager.html`](manager.html) walks a training manager through this, plus reading the results and running a team huddle. [`SCORM-CLOUD-TEST.md`](SCORM-CLOUD-TEST.md) is a step-by-step test in SCORM Cloud.

## Check it

```bash
npm run build
```

```bash
npm test
```

```bash
npm run check
```

```bash
npm run screenshots
```

- `npm test` runs six suites: bookmark, package, the harness journey, LMS quirks, a second check with scorm-again, and edge cases.
- `npm run check` is the studio brand check: token contrast, then axe-core WCAG A/AA on every screen at 1280px and 390px, with no sideways scrolling.
- `npm run screenshots` saves every screen at laptop and phone size into `screenshots/`.

Playwright with Chromium is needed for all three. [`TEST-PLAN.md`](TEST-PLAN.md) explains what each suite proves, and lists the checks a person should do by hand: in a real LMS, on a real phone, with a keyboard, and with a screen reader.

## How it talks to the LMS (SCORM 1.2)

| Element | What the module does |
|---|---|
| `LMSInitialize("")` | On load. Finds `API` in parent frames, then the opener. Inside a frame or popup it waits up to 10 seconds for a slow LMS, with a "Connecting" note. |
| `cmi.core.lesson_status` | `incomplete` on first launch; `passed` or `failed` when the check ends. Never downgraded from `passed`. |
| `cmi.core.lesson_mode` | In `review` or `browse` mode every part is open, a banner says so, and nothing is written except exit and session time. |
| `cmi.core.student_name` | Used for "Hi Sam." on the opening screen. "Rivera, Sam" and "SAM RIVERA" both become Sam. IDs and email addresses get no greeting. |
| `cmi.core.score.raw/min/max` | Percent on the check (0–100), with min 0 and max 100. |
| `cmi.student_data.mastery_score` | Used as the pass mark; 80 when the LMS gives none (also in the manifest). |
| `cmi.core.lesson_location` | The current screen, for example `tells-3` or `inbox:e4`. Also the fallback if the bookmark comes back damaged. |
| `cmi.suspend_data` | A compact, checksummed bookmark (`B2_…`, about 60 characters, 80 at most), so it fits LMSs that keep only 255 characters. |
| `cmi.core.entry` | `resume` brings the learner back to the exact screen, with a "Welcome back" note. |
| `cmi.core.session_time` | `HH:MM:SS.SS`, set once at the end of each session. |
| `cmi.core.exit` | `suspend` while unfinished or failed; `""` (normal) after passing. |
| `cmi.interactions.n.*` | One per inbox decision (`inbox_e1`…`inbox_e8`, `true-false`) and per check answer (`check_q1`…`check_q6`, `choice`), with id, type, response, correct pattern, result, weighting, and time. |
| `LMSSetValue` / `LMSCommit("")` | Only changed values are sent. Key moments save and commit at once: finishing a part, every answer, the result, retake, start over. Other screen changes are batched within 4 seconds, or sent as soon as the window is hidden. If the LMS stops accepting saves, a warning tells the learner to save and exit. The module retries every 10 seconds and clears the warning once saving works again. |
| `LMSFinish("")` | From **Save and exit**, or automatically when the window closes (`pagehide`). Called once. |

### The bookmark

`assets/bookmark.js` writes progress as `B2_`, then 13 short fields, then a 7-character checksum, for example `B2_w_0_--------_0_0_------_0_1_-_-_0_000_1vx8hcf`. The fields hold the screen, parts done, the place in each part, every inbox and check answer, attempts, the score, and the interaction count.

On resume:
1. If the bookmark decodes and its checksum matches, the learner returns to the exact screen.
2. If it's damaged or cut short, the module rebuilds what it can from `lesson_location`, `lesson_status` and `score.raw`, and tells the learner.
3. If nothing usable comes back, it starts from the beginning and says so.

Bookmarks from earlier builds (JSON) are still read.

### The test harness

`harness/index.html` is a strict SCORM 1.2 LMS stand-in. It checks every call against the 1.2 data model and returns the standard error codes. It keeps the learner record in `localStorage` and shows a live call log next to the course.

It can launch the course three ways:
- embedded;
- in a **popup**;
- in an **old frameset**.

It can also act like an awkward LMS:
- a **slow LMS**;
- one that keeps only **255 characters** of `suspend_data`;
- one that **damages the bookmark** before the next launch.

## Files

| Path | What it is |
|---|---|
| `index.html` | The module (the SCO) and the preview page |
| `assets/content.js` | All course text: story, tells, emails, questions, the card |
| `assets/illustrations.js` | Hand-drawn SVG scenes and outline icons |
| `assets/bookmark.js` | Compact, checksummed bookmark format |
| `assets/scorm.js` | SCORM 1.2 adapter and preview-mode stand-in |
| `assets/app.js` | Screens, navigation, saving, scoring |
| `assets/module.css` | Module styles (tokens only) |
| `assets/fonts/` | Fraunces and Inter (WOFF2, Latin and Latin Extended) with their licences |
| `imsmanifest.xml` | Generated by `npm run build` |
| `dist/` | The upload zip |
| `manager.html`, `manager.css` | Guide for training managers (not in the zip) |
| `social/` | Share image and its source page (not in the zip) |
| `harness/` | SCORM 1.2 test harness |
| `tests/` | Six test suites; `run-all.cjs` runs them all |
| `scripts/` | Build, brand check, local server, screenshots, share image |
| `TEST-PLAN.md`, `SCORM-CLOUD-TEST.md` | How it's tested, and a SCORM Cloud walkthrough |
| `CLAUDE.md`, `tokens.css`, `components.css` | From the Tideline brand kit. See `CLAUDE.md` for what this project added. |
