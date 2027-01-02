import { documentWithExtension, expectHostExtensionOutput } from '../../../test-utils/host-extensions.mjs';
import { legacyFormulaAttribute } from '../../../test-utils/legacy-formula.mjs';
import { expect, test, type Page } from '@playwright/test';

function escapeHtml(value: string): string {
  return value.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}

function formula(mode: 'inline' | 'block', latex: string, id?: string, numbered?: boolean): string {
  const tag = mode === 'block' ? 'div' : 'span';
  const attrs = [
    'data-fx-type="formula"',
    'data-fx-display="' + mode + '"',
    'data-latex="' + escapeHtml(latex) + '"',
    id ? 'data-fx-id="' + id + '"' : '',
    numbered === undefined ? '' : 'data-fx-numbered="' + numbered + '"',
  ].filter(Boolean);
  return '<' + tag + ' ' + attrs.join(' ') + '></' + tag + '>';
}

function ref(id: string, label = 'Imported label'): string {
  return '<span data-fx-type="ref" data-fx-target="' + id + '">' + label + '</span>';
}

function formulaNodes(page: Page) { return page.locator('.tiptap [data-fx-type="formula"]'); }
function references(page: Page) { return page.locator('.tiptap [data-fx-type="ref"]'); }

async function load(page: Page, html: string): Promise<void> {
  await page.evaluate((data) => window.__fxTiptapTestApi.setData(data), html);
}

async function paste(page: Page, html: string): Promise<void> {
  await page.locator('.tiptap').focus();
  await page.keyboard.press('Control+End');
  await page.locator('.tiptap').evaluate((element, data) => {
    const clipboard = new DataTransfer();
    clipboard.setData('text/html', data);
    element.dispatchEvent(new ClipboardEvent('paste', { clipboardData: clipboard, bubbles: true, cancelable: true }));
  }, html);
}

async function exported(page: Page): Promise<string> {
  return page.evaluate(() => window.__fxTiptapTestApi.getData());
}

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await expect.poll(() => page.evaluate(() => window.__fxTiptapTestApi?.ready())).toBe(true);
});

