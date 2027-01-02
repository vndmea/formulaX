import { documentWithExtension, expectHostExtensionOutput } from '../../../test-utils/host-extensions.mjs';
import { legacyFormulaAttribute } from '../../../test-utils/legacy-formula.mjs';
import { expect, test, type Page } from '@playwright/test';

const formula = '[data-fx-type="formula"]';
const reference = '[data-fx-type="ref"]';
const referenceView = reference + ' > .fx-tiny-formula-view';

function classic(page: Page) {
  return page.frameLocator('#classic_ifr');
}

function block(latex: string, id = ''): string {
  return '<div data-fx-type="formula" data-fx-display="block" data-latex="' + latex + '"'
    + (id ? ' data-fx-id="' + id + '"' : '') + '></div>';
}

function ref(target: string): string {
  return '<span data-fx-type="ref" data-fx-target="' + target + '">Imported label</span>';
}

async function load(page: Page, html: string): Promise<void> {
  await page.evaluate((content) => window.__fxTinyMceTestApi!.setData(content), html);
}

async function paste(page: Page, html: string): Promise<void> {
  await classic(page).getByText('Destination', { exact: true }).click();
  await page.keyboard.press('End');
  await classic(page).locator('body').evaluate((body, content) => {
    const clipboard = new DataTransfer();
    clipboard.setData('text/html', content);
    body.dispatchEvent(new ClipboardEvent('paste', { clipboardData: clipboard, bubbles: true, cancelable: true }));
  }, html);
}

async function history(page: Page, action: 'Undo' | 'Redo'): Promise<void> {
  await page.evaluate((command) => window.__fxTinyMceTestApi!.editor()!.execCommand(command), action);
}

test('a cancelled TinyMCE paste leaves the generated ID available', async ({ page }) => {
  await page.goto('/?hostExtensions=1');
  await expect.poll(() => page.evaluate(() => window.__fxTinyMceTestApi?.ready())).toBe(true);
  await load(page, '<p>Destination</p>');
  await page.evaluate(() => {
    window.__fxTinyMceTestApi!.editor()!.once('PastePostProcess', (event) => event.preventDefault());
  });
  await paste(page, block('x+1', 'source'));
  await expect(classic(page).locator(formula)).toHaveCount(0);
  await paste(page, block('x+1', 'source'));
  await expect(classic(page).locator(formula)).toHaveAttribute('data-fx-id', 'demo-block-1');
});

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await expect.poll(() => page.evaluate(() => window.__fxTinyMceTestApi?.ready())).toBe(true);
});

test('Classic and inline own their dialogs, data and numbering', async ({ page }) => {
  const editor = classic(page);
  const long = editor.locator('[data-fx-id="long-example"]');
  const inlineEditor = page.locator('#inline');
  await expect(long).toHaveAttribute('contenteditable', 'false');
  await expect(inlineEditor.locator(referenceView)).toHaveText('[inline 10]');
  await expect(editor.locator(referenceView)).toHaveText('[formula 4]');

  await long.dblclick();
  const modal = page.getByRole('dialog', { name: 'Formula Editor' });
  const numbered = modal.getByRole('checkbox', { name: 'Show number' });
  await expect(numbered).toBeChecked();
  await numbered.uncheck();
  await modal.getByRole('button', { name: 'Confirm', exact: true }).click();
  await expect(modal).toHaveCount(0);
  await expect(long).toHaveAttribute('data-fx-numbered', 'false');
  await expect(editor.locator(referenceView)).toHaveText('[??]');
  await expect(inlineEditor.locator(referenceView)).toHaveText('[inline 10]');
  await history(page, 'Undo');
  await expect(editor.locator(referenceView)).toHaveText('[formula 4]');
  await editor.locator(referenceView).press('Enter');
  await expect(long).toHaveClass(/fx-formula--highlight/);
  await history(page, 'Redo');
  await expect(editor.locator(referenceView)).toHaveText('[??]');
  await history(page, 'Undo');

  await page.evaluate(() => {
    const classicEditor = window.__fxTinyMceTestApi!.editor()!;
    const formula = classicEditor.getBody().querySelector('[data-fx-id="long-example"]')!;
    classicEditor.focus();
    classicEditor.selection.select(formula);
    classicEditor.execCommand('Delete');
  });
  await expect(long).toHaveCount(0);
  await expect(editor.locator(referenceView)).toHaveText('[??]');
  await history(page, 'Undo');
  await expect(long).toHaveAttribute('data-fx-id', 'long-example');
  await expect(editor.locator(referenceView)).toHaveText('[formula 4]');

  await editor.locator('p').last().click();
  await page.keyboard.press('End');
  await page.locator('#classic-panel').getByRole('button', { name: 'Insert formula reference', exact: true }).click();
  const picker = page.getByRole('dialog', { name: 'Insert formula reference' });
  await expect(picker.locator('.formula-readonly__svg')).toHaveCount(2);
  for (const target of ['average', 'long-example']) {
    await expect(picker.locator('button[data-fx-target="' + target + '"] .formula-readonly__svg')).toBeVisible();
  }
  await page.keyboard.press('Escape');
  await expect(picker).toHaveCount(0);

  const savedInline = await page.evaluate(() => {
    const inline = window.__fxTinyMceTestApi!.editor('inline')!;
    const html = inline.getContent();
    inline.setContent(html);
    return html;
  });
  expect(savedInline).toContain('data-fx-id="inline-example"');
  expect(savedInline).not.toMatch(/<svg|contenteditable/u);
  await expect(inlineEditor.locator(referenceView)).toHaveText('[inline 10]');

  await inlineEditor.locator('[data-fx-id="inline-example"]').dblclick();
  await expect(numbered).toBeChecked();
  await page.evaluate(() => window.__fxTinyMceTestApi!.editor('inline')!.remove());
  await expect(modal).toHaveCount(0);
  await expect(editor.locator(referenceView)).toHaveText('[formula 4]');
});

