import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createRequire, syncBuiltinESMExports } from 'node:module';
import net from 'node:net';
import http from 'node:http';
import https from 'node:https';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import ts from 'typescript';

const require = createRequire(import.meta.url);
const entries = {
  '@formulaxjs/formula-editor': ['formula-editor', '.'],
  '@formulaxjs/formula-editor/layout': ['formula-editor', './layout'],
  '@formulaxjs/formula-editor/numbering/core': ['formula-editor', './numbering/core'],
  '@formulaxjs/formula-editor/svg': ['formula-editor', './svg'],
  '@formulaxjs/formula-editor/mathml': ['formula-editor', './mathml'],
  '@formulaxjs/formula-fonts': ['formula-fonts', '.'],
  '@formulaxjs/ai-tools': ['ai-tools', '.'],
};

function getExport(name, condition, field) {
  const [pkg, subpath] = entries[name];
  const pkgDir = resolve('packages', pkg);
  const manifest = JSON.parse(readFileSync(resolve(pkgDir, 'package.json'), 'utf8'));
  const config = manifest.exports[subpath];
  const entry = config[condition];
  const target = field === 'types' ? entry.types ?? config.types : entry.default ?? entry;
  assert.equal(typeof target, 'string', name + ' ' + condition + ' ' + field);
  return resolve(pkgDir, target);
}

const sourceText = [
  "import { parseLatex } from '@formulaxjs/formula-editor';",
  "import { layoutFormula } from '@formulaxjs/formula-editor/layout';",
  "import { renderSvg } from '@formulaxjs/formula-editor/svg';",
  "import { toMathML, importMathMarkup } from '@formulaxjs/formula-editor/mathml';",
  "import { computeFormulaNumbering } from '@formulaxjs/formula-editor/numbering/core';",
  "import { createKaTeXFontPack } from '@formulaxjs/formula-fonts';",
  "import { analyzeNumbering, renderFormulaSvg, validateLatex } from '@formulaxjs/ai-tools';",
  "const { provider: fontProvider } = createKaTeXFontPack({ resolveUrl: name => name });",
  "const parsed = parseLatex('x');",
  "if (parsed.ok) {",
  "  layoutFormula(parsed.doc, { fontProvider });",
  "  renderSvg(parsed.doc, { fontProvider });",
  "  const output = toMathML(parsed.doc);",
  "  if (output.ok) importMathMarkup(output.mathml);",
  "}",
  "computeFormulaNumbering([]);",
  "validateLatex({latex: 'x'});",
  "renderFormulaSvg({latex: 'x'});",
  "analyzeNumbering({formulas: []});",
].join('\n');

for (const condition of ['import', 'require']) {
  const fixture = resolve('scripts', condition === 'import' ? 'headless.mts' : 'headless.cts');
  const paths = Object.fromEntries(Object.keys(entries).map((name) => [name, [getExport(name, condition, 'types')]]));
  const options = {
    strict: true,
    skipLibCheck: false,
    noEmit: true,
    target: ts.ScriptTarget.ES2022,
    lib: ['lib.es2022.d.ts'],
    types: [],
    module: ts.ModuleKind.NodeNext,
    moduleResolution: ts.ModuleResolutionKind.NodeNext,
    paths,
  };
  const host = ts.createCompilerHost(options);
  const getSourceFile = host.getSourceFile;
  host.getSourceFile = (file, version, ...args) => resolve(file) === fixture
    ? ts.createSourceFile(file, sourceText, version, true)
    : getSourceFile(file, version, ...args);
  const diagnostics = ts.getPreEmitDiagnostics(ts.createProgram([fixture], options, host));
  assert.equal(diagnostics.length, 0, ts.formatDiagnosticsWithColorAndContext(diagnostics, host));
  console.log('[pass] Pure entry declarations ' + condition + ' with strict ES2022 and no DOM lib');
}

