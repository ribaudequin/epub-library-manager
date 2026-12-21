#!/usr/bin/env node
/**
 * WCAG contrast and hue-separation check for every theme.
 *
 * Pure Node: reads the token blocks from src/renderer/styles.css (the default
 * :root block plus each :root[data-theme="<id>"] block) and THEMES from
 * src/renderer/themes.js. Comments are stripped before parsing. A missing
 * block, a missing token or an unparsable colour is a failure — the check
 * cannot pass silently when a theme is renamed or a token is dropped.
 *
 * Rules measured per theme:
 *   - Every text token (--text, --text-dim, --accent, --completed, --fav-button
 *     and every --state-text-*) against --bg, --bg-card and --bg-card-hover
 *     (>= 4.5:1).
 *   - Every state badge's text against its own tint composited over --bg-card
 *     (>= 4.5:1).
 *   - Every state fill (--green, --yellow, --red, --completed, --status-on,
 *     --status-off, --status-pending) against --bg and --bg-card (>= 3:1,
 *     component boundary).
 *   - --on-fill / --on-fill-invert against the fills they label. Which label
 *     labels which fill follows the CSS in each mode:
 *       dark:  --on-fill on green, yellow, red, completed, status-on,
 *              status-off, status-pending
 *       light: --on-fill on green, yellow, status-on, status-pending;
 *              --on-fill-invert on red, completed, status-off
 *     (>= 4.5:1).
 *   - --notice-border against --bg (>= 3:1).
 *   - --trough against --bg-card (>= 1.5:1, the card layering rule).
 *   - --track is decorative and not measured: the filled accent bar carries the
 *     boundary. Track on the card is 1.24-1.43:1 across the eight themes; a
 *     1.5:1 floor would need every palette retuned. The token is still required
 *     in every theme block (COMPONENT_TOKENS).
 *   - --fav on its cover scrim (the background parsed from .fav-star in CSS)
 *     over --bg, --bg-card and --bg-card-hover (>= 3:1).
 *   - OKLCH hue separation >= 30 degrees between every pair of
 *     --green, --yellow, --red, --completed and --accent.
 *
 * Wiring guards: .fav-star must colour with var(--fav) and have a parsable
 * rgba() scrim; #btn-favorite must colour with var(--fav-button).
 *
 * A non-default theme must declare its tokens in its own block instead of
 * silently inheriting Bandua Dark; only SHARED_TOKENS may be inherited.
 * Component tokens (borders, shadows, tracks, tint fallback) have no contrast
 * floor here, but they must still be declared per theme: Bandua Dark's
 * white-alpha hairlines are invisible on a light card.
 *
 * Run with: npm run test:contrast
 */

const fs = require('fs');
const path = require('path');
const Themes = require('../src/renderer/themes');

const CSS_PATH = path.join(__dirname, '..', 'src', 'renderer', 'styles.css');
// Comments are stripped first: the token comments mention token names in prose
// ("--accent: the accent is Teal...") and would corrupt the declaration regex.
const css = fs.readFileSync(CSS_PATH, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

// ---- colour maths ---------------------------------------------------------

function parseColor(raw) {
  const s = String(raw).trim();
  let m = s.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (m) {
    let h = m[1];
    if (h.length === 3) h = h.split('').map((c) => c + c).join('');
    return {
      r: parseInt(h.slice(0, 2), 16),
      g: parseInt(h.slice(2, 4), 16),
      b: parseInt(h.slice(4, 6), 16),
      a: 1,
    };
  }
  m = s.match(/^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*(?:,\s*([\d.]+)\s*)?\)$/);
  if (m) {
    return { r: +m[1], g: +m[2], b: +m[3], a: m[4] === undefined ? 1 : +m[4] };
  }
  return null;
}

function linear(c) {
  const v = c / 255;
  return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
}

function luminance(c) {
  return 0.2126 * linear(c.r) + 0.7152 * linear(c.g) + 0.0722 * linear(c.b);
}

