#!/usr/bin/env node
/**
 * test/test-transfer.js — export and import of the reading data.
 *
 * Plain Node, a temp directory for the backup prune: no Electron, no window.
 * Run with: npm run test:transfer
 */

const assert = require('assert');
const fsp = require('fs/promises');
const os = require('os');
const path = require('path');
const {
  KIND,
  EXPORT_VERSION,
  buildExportView,
  parseImport,
  mergeState,
  pruneImportBackups,
  importBackupName,
} = require('../src/transfer');

console.log('Transfer checks...');

const SERIES = [
  {
    id: 'a1',
    name: 'Dune',
    volumes: [
      { id: 'a1v1', name: 'Dune 01' },
      { id: 'a1v2', name: 'Dune 02' },
    ],
  },
  { id: 'b1', name: 'Irmã', volumes: [{ id: 'b1v1', name: 'Irmã 01' }] },
];

const emptyState = () => ({ rootPath: '/livros', series: {} });

const payloadOf = (state) => buildExportView(SERIES, state, { exportedAt: '2026-12-14T00:00:00.000Z' });

let passed = 0;
const failures = [];

async function check(name, fn) {
  try {
    await fn();
    passed++;
    console.log(`PASS  ${name}`);
  } catch (error) {
    failures.push({ name, error });
    console.error(`FAIL  ${name}\n      ${error.message}`);
  }
}

