import { expect, test } from '@playwright/test';

// PG-01 冒烟：挂载 → 初始 LaTeX → 插入分数 → 插入结构 → 空槽保存被拒 → 完整式保存 → 按保存结果重开一致。
// 断言只走页面公开入口（window.playgroundEditor）与页面控件，不碰内核内部。

const COMPLETE_LATEX = 'x=\\frac{-b\\pm\\sqrt{b^{2}-4ac}}{2a}';

test.use({ viewport: { width: 1280, height: 760 }, deviceScaleFactor: 2 });

test('PG-01 playground mounts the refactored editor and round-trips a save', async ({ page }, testInfo) => {
  await page.goto('/');

  const surface = page.locator('.formula-editor__surface');
  await expect(surface).toBeVisible();
  const toolbar = page.getByRole('toolbar');
  await expect(toolbar.getByRole('button', { name: 'Formula presets', exact: true })).toBeVisible();
  await expect(toolbar.locator('[data-fx-toolbar-section="frequent"]')).toHaveCount(0);
  expect(await toolbar.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);
  await page.screenshot({ path: testInfo.outputPath('playground-desktop.png'), fullPage: true });

  // 1) 初始 LaTeX 已载入
  const initial = await page.evaluate(() => window.playgroundEditor.getLatex());
  expect(initial).toContain('\\frac');

  // 2) 清空后插入分数，确认 \frac 来自本次插入
  await page.evaluate(() => {
    window.playgroundEditor.loadLatex('');
  });
  await page.getByRole('button', { name: 'Fractions and roots', exact: true }).click();
  await page.getByRole('region', { name: 'Fractions and roots' }).getByRole('button', { name: 'Fraction', exact: true }).click();
  const afterInsert = await page.evaluate(() => window.playgroundEditor.getLatex());
  expect(afterInsert).toContain('\\frac');

  // 3) 插入结构：运算符、矩阵环境各来一个
  const structures: ReadonlyArray<readonly [string, string, string]> = [
    ['Large operators', 'Integral', '\\int'],
    ['Matrices and cases', 'Matrix', 'matrix'],
    ['Matrices and cases', 'Cases', 'cases'],
  ];
  for (const [group, label, marker] of structures) {
    await page.getByRole('button', { name: group, exact: true }).click();
    await page.getByRole('region', { name: group }).getByRole('button', { name: label, exact: true }).click();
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
test('T10 switches layouts in place and preserves explicit Frequent order after reload', async ({ page }) => {
  await page.goto('/');
  const selector = page.getByLabel('Toolbar layout');
  const frequent = page.locator('[data-fx-toolbar-section="frequent"]');
  const layout = page.getByRole('toolbar');
  const handle = await page.evaluateHandle(() => window.playgroundEditor);
  await page.evaluate(() => window.playgroundEditor.loadLatex('x'));
  const example = page.getByRole('checkbox', { name: 'Show Frequent example' });
  await example.check();

  await frequent.getByRole('button', { name: 'Pi', exact: true }).click();
  const chosen = await page.evaluate(() => window.playgroundEditor.getLatex());
  expect(chosen).toContain('\\pi');
  const state = () => page.evaluate(() => ({
    latex: window.playgroundEditor.getLatex(),
    selection: window.playgroundEditor.getSelection(),
    canUndo: window.playgroundEditor.canUndo(),
  }));
  const edited = await state();

  await example.uncheck();
  await expect(layout.getByRole('button', { name: 'Formula presets', exact: true })).toBeVisible();
  await selector.selectOption('minimal');
  await expect(frequent).toHaveCount(0);
  await expect(layout.locator('button[data-fx-toolbar-item]')).toHaveCount(10);
  expect(await page.evaluate((mounted) => mounted === window.playgroundEditor, handle)).toBe(true);
  expect(await state()).toEqual(edited);

  await layout.getByRole('button', { name: 'Undo', exact: true }).click();
  expect(await page.evaluate(() => window.playgroundEditor.getLatex())).toBe('x');
  await layout.getByRole('button', { name: 'Redo', exact: true }).click();
  expect(await page.evaluate(() => window.playgroundEditor.getLatex())).toBe(chosen);

  await selector.selectOption('default');
  await example.check();
  const ranked = frequent.locator('button[data-fx-toolbar-item]').first();
  await expect(ranked).toHaveAccessibleName('Pi');
  await page.reload();
  await example.check();
  await expect(ranked).toHaveAccessibleName('Pi');
  await handle.dispose();
});
