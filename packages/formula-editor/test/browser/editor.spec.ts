import { expect, test } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';

async function clickAfterGlyph(page: Page, formula: Locator, glyph: string): Promise<void> {
  const bounds = await formula.locator('.formula-editor__svg text').getByText(glyph, { exact: true }).boundingBox();
  if (!bounds) {
    throw new Error('Formula glyph is missing: ' + glyph);
  }
  await page.mouse.click(bounds.x + bounds.width * 0.8, bounds.y + bounds.height / 2);
}

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('textbox', { name: 'Formula editor' })).toBeAttached();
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
