<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/ribaudequin/ribaudequin/main/assets/bandua-light.svg">
    <img src="https://raw.githubusercontent.com/ribaudequin/ribaudequin/main/assets/bandua-dark.svg" alt="Bandua Studio" width="64">
  </picture>
</p>

<h1 align="center">EPUBShelf</h1>

<p align="center">Organise your EPUB library by series.</p>

<p align="center"><sub>A <b>Bandua Studio</b> project · by Marcelo Salvador</sub></p>

---

A desktop application for managing your EPUB library, organized by series — with automatic metadata extraction, cover art, reading progress tracking, and intelligent search.

**v2.6.0** · [Download](https://github.com/ribaudequin/epub-library-manager/releases/tag/v2.6.0) · Linux (AppImage) · Windows (Installer + Portable) · macOS (Apple silicon)

---

## Features

- **📚 Recursive EPUB Scanner** — Index entire folder trees instantly with localStorage cache (scans that took 75s now run in <1s after first run)
- **🏷️ Metadata Extraction** — Title, author, series state (Ongoing/Completed/Cancelled/Hiatus), and cover art pulled from inside each EPUB
- **🖼️ Series Grid** — Browse series as cards (100×140px covers) with dominant-tint coloring, reading progress bars, and skeleton shimmer loading
- **📖 Volume Detail View** — Per-series view with all volumes, states (read / unread / pending), and bulk status actions
- **📖 Chapter Excerpt** — The series detail view previews the opening of volume 01's first chapter, read on demand from inside the EPUB (80–1500 chars, table-of-contents safe)
- **🔍 CTRL+K Search** — Searches series names, every author and every volume title, ignoring accents (`irma` finds `Irmã`). The result count updates as you type and a card matched by a volume says which one
- **⬆️ Smart Sorting** — Sort by A→Z, Z→A, reading progress, or last-updated date (persisted in localStorage)
- **⭐ Favorites** — Mark series as favorites from the detail view, filter the grid to just favorites, and spot them at a glance by a gold star on the cover
- **🌍 Multi-language (i18n)** — Portuguese (PT-PT), English (EN-GB), Japanese (JA-JP), French (FR-FR) with automatic OS detection or a manual choice in Settings, self-hosted fonts (Noto Sans JP for CJK), and full RTL-ready architecture
- **🎨 Eight Colour Themes** — Bandua Dark and Light plus six extras (New Life, Digital Blade and Iron Hunt dark; Frontline Eighty, Apothecary Diaries and Snow Angel light), picked in Settings; the choice persists and the window is born in the right colour. Every palette is WCAG AA checked by `npm run test:contrast`
- **⚙️ Settings Panel** — One place for the theme, the interface language and the About screen, with room for future options
- **📊 Statistics Dashboard** — Modal with library overview: total series/volumes, read count, progress %, state breakdown chart, largest series, 30-day activity timeline (pure CSS/SVG) and a library health report
- **♿ Accessibility First** — Focus-visible outlines, `prefers-reduced-motion`, ARIA live regions, keyboard navigation, WCAG-compliant tooltips and contrast ratios
- **💾 Persistent State** — Reading progress and series state saved in `userData/biblioteca.json`, written atomically with one `.bak`. A damaged file is set aside, recovered from the copy and reported, never overwritten
- **💼 Export & Import** — Take your reading data to another machine: a JSON file with the read status, the series state and the favourites, importable into any library with the same folder names. The import merges and never erases what the file does not name
- **🔄 Automatic Backup** — Cover images cached and backed up automatically

---

## Screenshots

| Series Grid | Volume Detail |
|---|---|
| [![Series Grid](docs/assets/grid-view_low.jpg)](docs/assets/grid-view.png) | [![Volume Detail](docs/assets/detail-view_low.jpg)](docs/assets/detail-view.png) |

Click a screenshot for the full-resolution version.

---

## Quick Start

### Prerequisites

- **Operating System**: Linux (AppImage or `.deb`), Windows (NSIS installer / portable) or macOS (Apple silicon)
- **Node.js**: 18+ (for building from source)
- **npm**: 9+

### Install & Run

#### Linux (AppImage)

Download `EPUBShelf-2.6.0.AppImage` from [GitHub Releases](https://github.com/ribaudequin/epub-library-manager/releases/tag/v2.6.0), then:

```bash
chmod +x EPUBShelf-2.6.0.AppImage
./EPUBShelf-2.6.0.AppImage
```

A Debian package is published alongside it: `epub-shelf_2.6.0_amd64.deb`.

#### Linux (Flatpak — build from source)

**EPUBShelf is not on Flathub.** The manifest builds and runs locally, but there is no published Flathub listing, so there is nothing to `flatpak install` from a remote.

To build it yourself:

```bash
git clone https://github.com/ribaudequin/epub-library-manager.git
cd epub-library-manager
flatpak-builder --user --install --force-clean build-dir io.github.ribaudequin.epub-library-manager.yml
flatpak run io.github.ribaudequin.epub-library-manager
```

See [`docs/deployment/FLATHUB-INSTALL.md`](docs/deployment/FLATHUB-INSTALL.md) for permissions and troubleshooting.

#### Windows

**Option A: Installer (recommended)**
Download `EPUBShelf-Setup-2.6.0.exe` from [GitHub Releases](https://github.com/ribaudequin/epub-library-manager/releases/tag/v2.6.0), double-click to install.

> **Windows SmartScreen note**: Since this app is unsigned, Windows may show a warning. Click **"More info"** → **"Run anyway"** to proceed. This is normal for unsigned open-source apps.

**Option B: Portable (no installation, no SmartScreen warning)**
Download `EPUBShelf-2.6.0.exe`, double-click to run directly. No installation required.

#### macOS

Download `EPUBShelf-2.6.0-arm64.dmg` from [GitHub Releases](https://github.com/ribaudequin/epub-library-manager/releases/tag/v2.6.0), open it and drag the app to Applications.

The published build is **Apple silicon (arm64)**. There is no Intel `.dmg`.

> **Gatekeeper note**: The build is unsigned, so macOS may refuse the first launch. Right-click the app and choose **Open**, then confirm — after that it launches normally.

### Build AppImage

```bash
npm run dist
```

The built AppImage appears in `dist/EPUBShelf-2.6.0.AppImage`.

### Build for Windows

```bash
npm run dist:win              # NSIS installer
npm run dist:win:portable     # Portable .exe (no SmartScreen)
```

### Build All Platforms

```bash
npm run dist:all              # AppImage + NSIS + portable
npm run dist:flatpak          # Flatpak dir build
```

### What's new in v2.6.0

- **🎨 Six new colour themes** — Settings → Appearance now lists eight themes: Dark, Light and six new ones — New Life, Digital Blade and Iron Hunt (dark), Frontline Eighty, Apothecary Diaries and Snow Angel (light). Names are pseudonyms and are translated in all four locales; the select is generated from one theme table and retranslates on a language change.
- **♿ Contrast measured, not guessed** — new `npm run test:contrast` measures every text token on the page, card and hovered card, badge text on its tint, state fills, button labels, the notice border, the cover trough, the favourite star on its cover scrim, and checks ≥ 30° OKLCH hue separation between meaning colours and the accent. All eight themes pass, and the check runs in `check:ci` and in the release workflow.
- **🔍 Bandua values tuned for AA** — only the Bandua Studio logo and the colours of the logo mark are fixed; the Dark and Light palettes were adjusted where contrast required it, and the six new palettes were measured against the same rules.
- **⭐ Favourite button readable on light cards** — the gold `--fav` on white was about 1.6:1; new `--fav-button` uses a dark gold on light themes while the cover star keeps the gold over its scrim.
- **🔧 Internal** — Version 2.6.0; 6 new keys × 4 locales (131 each); `test:contrast` added to both CI lists; the palette, states, favorites and preview Playwright scripts cover all eight themes and the EN/JA locale tests assert all eight option labels; the preview scroll check now really scrolls the page.

### What's new in v2.5.0

- **💼 Your reading data leaves the machine with you** — Settings has a new **Data** section with **Export reading data** and **Import reading data**. The export is a JSON file of what you actually changed: read status per volume, series state and favourites. Nothing else, and no EPUB files.
- **🧭 It works on another computer** — The file is keyed by the series folder name and the volume file name, not by the internal ids, because those are hashes of the absolute path. `/home/marcelo/Livros` and `/home/ana/Livros` import into each other.
- **🔀 Import merges, never replaces** — What the file names is written; everything else in the library is left alone. A series the file mentions but the folder does not have is counted and reported, never created as a card with no path. The previous `biblioteca.json` is copied to `biblioteca.before-import-<date>.json` first, and the newest five of those are kept.
- **✅ The result is visible at once** — The grid and the open detail view change without a rescan, the scan cache is updated with the new statuses, and the panel reports the counts: what was written, what was not found here, and where the backup went.
- **🛡️ No silent writes** — Export refuses while the recovery notice is up or before a library folder is chosen; both buttons refuse while the reading state is locked, and a file that is not an EPUBShelf export changes nothing.
- **🐛 Fixed** — Messages no longer depend on plural agreement (`Séries: 1. Volumes: 1.`); the buttons keep a readable colour in the light theme, where a global rule paints every button white.
- **🔧 Internal** — Version 2.5.0; 125 translation keys in each of the four locales; `npm run check:ci` covers lint, syntax, modules, excerpt, state, integrity, search, transfer and i18n, and the `quality` job runs the same list.

### What's new in v2.4.0

- **🛡️ Your reading progress survives a damaged file** — `biblioteca.json` is written atomically (temp file, then rename) and keeps one `.bak`. A file that cannot be read is set aside as `biblioteca.corrupt-<date>.json`, the state is recovered from the copy and put back in the main file, so nothing is quarantined twice. A bar above the grid says what happened, once per session.
- **🔍 Search that finds the book, not just the folder** — Series names, **every** author (not only the first) and every volume title are searched, and accents stop mattering: `irma` finds `Irmã`, `Irmã` finds `irma`. A card matched by a volume shows which one (`↳ Dune Messiah`). The index is built once per library, not on every keystroke.
- **🩺 Library health** — The Statistics modal ends with a report: the volumes that do not open (named, `Series/file.epub`) and how many volumes have no cover. It reports only; it never deletes.
- **✍️ Every author, not just the first** — A series with a different author per volume shows the first plus `+N` on the card and the full list in the detail header.
- **🧪 CI that actually fails** — Every `|| true` is gone, a syntax pass replaces the fake typecheck, the excerpt, state, integrity and search tests run in the `quality` job, and the Playwright job is manual so it cannot pass by default. A red check was proven with a real error before being reverted.
- **🐛 Fixed** — A rescan with a warm cover cache lost every title and author (they now live in a small sidecar next to the cover); the recovery bar could come back after a rescan and never appeared on a cached start; the light-theme border of that bar was under 3:1 and is now 5.4:1.
- **🔧 Internal** — Version 2.4.0; 115 translation keys in each of the four locales; `npm run check:ci` covers lint, syntax, modules, excerpt, state, integrity, search and i18n.

### What's new in v2.3.0

- **⚙️ Settings panel** — The header now has one ⚙️ button instead of a theme toggle and an About heart. It opens a panel with three sections: Appearance (theme), Language and About. It is built to take new options without a redesign.
- **🌍 Manual language choice** — Automatic (follows the OS) or one of the four languages, each listed by its native name. The change applies immediately, the choice survives a restart, and a `--lang=` launch still overrides it so the locale tests keep testing the flag.
- **🖱️ Toolbar order** — Search, count, sort, the main action and then the utilities at the right edge, with settings outermost. Tab order follows the screen order: search → sort → action → statistics → settings.
- **🐛 Version shown correctly in every launch mode** — The About modal and the settings About row now report the app version, not Electron's, when the app is started as `electron src/main.js`.
- **🧪 Test scripts updated** — The palette, states and en/ja locale scripts no longer click the removed header buttons, so the screenshot suite covers both themes again.
- **🔧 Internal** — 13 new translation keys in all four locales (107 each), `theme_toggle_light` / `theme_toggle_dark` removed, `about_title` cleaned to `Sobre` / `About`; `npm test`, `lint`, `i18n:validate` and the Playwright suites pass.

### What's new in v2.2.5

- **🪟 Windows duplicate assets — actually fixed** — The duplicated pairs in v2.2.4 (`EPUBShelf-2.2.4.exe` / `EPUBShelf.2.2.4.exe`, `EPUBShelf-Setup-2.2.4.exe` / `EPUBShelf.Setup-2.2.4.exe`) had **identical SHA256**: two publishers were racing. `electron-builder` was auto-publishing from the build jobs (because `GH_TOKEN` is set and the tag matches) and rewriting spaces as hyphens, while `softprops/action-gh-release` uploaded the same files and GitHub stored them with dots. CI now builds with `--publish never` so the release job is the only publisher.
- **🏷️ Deterministic artifact names** — Per-target `artifactName` in `package.json`: `EPUBShelf-Setup-<version>.exe` (NSIS) and `EPUBShelf-<version>.exe` (portable). No spaces, so no publisher can rename them. `${target}` is not a valid electron-builder macro, which is why the earlier attempts never worked.
- **📦 Leaner CI artifacts** — `upload-artifact` now uploads only the files that are actually released (`.AppImage`, `.deb`, `.dmg`, `.exe`, `.blockmap`, `latest*.yml`) instead of the whole `dist/`, which carried 75–78 files including the `win-unpacked/` and `linux-unpacked/` trees.
- **⬆️ GitHub Actions bumped** — `checkout@v7`, `setup-node@v7`, `upload-artifact@v7`, `download-artifact@v8`, `action-gh-release@v3` (all on the Node 24 runtime, ending the Node 20 deprecation warnings).
- **🔧 Internal** — Version bump to 2.2.5; About modal fallback updated; `npm test`, `lint` and `i18n:validate` pass. Verified with a real local Windows build (wine): exactly two distinct `.exe` names plus the NSIS `.blockmap`, no twins.

### What's new in v2.2.4

- **🇫🇷 French (FR-FR) locale added** — 96 translation keys in `translations.js`, based on community PR #1. Falls back `fr → en → pt`. Full key parity with PT/EN/JA.
- **🖼️ Volume Cover Preview Fix** — Fixed race condition where preview positioned before image loaded, causing incorrect placement on first hover. Now waits for `img.onload` before positioning.
- **🧹 Build Artifacts Cleanup** — `dist/` cleaned from ~2 GB of old builds (v1.0–v2.2.1) keeping only latest release; `build/base.png` (unreferenced) already removed.
- **📚 Memory Documentation in English** — Translated Portuguese sections in `MEMORY.md` and `MEMORY-ARCHIVE.md` to English per project documentation standard.
- **🔧 Internal** — Version bump to 2.2.4; fallback version in About modal updated; all tests passing (22 preview, 15 excerpt, 9 favorites, 5 cache).

### What's new in v2.2.2

- **🌍 Japanese (JA-JP) support** — Full i18n architecture complete: `SUPPORTED_LOCALES` registry, self-hosted Noto Sans JP subset (~1.3 MB/weight), Space Grotesk + JetBrains Mono self-hosted, Google Fonts CDN removed. Auto-detects OS locale, falls back `ja → en → pt`. Verified with Playwright visual tests (html lang, ARIA labels, CJK font rendering).
- **📝 Translation keys expanded** — 96 keys across 3 locales (PT-PT, EN-GB, JA-JP). All hardcoded strings moved to `translations.js`: dialog titles, excerpt loading states, favorite button stars, modal ARIA labels, About modal content.
- **🧪 i18n validation suite** — `npm run i18n:validate` checks key parity, placeholder syntax, empty values, machine-translation heuristic, registry sync. `npm run test:en-locale` / `npm run test:jp-locale` Playwright visual tests.
- **✕ Modal close buttons fixed** — Statistics and About modals now show close `✕` button (were empty).
- **🖼️ Header icons restored** — Statistics (📊) and About (❤️) buttons show emoji icons again.

### What's new in v2.2.1

- **⭐ Favorites** — Mark a series as a favorite from the detail view and filter the grid down to just favorites from the sort dropdown. The gold star sits on the cover's top-right corner, independent of title length, and is announced as "Favorite" rather than "black star"
- **🖼️ Volume Cover Preview** — Hovering or tabbing to a volume thumbnail floats the full-size cover above the list, so a 42×63 px thumbnail never has to stand in for the real artwork. Keeps each cover's own proportions, flips to the left near the right edge, and dismisses on `Esc`
- **🎨 Bandua Studio Branding** — Loading screen carries the Pixel Arc and a "Built by Bandua Studio" line; the About modal was rebuilt with the studio identity, X and LinkedIn profiles, Ko-fi and Patreon calls to action with copy-to-clipboard buttons, explorer links for the ETH and SOL addresses, and the MIT licence
- **🌍 Multi-language (PT/EN/JA)** — Automatic system language detection via `app.getLocale()`. Translation engine inline in `translations.js` (no `fetch()` failures on `file://`). Portuguese (PT-PT), English (EN-GB), Japanese (JA-JP) with Noto Sans JP self-hosted subset for CJK.
- **🔄 Auto-refresh** — File watcher (`fs.watch` + 2s debounce) automatically rescans when you add/remove/edit EPUBs
- **📅 Localized Dates** — Relative dates adapt to locale (e.g., "21 months ago" / "há 21 meses")
- **🌓 Light Theme** — Toggle with persistent localStorage. Anti-flash script in `<head>`. Ghost-style toolbar buttons
- **📊 Statistics Dashboard** — 4 summary cards + state breakdown (CSS bars) + largest series + 30-day activity (SVG). All computed client-side
- **♿ WCAG AA** — All buttons pass 4.5:1 contrast. Modal with focus management and Escape to close

---

## Tech Stack

| Layer | Technology |
|---|---|
| **Runtime** | Electron 31 (Node.js + Chromium) |
| **Renderer** | Vanilla JavaScript |
| **UI** | HTML5, CSS Grid/Flex, CSS Custom Properties (themes) |
| **EPUB Parsing** | `adm-zip` (ZIP extraction), `@xmldom/xmldom` (XML metadata) |
| **Testing** | Playwright (Electron), Node test scripts |
| **Packaging** | electron-builder (AppImage, deb, NSIS, Portable, dmg) |
| **Flatpak** | Flatpak manifest — builds locally; not published on Flathub |

---

## Project Structure

```
biblioteca/
├── src/
│   ├── main.js          # Electron main: IPC, scanLibrary, filesystem
│   ├── preload.js       # Context bridge between main and renderer
│   ├── library.js       # EPUB scan logic, metadata extraction, cache
│   ├── renderer/
│   │   ├── index.html   # App shell
│   │   ├── renderer.js  # UI state, rendering, event handlers
│   │   └── styles.css   # Themes, grid layout, animations
├── test/
│   ├── validate-modules.js   # Module export validation
│   ├── lint.js                # Forbidden-module check
│   ├── test-cache.js          # Cache scan tests
│   ├── test-volume.js         # Volume metadata tests
│   ├── test-volume-preview.js # Hover preview (Playwright)
│   ├── test-excerpt.js        # Chapter excerpt extraction
│   ├── check-contrast.js       # WCAG contrast + hue separation, all eight themes
│   ├── screenshot-favorites.js # Favorite star position + all eight themes (Playwright)
│   ├── screenshot-palette.js  # Grid / detail / statistics, all eight themes
│   ├── screenshot-states.js   # Series state badges side by side, all eight themes
│   └── generate-test-library.js
├── build/
│   └── icon.png          # App icon (256×256)
├── dist/                 # Built AppImages (gitignored artifacts)
├── docs/                 # Documentation assets (screenshots)
└── package.json
```

### Architecture Overview

- **`main.js`** — Electron main process: handles IPC, orchestrates library scans, manages filesystem operations
- **`renderer.js`** — Browser window UI: series grid, search, sorting, theme toggling, progress rendering
- **`preload.js`** — Secure context bridge exposing `window.api` for main↔renderer communication
- **`library.js`** — Pure library logic: EPUB ZIP parsing, XML metadata extraction, cache management (no Electron imports)

---

## Usage Guide

### Managing Your Library

1. **Point to your EPUB folder** — The app scans recursively for `.epub` files
2. **Series auto-detection** — Volumes are grouped automatically based on naming patterns
3. **Mark reading status** — Toggle individual volumes or use bulk actions in the series detail view
4. **Search & filter** — Press `Ctrl+K` and type to fuzzy-match titles or authors
5. **Sort** — Use the sort dropdown to reorder by name, progress, or last-updated date
6. **Favorites** — Open a series and press the ★ button to mark it; the grid then shows a gold star on its cover, and the dropdown's "Favorites" entry narrows the shelf down to them

### Keyboard Shortcuts

| Shortcut | Action |
|---|---|
| `Ctrl+K` | Focus search |
| `Esc` | Clear search |
| `Enter` / `Space` | Activate series card |

---

## Contributing

Contributions are welcome! Please follow these guidelines:

1. **Fork & clone** the repository
2. Create a feature branch: `git checkout -b feat/your-feature`
3. Make your changes and **run tests**: `npm test`
4. Commit with a clear message following [Conventional Commits](https://www.conventionalcommits.org/)
5. Push and open a Pull Request

### Development Workflow

```bash
npm install          # Install dependencies
npm start            # Launch app in development mode
npm test             # Run test suite (validate-modules.js)
npm run lint         # Forbidden-module check worth adding to any change
npm run test:contrast   # WCAG contrast + hue separation, all eight themes
npm run test:favorites  # Favorite star checks + screenshots, all eight themes
npm run test:excerpt    # Chapter excerpt extraction (synthetic + real volume 01s)
npm run dist         # Build AppImage for Linux
npm run dist:win     # Build NSIS installer for Windows
npm run dist:all     # Build all platforms
```

> **Note**: Windows builds are cross-compiled from Linux using Wine. No code changes needed for cross-platform support.

---

## License

[MIT](./LICENSE) — see the [LICENSE](LICENSE) file for details.

---

## Support

EPUBShelf is free and open source. If it's useful to you, you can support the work:

<p>
  <a href="https://ko-fi.com/A0383T5"><img src="https://img.shields.io/badge/Ko--fi-Buy%20me%20a%20coffee-ff5f5f?style=flat&logo=ko-fi&logoColor=white" alt="Ko-fi"></a>
  <a href="https://www.patreon.com/banduastudio"><img src="https://img.shields.io/badge/Patreon-Support-f96854?style=flat&logo=patreon&logoColor=white" alt="Patreon"></a>
</p>

**Cryptocurrency** — the ETH address accepts any EVM-compatible chain:

| Coin | Address | Explorer |
|---|---|---|
| ETH | `0x466f0c3ee495a3dc851fafa5c4720ab2fdcd4af4` | [Etherscan](https://etherscan.io/address/0x466f0c3ee495a3dc851fafa5c4720ab2fdcd4af4) |
| SOL | `Hnw5z47sk1hS6FsnCLfgX8pZhDryQVnZpzWJjSSRV5Nf` | [Solscan](https://solscan.io/account/Hnw5z47sk1hS6FsnCLfgX8pZhDryQVnZpzWJjSSRV5Nf) |

These addresses are also available in the app's **About** modal (click the ❤️ icon in the header).

## Elsewhere

<p>
  <a href="https://github.com/ribaudequin">GitHub</a> ·
  <a href="https://x.com/banduastudio">X</a> ·
  <a href="https://www.linkedin.com/in/bandua-marcelo-salvador">LinkedIn</a> ·
  <a href="https://ko-fi.com/A0383T5">Ko-fi</a> ·
  <a href="https://www.patreon.com/banduastudio">Patreon</a>
</p>
