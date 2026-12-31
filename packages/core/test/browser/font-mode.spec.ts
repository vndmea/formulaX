import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

// 5-P7 批次三第三包（数学字族 22 条命令）——浏览器快照（font-mode）。
// 覆盖：系统栈族 font-family/font-style/font-weight 实际落点、Unicode 映射族
// 映射字形、\pmb 叠影、别名保拼写 roundtrip。约定照 text-mode.spec.ts。

async function openFormula(page: Page, latex: string): Promise<void> {
  const loaded = await page.evaluate((source) => window.formulaDemo.editor.loadLatex(source), latex);
  expect(loaded).toEqual({ ok: true });
}

async function glyphTexts(page: Page): Promise<string[]> {
  return page.evaluate(() =>
    Array.from(document.querySelectorAll('#formula .formula-editor__svg text')).map((node) =>
      node.textContent ?? '',
    ),
  );
}

async function fontFamilies(page: Page): Promise<(string | null)[]> {
  return page.evaluate(() =>
    Array.from(document.querySelectorAll('#formula .formula-editor__svg text')).map((node) =>
      node.getAttribute('font-family'),
    ),
  );
}

async function fontStyles(page: Page): Promise<(string | null)[]> {
  return page.evaluate(() =>
    Array.from(document.querySelectorAll('#formula .formula-editor__svg text')).map((node) =>
      node.getAttribute('font-style'),
    ),
  );
}

async function fontWeights(page: Page): Promise<(string | null)[]> {
  return page.evaluate(() =>
    Array.from(document.querySelectorAll('#formula .formula-editor__svg text')).map((node) =>
      node.getAttribute('font-weight'),
    ),
  );
}

async function glyphShadows(page: Page): Promise<(string | null)[]> {
  return page.evaluate(() =>
    Array.from(document.querySelectorAll('#formula .formula-editor__svg text')).map((node) =>
      node.getAttribute('style'),
    ),
  );
}

async function savedLatex(page: Page): Promise<string> {
  const saved = await page.evaluate(() => window.formulaDemo.editor.save());
  expect(saved).toMatchObject({ ok: true });
  return (saved as { ok: true; latex: string }).latex;
}

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('textbox', { name: 'Formula editor' })).toBeAttached();
});

test('5-P7 font: 系统栈族把 font-family / font-style / font-weight 落到字形', async ({ page }) => {
  await openFormula(page, '\\mathbf{x}');
  expect(await fontWeights(page)).toEqual(['700']);
  const bfFamilies = await fontFamilies(page);
  expect(bfFamilies[0]).toContain('Cambria');
  expect(bfFamilies[0]).toContain('serif');
  expect(await fontStyles(page)).toEqual(['normal']);

  await openFormula(page, '\\mathsf{x}');
  expect(await fontFamilies(page)).toEqual(['Arial, Helvetica, sans-serif']);

  await openFormula(page, '\\mathtt{x}');
  expect(await fontFamilies(page)).toEqual(['Consolas, Menlo, monospace']);

  await openFormula(page, '\\mathit{5}');
  expect(await fontStyles(page)).toEqual(['italic']);

  await openFormula(page, '\\mathrm{a}');
  expect(await fontStyles(page)).toEqual(['normal']);

  await openFormula(page, '\\boldsymbol{x}');
  expect(await fontWeights(page)).toEqual(['700']);
  expect(await fontStyles(page)).toEqual(['italic']);
});

test('5-P7 font: Unicode 映射族把映射字形渲染为正文（mathbb/mathcal/mathscr/mathfrak）', async ({ page }) => {
  await openFormula(page, '\\mathbb{A}');
  expect(await glyphTexts(page)).toEqual(['\u{1D538}']);

  await openFormula(page, '\\mathcal{B}');
  expect(await glyphTexts(page)).toEqual(['ℬ']); // 洞位 Letterlike

  await openFormula(page, '\\mathscr{A}');
  expect(await glyphTexts(page)).toEqual(['\u{1D49C}']); // 与 mathcal 同块

  await openFormula(page, '\\mathfrak{C}');
  expect(await glyphTexts(page)).toEqual(['ℭ']); // 洞位 Letterlike
});

test('5-P7 font: 别名保拼写 roundtrip（\\Bbb/\\bold/\\frak 不折叠）', async ({ page }) => {
  await openFormula(page, '\\Bbb{R}');
  expect(await savedLatex(page)).toBe('\\Bbb{R}');

  await openFormula(page, '\\bold{x}');
  expect(await savedLatex(page)).toBe('\\bold{x}');

  await openFormula(page, '\\frak{x}');
  expect(await savedLatex(page)).toBe('\\frak{x}');
});

test('5-P7 font: 开关形 \\rm 字母补空格 roundtrip、\\cal 解析为 mathcal', async ({ page }) => {
  await openFormula(page, '\\rm x');
  expect(await savedLatex(page)).toBe('\\rm x');

  await openFormula(page, '\\rm x+y');
  expect(await savedLatex(page)).toBe('\\rm x+y');

  await openFormula(page, '\\cal A');
  expect(await savedLatex(page)).toBe('\\cal A');
  expect(await glyphTexts(page)).toEqual(['\u{1D49C}']); // A → mathcal 映射
});

test('5-P7 font: \\pmb 给后代字形加 text-shadow 叠影', async ({ page }) => {
  await openFormula(page, '\\pmb{x}');
  expect(await glyphShadows(page)).toEqual(['text-shadow: 0.02em 0.01em 0.04px']);
  expect(await glyphTexts(page)).toEqual(['x']);
});