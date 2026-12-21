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

## v2.5.0 — Data section (10 keys, 125 each)

Added by the export/import feature. Same rules as above: keep `EPUBShelf` unchanged, straight
apostrophes in French, and the listed `{placeholders}` exactly as written.

| Key | Portuguese | English | Japanese | French |
|---|---|---|---|---|
| `settings_data_title` | Dados | Data | データ | Données |
| `settings_data_note` | Inclui o estado de leitura, o estado das séries e os favoritos. Não inclui os ficheiros EPUB. | Covers read status, series state and favourites. It does not include the EPUB files. | 読書状態・シリーズの状態・お気に入りを保存します。EPUB ファイルは含みません。 | Contient les états de lecture, l'état des séries et les favoris. Les fichiers EPUB ne sont pas inclus. |
| `settings_export` | Exportar dados de leitura | Export reading data | 読書データをエクスポート | Exporter les données de lecture |
| `settings_import` | Importar dados de leitura | Import reading data | 読書データをインポート | Importer les données de lecture |
| `settings_export_done` | Guardado em {path} | Saved to {path} | {path} に保存しました | Enregistré dans {path} |
| `settings_export_error` | Não foi possível escrever o ficheiro. | The file could not be written. | ファイルを書き込めませんでした。 | Le fichier n'a pas pu être écrit. |
| `settings_import_done` | Importação concluída. Séries: {series}. Volumes: {volumes}. | Import finished. Series: {series}. Volumes: {volumes}. | インポートが完了しました。シリーズ: {series}、巻: {volumes}。 | Importation terminée. Séries : {series}. Volumes : {volumes}. |
| `settings_import_partial` | Não encontradas nesta biblioteca: {missing}. | Not found in this library: {missing}. | このライブラリに見つかりません: {missing}。 | Introuvables dans cette bibliothèque : {missing}. |
| `settings_import_error` | A importação falhou. O ficheiro não é válido ou os dados não puderam ser lidos. | The import failed. The file is not valid, or the data could not be read. | インポートに失敗しました。ファイルが無効か、データを読み込めませんでした。 | L'importation a échoué. Le fichier n'est pas valide, ou les données n'ont pas pu être lues. |
| `settings_import_backup` | Os dados anteriores foram guardados como {name}. | The previous data was saved as {name}. | 以前のデータは {name} として保存しました。 | Les données précédentes ont été enregistrées sous {name}. |

Note on the counts: `settings_import_done` and `settings_import_partial` were written as labels
(`Séries: 1`) on purpose. A sentence would need plural forms in every locale, and this project has no
plural support.

## v2.6.0 — Colour themes (6 keys, 131 each)

Added by the theme feature. Pseudonyms only: none of these is the official title of the
inspiration work. No placeholders. The theme select options are generated from
`src/renderer/themes.js` in `renderer.js`; the two placeholder options in `index.html`
(`#opt-theme-dark`, `#opt-theme-light`) were removed.

| Key | Portuguese | English | Japanese | French |
|---|---|---|---|---|
| `settings_theme_forest` | Vida Recomeçada | New Life | 新たな人生 | Vie Nouvelle |
| `settings_theme_steel` | Espada Digital | Digital Blade | デジタルブレード | Lame Numérique |
| `settings_theme_iron` | Caçador de Ferro | Iron Hunt | 鉄の狩人 | Chasse de Fer |
| `settings_theme_frontline` | Linha da Frente | Frontline Eighty | 最前線の八六 | Ligne de Front |
| `settings_theme_jade` | Diário da Boticária | Apothecary Diaries | 薬師の日記 | Journal de l'Apothicaire |
| `settings_theme_snow` | Anjo da Neve | Snow Angel | 雪の天使 | Ange de Neige |

## Context of the screen

The panel has four sections:

1. **Appearance** — a theme select with eight themes: Dark, Light and the six v2.6.0 themes.
2. **Language** — a select with Automatic plus the four locales, and the "saved automatically" note.
3. **Data** (v2.5.0) — the note, two buttons and the result line.
4. **About** — a row that opens the existing About modal, which shows `EPUBShelf · v2.6.0`.

The About modal keeps its own strings. This sheet covers only the settings panel.
