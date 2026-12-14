#!/usr/bin/env node
/**
 * Export and import of the reading data.
 *
 * Keyed by name — series folder, volume file name — because `safeId()` is a sha1
 * of the ABSOLUTE path: the same library at another root has other ids. The
 * export is a diff of decisions, not a snapshot, so a series with no entry in
 * state.series is not in the file and the import cannot overwrite it.
 *
 * Plain Node, no Electron: test/test-transfer.js runs this.
 */

const path = require('path');
const fsp = require('fs/promises');

const KIND = 'epubshelf-state';
const EXPORT_VERSION = 1;
const VALID_STATUSES = ['lido', 'nao_lido', 'pendente'];
const VALID_SERIES_STATES = ['ongoing', 'completed', 'cancelled', 'hiatus'];
const BACKUP_RE = /^biblioteca\.before-import-\d{4}-\d{2}-\d{2}_\d{6}\.json$/;

// Matches state.js's timestamp(), so the names sort in time order.
function importBackupName(date = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `biblioteca.before-import-${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}_${p(date.getHours())}${p(date.getMinutes())}${p(date.getSeconds())}.json`;
}

/**
 * The payload for one library. `series` is the renderer's list (id, name,
 * volumes[]); `state` is the state file.
 */
function buildExportView(series, state, meta = {}) {
  const saved = (state && state.series) || {};
  const out = [];
  for (const s of series || []) {
    const sState = saved[s.id];
    if (!sState) continue;
    const entry = { name: s.name };
    if (VALID_SERIES_STATES.includes(sState.seriesState)) entry.seriesState = sState.seriesState;
    if (typeof sState.favorite === 'boolean') entry.favorite = sState.favorite;
    // Only volumes the state holds. A volume set back to nao_lido by hand is a
    // decision and is written; one with no entry keeps its default and is not.
    entry.volumes = (s.volumes || [])
      .filter((v) => VALID_STATUSES.includes(sState[v.id]))
      .map((v) => ({ name: v.name, status: sState[v.id] }));
    if (entry.seriesState === undefined && entry.favorite === undefined && entry.volumes.length === 0) continue;
    out.push(entry);
  }
  return {
    kind: KIND,
    version: EXPORT_VERSION,
    exportedAt: meta.exportedAt || new Date().toISOString(),
    appVersion: meta.appVersion || null,
    rootPath: (state && state.rootPath) || null,
    series: out,
  };
}

/**
 * @returns {{payload: object}|{error: 'invalid-json'|'invalid-format'|'newer-version'}}
 */
function parseImport(text) {
  let payload;
  try {
    payload = JSON.parse(text);
  } catch {
    return { error: 'invalid-json' };
  }
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return { error: 'invalid-format' };
  if (payload.kind !== KIND) return { error: 'invalid-format' };
  // A missing or non-numeric version fails equality and the comparison both, so
  // it lands in invalid-format; only a real higher version gets its own message.
  if (payload.version !== EXPORT_VERSION) {
    return { error: payload.version > EXPORT_VERSION ? 'newer-version' : 'invalid-format' };
  }
  if (!Array.isArray(payload.series)) return { error: 'invalid-format' };
  return { payload };
}

/**
 * Merge the payload into the state. Nothing is written: the caller saves.
 * @returns {{state: object, stats: {series: number, volumes: number, missing: number, skipped: number}, merged: object}}
 *   `merged` is the new state.series map, for the renderer to apply in place.
 */
function mergeState(state, payload, series) {
  const base = state || {};
  const merged = {};
  for (const [id, entry] of Object.entries(base.series || {})) merged[id] = { ...entry };

  const byName = new Map();
  for (const s of series || []) byName.set(s.name, s);

  const stats = { series: 0, volumes: 0, missing: 0, skipped: 0 };

  for (const entry of payload.series) {
    if (!entry || typeof entry !== 'object' || typeof entry.name !== 'string') {
      stats.missing++;
      continue;
    }
    const target = byName.get(entry.name);
    if (!target) {
      // Never create a series from the file: with no folder it would be a card
      // with no path, and a rescan would delete it.
      stats.missing++;
      continue;
    }

    const sState = merged[target.id] || (merged[target.id] = {});
    let wrote = false;

    if (VALID_SERIES_STATES.includes(entry.seriesState)) {
      sState.seriesState = entry.seriesState;
      wrote = true;
    }
    if (typeof entry.favorite === 'boolean') {
      sState.favorite = entry.favorite;
      wrote = true;
    }

    const volByName = new Map();
    for (const v of target.volumes || []) volByName.set(v.name, v);

    for (const v of Array.isArray(entry.volumes) ? entry.volumes : []) {
      const vol = v && typeof v.name === 'string' ? volByName.get(v.name) : null;
      if (!vol) {
        stats.missing++;
        continue;
      }
      if (!VALID_STATUSES.includes(v.status)) {
        stats.skipped++;
        continue;
      }
      sState[vol.id] = v.status;
      stats.volumes++;
      wrote = true;
    }

    if (wrote) stats.series++;
  }

  const next = { ...base, series: merged };
  return { state: next, stats, merged };
}

// Keep the newest `keep` pre-import copies. The names sort by time, so a plain
// sort is enough. A failure to remove is not a reason to fail the import.
async function pruneImportBackups(dir, keep = 5) {
  let names;
  try {
    names = await fsp.readdir(dir);
  } catch {
    return [];
  }
  const backups = names.filter((name) => BACKUP_RE.test(name)).sort();
  const removed = backups.slice(0, Math.max(0, backups.length - keep));
  for (const name of removed) {
    await fsp.unlink(path.join(dir, name)).catch(() => {});
  }
  return removed;
}

module.exports = {
  KIND,
  EXPORT_VERSION,
  buildExportView,
  parseImport,
  mergeState,
  pruneImportBackups,
  importBackupName,
};
