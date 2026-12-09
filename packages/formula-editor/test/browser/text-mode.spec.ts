import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

async function openFormula(page: Page, latex: string): Promise<void> {
  const loaded = await page.evaluate((source) => window.formulaDemo.editor.loadLatex(source), latex);
  expect(loaded).toEqual({ ok: true });
}

// Viewport x-center of a single rendered character glyph. With text-anchor: middle
// the ink bbox center coincides with the text anchor point, so the center is the
// glyph's advance center regardless of the surrounding boxes.
async function glyphCenterX(page: Page, char: string): Promise<number> {
  return page.evaluate((target) => {
    const glyph = Array.from(document.querySelectorAll('#formula .formula-editor__svg text')).find(
      (node) => node.textContent === target,
    );
    if (!glyph) {
      throw new Error('Formula glyph is missing: ' + target);
    }
    const rect = glyph.getBoundingClientRect();
    return rect.x + rect.width / 2;
  }, char);
}

async function fontFamilies(page: Page): Promise<(string | null)[]> {
  return page.evaluate(() =>
    Array.from(document.querySelectorAll('#formula .formula-editor__svg text')).map((node) =>
      node.getAttribute('font-family'),
    ),
  );
}

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('textbox', { name: 'Formula editor' })).toBeAttached();
});

test('5-P5 text: renders every character with the default serif family and roundtrips', async ({ page }) => {
  await openFormula(page, '\\text{if and only if}');
  // 11 letters + 3 spaces, each a distinct <text> glyph box.
  await expect(page.locator('#formula .formula-editor__svg text')).toHaveCount(14);
  const families = await fontFamilies(page);
  for (const family of families) {
    expect(family).toContain('Cambria');
    expect(family).toContain('serif');
  }
  expect(await page.evaluate(() => window.formulaDemo.editor.save())).toEqual({
    ok: true,
    latex: '\\text{if and only if}',
  });
});

test('5-P5 text: a space spans a real word gap (0.15em–0.35em), not the 0.6em fallback', async ({ page }) => {
  await openFormula(page, '\\text{a b}');
  const withSpace = (await glyphCenterX(page, 'b')) - (await glyphCenterX(page, 'a'));
  await openFormula(page, '\\text{ab}');
  const withoutSpace = (await glyphCenterX(page, 'b')) - (await glyphCenterX(page, 'a'));
  const fontSize = await page.evaluate(() => {
    const glyph = document.querySelector('#formula .formula-editor__svg text');
    return parseFloat(glyph?.getAttribute('font-size') ?? '32');
  });
  const spaceEm = (withSpace - withoutSpace) / fontSize;
  expect(spaceEm).toBeGreaterThan(0.15);
  expect(spaceEm).toBeLessThan(0.35);
});

test('5-P5 text: \\textbf renders weight 700 and \\textit renders italic', async ({ page }) => {
  await openFormula(page, '\\textbf{AB}');
  const weights = await page.evaluate(() =>
    Array.from(document.querySelectorAll('#formula .formula-editor__svg text')).map((node) =>
      node.getAttribute('font-weight'),
    ),
  );
  expect(weights).toEqual(['700', '700']);

  await openFormula(page, '\\textit{C}');
  const styles = await page.evaluate(() =>
    Array.from(document.querySelectorAll('#formula .formula-editor__svg text')).map((node) =>
      node.getAttribute('font-style'),
    ),
  );
  expect(styles).toEqual(['italic']);
});

test('5-P5 text: \\textsf and \\texttt render their QA-approved families（5-Q4 §16 转正）', async ({ page }) => {
  await openFormula(page, '\\textsf{a}');
  expect(await fontFamilies(page)).toEqual(['Arial, Helvetica, sans-serif']);

  await openFormula(page, '\\texttt{a}');
  expect(await fontFamilies(page)).toEqual(['Consolas, Menlo, monospace']);
});