# Spot the Phish: test plan

This plan covers two kinds of testing:
- the checks that run automatically, and what each one proves;
- the checks a person still has to do by hand in a real LMS, on a real phone, and with a keyboard and a screen reader.

Run the automatic checks before every release. Do the hand checks before the first release, and again after any change to how the module looks, reads or talks to the LMS.

## How to run the automatic checks

You need Node.js 22 or later. You also need Playwright with Chromium, which the brand check, the tests and the screenshots all use.

```bash
npm install
```

```bash
npm i --no-save playwright && npx playwright install chromium
```

Then run these four in order. Build first: the package test checks that the zip matches the source.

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

| Command | What it does | Passes when |
|---|---|---|
| `npm run build` | Writes `imsmanifest.xml` and `dist/spot-the-phish-scorm12.zip`. The same source always gives the same zip, byte for byte. | It prints the file count and size |
| `npm test` | Runs all six suites below, in order | It ends with "All 6 suites passed." |
| `npm run check` | Studio brand check: token contrast pairs, plus axe-core WCAG 2.0, 2.1 and 2.2 A/AA on every screen at 1280px and 390px, with no sideways scrolling | It ends with "All checks passed." |
| `npm run screenshots` | Saves every screen, the harness and the manager guide at laptop (1366px) and phone (390px) size in `screenshots/` | Someone has looked at them (see "By eye" below) |

To see one suite's detail, run it on its own, for example `node tests/quirks.test.cjs`. A failing check prints `FAIL`, the reason, and stops the suite.

## What the automatic checks cover

### `tests/bookmark.test.cjs`: the saved bookmark

- Every progress state survives a save and a reload.
- The longest possible bookmark is 80 characters or fewer, so it fits an LMS that keeps only 255.
- Every cut-short bookmark is rejected, as is every single-character change and random junk. A damaged bookmark is never half-loaded.

### `tests/package.test.cjs`: the upload zip and the preview page

- The zip matches the source files, so it was rebuilt after the last change.
- The zip leaves out the preview-only extras: Open Graph tags and links to the manager guide and the zip. It holds no harness, test, social or guide files.
- No web address in the package points outside it. The only ones allowed are XML and SVG namespace names (never fetched) and the practice emails' fake addresses on reserved `.example` and `.test` domains.
- The package has no tracking or network code: no `fetch`, beacons, sockets, analytics, `@import`, remote scripts or iframes.
- In a real browser, the unzipped package makes **no request outside itself**: every request is recorded. Fraunces and Inter load from `assets/fonts`, and no link leaves the package.
- The footer names Tideline Learning Studio and the version, in the package and on the preview page.
- The preview page has Open Graph title, description, URL, image and alt text, and a `summary_large_image` card. The share image is 1200 × 630 and under 300 KB.
- **Every HTML page in the repository**, and the packaged `index.html`, has `<meta name="robots" content="noindex, nofollow">`. This is checked in the files and again in the browser after parsing.

### `tests/scorm.test.cjs`: the whole journey through a strict SCORM 1.2 LMS

This suite uses the local harness (`harness/`), which checks every call against the SCORM 1.2 data model. The learner:
1. works through the story and the tells, and sorts half the inbox, one email by keyboard;
2. closes the window, relaunches, and resumes on the same email;
3. finishes the inbox with one wrong answer on purpose;
4. fails the check (67%), retakes it and passes (83%);
5. chooses Save and exit, then relaunches once more.

The suite checks:
- every value sent: status, score, location, the bookmark, entry, exit, session time, and all 20 interactions;
- that no call returns an error, and that nothing is called after `LMSFinish`;
- preview mode, press and hold on a phone, and reduced motion;
- the opening screen, the progress meter (0% to 100%), and that only the card prints;
- the harness's own error codes, and the zip's manifest.

### `tests/quirks.test.cjs`: awkward LMSs

Five setups, each of which quits halfway, resumes and passes:
- a **slow LMS** (the API appears 2 seconds late, and every call stalls);
- a **popup** window;
- an **old frameset**;
- an LMS that keeps only **255 characters** of `suspend_data`;
- a **damaged bookmark**, where the module recovers from `lesson_location`.

Each also checks:
- no API errors;
- one `LMSInitialize` and one `LMSFinish` per session;
- 10 commits or fewer in the first session;
- no value sent twice unchanged.

### `tests/scorm-again.test.cjs`: a second opinion

The full journey (fail, retake, pass) runs again against an LMS built on the open-source scorm-again library. It is a different implementation from our harness, so it catches things our harness might share with the module by mistake. scorm-again is a test-only dependency, and the suite confirms it isn't in the zip.

### `tests/edge.test.cjs`: rough spots from the fresh-eyes review

