const STATUS_LABEL = {};

const SERIE_STATE_LABEL = {};

const SERIE_STATE_COLOR = {
  ongoing: '#28a745',
  completed: '#0d6efd',
  cancelled: '#dc3545',
  hiatus: '#fd7e10',
};

const SERIE_STATE_TOOLTIP = {};

const DEBOUNCE_MS = 300;
let searchDebounceId = null;

function formatRelativeDate(mtime) {
  if (!mtime) return null;
  const now = Date.now();
  const diffMs = now - mtime;
  const diffDays = Math.floor(diffMs / 86400000);
  const diffMonths = Math.floor(diffDays / 30);
  const diffYears = Math.floor(diffDays / 365);

  const currentLang = window.i18n ? window.i18n.getLocale() : 'pt';
  const localeTag = window.i18n.SUPPORTED_LOCALES[currentLang]?.dateTag || 'en-GB';

  const date = new Date(mtime);
  const dateStr = date.toLocaleDateString(localeTag, {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });

  const t = (key, vars) => window.i18n ? window.i18n.t(key, vars) : key;

  let ago = '';
  if (diffDays < 1) {
    ago = t('date_today');
  } else if (diffDays < 7) {
    ago = t('date_ago', { count: diffDays, unit: t(diffDays !== 1 ? 'unit_days' : 'unit_day') });
  } else if (diffDays < 30) {
    const weeks = Math.floor(diffDays / 7);
    ago = t('date_ago', { count: weeks, unit: t(weeks !== 1 ? 'unit_weeks' : 'unit_week') });
  } else if (diffMonths <= 23) {
    ago = t('date_ago', { count: diffMonths, unit: t(diffMonths === 1 ? 'unit_month' : 'unit_months') });
  } else {
    const years = Math.floor(diffMonths / 12);
    ago = t('date_ago', { count: years, unit: t(years !== 1 ? 'unit_years' : 'unit_year') });
  }

  return `${dateStr} (${ago})`;
}

function serieStateBadge(state) {
  const label = SERIE_STATE_LABEL[state] || SERIE_STATE_LABEL.ongoing;
  const tooltip = SERIE_STATE_TOOLTIP[state] || '';
  return `<span class="series-state-badge" data-state="${state}" title="${tooltip}">• ${label}</span>`;
}

function serieStateBadgeDetail(state) {
  const label = SERIE_STATE_LABEL[state] || SERIE_STATE_LABEL.ongoing;
  const color = SERIE_STATE_COLOR[state] || SERIE_STATE_COLOR.ongoing;
  return `<span class="state-badge" style="background:${color}">${label}</span>`;
}

let currentSeries = [];
window.currentSeries = currentSeries;
let cachedCovers = [];  // Cached cover URLs for loading screen collage
let cachedCoversShuffled = []; // Shuffled for random display order

function shuffleArray(array) {
  const shuffled = [...array];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
}
let filteredSeries = [];
let currentRoot = null;
// Result of the last scan, for the integrity block in the statistics modal.
// Memory only: a cached start has no fresh report and must not pretend it has.
let currentProblems = null;
let isWatching = false;
let detailSeriesId = null;
let currentSort = localStorage.getItem('sortKey') || 'name-asc';
let filterText = '';
// Bumped when the cached series shape changes: a v1 entry has no `authors`
// (added in v2.4.0), so a warm cache from an older build would miss them.
const CACHE_VERSION = 2;

const $ = (sel) => document.querySelector(sel);

// Stored language preference: 'auto' follows the OS, anything else is a locale
// code from SUPPORTED_LOCALES. Absent means 'auto'.
const LOCALE_STORAGE_KEY = 'locale';
const LOCALE_AUTO = 'auto';
function getStoredLocale() {
  try {
    return localStorage.getItem(LOCALE_STORAGE_KEY) || LOCALE_AUTO;
  } catch {
    return LOCALE_AUTO;
  }
}

// One place for the choice the picker shows. An unknown stored value falls back
// to 'auto' instead of leaving the select blank.
function getLocalePreference() {
  const stored = getStoredLocale();
  if (stored === LOCALE_AUTO) return LOCALE_AUTO;
  return window.i18n.SUPPORTED_LOCALES[stored] ? stored : LOCALE_AUTO;
}

async function initI18n() {
  let osCode = null;
  let forced = false;
  try {
    const res = await window.api.getLocale();
    osCode = res.code;
    forced = !!res.forced;
  } catch {}

  // A --lang launch wins over the stored choice and does not read it: the flag
  // exists to test locales, so a saved preference must not override it.
  const preference = forced ? LOCALE_AUTO : getLocalePreference();
  const target = preference === LOCALE_AUTO
    ? window.i18n.resolveLocale(osCode || 'pt')
    : window.i18n.resolveLocale(preference);

  window.i18n.setLocale(target || 'pt');
  document.documentElement.lang = window.i18n.getLocale();
  updateUI();
  updateI18nLabels();
  buildLanguageSelect();
  syncLanguageSelect();
}

function buildLanguageSelect() {
  const select = document.getElementById('language-select');
  if (!select) return;
  select.innerHTML = '';
  const auto = document.createElement('option');
  auto.value = LOCALE_AUTO;
  auto.textContent = window.i18n.t('settings_language_auto');
  select.appendChild(auto);
  for (const [code, meta] of Object.entries(window.i18n.SUPPORTED_LOCALES)) {
    const opt = document.createElement('option');
    opt.value = code;
    opt.textContent = meta.nativeName || meta.name || code;
    select.appendChild(opt);
  }
  select.disabled = false;
}

function syncLanguageSelect() {
  const select = document.getElementById('language-select');
  if (!select) return;
  const pref = getLocalePreference();
  const known = [...select.options].some((o) => o.value === pref);
  select.value = known ? pref : LOCALE_AUTO;
}

function setLocaleAndRefresh(locale) {
  window.i18n.setLocale(locale);
  document.documentElement.lang = window.i18n.getLocale();
  updateUI();
  updateI18nLabels();
  buildLanguageSelect();
  syncLanguageSelect();
  syncThemeSelect();
  // The empty state is not rebuilt by renderSeriesGrid(), so without this a
  // language change leaves the old language behind the new UI.
  updateEmptyStateStrings();

  // Text that is not rebuilt by updateUI() lives in the rendered views.
  if (detailSeriesId) {
    openSeries(detailSeriesId);
  } else {
    renderSeriesGrid();
  }
  const statsModal = document.getElementById('stats-modal');
  if (statsModal && !statsModal.classList.contains('hidden')) renderStats();
}

async function applyLanguage(preference) {
  try {
    localStorage.setItem(LOCALE_STORAGE_KEY, preference);
  } catch {}

  let target;
  if (preference === LOCALE_AUTO) {
    let code = null;
    try {
      ({ code } = await window.api.getLocale());
    } catch {}
    target = window.i18n.resolveLocale(code || 'pt');
  } else {
    target = window.i18n.resolveLocale(preference);
  }
  setLocaleAndRefresh(target);
}

