/* global document */
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { renderFormulaSvg } from '../packages/ai-tools/dist/index.js';

const block = String.raw`\frac{a_1+b_2}{\sqrt{c}}+\sum_{k=0}^n k^2+a+b+c+d+e+f+g+h+i+j+k+l+m+n+o+p`;
const rawText = String.raw`\verb!a < x > y & "z" 'q'!`;
const cases = [
  ['block-natural', block, 'block', undefined],
  ['block-320px', block, 'block', 320],
  ['block-100px', block, 'block', 100],
  ['inline-xml', rawText, 'inline', undefined],
  ['block-multiline', String.raw`\begin{align}a&=b\\c&=\frac{x}{y}\end{align}`, 'block', 160],
];
const screenshotDir = process.env.T14_SVG_SCREENSHOTS;
if (screenshotDir) await mkdir(screenshotDir, { recursive: true });

const browser = await chromium.launch();
try {
  const context = await browser.newContext({ offline: true });
  const page = await context.newPage();
  const network = [];
  const errors = [];
  page.on('request', (request) => {
    if (/^https?:/u.test(request.url())) network.push(request.url());
  });
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
  let naturalHeight;
  for (const [name, latex, display, maxWidth] of cases) {
    const rendered = renderFormulaSvg({ latex, display, ...(maxWidth === undefined ? {} : { maxWidth }) });
    assert.equal(rendered.ok, true, name + ' ' + JSON.stringify(rendered));
    const replay = renderFormulaSvg({ latex, display, ...(maxWidth === undefined ? {} : { maxWidth }) });
    assert.deepEqual(replay, rendered, name + ' deterministic result');
    const { svg, width, height, depth } = rendered;
    await page.goto('data:image/svg+xml;base64,' + Buffer.from(svg).toString('base64'));
    const measured = await page.evaluate(async () => {
      await document.fonts.ready;
      const root = document.documentElement;
      return {
        namespace: root.namespaceURI,
        title: root.querySelector('title')?.textContent,
        width: Number(root.getAttribute('width')),
        height: Number(root.getAttribute('height')),
        viewBox: root.getAttribute('viewBox')?.trim().split(/\s+/u).map(Number),
        loadedFaces: [...document.fonts].filter(font => font.status === 'loaded').length,
        text: [...root.querySelectorAll('text')].map(node => node.textContent).join(''),
        tags: [...new Set([...root.querySelectorAll('*')].map(node => node.localName))],
        eventHandlers: [...root.querySelectorAll('*')].some(node =>
          [...node.attributes].some(attribute => /^(?:on|href$)/iu.test(attribute.localName))),
      };
    });
    assert.equal(measured.namespace, 'http://www.w3.org/2000/svg', name);
    assert.equal(measured.title, latex, name);
    assert.ok(Math.abs(measured.width - width) < 1e-5, name);
    assert.ok(Math.abs(measured.height - height - depth) < 1e-5, name);
    assert.ok(measured.viewBox?.every(Number.isFinite), name);
    assert.equal(measured.eventHandlers, false, name);
    assert.ok(measured.tags.every((tag) =>
      ['title', 'g', 'text', 'tspan', 'path', 'line', 'rect', 'circle', 'style'].includes(tag)), name);
    if (name === 'block-natural') naturalHeight = measured.height;
    if (name === 'block-100px') assert.ok(measured.height > naturalHeight, 'narrow formula wraps');
    if (name === 'inline-xml') assert.match(measured.text, /<.*>.*&.*"z".*'q'/u);
    else assert.ok(measured.loadedFaces > 0, name + ' embedded KaTeX fonts load offline');
    if (screenshotDir) await page.locator('svg').screenshot({ path: join(screenshotDir, name + '.png') });
    console.log(name + ' ' + measured.width + '×' + measured.height + ' px; fonts ' + measured.loadedFaces);
  }
  assert.deepEqual(network, []);
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
