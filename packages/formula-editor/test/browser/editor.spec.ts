import { expect, test } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';

async function clickAfterGlyph(page: Page, formula: Locator, glyph: string): Promise<void> {
  const bounds = await formula.locator('.formula-editor__svg text').getByText(glyph, { exact: true }).boundingBox();
  if (!bounds) {
    throw new Error('Formula glyph is missing: ' + glyph);
  }
  await page.mouse.click(bounds.x + bounds.width * 0.8, bounds.y + bounds.height / 2);
}

async function dragAcrossAlignmentCells(page: Page): Promise<void> {
  const glyphs = page.locator('#formula .formula-editor__svg text');
  const a = await glyphs.getByText('a', { exact: true }).boundingBox();
  const b = await glyphs.getByText('b', { exact: true }).boundingBox();
  if (!a || !b) {
    throw new Error('Expected both first-row glyphs');
  }
  await page.mouse.move(a.x + a.width * 0.2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width * 0.8, b.y + b.height / 2, { steps: 12 });
  await page.mouse.up();
}

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('textbox', { name: 'Formula editor' })).toBeAttached();
});

test('T7-A cross-column paste preserves the next row and undo restores the drag selection', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const source = String.raw`\begin{align}a&b\\c&d\end{align}`;
  expect(await page.evaluate((latex) => window.formulaDemo.editor.loadLatex(latex), source)).toEqual({ ok: true });
  await dragAcrossAlignmentCells(page);
  const selection = await page.evaluate(() => window.formulaDemo.editor.getSelection());
  if (!selection?.anchor) throw new Error('Expected a drag selection');
  expect(selection.anchor.rowId).not.toBe(selection.rowId);
  await expect(page.locator('#formula [data-fx-role="selection"]')).toHaveCount(2);
  await page.keyboard.press('ControlOrMeta+c');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('ab');
  await page.keyboard.press('ArrowRight');
  expect(await page.evaluate(() => window.formulaDemo.editor.getSelection())).toEqual({
    rowId: selection.rowId,
    offset: selection.offset,
  });
  await dragAcrossAlignmentCells(page);

  await page.evaluate(() => navigator.clipboard.writeText('z'));
  await page.keyboard.press('ControlOrMeta+v');
  const saved = { ok: true, latex: String.raw`\begin{align}z&\\c&d\end{align}` };
  expect(await page.evaluate(() => window.formulaDemo.editor.save())).toEqual(saved);
  await page.keyboard.press('ControlOrMeta+z');
  expect(await page.evaluate(() => window.formulaDemo.editor.save())).toEqual({ ok: true, latex: source });
  expect(await page.evaluate(() => window.formulaDemo.editor.getSelection())).toEqual(selection);
  await expect(page.locator('#formula [data-fx-role="selection"]')).toHaveCount(2);
  await page.keyboard.press('ControlOrMeta+Shift+z');
  expect(await page.evaluate(() => window.formulaDemo.editor.save())).toEqual(saved);
  expect(await page.evaluate((latex) => window.formulaDemo.editor.loadLatex(latex), saved.latex)).toEqual({ ok: true });
  expect(await page.evaluate(() => window.formulaDemo.editor.save())).toEqual(saved);
});

test('T7-A cross-column cut preserves unselected cells and keeps the clipboard if rejected', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const partial = String.raw`\begin{align}xa&by\\c&d\end{align}`;
  expect(await page.evaluate((latex) => window.formulaDemo.editor.loadLatex(latex), partial)).toEqual({ ok: true });
  await dragAcrossAlignmentCells(page);
  const selection = await page.evaluate(() => window.formulaDemo.editor.getSelection());
  await page.keyboard.press('ControlOrMeta+x');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('ab');
  expect(await page.evaluate(() => window.formulaDemo.editor.save())).toEqual({
    ok: true, latex: String.raw`\begin{align}x&y\\c&d\end{align}`,
  });
  await page.keyboard.press('ControlOrMeta+z');
  expect(await page.evaluate(() => window.formulaDemo.editor.save())).toEqual({ ok: true, latex: partial });
  expect(await page.evaluate(() => window.formulaDemo.editor.getSelection())).toEqual(selection);

  const wholeRow = String.raw`\begin{align}a&b\\c&d\end{align}`;
  expect(await page.evaluate((latex) => window.formulaDemo.editor.loadLatex(latex), wholeRow)).toEqual({ ok: true });
  await dragAcrossAlignmentCells(page);
  const rejectedSelection = await page.evaluate(() => window.formulaDemo.editor.getSelection());
  await page.evaluate(() => navigator.clipboard.writeText('keep'));
  await page.keyboard.press('ControlOrMeta+x');
  await expect(page.getByText('Cut would leave an alignment row empty.')).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('keep');
  expect(await page.evaluate(() => window.formulaDemo.editor.save())).toEqual({ ok: true, latex: wholeRow });
  expect(await page.evaluate(() => window.formulaDemo.editor.getSelection())).toEqual(rejectedSelection);
});

