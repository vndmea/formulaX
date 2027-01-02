import { expect, test } from '@playwright/test';
import {
  openBlankHost,
  cancelButton,
  confirmModal,
  dialog,
  expectToolbarButtonFocused,
  focusInsideDialog,
  modalEditorSurface,
  openModalOnField,
  typeInModalEditor,
} from './helpers';

/**
 * 弹窗键盘与焦点。
 * （原生 IME）由实机验证覆盖（Chrome for Testing + 原生输入法），
 * 本套件不伪造 composition 事件冒充原生路径。
 */

test.beforeEach(async ({ page }) => {
  await openBlankHost(page);
  await expect(page.locator('#editor-a + .ck-editor').getByRole('button', { name: 'Formula', exact: true })).toBeVisible();
});

test('键盘打开：编辑器获得焦点后 Alt+F10 进工具栏，Enter 触发公式按钮', async ({ page }) => {
  // 先把焦点放进字段 A 的编辑区（真实键盘链路的起点）。
  await page.locator('#editor-a + .ck-editor .ck-editor__editable').click();
  await page.keyboard.press('Alt+F10');
  await expect(page.locator('#editor-a + .ck-editor').getByRole('button', { name: 'Formula', exact: true })).toBeFocused();
  await page.keyboard.press('Enter');

  await expect(dialog(page)).toBeVisible();
});

test('焦点陷阱：Tab / Shift+Tab 循环不逃出弹窗', async ({ page }) => {
  await openModalOnField(page, 'a');

  for (let i = 0; i < 12; i += 1) {
    await page.keyboard.press('Tab');
    expect(await focusInsideDialog(page)).toBe(true);
  }
  for (let i = 0; i < 6; i += 1) {
    await page.keyboard.press('Shift+Tab');
    expect(await focusInsideDialog(page)).toBe(true);
  }

  await page.keyboard.press('Escape');
  await expect(dialog(page)).not.toBeVisible();
});

test('Esc 关闭弹窗（键盘路径，焦点返回触发器）', async ({ page }) => {
  await openModalOnField(page, 'a');
  await page.keyboard.press('Escape');

  await expect(dialog(page)).not.toBeVisible();
  await expectToolbarButtonFocused(page, 'a');
});

test('确认关闭后焦点返回触发器（确认路径）', async ({ page }) => {
  await openModalOnField(page, 'a');
  await typeInModalEditor(page, 'x+1');
  await confirmModal(page);

  expect(await focusInsideDialog(page)).toBe(false);
  await expectToolbarButtonFocused(page, 'a');
});

test('取消关闭后焦点返回触发器（取消路径）', async ({ page }) => {
  await openModalOnField(page, 'a');
  await typeInModalEditor(page, 'x+1');
  await cancelButton(page).click();
  await expect(dialog(page)).not.toBeVisible();

  expect(await focusInsideDialog(page)).toBe(false);
  await expectToolbarButtonFocused(page, 'a');
});

test('弹窗语义可访问：dialog 语义、aria-modal、标题与按钮可访问名', async ({ page }) => {
  await openModalOnField(page, 'a');

  const modal = dialog(page);
  await expect(modal).toHaveAttribute('aria-modal', 'true');
  await expect(modal).toHaveAttribute('aria-label', 'Formula Editor');

  // 三条关闭路径与确认/取消/关闭按钮都有可访问名（按演示页英语配置）。
  await expect(page.getByRole('button', { name: 'Confirm' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Cancel' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Close' })).toBeVisible();

  // 弹窗内内核编辑器保持既有可访问语义（role=textbox）。
  await expect(modalEditorSurface(page)).toBeVisible();

  await page.keyboard.press('Escape');
  await expect(dialog(page)).not.toBeVisible();
});
