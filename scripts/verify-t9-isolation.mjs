import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const root = fileURLToPath(new URL('..', import.meta.url));
const forbidden = /@formulaxjs\/formula-fonts|\.woff2\b|KaTeX_[\w-]+|katex-metrics\.json/i;

function checkGraph(file, dist, allowHost, seen = new Set()) {
  if (seen.has(file)) return;
  seen.add(file);
  const relative = path.relative(dist, file);
  assert.ok(!path.isAbsolute(relative) && relative.split(path.sep)[0] !== '..',
    'runtime import outside package dist: ' + file);
  const source = fs.readFileSync(file, 'utf8');
  assert.doesNotMatch(source, forbidden, file);
  const map = file + '.map';
  if (fs.existsSync(map)) {
    const contents = fs.readFileSync(map, 'utf8');
    assert.doesNotMatch(contents, forbidden, map);
    if (!allowHost) {
      for (const source of JSON.parse(contents).sources) {
        assert.doesNotMatch(source, /(?:^|\/)src\/host\//u, file);
      }
    }
  }
  const imports = ts.preProcessFile(source, true, true).importedFiles.map(({ fileName }) => fileName);
  const declaration = /\.d\.c?ts$/u.test(file);
  for (const dependency of imports) {
    if (!dependency.startsWith('.')) continue;
    const local = declaration
      ? dependency.replace(/\.js$/u, '.d.ts').replace(/\.cjs$/u, '.d.cts')
      : dependency;
    checkGraph(path.resolve(path.dirname(file), local), dist, allowHost, seen);
  }
}

for (const [name, entries] of [
  ['formula-editor', ['.', './browser', './readonly', './toolbar', './layout', './numbering', './numbering/core', './host']],
  ['ckeditor5', ['.']],
  ['tiptap', ['.']],
  ['tinymce', ['.']],
]) {
  const dir = path.join(root, 'packages', name);
  const info = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8'));
  const dist = path.join(dir, 'dist');
  for (const entry of entries) {
    const exports = info.exports[entry];
    for (const format of ['import', 'require']) {
      const target = exports[format];
      const runtime = typeof target === 'string' ? target : target.default;
      const declaration = typeof target === 'object' ? target.types : format === 'import'
        ? exports.types : runtime.replace(/\.cjs$/u, '.d.cts');
      const allowHost = name !== 'formula-editor' || entry === './host';
      checkGraph(path.resolve(dir, runtime), dist, allowHost);
      checkGraph(path.resolve(dir, declaration), dist, allowHost);
    }
    console.log('[pass] ' + name + ' ' + entry + ' has no font pack, assets or tables.');
  }
  if (info.unpkg) checkGraph(path.resolve(dir, info.unpkg), dist, true);
}

const example = String.raw`
  for (const name of ['window', 'document', 'fetch']) {
    Object.defineProperty(globalThis, name, { get() { throw Error('Unexpected access to ' + name); } });
  }
  const { parseLatex } = await import('./packages/formula-editor/dist/index.js');
  const { layoutFormula } = await import('./packages/formula-editor/dist/layout.js');
  const { createKaTeXFontPack } = await import('./packages/formula-fonts/dist/index.js');
  const { provider } = createKaTeXFontPack({ resolveUrl: (file) => './fonts/' + file });
  const result = parseLatex('f(y)+\\frac{1}{g_i}+\\mathbb{R}');
  if (!result.ok) throw Error('Invalid deterministic layout fixture');
  const layout = layoutFormula(result.doc, { fontProvider: provider, fontSize: 56 });
  if (layout.faceIds.length < 2) throw Error('Expected multiple used faces');
  console.log(JSON.stringify(layout, (_, value) => {
    if (typeof value === 'number' && !Number.isFinite(value)) throw Error('Non-finite layout geometry');
    return value;
  }));
`;
const layout = () => execFileSync(process.execPath, ['--input-type=module', '-e', example], { cwd: root });
assert.ok(layout().equals(layout()), 'layout differs across processes');
console.log('[pass] independent Node processes produce identical layout with DOM and fetch forbidden.');