function contrast(fg, bg) {
  const l1 = luminance(fg);
  const l2 = luminance(bg);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

function over(fg, bg) {
  return {
    r: fg.r * fg.a + bg.r * (1 - fg.a),
    g: fg.g * fg.a + bg.g * (1 - fg.a),
    b: fg.b * fg.a + bg.b * (1 - fg.a),
    a: 1,
  };
}

function oklchHue(c) {
  const r = linear(c.r);
  const g = linear(c.g);
  const b = linear(c.b);
  const l = 0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b;
  const m = 0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b;
  const s = 0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b;
  const l_ = Math.cbrt(l);
  const m_ = Math.cbrt(m);
  const s_ = Math.cbrt(s);
  const A = 1.9779984951 * l_ - 2.4285922050 * m_ + 0.4505937099 * s_;
  const B = 0.0259040371 * l_ + 0.7827717662 * m_ - 0.8086757660 * s_;
  let h = (Math.atan2(B, A) * 180) / Math.PI;
  if (h < 0) h += 360;
  return h;
}

function hueDistance(a, b) {
  const d = Math.abs(a - b) % 360;
  return d > 180 ? 360 - d : d;
}

// ---- stylesheet parsing ---------------------------------------------------

function parseBlock(body) {
  const out = {};
  const re = /(--[a-z0-9-]+)\s*:\s*([^;]+);/gi;
  let m;
  while ((m = re.exec(body))) out[m[1]] = m[2].trim();
  return out;
}

function findBlocks(selectorSource) {
  const blocks = [];
  const re = new RegExp(selectorSource + '\\s*\\{([^}]*)\\}', 'g');
  let m;
  while ((m = re.exec(css))) blocks.push(parseBlock(m[1]));
  return blocks;
}

function findRuleBody(selectorSource) {
  const m = css.match(new RegExp(selectorSource + '\\s*\\{([^}]*)\\}'));
  return m ? m[1] : null;
}

const rootTokens = Object.assign({}, ...findBlocks(':root\\s*'));

function resolveToken(tokens, name, depth = 0) {
  if (depth > 10) return null;
  const raw = tokens[name];
  if (raw === undefined) return null;
  const ref = raw.match(/^var\(\s*(--[a-z0-9-]+)\s*\)$/i);
  if (ref) return resolveToken(tokens, ref[1], depth + 1);
  return raw;
}

function loadThemeTokens(theme) {
  const blocks = findBlocks(`:root\\[data-theme="${theme.id}"\\]`);
  if (theme.id !== Themes.DEFAULT_THEME && blocks.length === 0) {
    return { error: `no :root[data-theme="${theme.id}"] block in styles.css` };
  }
  const own = Object.assign({}, ...blocks);
  return { own, tokens: Object.assign({}, rootTokens, own) };
}

// ---- CSS wiring guards ----------------------------------------------------

const globalFails = [];
const starBody = findRuleBody('\\.fav-star');
let scrim = null;
if (!starBody) {
  globalFails.push('CSS: .fav-star rule not found');
} else {
  if (!/color\s*:\s*var\(\s*--fav\s*\)/.test(starBody)) {
    globalFails.push('CSS: .fav-star must colour with var(--fav)');
  }
  const bg = starBody.match(/background\s*:\s*(rgba?\([^)]*\))/);
  scrim = bg && parseColor(bg[1]);
  if (!scrim) globalFails.push('CSS: .fav-star needs a parsable rgba() scrim background');
}
const favButtonBody = findRuleBody('#btn-favorite');
if (!favButtonBody || !/color\s*:\s*var\(\s*--fav-button\s*\)/.test(favButtonBody)) {
  globalFails.push('CSS: #btn-favorite must colour with var(--fav-button)');
}

// ---- checks ---------------------------------------------------------------

const TEXT_TOKENS = ['text', 'text-dim', 'accent', 'completed', 'fav-button',
  'state-text-ongoing', 'state-text-completed', 'state-text-cancelled', 'state-text-hiatus'];
const STATE_FILLS = ['green', 'yellow', 'red', 'completed',
  'status-on', 'status-off', 'status-pending'];
const HUE_TOKENS = ['green', 'yellow', 'red', 'completed', 'accent'];
const BADGE_STATES = ['ongoing', 'completed', 'cancelled', 'hiatus'];
const BADGE_TOKENS = BADGE_STATES.flatMap((s) => [`badge-${s}-tint`, `badge-${s}-border`]);
// Tokens a theme may inherit from :root instead of declaring itself: the shared
// favourite gold (star on its scrim) and the two label colours.
const SHARED_TOKENS = ['fav', 'on-fill', 'on-fill-invert'];
// Tokens a non-default theme must declare in its own block.
const REQUIRED_OWN = [...new Set([
  'bg', 'bg-card', 'bg-card-hover', 'trough', 'notice-border',
  ...TEXT_TOKENS, ...STATE_FILLS, ...BADGE_TOKENS,
])].filter((name) => !SHARED_TOKENS.includes(name));
// Declared per theme but not parsed as colours (tint-fallback is an RGB
// triplet and modal-shadow is a shadow value), so they stay out of ALL_TOKENS.
const COMPONENT_TOKENS = ['border', 'shadow', 'tint-fallback', 'header-border',
  'input-border', 'state-border', 'row-border', 'status-border', 'track',
  'accent-border', 'accent-border-soft', 'modal-shadow'];
const ALL_TOKENS = [...new Set([...REQUIRED_OWN, ...SHARED_TOKENS])];

const failures = [...globalFails];
const lines = [];

