import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import ts from 'typescript';

const packageDir = fileURLToPath(new URL('../packages/formula-editor/', import.meta.url));
const { exports } = JSON.parse(fs.readFileSync(path.join(packageDir, 'package.json'), 'utf8'));
const toolbarSource = /(?:^|\/)src\/toolbar\//;
const toolbarMarker = /\b(?:createFormulaToolbar|createToolbarUsage|ToolbarViewSnapshot)\b|fx-toolbar__/;
const baselineSizes = {
  // Unique local ESM files in the frozen ca0dd63 package, summed individually.
  '.': [254043, 56832],
  './browser': [446922, 101867],
  './readonly': [339227, 77520],
  './layout': [239655, 55550],
};

function reportSize(entry, files) {
  let bytes = 0;
  let gzip = 0;
  for (const file of files) {
    const content = fs.readFileSync(file);
    bytes += content.length;
    gzip += gzipSync(content).length;
  }
  const [baselineBytes, baselineGzip] = baselineSizes[entry];
  console.log(entry + ' reachable ESM bytes (raw / gzip): ' + bytes + ' / ' + gzip +
    ' (baseline: ' + baselineBytes + ' / ' + baselineGzip + ').');
}

const sources = (file) => JSON.parse(fs.readFileSync(file + '.map', 'utf8')).sources;

function sourcesFrom(file, format, visited = new Set()) {
  if (visited.has(file)) return [];
  visited.add(file);
  const text = fs.readFileSync(file, 'utf8');
  const imports = format === 'require'
    ? [...text.matchAll(/\brequire\(["']([^"']+)["']\)/g)].map((match) => match[1])
    : ts.preProcessFile(text, true).importedFiles.map(({ fileName }) => fileName);

  const entries = format === 'types' ? [file] : sources(file);
  if (format === 'types') {
    assert.doesNotMatch(text, toolbarMarker, 'old declaration graph includes toolbar names at ' + file);
  } else if (!entries.some((source) => toolbarSource.test(source.replaceAll('\\', '/')))) {
    assert.doesNotMatch(text, toolbarMarker, 'old or shared runtime chunk includes toolbar code at ' + file);
  }
  for (const dependency of imports) {
    if (!dependency.startsWith('.')) continue;
    const local = format === 'types'
      ? dependency.replace(/\.m?js$/, '.d.ts').replace(/\.cjs$/, '.d.cts')
      : dependency;
    entries.push(...sourcesFrom(path.resolve(path.dirname(file), local), format, visited));
  }
  return entries.map((entry) => entry.replaceAll('\\', '/'));
}

const toolbar = exports['./toolbar'];
assert.deepEqual(Object.keys(toolbar).sort(), ['import', 'require', 'types']);
for (const entry of ['.', './browser', './readonly', './layout']) {
  for (const format of ['import', 'require', 'types']) {
    const visited = new Set();
    const graph = sourcesFrom(path.resolve(packageDir, exports[entry][format]), format, visited);
    if (format === 'import') reportSize(entry, visited);
    assert.ok(!graph.some((source) => toolbarSource.test(source)), entry + ' ' + format + ' contains a toolbar module');
  }
  const cts = path.resolve(packageDir, exports[entry].require.replace(/\.cjs$/, '.d.cts'));
  assert.ok(!sourcesFrom(cts, 'types').some((source) => toolbarSource.test(source)), entry + ' has toolbar CJS types');
  console.log('[pass] ' + entry + ' has no toolbar dependency in ESM, CommonJS or declarations.');
}
for (const format of ['import', 'require']) {
  const graph = sourcesFrom(path.resolve(packageDir, toolbar[format]), format);
  for (const source of ['index.ts', 'catalog.ts', 'renderer.ts', 'renderer-style.ts', 'usage.ts', 'presets.ts', 'preset-panel.ts']) {
    assert.ok(graph.some((entry) => entry.endsWith('/src/toolbar/' + source)), 'toolbar ' + format + ' missing ' + source);
  }
}
for (const declaration of [toolbar.types, toolbar.require.replace(/\.cjs$/, '.d.cts')]) {
  assert.match(fs.readFileSync(path.resolve(packageDir, declaration), 'utf8'), /\bcreateFormulaToolbar\b/);
}
console.log('[pass] ./toolbar publishes its renderer, styles, catalog, counter and public declarations.');

const importProbe = String.raw`
  import { createRequire } from 'node:module';
  import { pathToFileURL } from 'node:url';
  for (const name of ['window', 'document', 'localStorage', 'fetch']) {
    Object.defineProperty(globalThis, name, { get() { throw Error('Unexpected access to ' + name); } });
  }
  const esm = await import(pathToFileURL(process.argv[1]).href);
  const cjs = createRequire(import.meta.url)(process.argv[2]);
  for (const exports of [esm, cjs]) {
    if (typeof exports.createFormulaToolbar !== 'function' || typeof exports.createApiPresetStorage !== 'function') {
      throw new Error('Missing toolbar public exports');
    }
  }
`;
execFileSync(process.execPath, [
  '--input-type=module', '-e', importProbe,
  path.resolve(packageDir, toolbar.import), path.resolve(packageDir, toolbar.require),
]);
console.log('[pass] Importing ./toolbar does not access DOM, localStorage or the network.');
