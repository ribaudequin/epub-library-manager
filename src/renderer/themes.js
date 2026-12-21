/**
 * Theme table — the single source of truth for theme ids, their mode and their
 * window background. Loaded in index.html before the anti-flash inline script,
 * and requireable from Node (tests, main.js) through module.exports.
 *
 * `bg` must match --bg in styles.css for the same theme; main.js uses it to
 * paint the window before the renderer runs.
 */
(function (root) {
  const THEMES = [
    { id: 'dark', mode: 'dark', labelKey: 'settings_theme_dark', bg: '#0F2A2E' },
    { id: 'forest', mode: 'dark', labelKey: 'settings_theme_forest', bg: '#0F1E16' },
    { id: 'steel', mode: 'dark', labelKey: 'settings_theme_steel', bg: '#0F1A24' },
    { id: 'iron', mode: 'dark', labelKey: 'settings_theme_iron', bg: '#1E1F22' },
    { id: 'light', mode: 'light', labelKey: 'settings_theme_light', bg: '#F2F5EE' },
    { id: 'frontline', mode: 'light', labelKey: 'settings_theme_frontline', bg: '#E8EAEC' },
    { id: 'jade', mode: 'light', labelKey: 'settings_theme_jade', bg: '#F4F0E3' },
    { id: 'snow', mode: 'light', labelKey: 'settings_theme_snow', bg: '#F6F9FC' },
  ];

  const DEFAULT_THEME = 'dark';
  const BY_ID = Object.fromEntries(THEMES.map((t) => [t.id, t]));

  function isKnownTheme(id) {
    return Object.prototype.hasOwnProperty.call(BY_ID, id);
  }

  function normalizeTheme(id) {
    return isKnownTheme(id) ? id : DEFAULT_THEME;
  }

  // Unknown ids fall back to dark, the default mode.
  function themeMode(id) {
    return BY_ID[normalizeTheme(id)].mode;
  }

  function themeBg(id) {
    return BY_ID[normalizeTheme(id)].bg;
  }

  // Owner of data-theme and data-mode: both attributes are always written
  // together, and the theme-color meta follows the same theme. `doc` defaults
  // to the window document; in Node without a document it only normalizes.
  function setThemeAttrs(id, doc) {
    const known = normalizeTheme(id);
    const target = doc || (typeof document !== 'undefined' ? document : null);
    if (!target) return known;
    const el = target.documentElement;
    el.setAttribute('data-theme', known);
    el.setAttribute('data-mode', themeMode(known));
    const meta = target.querySelector
      ? target.querySelector('meta[name="theme-color"]')
      : null;
    if (meta) meta.setAttribute('content', themeBg(known));
    return known;
  }

  const api = {
    THEMES,
    DEFAULT_THEME,
    isKnownTheme,
    normalizeTheme,
    themeMode,
    themeBg,
    setThemeAttrs,
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else if (root) root.Themes = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
