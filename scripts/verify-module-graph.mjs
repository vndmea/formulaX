import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { relative, resolve, sep } from 'node:path';
import ts from 'typescript';

const root = process.cwd();
const packages = ['formula-editor', 'ckeditor5', 'tiptap', 'tinymce', 'formula-fonts', 'ai-tools'];
const dirs = packages.map((pkg) => resolve('packages', pkg, 'src'));
const editor = dirs[0];
const numbered = resolve(editor, 'numbering', 'core.ts');

const subpaths = new Map([
  ['browser', 'browser.ts'], ['layout', 'layout/index.ts'], ['readonly', 'readonly.ts'],
  ['toolbar', 'toolbar/index.ts'], ['host', 'host/index.ts'], ['numbering', 'numbering/index.ts'],
  ['numbering/core', 'numbering/core.ts'], ['svg', 'svg/index.ts'], ['mathml', 'mathml/index.ts'],
]);
const aliases = new Map(packages.map((pkg, index) => ['@formulaxjs/' + pkg, resolve(dirs[index], 'index.ts')]));
aliases.set('@formulaxjs/formula-fonts/browser', resolve('packages', 'formula-fonts', 'src', 'browser.ts'));
for (const [entry, file] of subpaths) aliases.set('@formulaxjs/formula-editor/' + entry, resolve(editor, file));

function collectFiles(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = resolve(dir, entry.name);
    return entry.isDirectory() ? collectFiles(path) : /\.(?:tsx?|[cm]?[jt]s)$/u.test(entry.name) ? [path] : [];
  });
}

function typeOnly(node) {
  if (ts.isImportDeclaration(node)) {
    const clause = node.importClause;
    if (!clause) return false;
    if (clause.isTypeOnly) return true;
    const bindings = clause.namedBindings;
    return !clause.name && bindings && ts.isNamedImports(bindings)
      && bindings.elements.length > 0 && bindings.elements.every((specifier) => specifier.isTypeOnly);
  }
  if (ts.isExportDeclaration(node)) {
    const clause = node.exportClause;
    return node.isTypeOnly || (clause && ts.isNamedExports(clause)
      && clause.elements.length > 0 && clause.elements.every((specifier) => specifier.isTypeOnly));
  }
  return ts.isImportTypeNode(node) || (ts.isImportEqualsDeclaration(node) && node.isTypeOnly);
}

function links(file, content) {
  const result = [];
  const source = ts.createSourceFile(file, content, ts.ScriptTarget.Latest, true);
  function add(node, value) {
    const line = source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1;
    assert.ok(value && ts.isStringLiteralLike(value), 'Non-literal module edge in ' + file + ':' + line);
    result.push({ specifier: value.text, typeOnly: Boolean(typeOnly(node)), line });
  }
  function visit(node) {
    if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier) {
      add(node, node.moduleSpecifier);
    } else if (ts.isImportTypeNode(node)) {
      add(node, ts.isLiteralTypeNode(node.argument) ? node.argument.literal : undefined);
    } else if (ts.isImportEqualsDeclaration(node) && ts.isExternalModuleReference(node.moduleReference)) {
      add(node, node.moduleReference.expression);
    } else if (ts.isCallExpression(node) && (
      node.expression.kind === ts.SyntaxKind.ImportKeyword
      || (ts.isIdentifier(node.expression) && node.expression.text === 'require')
    )) {
      add(node, node.arguments[0]);
    }
    ts.forEachChild(node, visit);
  }
  visit(source);
  return result;
}

function components(graph) {
  const indices = new Map();
  const low = new Map();
  const stack = [];
  const onStack = new Set();
  const cycles = [];
  function visit(node) {
    const index = indices.size;
    indices.set(node, index);
    low.set(node, index);
    stack.push(node);
    onStack.add(node);
    for (const to of graph.get(node)) {
      if (!indices.has(to)) {
        visit(to);
        low.set(node, Math.min(low.get(node), low.get(to)));
      } else if (onStack.has(to)) {
        low.set(node, Math.min(low.get(node), indices.get(to)));
      }
    }
    if (low.get(node) !== index) return;
    const group = [];
    while (stack.length) {
      const member = stack.pop();
      onStack.delete(member);
      group.push(member);
      if (member === node) break;
    }
    if (group.length > 1 || graph.get(node).includes(node)) cycles.push(group);
  }
  for (const node of graph.keys()) if (!indices.has(node)) visit(node);
  return cycles;
}

function checkControls() {
  const sources = {
    a: "import './b'; export type { C } from './c';",
    b: "export { value } from './d';",
    c: "export type { A } from './a';",
    d: "const dependency = () => import('./a');",
  };
  const parsed = Object.entries(sources).map(([file, content]) => [file, links(file + '.ts', content)]);
  const toGraph = (filter) => new Map(parsed.map(([name, edges]) => [name, edges.filter(filter).map((edge) => edge.specifier.slice(2))]));
  assert.deepEqual(components(toGraph((edge) => !edge.typeOnly))[0].sort(), ['a', 'b', 'd']);
  assert.deepEqual(components(toGraph(() => true))[0].sort(), ['a', 'b', 'c', 'd']);
  assert.deepEqual(components(toGraph((edge) => edge.specifier !== './a')), []);
  assert.throws(() => links('invalid.ts', 'const x = import(path);'), /Non-literal module edge/u);
}

