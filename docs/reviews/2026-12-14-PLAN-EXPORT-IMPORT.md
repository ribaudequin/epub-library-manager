# Adversarial review — `PLAN-EXPORT-IMPORT.md`

Date: 2026-12-14. Reviewer: hostile pass over the plan against the code at `v2.4.0` (`4322cf5`).
No separate reviewer agent was available in this session, so this pass was done in-session. Every
claim below was checked in the source; line numbers are from the checkout.

Verdict: **the plan is implementable, but not as written.** Three findings break it (§3, §6 and the
refresh path). Two of them make a "successful" export or import show wrong data to the user, which is
worse than an error. Estimated rework before coding: **~1.5 h of plan edits**, not more code.

Rule applied: a finding is only listed if it names a file, a line and a concrete failure.

---

## 🔴 Blockers

### B1. The export gate cannot work: `state.js` does not expose the lock

The plan (§6, Phase 2) refuses an export "while `stateNotice` is set". That is not the same thing as
the state being locked:

- `src/state.js` keeps the lock in a private `lockedDirs` set and exports only
  `{ loadState, saveState, unlockSaves, emptyState, statePaths }`.
- `stateNotice` in `src/main.js` is a module variable rewritten on **every** `loadState()` call. It is
  `null` when the last load was clean and set when the last load found a problem.

The failure: a session where the corrupt file could not be recovered is locked, and `stateNotice` is
only populated after some handler happens to call `loadState()`. An export that runs first reads
`stateNotice === null`, reads the empty state, writes a valid file listing 0 series, and reports
"Saved to …". The user then trusts an empty export.

Fix: export `isLocked(dir)` from `src/state.js` and gate on it. `unlockSaves()` already exists, so the
pair is one line plus a test case. `stateNotice` stays what it is — a message for the banner.

### B2. After an import, the grid shows the old statuses — the scan cache wins

The plan says the renderer "re-applies the response to `currentSeries` and re-renders, then writes the
scan cache" and keeps a rescan as "the fallback". The obvious implementation, calling
`scanAndRender(root)`, returns early from the cache:

- `src/renderer/renderer.js:1092` `scanAndRender()`
- `:1105` `currentSeries = c.series;` — taken when `c.rootMtime === rootMtime`, then `return` at
  `:1114`.

Importing does not touch any file under the library root, so `rootMtime` does not change and the
cached copy — with the **old** statuses — is served again. Every imported status stays invisible, and
the user imports twice to see nothing twice.

Fix: after a successful import, delete the cache entry for the current root
(`localStorage.removeItem(cacheKey)`, `cacheKey` from `window.api.getMtime(root)`) or overwrite it from
the merged list, then render. Do not call `scanAndRender` and hope.

### B3. §3 writes defaults, §4 promises the untouched library stays untouched

The plan exports `seriesState: "ongoing"`, `favorite: false` and every volume with `nao_lido` for a
series that has no entry in `biblioteca.json` (§3, last two bullets). Import then writes those values
back explicitly.

Consequence: the first import of a library where most series were never touched writes an explicit
entry for **every volume of every series** — the renderer's `currentSeries` carries all of them
(`buildLibraryView`, `src/main.js:75`) — and marks every series `ongoing` in the state file, where it
was previously implicit (`sState.seriesState || 'ongoing'`).

The file goes from a few KB to hundreds, and a series the user never touched now has a state entry
that the next export cannot tell apart from a user decision. §4's "series that the file does not
mention are left untouched" is true only for series absent from the file — and §3 puts all of them in
the file.

Fix: export only what the state file holds. `buildExportView(series, state)` reads
`state.series[id]`; if it is missing, the series appears with its name and an empty volume list, or is
left out. Choose one and write it in §3. Recommended: leave it out, and say in §3 that the export is a
diff of user decisions, not a snapshot of the library. A reader still understands
`{ "name": "Dune", "volumes": [{ "name": "Dune 01", "status": "lido" }] }`.

If the snapshot form is kept on purpose, then §4 must say the import **does** write defaults for
series it lists, and the test in Phase 5 must assert that. Do not leave both statements standing.

---

## 🟡 Majors

### M1. The plan never says which list the renderer sends

`currentSeries` (`src/renderer/renderer.js:67`) is the full list. `filteredSeries` (`:836`, filled by
`applyFilter`) is what the search box leaves visible. The plan says "the renderer's series list, it is
in memory and already correct" — it is correct only if it is `currentSeries`. With a typed search this
is a data-loss bug: export writes only the matching cards and the user keeps the file.

Fix: name `currentSeries` in §6 Phase 2 and add it to Phase 5 as a test on the renderer contract (or a
comment at the call site).