function updateUI() {
  const t = (key, vars = {}) => window.i18n ? window.i18n.t(key, vars) : key;
  document.title = t('app_title');
  const btnSelect = $('#btn-select');
  const btnScan = $('#btn-scan');
  const btnBack = $('#btn-back');
  if (btnSelect) btnSelect.textContent = t('btn_select_folder');
  if (btnScan) btnScan.textContent = t('btn_refresh');
  if (btnBack) btnBack.textContent = t('btn_back');
  const searchInput = $('#search-input');
  const searchClear = $('#search-clear');
  if (searchInput) searchInput.placeholder = t('search_placeholder');
  if (searchInput) searchInput.setAttribute('aria-label', t('search_aria'));
  if (searchClear) searchClear.setAttribute('aria-label', t('search_clear_aria'));
  const sortSelect = $('#sort-select');
  if (sortSelect) {
    if (sortSelect.options[0]) sortSelect.options[0].textContent = t('sort_name_asc');
    if (sortSelect.options[1]) sortSelect.options[1].textContent = t('sort_name_desc');
    if (sortSelect.options[2]) sortSelect.options[2].textContent = t('sort_progress');
    if (sortSelect.options[3]) sortSelect.options[3].textContent = t('sort_mtime');
    if (sortSelect.options[4]) sortSelect.options[4].textContent = t('filter_favorites');
  }
  if ($('#search-label')) $('#search-label').textContent = t('search_label');
  if ($('#sort-label')) $('#sort-label').textContent = t('sort_label');

  // Header buttons
  const statsBtn = $('#btn-stats');
  if (statsBtn) {
    statsBtn.textContent = '📊';
    statsBtn.setAttribute('aria-label', t('btn_stats_aria'));
    statsBtn.setAttribute('title', t('btn_stats_title'));
  }
  const aboutBtn = $('#btn-about');
  if (aboutBtn) {
    aboutBtn.textContent = '❤️';
    aboutBtn.setAttribute('aria-label', t('btn_about_aria'));
    aboutBtn.setAttribute('title', t('btn_about_title'));
  }

  // Detail view elements
  const excerptEl = $('#detail-excerpt');
  if (excerptEl) excerptEl.setAttribute('aria-label', t('detail_excerpt_aria'));

  // Toggle all status button
  const toggleAllBtn = $('#toggle-all-status');
  if (toggleAllBtn) toggleAllBtn.textContent = t('btn_toggle_all_read');

  // Stats modal
  const statsCloseBtn = $('#btn-stats-close');
  if (statsCloseBtn) {
    statsCloseBtn.textContent = '×';
    statsCloseBtn.setAttribute('aria-label', t('stats_close_aria'));
  }

  // About modal
  const aboutTitleEl = $('#about-title');
  if (aboutTitleEl) aboutTitleEl.textContent = t('about_title');
  const aboutCloseBtn = $('#btn-about-close');
  if (aboutCloseBtn) {
    aboutCloseBtn.textContent = '×';
    aboutCloseBtn.setAttribute('aria-label', t('about_close_aria'));
  }
  const aboutDescEl = $('#about-desc');
  if (aboutDescEl) aboutDescEl.textContent = t('about_desc_pt');
  const aboutLicenseLink = $('#about-license-link');
  if (aboutLicenseLink) aboutLicenseLink.textContent = t('about_license_link');
  const aboutSupportText = $('#about-support-text');
  if (aboutSupportText) aboutSupportText.textContent = t('about_support_text');
  const aboutKofiText = $('#about-kofi-text');
  if (aboutKofiText) aboutKofiText.textContent = t('about_kofi');
  const aboutPatreonText = $('#about-patreon-text');
  if (aboutPatreonText) aboutPatreonText.textContent = t('about_patreon');
  const aboutCryptoTitle = $('#about-crypto-title');
  if (aboutCryptoTitle) aboutCryptoTitle.textContent = t('about_crypto_title');
  const aboutCryptoNote = $('#about-crypto-note');
  if (aboutCryptoNote) aboutCryptoNote.textContent = t('about_crypto_note');
  const copyEthBtn = $('#copy-eth-btn');
  if (copyEthBtn) copyEthBtn.setAttribute('aria-label', t('btn_copy') + ' ETH');
  const copySolBtn = $('#copy-sol-btn');
  if (copySolBtn) copySolBtn.setAttribute('aria-label', t('btn_copy') + ' SOL');
  const aboutGithubText = $('#about-github-text');
  if (aboutGithubText) aboutGithubText.textContent = t('about_github_link');

  // Settings modal
  const settingsLabel = t('btn_settings');
  const settingsBtn = $('#settings-btn');
  if (settingsBtn) {
    settingsBtn.setAttribute('aria-label', settingsLabel);
    settingsBtn.setAttribute('title', settingsLabel);
  }
  const settingsClose = $('#btn-settings-close');
  if (settingsClose) {
    settingsClose.textContent = '×';
    settingsClose.setAttribute('aria-label', t('settings_close_aria'));
  }
  const settingsText = {
    '#settings-title': 'settings_title',
    '#settings-appearance-title': 'settings_appearance_title',
    '#settings-theme-label': 'settings_theme_label',
    '#settings-language-title': 'settings_language_title',
    '#settings-language-label': 'settings_language_label',
    '#settings-about-title': 'settings_about_title',
    '#settings-about-open-text': 'settings_about_open',
    '#settings-saved-note': 'settings_saved_note',
    '#settings-data-title': 'settings_data_title',
    '#settings-data-note': 'settings_data_note',
    '#settings-export': 'settings_export',
    '#settings-import': 'settings_import',
  };
  for (const [sel, key] of Object.entries(settingsText)) {
    const el = $(sel);
    if (el) el.textContent = t(key);
  }
  const themeSelectEl = document.getElementById('theme-select');
  if (themeSelectEl && window.Themes) {
    for (const opt of themeSelectEl.options) {
      const theme = window.Themes.THEMES.find((item) => item.id === opt.value);
      if (theme) opt.textContent = t(theme.labelKey);
    }
  }

  // App title in header
  const appTitleEl = $('#app-title');
  if (appTitleEl) appTitleEl.textContent = t('app_title');
}

function updateI18nLabels() {
  const t = window.i18n.t.bind(window.i18n);
  STATUS_LABEL.lido = t('status_lido');
  STATUS_LABEL.nao_lido = t('status_nao_lido');
  STATUS_LABEL.pendente = t('status_pendente');
  SERIE_STATE_LABEL.ongoing = t('serie_ongoing');
  SERIE_STATE_LABEL.completed = t('serie_completed');
  SERIE_STATE_LABEL.cancelled = t('serie_cancelled');
  SERIE_STATE_LABEL.hiatus = t('serie_hiatus');
  SERIE_STATE_TOOLTIP.ongoing = t('serie_state_ongoing');
  SERIE_STATE_TOOLTIP.completed = t('serie_state_completed');
  SERIE_STATE_TOOLTIP.cancelled = t('serie_state_cancelled');
  SERIE_STATE_TOOLTIP.hiatus = t('serie_state_hiatus');
  const problemClose = $('#state-problem-close');
  if (problemClose) problemClose.setAttribute('aria-label', t('state_problem_dismiss'));
}

// === Theme Management ===
// Options come from Themes.THEMES (single source of truth); updateUI() fills
// their labels so a language change retranslates every option.
function buildThemeSelect() {
  const select = document.getElementById('theme-select');
  if (!select) {
    // renderer.js runs before the settings modal is parsed; build once it is.
    document.addEventListener('DOMContentLoaded', buildThemeSelect, { once: true });
    return;
  }
  if (!window.Themes) return;
  select.innerHTML = '';
  for (const theme of window.Themes.THEMES) {
    const opt = document.createElement('option');
    opt.value = theme.id;
    opt.textContent = window.i18n ? window.i18n.t(theme.labelKey) : theme.id;
    select.appendChild(opt);
  }
  syncThemeSelect();
}

function getPreferredTheme() {
  return localStorage.getItem('theme') || 'dark';
}

// data-theme and data-mode are written together by Themes.setThemeAttrs();
// an unknown stored id falls back to dark.
function applyTheme(theme) {
  const applied = window.Themes.setThemeAttrs(theme);
  localStorage.setItem('theme', applied);
  if (window.api && window.api.setWindowTheme) window.api.setWindowTheme(applied);
  syncThemeSelect();
}

// The select is the only theme control now. It reads the live attribute, not
// its own last value, so the panel always shows what the window shows.
function syncThemeSelect() {
  const select = document.getElementById('theme-select');
  if (!select) return;
  const current = document.documentElement.getAttribute('data-theme') || 'dark';
  const known = [...select.options].some((o) => o.value === current);
  select.value = known ? current : 'dark';
}

