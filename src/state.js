#!/usr/bin/env node
/**
 * Reading state on disk.
 *
 * Two ways lost every read status: a write interrupted halfway left invalid
 * JSON, and the next launch read that file, silently fell back to an empty
 * state and wrote it over the only copy. Both are handled here.
 *
 *   - Every write goes to a temporary file and is renamed into place, so
 *     biblioteca.json holds either the old bytes or the new bytes, never half.
 *   - A successful load keeps one copy in biblioteca.json.bak.
 *   - A load that cannot parse the primary file picks a valid .tmp or .bak,
 *     and sets the original aside as biblioteca.corrupt-<timestamp>.json.
 *
 * Plain Node, no Electron: the directory is a parameter, so test/test-state.js
 * can run this against a temp folder.
 */

const path = require('path');
const fsp = require('fs/promises');

const STATE_NAME = 'biblioteca.json';
const CORRUPT_PREFIX = 'biblioteca.corrupt-';

// Directories whose state could not be recovered. A save would write a fresh,
// empty library over the only file before the user has seen the notice. main.js
// calls unlockSaves() once the scan response carrying that notice is built.
const lockedDirs = new Set();

function statePaths(dir) {
  const main = path.join(dir, STATE_NAME);
  return { main, tmp: `${main}.tmp`, bak: `${main}.bak` };
}

function emptyState() {
  return { rootPath: null, series: {} };
}

// Local time, to the second: the name only has to sort and be readable.
function timestamp(date = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}_${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`;
}

async function exists(file) {
  try {
    await fsp.access(file);
    return true;
  } catch {
    return false;
  }
}

async function tryParse(file) {
  try {
    const raw = await fsp.readFile(file, 'utf8');
    return { state: JSON.parse(raw) };
  } catch (error) {
    return { error };
  }
}

// Write, sync, rename. A rename inside one directory replaces the name in one
// step, so a reader never sees a partial file.
async function writeAtomic(file, contents) {
  const tmp = `${file}.tmp`;
  try {
    await fsp.writeFile(tmp, contents, 'utf8');
    try {
      const handle = await fsp.open(tmp, 'r+');
      try {
        await handle.sync();
      } finally {
        await handle.close();
      }
    } catch {
      // A filesystem that cannot sync is not a reason to lose the save.
    }
    await fsp.rename(tmp, file);
  } catch (error) {
    await fsp.unlink(tmp).catch(() => {});
    throw error;
  }
}

async function copyBackup(dir) {
  const { main, bak } = statePaths(dir);
  const [mainStat, bakStat] = await Promise.all([
    fsp.stat(main).catch(() => null),
    fsp.stat(bak).catch(() => null),
  ]);
  if (!mainStat) return;
  // The copy is only worth writing when the primary changed. A read-only
  // session then leaves the directory alone.
  if (bakStat && bakStat.size === mainStat.size && bakStat.mtimeMs >= mainStat.mtimeMs) return;
  const tmp = `${bak}.tmp`;
  await fsp.copyFile(main, tmp);
  await fsp.rename(tmp, bak);
}

// Never delete user data: an unparseable file may still be worth a look.
async function quarantine(file, dir) {
  const base = path.join(dir, `${CORRUPT_PREFIX}${timestamp()}.json`);
  let target = base;
  for (let i = 1; await exists(target); i++) {
    target = base.replace(/\.json$/, `-${i}.json`);
  }
  await fsp.rename(file, target);
  return target;
}

async function saveState(dir, state) {
  if (lockedDirs.has(dir)) {
    const error = new Error(`state in ${dir} is locked until the recovery notice is shown`);
    error.code = 'STATE_LOCKED';
    throw error;
  }
  await fsp.mkdir(dir, { recursive: true });
  await writeAtomic(statePaths(dir).main, JSON.stringify(state, null, 2));
}

/**
 * @returns {Promise<{state: object, recovered: 'clean'|'backup'|'none', problem?: 'corrupt', copyPath?: string, corruptPath?: string}>}
 *   `recovered` says where the state came from; `problem` is set only when a
 *   file existed and could not be used, which is what the banner reports.
 *   A first launch (no file at all) is `recovered: 'none'` with no problem.
 */
async function loadState(dir) {
  const paths = statePaths(dir);
  const primary = await tryParse(paths.main);

  if (primary.state) {
    lockedDirs.delete(dir);
    // A failed copy must not turn a good load into a bad one.
    await copyBackup(dir).catch(() => {});
    return { state: primary.state, recovered: 'clean' };
  }

  // ENOENT means there was nothing to lose yet. Anything else — bad JSON, a
  // permission error, an empty file — means the user had data we cannot read.
  const problem = primary.error && primary.error.code === 'ENOENT' ? null : 'corrupt';
  const corruptPath = problem ? await quarantine(paths.main, dir).catch(() => null) : null;

  for (const candidate of [paths.tmp, paths.bak]) {
    const copy = await tryParse(candidate);
    if (copy.state) {
      lockedDirs.delete(dir);
      // Put the recovered state back in the primary file. Without this the
      // copy stays the only readable file, and a directory that cannot be
      // written keeps being read from .bak on every start.
      await writeAtomic(paths.main, JSON.stringify(copy.state, null, 2)).catch(() => {});
      return { state: copy.state, recovered: 'backup', problem, copyPath: candidate, corruptPath };
    }
  }

  if (problem) lockedDirs.add(dir);
  return { state: emptyState(), recovered: 'none', problem, corruptPath };
}

function unlockSaves(dir) {
  lockedDirs.delete(dir);
}

/**
 * Reading records whose file the scan did not find: a deleted series folder or
 * a deleted volume. Counted for the integrity report only — nothing removes
 * them, because a folder that is only unmounted would lose its progress.
 *
 * @param {Array<{id: string, volumes: Array<{id: string}>}>} series
 */
function countOrphans(series, state) {
  const volumesById = new Map(series.map((s) => [s.id, new Set(s.volumes.map((v) => v.id))]));
  let count = 0;
  for (const [seriesId, entry] of Object.entries(state.series || {})) {
    const known = volumesById.get(seriesId) || new Set();
    for (const key of Object.keys(entry)) {
      // `seriesState` and `favorite` describe the series, not a volume.
      if (key === 'seriesState' || key === 'favorite') continue;
      if (!known.has(key)) count++;
    }
  }
  return count;
}

module.exports = { loadState, saveState, unlockSaves, emptyState, statePaths, countOrphans };