### M2. The volume key must be `name`, never `title`

`scanVolume` sets `name = path.basename(filePath, '.epub')` (`src/library.js:224`) and `title` from the
EPUB metadata. The plan says "volume file name without `.epub`", which is right, but the JSON example
uses strings that look like titles (`"Dune 01 - Dune"`). An implementer who reaches for `volume.title`
builds an export that stops matching the moment a user edits the metadata.

Fix: say `volume.name` and put a filename-looking value in the example.

### M3. The backup has no pruning policy

`biblioteca.before-import-<timestamp>.json` is written on every import (§4). `src/state.js` quarantines
but never removes anything. Ten imports leave ten files in `userData` with no way to clear them from
the app.

Fix: keep the newest 5 (one small helper, one test), or state that a few KB per import is accepted and
that the files are meant to be removed by hand. Silence is not an option — this is the folder the
`covers/` cache also lives in.

### M4. The refusal path is an exception, not a return value

`saveState` throws an `Error` with `code: 'STATE_LOCKED'` when the directory is locked
(`src/state.js`). §4 says "refuse the import with a message" without saying that the refusal arrives as
a throw from the save, after the merge ran in memory. The handler must catch it — otherwise the IPC
promise rejects and the renderer shows nothing, or an unhandled rejection.

Also: the backup copy must be written **after** the save is known to be possible, or a refused import
still leaves a stray backup. With B1 fixed (`isLocked`), check it at the start and skip both.

### M5. The dialogs need a parent, a filter and a default path

The plan mentions `dialog.showSaveDialog` with no options. `dialog:select-library`
(`src/main.js:104`) passes `mainWindow`; without it the save dialog is not modal to the window and can
hide behind it. Add: parent `mainWindow`, `filters: [{ name: 'JSON', extensions: ['json'] }]`,
`defaultPath` in `app.getPath('documents')`.

### M6. "The locale reference copies are regenerated" has no method

§6 Phase 4 says the four files in `src/renderer/locales/` are regenerated after the keys land. There is
no script for it: in v2.3.0 they were rebuilt by hand and committed as `4a42f04` (MEMORY.md). Give the
steps or drop the sentence — an implementer will otherwise invent a script that the project does not
want.

### M7. The test count contradicts itself

§6 Phase 5 says "8 checks", lists 9, and §7 and TODO.md say 9. Also: 10 keys × 4 locales is 40 new
entries, and the total becomes 125 — the parenthetical "= 125" reads like 10 × 4 equals 125.

### M8. Orphan ids are not addressed

`biblioteca.json` can hold `state.series[id]` for a folder that no longer exists. Since the export is
built from the renderer's list, those ids never reach the file. That is the right outcome, but §3 does
not say it, so an implementer may "helpfully" merge the raw state ids in and produce series with no
path. One sentence in §3 or §7.

---

## 🟢 Nits

- N1. §7, last bullet, keeps an editorial question to itself: "mentioned in the note under the
  buttons? No". Cut it or decide.
- N2. §4 says "three numbers" and then adds a fourth in brackets. Name the four fields of `stats`.
- N3. `version` in the file and `CACHE_VERSION` in the renderer are unrelated; call the export
  constant `EXPORT_VERSION` to stop a future reader from tying them together.
- N4. The plan does not say what an export of an empty library does. Decide: a valid file with
  `series: []`, and no error.
- N5. §2 says the layout is one level, so folder names are unique. True for `scanLibrary`
  (`src/library.js:340`-ish iterates one level), but say it explicitly — it is the assumption the whole
  key rests on, and a future nested-root feature would break it silently.
- N6. `settings_action` styling: `.settings-link` (`src/renderer/styles.css:1747`) is a full-width row
  with a chevron, meant for navigation. Two action buttons in that class will look like two links to
  another screen. The plan mentions CSS in one line; say "new `.settings-actions` + `.settings-action`,
  not `.settings-link`".

---

## What this review did not check

- Dialog behaviour on Wayland and in the packaged AppImage. Not testable without a run.
- The real `biblioteca.json` of a 298-series library. Sizes in B3 are the expected order of magnitude,
  not a measurement.
- Whether `dialog.showSaveDialog` returns `{ canceled }` or `{ canceled, filePath }` on every platform
  build in use — the handler shape in the plan assumes `{ canceled, filePath }`, which matches Electron
  31.

## Suggested order after the fixes

B1, B3, M1, M2 are plan-text edits plus one exported helper. B2 and M4 change Phase 2 and Phase 3
detail. M3, M5, M6 are one line each. Nothing here changes the effort estimate by more than an hour.
