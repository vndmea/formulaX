import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const packageDir = fileURLToPath(new URL('../packages/formula-editor/', import.meta.url));
const { exports } = JSON.parse(fs.readFileSync(path.join(packageDir, 'package.json'), 'utf8'));
const toolbarSource = /(?:^|\/)src\/toolbar\//;
const toolbarMarker = /\b(?:createFormulaToolbar|createToolbarUsage|ToolbarViewSnapshot)\b|fx-toolbar__/;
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
for (const entry of ['.', './browser', './readonly']) {
  for (const format of ['import', 'require', 'types']) {
    const graph = sourcesFrom(path.resolve(packageDir, exports[entry][format]), format);
    assert.ok(!graph.some((source) => toolbarSource.test(source)), entry + ' ' + format + ' contains a toolbar module');
  }
  const cts = path.resolve(packageDir, exports[entry].require.replace(/\.cjs$/, '.d.cts'));
  assert.ok(!sourcesFrom(cts, 'types').some((source) => toolbarSource.test(source)), entry + ' has toolbar CJS types');
  console.log('[pass] ' + entry + ' has no toolbar dependency in ESM, CommonJS or declarations.');
}
for (const format of ['import', 'require']) {
  const graph = sourcesFrom(path.resolve(packageDir, toolbar[format]), format);
  for (const source of ['index.ts', 'catalog.ts', 'renderer.ts', 'renderer-style.ts', 'usage.ts']) {
    assert.ok(graph.some((entry) => entry.endsWith('/src/toolbar/' + source)), 'toolbar ' + format + ' missing ' + source);
  }
}
for (const declaration of [toolbar.types, toolbar.require.replace(/\.cjs$/, '.d.cts')]) {
  assert.match(fs.readFileSync(path.resolve(packageDir, declaration), 'utf8'), /\bcreateFormulaToolbar\b/);
}
console.log('[pass] ./toolbar publishes its renderer, styles, catalog, counter and public declarations.');
