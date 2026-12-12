#!/usr/bin/env node
/**
 * Syntax gate for CI.
 *
 * The project has no type check. This is the cheap guard that replaces the old
 * `npm run typecheck || true` step, which pointed at a script that never
 * existed and was masked by `|| true` on every run.
 *
 * It parses every .js file under src/ and test/ with vm.Script, which uses the
 * same CommonJS parser Node uses for these files. An ESM file (import/export)
 * would fail here on purpose: the project has none, and adding one is a change
 * that should be noticed.
 *
 * Run with: npm run check:syntax
 */

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const ROOTS = ['src', 'test'];
const SKIP_DIRS = new Set(['node_modules', '.git']);

function* walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (SKIP_DIRS.has(entry.name)) continue;
      yield* walk(path.join(dir, entry.name));
    } else if (entry.isFile() && entry.name.endsWith('.js')) {
      yield path.join(dir, entry.name);
    }
  }
}

console.log('Syntax check...');

const failures = [];
let checked = 0;

for (const dir of ROOTS) {
  const abs = path.join(ROOT, dir);
  if (!fs.existsSync(abs)) continue;
  for (const file of walk(abs)) {
    const source = fs.readFileSync(file, 'utf8');
    try {
      new vm.Script(source, { filename: file });
      checked++;
    } catch (err) {
      failures.push({ file: path.relative(ROOT, file), message: err.message });
    }
  }
}

for (const failure of failures) {
  console.error(`ERROR: ${failure.file}\n  ${failure.message}`);
}

if (failures.length > 0) {
  console.error(`\n${failures.length} file(s) failed to parse (${checked} ok)`);
  process.exit(1);
}

console.log(`Syntax OK: ${checked} file(s) parsed`);
