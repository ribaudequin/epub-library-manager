# Adversarial review — `PLAN-THEMES.md`

Date: 2026-12-19. Reviewer: hostile pass over `PLAN-THEMES.md` against the code at `v2.5.0`
(`e27a84f`). No separate reviewer agent type was available in this session, so this pass was
done in-session with the `adversarial-review` skill. Every claim was checked in the source;
line numbers are from the checkout.

Verdict: **implementable after plan edits.** Three findings break the plan as written (the
contrast check has no home in CI, the mode attribute has no defined owner, and the tokenisation
scope misses hardcoded colours outside the light block). Estimated rework: **~30–45 min of
plan edits**, not code.

Rule applied: a finding is only listed if it names a file, a line and a concrete failure.

---

## 🔴 Blockers

### B1. The contrast script has no home in CI, and the plan promises two incompatible homes

§7 says the new `test/check-contrast.js` "runs in `check:ci`", and §6 phase 2 says "pure Node
or Playwright `evaluate`" — an undecided choice that decides whether the check can live there.

- `package.json:28` — `check:ci` is a Node-only chain (`lint`, `check:syntax`, `test`,
  `test:excerpt`, `test:state`, `test:integrity`, `test:search`, `test:transfer`,
  `i18n:validate`). No browser, no `xvfb`, no Playwright. A `page.evaluate()` contrast check
  cannot run in it.
- The plan never says to add `test/check-contrast.js` to **two** lists. `MEMORY.md` (v2.5.0
  entry) records the trap: `check:ci` in `package.json` and the `quality` job step list in
  `.github/workflows/release.yml:46` are separate — a test added to only one never runs on a
  push.

Fix: pick one now. Recommended: the token source becomes a plain JS module or JSON map that
both the CSS authoring and the check read (or the check parses the `styles.css` `:root` blocks
— state which), so `check-contrast.js` is pure Node. Name both edits — `package.json` `check:ci`
**and** `.github/workflows/release.yml:46` — in phase 4.

### B2. The "mode" has no owner, and 20 existing rules plus every test set only `data-theme`

§5 says mode-scoped rules are `:root[data-mode="light"]` "(or equivalent)", but nothing in the
plan sets or updates that attribute, and the plan says the existing `[data-theme="light"]`
blocks are kept as the light theme's values.

- `styles.css` has 20 rules keyed to `:root[data-theme="light"]` (lines 61, 269, 306, 310,
  316, 319, 322, 327, 332, 335, 338, 341, 344, 352, 355, 358, 361, 364, 367, 370, 373, 376,
  379, 382, 388, 393, 400, 405, 412, 415, 1381, 1651, 1776, 1799, 1817). They are not all
  token assignments — most are component overrides (`button`, `.status-btn.active`,
  `.series-state-badge`, `.settings-link`). Tokenising the colour values alone does not remove
  them.
- Tests set the attribute directly, without calling `applyTheme()`: `test/test-volume-preview.js:218-220`,
  `test/screenshot-palette.js:188`, `test/capture-v2-post-themes.js:95`. Any mode attribute
  that only `applyTheme()` writes will be missing in those tests, so mode-scoped rules (the
  select chevron, shadows, button label colour) silently fall back to dark and the test passes
  or fails for the wrong reason.
- `index.html:8-13` runs before `styles.css` and knows only `localStorage.theme`. If mode is a
  separate attribute, the inline script must also map theme id → mode, or every light session
  flashes dark-rule styling until the renderer boots.

Fix: write the exact mechanism in §5. Recommended: `data-mode` is always set in the same
statement as `data-theme` (`applyTheme()`, the inline script, and the tests — or better, a
tiny shared table in the inline script and a `setTheme()` helper the tests use), and rename
the 20 override selectors to `:root[data-mode="light"]`. State the list of tests to update.

### B3. Tokenising only the light block leaves wrong colours in the new themes

§5 scopes the move to "every hardcoded colour in the `[data-theme="light"]` block". The
stylesheet holds literal colours elsewhere that do **not** switch per theme and will stay
wrong under the new palettes:

- `styles.css:1820-1821` — `#btn-favorite` uses literal `#7aa2f7` / `rgba(122,162,247,...)`,
  not `--fav` or `--completed`. In `eighty-six` (red/black) and `jade` (cream/jade/wine) the
  favourite button stays blue from the old palette.
- `styles.css:630` — `.loading-bar` / spinner accents hardcode `#6FBFC7` (dark accent);
  `:root[data-theme="light"] .loading-bar` (line 341) only re-points it to `var(--accent)`, so
  the dark new themes keep the Teal-family literal, not `forest`/`steel` accents.
