import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import ts from 'typescript';

const directory = fileURLToPath(new URL('../packages/formula-editor', import.meta.url));
const { exports } = JSON.parse(readFileSync(path.join(directory, 'package.json'), 'utf8'));
const coordinatorFile = /(?:^|\/)src\/numbering\/(?:coordinator|refs|index)\.ts$/u;
const coordinatorApi = /\b(?:createNumberingCoordinator|mountFormulaRef|scanAndBindRefs)\b/u;

function verifyGraph(file, format, seen = new Set()) {
  if (seen.has(file)) return;
  seen.add(file);
  const source = readFileSync(file, 'utf8');
  if (format === 'types') {
    assert.doesNotMatch(source, coordinatorApi, file);
  } else {
    const { sources } = JSON.parse(readFileSync(file + '.map', 'utf8'));
    assert.ok(!sources.some((entry) => coordinatorFile.test(entry.replaceAll('\\', '/'))), file);
  }
  const imports = format === 'require'
    ? [...source.matchAll(/\brequire\(["']([^"']+)["']\)/gu)].map((entry) => entry[1])
    : ts.preProcessFile(source, true).importedFiles.map((entry) => entry.fileName);
  for (const entry of imports.filter((specifier) => specifier.startsWith('.'))) {
    const dependency = format === 'types'
      ? entry.replace(/\.js$/u, '.d.ts').replace(/\.cjs$/u, '.d.cts')
      : entry;
    verifyGraph(path.resolve(path.dirname(file), dependency), format, seen);
  }
}

function entryFiles(entry) {
  const { import: esm, require: cjs, types } = exports[entry];
  if (typeof esm === 'object') {
    return { esm: esm.default, cjs: cjs.default, types: esm.types, cts: cjs.types };
  }
  return { esm, cjs, types, cts: cjs.replace(/\.cjs$/u, '.d.cts') };
}

const untiedEntries = ['.', './layout', './browser', './readonly', './toolbar', './numbering/core'];
for (const entry of untiedEntries) {
  const { esm, cjs, types, cts } = entryFiles(entry);
  verifyGraph(path.join(directory, esm), 'import');
  verifyGraph(path.join(directory, cjs), 'require');
  for (const declaration of [types, cts]) verifyGraph(path.join(directory, declaration), 'types');
}
console.log('Numbering DOM bindings are isolated from the four default entries, toolbar, and numbering core.');

const pure = entryFiles('./numbering/core');
const bound = entryFiles('./numbering');
const program = ts.createProgram([pure.types, pure.cts].map((file) => path.join(directory, file)), {
  noEmit: true, strict: true, lib: ['lib.es2022.d.ts'], types: [],
  target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.NodeNext, moduleResolution: ts.ModuleResolutionKind.NodeNext,
});
const errors = ts.getPreEmitDiagnostics(program).map((error) => ts.flattenDiagnosticMessageText(error.messageText, '\n'));
assert.deepEqual(errors, [], 'Numbering core declarations must compile without DOM types.');
for (const file of [bound.types, bound.cts]) {
  const declaration = readFileSync(path.join(directory, file), 'utf8');
  for (const name of ['createNumberingCoordinator', 'mountFormulaRef', 'scanAndBindRefs']) {
    assert.ok(declaration.includes(name), file + ' missing ' + name);
  }
}

for (const name of ['window', 'document', 'localStorage', 'fetch']) {
  Object.defineProperty(globalThis, name, { get() { throw new Error('Unexpected access to ' + name); } });
}
const require = createRequire(import.meta.url);
for (const core of [await import(pathToFileURL(path.join(directory, pure.esm))), require(path.join(directory, pure.cjs))]) {
  const number = core.computeFormulaNumbering([{ id: 'eq', latex: 'x=1', display: 'block' }], { startNumber: 3 });
  assert.equal(number.entries[0].primary.text, '(3)');
}
for (const dom of [await import(pathToFileURL(path.join(directory, bound.esm))), require(path.join(directory, bound.cjs))]) {
  for (const name of ['createNumberingCoordinator', 'mountFormulaRef', 'scanAndBindRefs']) assert.equal(typeof dom[name], 'function');
}
console.log('Numbering ESM and CJS exports, strict DOM-free declarations, and headless computation all passed.');