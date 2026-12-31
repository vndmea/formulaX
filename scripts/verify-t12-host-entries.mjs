import assert from 'node:assert/strict';
import { execFileSync, execSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import ts from 'typescript';

const root = mkdtempSync(join(tmpdir(), 'formulax-host-consumer-'));
const modules = join(root, 'node_modules');
const names = { editor: 'formula-editor', ckeditor: 'ckeditor5', tiptap: 'tiptap', tinymce: 'tinymce' };

function link(name, destination) {
  const scope = name.startsWith('@') ? name.split('/')[0] : null;
  if (scope) mkdirSync(join(modules, scope), { recursive: true });
  symlinkSync(resolve(destination), join(modules, name), 'junction');
}

const consumer = `
import { createFormulaHostDialogs, type FormulaHostOptions } from '@formulaxjs/formula-editor/host';
import { FormulaX } from '@formulaxjs/ckeditor5';
import { FormulaXTiptap } from '@formulaxjs/tiptap';
import { registerFormulaXTinyMCE } from '@formulaxjs/tinymce';

const options = { numbering: { leader: 'dots', startNumber: 3 } } satisfies FormulaHostOptions;
const dialogs = createFormulaHostDialogs();
const policy = FormulaXTiptap.configure(options);
export { dialogs, options, FormulaX, policy, registerFormulaXTinyMCE };
`;

function verifyPeerInstallations() {
  const peers = [
    ['ckeditor5', 'ckeditor5/package.json'],
    ['tiptap', '@tiptap/core'],
    ['tiptap', '@tiptap/pm/state'],
    ['tinymce', 'tinymce/package.json'],
  ];
  for (const [host, entry] of peers) {
    const adapter = createRequire(resolve('packages', host, 'package.json'));
    const demo = createRequire(resolve('apps', 'host-' + host + '-demo', 'package.json'));
    assert.equal(realpathSync(adapter.resolve(entry)), realpathSync(demo.resolve(entry)), entry);
  }
  console.log('[pass] Each demo and adapter resolve the same installed host peer.');
}

function verifyPackagedEntries() {
  for (const folder of Object.values(names)) {
    const directory = resolve('packages', folder);
    const pack = JSON.parse(execSync('npm pack --dry-run --json', {
      cwd: directory, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'],
    }))[0];
    const packed = new Set(pack.files.map(({ path }) => path));
    const manifest = JSON.parse(readFileSync(join(directory, 'package.json'), 'utf8'));
    const entry = folder === 'formula-editor' ? './host' : '.';
    for (const condition of ['import', 'require']) {
      const { types, default: runtime } = manifest.exports[entry][condition];
      assert.ok(packed.has(types.slice(2)), manifest.name + ' missing ' + types);
      assert.ok(packed.has(runtime.slice(2)), manifest.name + ' missing ' + runtime);
    }
    assert.ok(!pack.files.some(({ path }) => /(^|\/)(src|node_modules|vendor)(\/|$)/u.test(path)), manifest.name);
  }
  console.log('[pass] Packed ESM, CommonJS and declaration paths for /host and three adapters.');
}

try {
  verifyPeerInstallations();
  verifyPackagedEntries();
  mkdirSync(modules);
  for (const folder of Object.values(names)) link('@formulaxjs/' + folder, join('packages', folder));
  link('ckeditor5', 'packages/ckeditor5/node_modules/ckeditor5');
  link('@tiptap/core', 'packages/tiptap/node_modules/@tiptap/core');
  link('@tiptap/pm', 'packages/tiptap/node_modules/@tiptap/pm');
  link('tinymce', 'packages/tinymce/node_modules/tinymce');
  link('jsdom', 'node_modules/jsdom');

  const consumers = [
    { name: 'Bundler', extension: 'ts', module: ts.ModuleKind.ESNext, resolver: ts.ModuleResolutionKind.Bundler },
    { name: 'NodeNext ESM', extension: 'mts', module: ts.ModuleKind.NodeNext, resolver: ts.ModuleResolutionKind.NodeNext },
    { name: 'NodeNext CJS', extension: 'cts', module: ts.ModuleKind.NodeNext, resolver: ts.ModuleResolutionKind.NodeNext },
  ];
  for (const { name, extension, module, resolver } of consumers) {
    const file = join(root, 'probe.' + extension);
    writeFileSync(file, consumer);
    const program = ts.createProgram([file], {
      noEmit: true,
      strict: true,
      exactOptionalPropertyTypes: true,
      noUncheckedIndexedAccess: true,
      target: ts.ScriptTarget.ES2022,
      module,
      moduleResolution: resolver,
      // CKEditor's transitive vanilla-colorful declarations omit NodeNext extensions.
      skipLibCheck: resolver === ts.ModuleResolutionKind.NodeNext,
      types: [],
      lib: ['lib.es2022.d.ts', 'lib.dom.d.ts', 'lib.dom.iterable.d.ts'],
    });
    const diagnostics = ts.getPreEmitDiagnostics(program).map((entry) => ts.flattenDiagnosticMessageText(entry.messageText, '\n'));
    assert.deepEqual(diagnostics, [], name);
  }
  console.log('[pass] strict Bundler and NodeNext consumers resolve shared host and three adapters.');

  writeFileSync(join(root, 'probe.mjs'), `
    import assert from 'node:assert/strict';
    import { createRequire } from 'node:module';
    import { JSDOM } from 'jsdom';
    const { window } = new JSDOM('<!doctype html>', { url: 'https://example.test/' });
    globalThis.window = window;
    globalThis.document = window.document;
    for (const name of Object.getOwnPropertyNames(window)) {
      if (!(name in globalThis)) {
        Object.defineProperty(globalThis, name, Object.getOwnPropertyDescriptor(window, name));
      }
    }
    const require = createRequire(import.meta.url);
    const entries = {
      '@formulaxjs/formula-editor/host': 'createFormulaHostDialogs',
      '@formulaxjs/ckeditor5': 'FormulaX',
      '@formulaxjs/tiptap': 'FormulaXTiptap',
      '@formulaxjs/tinymce': 'registerFormulaXTinyMCE',
    };
    for (const [path, name] of Object.entries(entries)) {
      const esm = await import(path);
      const cjs = require(path);
      const kind = path.endsWith('/tiptap') ? 'object' : 'function';
      assert.equal(typeof esm[name], kind, path + ' ESM');
      assert.equal(typeof cjs[name], kind, path + ' CommonJS');
      if (path.endsWith('/ckeditor5')) {
        const { Plugin } = await import('ckeditor5');
        assert.equal(Object.getPrototypeOf(esm[name]), Plugin, path + ' ESM peer identity');
        assert.equal(Object.getPrototypeOf(cjs[name]), Plugin, path + ' CommonJS peer identity');
      }
    }
    window.close();
    console.log('[pass] ESM and CommonJS imports expose the expected host and adapter APIs.');
  `);
  execFileSync(process.execPath, [join(root, 'probe.mjs')], { stdio: 'inherit' });
} finally {
  rmSync(root, { recursive: true, force: true });
}
