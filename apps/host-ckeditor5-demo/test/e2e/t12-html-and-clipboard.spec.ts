import { documentWithExtension, expectHostExtensionOutput } from '../../../test-utils/host-extensions.mjs';
import { legacyFormulaAttribute } from '../../../test-utils/legacy-formula.mjs';
import { expect, test } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';
import { openBlankHost, fieldRoot } from './helpers';

interface SavedDocument {
  formulas: { id: string | null; source: string | null; tag: string }[];
  refs: { target: string | null; label: string | null }[];
  text: string | null;
}

async function openHost(page: Page): Promise<Locator> {
  await openBlankHost(page);
  await expect.poll(() => page.evaluate(() => window.__fxHostTestApi.ready('a'))).toBe(true);
  return fieldRoot(page, 'a').locator('.ck-editor__editable');
}

async function save(page: Page): Promise<SavedDocument> {
  return page.evaluate(() => {
    const document = new DOMParser().parseFromString(window.__fxHostTestApi.getData('a'), 'text/html');
    return {
      formulas: Array.from(document.querySelectorAll('[data-fx-type="formula"]'), (element) => ({
        id: element.getAttribute('data-fx-id'), source: element.getAttribute('data-latex'), tag: element.localName,
      })),
      refs: Array.from(document.querySelectorAll('[data-fx-type="ref"]'), (element) => ({
        target: element.getAttribute('data-fx-target'), label: element.textContent,
      })),
      text: document.body.textContent,
    };
  });
}

async function paste(editor: Locator, html: string): Promise<void> {
  await editor.evaluate((target, fragment) => {
    const clipboardData = new DataTransfer();
    clipboardData.setData('text/html', fragment);
    target.dispatchEvent(new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true }));
  }, html);
}

const block = (source: string, id?: string) =>
  '<div data-fx-type="formula" data-fx-display="block" data-latex="' + source + '"'
  + (id ? ' data-fx-id="' + id + '"' : '') + '></div>';
const reference = (target: string) => '<span data-fx-type="ref" data-fx-target="' + target + '">Original</span>';
const sharedFragment = (duplicate: boolean) => '<p>Pasted paragraph ' + reference('shared') + '</p>'
  + block('B', 'shared') + (duplicate ? block('C', 'shared') : '');

test('exports canonical, readable formula text with JavaScript disabled', async ({ page, browser }, testInfo) => {
  await openHost(page);
  const sources = ['\\text{汉字 "<&>"}', '\\notAFormulaXCommand{x}', ''];
  const exported = await page.evaluate(({ sources, legacyAttribute }) => {
    const fragment = document.createElement('section');
    for (const [tag, display] of [['span', 'inline'], ['div', 'block']]) {
      for (const latex of sources) {
        const formula = document.createElement(tag);
        formula.dataset.latex = latex;
        if (display === 'inline') {
          formula.setAttribute(legacyAttribute, 'true');
          formula.textContent = 'stale fallback must not be the source';
          const paragraph = document.createElement('p');
          paragraph.append('Before ', formula, ' after');
          fragment.append(paragraph);
        } else {
          formula.dataset.fxType = 'formula';
          formula.dataset.fxDisplay = 'block';
          fragment.append(formula);
        }
      }
    }
    const invalid = document.createElement('p');
    invalid.innerHTML = '<span data-fx-type="formula" data-fx-display="block" data-latex="x">ordinary prose</span>'
      + '<span data-fx-type="formula" data-fx-display="inline"> without source</span>'
      + '<span data-fx-type="ref" data-fx-target="missing"> reference fallback</span>';
    fragment.append(invalid);
    window.__fxHostTestApi.setData('a', fragment.innerHTML);
    const html = window.__fxHostTestApi.getData('a');
    window.__fxHostTestApi.setData('b', html);
    return { original: html, reopened: window.__fxHostTestApi.getData('b') };
  }, { sources, legacyAttribute: legacyFormulaAttribute });
  expect(exported.reopened).toBe(exported.original);
  expect(exported.original).not.toContain(legacyFormulaAttribute);
  expect(exported.original).not.toContain('stale fallback');
  expect(exported.original).not.toContain('contenteditable');
  expect(exported.original).not.toContain('<svg');

  const noScript = await browser.newPage({ javaScriptEnabled: false });
  try {
    await noScript.route('**/exported-formula.html', (route) => route.fulfill({
      contentType: 'text/html; charset=utf-8',
      body: '<!doctype html><meta charset="utf-8"><title>Formula export without JavaScript</title>'
        + '<main><h1>Formula export without JavaScript</h1>' + exported.original + '</main>',
    }));
    await noScript.goto('http://127.0.0.1/exported-formula.html');
    const formulas = noScript.locator('[data-fx-type="formula"]');
    await expect(formulas).toHaveCount(sources.length * 2);
    for (const mode of ['inline', 'block']) {
      const group = noScript.locator('[data-fx-display="' + mode + '"]');
      for (const [index, source] of sources.entries()) {
        const formula = group.nth(index);
        await expect(formula).toHaveAttribute('data-latex', source);
        await expect(formula).toHaveText(source || '\\square');
        await expect(formula).toBeVisible();
        await expect(formula.locator('*')).toHaveCount(0);
        expect(await formula.evaluate((element) => Array.from(element.childNodes, (node) => node.nodeType))).toEqual([3]);
      }
    }
    await expect(noScript.getByText('ordinary prose without source', { exact: false })).toBeVisible();
    await expect(noScript.locator('[data-fx-target="missing"]')).toHaveText('[??]');
    await noScript.screenshot({ path: testInfo.outputPath('ck-no-script-text.png') });
  } finally {
    await noScript.close();
  }
});