// === Statistics Dashboard ===
function computeStats(series) {
  const totalSeries = series.length;
  const totalVolumes = series.reduce((s, x) => s + (x.volumeCount || 0), 0);
  const completedReadings = series.reduce((s, x) => s + (x.readCount || 0), 0);
  const overallProgress = totalVolumes ? Math.round((completedReadings / totalVolumes) * 100) : 0;

  const byState = { ongoing: 0, completed: 0, cancelled: 0, hiatus: 0 };
  series.forEach(s => { byState[s.seriesState || 'ongoing']++; });

  const largest = [...series].sort((a, b) => (b.volumeCount || 0) - (a.volumeCount || 0)).slice(0, 5);

  const now = Date.now();
  const DAY = 86400000;
  const activity = new Array(30).fill(0);
  series.forEach(s => {
    if (s.lastModified) {
      const daysAgo = Math.floor((now - s.lastModified) / DAY);
      if (daysAgo >= 0 && daysAgo < 30) activity[29 - daysAgo]++;
    }
  });

  return { totalSeries, totalVolumes, completedReadings, overallProgress, byState, largest, activity };
}

function renderStats() {
  if (!window.currentSeries || !window.currentSeries.length) return;

  const stats = computeStats(window.currentSeries);
  const t = window.i18n ? window.i18n.t.bind(window.i18n) : (k) => k;

  const titleEl = document.getElementById('stats-title');
  if (titleEl) titleEl.textContent = t('stats_title');

  const summaryEl = document.getElementById('stats-summary');
  if (summaryEl) {
    summaryEl.innerHTML = [
      { value: stats.totalSeries, label: t('stats_total_series') },
      { value: stats.totalVolumes, label: t('stats_total_volumes') },
      { value: stats.completedReadings, label: t('stats_completed_readings') },
      { value: stats.overallProgress + '%', label: t('stats_overall_progress') },
    ].map(c => `<div class="stat-card"><div class="stat-value">${c.value}</div><div class="stat-label">${c.label}</div></div>`).join('');
  }

  const chartsEl = document.getElementById('stats-charts');
  if (chartsEl) {
    chartsEl.innerHTML = renderStateChart(stats.byState, t) + renderLargestChart(stats.largest, t) + renderActivityChart(stats.activity, t);
  }

  renderIntegrity(t);
}

// The last two path segments: a bare file name repeats across series.
function shortPath(filePath) {
  const parts = String(filePath).split(/[\\/]/).filter(Boolean);
  return parts.slice(-2).join('/');
}

// Report only. Nothing here deletes a file: a folder that is merely unmounted
// would lose its reading progress.
function renderIntegrity(t) {
  const el = document.getElementById('stats-integrity');
  if (!el) return;
  const problems = currentProblems;
  if (!problems) {
    el.innerHTML = `<h3>${t('integrity_title')}</h3><p class="integrity-row">${t('integrity_no_data')}</p>`;
    return;
  }

  const rows = [];
  const unreadable = problems.unreadable || [];
  if (unreadable.length > 0) {
    const MAX = 20;
    const shown = unreadable.slice(0, MAX).map((f) => `<li>${escapeHtml(shortPath(f))}</li>`).join('');
    const more = unreadable.length > MAX
      ? `<li>${t('integrity_more', { count: unreadable.length - MAX })}</li>`
      : '';
    rows.push(`<details class="integrity-details"><summary>${t('integrity_unreadable', { count: unreadable.length })}</summary><ul>${shown}${more}</ul></details>`);
  }
  if (problems.missingCover > 0) {
    rows.push(`<p class="integrity-row">${t('integrity_missing_cover', { count: problems.missingCover })}</p>`);
  }
  if (rows.length === 0) rows.push(`<p class="integrity-row">${t('integrity_all_ok')}</p>`);

  el.innerHTML = `<h3>${t('integrity_title')}</h3>${rows.join('')}`;
}

function renderStateChart(byState, t) {
  const max = Math.max(...Object.values(byState), 1);
  const labels = { ongoing: t('state_ongoing'), completed: t('state_completed'), cancelled: t('state_cancelled'), hiatus: t('state_hiatus') };
  const colors = { ongoing: 'var(--green)', completed: 'var(--accent)', cancelled: 'var(--red)', hiatus: 'var(--yellow)' };

  return `<div class="chart-section">
    <h3>${t('chart_state_title')}</h3>
    ${Object.entries(byState).map(([key, val]) => `
      <div class="bar-row">
        <span class="bar-label">${labels[key]}</span>
        <div class="bar-track"><div class="bar-fill" style="width:${(val/max)*100}%;background:${colors[key]}"></div></div>
        <span class="bar-value">${val}</span>
      </div>
    `).join('')}
  </div>`;
}

function renderLargestChart(largest, t) {
  const max = largest.length ? largest[0].volumeCount : 1;
  return `<div class="chart-section">
    <h3>${t('chart_largest_title')}</h3>
    ${largest.map(s => `
      <div class="bar-row">
        <span class="bar-label">${s.name || 'Unknown'}</span>
        <div class="bar-track"><div class="bar-fill" style="width:${((s.volumeCount||0)/max)*100}%;background:var(--accent)"></div></div>
        <span class="bar-value">${s.volumeCount || 0}v</span>
      </div>
    `).join('')}
  </div>`;
}

function renderActivityChart(activity, t) {
  const max = Math.max(...activity, 1);
  return `<div class="chart-section">
    <h3>${t('chart_activity_title')}</h3>
    <svg viewBox="0 0 300 80" class="activity-svg" role="img" aria-label="${t('chart_activity_title')}">
      <title>${t('chart_activity_title')}</title>
      ${activity.map((val, i) => {
        const h = (val / max) * 70;
        return `<rect x="${i * 10}" y="${75 - h}" width="8" height="${Math.max(h, 1)}" rx="2" fill="var(--accent)" opacity="0.8"/>`;
      }).join('')}
    </svg>
  </div>`;
}

function openStats() {
  renderStats();
  const modal = document.getElementById('stats-modal');
  modal.classList.remove('hidden');
  modal.focus();
}

function closeStats() {
  document.getElementById('stats-modal').classList.add('hidden');
}

function openAbout() {
  const modal = document.getElementById('about-modal');
  modal.classList.remove('hidden');
  modal.focus();
}

function closeAbout() {
  document.getElementById('about-modal').classList.add('hidden');
}

function openSettings() {
  const modal = document.getElementById('settings-modal');
  if (!modal) return;
  syncThemeSelect();
  syncLanguageSelect();
  setDataStatus('');
  syncDataButtons();
  modal.classList.remove('hidden');
  modal.focus();
}

function closeSettings() {
  const modal = document.getElementById('settings-modal');
  if (!modal) return;
  modal.classList.add('hidden');
  // The button that opened it takes the focus back, so keyboard users do not
  // land at the top of the document.
  const btn = document.getElementById('settings-btn');
  if (btn) btn.focus();
}

// --- Reading data: export and import ---------------------------------------
let dataBusy = false;

function setDataStatus(text) {
  const el = $('#settings-data-status');
  if (el) el.textContent = text || '';
}

// Export is refused while the recovery notice is up — the state it would write
// may be the empty fallback — and while no library root is loaded. Import stays
// available: the file wins, and the notice already warns about the old data.
function syncDataButtons() {
  const exportBtn = $('#settings-export');
  const importBtn = $('#settings-import');
  const banner = $('#state-problem');
  const bannerShown = !!banner && !banner.classList.contains('hidden');
  if (exportBtn) exportBtn.disabled = dataBusy || !currentRoot || bannerShown;
  if (importBtn) importBtn.disabled = dataBusy;
}