for (const theme of Themes.THEMES) {
  const loaded = loadThemeTokens(theme);
  if (loaded.error) {
    failures.push(`${theme.id}: ${loaded.error}`);
    lines.push(`${theme.id.padEnd(10)} FAIL  ${loaded.error}`);
    continue;
  }
  const tokens = loaded.tokens;
  const themeFails = [];
  if (theme.id !== Themes.DEFAULT_THEME) {
    for (const name of [...REQUIRED_OWN, ...COMPONENT_TOKENS]) {
      if (!(`--${name}` in loaded.own)) {
        themeFails.push(`missing token --${name} in :root[data-theme="${theme.id}"]`);
      }
    }
  }

  // Resolve every token once; a missing or unparsable token is one failure.
  const cache = {};
  const color = (name) => {
    if (name in cache) return cache[name];
    const raw = resolveToken(tokens, `--${name}`);
    let c = null;
    if (raw === undefined) {
      themeFails.push(`missing token --${name}`);
    } else {
      c = parseColor(raw);
      if (!c) themeFails.push(`unparsable colour for --${name}: "${raw}"`);
    }
    cache[name] = c;
    return c;
  };

  const bg = color('bg');
  const card = color('bg-card');
  const hover = color('bg-card-hover');
  for (const name of ALL_TOKENS) color(name);

  // themes.js bg must match --bg, or the window starts in the wrong colour.
  const cssBg = resolveToken(tokens, '--bg');
  if (theme.bg && cssBg && theme.bg.toLowerCase() !== cssBg.toLowerCase()) {
    themeFails.push(`themes.js bg ${theme.bg} != --bg ${cssBg}`);
  }

  const checkPair = (fgName, bgColor, min, against) => {
    const fg = color(fgName);
    if (!fg || !bgColor) return;
    const r = contrast(fg, bgColor);
    if (r < min) themeFails.push(`--${fgName} on --${against}: ${r.toFixed(2)} < ${min}`);
  };

  // Text on the page background, on a card and on a hovered card.
  for (const name of TEXT_TOKENS) {
    checkPair(name, bg, 4.5, 'bg');
    checkPair(name, card, 4.5, 'bg-card');
    checkPair(name, hover, 4.5, 'bg-card-hover');
  }

  // Badge text on its own tint over the card.
  for (const state of BADGE_STATES) {
    const tint = color(`badge-${state}-tint`);
    const text = color(`state-text-${state}`);
    if (tint && text && card) {
      const r = contrast(text, over(tint, card));
      if (r < 4.5) themeFails.push(`badge ${state} text on tint: ${r.toFixed(2)} < 4.5`);
    }
  }

  // State fills as component boundaries on the page and on a card.
  for (const name of STATE_FILLS) {
    checkPair(name, bg, 3, 'bg');
    checkPair(name, card, 3, 'bg-card');
  }

  // Labels on the fills they label (see the header comment for the mode rules).
  const labels = theme.mode === 'dark'
    ? ['green', 'yellow', 'red', 'completed', 'status-on', 'status-off', 'status-pending']
      .map((fill) => ['on-fill', fill])
    : [
      ['on-fill', 'green'], ['on-fill', 'yellow'],
      ['on-fill', 'status-on'], ['on-fill', 'status-pending'],
      ['on-fill-invert', 'red'], ['on-fill-invert', 'completed'],
      ['on-fill-invert', 'status-off'],
    ];
  for (const [label, fill] of labels) checkPair(label, color(fill), 4.5, fill);

  // Notice border on the page background.
  checkPair('notice-border', bg, 3, 'bg');

  // Trough against the card it sits on.
  const trough = color('trough');
  if (trough && card) {
    const r = contrast(trough, card);
    if (r < 1.5) themeFails.push(`--trough on --bg-card: ${r.toFixed(2)} < 1.5`);
  }

  // Favourite star on its cover scrim over every surface it can sit on.
  const fav = color('fav');
  if (fav && scrim) {
    for (const [name, surface] of [['bg', bg], ['bg-card', card], ['bg-card-hover', hover]]) {
      if (!surface) continue;
      const r = contrast(fav, over(scrim, surface));
      if (r < 3) themeFails.push(`--fav on scrim over --${name}: ${r.toFixed(2)} < 3`);
    }
  }

  // Hue separation between the meaning-bearing colours and the accent.
  const hues = {};
  for (const name of HUE_TOKENS) {
    const c = color(name);
    if (c) hues[name] = oklchHue(c);
  }
  const hueNames = Object.keys(hues);
  for (let i = 0; i < hueNames.length; i++) {
    for (let j = i + 1; j < hueNames.length; j++) {
      const a = hueNames[i];
      const b = hueNames[j];
      const d = hueDistance(hues[a], hues[b]);
      if (d < 30) themeFails.push(`hue --${a} vs --${b}: ${d.toFixed(1)}° < 30°`);
    }
  }

  const hueLine = hueNames.map((n) => `${n} ${hues[n].toFixed(0)}`).join(' ');
  if (themeFails.length) {
    failures.push(...themeFails.map((f) => `${theme.id}: ${f}`));
    lines.push(`${theme.id.padEnd(10)} FAIL  ${themeFails.length} problem(s)`);
    for (const f of themeFails) console.log(`  - ${theme.id}: ${f}`);
  } else {
    lines.push(`${theme.id.padEnd(10)} PASS  hues ${hueLine}`);
  }
}

console.log('Contrast check (WCAG 2.x, OKLCH hue separation)');
console.log('--------------------------------------------------');
for (const f of globalFails) console.log(`  - ${f}`);
for (const line of lines) console.log(`  ${line}`);

if (failures.length) {
  console.error(`\n${failures.length} contrast problem(s) found.`);
  process.exit(1);
}
console.log(`\nAll ${Themes.THEMES.length} themes pass.`);
