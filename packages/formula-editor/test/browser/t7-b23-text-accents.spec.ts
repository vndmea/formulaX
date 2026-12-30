import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

const svg = '#formula .formula-editor__svg';
const input = (page: Page) => page.getByRole('textbox', { name: 'Formula editor' });
const glyph = (page: Page, name: string) => page.locator(svg).getByText(name, { exact: true });

async function load(page: Page, latex: string) {
  expect(await page.evaluate((source) => {
    const editor = window.formulaDemo.editor;
    editor.focus();
    return editor.loadLatex(source);
  }, latex)).toEqual({ ok: true });
}

async function expectSaved(page: Page, latex: string) {
  expect(await page.evaluate(() => window.formulaDemo.editor.save())).toEqual({ ok: true, latex });
}

async function reopen(page: Page, latex: string) {
  await page.getByRole('button', { name: 'Save LaTeX' }).click();
  await expect(page.locator('#result')).toHaveText(latex);
  await page.getByRole('button', { name: 'Reopen saved formula' }).click();
  await expectSaved(page, latex);
}

function clipboard(page: Page, paste?: string) {
  return input(page).evaluate((element, value) => {
    const data = new DataTransfer();
    if (value !== undefined) data.setData('text/plain', value);
    element.dispatchEvent(new ClipboardEvent(value === undefined ? 'copy' : 'paste', {
      clipboardData: data, bubbles: true, cancelable: true,
    }));
    return data.getData('text/plain');
  }, paste);
}

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await expect(input(page)).toBeAttached();
});

for (const [command, mark] of [
  ['"', '\u00A8'], ["'", '\u02CA'], ['.', '\u02D9'], ['=', '\u02C9'], ['^', '\u02C6'],
  ['`', '\u02CB'], ['~', '\u02DC'], ['H', '\u02DD'], ['r', '\u02DA'], ['u', '\u02D8'], ['v', '\u02C7'],
]) {
  test('T7-B23 edits the body of \\' + command, async ({ page }) => {
    const start = '\\textsf{\\textbf{\\textit{a\\' + command + '{';
    await load(page, start + 'o}b}}}');
    for (const text of [mark, 'o']) {
      await expect(glyph(page, text)).toHaveAttribute('font-family', /Arial/);
      await expect(glyph(page, text)).toHaveAttribute('font-style', 'italic');
      await expect(glyph(page, text)).toHaveAttribute('font-weight', '700');
    }
    const bodyBounds = await glyph(page, 'o').boundingBox();
    if (!bodyBounds) throw new Error('Missing accent body');
    await page.mouse.click(bodyBounds.x + bodyBounds.width * 0.8, bodyBounds.y + bodyBounds.height / 2);
    await page.keyboard.press('Shift+ArrowLeft');
    expect(await clipboard(page)).toBe('o');
    await clipboard(page, '\\i');
    await expect(glyph(page, '\u0131')).toBeVisible();
    const edited = start + '\\i}b}}}';
    await expectSaved(page, edited);
    await reopen(page, edited);
  });
}

test('T7-B23 types a prime run and deletes its glyphs individually', async ({ page }) => {
  await load(page, 'f_{i}');
  await page.keyboard.type("'''");
  await expect(glyph(page, '\u2032')).toHaveCount(3);
  await expectSaved(page, "f_{i}'''");
  await page.keyboard.press('Backspace');
  await expectSaved(page, "f_{i}''");
  await page.keyboard.press('Control+z');
  await expectSaved(page, "f_{i}'''");
  await page.keyboard.press('Control+Shift+z');
  await expectSaved(page, "f_{i}''");
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('Shift+ArrowLeft');
  expect(await clipboard(page)).toBe('\\prime');
  await page.keyboard.press('Backspace');
  await expectSaved(page, "f_{i}'");
  await reopen(page, "f_{i}'");
  await page.keyboard.type('^2');
  await expectSaved(page, "f_{i}'^{2}");
});

test('T7-B23 pastes an entire formula with primes and rolls back rejected input', async ({ page }) => {
  await load(page, 'x');
  await page.keyboard.press('Control+a');
  await clipboard(page, "\\frac{a}{b}''^{2}");
  await expectSaved(page, "\\frac{a}{b}''^{2}");
  await page.keyboard.press('Control+a');
  expect(await clipboard(page)).toBe("\\frac{a}{b}''^{2}");
  const before = await page.evaluate(() => window.formulaDemo.editor.getSelection());
  await clipboard(page, "f^2'");
  await expectSaved(page, "\\frac{a}{b}''^{2}");
  expect(await page.evaluate(() => window.formulaDemo.editor.getSelection())).toEqual(before);
  await page.keyboard.press('Control+z');
  await expectSaved(page, 'x');
  await page.keyboard.press('Control+Shift+z');
  await reopen(page, "\\frac{a}{b}''^{2}");
});

test('T7-B23 keeps pasted accents editable in both kinds of color box', async ({ page }) => {
  for (const prefix of ['\\colorbox{red}{', '\\fcolorbox{red}{blue}{']) {
    await load(page, prefix + 'x}');
    const bodyBounds = await glyph(page, 'x').boundingBox();
    if (!bodyBounds) throw new Error('Missing color box body');
    await page.mouse.click(bodyBounds.x + bodyBounds.width * 0.8, bodyBounds.y + bodyBounds.height / 2);
    await clipboard(page, '\\v{o}');
    await expect(glyph(page, '\u02C7')).toBeVisible();
    const expected = prefix + 'x\\v{o}}';
    await expectSaved(page, expected);
    const before = await page.evaluate(() => window.formulaDemo.editor.getSelection());
    await clipboard(page, '\\v{');
    await expectSaved(page, expected);
    expect(await page.evaluate(() => window.formulaDemo.editor.getSelection())).toEqual(before);
  }
});