// One place for the busy guard and the result line; each button builds only its
// own message. A task returns the text to show, or null when the user cancels.
async function runTransfer(task, errorKey) {
  if (dataBusy) return;
  dataBusy = true;
  syncDataButtons();
  setDataStatus('');
  try {
    const message = await task();
    if (message) setDataStatus(message);
  } catch {
    setDataStatus(t(errorKey));
  } finally {
    dataBusy = false;
    syncDataButtons();
  }
}

function applyMergedState(merged) {
  if (!merged) return;
  for (const s of currentSeries) {
    const sState = merged[s.id];
    if (!sState) continue;
    if (sState.seriesState) s.seriesState = sState.seriesState;
    if (typeof sState.favorite === 'boolean') s.favorite = sState.favorite;
    for (const v of s.volumes) {
      if (sState[v.id]) v.status = sState[v.id];
    }
    s.readCount = s.volumes.filter((v) => v.status === 'lido').length;
  }
  applySort();
  applyFilter();
  renderSeriesGrid();
  const detail = $('#series-detail');
  if (detail && !detail.classList.contains('hidden') && detailSeriesId) openSeries(detailSeriesId);
  // An import changes no file under the root, so rootMtime is unchanged and
  // scanAndRender would serve the cached copy with the old statuses. Overwrite
  // the entry instead of deleting it: a delete forces a full scan next start.
  if (currentRoot && window.api?.getMtime) {
    window.api.getMtime(currentRoot).then(({ cacheKey, rootMtime }) => {
      if (!cacheKey || !rootMtime) return;
      try {
        localStorage.setItem(cacheKey, JSON.stringify({
          version: CACHE_VERSION,
          rootPath: currentRoot,
          rootMtime,
          lastScan: Date.now(),
          series: currentSeries,
        }));
      } catch {}
    }).catch(() => {});
  }
}

function t(key, vars = {}) {
  if (window.i18n && typeof window.i18n.t === 'function') {
    return window.i18n.t(key, vars);
  }
  return key;
}

function isBulkDone() {
  const s = currentSeries.find((x) => x.id === detailSeriesId);
  if (!s) return false;
  return s.volumes.every((v) => v.status === 'lido');
}

const coverObserver = new IntersectionObserver((entries) => {
  for (const entry of entries) {
    if (!entry.isIntersecting) continue;
    const img = entry.target;
    const src = img.dataset.src;
    if (src) {
      img.src = src;
      img.removeAttribute('data-src');
      img.addEventListener('load', () => applyCoverTint(img));
    }
    coverObserver.unobserve(img);
  }
}, { rootMargin: '200px' });