test('atom schema, read-only command checks and matched selection', async ({ page }) => {
  const original = await exported(page);
  const details = await page.evaluate(() => {
    const api = window.__fxTiptapTestApi;
    return {
      doc: api.getJson(),
      inline: api.canOpen('inline'),
      block: api.canOpen('block'),
      ref: api.canReference('observations'),
      missingRef: api.canReference('missing'),
    };
  });
  const content = details.doc.content;
  expect(content?.[0]?.content?.map((node) => node.type))
    .toEqual(['text', 'formulaXInline', 'text']);
  const referenceContent = content?.[2]?.content;
  expect(referenceContent?.map((node) => node.type))
    .toEqual(['text', 'formulaXReference', 'text']);
  expect(referenceContent?.[1]).toMatchObject({ type: 'formulaXReference', attrs: { target: 'observations' } });
  expect(details.doc.content?.filter((node) => node.type === 'formulaXBlock')).toHaveLength(2);
  expect([details.inline, details.block, details.ref, details.missingRef]).toEqual([true, true, true, false]);
  expect(await exported(page)).toBe(original);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Undo', exact: true })).toBeDisabled();

  await load(page, '<pre><code>blocked place</code></pre>');
  await page.locator('.tiptap pre').click();
  expect(await page.evaluate(() => window.__fxTiptapTestApi.canOpen('inline'))).toBe(false);
  await page.getByRole('button', { name: 'Insert inline formula', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('actual export preserves authoritative LaTeX and stand-alone no-script text', async ({ page, browser }) => {
  const values = ['\\text{汉字 " & < >}', '', '\\notAFormulaXCommand{x}'];
  const inline = values.map((latex, i) => formula('inline', latex, 'inline' + i)).join('');
  const legacy = '<span ' + legacyFormulaAttribute + '="true" data-latex="x+1" data-fx-id="legacy">Stale formula body</span>';
  const blocks = values.map((latex, i) => formula('block', latex, 'block' + i)).join('');
  await load(page, '<p>Leading <strong>ordinary mark</strong> ' + inline + ' ' + legacy + ' ' + ref('live') + '</p>'
    + blocks + formula('block', 'a+b', 'live') + '<p>Trailing paragraph</p>');
  const result = await exported(page);
  expect(result).not.toContain(legacyFormulaAttribute);
  expect(result).not.toContain('Stale formula body');
  expect(result).not.toContain('<svg');
  expect(result).not.toContain('contenteditable');
  expect(result).not.toContain('role="link"');
  expect(result).not.toContain('tabindex');

  const context = await browser.newContext({ javaScriptEnabled: false });
  try {
    const staticPage = await context.newPage();
    await staticPage.setContent(result);
    await expect(staticPage.locator('strong')).toHaveText('ordinary mark');
    await expect(staticPage.getByText('Trailing paragraph')).toBeVisible();
    for (const [i, latex] of values.entries()) {
      for (const mode of ['inline', 'block']) {
        const node = staticPage.locator('[data-fx-id="' + mode + i + '"]');
        await expect(node).toHaveAttribute('data-latex', latex);
        await expect(node).toHaveText(latex || '\\square');
        await expect(node).toBeVisible();
        await expect(node.locator('*')).toHaveCount(0);
      }
    }
    await expect(staticPage.locator('span[data-fx-id="legacy"]')).toHaveText('x+1');
    await expect(staticPage.locator('span[data-fx-target="live"]')).not.toHaveText('Imported label');
  } finally {
    await context.close();
  }

  await page.getByRole('button', { name: 'Save HTML' }).click();
  await expect(page.getByRole('textbox', { name: 'Document HTML' })).toHaveValue(result);
  await page.getByRole('button', { name: 'Reopen HTML' }).click();
  expect(await exported(page)).toBe(result);
});

for (const existing of [true, false]) {
  test('duplicate paste keeps the original target' + (existing ? 'with destination' : 'without destination'), async ({ page }) => {
    const target = existing ? formula('block', 'a=1', 'shared') : '';
    await load(page, target + '<p>Destination</p>');
    const fixture = '<p>' + ref('shared') + ' <strong>ordinary copied text</strong></p>'
      + formula('block', 'b=2', 'shared') + formula('block', 'c=3', 'shared');
    await paste(page, fixture);
    await expect(formulaNodes(page)).toHaveCount(existing ? 3 : 2);
    const copied = await formulaNodes(page).evaluateAll((elements) => elements
      .filter((element) => element.getAttribute('data-fx-id') !== 'shared')
      .map((element) => element.getAttribute('data-fx-id')));
    expect(copied).toHaveLength(2);
    expect(new Set(copied).size).toBe(2);
    expect(copied.every((id) => typeof id === 'string' && id.length > 0)).toBe(true);
    await expect(references(page)).toHaveAttribute('data-fx-target', 'shared');
    await expect(references(page)).toHaveText(existing ? '3' : '[??]');
    await expect(page.locator('.tiptap strong')).toHaveText('ordinary copied text');
    if (existing) {
      await references(page).press('Enter');
      await expect(page.locator('.tiptap [data-fx-id="shared"]')).toHaveClass(/fx-formula--highlight/);
    } else {
      await expect(references(page)).not.toHaveAttribute('role', 'link');
      await expect(references(page)).not.toHaveAttribute('tabindex', '0');
    }

    await page.getByRole('button', { name: 'Undo', exact: true }).click();
    await expect(formulaNodes(page)).toHaveCount(existing ? 1 : 0);
    await expect(references(page)).toHaveCount(0);
    await page.getByRole('button', { name: 'Redo', exact: true }).click();
    await expect(references(page)).toHaveAttribute('data-fx-target', 'shared');
    for (const id of copied) await expect(page.locator('.tiptap [data-fx-id="' + id + '"]')).toHaveCount(1);

    await paste(page, fixture);
    await expect(formulaNodes(page)).toHaveCount(existing ? 5 : 4);
    const allIds = await formulaNodes(page).evaluateAll((elements) => elements.map((element) => element.getAttribute('data-fx-id')));
    expect(new Set(allIds).size).toBe(allIds.length);
    await expect(references(page)).toHaveCount(2);
  });
}

test('unique match, reference-only paste, reserved IDs and duplicate document import', async ({ page }) => {
  await load(page, formula('block', 'a=1', 'shared') + '<p>Destination</p>');
  await paste(page, '<p>' + ref('shared') + '</p>' + formula('block', 'b=2', 'shared'));
  const copy = formulaNodes(page).filter({ hasNot: page.locator('[data-fx-id="shared"]') });
  await expect(references(page)).toHaveText('4');
  const copiedId = await page.locator('.tiptap [data-latex="b=2"]').getAttribute('data-fx-id');
  expect(copiedId).not.toBe('shared');
  await expect(references(page)).toHaveAttribute('data-fx-target', copiedId!);
  await paste(page, '<p>' + ref('shared') + '</p>');
  await expect(references(page).last()).toHaveAttribute('data-fx-target', 'shared');
  await expect(references(page).last()).toHaveText('3');
  expect(await copy.count()).toBeGreaterThan(0);

  await load(page, '<p>No formulas here</p>');
  await paste(page, '<p>' + ref('fx-0') + '</p>' + formula('block', 'n=1'));
  await expect(references(page)).toHaveAttribute('data-fx-target', 'fx-0');
  await expect(references(page)).toHaveText('[??]');
  await expect(formulaNodes(page)).not.toHaveAttribute('data-fx-id', 'fx-0');

  await load(page, '<p>' + ref('shared') + '</p>' + formula('block', 'b=2', 'shared') + formula('block', 'c=3', 'shared'));
  await expect(formulaNodes(page)).toHaveCount(2);
  await expect(formulaNodes(page).first()).toHaveAttribute('data-fx-id', 'shared');
  await expect(formulaNodes(page).last()).not.toHaveAttribute('data-fx-id', 'shared');
  await expect(references(page)).toHaveText('3');
});

test('wide to narrow to restored wrapping preserves the same reference', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const long = page.locator('.tiptap [data-fx-id="observations"]');
  const svg = long.locator('.formula-readonly__svg');
  await expect(svg).toBeVisible();
  await expect(references(page)).toHaveText('4');
  const wide = await svg.evaluate((element) => element.getBoundingClientRect().height);
  await page.setViewportSize({ width: 320, height: 800 });
  await expect.poll(() => svg.evaluate((element) => element.getBoundingClientRect().height)).toBeGreaterThan(wide + 10);
  await expect(references(page)).toHaveText('4');
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await page.setViewportSize({ width: 1280, height: 800 });
  await expect.poll(() => svg.evaluate((element) => element.getBoundingClientRect().height)).toBeCloseTo(wide, 0);
  await expect(references(page)).toHaveText('4');
});

test('numbered dialog, reference picker, undo and back to focus', async ({ page }) => {
  const existing = page.locator('.tiptap [data-fx-id="observations"]');
  await existing.dblclick();
  const modal = page.getByRole('dialog');
  await expect(modal).toBeVisible();
  const numbered = modal.getByRole('checkbox', { name: 'Show number' });
  await expect(numbered).toBeChecked();
  await numbered.uncheck();
  await modal.getByRole('button', { name: 'Confirm', exact: true }).click();
  await expect(modal).toHaveCount(0);
  await expect(existing).toHaveAttribute('data-fx-numbered', 'false');
  await expect(references(page)).toHaveText('[??]');
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(references(page)).toHaveText('4');
  await expect(references(page)).toHaveAttribute('role', 'link');

  await page.locator('.tiptap').focus();
  expect(await page.evaluate(() => window.__fxTiptapTestApi.selectFormula('observations'))).toBe(true);
  await page.keyboard.press('Backspace');
  await expect(existing).toHaveCount(0);
  await expect(references(page)).toHaveText('[??]');
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(existing).toHaveAttribute('data-fx-id', 'observations');
  await expect(references(page)).toHaveText('4');

  await page.locator('.tiptap').focus();
  await page.keyboard.press('Control+End');
  const trigger = page.getByRole('button', { name: 'Insert formula reference', exact: true });
  await trigger.click();
  const picker = page.getByRole('dialog', { name: 'Insert formula reference' });
  await expect(picker).toBeVisible();
  await expect(picker.locator('.fx-host-reference__choice')).toHaveCount(2);
  await expect(picker.locator('.formula-readonly__svg').first()).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(picker).toHaveCount(0);
  await expect(trigger).toBeFocused();
});

test('read-only during a pending modal prevents writeback and destroy releases dialogs', async ({ page }) => {
  await expect(formulaNodes(page)).toHaveCount(3);
  const html = await exported(page);
  await page.locator('.tiptap [data-fx-id="average"]').dblclick();
  const modal = page.getByRole('dialog');
  const numbered = modal.getByRole('checkbox', { name: 'Show number' });
  await expect(numbered).toBeChecked();
  await numbered.uncheck();
  await page.evaluate(() => window.__fxTiptapTestApi.setEditable(false));
  await modal.getByRole('button', { name: 'Confirm', exact: true }).click();
  await expect(modal).toHaveCount(0);
  expect(await exported(page)).toBe(html);
  await page.evaluate(() => window.__fxTiptapTestApi.setEditable(true));
  await page.locator('.tiptap [data-fx-id="average"]').dblclick();
  await expect(modal).toBeVisible();
  await page.evaluate(() => window.__fxTiptapTestApi.destroy());
  await expect(modal).toHaveCount(0);
  await expect(page.locator('.tiptap')).toHaveCount(0);
});

test('keeps custom IDs and allowlisted metadata through save, paste and history', async ({ page }) => {
  await page.goto('/?hostExtensions=1');
  await expect.poll(() => page.evaluate(() => window.__fxTiptapTestApi?.ready())).toBe(true);
  await load(page, documentWithExtension);
  const first = await exported(page);
  expectHostExtensionOutput(first);
  await load(page, first);
  expectHostExtensionOutput(await exported(page));

  await load(page, '<p>Destination</p>');
  await paste(page, first);
  const pasted = await exported(page);
  expect(pasted).toContain('data-fx-ext-chapter="appendix-v1"');
  expect(pasted).toMatch(/data-fx-id="demo-inline-[1-9][0-9]*"/u);
  await page.locator('[data-action="undo"]').click();
  await expect.poll(() => exported(page)).not.toContain('data-fx-ext-chapter');
  await page.locator('[data-action="redo"]').click();
  await expect.poll(() => exported(page)).toBe(pasted);
});