function isUnder(file, dir) {
  return file.startsWith(dir + sep);
}

function label(file) {
  return relative(root, file).split(sep).join('/');
}

function verifyReach(graph, entry, forbidden) {
  const visited = new Set();
  function visit(from, trail) {
    if (visited.has(from)) return;
    visited.add(from);
    for (const to of graph.get(from)) {
      const path = [...trail, to];
      assert.ok(!forbidden(to), 'Disallowed import: ' + path.map(label).join(' -> '));
      visit(to, path);
    }
  }
  visit(entry, [entry]);
}

checkControls();
const files = new Set(dirs.flatMap(collectFiles));
const resolver = { module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.Bundler, resolveJsonModule: true };
const cache = ts.createModuleResolutionCache(root, (file) => file, resolver);
const runtime = new Map();
const complete = new Map();
const onlyTypes = new Map();
for (const from of files) {
  const full = new Set();
  const js = new Set();
  const types = new Set();
  for (const { specifier, typeOnly: onlyType, line } of links(from, readFileSync(from, 'utf8'))) {
    const internal = specifier.startsWith('.') || packages.some((pkg) =>
      specifier === '@formulaxjs/' + pkg || specifier.startsWith('@formulaxjs/' + pkg + '/'));
    if (!internal) continue;
    const resolved = aliases.get(specifier) ?? ts.resolveModuleName(specifier, from, resolver, ts.sys, cache)
      .resolvedModule?.resolvedFileName;
    const to = resolved && resolve(resolved);
    // Source JSON assets have no outgoing module edges.
    if (to?.endsWith('.json') && isUnder(to, resolve('packages'))) continue;
    assert.ok(to && files.has(to), 'Unresolved internal edge ' + label(from) + ':' + line + ' ' + specifier);
    full.add(to);
    (onlyType ? types : js).add(to);
  }
  runtime.set(from, [...js]);
  onlyTypes.set(from, [...types]);
  complete.set(from, [...full]);
}
for (const [name, graph] of [['runtime', runtime], ['combined', complete]]) {
  const cycles = components(graph);
  assert.deepEqual(cycles.map((group) => group.map(label).sort()), [], name + ' module cycles');
}

const browser = resolve(editor, 'browser.ts');
const layout = resolve(editor, 'layout', 'index.ts');
const core = resolve(editor, 'index.ts');
const protectedDomain = (to) => to === browser || to === resolve(editor, 'readonly.ts') || [
  'browser', 'host', 'toolbar', 'view', 'metrics',
].some((dir) => isUnder(to, resolve(editor, dir))) || dirs.slice(1).some((dir) => isUnder(to, dir));
for (const entry of [core, layout, numbered]) verifyReach(complete, entry, protectedDomain);
const fonts = resolve('packages', 'formula-fonts', 'src');
const svg = resolve(editor, 'svg', 'index.ts');
const editorUi = (to) => to === browser || to === resolve(editor, 'readonly.ts')
  || ['browser', 'host', 'toolbar', 'metrics'].some((dir) => isUnder(to, resolve(editor, dir)))
  || ['draw.ts', 'ink-bounds.ts', 'svg.ts'].some((file) => to === resolve(editor, 'view', file))
  || ['index.ts', 'coordinator.ts', 'refs.ts'].some((file) => to === resolve(editor, 'numbering', file));
const adapters = ['ckeditor5', 'tiptap', 'tinymce'].map((pkg) => resolve('packages', pkg, 'src'));
const headlessOnly = (to) => editorUi(to) || to === resolve(fonts, 'browser.ts')
  || adapters.some((dir) => isUnder(to, dir));
verifyReach(complete, svg, headlessOnly);
verifyReach(complete, resolve(editor, 'mathml', 'index.ts'), (to) => headlessOnly(to)
  || isUnder(to, resolve(editor, 'layout')) || isUnder(to, resolve(editor, 'svg')) || isUnder(to, fonts));
for (const file of files) {
  if (isUnder(file, resolve('packages', 'ai-tools', 'src'))) verifyReach(complete, file, headlessOnly);
}

verifyReach(runtime, browser, (to) => isUnder(to, resolve(editor, 'toolbar')));
for (const [folder, entry, facade] of [
  ['kernel/latex/parse', 'kernel/latex/parse.ts'], ['kernel/latex/gullet', 'kernel/latex/gullet.ts'],
  ['kernel/commands', 'kernel/commands.ts'], ['layout', 'layout/layout.ts', 'layout/index.ts'],
  ['browser', 'browser.ts'], ['toolbar/render', 'toolbar/renderer.ts'],
]) {
  const directory = resolve(editor, folder);
  const entryPath = resolve(editor, entry);
  const facadePath = facade ? resolve(editor, facade) : undefined;
  const members = [...files].filter((from) => isUnder(from, directory) && from !== entryPath && from !== facadePath);
  assert.ok(members.length > 0, 'Missing modules for ' + folder);
  for (const from of members) verifyReach(complete, from, (to) => to === entryPath);
}
const count = (graph) => [...graph.values()].reduce((total, edges) => total + edges.length, 0);
console.log('Module graph: ' + files.size + ' modules, ' + count(runtime) + ' runtime and ' + count(onlyTypes)
  + ' type edges, no cycles or forbidden entry dependencies.');
