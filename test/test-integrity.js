#!/usr/bin/env node
/**
 * test/test-integrity.js — the integrity report of a scan.
 *
 * Plain Node plus a temp fixture: three series, one broken file, one volume
 * without a cover and one series with two authors. No Electron.
 * Run with: npm run test:integrity
 */

const assert = require('assert');
const fs = require('fs');
const fsp = require('fs/promises');
const os = require('os');
const path = require('path');
const AdmZip = require('adm-zip');
const { Jimp } = require('jimp');
const { scanLibrary } = require('../src/library');
const { countOrphans, statePaths } = require('../src/state');

console.log('Integrity checks...');

// A PNG Jimp can decode: the scan reads covers with Jimp, so a fake signature
// would count as a missing cover and hide a real regression. Jimp writes it, so
// the fixture cannot drift from what the decoder accepts.
async function makePng() {
  const img = new Jimp({ width: 8, height: 12, color: 0xcc3344ff });
  return img.getBuffer('image/png');
}

const OPF = (title, author, withCover) => `<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="id">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:title>${title}</dc:title>
    <dc:creator>${author}</dc:creator>
  </metadata>
  <manifest>
    ${withCover ? '<item id="cover-img" href="cover.png" media-type="image/png" properties="cover-image"/>' : ''}
  </manifest>
  <spine></spine>
</package>`;

function writeEpub(file, png, { title, author, withCover = true }) {
  const zip = new AdmZip();
  zip.addFile('mimetype', Buffer.from('application/epub+zip'));
  zip.addFile('content.opf', Buffer.from(OPF(title, author, withCover)));
  if (withCover) zip.addFile('cover.png', png);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  zip.writeZip(file);
}

async function buildFixture(root, png) {
  writeEpub(path.join(root, 'Alpha', 'vol 01.epub'), png, { title: 'Alpha One', author: 'Author A' });
  writeEpub(path.join(root, 'Alpha', 'vol 02.epub'), png, { title: 'Alpha Two', author: 'Author B' });
  fs.mkdirSync(path.join(root, 'Broken'), { recursive: true });
  fs.writeFileSync(path.join(root, 'Broken', 'vol 01.epub'), Buffer.alloc(0));
  writeEpub(path.join(root, 'No cover', 'vol 01.epub'), png, { title: 'No Cover', author: 'Author C', withCover: false });
  fs.mkdirSync(path.join(root, 'Empty'), { recursive: true }); // no .epub: not a series
}

let passed = 0;
const failures = [];

async function check(name, fn) {
  const dir = await fsp.mkdtemp(path.join(os.tmpdir(), 'epubshelf-integrity-'));
  try {
    await fn(dir);
    passed++;
    console.log(`PASS  ${name}`);
  } catch (error) {
    failures.push({ name, error });
    console.error(`FAIL  ${name}\n      ${error.message}`);
  } finally {
    await fsp.rm(dir, { recursive: true, force: true });
  }
}

(async () => {
  const libDir = path.join(os.tmpdir(), `epubshelf-lib-${process.pid}`);
  const coversDir = path.join(os.tmpdir(), `epubshelf-covers-${process.pid}`);
  await fsp.rm(libDir, { recursive: true, force: true });
  await fsp.rm(coversDir, { recursive: true, force: true });
  await fsp.mkdir(coversDir, { recursive: true });
  const png = await makePng();
  await buildFixture(libDir, png);

  let scan = await scanLibrary(libDir, coversDir);

  await check('a zero-byte epub counts as unreadable and the series stays listed', async () => {
    assert.ok(Array.isArray(scan.series), 'the scan returns a series list');
    assert.strictEqual(scan.series.length, 3, 'only folders with .epub files are series');
    const broken = scan.series.find((s) => s.name === 'Broken');
    assert.ok(broken, 'the broken series is still shown');
    assert.strictEqual(broken.volumeCount, 1);
    assert.strictEqual(broken.volumes[0].error, 'unreadable');
    assert.strictEqual(scan.problems.unreadable.length, 1);
    assert.ok(scan.problems.unreadable[0].includes('Broken'), 'the report names the file');
  });

  await check('a volume with no extractable cover is counted, not called broken', async () => {
    assert.strictEqual(scan.problems.missingCover, 1);
    const noCover = scan.series.find((s) => s.name === 'No cover');
    assert.strictEqual(noCover.volumes[0].error, 'no-cover');
    assert.strictEqual(noCover.cover, null);
  });

  await check('a readable volume with a cover is not reported', async () => {
    const alpha = scan.series.find((s) => s.name === 'Alpha');
    assert.strictEqual(alpha.volumes[0].error, null);
    assert.ok(alpha.cover, 'the first volume cover is used for the series');
    assert.ok(fs.existsSync(alpha.cover), 'the cover was written to the cache folder');
  });

  await check('a mixed-author series keeps every author and the first one', async () => {
    const alpha = scan.series.find((s) => s.name === 'Alpha');
    assert.deepStrictEqual(alpha.authors, ['Author A', 'Author B']);
    assert.strictEqual(alpha.author, 'Author A', 'the card and header keep the first author');
    assert.strictEqual(scan.problems.unreadable.length, 1, 'authors do not add problems');
  });

  await check('a deleted volume leaves one orphan and the scan writes nothing', async (dir) => {
    const alpha = scan.series.find((s) => s.name === 'Alpha');
    const deletedId = alpha.volumes[1].id;
    const stateFile = statePaths(dir).main;
    const state = { rootPath: libDir, series: { [alpha.id]: { [deletedId]: 'lido', seriesState: 'completed' } } };
    await fsp.writeFile(stateFile, JSON.stringify(state, null, 2));
    const before = await fsp.readFile(stateFile, 'utf8');

    // The volume the state still points at is removed from disk.
    await fsp.unlink(path.join(libDir, 'Alpha', 'vol 02.epub'));
    const after = await scanLibrary(libDir, coversDir);

    assert.strictEqual(await fsp.readFile(stateFile, 'utf8'), before, 'a scan never writes to biblioteca.json');
    const updated = after.series.find((s) => s.name === 'Alpha');
    assert.strictEqual(countOrphans(after.series, state), 1, 'the removed volume is one orphan');
    assert.deepStrictEqual(updated.authors, ['Author A'], 'the series now has one author');
    // Warm cover cache: the metadata sidecar must keep the title and author,
    // or every rescan would show file names and no authors.
    assert.strictEqual(updated.volumes[0].title, 'Alpha One');
    assert.strictEqual(updated.volumes.some((v) => v.id === deletedId), false);
  });

  await fsp.rm(libDir, { recursive: true, force: true });
  await fsp.rm(coversDir, { recursive: true, force: true });

  if (failures.length > 0) {
    console.error(`\n${failures.length} integrity check(s) failed`);
    process.exit(1);
  }
  console.log(`\nAll ${passed} integrity checks passed`);
})();
