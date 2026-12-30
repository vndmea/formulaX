import { strict as assert } from 'node:assert';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import process from 'node:process';
import { URL } from 'node:url';

const fonts = new URL('../fonts/', import.meta.url);
const metrics = JSON.parse(readFileSync(new URL('../src/katex-metrics.json', import.meta.url), 'utf8'));
const manifest = JSON.parse(readFileSync(new URL('manifest.json', fonts), 'utf8'));
const releaseIntegrity = 'sha512-jG8uKntjSEcm2EpQOh0XturpPuuC9r3Sq5HLHdsFdWZT27E672SF19QEi+of0/YeOy15lDgRhKvr5614uRrEfA==';
const originalCatalog = 'cf8b85808fb46a3edecce230da72cb4cffa4bb4d23ac4fe47f78b11a99044c70';
const oflTextHash = 'ebc109078c06f79af74cf2b27454c262830d12a65749f0e2bf25d1ac1db7a02a';
const hash = value => createHash('sha256').update(value).digest('hex');

assert.equal(manifest.integrity, releaseIntegrity);
assert.equal(manifest.version, '0.19.1');
assert.equal(manifest.faces.length, 20);
assert.equal(metrics.faces.length, 20);
assert.equal(manifest.faces.reduce((length, face) => length + face.bytes, 0), 259792);
assert.deepEqual(
  readdirSync(fonts).filter(name => name.endsWith('.woff2')).sort(),
  manifest.faces.map(face => face.fileName).sort(),
);
const catalog = manifest.faces.map(face => face.fileName + ' ' + face.bytes + ' ' + face.sha256 + '\n').join('');
assert.equal(hash(catalog), originalCatalog, 'font catalog differs from the KaTeX release');
const notice = readFileSync(new URL('NOTICE.txt', fonts), 'utf8');
const ofl = readFileSync(new URL('OFL.txt', fonts), 'utf8').replace(/\r\n/gu, '\n');
const bodyStart = ofl.indexOf('-----------------------------------------------------------');
assert.ok(bodyStart >= 0, 'OFL body is missing');
assert.equal(hash(ofl.slice(bodyStart)), oflTextHash, 'OFL text differs from its authoritative body');
assert.ok(ofl.includes('Design Science, Inc.') && ofl.includes('Khan Academy'));

for (const { fileName, sha256, bytes, reservedFontName } of manifest.faces) {
  const font = readFileSync(new URL(fileName, fonts));
  assert.equal(font.subarray(0, 4).toString('ascii'), 'wOF2', fileName);
  assert.equal(font.length, bytes, fileName);
  assert.equal(hash(font), sha256, fileName);
  const compiled = metrics.faces.find(face => face.fileName === fileName);
  assert.equal(compiled?.sha256, sha256, 'metrics use a different font: ' + fileName);
  assert.equal(compiled?.license, 'OFL-1.1', fileName);
  assert.ok(notice.includes(fileName + '\n') || notice.includes(fileName + '\r\n'), fileName);
  assert.ok(notice.includes('with Reserved Font Name ' + reservedFontName + '.'), fileName);
  assert.ok(ofl.includes(reservedFontName), fileName);
}

if (process.argv.length > 2) {
  assert.ok(process.argv.length === 4 && process.argv[2] === '--tarball', 'expected --tarball <original npm archive>');
  const tarball = readFileSync(process.argv[3]);
  assert.equal('sha512-' + createHash('sha512').update(tarball).digest('base64'), releaseIntegrity);
}
process.stdout.write('KaTeX 0.19.1: 20 original WOFF2, their measurements and OFL notices verified.\n');
