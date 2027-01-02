/* global document, window */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { once } from 'node:events';
import { mkdir, readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, resolve, sep } from 'node:path';
import { chromium } from 'playwright';

const buildRoot = resolve('.pages-dist');
const repo = process.env.PAGES_REPO ?? 'formulaX';
const prefix = '/' + encodeURIComponent(repo) + '/';
const extensions = process.env.T13_CHECK_EXTENSIONS === '1';
const screenshotDir = process.env.FORMULAX_PAGES_SCREENSHOTS;
const readonlyViewport = '.formula-readonly__viewport';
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

async function assertFits(locator, label) {
  await locator.first().waitFor({ state: 'visible' });
  const widths = await locator.evaluateAll(async (elements) => {
    await document.fonts.ready;
    await new Promise((done) => window.requestAnimationFrame(() => window.requestAnimationFrame(done)));
    return elements.filter((element) => element.clientWidth > 0)
      .map((element) => ({ client: element.clientWidth, scroll: element.scrollWidth }));
  });
  assert.ok(widths.length > 0, label + ': no rendered formula containers');
  assert.ok(widths.every(({ client, scroll }) => scroll <= client),
    label + ': horizontal overflow ' + JSON.stringify(widths));
  console.log('[pass] ' + label + ' formula widths (client/scroll): ' +
    widths.map(({ client, scroll }) => client + '/' + scroll).join(', '));
}

async function screenshot(page, name) {
  if (!screenshotDir) return;
  await mkdir(screenshotDir, { recursive: true });
  await page.screenshot({ path: resolve(screenshotDir, name + '.png'), fullPage: true, animations: 'disabled' });
}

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
  const routes = ['playground', ...hosts.map((host) => host.path)];
  for (const width of [320, 1280]) {
    await index.setViewportSize({ width, height: 900 });
    assert.equal((await index.goto(url)).status(), 200);
    assert.ok(await index.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
      'The hub must fit a viewport of ' + width + ' px.');
    const demos = index.getByRole('navigation', { name: 'Demos', exact: true }).getByRole('list');
    const links = demos.getByRole('link');
    assert.equal(await demos.getByRole('listitem').count(), routes.length);
    assert.equal(await links.count(), routes.length);
    const rows = await demos.getByRole('listitem').evaluateAll((items) => items.map((item) => {
      const rect = item.getBoundingClientRect();
      return { left: rect.left, right: rect.right, top: rect.top };
    }));
    assert.ok(rows.every((row, i) => row.left === rows[0].left && row.right === rows[0].right
      && (i === 0 || row.top > rows[i - 1].top)), 'The demo links must form vertically stacked rows.');
    for (const [position, route] of routes.entries()) {
      assert.equal(await links.nth(position).getAttribute('href'), prefix + route + '/');
      await index.keyboard.press('Tab');
      assert.ok(await links.nth(position).evaluate((link) => document.activeElement === link),
        'The demo link must be keyboard focusable: ' + route);
    }
  }
  for (const name of ['OFL.txt', 'NOTICE.txt']) {
    const link = index.locator('a[href="' + prefix + name + '"]');
    assert.equal(await link.count(), 1);
    const response = await index.request.get(url + name);
    assert.equal(response.status(), 200);
    assert.deepEqual(await response.body(), await readFile(resolve('packages/fonts/fonts', name)));
  }
  const repoUrl = 'https://github.com/vndmea/formulaX';
  const revision = (process.env.GITHUB_SHA ?? execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' })).trim();
  assert.equal(await index.getByRole('link', { name: 'Source repository' }).getAttribute('href'), repoUrl);
  for (const [name, path] of [
    ['Developer documentation', 'README.md'],
    ['Custom host integration', 'docs/guides/custom-host-integration.md'],
  ]) {
    const target = repoUrl + '/blob/' + revision + '/' + path;
    assert.equal(await index.getByRole('link', { name, exact: true }).getAttribute('href'), target);
    execFileSync('git', ['cat-file', '-e', revision + ':' + path]);
  }
  assert.deepEqual(indexFailures, []);
  await index.evaluate(() => document.activeElement?.blur());
  await screenshot(index, 'hub');
  const playground = await browser.newPage();
  const playgroundFailures = await watch(playground, url);
  for (const width of [320, 1280]) {
    await playground.setViewportSize({ width, height: 900 });
    assert.equal((await playground.goto(url + 'playground/')).status(), 200);
    await playground.locator('.fx-toolbar').waitFor();
  }
  await assertFits(playground.locator('#editor .formula-editor__surface'), 'Playground editor');
  await assertFits(playground.locator('#readonly-preview ' + readonlyViewport), 'Playground read-only');
  await playground.evaluate(() => window.playgroundEditor.loadLatex(Array(32).fill('x_1+x_2').join('+')));
  await playground.locator('#save-latex').click();
  await assertFits(playground.locator('#editor .formula-editor__surface'), 'Playground long editor');
  await assertFits(playground.locator('#readonly-preview ' + readonlyViewport), 'Playground long read-only');
  await playground.locator('#numbering-heading').click();
  await assertFits(playground.locator('#numbering-demo ' + readonlyViewport), 'Playground numbered examples');
  assert.deepEqual(playgroundFailures, []);
  console.log('[pass] Pages index and Playground at the repository subpath.');

  const pages = new Map();
  const outputs = new Map();
  for (const host of hosts) {
    const page = await browser.newPage();
    const failures = await watch(page, url);
    for (const width of [320, 1280]) {
      await page.setViewportSize({ width, height: 900 });
      assert.equal((await page.goto(url + host.path + '/' + (extensions ? '?hostExtensions=1' : ''))).status(), 200);
      await page.waitForFunction(({ hook, field }) => window[hook]?.ready(field), host);
    }
    assert.equal(await page.locator('html').getAttribute('lang'), 'en', host.path);
    assert.equal(await page.getByRole('heading', { level: 1, name: /^FormulaX for /u }).count(), 1, host.path);
    const hubLink = page.getByRole('navigation', { name: 'FormulaX demos' }).getByRole('link');
    assert.equal(await hubLink.getAttribute('href'), prefix, host.path);
    const fontLicense = await page.getByRole('link', { name: 'Math font license', exact: true }).getAttribute('href');
    assert.equal(new URL(fontLicense, page.url()).href, url + host.path + '/OFL.txt', host.path);
    for (const name of ['Save HTML', 'Reopen HTML']) {
      assert.equal(await page.getByRole('button', { name, exact: true }).count(), 1, host.path);
    }
    if (host.path === 'tinymce') {
      await assertFits(page.frameLocator('#classic_ifr').locator(readonlyViewport), 'TinyMCE Classic');
      await assertFits(page.locator('#inline ' + readonlyViewport), 'TinyMCE Inline');
    } else {
      await assertFits(page.locator('main ' + readonlyViewport + ':visible'), host.path);
    }
    await screenshot(page, host.path);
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
  for (const [route, { page, failures }] of [['playground', {page: playground, failures: playgroundFailures}], ...pages]) {
    const back = page.getByRole('link', { name: 'All FormulaX demos', exact: true });
    assert.equal(await back.getAttribute('href'), prefix, route);
    await back.focus();
    const returned = page.waitForURL(url);
    await page.keyboard.press('Enter');
    await returned;
    assert.equal(await page.getByRole('heading', { name: 'FormulaX demos', exact: true }).count(), 1);
    assert.deepEqual(failures, [], route);
  }
  console.log('[pass] Keyboard-accessible Pages hub, four return links, and font license.');
} finally {
  await browser?.close();
  server.close();
}
