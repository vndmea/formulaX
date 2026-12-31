/* global document, window, performance, requestAnimationFrame */
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { access, readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { cpus, version as osVersion } from 'node:os';
import { extname, resolve, sep } from 'node:path';
import { parseArgs } from 'node:util';

const viewport = { width: 1280, height: 900 };
const mountLatex = String.raw`\frac{-b\pm\sqrt{b^2-4ac}}{2a}`;
const longLatex = 'S=' + Array.from({ length: 40 }, (_, index) => 'x_{' + (index + 1) + '}').join('+');
const typedKeys = 'abcdefghijkl';
const dragWidths = [900, 780, 660, 540, 420, 300, 220];
const batchSize = 50;
const hosts = [
  { path: 'ckeditor5', hook: '__fxHostTestApi', field: 'a', rootSelector: '#editor-a + .ck-editor .ck-editor__editable' },
  { path: 'tiptap', hook: '__fxTiptapTestApi', rootSelector: '#editor .tiptap' },
  { path: 'tinymce', hook: '__fxTinyMceTestApi' },
];
const formats = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.svg': 'image/svg+xml',
};
const harnessHtml = '<!doctype html><meta charset="utf-8"><title>FormulaX browser benchmark</title>'
  + '<main id="benchmark"></main>';
const harnessPath = '/__benchmark/';
const corePrefix = harnessPath + 'core/';
const definitions = {
  'editor-cold-mount': 'Fresh Chromium context, from dynamic import of the built browser entry until a focused editor with a loaded SVG has crossed a frame boundary. Browser startup and blank page navigation are excluded.',
  'editor-warm-mount': 'Mount a new instance after the browser module is loaded, load the same formula and focus, then cross a frame boundary.',
  'readonly-1': 'Synchronous mount of one SVG into connected DOM via mountReadonly. Page startup, disposal and paint are excluded.',
  'readonly-50': 'Synchronous mounting of 50 SVGs into connected DOM via mountReadonly. Page startup, disposal and paint are excluded.',
  'editor-keystroke': 'Browser time from each trusted keydown until the resulting SVG crosses a frame boundary. Each of 12 successive keys starts after the previous response has been checked.',
  'editor-drag-step': 'Browser time from a trusted pointermove changing container width until ResizeObserver-driven relayout crosses a frame boundary. Seven steps per drag. Each full drag must make the SVG taller.',
  'ckeditor5-batch-50': 'Import 50 formula widgets into the real CKEditor 5 Pages demo, require 50 rendered SVGs and cross a frame boundary.',
  'tiptap-batch-50': 'Import 50 formula widgets into the real Tiptap Pages demo, require 50 rendered SVGs and cross a frame boundary.',
  'tinymce-batch-50': 'Import 50 formula widgets into the real TinyMCE Pages demo, require 50 rendered SVGs and cross a frame boundary.',
};

function integerOption(value, name, minimum) {
  if (!/^\d+$/u.test(value) || !Number.isSafeInteger(Number(value)) || Number(value) < minimum) {
    throw new Error(name + ' must be an integer >= ' + minimum);
  }
  return Number(value);
}

function summarize(id, samplesMs) {
  assert.ok(samplesMs.length && samplesMs.every((value) => Number.isFinite(value) && value >= 0), id);
  const sorted = [...samplesMs].sort((a, b) => a - b);
  const percentile = (p) => sorted[Math.ceil(sorted.length * p) - 1];
  return {
    id,
    description: definitions[id],
    count: samplesMs.length,
    p50Ms: percentile(0.5),
    p95Ms: percentile(0.95),
    meanMs: samplesMs.reduce((total, value) => total + value, 0) / samplesMs.length,
    samplesMs,
  };
}

async function sample(rounds, warmup, measure) {
  const values = [];
  for (let index = 0; index < warmup + rounds; index += 1) {
    const value = await measure(index);
    if (index >= warmup) values.push(...[value].flat());
  }
  return values;
}