test('T7-A A03 ampersand fills the existing pair in a short alignat row', async ({ page }) => {
  const opening = String.raw`\begin{alignat}{2}a&=b&c&=d\\e&=f`;
  const end = String.raw`\end{alignat}`;
  expect(await page.evaluate((latex) => window.formulaDemo.editor.loadLatex(latex), opening + end)).toEqual({ ok: true });
  const formula = page.locator('#formula');
  const topGlyph = formula.locator('.formula-editor__svg text').getByText('d', { exact: true });
  const topPosition = await topGlyph.boundingBox();
  await clickAfterGlyph(page, formula, 'f');
  const start = await page.evaluate(() => window.formulaDemo.editor.getSelection());
  await page.keyboard.insertText('&');
  expect((await topGlyph.boundingBox())?.x).toBe(topPosition?.x);
  expect(await page.evaluate(() => window.formulaDemo.editor.save())).toEqual({ ok: true, latex: opening + '&' + end });
  await page.keyboard.press('ControlOrMeta+z');
  expect(await page.evaluate(() => window.formulaDemo.editor.getSelection())).toEqual(start);
  await page.keyboard.press('ControlOrMeta+Shift+z');
  await page.keyboard.insertText('g');
  await page.keyboard.insertText('&');
  await page.keyboard.insertText('h');
  const caret = await page.evaluate(() => window.formulaDemo.editor.getSelection());
  await page.keyboard.press('ArrowUp');
  expect(await page.evaluate(() => window.formulaDemo.editor.getSelection())).not.toEqual(caret);
  await page.keyboard.press('ArrowDown');
  expect(await page.evaluate(() => window.formulaDemo.editor.getSelection())).toEqual(caret);
  await page.keyboard.insertText('&');
  expect(await page.evaluate(() => window.formulaDemo.editor.getSelection())).toEqual(caret);
  const saved = { ok: true, latex: opening + '&g&h' + end };
  expect(await page.evaluate(() => window.formulaDemo.editor.save())).toEqual(saved);
  expect(await page.evaluate((latex) => window.formulaDemo.editor.loadLatex(latex), saved.latex)).toEqual({ ok: true });
  expect(await page.evaluate(() => window.formulaDemo.editor.save())).toEqual(saved);
});

test('EDITOR-001 AC01 clicks, types and saves a formula', async ({ page }) => {
  const formula = page.locator('#formula');
  await formula.locator('.formula-editor__surface').click();
  await page.keyboard.type('x');
  await expect(formula.locator('.formula-editor__svg text')).toHaveText('x');
  await page.getByRole('button', { name: 'Save LaTeX' }).click();
  await expect(page.locator('#result')).toHaveText('x');
});

test('EDITOR-001 AC02 enters numerator and denominator with Tab', async ({ page }) => {
  await page.getByRole('button', { name: 'Insert fraction' }).click();
  await page.keyboard.type('a');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('textbox', { name: 'Formula editor' })).toBeFocused();
  await page.keyboard.type('b');
  await page.getByRole('button', { name: 'Save LaTeX' }).click();
  await expect(page.locator('#result')).toHaveText('\\frac{a}{b}');
});

test('EDITOR-001 AC07 uses Shift+Tab to return to the numerator', async ({ page }) => {
  await page.getByRole('button', { name: 'Insert fraction' }).click();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.type('a');
  await page.keyboard.press('Tab');
  await page.keyboard.type('b');
  expect(await page.evaluate(() => window.formulaDemo.editor.save())).toEqual({
    ok: true,
    latex: '\\frac{a}{b}',
  });
});

