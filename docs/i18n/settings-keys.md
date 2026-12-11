# Translation sheet — settings panel (v2.3.0)

Strings added by the settings modal (branch `settings-modal`). **Complete:** the Japanese and
French columns were filled by the translator and returned on 2026-12-11.

This sheet complements `ja_TRANSLATIONS_TEMPLATE.md` (the 96 keys that already exist); it covers
only the keys this feature adds or removes.

- New keys: **13**
- Locales after this change: 4 (PT, EN, JA, FR), **107 keys each**: 96 + 13 new − 2 removed
- File to update: `src/renderer/translations.js`
- Validation: `npm run i18n:validate` (key parity, placeholders, empty values, machine-translation heuristic)

## New keys

| Key | Portuguese | English | Japanese | French |
|---|---|---|---|---|
| `btn_settings` | Definições | Settings | 設定 | Paramètres |
| `settings_title` | Definições | Settings | 設定 | Paramètres |
| `settings_close_aria` | Fechar | Close | 閉じる | Fermer |
| `settings_appearance_title` | Aparência | Appearance | 外観 | Apparence |
| `settings_theme_label` | Tema | Theme | テーマ | Thème |
| `settings_theme_dark` | Escuro | Dark | ダーク | Sombre |
| `settings_theme_light` | Claro | Light | ライト | Clair |
| `settings_language_title` | Idioma | Language | 言語 | Langue |
| `settings_language_label` | Idioma da interface | Interface language | 表示言語 | Langue de l'interface |
| `settings_language_auto` | Automático (sistema) | Automatic (system) | 自動（システム） | Automatique (système) |
| `settings_about_title` | Sobre | About | このアプリについて | À propos |
| `settings_about_open` | Sobre o EPUBShelf | About EPUBShelf | EPUBShelf について | À propos d'EPUBShelf |
| `settings_saved_note` | As alterações são guardadas automaticamente. | Changes are saved automatically. | 変更は自動的に保存されます。 | Les modifications sont enregistrées automatiquement. |

## Notes for the translator

1. **Keep `EPUBShelf` unchanged** in `settings_about_open`. Japanese changes the word order:
   `EPUBShelf について`.
2. **`Settings` is the name of the options window**, not the verb "to set". Use the noun your OS
   uses for its own settings panel.
3. **`Dark` and `Light` name a theme**, not the colour of an object.
4. **`btn_settings` is used twice** — `aria-label` and `title` of the ⚙️ button. One string covers
   both; do not supply two.
5. These strings have **no `{placeholder}`**.
6. **Apostrophes:** French uses the straight `'` here, like the rest of `translations.js`
   (`Si l'un d'eux`), not the typographic `’`.
7. **Space limits:** the language select is 200 px wide and the panel 560 px.
   `settings_language_auto` is the longest and is the one most likely to be clipped.
8. The language picker list does **not** need translation: each locale is shown by its native name
   (`Português`, `English`, `日本語`, `Français`) taken from `SUPPORTED_LOCALES.nativeName`.

## Keys to remove (no translation needed)

They belonged to the header theme button, which the settings select replaced in phase 3:

| Key | Reason |
|---|---|
| `theme_toggle_light` | Header toggle removed |
| `theme_toggle_dark` | Header toggle removed |

## Existing key to fix (already translated)

| Key | Problem | Fix |
|---|---|---|
| `about_title` | PT and EN both read `About / Sobre` — a leftover from the bilingual era | PT `Sobre`, EN `About` (JA and FR are correct) |

## Context of the screen

The panel has three sections:

1. **Appearance** — a theme select with Dark / Light.
2. **Language** — a select with Automatic plus the four locales, and the "saved automatically" note.
3. **About** — a row that opens the existing About modal, which shows `EPUBShelf · v2.3.0`.

The About modal keeps its own strings. This sheet covers only the settings panel.