for (const hasDestination of [false, true]) {
  test('handles repeated clipboard IDs' + (hasDestination ? 'with destination' : 'without destination'), async ({ page }, testInfo) => {
    const editor = await openHost(page);
    const start = (hasDestination ? block('A', 'shared') : '') + '<p>Existing paragraph</p>';
    await page.evaluate((html) => window.__fxHostTestApi.setData('a', html), start);
    const before = await save(page);
    await editor.getByText('Existing paragraph', { exact: true }).click();
    await page.keyboard.press('End');
    await paste(editor, sharedFragment(true));
    const count = hasDestination ? 3 : 2;
    await expect.poll(async () => (await save(page)).formulas.length).toBe(count);
    const first = await save(page);
    const copyIds = first.formulas.filter((formula) => formula.source !== 'A').map((formula) => formula.id);
    expect(new Set(copyIds).size).toBe(2);
    expect(copyIds).not.toContain(null);
    expect(copyIds).not.toContain('shared');
    expect(first.refs).toEqual([{ target: 'shared', label: hasDestination ? '(1)' : '[??]' }]);
    expect(first.text).toContain('Existing paragraph');
    expect(first.text).toContain('Pasted paragraph');
    expect(first.formulas.filter((formula) => formula.source === 'A')).toEqual(before.formulas);
    const copiedRef = editor.locator('[data-fx-target="shared"] .fx-reference__content');
    await expect(copiedRef).toHaveText(hasDestination ? '(1)' : '[??]');
    if (hasDestination) {
      await expect(copiedRef).toHaveAttribute('role', 'link');
      await copiedRef.press('Enter');
      await expect(editor.locator('[data-fx-id="shared"] .fx-formula__content')).toHaveClass(/fx-formula--highlight/u);
    } else {
      await expect(copiedRef).not.toHaveAttribute('role', 'link');
    }
    await page.screenshot({ path: testInfo.outputPath(hasDestination ? 'ck-duplicate-id-resolved.png' : 'ck-duplicate-id-missing.png') });

    await editor.press('Control+z');
    await expect.poll(() => save(page)).toEqual(before);
    await editor.press('Control+y');
    await expect.poll(() => save(page)).toEqual(first);

    await paste(editor, sharedFragment(true));
    await expect.poll(async () => (await save(page)).formulas.length).toBe(count + 2);
    const repeated = await save(page);
    const ids = repeated.formulas.filter((formula) => formula.source !== 'A').map((formula) => formula.id);
    expect(new Set(ids).size).toBe(4);
    expect(repeated.refs).toEqual([first.refs[0], first.refs[0]]);

    await page.evaluate((html) => window.__fxHostTestApi.setData('a', html), start);
    await editor.getByText('Existing paragraph', { exact: true }).click();
    await page.keyboard.press('End');
    await paste(editor, sharedFragment(false));
    await expect.poll(async () => (await save(page)).formulas.length).toBe(count - 1);
    const unique = await save(page);
    expect(unique.refs[0]?.target).toBe(unique.formulas.find((formula) => formula.source === 'B')?.id);
    expect(unique.refs[0]?.target).not.toBe('shared');

    await page.evaluate((html) => window.__fxHostTestApi.setData('a', html), sharedFragment(true));
    const full = await save(page);
    expect(full.formulas[0]).toMatchObject({ source: 'B', id: 'shared' });
    expect(full.formulas[1]?.id).not.toBe('shared');
    expect(full.refs).toEqual([{ target: 'shared', label: '(1)' }]);
  });
}

test('does not allocate an unresolved clipboard target to a formula without an ID', async ({ page }) => {
  const editor = await openHost(page);
  await editor.click();
  await paste(editor, '<p>Missing target ' + reference('fx-0') + '</p>' + block('A'));
  await expect.poll(async () => (await save(page)).formulas.length).toBe(1);
  const result = await save(page);
  expect(result.formulas[0]?.id).not.toBe('fx-0');
  expect(result.refs).toEqual([{ target: 'fx-0', label: '[??]' }]);
});

test('keeps custom IDs and allowlisted metadata through save, paste and history', async ({ page }) => {
  await openBlankHost(page, '/?hostExtensions=1');
  await expect.poll(() => page.evaluate(() => window.__fxHostTestApi.ready('a'))).toBe(true);
  const saved = await page.evaluate((source) => {
    const api = window.__fxHostTestApi;
    api.setData('a', source);
    const first = api.getData('a');
    api.setData('b', first);
    return [first, api.getData('b')];
  }, documentWithExtension);
  for (const html of saved) expectHostExtensionOutput(html);

  const editor = fieldRoot(page, 'a').locator('.ck-editor__editable');
  const get = () => page.evaluate(() => window.__fxHostTestApi.getData('a'));
  await page.evaluate(() => window.__fxHostTestApi.setData('a', '<p>Destination</p>'));
  await editor.getByText('Destination', { exact: true }).click();
  await page.keyboard.press('End');
  await paste(editor, saved[0]);
  await expect.poll(get).toContain('data-fx-ext-chapter="appendix-v1"');
  const pasted = await get();
  expect(pasted).toMatch(/data-fx-id="demo-inline-[1-9][0-9]*"/u);
  await editor.press('Control+z');
  await expect.poll(get).not.toContain('data-fx-ext-chapter');
  await editor.press('Control+y');
  await expect.poll(get).toBe(pasted);
});