async function applyCoverTint(img, extraEl) {
  try {
    const dataUrl = await window.api.readCover(decodeURIComponent(img.src.replace(/^file:\/\//, '')));
    if (!dataUrl) return;
    const tintImg = new Image();
    tintImg.onload = () => {
      const w = 8;
      const h = 12;
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(tintImg, 0, 0, w, h);
      const data = ctx.getImageData(0, 0, w, h).data;
      let r = 0, g = 0, b = 0, n = 0;
      for (let i = 0; i < data.length; i += 4) {
        r += data[i];
        g += data[i + 1];
        b += data[i + 2];
        n++;
      }
      r = Math.round(r / n);
      g = Math.round(g / n);
      b = Math.round(b / n);

      const boost = 2;
      const max = Math.max(r, g, b);
      const min = Math.min(r, g, b);
      const avg = (r + g + b) / 3;
      // Escala HSV para preservar tons em imagens acinzentadas
      const satBoost = (max - min) / 255 < 0.15 ? 2 : 1.4;
      r = Math.round(avg + (r - avg) * boost * satBoost * (1 - (max - min) / 255));
      g = Math.round(avg + (g - avg) * boost * satBoost * (1 - (max - min) / 255));
      b = Math.round(avg + (b - avg) * boost * satBoost * (1 - (max - min) / 255));

      const card = img.closest('.series-card');
      if (card) {
        card.style.setProperty('--card-tint', `${r}, ${g}, ${b}`);
      }
      if (extraEl) {
        extraEl.style.setProperty('--serie-tint', `${r}, ${g}, ${b}`);
      }
    };
    tintImg.src = dataUrl;
  } catch {
    // fallback: sem tint (mantém o fundo base)
  }
}

function coverHtml(src) {
  if (src) {
    return `<img class="series-cover lazy" data-src="file://${formatCoverPath(src)}" alt="" />`;
  }
  return `<div class="series-cover placeholder">📕</div>`;
}

function observeLazyImages(container) {
  const imgs = container.querySelectorAll('img.lazy[data-src]');
  imgs.forEach((img) => coverObserver.observe(img));
}

/* --- Volume cover preview -------------------------------------------------
   Volume rows only fit a 42px thumbnail, which is too small to read a cover.
   Hovering or focusing one floats the full-size image above the list, anchored
   to the thumbnail and flipped when it would run past the right edge. The
   element is created once and reused across every hover — hiding only drops the
   `visible` class, so the decoded image stays in the browser cache. */
const VOLUME_PREVIEW_DELAY = 220;
const VOLUME_PREVIEW_HIDE_DELAY = 120;
const VOLUME_PREVIEW_RESUME_DELAY = 350;
let volumePreview = null;
let volumePreviewAnchor = null;
let volumePreviewShowTimer = null;
let volumePreviewHideTimer = null;
let volumePreviewResumeTimer = null;

function getVolumePreview() {
  if (volumePreview) return volumePreview;
  volumePreview = document.createElement('div');
  volumePreview.className = 'volume-preview';
  volumePreview.setAttribute('aria-hidden', 'true');
  const img = document.createElement('img');
  img.alt = '';
  img.draggable = false;
  volumePreview.appendChild(img);
  document.body.appendChild(volumePreview);

  // Hover-through: moving from the thumbnail onto the preview keeps it open, so
  // the cover can be inspected instead of vanishing as the pointer chases it.
  volumePreview.addEventListener('mouseenter', () => clearTimeout(volumePreviewHideTimer));
  volumePreview.addEventListener('mouseleave', scheduleHideVolumePreview);
  return volumePreview;
}

function positionVolumePreview(anchor) {
  const el = volumePreview;
  el.style.left = '0px';
  el.style.top = '0px';
  el.classList.add('visible');

  const rect = anchor.getBoundingClientRect();
  const gap = 14;
  const margin = 10;
  const w = el.offsetWidth;
  const h = el.offsetHeight;

  let left = rect.right + gap;
  if (left + w > window.innerWidth - margin) left = rect.left - gap - w;
  if (left < margin) left = Math.min(rect.right + gap, window.innerWidth - w - margin);

  let top = rect.top + rect.height / 2 - h / 2;
  top = Math.min(Math.max(margin, top), Math.max(margin, window.innerHeight - h - margin));

  el.style.left = Math.round(left) + 'px';
  el.style.top = Math.round(top) + 'px';
}

function showVolumePreview(anchor) {
  // coverObserver removes data-src once the thumbnail has lazy-loaded, so by the
  // time the pointer arrives only the resolved src is left. currentSrc is the
  // absolute URL after load; dataset.src covers a thumbnail that never loaded.
  const src = anchor.currentSrc || anchor.dataset.src || anchor.getAttribute('src');
  if (!src) return;
  volumePreviewAnchor = anchor;
  const el = getVolumePreview();
  const img = el.firstChild;
  if (img.getAttribute('src') !== src) {
    // Wait for image to load before positioning, otherwise offsetWidth/Height are wrong
    img.onload = () => {
      if (volumePreviewAnchor === anchor) positionVolumePreview(anchor);
    };
    img.setAttribute('src', src);
  } else {
    // Same image already loaded, position immediately
    positionVolumePreview(anchor);
  }
}

function hideVolumePreview() {
  clearTimeout(volumePreviewShowTimer);
  clearTimeout(volumePreviewHideTimer);
  if (volumePreview) volumePreview.classList.remove('visible');
}

// Escape is an explicit dismissal, so it also drops the anchor: the preview must
// not spring back while focus is still sitting on the cover.
function dismissVolumePreview() {
  volumePreviewAnchor = null;
  hideVolumePreview();
}

// Scrolling is an incidental dismissal — the pointer never left the cover, so
// mouseenter will not fire again and the preview would stay gone. Re-open it if
// the cover is still hovered or focused once the scrolling settles.
function resumeVolumePreview() {
  clearTimeout(volumePreviewResumeTimer);
  volumePreviewResumeTimer = setTimeout(() => {
    const anchor = volumePreviewAnchor;
    if (!anchor || !anchor.isConnected) return;
    if (anchor === document.activeElement || anchor.matches(':hover')) {
      showVolumePreview(anchor);
    }
  }, VOLUME_PREVIEW_RESUME_DELAY);
}

function scheduleHideVolumePreview() {
  clearTimeout(volumePreviewHideTimer);
  volumePreviewHideTimer = setTimeout(() => {
    if (volumePreview) volumePreview.classList.remove('visible');
  }, VOLUME_PREVIEW_HIDE_DELAY);
}

function bindVolumePreview(coverEl, name) {
  if (!coverEl || coverEl.tagName !== 'IMG' || !coverEl.dataset.src) return;
  // Keyboard parity: a hover-only preview is unreachable without a mouse.
  coverEl.tabIndex = 0;
  coverEl.setAttribute('role', 'img');
  coverEl.setAttribute('aria-label', name);

  coverEl.addEventListener('mouseenter', () => {
    volumePreviewAnchor = coverEl;
    clearTimeout(volumePreviewShowTimer);
    volumePreviewShowTimer = setTimeout(() => showVolumePreview(coverEl), VOLUME_PREVIEW_DELAY);
  });
  coverEl.addEventListener('mouseleave', () => {
    volumePreviewAnchor = null;
    scheduleHideVolumePreview();
  });
  coverEl.addEventListener('focus', () => {
    volumePreviewAnchor = coverEl;
    showVolumePreview(coverEl);
  });
  coverEl.addEventListener('blur', () => {
    volumePreviewAnchor = null;
    hideVolumePreview();
  });
}

// A fixed preview would otherwise float over unrelated rows once the list
// scrolls under it. Capture phase catches scrolling in any descendant.
window.addEventListener('resize', () => {
  hideVolumePreview();
  resumeVolumePreview();
});
document.addEventListener('scroll', () => {
  hideVolumePreview();
  resumeVolumePreview();
}, true);

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatCoverPath(src) {
  if (!src) return null;
  const normalized = src.replace(/\\/g, '/').replace(/^(file:\/\/?)/, '');
  return encodeURI(normalized);
}

function readProgressHtml(readCount, total) {
  const pct = total ? Math.round((readCount / total) * 100) : 0;
  const color = pct === 100 ? '#28a745' : pct > 0 ? '#ffc107' : '#dc3545';
  return `
    <div class="series-progress">
      <div class="series-progress-bar" style="width:${pct}%;background:${color}"></div>
      <span class="series-progress-label">${pct}%</span>
    </div>`;
}

const SORT_FNS = {
  'name-asc': (a, b) => a.name.localeCompare(b.name),
  'name-desc': (a, b) => b.name.localeCompare(a.name),
  'progress-desc': (a, b) => {
    const pa = a.volumeCount ? (a.readCount / a.volumeCount) : 0;
    const pb = b.volumeCount ? (b.readCount / b.volumeCount) : 0;
    return pb - pa;
  },
  'mtime-desc': (a, b) => (b.lastModified || 0) - (a.lastModified || 0),
};

function applySort() {
  const fn = SORT_FNS[currentSort];
  if (fn) currentSeries.sort(fn);
  $('#sort-select').value = currentSort;
  localStorage.setItem('sortKey', currentSort);
}

function seriesAuthors(s) {
  return s.authors && s.authors.length ? s.authors : (s.author ? [s.author] : []);
}

// The card shows the first author and how many others exist. The detail header
// lists every name as plain text: nothing is left to a tooltip that a keyboard
// or a screen reader cannot reach.
function authorSummary(s) {
  const list = seriesAuthors(s);
  if (list.length === 0) return '';
  const extra = list.length - 1;
  return `${escapeHtml(list[0])}${extra > 0 ? ` +${extra}` : ''}`;
}

// One index per series list. `currentSeries` is replaced, never mutated, by a
// scan or a cache load, so comparing the array is enough to spot a stale index.
// `matchTitles` holds the volume that matched, so a card can say where.
let searchIndex = null;
let indexedList = null;
let matchTitles = new Map();

function applyFilter() {
  if (indexedList !== currentSeries) {
    searchIndex = window.SearchCore.buildIndex(currentSeries);
    indexedList = currentSeries;
  }
  const result = window.SearchCore.filterSeries(searchIndex, currentSeries, filterText);
  filteredSeries = result.list;
  matchTitles = result.titles;
}

function renderSeriesGrid() {
  const grid = $('#series-grid');
  grid.innerHTML = '';
  for (const s of filteredSeries) {
    const card = document.createElement('div');
    card.className = 'series-card';
    card.dataset.id = s.id;
    card.setAttribute('role', 'button');
    card.setAttribute('tabindex', '0');
    const relDate = formatRelativeDate(s.lastModified);
    const badge = s.seriesState ? serieStateBadge(s.seriesState) : '';
    const authorText = authorSummary(s);
    const matchedVolume = matchTitles.get(s.id);
    const dateText = relDate ? `<small class="series-meta">${relDate}</small>` : '';
    
  const volText = t('series_volume_count', { count: s.volumeCount });
  const readText = t('series_read_count', { count: s.readCount });

    card.innerHTML = `
      ${coverHtml(s.cover)}
      ${s.favorite ? `<span class="fav-star" role="img" aria-label="${t('btn_favorite')}">★</span>` : ''}
      <div class="series-info">
        <h3>${escapeHtml(s.name)}</h3>
        ${matchedVolume ? `<p class="series-match">↳ ${escapeHtml(matchedVolume)}</p>` : ''}
        <p class="series-author">${authorText}</p>
        <p>${volText} · ${readText}</p>
        ${dateText}
        ${readProgressHtml(s.readCount, s.volumeCount)}
        ${badge}
      </div>
    `;
    card.addEventListener('click', () => openSeries(s.id));
    card.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        openSeries(s.id);
      }
    });
    grid.appendChild(card);
  }
  observeLazyImages(grid);
}

