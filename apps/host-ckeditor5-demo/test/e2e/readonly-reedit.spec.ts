import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import {
  confirmModal,
  dialog,
  fieldFormulaWidget,
  getFormulaLatex,
  getReadonlyState,
  openModalOnField,
  readonlySpots,
  typeAfterGlyph,
  typeInModalEditor,
} from './helpers';

/**
 * EDITOR-007 AC10–AC13（S4-C01–C04）：只读展示与再编辑。
 * 同源布局：widget 与只读展示都出自内核 renderFormula（formula-readonly__svg）；
 * 写回刷新：宿主模型变更驱动只读区重渲染；只读不占 Tab；无效串容错。
 */

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#editor-a + .ck-editor').getByRole('button', { name: '公式', exact: true })).toBeVisible();
});

async function writeFormulaToFieldA(page: Page): Promise<void> {
  await openModalOnField(page, 'a');
  await typeInModalEditor(page, 'x+1');
  await confirmModal(page);
}

test('AC10 同源布局：widget 与只读展示都渲染内核只读 SVG', async ({ page }) => {
  await writeFormulaToFieldA(page);

  // 编辑器内 widget：内嵌只读 SVG（EDITOR-007 视图 widget）。
  await expect(fieldFormulaWidget(page, 'a')).toBeVisible();
  // 演示页两处只读展示：同样产出 formula-readonly__svg（同一渲染入口）。
  const spots = readonlySpots(page);
  for (const spot of spots) {
    await expect(spot.locator('svg.formula-readonly__svg')).toBeVisible();
  }
  await expect
    .poll(() => getReadonlyState(page))
    .toEqual({ ok: true, latex: 'x+1' });
});

test('AC11 写回刷新：确认后只读展示区更新到新值', async ({ page }) => {
  await writeFormulaToFieldA(page);
  const countAfterFirst = await page.evaluate(
    () => window.__fxHostTestApi.getReadonlyRenderCount(),
  );

  // 再编辑为 x+12，确认后只读区应同步刷新。
  await fieldFormulaWidget(page, 'a').click();
  await expect(dialog(page)).toBeVisible();
  await typeAfterGlyph(page, '1', '2');
  await confirmModal(page);

  await expect
    .poll(() => getReadonlyState(page))
    .toEqual({ ok: true, latex: 'x+12' });
  expect(await page.evaluate(() => window.__fxHostTestApi.getReadonlyRenderCount())).toBeGreaterThan(
    countAfterFirst,
  );
});

test('AC12 只读不占 Tab：Tab 序不进入只读展示区', async ({ page }) => {
  await writeFormulaToFieldA(page);

  // 从页面工具按钮开始正向 Tab 多次，焦点始终不落入只读展示区。
  await page.locator('#external-modify').focus();
  for (let i = 0; i < 12; i += 1) {
    await page.keyboard.press('Tab');
    const inReadonly = await page.evaluate(() => {
      const active = document.activeElement;
      return Boolean(active && active.closest('.fx-host-readonly'));
    });
    expect(inReadonly).toBe(false);
  }
});

test('AC13 无效串容错：外部写入无效 LaTeX，只读区容错不崩溃', async ({ page }) => {
  await writeFormulaToFieldA(page);

  await page.evaluate(() => {
    window.__fxHostTestApi.externalModify('a', '\\notdefinedcommand');
  });

  // 只读区进入无效态占位（不抛错、页面继续可用）。
  await expect
    .poll(() => getReadonlyState(page))
    .toEqual({ ok: false, latex: '\\notdefinedcommand' });
  for (const spot of readonlySpots(page)) {
    await expect(spot).toHaveAttribute('data-state', 'invalid');
  }

  // 容错后页面仍可用：字段 B 可以正常打开弹窗并写回。
  await openModalOnField(page, 'b');
  await typeInModalEditor(page, 'b');
  await confirmModal(page);
  expect(await getFormulaLatex(page, 'b')).toBe('b');
});
