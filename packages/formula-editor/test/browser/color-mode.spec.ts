import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

async function openFormula(page: Page, latex: string): Promise<void> {
  const loaded = await page.evaluate((source) => window.formulaDemo.editor.loadLatex(source), latex);
  expect(loaded).toEqual({ ok: true });
}

async function glyphFills(page: Page): Promise<(string | null)[]> {
  return page.evaluate(() =>
    Array.from(document.querySelectorAll('#formula .formula-editor__svg text')).map((node) =>
      node.getAttribute('fill'),
    ),
  );
}

async function rectAttributes(
  page: Page,
  role: 'color-box-background' | 'color-box-border',
): Promise<Array<{ fill: string | null; stroke: string | null; strokeWidth: string | null }>> {
  return page.evaluate((target) =>
    Array.from(
      document.querySelectorAll('#formula .formula-editor__svg rect[data-fx-role="' + target + '"]'),
    ).map((node) => ({
      fill: node.getAttribute('fill'),
      stroke: node.getAttribute('stroke'),
      strokeWidth: node.getAttribute('stroke-width'),
    })),
    role,
  );
}

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('textbox', { name: 'Formula editor' })).toBeAttached();
});

test('5-P6 color: \\textcolor colors every glyph via the fill attribute', async ({ page }) => {
  await openFormula(page, '\\textcolor{blue}{F=ma}');
  // F = m a 四个字形，全部继承前景色 blue。
  expect(await glyphFills(page)).toEqual(['blue', 'blue', 'blue', 'blue']);
});

test('5-P6 color: \\textcolor{Red}{x} preserves named color spelling in fill', async ({ page }) => {
  await openFormula(page, '\\textcolor{Red}{x}');
  expect(await glyphFills(page)).toEqual(['Red']);
});

test('5-P6 color: \\colorbox draws a background rect and no border', async ({ page }) => {
  await openFormula(page, '\\colorbox{red}{Black on red}');
  const bg = await rectAttributes(page, 'color-box-background');
  expect(bg).toHaveLength(1);
  expect(bg[0].fill).toBe('red');
  expect(bg[0].stroke).toBeNull();
  const border = await rectAttributes(page, 'color-box-border');
  expect(border).toHaveLength(0);
});

test('5-P6 color: \\fcolorbox draws a border frame and an inner background', async ({ page }) => {
  await openFormula(page, '\\fcolorbox{red}{aqua}{A}');
  const border = await rectAttributes(page, 'color-box-border');
  expect(border).toHaveLength(1);
  expect(border[0].stroke).toBe('red');
  expect(parseFloat(border[0].strokeWidth ?? '')).toBeCloseTo(1.28, 2); // fboxrule 0.04em × 32

  const bg = await rectAttributes(page, 'color-box-background');
  expect(bg).toHaveLength(1);
  expect(bg[0].fill).toBe('aqua');
});