const editorDir = resolve('packages', 'formula-editor');
const editorFiles = JSON.parse(execFileSync('npm', ['pack', '--dry-run', '--json', '--offline'], {
  cwd: editorDir,
  encoding: 'utf8',
  shell: process.platform === 'win32',
}))[0].files;
for (const condition of ['import', 'require']) {
  for (const field of ['types', 'default']) {
    const target = getExport('@formulaxjs/formula-editor/mathml', condition, field);
    assert.ok(editorFiles.some(({ path }) => resolve(editorDir, path) === target), 'Pack must contain ' + target);
  }
}
const aiDir = resolve('packages', 'ai-tools');
const manifest = JSON.parse(readFileSync(resolve(aiDir, 'package.json'), 'utf8'));
assert.deepEqual(Object.keys(manifest.dependencies).sort(), ['@formulaxjs/formula-editor', '@formulaxjs/formula-fonts']);
const list = JSON.parse(execFileSync('npm', ['pack', '--dry-run', '--json'], {
  cwd: aiDir,
  encoding: 'utf8',
  shell: process.platform === 'win32',
}))[0].files;
const bin = manifest.bin['formulax-ai'].replace(/^\.\//u, '');
assert.ok(list.some(({ path }) => path === bin), 'Pack must contain the CLI bin');
assert.match(readFileSync(resolve(aiDir, bin), 'utf8'), /^#!\/usr\/bin\/env node/u);

const fail = (name) => () => { throw new Error('Unexpected access to ' + name); };
for (const name of ['window', 'document', 'XMLSerializer', 'DOMParser', 'fetch', 'WebSocket', 'localStorage', 'navigator']) {
  Object.defineProperty(globalThis, name, { get: fail(name) });
}
net.Socket.prototype.connect = fail('network socket');
for (const client of [http, https]) {
  client.request = fail('HTTP request');
  client.get = fail('HTTP getter');
}
syncBuiltinESMExports();
for (const condition of ['import', 'require']) {
  const read = async (name) => {
    const path = getExport(name, condition, 'default');
    return condition === 'import' ? import(pathToFileURL(path)) : require(path);
  };
  const [{parseLatex}, {renderSvg}, mathml, api] = await Promise.all([
    read('@formulaxjs/formula-editor'),
    read('@formulaxjs/formula-editor/svg'),
    read('@formulaxjs/formula-editor/mathml'),
    read('@formulaxjs/ai-tools'),
  ]);
  const x = parseLatex('x');
  assert.equal(x.ok, true);
  assert.match(renderSvg(x.doc, {title: 'a < b'}).svg, /a &lt; b/u);
  const exportResult = mathml.toMathML(x.doc);
  assert.equal(exportResult.ok, true, JSON.stringify(exportResult));
  assert.match(exportResult.mathml, /<annotation encoding="application\/x-tex">x<\/annotation>/u);
  assert.deepEqual(mathml.fromMathML(exportResult.mathml), { ok: true, latex: 'x', source: 'annotation', diagnostics: [] });
  assert.equal(mathml.fromMathML('<math xmlns="http://www.w3.org/1998/Math/MathML"><mi>x</mi></math>').latex, 'x');
  assert.equal(mathml.fromOmml('<m:oMath xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math"><m:r><m:t>x</m:t></m:r></m:oMath>').latex, 'x');
  const valid = api.validateLatex({latex: 'x'});
  assert.equal(valid.ok, true);
  assert.equal(valid.normalizedLatex, 'x');
  const rendered = api.renderFormulaSvg({latex: 'x', display: 'block'});
  assert.equal(rendered.ok, true, JSON.stringify(rendered));
  assert.match(rendered.svg, /data:font\/woff2;base64,/u);
  const numbered = api.analyzeNumbering({
    formulas: [{id: 'fx_0000', latex: 'x', display: 'block'}],
    references: [{targetId: 'fx_0000'}, {targetId: 'fx_0001'}],
  });
  assert.equal(numbered.ok, true);
  assert.deepEqual(numbered.references.map(({status}) => status), ['resolved', 'missing']);
  console.log('[pass] Published ' + condition + ' tool, SVG and MathML entries run with DOM and network blocked');
}