async function openSeries(id) {
  const s = currentSeries.find((x) => x.id === id);
  if (!s) return;
  detailSeriesId = id;

  const detailCover = $('#detail-cover');
  const detailSection = $('#series-detail');
  if (s.cover) {
    detailCover.outerHTML = `<img id="detail-cover" class="lazy" data-src="file://${formatCoverPath(s.cover)}" alt="" src="file://${formatCoverPath(s.cover)}" />`;
    const img = $('#detail-cover');
    img.onload = () => applyCoverTint(img, detailSection);
  } else {
    detailCover.outerHTML = `<div id="detail-cover" class="placeholder">📕</div>`;
  }
  detailSection.style.removeProperty('--serie-tint');
  $('#detail-title').textContent = s.name;
  $('#detail-author').textContent = seriesAuthors(s).join(', ');
  $('#detail-last-updated').textContent = formatRelativeDate(s.lastModified) || '';
  $('#detail-count').textContent = t('detail_count', { count: s.volumeCount });
  $('#detail-read-count').textContent = t('detail_read_count', { count: s.readCount });

  const pct = s.volumeCount ? Math.round((s.readCount / s.volumeCount) * 100) : 0;
  $('#progress-fill').style.width = pct + '%';
  $('#detail-progress-label').textContent = t('detail_progress_label', { pct });

  renderSeriesStateSelector(s.seriesState || 'ongoing');

  const list = $('#volume-list');
  list.innerHTML = '';
  for (const v of s.volumes) {
    const row = document.createElement('div');
    row.className = 'volume-row';
    const vCover = v.coverSrc
      ? `<img class="volume-cover lazy" data-src="file://${formatCoverPath(v.coverSrc)}" alt="" />`
      : `<div class="volume-cover placeholder">📕</div>`;
    row.innerHTML = `
      ${vCover}
      <div class="volume-name">${escapeHtml(v.name)}</div>
      <div class="volume-status">
        ${['lido', 'nao_lido', 'pendente']
          .map(
            (st) =>
              `<button class="status-btn${v.status === st ? ' active' : ''}" data-status="${st}">${STATUS_LABEL[st]}</button>`
          )
          .join('')}
      </div>
    `;
    row.querySelectorAll('.status-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        await window.api.setStatus(id, v.id, btn.dataset.status);
        const series = currentSeries.find((x) => x.id === id);
        const vol = series.volumes.find((x) => x.id === v.id);
        vol.status = btn.dataset.status;
        series.readCount = series.volumes.filter((x) => x.status === 'lido').length;
        await cacheCurrentSeries();
        openSeries(id);
        renderSeriesGrid();
      });
    });
    bindVolumePreview(row.querySelector('.volume-cover'), v.name);
    list.appendChild(row);
  }
  observeLazyImages(list);

  updateToggleAllBtn();

  const excerptEl = $('#detail-excerpt');
  if (excerptEl) {
    excerptEl.textContent = t('excerpt_loading');
    try {
      const firstVol = s.volumes[0];
      let filePath = firstVol && firstVol.filePath ? firstVol.filePath : null;
      if (!filePath && firstVol && s.path && firstVol.name) {
        filePath = s.path + '/' + firstVol.name + '.epub';
      }
      if (filePath) {
        const excerpt = await window.api.getExcerpt(filePath);
        excerptEl.textContent = excerpt || t('excerpt_volume_01');
      } else {
        excerptEl.textContent = t('excerpt_volume_01');
      }
    } catch {
      excerptEl.textContent = t('excerpt_volume_01');
    }
  }

  const favBtn = $('#btn-favorite');
  if (favBtn) {
    favBtn.textContent = s.favorite ? t('btn_unfavorite_star') : t('btn_favorite_star');
    favBtn.classList.toggle('active', s.favorite);
    favBtn.title = s.favorite ? t('btn_unfavorite') : t('btn_favorite');
    favBtn.setAttribute('aria-label', s.favorite ? t('btn_unfavorite') : t('btn_favorite'));
  }

  $('#series-view').classList.add('hidden');
  $('#series-detail').classList.remove('hidden');
}

function renderSeriesStateSelector(currentState) {
  const container = $('#series-state-selector');
  const buttons = ['ongoing', 'completed', 'cancelled', 'hiatus'];
  container.innerHTML = buttons
    .map(
      (st) =>
        `<button class="state-btn${st === currentState ? ' active' : ''}" data-state="${st}">${
          SERIE_STATE_LABEL[st]
        }</button>`
    )
    .join('');
  container.querySelectorAll('.state-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const newState = btn.dataset.state;
      await window.api.setSeriesState(detailSeriesId, newState);
      updateSeriesState(newState);
    });
  });
}

function updateSeriesState(newState) {
  const s = currentSeries.find((x) => x.id === detailSeriesId);
  if (!s) return;
  s.seriesState = newState;
  document.querySelectorAll('.state-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.state === newState);
  });
  renderSeriesGrid();
}

function updateToggleAllBtn() {
  const s = currentSeries.find((x) => x.id === detailSeriesId);
  if (!s) return;
  const allRead = s.readCount >= s.volumeCount;
   $('#toggle-all-status').textContent = allRead
    ? t('btn_toggle_all_unread')
    : t('btn_toggle_all_read');
}

function backToSeries() {
  detailSeriesId = null;
  $('#series-detail').classList.add('hidden');
  $('#series-view').classList.remove('hidden');
}

function showEmptyState() {
  $('#empty-state').classList.remove('hidden');
  $('#series-view').classList.add('hidden');
  $('#series-detail').classList.add('hidden');
  $('#btn-scan').classList.add('hidden');
  $('#empty-title').textContent = t('empty_state_title');
  $('#empty-desc').textContent = t('empty_state_desc');
}

function updateEmptyStateStrings() {
  if (!currentRoot) {
    $('#empty-title').textContent = t('empty_state_title');
    $('#empty-desc').textContent = t('empty_state_desc');
  } else if (currentSeries.length === 0) {
    $('#empty-title').textContent = t('empty_state_no_epubs');
    $('#empty-desc').textContent = '';
  }
}

function showCacheStatus(fromCache, count) {
  let el = $('#cache-status');
  if (!el) {
    el = document.createElement('span');
    el.id = 'cache-status';
    el.style.cssText = 'font-size:12px;margin-left:12px;opacity:.85;transition:opacity .4s';
    $('.actions').appendChild(el);
  }
  el.textContent = fromCache ? t('cache_status_cached', { count }) : t('cache_status_scanned');
  el.style.color = fromCache ? 'var(--green)' : 'var(--accent)';
  el.style.opacity = '1';
  clearTimeout(el._ht);
  el._ht = setTimeout(() => { el.style.opacity = '0'; }, 3500);
}

// One line above the grid, this session only. The result of the state load
// arrives with library:get-root at boot and with library:scan, so this needs no
// extra IPC call and no setting. `stateProblemShown` keeps a rescan from
// bringing back a bar the user closed: the notice is per session, not per scan.
let stateProblemShown = false;

function showStateProblem(state) {
  const bar = $('#state-problem');
  const text = $('#state-problem-text');
  if (!bar || !text) return;
  if (!state || !state.problem || stateProblemShown) {
    bar.classList.add('hidden');
    return;
  }
  text.textContent = t('state_problem_banner', { path: state.copyPath || '' });
  bar.classList.remove('hidden');
  stateProblemShown = true;
}

async function cacheCurrentSeries() {
  if (!currentRoot) return;
  try {
    const { cacheKey } = await window.api.getMtime(currentRoot);
    if (!cacheKey) return;
    // Use Date.now() as rootMtime to invalidate cache on next load — forces
    // fresh scan that picks up updated read states from userData.json
    const mtime = Date.now();
    localStorage.setItem(cacheKey, JSON.stringify({
      version: CACHE_VERSION, rootPath: currentRoot, rootMtime: mtime,
      lastScan: mtime, series: currentSeries,
    }));
  } catch {}
}

async function scanAndRender(root) {
  // Populate cached covers for loading collage
  await populateCachedCovers(root);
  
  // Try cache
  try {
    const { cacheKey, rootMtime } = await window.api.getMtime(root);
    if (cacheKey && rootMtime) {
      const raw = localStorage.getItem(cacheKey);
      if (raw) {
        const c = JSON.parse(raw);
        if (c.version === CACHE_VERSION && c.rootPath === root && c.rootMtime === rootMtime) {
          currentSeries = c.series;
          window.currentSeries = currentSeries;
          // The cache holds series, not the scan report.
          currentProblems = null;
          currentRoot = root;
          applySort(); applyFilter(); renderSeriesGrid();
          $('#empty-state').classList.add('hidden');
          $('#series-detail').classList.add('hidden');
          $('#series-view').classList.remove('hidden');
          $('#btn-scan').classList.remove('hidden');
          showCacheStatus(true, currentSeries.length);
          startWatching(root);
          return;
        }
      }
    }
  } catch {}

  // Full scan
  window._collageShown = false;
  $('#loading-state').classList.remove('hidden');
  $('#empty-state').classList.add('hidden');
  $('#series-view').classList.add('hidden');
  $('#btn-scan').classList.add('hidden');
  try {
    const result = await window.api.scan(root);
    showStateProblem(result.state);
    currentSeries = result.series;
    window.currentSeries = currentSeries;
    currentProblems = result.problems || null;
    currentRoot = result.rootPath;
    try {
      const { cacheKey, rootMtime } = await window.api.getMtime(root);
      if (cacheKey && rootMtime) localStorage.setItem(cacheKey, JSON.stringify({
        version: CACHE_VERSION, rootPath: root, rootMtime, lastScan: Date.now(), series: currentSeries,
      }));
    } catch {}
    applySort(); applyFilter(); renderSeriesGrid();
    $('#empty-state').classList.add('hidden');
    $('#series-detail').classList.add('hidden');
    $('#series-view').classList.remove('hidden');
    $('#btn-scan').classList.remove('hidden');
     showCacheStatus(false, currentSeries.length);
    if (currentSeries.length === 0) {
      $('#series-view').classList.add('hidden');
      $('#empty-state').classList.remove('hidden');
      $('#empty-title').textContent = t('empty_state_no_epubs');
      $('#empty-desc').textContent = '';
    } else {
      startWatching(root);
    }
  } finally {
    $('#loading-state').classList.add('hidden');
  }
}

