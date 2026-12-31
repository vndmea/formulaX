import { expect, test } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';

async function openFormula(page: Page, latex: string): Promise<void> {
  const loaded = await page.evaluate((source) => {
    const editor = window.formulaDemo.editor;
    const result = editor.loadLatex(source);
    editor.focus();
    return result;
  }, latex);
  expect(loaded).toEqual({ ok: true });
}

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

test('EDITOR-005 AC03/AC08 inserts a sum template from the toolbar and fills its limits with Tab', async ({ page }) => {
  await page.getByRole('button', { name: 'Insert \\sum' }).click();
  // The empty template keeps both limits as required slots; the caret starts in the lower limit.
  expect(await page.evaluate(() => window.formulaDemo.editor.getLatex())).toBe('\\sum_{}^{}');
  expect(await page.evaluate(() => window.formulaDemo.editor.save())).toMatchObject({ ok: false, reason: 'incomplete' });
  await page.keyboard.type('n');
  await page.keyboard.press('Tab');
  await page.keyboard.type('m');
  await page.keyboard.press('Tab');
  await page.keyboard.type('x');
  await page.getByRole('button', { name: 'Save LaTeX' }).click();
  await expect(page.locator('#result')).toHaveText('\\sum_{n}^{m}x');
});

test('EDITOR-005 AC06/AC08 fills a 2×2 matrix template with Tab and exits after the last cell', async ({ page }) => {
  await page.getByRole('button', { name: 'Insert matrix 2×2' }).click();
  await page.keyboard.type('a');
  await page.keyboard.press('Tab');
  await page.keyboard.type('b');
  await page.keyboard.press('Tab');
  await page.keyboard.type('c');
  await page.keyboard.press('Tab');
  await page.keyboard.type('d');
  await page.getByRole('button', { name: 'Save LaTeX' }).click();
  await expect(page.locator('#result')).toHaveText('\\begin{matrix}a&b\\\\c&d\\end{matrix}');
  // Tab from the last cell leaves the matrix, so typing continues after it (C3-13 landing).
  await page.evaluate(() => window.formulaDemo.editor.focus());
  await page.keyboard.press('Tab');
  await page.keyboard.type('x');
  expect(await page.evaluate(() => window.formulaDemo.editor.save())).toEqual({
    ok: true,
    latex: '\\begin{matrix}a&b\\\\c&d\\end{matrix}x',
  });
});

test('EDITOR-005 AC06 moves the caret one column up with ArrowUp inside a matrix', async ({ page }) => {
  const formula = page.locator('#formula');
  await openFormula(page, '\\begin{matrix}a&b\\\\c&d\\end{matrix}');
  await clickAfterGlyph(page, formula, 'c');
  const before = await page.evaluate(() => window.formulaDemo.editor.getSelection());
  await page.keyboard.press('ArrowUp');
  const after = await page.evaluate(() => window.formulaDemo.editor.getSelection());
  expect(after?.rowId).not.toBe(before?.rowId);
  await page.keyboard.type('z');
  await page.getByRole('button', { name: 'Save LaTeX' }).click();
  await expect(page.locator('#result')).toHaveText('\\begin{matrix}az&b\\\\c&d\\end{matrix}');
});

test('EDITOR-005 AC05 types < and > as relation characters', async ({ page }) => {
  await openFormula(page, '');
  await page.keyboard.type('a<b');
  await page.getByRole('button', { name: 'Save LaTeX' }).click();
  await expect(page.locator('#result')).toHaveText('a<b');
  await openFormula(page, '');
  await page.keyboard.type('a>b');
  await page.getByRole('button', { name: 'Save LaTeX' }).click();
  await expect(page.locator('#result')).toHaveText('a>b');
});

test('EDITOR-005 AC04/AC08 inserts \\sin from the toolbar and saves with a space before letters', async ({ page }) => {
  await page.getByRole('button', { name: 'Insert \\sin' }).click();
  await page.keyboard.type('x');
  await page.getByRole('button', { name: 'Save LaTeX' }).click();
  await expect(page.locator('#result')).toHaveText('\\sin x');
});

test('EDITOR-005 AC01 roundtrips pmatrix and \\lim formulas through load and save', async ({ page }) => {
  await openFormula(page, '\\begin{pmatrix}1&2\\\\3&4\\end{pmatrix}');
  await page.getByRole('button', { name: 'Save LaTeX' }).click();
  await expect(page.locator('#result')).toHaveText('\\begin{pmatrix}1&2\\\\3&4\\end{pmatrix}');
  await openFormula(page, '\\lim_{x\\to0}f');
  await page.getByRole('button', { name: 'Save LaTeX' }).click();
  await expect(page.locator('#result')).toHaveText('\\lim_{x\\to0}f');
});

test('EDITOR-005 C3-22 rejects an invalid matrix payload without changing the document', async ({ page }) => {
  await openFormula(page, 'x');
  const outcome = await page.evaluate(() => {
    const editor = window.formulaDemo.editor;
    const before = editor.getLatex();
    const applied = editor.insertStructure({ type: 'matrix', rows: 0, columns: 2, env: 'matrix' });
    return { applied, before, after: editor.getLatex() };
  });
  expect(outcome).toEqual({ applied: false, before: 'x', after: 'x' });
});
