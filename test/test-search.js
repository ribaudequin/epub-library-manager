#!/usr/bin/env node
/**
 * test/test-search.js — the grid filter.
 *
 * Plain Node: src/renderer/search.js exports its core for CommonJS, so no
 * Electron and no window.
 * Run with: npm run test:search
 */

const assert = require('assert');
const { normalize, buildIndex, matchSeries, filterSeries } = require('../src/renderer/search.js');

console.log('Search checks...');

const SERIES = [
  {
    id: 'dune',
    name: 'Dune',
    author: 'Frank Herbert',
    authors: ['Frank Herbert'],
    favorite: false,
    volumes: [
      { id: 'v1', title: 'Dune', name: 'Dune' },
      { id: 'v2', title: 'Dune Messiah', name: 'Dune Messiah' },
    ],
  },
  {
    id: 'irma',
    name: 'Irmã',
    author: 'Autora Um',
    authors: ['Autora Um'],
    favorite: false,
    // No `title`: the file name is the fallback, as on a volume without OPF.
    volumes: [{ id: 'v3', name: 'Café com Leite' }],
  },
  {
    id: 'multi',
    name: 'Colectânea',
    author: 'Primeiro Autor',
    authors: ['Primeiro Autor', 'Segundo Autor', 'Terceiro Autor'],
    favorite: true,
    volumes: [{ id: 'v4', title: 'Conto', name: 'Conto' }],
  },
];

const index = buildIndex(SERIES);

let passed = 0;
const failures = [];

function check(name, fn) {
  try {
    fn();
    passed++;
    console.log(`PASS  ${name}`);
  } catch (error) {
    failures.push({ name, error });
    console.error(`FAIL  ${name}\n      ${error.message}`);
  }
}

check('a folder name matches', () => {
  const { list } = filterSeries(index, SERIES, 'dune');
  assert.deepStrictEqual(list.map((s) => s.id), ['dune']);
});

check('a volume title matches and says which volume', () => {
  const { list, titles } = filterSeries(index, SERIES, 'messiah');
  assert.deepStrictEqual(list.map((s) => s.id), ['dune']);
  assert.strictEqual(titles.get('dune'), 'Dune Messiah');
});

check('an author from a later volume matches', () => {
  const { list, titles } = filterSeries(index, SERIES, 'terceiro');
  assert.deepStrictEqual(list.map((s) => s.id), ['multi']);
  assert.strictEqual(titles.size, 0, 'an author match is not a volume match');
});

check('accents are ignored in both directions', () => {
  assert.strictEqual(normalize('Irmã'), 'irma');
  assert.deepStrictEqual(filterSeries(index, SERIES, 'irma').list.map((s) => s.id), ['irma']);
  assert.deepStrictEqual(filterSeries(index, SERIES, 'Irmã').list.map((s) => s.id), ['irma']);
  const { titles } = filterSeries(index, SERIES, 'cafe');
  assert.strictEqual(titles.get('irma'), 'Café com Leite');
});

check('an empty query returns everything and __fav__ filters favourites', () => {
  assert.strictEqual(filterSeries(index, SERIES, '').list.length, SERIES.length);
  assert.strictEqual(filterSeries(index, SERIES, '   ').list.length, SERIES.length);
  assert.deepStrictEqual(filterSeries(index, SERIES, '__fav__').list.map((s) => s.id), ['multi']);
});

check('a series missing from the index still matches its name', () => {
  const fresh = { id: 'nova', name: 'Nova Série', authors: ['Alguém'], volumes: [] };
  assert.strictEqual(matchSeries(index, fresh, 'nova').matched, true);
  assert.strictEqual(matchSeries(index, fresh, 'nao existe').matched, false);
});

if (failures.length > 0) {
  console.error(`\n${failures.length} search check(s) failed`);
  process.exit(1);
}
console.log(`\nAll ${passed} search checks passed`);
