import { expect, test } from '@playwright/test';

// PG-01 冒烟：挂载 → 初始 LaTeX → 插入分数 → 插入结构 → 空槽保存被拒 → 完整式保存 → 按保存结果重开一致。
// 断言只走页面公开入口（window.playgroundEditor）与页面控件，不碰内核内部。

const COMPLETE_LATEX = 'x=\\frac{-b\\pm\\sqrt{b^{2}-4ac}}{2a}';

test('PG-01 playground mounts the refactored editor and round-trips a save', async ({ page }) => {
  await page.goto('/');

  const surface = page.locator('.formula-editor__surface');
  await expect(surface).toBeVisible();

  // 1) 初始 LaTeX 已载入
  const initial = await page.evaluate(() => window.playgroundEditor.getLatex());
  expect(initial).toContain('\\frac');

  // 2) 清空后插入分数，确认 \frac 来自本次插入
  await page.evaluate(() => {
    window.playgroundEditor.loadLatex('');
  });
  await page.locator('#insert-fraction').click();
  const afterInsert = await page.evaluate(() => window.playgroundEditor.getLatex());
  expect(afterInsert).toContain('\\frac');

  // 3) 插入结构：运算符、矩阵环境各来一个
  const structures: ReadonlyArray<readonly [string, string]> = [
    ['#insert-int', '\\int'],
    ['#insert-matrix', 'matrix'],
    ['#insert-cases', 'cases'],
  ];
  for (const [selector, marker] of structures) {
    await page.locator(selector).click();
    const latex = await page.evaluate(() => window.playgroundEditor.getLatex());
    expect(latex).toContain(marker);
  }

  // 4) 空槽公式保存被拒（不写入已保存 LaTeX）
  await page.locator('#save-latex').click();
  await expect(page.locator('#saved-latex')).toHaveText('Fill each slot');

  // 5) 完整公式保存成功，输出即保存结果
  await page.evaluate((latex) => {
    window.playgroundEditor.loadLatex(latex);
  }, COMPLETE_LATEX);
  await page.locator('#save-latex').click();
  const savedText = ((await page.locator('#saved-latex').textContent()) ?? '').trim();
  expect(savedText).toContain('\\frac');
  expect(savedText).toContain('\\sqrt');

  // 6) 按保存结果重开（destroy + 重新挂载 + loadLatex），内容一致
  await page.locator('#reopen-latex').click();
  const reopened = await page.evaluate(() => window.playgroundEditor.getLatex());
  expect(reopened).toBe(savedText);
  await expect(page.locator('.formula-editor__surface')).toBeVisible();
});