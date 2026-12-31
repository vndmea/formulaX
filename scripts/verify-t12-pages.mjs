/* global document, window */
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, resolve, sep } from 'node:path';
import { chromium } from 'playwright';

const buildRoot = resolve('.pages-dist');
const repo = process.env.PAGES_REPO ?? 'formulaX';
const prefix = '/' + encodeURIComponent(repo) + '/';
const extensions = process.env.T13_CHECK_EXTENSIONS === '1';
const formats = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
};
const hosts = [
  { path: 'ckeditor5', hook: '__fxHostTestApi', field: 'a' },
  { path: 'tiptap', hook: '__fxTiptapTestApi' },
  { path: 'tinymce', hook: '__fxTinyMceTestApi' },
];

const server = createServer(async (request, response) => {
  try {
    const pathname = new URL(request.url, 'http://localhost').pathname;
    if (!pathname.startsWith(prefix)) return response.writeHead(404).end();
    const subpath = decodeURIComponent(pathname.slice(prefix.length));
    const file = resolve(buildRoot, subpath || 'index.html', ...(subpath.endsWith('/') ? ['index.html'] : []));
    if (!file.startsWith(buildRoot + sep)) return response.writeHead(404).end();
    const data = await readFile(file);
    response.writeHead(200, { 'Content-Type': formats[extname(file)] ?? 'application/octet-stream' }).end(data);
  } catch {
    response.writeHead(404).end();
  }
});

function watch(page, root) {
  const failures = [];
  page.on('console', (message) => { if (message.type() === 'error') failures.push(message.text()); });
  page.on('pageerror', (error) => failures.push(error.message));
  page.on('requestfailed', (request) => failures.push(request.url() + ' ' + request.failure()?.errorText));
  page.on('response', (response) => {
    if (!response.ok()) failures.push(response.status() + ' ' + response.url());
  });
  return page.route('**/*', (route) => {
    const url = route.request().url();
    if (!url.startsWith(root)) {
      failures.push('unexpected external request: ' + url);
      return route.abort();
    }
    return route.continue();
  }).then(() => failures);
}

const inline = String.raw`\text{汉字 " & < >}`;
const block = String.raw`\frac{a+b}{c}+x_1`;
const invalid = String.raw`\notAFormulaXCommand{x}`;
const formulaRecords = [
  { display: 'inline', latex: inline, id: 'inline-demo' },
  { display: 'block', latex: block, id: 'block-demo', numbered: 'true' },
  { display: 'inline', latex: invalid, id: 'invalid-demo' },
  { display: 'inline', latex: '', id: 'empty-demo' },
];

async function createFixture(page) {
  return page.evaluate(({ records, extensions }) => {
    const section = document.createElement('section');
    const intro = document.createElement('p');
    intro.textContent = 'Retain adjacent text ';
    const mark = document.createElement('strong');
    mark.textContent = 'bold';
    intro.append(mark);
    section.append(intro);
    for (const record of records) {
      const element = document.createElement(record.display === 'inline' ? 'span' : 'div');
      element.setAttribute('data-fx-type', 'formula');
      element.setAttribute('data-fx-display', record.display);
      element.setAttribute('data-latex', record.latex);
      element.setAttribute('data-fx-id', record.id);
      if (record.numbered) element.setAttribute('data-fx-numbered', record.numbered);
      if (extensions && record.id === 'inline-demo') {
        element.setAttribute('data-fx-ext-chapter', 'appendix-v1');
        element.setAttribute('data-fx-ext-extra', 'ignored');
      }
      element.textContent = 'stale fallback';
      if (record.display === 'inline') {
        const paragraph = document.createElement('p');
        paragraph.append(element);
        section.append(paragraph);
      } else section.append(element);
    }
    const reference = document.createElement('span');
    reference.setAttribute('data-fx-type', 'ref');
    reference.setAttribute('data-fx-target', 'block-demo');
    reference.textContent = 'old label';
    const paragraph = document.createElement('p');
    paragraph.append(reference);
    section.append(paragraph);
    return section.innerHTML;
  }, { records: formulaRecords, extensions });
}