function openServer(pagesRoot, coreRoot, pagesPrefix) {
  return createServer(async (request, response) => {
    try {
      const pathname = new URL(request.url, 'http://localhost').pathname;
      if (pathname === harnessPath) {
        response.writeHead(200, { 'Content-Type': formats['.html'] }).end(harnessHtml);
        return;
      }
      const prefix = pathname.startsWith(corePrefix) ? corePrefix : pagesPrefix;
      if (!pathname.startsWith(prefix)) {
        response.writeHead(404).end();
        return;
      }
      const root = prefix === corePrefix ? coreRoot : pagesRoot;
      const relative = decodeURIComponent(pathname.slice(prefix.length));
      const file = resolve(root, relative || '.', ...(relative === '' || relative.endsWith('/') ? ['index.html'] : []));
      if (!file.startsWith(root + sep)) {
        response.writeHead(404).end();
        return;
      }
      const data = await readFile(file);
      response.writeHead(200, { 'Content-Type': formats[extname(file)] ?? 'application/octet-stream' }).end(data);
    } catch {
      response.writeHead(404).end();
    }
  });
}

function installCoreFixture({ coreUrl, fixtureLatex, narrowLatex }) {
  const fixture = document.getElementById('benchmark');
  const crossFrame = () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
  const svg = () => fixture.querySelector('.formula-editor__svg');
  const input = () => fixture.querySelector('.formula-editor__input');
  let editor;
  let host;
  let editorModule;
  let readonlyModule;
  let inputFrame;
  let resizeFrame;

  function stopEditor() {
    editor?.destroy();
    editor = undefined;
    fixture.replaceChildren();
  }

  function mountEditor(latex) {
    host = document.createElement('div');
    Object.assign(host.style, { width: '1040px', position: 'relative' });
    fixture.append(host);
    editor = editorModule.createFormulaEditor({ el: host });
    if (latex && !editor.loadLatex(latex).ok) throw new Error('Cannot load editor benchmark formula');
    editor.focus();
  }

  window.formulaBench = {
    async measureMount() {
      stopEditor();
      const start = performance.now();
      editorModule ??= await import(coreUrl + 'browser.js');
      mountEditor(fixtureLatex);
      await crossFrame();
      const elapsed = performance.now() - start;
      if (document.activeElement !== input() || !svg()?.querySelector('text')) {
        throw new Error('Editor never reached its focused SVG');
      }
      stopEditor();
      return elapsed;
    },
    async measureReadonly(count) {
      readonlyModule ??= await import(coreUrl + 'readonly.js');
      const containers = Array.from({ length: count }, () => document.createElement('div'));
      fixture.replaceChildren(...containers);
      const sources = containers.map((_, index) => 'y_{' + (index + 1) + '}=' + fixtureLatex);
      const start = performance.now();
      const handles = containers.map((container, index) => readonlyModule.mountReadonly(sources[index], { container }));
      const elapsed = performance.now() - start;
      if (handles.some((handle) => !handle.ok) || fixture.querySelectorAll('.formula-readonly__svg').length !== count) {
        throw new Error('Unexpected readonly mount result');
      }
      for (const handle of handles) handle.destroy();
      fixture.replaceChildren();
      return elapsed;
    },
    async beginTyping() {
      stopEditor();
      mountEditor('');
      await crossFrame();
    },
    armKey(key, expected) {
      inputFrame = undefined;
      input().addEventListener('keydown', (event) => {
        const start = performance.now();
        inputFrame = crossFrame().then(() => {
          const elapsed = performance.now() - start;
          const saved = editor.save();
          const rendered = [...svg().querySelectorAll('text')].map((element) => element.textContent).join('');
          if (!event.isTrusted || event.key !== key || !saved.ok || saved.latex !== expected || rendered !== expected) {
            throw new Error('Expected keyboard input and SVG contents to agree at ' + expected);
          }
          return elapsed;
        });
      }, { capture: true, once: true });
    },
    measureKey() {
      if (!inputFrame) throw new Error('Editor did not receive keydown');
      return inputFrame;
    },
    async beginDrag() {
      stopEditor();
      mountEditor(narrowLatex);
      const grip = document.createElement('div');
      Object.assign(grip.style, {
        position: 'absolute', left: '100%', top: '2px', width: '10px', height: '20px', touchAction: 'none',
      });
      host.append(grip);
      const left = host.getBoundingClientRect().left;
      grip.addEventListener('pointerdown', (event) => grip.setPointerCapture(event.pointerId));
      grip.addEventListener('pointermove', (event) => {
        if (!event.isTrusted || event.buttons !== 1) return;
        const start = performance.now();
        const width = event.clientX - left;
        host.style.width = width + 'px';
        resizeFrame = crossFrame().then(() => ({
          actualWidth: host.getBoundingClientRect().width,
          height: svg().getBoundingClientRect().height,
          elapsed: performance.now() - start,
        }));
      });
      await crossFrame();
      const rect = grip.getBoundingClientRect();
      return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2, left, height: svg().getBoundingClientRect().height };
    },
    measureDragStep() {
      if (!resizeFrame) throw new Error('Resize grip did not receive pointermove');
      return resizeFrame;
    },
    cleanup: stopEditor,
  };
}