test('Classic export emits plain LaTeX even for stale or invalid input', async ({ page, browser }) => {
  const value = String.raw`\text{汉字 " & < >}`;
  const legacy = '<span ' + legacyFormulaAttribute + '="true" data-fx-id="legacy" data-latex="x+1">Stale</span>';
  const encoded = value.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
  await load(page, '<p><strong>Ordinary text</strong> ' + legacy + ' ' + ref('b') + '</p>'
    + block('x+y', 'b') + block(encoded, 'special') + block(String.raw`\notAFormulaXCommand{x}`, 'invalid'));
  await page.getByRole('button', { name: 'Save HTML' }).click();
  const output = await page.getByRole('textbox', { name: 'Document HTML', exact: true }).inputValue();
  expect(output).not.toContain(legacyFormulaAttribute);
  expect(output).not.toMatch(/<svg|contenteditable|Stale|Imported label/u);
  const context = await browser.newContext({ javaScriptEnabled: false });
  try {
    const rendered = await context.newPage();
    await rendered.setContent(output);
    await expect(rendered.locator('strong')).toHaveText('Ordinary text');
    await expect(rendered.locator('[data-fx-id="special"]')).toHaveText(value);
    await expect(rendered.locator('[data-fx-id="special"]')).toHaveAttribute('data-latex', value);
    await expect(rendered.locator('[data-fx-id="invalid"]')).toHaveText(String.raw`\notAFormulaXCommand{x}`);
    await expect(rendered.locator('[data-fx-id="legacy"]')).toHaveText('x+1');
    await expect(rendered.locator(reference)).toHaveText('[formula 3]');
    await expect(rendered.locator(formula + ' *')).toHaveCount(0);
  } finally {
    await context.close();
  }
  await page.getByRole('button', { name: 'Reopen HTML' }).click();
  await expect(classic(page).locator('[data-fx-id="special"]')).toHaveAttribute('data-latex', value);
});

for (const existing of [true, false]) {
  test('duplicate clipboard IDs preserve the original target, existing=' + existing, async ({ page }) => {
    const editor = classic(page);
    const destination = (existing ? block('A', 'shared') : '') + '<p>Destination</p>';
    const fixture = '<p>' + ref('shared') + ' <strong>Copied text</strong></p>' + block('B', 'shared') + block('C', 'shared');
    await load(page, destination);
    await page.evaluate(() => window.__fxTinyMceTestApi!.editor()!.undoManager.reset());
    await paste(page, fixture);
    await expect(editor.locator(formula)).toHaveCount(existing ? 3 : 2);
    const ids = await editor.locator(formula).evaluateAll((nodes) => nodes.map((node) => node.getAttribute('data-fx-id')));
    expect(ids).not.toContain(null);
    expect(new Set(ids).size).toBe(ids.length);
    await expect(editor.locator(reference)).toHaveAttribute('data-fx-target', 'shared');
    await expect(editor.locator(referenceView)).toHaveText(existing ? '[formula 3]' : '[??]');
    await expect(editor.locator('strong')).toHaveText('Copied text');
    if (existing) {
      await editor.locator(referenceView).press('Enter');
      await expect(editor.locator('[data-fx-id="shared"]')).toHaveClass(/fx-formula--highlight/);
    } else {
      expect(ids).not.toContain('shared');
      await expect(editor.locator(referenceView)).not.toHaveAttribute('role', 'link');
    }
    await history(page, 'Undo');
    await expect(editor.locator(formula)).toHaveCount(existing ? 1 : 0);
    await expect(editor.locator(reference)).toHaveCount(0);
    await history(page, 'Redo');
    await expect(editor.locator(reference)).toHaveAttribute('data-fx-target', 'shared');
    expect(await editor.locator(formula).evaluateAll((nodes) => nodes.map((node) => node.getAttribute('data-fx-id')))).toEqual(ids);
    await paste(page, fixture);
    await expect(editor.locator(formula)).toHaveCount(existing ? 5 : 4);
    const repeated = await editor.locator(formula).evaluateAll((nodes) => nodes.map((node) => node.getAttribute('data-fx-id')));
    expect(new Set(repeated).size).toBe(repeated.length);
    await expect(editor.locator(reference)).toHaveCount(2);
  });
}