- **Saving stops:** when the LMS starts refusing saves (for example, a session that timed out while the learner stepped away), a warning appears. It says so in words and tells the learner to choose Save and exit. The module retries, and the warning goes once saving works again.
- **Review and browse modes:** every part is open, a banner says so, and nothing is written except exit and session time.
- **Learner names:** "RIVERA, SAM" becomes "Hi Sam." Email addresses and IDs get no greeting.
- **On a 360 × 640 phone:**
  - the Start button and each story heading are on the first screen;
  - touch screens are told to press and hold, and mouse users to rest their pointer.

## By eye, every release

Open the screenshots from `npm run screenshots` and look at each one at both sizes. Check for:

- text that's cut off, overlapping, or wrapping one letter at a time;
- anything wider than the screen on the phone shots;
- a screen whose main heading or main button isn't on the first phone screen;
- colors: teal leads, gold only as an accent or behind dark text, no gradients, no shadows on cards or buttons;
- the harness call log, where call names should read on one line.

## By hand in a real LMS

Do this in SCORM Cloud first. [`SCORM-CLOUD-TEST.md`](SCORM-CLOUD-TEST.md) has the step-by-step version. Then do it in the LMS your team actually uses.

| Check | How | Expect |
|---|---|---|
| Import | Upload the zip | Title "Spot the Phish", SCORM 1.2, no errors |
| Launch | Open it as a learner, in a new window and embedded | No "Preview mode" banner; "Hi" and the learner's first name |
| Resume | Close the window partway through a part, then open it again | Same screen, with a "Welcome back" note |
| Save and exit | Use the header button partway through | The window says you can close it; status stays incomplete |
| Fail and retake | Answer two questions wrong | Failed, 67%; Retake the check works without starting over |
| Pass | Answer all correctly | Passed, 100%; exit normal; status stays passed if relaunched |
| Report | Open the LMS's learner report | Status, score, total time; 8 `inbox_…` and 6 `check_…` interactions per attempt |
| Pass mark | Change the mastery score in the LMS, if it allows | The opening screen and results use the new number |
| Review mode | Launch in review or browse mode, if offered | "Review mode" banner, every part open, record unchanged |
| Time-out | Leave it open past the LMS's session time-out, then carry on | The "isn't saving" warning appears; Save and exit, reopen, and you resume from the last saved point |
| Pop-up blocker | Use the new-window launch with pop-ups blocked | The LMS's own message. Set the course to embedded if your learners can't allow pop-ups |

## By hand on a phone

Use a real phone, not only the browser's device mode: one iPhone with Safari, and one Android phone with Chrome. Use the LMS's mobile site or app if your learners do.

- Take the whole module start to finish on the phone, with no zooming needed.
- **Press and hold** a link in tell 3 and in an inbox email. The real address should appear, and the phone's own link menu shouldn't get in the way.
- **Tap the sender's name** in an email to see the address.
- Turn the phone sideways on one screen of each part.
- Lock the phone for a minute in the middle of the inbox, then unlock it. You should be on the same email with your answers kept.
- Switch to another app and back. Nothing is lost.
- Make the text larger in the phone's settings, to the largest size. Nothing should be cut off or overlap.
- Print or save the card as a PDF from the finished screen.

## By hand with a keyboard

Use a computer, with no mouse.

- Tab through every screen. Every control is reachable, in a sensible order, with a **visible focus ring**.
- **Skip to content** is the first Tab stop and works.
- Enter and Space work all the buttons. In the check, the **arrow keys** move between answers.
- In tell 3 and the inbox, moving focus to a practice link shows its real address. **Escape** hides it again.
- Open and close the Start over dialog (preview) with the keyboard. Focus returns to the button that opened it.
- After each answer, focus moves to the feedback. After each new screen, focus moves to the heading.
- Zoom the browser to 200%. Nothing is cut off and there's no sideways scrolling.

## By hand with a screen reader

Test at least two:
- **NVDA with Firefox or Chrome** on Windows;
- **VoiceOver with Safari** on a Mac or an iPhone.

Add JAWS if your learners use it.

- Each screen's heading is read when the screen changes. Moving by heading (H) gives a sensible outline.
- The part navigation says which part you're on, which are done, and which are locked.
- The progress bar is read as a percentage and a part, for example "40% complete, part 2 of 4".
- Illustrations that carry meaning have a short description. Decorative ones are skipped.
- In the inbox, each email in the list reads sender, subject, time, and whether it's unread. In an open email, the practice links announce the real address.
- Quiz answers are a radio group with the question as its label. "Correct" and "Not quite" are read in words, not only shown in color.
- The results read the score, "Passed" or "Not passed yet", and each answer's result.
- The "Welcome back" note and the "isn't saving" warning are read out when they appear.

## Known limits

- The hand checks above have not yet been done on real phones or with real screen readers. The automatic checks use Chromium only.
- The module is tested against SCORM 1.2 only, not SCORM 2004, xAPI or cmi5.
- A time-out warning can't recover answers the LMS refused while timed out. The learner resumes from the last point the LMS accepted.