async function openCorePage(browser, origin) {
  const context = await browser.newContext({ viewport });
  try {
    const page = await context.newPage();
    await page.goto(origin + harnessPath);
    await page.evaluate(installCoreFixture, { coreUrl: corePrefix, fixtureLatex: mountLatex, narrowLatex: longLatex });
    return { context, page };
  } catch (error) {
    await context.close();
    throw error;
  }
}

async function measureTyping(page) {
  await page.evaluate(() => window.formulaBench.beginTyping());
  const elapsed = [];
  for (const [index, key] of [...typedKeys].entries()) {
    await page.evaluate(({ key, expected }) => window.formulaBench.armKey(key, expected), {
      key, expected: typedKeys.slice(0, index + 1),
    });
    await page.keyboard.press(key);
    elapsed.push(await page.evaluate(() => window.formulaBench.measureKey()));
  }
  await page.evaluate(() => window.formulaBench.cleanup());
  return elapsed;
}

async function measureDrag(page) {
  const initial = await page.evaluate(() => window.formulaBench.beginDrag());
  await page.mouse.move(initial.x, initial.y);
  await page.mouse.down();
  const steps = [];
  try {
    for (const width of dragWidths) {
      await page.mouse.move(initial.left + width, initial.y);
      const step = await page.evaluate(() => window.formulaBench.measureDragStep());
      assert.equal(step.actualWidth, width, 'resize grip must move the container');
      steps.push(step);
    }
  } finally {
    await page.mouse.up();
    await page.evaluate(() => window.formulaBench.cleanup());
  }
  assert.ok(steps.at(-1).height > initial.height, 'narrower editor must wrap the loaded formula');
  return steps.map((step) => step.elapsed);
}

async function measureHostBatch({ hook, field, rootSelector, batch, iteration }) {
  const api = window[hook];
  const editor = rootSelector ? document.querySelector(rootSelector) : api.editor()?.getBody();
  if (!editor) throw new Error('Cannot find the editor root for ' + hook);
  const contents = document.createElement('div');
  const prefix = 'bench-' + (iteration % 2) + '-';
  for (let i = 0; i < batch; i += 1) {
    const paragraph = document.createElement('p');
    const formula = document.createElement('span');
    const latex = 'x_{' + (i + 1) + '}=\\frac{a+b}{c}';
    formula.dataset.fxType = 'formula';
    formula.dataset.fxDisplay = 'inline';
    formula.dataset.fxId = prefix + i;
    formula.dataset.latex = latex;
    formula.textContent = latex;
    paragraph.append(formula);
    contents.append(paragraph);
  }
  const html = contents.innerHTML;
  const nextFrame = () => new Promise((done) => requestAnimationFrame(done));
  const selector = '[data-fx-id^="' + prefix + '"] .formula-readonly__svg';
  const start = performance.now();
  if (field) api.setData(field, html);
  else api.setData(html);
  for (let frame = 0; frame < 120; frame += 1) {
    if (editor.querySelectorAll(selector).length === batch) {
      await nextFrame();
      await nextFrame();
      const elapsed = performance.now() - start;
      if (editor.querySelectorAll(selector).length !== batch) throw new Error('Host widgets did not persist: ' + hook);
      return elapsed;
    }
    await nextFrame();
  }
  throw new Error('Host did not render ' + batch + ' widgets: ' + hook);
}

