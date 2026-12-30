import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

const input = (page: Page) => page.getByRole('textbox', { name: 'Formula editor' });
const svg = (page: Page) => page.locator('#formula .formula-editor__svg');
const glyph = (page: Page, value: string) => svg(page).locator('text').getByText(value, { exact: true });

async function load(page: Page, source: string) {
  expect(await page.evaluate((latex) => {
    const editor = window.formulaDemo.editor;
    editor.focus();
    return editor.loadLatex(latex);
  }, source)).toEqual({ ok: true });
}

async function saved(page: Page, latex: string) {
  expect(await page.evaluate(() => window.formulaDemo.editor.save())).toEqual({ ok: true, latex });
}

async function clickGlyph(page: Page, value: string, fraction: number) {
  const bounds = await glyph(page, value).boundingBox();
  if (!bounds) throw new Error('Missing glyph ' + value);
  await page.mouse.click(bounds.x + bounds.width * fraction, bounds.y + bounds.height / 2);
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
  ['textcircled', 'circle[stroke-width]'],
  ['fbox', '[data-fx-role="color-box-border"]'],
  ['sout', '[data-fx-role="strikethrough"]'],
  ['emph', 'text[font-style="italic"]'],
]) {
  test('T7-A1 edits the body of ' + command, async ({ page }) => {
    const prefix = '\\text{a\\' + command + '{';
    await load(page, prefix + 'X}b}');
    await expect(svg(page).locator(mark)).toHaveCount(1);
    await clickGlyph(page, 'X', 0.8);
    await page.keyboard.press('Shift+ArrowLeft');
    expect(await clipboard(page)).toBe('X');
    await clipboard(page, '\\textbar');
    await saved(page, prefix + '\\textbar}b}');
    await page.keyboard.press('Control+z');
    await saved(page, prefix + 'X}b}');
  });
}

test('T7-A1 copies and replaces an opaque verbatim atom', async ({ page }) => {
  await load(page, '\\text{a\\verb|x%{}|b}');
  await clickGlyph(page, 'x%{}', 0.8);
  await page.keyboard.press('Shift+ArrowLeft');
  expect(await clipboard(page)).toBe('\\verb|x%{}|');
  await clipboard(page, '\\verb*|x y|');
  await saved(page, '\\text{a\\verb*|x y|b}');
  await expect(glyph(page, 'x\u2423y')).toBeVisible();
  await page.keyboard.press('Control+z');
  await saved(page, '\\text{a\\verb|x%{}|b}');
});

test('T7-A1 crosses inline math and keeps typing and paste semantics distinct', async ({ page }) => {
  await load(page, '\\textbf{a\\(x\\)b}');
  await expect(glyph(page, 'x')).toHaveAttribute('font-style', 'italic');
  await expect(glyph(page, 'b')).toHaveAttribute('font-weight', '700');
  await clickGlyph(page, 'a', 0.8);
  await page.keyboard.press('ArrowRight');
  await page.keyboard.type('y');
  await saved(page, '\\textbf{a\\(yx\\)b}');
  await clickGlyph(page, 'a', 0.8);
  await page.keyboard.press('Shift+ArrowRight');
  expect(await clipboard(page)).toBe('\\(yx\\)');
  await clipboard(page, '\\(z\\)%disabled\nc');
  await saved(page, '\\textbf{a\\(z\\)cb}');
  await page.keyboard.press('Control+z');
  await saved(page, '\\textbf{a\\(yx\\)b}');
  await page.keyboard.press('Control+Shift+z');
  await clickGlyph(page, 'b', 0.8);
  await page.keyboard.type('~%');
  await saved(page, '\\textbf{a\\(z\\)cb~\\%}');
  await page.getByRole('button', { name: 'Save LaTeX' }).click();
  await page.getByRole('button', { name: 'Reopen saved formula' }).click();
  await saved(page, '\\textbf{a\\(z\\)cb~\\%}');
});


test('T7-A1 positions the strike from the rendered alphabetic baseline', async ({ page }) => {
  for (const source of ['\\text{\\sout{x}}', '\\textsf{\\textbf{\\sout{x}}}']) {
    await load(page, source);
    const geometry = await svg(page).evaluate((element) => {
      const letter = element.querySelector<SVGTextElement>('text')!;
      const strike = element.querySelector<SVGPathElement>('path[data-fx-role="strikethrough"]')!;
      const middleY = letter.getBBox().y;
      letter.setAttribute('dominant-baseline', 'alphabetic');
      const baselineOffset = middleY - letter.getBBox().y;
      letter.setAttribute('dominant-baseline', 'middle');
      const center = letter.y.baseVal.getItem(0).value + letter.dy.baseVal.getItem(0).value;
      const baseline = new DOMPoint(0, center + baselineOffset).matrixTransform(letter.getCTM()!).y;
      const lineY = strike.getPointAtLength(0).matrixTransform(strike.getCTM()!).y;
      return { gap: baseline - lineY, fontSize: Number(letter.getAttribute('font-size')) };
    });
    expect(Math.abs(geometry.gap - 0.2155 * geometry.fontSize)).toBeLessThanOrEqual(0.05);
  }
});

test('T7-A1 restores an expanded text and inline math selection after undo', async ({ page }) => {
  const source = '\\text{ab\\(x\\)cd}';
  await load(page, source);
  await clickGlyph(page, 'b', 0.2);
  for (let index = 0; index < 3; index++) await page.keyboard.press('Shift+ArrowRight');
  expect(await clipboard(page)).toBe('b\\(x\\)');
  await page.keyboard.press('Backspace');
  await saved(page, '\\text{acd}');
  await page.keyboard.press('Control+z');
  await saved(page, source);
  expect(await clipboard(page)).toBe('b\\(x\\)');
});
