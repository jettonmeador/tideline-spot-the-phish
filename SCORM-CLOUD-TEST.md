# Test Spot the Phish in SCORM Cloud

SCORM Cloud (by Rustici Software) is a free, widely used reference LMS. If the module behaves there, it will almost always behave in your own LMS. These steps take about 20 minutes.

You need:

- `dist/spot-the-phish-scorm12.zip` from this repository. Don't unzip it.
- A free SCORM Cloud account (sign up at cloud.scorm.com).

## 1. Import the package

1. Sign in to SCORM Cloud and open **Library**.
2. Choose **Add Content**, then **Import a SCORM, AICC, xAPI, or cmi5 package**.
3. Upload `spot-the-phish-scorm12.zip`.
4. When the import finishes, check:
   - The title reads **Spot the Phish**.
   - The learning standard reads **SCORM 1.2**.
   - There are no import warnings. (A warning about missing schema files `.xsd` is fine: the package leaves them out on purpose, and SCORM Cloud doesn't need them.)

## 2. Check the launch settings

Open the course, then **Settings** (or **Edit Course Properties**):

| Setting | Use |
|---|---|
| Player launch type | Try **New Window** first, then repeat step 3 with **Frameset**. Both should work. |
| Completion / satisfaction | Leave as determined by the content. |
| Score rollup | Leave as the score reported by the SCO. |

## 3. Walk the journey and quit halfway

1. Choose **Launch** (as yourself, or create a test learner under **Learners**).
2. Check the **opening screen**: it shows the time (about 10 minutes), the four parts, the pass mark (80%), and four goals. There must be **no "Preview mode" banner**. If you see one, the module couldn't reach the LMS: note the launch type and report it.
3. Go through **Part 1** (the story) and into **Part 2** (the five tells). Stop on the third tell.
4. Close the window with the browser's close button (don't use **Save and exit** this time).
5. In SCORM Cloud, open the registration and choose **View Registration** (or **Launch History**). Check:
   - `cmi.core.lesson_status` = `incomplete`
   - `cmi.core.lesson_location` = `tells-3`
   - `cmi.suspend_data` starts with `B2_` and is **under 255 characters**
   - `cmi.core.exit` = `suspend`
   - `cmi.core.session_time` is set (the module sends `HH:MM:SS.SS`, for example `00:02:10.00`)

## 4. Resume

1. Launch again.
2. You should land on the third tell, with a "Welcome back" note. The progress meter should show Part 1 done and Part 2 part-way.
3. Finish Part 2. In **Part 3**, sort four emails, then choose **Save and exit** in the header.
4. Launch again. You should be back in the practice inbox with those four emails sorted.

## 5. Fail, retake, and pass

1. Sort the rest of the inbox, then answer the check with **two wrong answers** (for example, choose A for the first two questions).
2. The results screen should say **Not quite there yet**, 67%, and offer **Retake the check**.
3. In SCORM Cloud, check: `lesson_status` = `failed`, `score.raw` = `67`.
4. Relaunch, choose **Retake the check**, and answer B, C, D, A, B, D (all correct).
5. The finished screen should say **You've finished**, 100%, show the "When you spot a phish" card, and offer **Print the card**. Try printing: the print preview should show only the card.
6. Choose **Save and exit**.

## 6. Check what was recorded

In the registration report (**View Registration**, then **Activity Details** or **Runtime Data**):

| Element | Expect |
|---|---|
| `cmi.core.lesson_status` | `passed` (Completion: completed, Success: passed) |
| `cmi.core.score.raw` | `100` (min `0`, max `100`) |
| `cmi.core.exit` | blank (normal exit) |
| Total time | Roughly the time you spent, summed across sessions |
| Interactions | 8 `inbox_e1`…`inbox_e8` rows (`true-false`, response `t` = reported, `f` = marked safe), then `check_q1`…`check_q6` rows (`choice`, letters A to D) for each attempt at the check. Each has a result of `correct` or `wrong` |

The **Launch History** log lists every call the module made. Look for:

- One `LMSInitialize` and one `LMSFinish` per launch.
- No errors (error code `0` throughout).
- `LMSCommit` after key moments (finishing a part, answering, finishing the check), not after every click.

## 7. Optional: the hard cases

| Try | Expect |
|---|---|
| Phone (open the launch link on a phone, or use the browser's device mode) | Readable at 390px wide with no sideways scrolling. The practice inbox shows the list first, then one email at a time. Press and hold a link to see where it really goes. |
| Keyboard only (Tab, Shift+Tab, Enter, Space, arrow keys in the check) | Every control reachable, with a visible focus ring. |
| Reduced motion (turn on "Reduce motion" in your OS) | No slide or fade animations. |
| Reset the registration and launch again | Starts from the opening screen, status `incomplete`. |

## If something doesn't match

- **Preview mode banner appears:** the module couldn't find the SCORM API. Try the other launch type and note which one failed.
- **Resume lands on the wrong screen:** copy `cmi.suspend_data` and `cmi.core.lesson_location` from the registration report. If the bookmark is damaged, the module falls back to the location and shows "Welcome back" with a note that the learning system didn't return all of the saved progress.
- **Anything else:** export the Launch History (it's a plain log) and compare it with the local harness log (`npm run serve`, then open `/harness/`), which logs the same calls.