window.api.onProgress(({ done, total, coverSrc }) => {
  const pct = total ? Math.round((done / total) * 100) : 0;
  const t = window.i18n ? window.i18n.t.bind(window.i18n) : (k) => k;
  $('#loading-text').textContent = t('loading_progress', { pct, done, total });
  const bar = $('#loading-progress');
  if (bar) bar.style.width = pct + '%';
  
  if (!window._collageShown && cachedCoversShuffled.length > 0) {
    window._collageShown = true;
    const grid = $('#loading-grid');
    if (!grid) return;
    let idx = 0;
    const interval = setInterval(() => {
      if (idx >= Math.min(cachedCoversShuffled.length, 25)) {
        clearInterval(interval);
        // Start marquee animation for overflow
        startMarquee();
        return;
      }
      const img = document.createElement('img');
      img.src = cachedCoversShuffled[idx];
      img.classList.add('fade-in-up');
      // Randomize animation delay and transform slightly
      img.style.animationDelay = (Math.random() * 0.4) + 's';
      img.style.transform = `translateY(${Math.random() * 20 - 10}px) rotateX(${Math.random() * 15 + 5}deg) rotateY(${Math.random() * 10 - 5}deg)`;
      grid.appendChild(img);
      idx++;
    }, 80);
  }
  
  // Add covers progressively as they're discovered during scan
  if (typeof coverSrc === 'string' && coverSrc) {
    const grid = $('#loading-grid');
    if (!grid) return;
    
    // If grid has max items (9), replace oldest; otherwise add new
    if (grid.children.length >= 9) {
      // Remove first child (oldest) and add new one
      const first = grid.firstChild;
      if (first) {
        first.style.opacity = '0';
        setTimeout(() => {
          if (first.parentNode === grid) {
            grid.removeChild(first);
          }
        }, 300);
      }
    }
    
    const img = document.createElement('img');
    img.src = 'file://' + formatCoverPath(coverSrc);
    img.classList.add('fade-in-up');
    grid.appendChild(img);
  }
});

function startMarquee() {
  const grid = $('#loading-grid');
  if (!grid) return;
  
  // Only start marquee if there are 9+ covers
  if (grid.children.length < 9) return;
  
  let scrollPos = 0;
  const maxScroll = grid.scrollWidth - grid.clientWidth;
  
  if (maxScroll <= 0) return;
  
  const marqueeInterval = setInterval(() => {
    scrollPos += 1;
    grid.scrollLeft = scrollPos;
    
    if (scrollPos >= maxScroll) {
      scrollPos = 0;
      grid.scrollLeft = 0;
    }
  }, 50);
  
  window._marqueeInterval = marqueeInterval;
}

async function populateCachedCovers(root) {
  if (!root) return;
  try {
    const { cacheKey } = await window.api.getMtime(root);
    if (!cacheKey) return;
    const raw = localStorage.getItem(cacheKey);
    if (!raw) return;
    const cacheData = JSON.parse(raw);
    if (!cacheData.series) return;
    const allCovers = [];
    cacheData.series.forEach(serie => {
      if (serie.cover) allCovers.push('file://' + formatCoverPath(serie.cover));
      serie.volumes.forEach(volume => {
        if (volume.coverSrc) allCovers.push('file://' + formatCoverPath(volume.coverSrc));
      });
    });
    cachedCovers = allCovers.filter(Boolean);
    cachedCoversShuffled = shuffleArray(cachedCovers);
  } catch {}
}

async function startWatching(root) {
  if (isWatching) return;
  try {
    isWatching = await window.api.watchLibrary(root);
  } catch {
    isWatching = false;
  }
}

function stopWatching() {
  if (!isWatching) return;
  window.api.unwatchLibrary();
  isWatching = false;
}

window.api.onLibraryChanged((data) => {
  if (!currentRoot) return;
  stopWatching();
  scanAndRender(currentRoot);
});

$('#btn-select').addEventListener('click', async () => {
  const title = t('dialog_select_library_title');
  const root = await window.api.selectLibrary(title);
  if (root) {
    await scanAndRender(root);
  }
});

$('#btn-scan').addEventListener('click', async () => {
  if (!currentRoot) return;
  // Forçar rescan: limpar cache para detetar mudanças
  try {
    const { cacheKey } = await window.api.getMtime(currentRoot);
    if (cacheKey) localStorage.removeItem(cacheKey);
  } catch {}
  await scanAndRender(currentRoot);
});

$('#btn-back').addEventListener('click', backToSeries);

$('#state-problem-close').addEventListener('click', () => {
  $('#state-problem').classList.add('hidden');
});

$('#toggle-all-status').addEventListener('click', async () => {
  const s = currentSeries.find((x) => x.id === detailSeriesId);
  if (!s) return;
  const allRead = s.readCount >= s.volumeCount;
  const targetStatus = allRead ? 'nao_lido' : 'lido';
  const updates = s.volumes.map((v) => ({ id: v.id, status: targetStatus }));
  await window.api.bulkSetStatus(detailSeriesId, updates);
  for (const vol of s.volumes) {
    vol.status = targetStatus;
  }
  s.readCount = targetStatus === 'lido' ? s.volumeCount : 0;
  await cacheCurrentSeries();
  updateToggleAllBtn();
  openSeries(detailSeriesId);
  renderSeriesGrid();
});

$('#sort-select').addEventListener('change', () => {
  currentSort = $('#sort-select').value;
  if (currentSort === 'favorite') {
    filterText = '__fav__';
    applyFilter();
    renderSeriesGrid();
    return;
  }
  filterText = '';
  applySort();
  applyFilter();
  renderSeriesGrid();
});

function onSearchInput() {
  const val = $('#search-input').value;
  filterText = val;
  const info = $('#search-info');
  if (val.trim() === '') {
    info.textContent = '';
    $('#search-clear').setAttribute('aria-hidden', 'true');
  } else {
    $('#search-clear').setAttribute('aria-hidden', 'false');
  }
  clearTimeout(searchDebounceId);
  searchDebounceId = setTimeout(() => {
    applyFilter();
    renderSeriesGrid();
    if (val.trim()) {
      info.textContent = t('search_info', { filtered: filteredSeries.length, total: currentSeries.length });
    }
  }, DEBOUNCE_MS);
}

function clearSearch() {
  $('#search-input').value = '';
  filterText = '';
  applyFilter();
  renderSeriesGrid();
  $('#search-info').textContent = '';
  $('#search-clear').setAttribute('aria-hidden', 'true');
  $('#search-input').focus();
}