async function measureHost(browser, origin, prefix, host, rounds, warmup) {
  const context = await browser.newContext({ viewport });
  try {
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    const response = await page.goto(origin + prefix + host.path + '/');
    assert.ok(response?.ok(), 'Pages demo unavailable: ' + host.path);
    await page.waitForFunction(({ hook, field }) => window[hook]?.ready(field), host);
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    const values = await sample(rounds, warmup, (iteration) => page.evaluate(measureHostBatch, {
      ...host, batch: batchSize, iteration,
    }));
    assert.deepEqual(errors, [], host.path + ' page errors');
    return values;
  } finally {
    await context.close();
  }
}

async function run() {
  const { values } = parseArgs({
    options: {
      samples: { type: 'string', default: '25' },
      warmup: { type: 'string', default: '5' },
      repo: { type: 'string', default: process.env.PAGES_REPO ?? 'formulaX' },
      help: { type: 'boolean' },
    },
  });
  if (values.help) {
    console.log('Build with corepack pnpm build:pages, then run node scripts/benchmark-browser.mjs [--samples 25] [--warmup 5] [--repo formulaX]. JSON is written to stdout.');
    return;
  }
  const rounds = integerOption(values.samples, '--samples', 1);
  const warmup = integerOption(values.warmup, '--warmup', 0);
  if (!/^[A-Za-z0-9_.-]{1,100}$/u.test(values.repo) || ['.', '..', '__benchmark'].includes(values.repo)) {
    throw new Error('--repo must be the Pages repository path used at build time');
  }
  const prefix = '/' + encodeURIComponent(values.repo) + '/';
  const pagesRoot = resolve('.pages-dist');
  const coreRoot = resolve('packages/core/dist');
  const require = createRequire(resolve('package.json'));
  const { chromium } = require('playwright');
  try {
    await Promise.all([
      access(resolve(coreRoot, 'browser.js')),
      access(resolve(coreRoot, 'readonly.js')),
      ...hosts.map(({ path }) => access(resolve(pagesRoot, path, 'index.html'))),
    ]);
  } catch (error) {
    throw new Error('Build the packages and Pages before running the browser benchmark: corepack pnpm build:pages', { cause: error });
  }

  const server = openServer(pagesRoot, coreRoot, prefix);
  await once(server.listen(0, '127.0.0.1'), 'listening');
  try {
    const origin = 'http://127.0.0.1:' + server.address().port;
    const browser = await chromium.launch();
    try {
      const results = [];
      results.push(summarize('editor-cold-mount', await sample(rounds, warmup, async () => {
        const { context, page } = await openCorePage(browser, origin);
        try {
          return await page.evaluate(() => window.formulaBench.measureMount());
        } finally {
          await context.close();
        }
      })));
      const { context, page } = await openCorePage(browser, origin);
      try {
        await page.evaluate(() => window.formulaBench.measureMount());
        results.push(summarize('editor-warm-mount', await sample(rounds, warmup, () =>
          page.evaluate(() => window.formulaBench.measureMount()))));
        for (const count of [1, batchSize]) {
          results.push(summarize('readonly-' + count, await sample(rounds, warmup, () =>
            page.evaluate((size) => window.formulaBench.measureReadonly(size), count))));
        }
        results.push(summarize('editor-keystroke', await sample(rounds, warmup, () => measureTyping(page))));
        results.push(summarize('editor-drag-step', await sample(rounds, warmup, () => measureDrag(page))));
      } finally {
        await context.close();
      }
      for (const host of hosts) {
        results.push(summarize(host.path + '-batch-50', await measureHost(browser, origin, prefix, host, rounds, warmup)));
      }
      const report = {
        environment: {
          os: osVersion(),
          platform: process.platform,
          arch: process.arch,
          cpu: cpus()[0]?.model,
          logicalCpus: cpus().length,
          node: process.version,
          playwright: require('playwright/package.json').version,
          chromium: browser.version(),
          viewport,
          headless: true,
        },
        configuration: {
          rounds,
          warmup,
          batchSize,
          keysPerRound: typedKeys.length,
          dragWidths,
          percentile: 'nearest rank',
          frameBoundary: 'two requestAnimationFrame callbacks',
        },
        results,
      };
      console.log(JSON.stringify(report, null, 2));
    } finally {
      await browser.close();
    }
  } finally {
    await new Promise((done) => server.close(done));
  }
}

await run();
