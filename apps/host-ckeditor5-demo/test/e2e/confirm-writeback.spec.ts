import { expect, test } from '@playwright/test';
import {
  confirmButton,
  confirmModal,
  dialog,
  fieldFormulaWidget,
  getFormulaLatex,
  getReadonlyRenderCount,
  getReadonlyState,
  openModalOnField,
  typeAfterGlyph,
  typeInModalEditor,
} from './helpers';

/**
 * EDITOR-007 AC01–AC05（S4-A01–A05）：确认后写回。
 * 断言走可观察结果：模型值（window.__fxHostTestApi）、widget 只读 SVG、
 * 只读展示区状态。确认 = save() 成功才写回；save 失败弹窗保持、焦点回必填槽。
 */

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#editor-a + .ck-editor').getByRole('button', { name: '公式', exact: true })).toBeVisible();
  await expect(page.locator('#editor-b + .ck-editor').getByRole('button', { name: '公式', exact: true })).toBeVisible();
});

test('AC01 确认后把 LaTeX 写回宿主字段', async ({ page }) => {
  await openModalOnField(page, 'a');
  await typeInModalEditor(page, 'x+1');
  await confirmModal(page);

  expect(await getFormulaLatex(page, 'a')).toBe('x+1');
  await expect(fieldFormulaWidget(page, 'a')).toBeVisible();
  await expect
    .poll(() => getReadonlyState(page))
    .toEqual({ ok: true, latex: 'x+1' });
});

test('AC02 只写目标字段，另一个宿主字段不受影响', async ({ page }) => {
  await openModalOnField(page, 'a');
  await typeInModalEditor(page, 'x+1');
  await confirmModal(page);

  expect(await getFormulaLatex(page, 'a')).toBe('x+1');
  expect(await getFormulaLatex(page, 'b')).toBeNull();
  await expect(fieldFormulaWidget(page, 'b')).toHaveCount(0);
});

test('AC03 保存失败不写回，弹窗保持并给出失败反馈', async ({ page }) => {
  const renderCountBefore = await getReadonlyRenderCount(page);

  await openModalOnField(page, 'a');
  // 空内容 → save() 返回 {ok:false}：确认不得写回，弹窗保持。
  await confirmButton(page).click();

  await expect(dialog(page)).toBeVisible();
  expect(await getFormulaLatex(page, 'a')).toBeNull();
  expect(await getReadonlyRenderCount(page)).toBe(renderCountBefore);
  // 失败反馈：弹窗内存在告警语义节点（可见失败提示），焦点回到必填槽。
  await expect(dialog(page).locator('[role="alert"], [aria-live]')).not.toHaveCount(0);
  // S4-A03：首个必填槽 = 编辑器内 input（非为视觉容器 .formula-editor__surface）。
  await expect(dialog(page).getByRole('textbox', { name: 'Formula editor' })).toBeFocused();
});

test('AC04 写回的是内核规范化串，且重开再确认幂等', async ({ page }) => {
  await openModalOnField(page, 'a');
  await typeInModalEditor(page, 'x+1');
  await confirmModal(page);
  const first = await getFormulaLatex(page, 'a');
  expect(first).toBe('x+1');

  // 重开（点 widget）再确认，不追加输入：写回值不变（规范化幂等）。
  await fieldFormulaWidget(page, 'a').click();
  await expect(dialog(page)).toBeVisible();
  await confirmModal(page);
  expect(await getFormulaLatex(page, 'a')).toBe(first);
});

test('AC05 连续确认链：多字段交替写回互不串扰', async ({ page }) => {
  await openModalOnField(page, 'a');
  await typeInModalEditor(page, 'a');
  await confirmModal(page);
  expect(await getFormulaLatex(page, 'a')).toBe('a');

  await openModalOnField(page, 'b');
  await typeInModalEditor(page, 'b');
  await confirmModal(page);
  expect(await getFormulaLatex(page, 'b')).toBe('b');
  expect(await getFormulaLatex(page, 'a')).toBe('a');

  // 字段 A 经 widget 重开，在既有公式末尾追加输入，字段 B 保持。
  await fieldFormulaWidget(page, 'a').click();
  await expect(dialog(page)).toBeVisible();
  await typeAfterGlyph(page, 'a', '+2');
  await confirmModal(page);
  expect(await getFormulaLatex(page, 'a')).toBe('a+2');
  expect(await getFormulaLatex(page, 'b')).toBe('b');
});
