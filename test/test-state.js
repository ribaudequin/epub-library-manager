#!/usr/bin/env node
/**
 * test/test-state.js — the state file is the only place reading progress
 * lives, so each way it can be lost gets a test here.
 *
 * Plain Node and a temp directory: no Electron, no window, no fixture.
 * Run with: npm run test:state
 */

const assert = require('assert');
const fs = require('fs');
const fsp = require('fs/promises');
const os = require('os');
const path = require('path');
const { loadState, saveState, unlockSaves, isLocked, statePaths } = require('../src/state');

console.log('State checks...');

const SAMPLE = {
  rootPath: '/livros',
  series: { abc123: { v1: 'lido', v2: 'pendente', seriesState: 'completed' } },
};

let passed = 0;
const failures = [];

async function check(name, fn) {
  const dir = await fsp.mkdtemp(path.join(os.tmpdir(), 'epubshelf-state-'));
  try {
    await fn(dir);
    passed++;
    console.log(`PASS  ${name}`);
  } catch (error) {
    failures.push({ name, error });
    console.error(`FAIL  ${name}\n      ${error.message}`);
  } finally {
    unlockSaves(dir);
    await fsp.rm(dir, { recursive: true, force: true });
  }
}

(async () => {
  await check('a clean load returns the saved state and leaves a .bak', async (dir) => {
    await saveState(dir, SAMPLE);
    const first = await loadState(dir);
    assert.strictEqual(first.recovered, 'clean');
    assert.strictEqual(first.problem, undefined);
    assert.deepStrictEqual(first.state, SAMPLE);

    const { main, bak } = statePaths(dir);
    assert.strictEqual(await fsp.readFile(bak, 'utf8'), await fsp.readFile(main, 'utf8'));

    const bakMtime = (await fsp.stat(bak)).mtimeMs;
    await loadState(dir);
    assert.strictEqual((await fsp.stat(bak)).mtimeMs, bakMtime, 'an unchanged file is not copied again');
  });

  await check('a torn file is recovered from .bak and the broken bytes are kept', async (dir) => {
    await saveState(dir, SAMPLE);
    await loadState(dir); // writes the .bak

    const { main } = statePaths(dir);
    const raw = await fsp.readFile(main, 'utf8');
    await fsp.writeFile(main, raw.slice(0, Math.floor(raw.length / 2)), 'utf8');

    const result = await loadState(dir);
    assert.strictEqual(result.recovered, 'backup');
    assert.strictEqual(result.problem, 'corrupt');
    assert.deepStrictEqual(result.state, SAMPLE);
    assert.ok(result.corruptPath, 'the path of the kept copy is returned');
    assert.ok(fs.existsSync(result.corruptPath), 'the corrupt file is set aside, not deleted');
    assert.ok(fs.readFileSync(result.corruptPath, 'utf8').length < raw.length);

    assert.deepStrictEqual(JSON.parse(await fsp.readFile(main, 'utf8')), SAMPLE, 'the primary file is restored');
    const second = await loadState(dir);
    assert.strictEqual(second.recovered, 'clean');
    const corrupts = (await fsp.readdir(dir)).filter((name) => name.startsWith('biblioteca.corrupt-'));
    assert.strictEqual(corrupts.length, 1, 'a later start does not quarantine the file again');
  });

  await check('a valid .tmp with no main file is loaded', async (dir) => {
    const { main } = statePaths(dir);
    await fsp.writeFile(`${main}.tmp`, JSON.stringify(SAMPLE), 'utf8');

    const result = await loadState(dir);
    assert.strictEqual(result.recovered, 'backup');
    assert.deepStrictEqual(result.state, SAMPLE);
    assert.deepStrictEqual(JSON.parse(await fsp.readFile(main, 'utf8')), SAMPLE, 'the primary file is restored from .tmp');
  });

  await check('an unreadable file with no copy locks saves until unlockSaves', async (dir) => {
    const { main } = statePaths(dir);
    await fsp.writeFile(main, '{"series":', 'utf8');

    const result = await loadState(dir);
    assert.strictEqual(result.recovered, 'none');
    assert.strictEqual(result.problem, 'corrupt');

    // Locked, so nothing writes an empty state over the user's only file
    // before the notice has been shown.
    await assert.rejects(() => saveState(dir, SAMPLE), /locked/);

    unlockSaves(dir);
    await saveState(dir, SAMPLE);
    assert.deepStrictEqual(JSON.parse(await fsp.readFile(main, 'utf8')), SAMPLE);
  });

  await check('isLocked reports the lock and unlockSaves clears it', async (dir) => {
    assert.strictEqual(isLocked(dir), false, 'a fresh directory is not locked');

    const { main } = statePaths(dir);
    await fsp.writeFile(main, '{"series":', 'utf8');
    const result = await loadState(dir);
    assert.strictEqual(result.problem, 'corrupt');
    assert.strictEqual(isLocked(dir), true, 'a state that could not be recovered is locked');

    unlockSaves(dir);
    assert.strictEqual(isLocked(dir), false);
  });

  await check('a first launch returns an empty state and writes nothing', async (dir) => {
    const result = await loadState(dir);
    assert.strictEqual(result.recovered, 'none');
    assert.strictEqual(result.problem, null);
    assert.deepStrictEqual(result.state, { rootPath: null, series: {} });
    assert.deepStrictEqual(await fsp.readdir(dir), []);
  });

  await check('a save that fails mid-write leaves the previous file intact', async (dir) => {
    await saveState(dir, SAMPLE);
    const { main } = statePaths(dir);
    const before = await fsp.readFile(main, 'utf8');

    // A big payload, so a real write would have to chunk it.
    const big = { rootPath: '/grande', series: {} };
    for (let i = 0; i < 2000; i++) big.series[`serie-${i}`] = { v1: 'lido', v2: 'nao_lido' };

    const originalWriteFile = fsp.writeFile;
    fsp.writeFile = async () => {
      throw new Error('disk full');
    };
    try {
      await assert.rejects(() => saveState(dir, big), /disk full/);
    } finally {
      fsp.writeFile = originalWriteFile;
    }

    assert.strictEqual(await fsp.readFile(main, 'utf8'), before, 'the previous state survives');
    const leftovers = (await fsp.readdir(dir)).filter((name) => name.endsWith('.tmp'));
    assert.deepStrictEqual(leftovers, [], 'no temporary file is left behind');
  });

  if (failures.length > 0) {
    console.error(`\n${failures.length} state check(s) failed`);
    process.exit(1);
  }
  console.log(`\nAll ${passed} state checks passed`);
})();
