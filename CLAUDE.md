# Tideline Learning Studio: standing rules

These rules apply to every project the studio makes: course pages, quizzes,
slide templates, handouts, learner tools and marketing pages. When a project
lives in another repository, copy this file there (or link to it) together
with `tokens.css` and `components.css`.

## Brand source of truth

- **`tokens.css` is the only place design values are defined.** Every color,
  font, type size, spacing step, radius, border, shadow and motion duration
  comes from a `var(--…)` token. Do not write raw hex codes, `px` font sizes,
  ad-hoc spacing or new shadows anywhere else. If a value is missing, add a
  token to `tokens.css` first, check its contrast, then use it.
- Prefer the **semantic tokens** (`--color-text`, `--color-bg`,
  `--color-action`, `--color-border-strong`…) over the raw palette
  (`--tl-teal`…) in component code.
- Build UI from the **`.tl-` components** in `components.css` (buttons,
  cards, quiz choices, callouts, form fields, navigation bar). Copy markup
  from the style guide (`index.html`, each example has a Copy code button).
  Extend components there instead of restyling them per project.
- Load in this order: `tokens.css`, `components.css`, then project CSS.
  Put `class="tl-base"` on `<body>`.

## Visual direction: Calm & Editorial

- Fonts: **Fraunces** (Medium 500, italic for one emphasized word) for headings,
  **Inter** for everything else. No other typefaces.
- Colors: Deep Teal `#0F766E` leads; Warm Gold `#FBBF24` is an accent
  (short rules, highlight surfaces under ink text, small markers). Warm
  stone neutrals do most of the work.
- Surfaces are separated by hairline borders and white space. **No drop
  shadows** on cards, buttons or inputs; `--shadow-overlay` is only for menus,
  dialogs and toasts.
- **Never:** purple or blue gradients (or gradients in general), emoji used
  as icons, glassmorphism, glows, neon, heavy rounded "app" corners. Icons are
  simple outline SVGs using `currentColor`.
- **Charts:** use the `--color-chart-*` roles and the `.tl-chart` component
  (`index.html#charts`). Teal for the main series, ink with an ink-outlined
  gold marker for the one highlighted series, muted grey for the rest. Label
  lines directly, no legend. Every chart state gets a one-sentence summary
  and a Show table button. Lines draw over `--duration-chart-draw`, which is
  0 under reduced motion; scripts must read it rather than hard-code a time.
- Logos live in `assets/logo/`. Never recolor, stretch, retype or add effects.
  Use the reversed wordmark only on Ink.

## Accessibility: WCAG 2.2 AA is the minimum, every time

- Text contrast ≥ 4.5:1 (≥ 3:1 only for text 24px+ or 19px+ bold).
  UI parts that identify a control (input borders, radios, checkboxes,
  focus rings) ≥ 3:1. Stick to the approved pairings in the style guide.
- **Gold is never text or an icon on a light background** (1.7:1 on white).
- `--tl-rule` and `--tl-hairline` are not text colors.
- Never rely on color alone: correct/incorrect/error states always include an
  icon **and** words ("Correct", "Not quite").
- Visible focus on every interactive element (`--focus-outline`); touch
  targets ≥ 44px; real `<button>`, `<a>`, `<input>` elements.
- Quiz choices are radio buttons in a `<fieldset>` with a `<legend>`.
  Form fields have a visible `<label>`; hints and errors are linked with
  `aria-describedby`; invalid fields get `aria-invalid="true"`.
- Meaningful images get alt text; decorative images get `alt=""`; icons next
  to text get `aria-hidden="true"`. Set `lang` on `<html>`.
- Respect `prefers-reduced-motion` (motion tokens already drop to 0ms).
- Layouts must work at 320px wide and at 200% zoom with no horizontal scrolling.

## Voice and tone (learner-facing copy)

- A calm, clear colleague on the learner's side. Plain words, short sentences,
  grade 7–8 reading level. Talk to "you".
- Honest feedback: say what's wrong, why, and the next step. Use "Not quite",
  not "Wrong". Encourage effort without gushing: no exclamation-mark pileups,
  no emoji.
- Buttons start with a verb and say what happens ("Start lesson",
  "Submit answers"). Sentence case for headings and buttons. Oxford comma.
- Full guidance and do/don't examples: `index.html#voice`.

## Illustration

- Follow `index.html#illustration`. Use its paste-ready prompt (and negative
  prompt) for any image generator, replacing only the subject.

## Before you call any work done

1. `npm install` then `npm run check` (needs Playwright with Chromium:
   `npm i --no-save playwright && npx playwright install chromium`).
   It verifies the token contrast pairings and runs axe-core WCAG A/AA checks
   on every page at 1280px and 390px, including a no-horizontal-scroll check.
   Add new pages to the `PAGES` list in `scripts/check-a11y.cjs`.
2. Look at the page at phone width (390px) as well as desktop.
3. Fix every failure; don't ship with known AA violations.

## Repository map

- `index.html`: living style guide (logo, color, type, components, voice, illustration)
- `tokens.css`: design tokens
- `components.css`: reusable `.tl-` components
- `guide/`: CSS/JS for the style guide page only (not for projects)
- `assets/logo/`: mark, wordmark, reversed wordmark, stacked lockup (SVG, text outlined)
- `favicon.svg`, `favicon.ico`, `apple-touch-icon.png`
- `scripts/check-a11y.cjs`: contrast + accessibility check
- `directions/`: archive of the three original visual directions (do not build on these)

## This project: Spot the phish

- Copied from `tideline-brand-kit` (main). The kit's check script is
  `scripts/check-a11y.cjs`; its `PAGES` list here covers every module screen
  (through preview-mode review links), the SCORM harness, and `manager.html`.
- The course name is "Spot the Phish" (a proper name, so capitalized)
  everywhere: LMS catalogue, header, guide.
- Tokens added in `tokens.css`: illustration skin tones and limb width, the
  mock mail app sizes, link-reveal tooltip width, long-press time, callout
  rule width, and the dialog scrim.
- `manager.html` and `manager.css` are for training managers and stay out of
  the zip (`scripts/build.cjs` INCLUDE list). Anything under `assets/` ships.
- Keep `cmi.suspend_data` under 255 characters: change the bookmark only in
  `assets/bookmark.js`, bump its version prefix, and keep reading older ones.
- `scorm-again` is a dev dependency for `tests/scorm-again.test.cjs` only.
- Fonts are self-hosted: `tokens.css` here replaces the kit's Google Fonts
  `@import` with `@font-face` rules for `assets/fonts/` (Fraunces and Inter,
  OFL), so the SCORM package makes no outside requests.
  `tests/package.test.cjs` fails if anything in the zip reaches outside it.
- Preview-only markup in `index.html` (Open Graph tags, footer links to the
  manager guide and the zip) sits between `<!-- preview-only -->` and
  `<!-- /preview-only -->`; `scripts/build.cjs` strips it from the zip.
- Every HTML page needs `<meta name="robots" content="noindex, nofollow">`;
  the package test checks all of them.
- `TEST-PLAN.md` lists the automatic suites and the hand checks.
- Before calling work done: `npm run build`, `npm test`, `npm run check`,
  and look at `npm run screenshots` at laptop and phone size.
