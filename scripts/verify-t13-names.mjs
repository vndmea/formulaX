import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const transition = new RegExp(['-', 'ckeditor5.?', 'formula.?', 'formulax.?'].map((prefix) => prefix + 'next').join('|'), 'iu');
const legacy = ['data-formula', 'next'].join('-');
const reader = 'packages/formula-editor/src/host/html.ts';
const tracked = execFileSync('git', ['ls-files', '-z'], { encoding: 'utf8' }).split('\0').filter(Boolean);
const activeText = /\.(?:[cm]?[jt]sx?|json|ya?ml|html|xml|css|scss|toml|ps1|sh|lock|py|ini|cfg)$/iu;
const activeDotfiles = /(?:^|\/)(?:\.[^/]+|[^/.]+)$/u;
const entries = [
  ['host', 'openHostModal openHostNumberedModal createHostDialogs createHostCodec isValidId htmlViewMatchers decodeHtml encodeHtml decodeRefHtml encodeRefHtml normalizeIds planPaste refLabel',
    'openFormulaHostModal openFormulaHostNumberedModal createFormulaHostDialogs validFormulaId formulaHtmlViewMatchers decodeFormulaHtml encodeFormulaHtml decodeFormulaReferenceHtml encodeFormulaReferenceHtml normalizeFormulaIds planFormulaPaste referenceLabel'],
  ['readonly', 'render mountReadonly', 'renderFormula mountReadonlyFormula'],
  ['toolbar', 'createToolbar', 'createFormulaToolbar'],
  ['numbering', 'formatRef mountRef scanAndBindRefs', 'formatFormulaRef mountFormulaRef'],
];
const findings = [];
for (const file of tracked) {
  if (file.startsWith('archive/') || file.startsWith('docs/')) continue;
  if (transition.test(file)) findings.push(file);
  if (!existsSync(file) || (!activeText.test(file) && !activeDotfiles.test(file))) continue;
  const text = readFileSync(file, 'utf8');
  let lineNumber = 0;
  for (const line of text.split(/\r?\n/u)) {
    lineNumber += 1;
    if (file === reader && line === "const legacyFormulaAttribute = '" + legacy + "';") continue;
    if (transition.test(line)) findings.push(file + ':' + lineNumber);
  }
}
assert.deepEqual(findings, [], 'Transition markers in the active repository tree');

const require = createRequire(import.meta.url);
for (const [entry, newNames, oldNames] of entries) {
  const dir = resolve('packages/formula-editor/dist');
  const esm = await import(pathToFileURL(resolve(dir, entry + '.js')).href);
  const cjs = require(resolve(dir, entry + '.cjs'));
  for (const name of newNames.split(' ')) {
    assert.equal(typeof esm[name], 'function', entry + ' ESM ' + name);
    assert.equal(typeof cjs[name], 'function', entry + ' CJS ' + name);
  }
  for (const name of oldNames.split(' ')) {
    assert.ok(!(name in esm), entry + ' old ESM ' + name);
    assert.ok(!(name in cjs), entry + ' old CJS ' + name);
  }
}
console.log('Active tracked tree and ESM/CommonJS export names verified.');