- `styles.css:947-966`, `991-1007` — status/state colours `#28a745`, `#dc3545`, `#fd7e14`,
  `#9ece6a`, `#7aa2f7`, `#f7768e`, `#e0af68` are literals, not `var(--green)` etc. A theme
  that re-tones the state tokens (needed for AA on `jade` cream and `steel` blue) will not
  reach these elements.
- `styles.css:1549-1554` — Ko-fi/Patreon button colours are literals (acceptable, brand
  marks), say so in the plan.

Fix: extend phase 1 to sweep the whole stylesheet for literals: every semantic colour goes
through a token (`--fav`, `--green`, `--accent`, …). Add a grep check or note the remaining
brand-mark exceptions.

---

## 🟡 Majors

### M1. `WINDOW_BACKGROUND` map does nothing for the launch flash it is meant to fix

§5 says the map `theme id -> --bg` fixes the first paint, and §6 phase 1 lists it. But
`src/main.js:352-356` only sets `launchTheme` from the renderer's IPC after the window exists;
at startup `launchTheme` is always `'dark'` (line 370). Every light session — the current
`light` and the two new clear themes — still opens with a Deep flash. The map alone changes
nothing unless the stored theme is passed to main (e.g. a launch argument or a small prefs
read).

Fix: either state that the light-theme launch flash stays as today (and delete the claim that
the map fixes it), or add the step that passes the stored theme id to main before
`createWindow()`.

### M2. `theme-color` meta is a third hardcoded place, not listed

`index.html:6` — `<meta name="theme-color" content="#0F2A2E" />`. Not in the plan. On a light
theme this stays Deep. Low impact in Electron, but it is an unlisted spot.

### M3. Two of the four "pseudonyms" are the real titles

§2 promises pseudonyms and §8 says "no original title appears in code, UI or docs", but:

- `エイティシックス` is the official Japanese title of 86 (86―エイティシックス―).
- `Eighty-Six` / `Quatre-Vingt-Six` in en/fr are the bare number, the same as the title, not a
  pseudonym.

Fix: replace the `eighty-six` names with real pseudonyms in all four locales (e.g. "Frontline
Eighty" / "Linha da Frente" / 最前線の八六 / "Ligne de Front"), or drop the trademark rule from
§8 and accept the number.

### M4. The select text is wired to two fixed option ids, and the tests only check two labels

§5 says the select is "built from a `THEMES` list", but the current code does not build it:

- `index.html:131-132` — two hardcoded `<option>` elements with ids `opt-theme-dark`,
  `opt-theme-light`.
- `renderer.js:317-318` — `updateUI()` sets their text from two fixed locale keys. On a
  language change the four new options get no text unless `updateUI()` is changed too.
- `renderer.js:1525-1528` — the listener reads `themeSelect.value` and calls `applyTheme()`.
- `test/test-en-locale.js:132-137` and `test/test-jp-locale.js` only assert that the options
  include `Dark` and `Light`; they would pass with empty new labels.

Fix: name `updateUI()` (not only the options list) in phase 3, and in phase 4 assert every
option label is non-empty and equals the expected locale string — not just that two exist.

### M5. The version-bump phase misses the About fallback and the reference locale copies

§6 phase 6 names `package.json` + `package-lock.json` (good) and the release notes, but:

- MEMORY.md (2026-10-14) — the About modal's hardcoded fallback version in `index.html` must
  be bumped with the version (the live value comes from `app.getVersion()`, the fallback only
  shows if IPC fails).
- `src/renderer/locales/{pt,en}.json` are reference copies; `docs/i18n/settings-keys.md` is
  the sheet. Phase 3 mostly covers them, but the key count (125 → 129) and the new names must
  be listed there.

---

## 🟢 Minors

- **m1.** `test/capture-v2-post-themes.js` is a one-off capture script for the v2 palette and
  is not in any npm script. Do not spend phase 4 time extending it; drop it from the list.
- **m2.** `test/screenshot-palette.js:314` asserts `captures.length === THEMES.length * 3`,
  so extending `THEMES` updates the count automatically — the only edit is the list on line 28.
- **m3.** `--fav` is documented as one value for both themes because the star sits on a dark
  scrim. That reasoning still holds for the 4 new themes — no per-theme `--fav` needed; say so
  to avoid "fixing" it.
- **m4.** `screenshot-states.js:100` and `screenshot-favorites.js:152` use `applyTheme()` and
  compare `data-theme`; they work with new ids without other changes, but the loop array must
  come from the same `THEMES` list (or a shared constant) to avoid drift.

---

## Summary

| Severity | Count | Topics |
|---|---|---|
| 🔴 Blocker | 3 | CI home for contrast check; `data-mode` owner and tests; literals outside the light block |
| 🟡 Major | 5 | launch flash claim; `theme-color` meta; `86` pseudonym; select/updateUI wiring; version bump + locale copies |
| 🟢 Minor | 4 | stale capture script; palette count auto; `--fav` stays shared; shared theme list in tests |