test('unique clipboard match, reference only, and duplicate document import use distinct rules', async ({ page }) => {
  const editor = classic(page);
  await load(page, block('A', 'shared') + '<p>Destination</p>');
  await paste(page, '<p>' + ref('shared') + '</p>' + block('B', 'shared'));
  await expect(editor.locator(referenceView)).toHaveText('[formula 4]');
  const copied = await editor.locator('[data-latex="B"]').getAttribute('data-fx-id');
  expect(copied).not.toBe('shared');
  await expect(editor.locator(reference)).toHaveAttribute('data-fx-target', copied!);
  await paste(page, '<p>' + ref('shared') + '</p>');
  await expect(editor.locator('[data-fx-target="shared"] > .fx-tiny-formula-view')).toHaveText('[formula 3]');

  await load(page, '<p>Destination</p>');
  await paste(page, '<p>' + ref('fx-0') + '</p>' + block('D'));
  await expect(editor.locator(reference)).toHaveAttribute('data-fx-target', 'fx-0');
  await expect(editor.locator(referenceView)).toHaveText('[??]');
  await expect(editor.locator(formula)).not.toHaveAttribute('data-fx-id', 'fx-0');

  await load(page, '<p>' + ref('shared') + '</p>' + block('B', 'shared') + block('C', 'shared'));
  await expect(editor.locator('[data-latex="B"]')).toHaveAttribute('data-fx-id', 'shared');
  await expect(editor.locator('[data-latex="C"]')).not.toHaveAttribute('data-fx-id', 'shared');
  await expect(editor.locator(referenceView)).toHaveText('[formula 3]');
});

test('iframe viewport changes wrap, keeping identifier, label and bounds', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const editor = classic(page);
  const widget = editor.locator('[data-fx-id="long-example"]');
  const svg = widget.locator('.formula-readonly__svg');
  await expect(svg).toBeVisible();
  const wide = await svg.evaluate((element) => element.getBoundingClientRect().height);
  await page.getByRole('button', { name: 'Narrow editor' }).click();
  await expect.poll(() => svg.evaluate((element) => element.getBoundingClientRect().height)).toBeGreaterThan(wide + 10);
  await expect(editor.locator(referenceView)).toHaveText('[formula 4]');
  await page.getByRole('button', { name: 'Restore editor width' }).click();
  await expect.poll(() => svg.evaluate((element) => element.getBoundingClientRect().height)).toBeCloseTo(wide, 0);
  await page.setViewportSize({ width: 320, height: 800 });
  await expect.poll(() => svg.evaluate((element) => element.getBoundingClientRect().height)).toBeGreaterThan(wide + 10);
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await expect(editor.locator(referenceView)).toHaveText('[formula 4]');
  await widget.dblclick();
  const modal = page.getByRole('dialog', { name: 'Formula Editor' });
  const checkbox = modal.getByRole('checkbox', { name: 'Show number' });
  const confirm = modal.getByRole('button', { name: 'Confirm', exact: true });
  await expect(checkbox).toBeVisible();
  const toggle = (await checkbox.boundingBox())!;
  const button = (await confirm.boundingBox())!;
  expect(toggle.x).toBeLessThan(button.x);
  expect(Math.abs(toggle.y + toggle.height / 2 - (button.y + button.height / 2))).toBeLessThan(5);
});

test('keeps custom IDs and allowlisted metadata through save, paste and history', async ({ page }) => {
  await page.goto('/?hostExtensions=1');
  await expect.poll(() => page.evaluate(() => window.__fxTinyMceTestApi?.ready())).toBe(true);
  await load(page, documentWithExtension);
  const first = await page.evaluate(() => window.__fxTinyMceTestApi!.getData());
  expectHostExtensionOutput(first);
  await load(page, first);
  expectHostExtensionOutput(await page.evaluate(() => window.__fxTinyMceTestApi!.getData()));

  const get = () => page.evaluate(() => window.__fxTinyMceTestApi!.getData());
  await load(page, '<p>Destination</p>');
  await page.evaluate(() => window.__fxTinyMceTestApi!.editor()!.undoManager.reset());
  await paste(page, first);
  await expect.poll(get).toContain('data-fx-ext-chapter="appendix-v1"');
  const pasted = await get();
  expect(pasted).toMatch(/data-fx-id="demo-inline-[1-9][0-9]*"/u);
  await history(page, 'Undo');
  await expect.poll(get).not.toContain('data-fx-ext-chapter');
  await history(page, 'Redo');
  await expect.poll(get).toBe(pasted);
});