(async () => {
  await check('an export holds only the series the state file knows', async () => {
    const payload = payloadOf({ rootPath: '/livros', series: { a1: { a1v1: 'lido' } } });
    assert.strictEqual(payload.kind, KIND);
    assert.strictEqual(payload.version, EXPORT_VERSION);
    assert.strictEqual(payload.rootPath, '/livros');
    assert.strictEqual(payload.exportedAt, '2026-12-14T00:00:00.000Z');
    assert.deepStrictEqual(payload.series.map((s) => s.name), ['Dune'], 'Irmã has no state, so it is absent');
  });

  await check('a volume set back to nao_lido is exported, an unset one is not', async () => {
    const payload = payloadOf({ rootPath: '/livros', series: { a1: { a1v1: 'nao_lido', seriesState: 'completed' } } });
    assert.deepStrictEqual(payload.series[0].volumes, [{ name: 'Dune 01', status: 'nao_lido' }]);
    assert.strictEqual(payload.series[0].seriesState, 'completed');
    assert.strictEqual('favorite' in payload.series[0], false, 'an absent favourite is not invented');
  });

  await check('an empty state exports a valid file with no series', async () => {
    const payload = payloadOf(emptyState());
    assert.deepStrictEqual(payload.series, []);
    const parsed = parseImport(JSON.stringify(payload));
    assert.ok(parsed.payload, `a file this app wrote must parse: ${parsed.error}`);
  });

  await check('an import into an empty state writes every status, state and favourite', async () => {
    const payload = {
      kind: KIND,
      version: 1,
      series: [
        { name: 'Dune', seriesState: 'completed', favorite: true, volumes: [{ name: 'Dune 01', status: 'lido' }] },
      ],
    };
    const { state, stats } = mergeState(emptyState(), payload, SERIES);
    assert.deepStrictEqual(state.series.a1, { seriesState: 'completed', favorite: true, a1v1: 'lido' });
    assert.deepStrictEqual(stats, { series: 1, volumes: 1, missing: 0, skipped: 0 });
  });

  await check('a series or volume the file does not name keeps its state', async () => {
    const before = { rootPath: '/livros', series: { a1: { a1v1: 'lido', a1v2: 'pendente' }, b1: { b1v1: 'lido' } } };
    const payload = { kind: KIND, version: 1, series: [{ name: 'Dune', volumes: [{ name: 'Dune 01', status: 'lido' }] }] };
    const { state } = mergeState(before, payload, SERIES);
    assert.strictEqual(state.series.a1.a1v2, 'pendente', 'the unmentioned volume is untouched');
    assert.strictEqual(state.series.b1.b1v1, 'lido', 'the unmentioned series is untouched');
    assert.strictEqual(before.series.a1.a1v2, 'pendente', 'the input state is not mutated');
  });

  await check('the file wins on a conflict', async () => {
    const before = { rootPath: '/livros', series: { a1: { a1v1: 'lido' } } };
    const payload = { kind: KIND, version: 1, series: [{ name: 'Dune', volumes: [{ name: 'Dune 01', status: 'pendente' }] }] };
    const { state } = mergeState(before, payload, SERIES);
    assert.strictEqual(state.series.a1.a1v1, 'pendente');
  });

  await check('a series only in the file is counted missing and is not created', async () => {
    const payload = { kind: KIND, version: 1, series: [{ name: 'Série fantasma', volumes: [{ name: 'x', status: 'lido' }] }] };
    const { state, stats } = mergeState(emptyState(), payload, SERIES);
    assert.strictEqual(stats.missing, 1);
    assert.deepStrictEqual(state.series, {}, 'no ghost entry is written');
  });

  await check('an unknown status is skipped and the rest still lands', async () => {
    const payload = {
      kind: KIND,
      version: 1,
      series: [{ name: 'Dune', volumes: [{ name: 'Dune 01', status: 'lido' }, { name: 'Dune 02', status: 'lixo' }] }],
    };
    const { state, stats } = mergeState(emptyState(), payload, SERIES);
    assert.deepStrictEqual(stats, { series: 1, volumes: 1, missing: 0, skipped: 1 });
    assert.strictEqual(state.series.a1.a1v1, 'lido');
    assert.strictEqual('a1v2' in state.series.a1, false);
  });

  await check('parseImport rejects every file it did not write', async () => {
    assert.strictEqual(parseImport('{oops').error, 'invalid-json');
    assert.strictEqual(parseImport('{"kind":"outra","version":1,"series":[]}').error, 'invalid-format');
    assert.strictEqual(parseImport(JSON.stringify({ kind: KIND, version: 2, series: [] })).error, 'newer-version');
    assert.strictEqual(parseImport('[]').error, 'invalid-format');
    assert.strictEqual(parseImport(JSON.stringify({ kind: KIND, version: 1 })).error, 'invalid-format');
  });

  await check('the same library at another root imports through its names', async () => {
    const otherRoot = [
      { id: 'zz1', name: 'Dune', volumes: [{ id: 'zz1v1', name: 'Dune 01' }] },
      { id: 'zz2', name: 'Irmã', volumes: [{ id: 'zz2v1', name: 'Irmã 01' }] },
    ];
    const payload = payloadOf({ rootPath: '/home/ana/Livros', series: { a1: { a1v1: 'lido' }, b1: { b1v1: 'pendente' } } });
    const { state, stats } = mergeState({ rootPath: '/home/ana/Livros', series: {} }, payload, otherRoot);
    assert.deepStrictEqual(stats, { series: 2, volumes: 2, missing: 0, skipped: 0 });
    assert.strictEqual(state.series.zz1.zz1v1, 'lido');
    assert.strictEqual(state.series.zz2.zz2v1, 'pendente');
  });

  await check('pruneImportBackups keeps the newest five', async () => {
    const dir = await fsp.mkdtemp(path.join(os.tmpdir(), 'epubshelf-transfer-'));
    try {
      const names = [];
      for (let i = 1; i <= 7; i++) {
        const name = importBackupName(new Date(2026, 11, 14, 10, 0, i));
        names.push(name);
        await fsp.writeFile(path.join(dir, name), '{}', 'utf8');
      }
      await fsp.writeFile(path.join(dir, 'biblioteca.json'), '{}', 'utf8');

      const removed = await pruneImportBackups(dir, 5);
      assert.deepStrictEqual(removed, names.slice(0, 2), 'the two oldest go');

      const left = (await fsp.readdir(dir)).filter((n) => n.startsWith('biblioteca.before-import-')).sort();
      assert.deepStrictEqual(left, names.slice(2), 'the five newest stay');
      assert.ok((await fsp.readdir(dir)).includes('biblioteca.json'), 'nothing else is touched');
    } finally {
      await fsp.rm(dir, { recursive: true, force: true });
    }
  });

  if (failures.length > 0) {
    console.error(`\n${failures.length} transfer check(s) failed`);
    process.exit(1);
  }
  console.log(`\nAll ${passed} transfer checks passed`);
})();
