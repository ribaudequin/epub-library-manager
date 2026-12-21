# Adversarial review — theme changes (v2.6.0, eight colour themes)

- **Reviewed**: uncommitted theme change set: `src/renderer/themes.js`,
  `src/renderer/styles.css`, `src/renderer/translations.js`,
  `src/renderer/locales/{en,pt}.json`, `src/renderer/renderer.js`,
  `src/renderer/index.html`, `test/check-contrast.js`, the theme Playwright
  scripts and locale tests, `README.md`, `docs/releases/v2.6.0.md`,
  `docs/i18n/settings-keys.md`.
- **Base**: commit `f15b309` + working tree (six new themes: forest, steel,
  iron, frontline, jade, snow).
- **Date**: 2026-12-21.
- **Reviewer**: adversarial review skill (`.agents/skills/adversarial-review`),
  run in-session — no separate reviewer agent type is available in Freebuff.

## Verdict

**Ready to commit after one Major edit** (about 15 minutes: extend the contrast
check's required-token list, then re-run `npm run test:contrast`). No Blocker.
The theme code itself (`themes.js`, `styles.css`, `translations.js`,
`renderer.js` select handling, locale tests) was checked against the passes and
holds: order in `themes.js`, labels in four locales, 131 keys, CI lists in
`package.json` and `.github/workflows/release.yml`, and the `v2.6.0` About
fallback all agree.

## Findings

### 🟡 Major

**M1 — The contrast check does not require or measure 12 component tokens, so a
dropped token can pass silently**

- Evidence: `test/check-contrast.js:193-205` — `REQUIRED_OWN` and `ALL_TOKENS`
  cover only `bg`, `bg-card`, `bg-card-hover`, `trough`, `notice-border`, the
  text tokens, the seven state fills and the eight badge tokens (plus shared
  `fav`, `on-fill`, `on-fill-invert`). Twelve `:root` tokens are in neither
  list: `border`, `shadow`, `tint-fallback`, `header-border`, `input-border`,
  `state-border`, `row-border`, `status-border`, `track`, `accent-border`,
  `accent-border-soft`, `modal-shadow`. All twelve are used in component rules
  (e.g. `var(--border)` 19 times, `var(--input-border)` at
  `src/renderer/styles.css` select rules, `var(--track)` at
  `src/renderer/styles.css:889,1081`).
- Failure: delete `--input-border` (or `--row-border`, `--track`,
  `--accent-border`, ...) from the `snow` block. The theme inherits Bandua
  Dark's white-alpha hairlines (`rgba(255,255,255,0.10)`) on a white card, so
  inputs and rows lose their borders, yet `npm run test:contrast` still reports
  `snow PASS`. This contradicts the stated guarantee in
  `test/check-contrast.js:8-9` and `docs/releases/v2.6.0.md:38-39` ("fails on a
  missing block, a missing token or an unparsable colour, so a renamed theme
  or a dropped token cannot pass silently").
- Fix: add the twelve names to the required-own list (they belong to each
  theme; only `fav`, `on-fill`, `on-fill-invert` are intentionally shared).
  Update the header comment if any of them is meant to be deliberately
  inherited. No CSS change is needed — all eight blocks currently declare
  all twelve.

### 🟢 Minor

**m1 — `--track` has no visibility floor and measures ≈1.3:1 on the new themes**

- Evidence: `test/check-contrast.js:310-314` checks `--trough` against
  `--bg-card` (≥ 1.5:1) but never measures `--track`. In the new themes:
  `snow --track #DCE6EE` on `#FFFFFF` = 1.27:1; `iron --track
  rgba(244,242,237,0.08)` over `#2C2E33` = 1.26:1.
- Failure: `.series-progress` (`src/renderer/styles.css:1078-1081`) and the
  loading track (`:889`) stay invisible on both new themes if the bar is empty,
  and a future theme can set `--track` equal to the card and still pass.
- Fix: either measure `--track` over the card with the same 1.5:1 floor as
  `--trough` (then raise the two values above it), or state in the check header
  that the track is decorative and the filled bar (accent) carries the
  boundary.

**m2 — README test-tree comment left behind**

- Evidence: `README.md:240` still reads
  `screenshot-states.js   # Series state badges side by side` while its
  neighbours (`:237-239`) now say "all eight themes".
- Fix: `# Series state badges side by side, all eight themes`.

**m3 — Legacy capture script still hardcodes two themes**

- Evidence: `test/capture-v2-post-themes.js:90` — `for (const theme of ['dark',
  'light'])`. The file is tracked, not listed in the README tree, and not part
  of the theme test set.
- Failure: if it is run again for Bandua post images it captures only 2 of the
  8 themes; if it is obsolete it is dead weight in `test/`.
- Fix: derive the list from `src/renderer/themes.js` like the other scripts,
  or delete the script if the v2.0 post images are finished.

## Checks observed during the pass

- `npm run test:contrast` — 8/8 themes pass (after the token cuts).
- `npm run check:ci` — pass (lint, syntax, unit, excerpt, state, integrity,
  search, transfer, contrast, i18n 131 × 4).
- `test-en-locale.js` / `test-jp-locale.js` — pass with the eight
  `(value, label)` pairs in grouped order.