test('EDITOR-001 AC03 and AC04 restore the placeholder, undo and redo', async ({ page }) => {
  const formula = page.locator('#formula');
  await page.evaluate(() => window.formulaDemo.editor.loadLatex('\\frac{a}{b}'));
  await clickAfterGlyph(page, formula, 'b');
  await page.keyboard.press('Backspace');
  await expect(formula.locator('[data-fx-box="placeholder"]')).toHaveCount(1);
  await page.getByRole('button', { name: 'Save LaTeX' }).click();
  await expect(page.locator('#result')).toHaveText('Fill each fraction slot');
  await expect(page.getByRole('textbox', { name: 'Formula editor' })).toBeFocused();
  await page.keyboard.press('ControlOrMeta+z');
  expect(await page.evaluate(() => window.formulaDemo.editor.save())).toEqual({
    ok: true,
    latex: '\\frac{a}{b}',
  });
  await page.keyboard.press('ControlOrMeta+Shift+z');
  await expect(formula.locator('[data-fx-box="placeholder"]')).toHaveCount(1);
});

test('EDITOR-001 B17 clicks the correct slot in a nested fraction after a symbol', async ({ page }) => {
  const formula = page.locator('#formula');
  await page.evaluate(() => window.formulaDemo.editor.loadLatex('x\\frac{\\frac{a}{b}}{c}'));
  await clickAfterGlyph(page, formula, 'b');
  await page.keyboard.type('Z');
  expect(await page.evaluate(() => window.formulaDemo.editor.save())).toEqual({
    ok: true,
    latex: 'x\\frac{\\frac{a}{bZ}}{c}',
  });
});

test('EDITOR-001 AC09 reopens from the saved string with a clean history', async ({ page }) => {
  await page.getByRole('button', { name: 'Insert fraction' }).click();
  await page.keyboard.type('a');
  await page.keyboard.press('Tab');
  await page.keyboard.type('b');
  await page.getByRole('button', { name: 'Save LaTeX' }).click();
  await page.getByRole('button', { name: 'Reopen saved formula' }).click();
  await page.keyboard.press('ControlOrMeta+z');
  expect(await page.evaluate(() => window.formulaDemo.editor.save())).toEqual({
    ok: true,
    latex: '\\frac{a}{b}',
  });
});

test('EDITOR-001 AC11 lets browser Tab leave an empty editor', async ({ page }) => {
  const save = page.getByRole('button', { name: 'Save LaTeX' });
  await save.click();
  await expect(page.locator('#result')).toHaveText('Enter a formula');
  await page.evaluate(() => window.formulaDemo.editor.focus());
  await page.keyboard.press('Tab');
  await expect(save).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(page.getByRole('textbox', { name: 'Formula editor' })).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(page.getByRole('button', { name: 'Insert fraction' })).toBeFocused();
});

for (const position of ['top', 'bottom', 'hidden'] as const) {
  test('EDITOR-002 AC02/AC03/AC04 uses visual and keyboard order for ' + position, async ({ page }) => {
    await page.evaluate((position) => {
      const editor = window.formulaDemo.mount({
        el: document.querySelector<HTMLElement>('#second')!,
        layout: {
          toolbar: { position: position === 'hidden' ? 'top' : position, visible: position !== 'hidden' },
          className: 'spacious',
        },
        plugins: [{
          id: 'math',
          actions: [{ id: 'fraction', label: 'Plugin fraction', run: ({ insertFraction }) => { insertFraction(); } }],
        }],
      });
      editor.focus();
    }, position);

    const second = page.locator('#second');
    await expect(second.locator('.formula-editor__surface')).toHaveCSS('padding-top', '16px');
    await expect(page.locator('#formula .formula-editor__surface')).toHaveCSS('padding-top', '8px');
    const button = second.getByRole('button', { name: 'Plugin fraction' });
    if (position === 'hidden') {
      await expect(button).toHaveCount(0);
      await page.keyboard.press('Shift+Tab');
      await expect(page.getByRole('button', { name: 'Reopen saved formula' })).toBeFocused();
      return;
    }
    await page.keyboard.press(position === 'top' ? 'Shift+Tab' : 'Tab');
    await expect(button).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(second.getByRole('textbox', { name: 'Formula editor' })).toBeFocused();
    await expect(second.locator('[data-fx-box="placeholder"]')).toHaveCount(2);
    expect(await page.evaluate(() => window.formulaDemo.editor.save())).toEqual({ ok: false, reason: 'empty' });
  });
}
