import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import {
  cancelButton,
  cancelModal,
  closeButton,
  confirmModal,
  dialog,
  expectToolbarButtonFocused,
  fieldFormulaWidget,
  focusOnFormulaWidget,
  getFormulaLatex,
  getReadonlyState,
  openModalOnField,
  typeAfterGlyph,
  typeInModalEditor,
} from './helpers';

/**
 * EDITOR-007 AC06–AC09（S4-B01–B04）：取消保留原值。
 * 三条关闭路径（取消按钮 / Esc / 关闭控件）都不写回；重开无残留。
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

test('AC06 取消按钮：保留原值，焦点返回触发器', async ({ page }) => {
  await writeFormulaToFieldA(page);
  const before = await getFormulaLatex(page, 'a');

  await openModalOnField(page, 'a');
  await cancelButton(page).click();
  await expect(dialog(page)).not.toBeVisible();

  expect(await getFormulaLatex(page, 'a')).toBe(before);
  await expectToolbarButtonFocused(page, 'a');
});

test('AC07 Esc 关闭：保留原值（键盘路径）', async ({ page }) => {
  await writeFormulaToFieldA(page);
  const before = await getFormulaLatex(page, 'a');

  await openModalOnField(page, 'a');
  await page.keyboard.press('Escape');
  await expect(dialog(page)).not.toBeVisible();

  expect(await getFormulaLatex(page, 'a')).toBe(before);
});

test('AC08 关闭控件：保留原值（第三条关闭路径）', async ({ page }) => {
  await writeFormulaToFieldA(page);
  const before = await getFormulaLatex(page, 'a');

  await openModalOnField(page, 'a');
  await closeButton(page).click();
  await expect(dialog(page)).not.toBeVisible();

  expect(await getFormulaLatex(page, 'a')).toBe(before);
});

test('AC09 取消后重开：编辑器无残留（按当前宿主值重新载入）', async ({ page }) => {
  await writeFormulaToFieldA(page);

  // widget 重开（再编辑）：弹窗按当前宿主值载入，不含任何取消掉的输入。
  await fieldFormulaWidget(page, 'a').click();
  await expect(dialog(page)).toBeVisible();
  await expect(dialog(page).locator('.formula-editor__svg text').getByText('q')).toHaveCount(0);

  // 输入一些内容后取消。
  await typeAfterGlyph(page, '1', 'q');
  await cancelModal(page);
  expect(await getFormulaLatex(page, 'a')).toBe('x+1');

  // 再重开：仍按当前宿主值载入，取消的 'q' 不残留。
  await fieldFormulaWidget(page, 'a').click();
  await expect(dialog(page)).toBeVisible();
  await expect(dialog(page).locator('.formula-editor__svg text').getByText('q')).toHaveCount(0);
  await cancelModal(page);

  expect(await getFormulaLatex(page, 'a')).toBe('x+1');
  expect(await getReadonlyState(page)).toEqual({ ok: true, latex: 'x+1' });
});

test('AC06 补充：widget 触发的取消，焦点返回 widget', async ({ page }) => {
  await writeFormulaToFieldA(page);

  await fieldFormulaWidget(page, 'a').click();
  await expect(dialog(page)).toBeVisible();
  await cancelModal(page);

  expect(await getFormulaLatex(page, 'a')).toBe('x+1');
  expect(await focusOnFormulaWidget(page, 'a')).toBe(true);
});