$('#search-input').addEventListener('input', onSearchInput);
$('#search-clear').addEventListener('click', clearSearch);
$('#search-input').addEventListener('keydown', (e) => {
  if (e.key === 'Escape') clearSearch();
});
$('#search-clear').addEventListener('keydown', (e) => {
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    clearSearch();
  }
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    dismissVolumePreview();
    const statsModal = document.getElementById('stats-modal');
    const aboutModal = document.getElementById('about-modal');
    const settingsModal = document.getElementById('settings-modal');
    // Top-most first: About opens on top of Settings, so Escape closes it
    // before it reaches the panel underneath.
    if (aboutModal && !aboutModal.classList.contains('hidden')) {
      closeAbout();
      e.stopPropagation();
    } else if (settingsModal && !settingsModal.classList.contains('hidden')) {
      closeSettings();
      e.stopPropagation();
    } else if (statsModal && !statsModal.classList.contains('hidden')) {
      closeStats();
      e.stopPropagation();
    }
  }
  if (e.ctrlKey && e.key.toLowerCase() === 'k') {
    e.preventDefault();
    $('#search-input').focus();
  }
});

$('#sort-select').value = currentSort;

(async () => {
  const testRoot = new URLSearchParams(location.search).get('root');
  buildThemeSelect();
  await initI18n();
  // Preenche a versão dinamicamente (About)
  try {
    const v = await window.api?.getVersion?.();
    const vEl = document.querySelector('.about-version');
    if (v && vEl) vEl.textContent = `v${v}`;
    const vSettings = document.getElementById('settings-version');
    if (v && vSettings) vSettings.textContent = `v${v}`;
  } catch {}
  // Não chamar populateCachedCovers aqui - precisa de root


  // Outside any guard: the main process needs the stored theme to colour the
  // window on the next launch, and the settings select starts on it.
  applyTheme(getPreferredTheme());

  const statsBtn = document.getElementById('btn-stats');
  const statsCloseBtn = document.getElementById('btn-stats-close');
  const statsBackdrop = document.querySelector('.stats-backdrop');
  if (statsBtn) statsBtn.addEventListener('click', openStats);
  if (statsCloseBtn) statsCloseBtn.addEventListener('click', closeStats);
  if (statsBackdrop) statsBackdrop.addEventListener('click', closeStats);

  const settingsBtn = document.getElementById('settings-btn');
  const settingsCloseBtn = document.getElementById('btn-settings-close');
  const settingsBackdrop = document.querySelector('.settings-backdrop');
  if (settingsBtn) settingsBtn.addEventListener('click', openSettings);
  if (settingsCloseBtn) settingsCloseBtn.addEventListener('click', closeSettings);
  if (settingsBackdrop) settingsBackdrop.addEventListener('click', closeSettings);

  // About opens on top of Settings: same z-index, and #about-modal comes later
  // in index.html, so DOM order puts it above. Do not raise the settings panel.
  const settingsAboutBtn = document.getElementById('settings-open-about');
  if (settingsAboutBtn) settingsAboutBtn.addEventListener('click', openAbout);

  const themeSelect = document.getElementById('theme-select');
  if (themeSelect) {
    themeSelect.addEventListener('change', () => applyTheme(themeSelect.value));
  }

  const languageSelect = document.getElementById('language-select');
  if (languageSelect) {
    languageSelect.addEventListener('change', () => applyLanguage(languageSelect.value));
  }

  const exportBtn = document.getElementById('settings-export');
  const importBtn = document.getElementById('settings-import');
  // The full list, never filteredSeries: with a search typed, that one holds
  // only the visible cards and the file would silently lose the rest.
  if (exportBtn) exportBtn.addEventListener('click', () => runTransfer(async () => {
    const res = await window.api.exportState(currentSeries);
    if (!res || res.canceled) return null;
    if (res.error) return t('settings_export_error');
    return t('settings_export_done', { path: res.path });
  }, 'settings_export_error'));

  if (importBtn) importBtn.addEventListener('click', () => runTransfer(async () => {
    const res = await window.api.importState(currentSeries);
    if (!res || res.canceled) return null;
    if (res.error) return t('settings_import_error');
    applyMergedState(res.merged);
    let msg = t('settings_import_done', { series: res.stats.series, volumes: res.stats.volumes });
    if (res.stats.missing > 0) msg += ' ' + t('settings_import_partial', { missing: res.stats.missing });
    if (res.backup) msg += ' ' + t('settings_import_backup', { name: res.backup });
    return msg;
  }, 'settings_import_error'));

  const aboutBtn = document.getElementById('btn-about');
  const aboutCloseBtn = document.getElementById('btn-about-close');
  const aboutBackdrop = document.querySelector('.about-backdrop');
  if (aboutBtn) aboutBtn.addEventListener('click', openAbout);
  if (aboutCloseBtn) aboutCloseBtn.addEventListener('click', closeAbout);
  if (aboutBackdrop) aboutBackdrop.addEventListener('click', closeAbout);

  const favBtn = document.getElementById('btn-favorite');
  if (favBtn) favBtn.addEventListener('click', async () => {
    try {
      const s = currentSeries.find((x) => x.id === detailSeriesId);
      if (!s) return;
      const newVal = !s.favorite;
      await window.api.setFavorite(detailSeriesId, newVal);
    s.favorite = newVal;
    favBtn.textContent = newVal ? t('btn_unfavorite_star') : t('btn_favorite_star');
    favBtn.classList.toggle('active', newVal);
    favBtn.title = newVal ? t('btn_unfavorite') : t('btn_favorite');
    favBtn.setAttribute('aria-label', newVal ? t('btn_unfavorite') : t('btn_favorite'));
    renderSeriesGrid();
    try {
      if (currentRoot && window.api?.getMtime) {
        window.api.getMtime(currentRoot).then(({cacheKey}) => {
          if (cacheKey) localStorage.removeItem(cacheKey);
        });
      }
    } catch (_) {}
    } catch (e) { console.error('fav save failed', e); }
  });

  const filterFavBtn = document.getElementById('btn-filter-fav');
  if (filterFavBtn) filterFavBtn.addEventListener('click', () => {
    filterText = filterFavBtn.classList.toggle('active') ? '__fav__' : '';
    applyFilter(); renderSeriesGrid();
  });

  const kofiLink = document.getElementById('about-kofi-link');
  const patreonLink = document.getElementById('about-patreon-link');
  const githubLink = document.getElementById('about-github-link');
  const xLink = document.getElementById('about-x-link');
  const linkedinLink = document.getElementById('about-linkedin-link');
  if (kofiLink) kofiLink.addEventListener('click', (e) => {
    e.preventDefault();
    window.api.openExternal('https://ko-fi.com/A0383T5');
  });
  if (patreonLink) patreonLink.addEventListener('click', (e) => {
    e.preventDefault();
    window.api.openExternal('https://www.patreon.com/banduastudio');
  });
  if (githubLink) githubLink.addEventListener('click', (e) => {
    e.preventDefault();
    window.api.openExternal('https://github.com/ribaudequin/epub-library-manager');
  });
  if (xLink) xLink.addEventListener('click', (e) => {
    e.preventDefault();
    window.api.openExternal('https://x.com/banduastudio');
  });
  if (linkedinLink) linkedinLink.addEventListener('click', (e) => {
    e.preventDefault();
    window.api.openExternal('https://www.linkedin.com/in/bandua-marcelo-salvador');
  });

  document.querySelectorAll('.crypto-copy').forEach(btn => {
    btn.addEventListener('click', () => {
      const addr = btn.dataset.addr;
      if (addr && navigator.clipboard) {
        navigator.clipboard.writeText(addr).then(() => {
          btn.classList.add('copied');
          setTimeout(() => btn.classList.remove('copied'), 1500);
        });
      }
    });
  });

  // library:get-root carries the state notice as well as the root, because a
  // cached start renders from localStorage and never reaches library:scan.
  let root = testRoot;
  if (!root) {
    const boot = await window.api.getRoot();
    showStateProblem(boot.state);
    root = boot.rootPath;
  }
  if (root) {
    await scanAndRender(root);
  } else {
    showEmptyState();
  }
})();