async function saveReload(page, { hook, field }, source) {
  return page.evaluate(({ hook, field, source }) => {
    const api = window[hook];
    if (field) {
      api.setData(field, source);
      return api.getData(field);
    }
    api.setData(source);
    return api.getData();
  }, { hook, field, source });
}

async function inspectOutput(browser, html, label) {
  const page = await browser.newPage({ javaScriptEnabled: false });
  try {
    await page.goto('data:text/html;charset=utf-8,' + encodeURIComponent(html));
    const formula = page.locator('[data-fx-type="formula"]');
    assert.equal(await formula.count(), formulaRecords.length, label);
    for (const [index, expected] of formulaRecords.entries()) {
      const element = formula.nth(index);
      assert.equal(await element.getAttribute('data-fx-id'), expected.id, label);
      assert.equal(await element.getAttribute('data-fx-display'), expected.display, label);
      assert.equal(await element.getAttribute('data-fx-numbered'), expected.numbered ?? null, label);
      assert.equal(await element.getAttribute('data-latex'), expected.latex, label);
      assert.equal(await element.textContent(), expected.latex || '\\square', label);
      assert.ok(await element.isVisible(), label);
      assert.equal(await element.locator('*').count(), 0, label);
      assert.equal(await element.getAttribute('data-fx-ext-chapter'),
        extensions && expected.id === 'inline-demo' ? 'appendix-v1' : null, label);
      assert.equal(await element.getAttribute('data-fx-ext-extra'), null, label);
      assert.equal(await element.getAttribute('data-fx-tiny-meta'), null, label);
    }
    const reference = page.locator('[data-fx-type="ref"]');
    assert.equal(await reference.count(), 1, label);
    assert.equal(await reference.getAttribute('data-fx-target'), 'block-demo', label);
    assert.ok(await reference.isVisible(), label);
    assert.notEqual(await reference.textContent(), '[??]', label);
    assert.equal(await page.locator('strong').textContent(), 'bold', label);
    assert.match(await page.locator('body').textContent(), /Retain adjacent text/u, label);
  } finally {
    await page.close();
  }
}

server.listen(0, '127.0.0.1');
await once(server, 'listening');
const url = 'http://127.0.0.1:' + server.address().port + prefix;
let browser;
try {
  browser = await chromium.launch();
  const index = await browser.newPage();
  const indexFailures = await watch(index, url);
  await index.goto(url);
  for (const route of ['playground', ...hosts.map((host) => host.path)]) {
    assert.equal(await index.locator('a[href="' + prefix + route + '/"]').count(), 1);
  }
  assert.deepEqual(indexFailures, []);
  const playground = await browser.newPage();
  const playgroundFailures = await watch(playground, url);
  await playground.goto(url + 'playground/');
  await playground.locator('.fx-toolbar').waitFor();
  assert.deepEqual(playgroundFailures, []);
  console.log('[pass] Pages index and Playground at the repository subpath.');

  const pages = new Map();
  const outputs = new Map();
  for (const host of hosts) {
    const page = await browser.newPage();
    const failures = await watch(page, url);
    await page.goto(url + host.path + '/' + (extensions ? '?hostExtensions=1' : ''));
    await page.waitForFunction(({ hook, field }) => window[hook]?.ready(field), host);
    const output = await saveReload(page, host, await createFixture(page));
    await inspectOutput(browser, output, host.path);
    assert.deepEqual(failures, [], host.path);
    pages.set(host.path, { page, failures });
    outputs.set(host.path, output);
    console.log('[pass] ' + host.path + ' Pages startup, save and disabled-JavaScript fallback.');
  }
  for (const [producer, html] of outputs) {
    for (const host of hosts.filter((target) => target.path !== producer)) {
      const { page, failures } = pages.get(host.path);
      const label = producer + ' → ' + host.path;
      await inspectOutput(browser, await saveReload(page, host, html), label);
      assert.deepEqual(failures, [], label);
      console.log('[pass] ' + label + ' HTML round trip.');
    }
  }
} finally {
  await browser?.close();
  server.close();
}
