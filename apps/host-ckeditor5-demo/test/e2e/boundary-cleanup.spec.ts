import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import {
  cancelButton,
  cancelModal,
  collectPageErrors,
  confirmButton,
  confirmModal,
  dialog,
  externalModify,
  fieldFormulaWidget,
  getFormulaLatex,
  getReadonlyState,
  openModalOnField,
  readonlySpots,
  typeAfterGlyph,
  typeInModalEditor,
} from './helpers';

/**
 * EDITOR-007 AC25–AC29（S4-F01–F05）：边界与清理。
 * 20 次开关 / 多字段隔离 / 外部改写快照语义 / 宿主销毁清理 / 多处只读。
 */

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#editor-a + .ck-editor').getByRole('button', { name: '公式', exact: true })).toBeVisible();
});

async function writeFormulaToFieldA(page: Page, latex = 'x+1'): Promise<void> {
  await openModalOnField(page, 'a');
  await typeInModalEditor(page, latex);
  await confirmModal(page);
}

test('AC25 连续 20 次开关：无节点累积，状态干净，终值正确', async ({ page }) => {
  for (let i = 0; i < 20; i += 1) {
    await openModalOnField(page, 'a');
    if (i % 2 === 0) {
      await cancelButton(page).click();
      await expect(dialog(page)).not.toBeVisible();
    } else {
      // 不输入直接确认（空内容保存失败，弹窗保持）后取消收尾。
      await confirmButton(page).click();
      await expect(dialog(page)).toBeVisible();
      await cancelButton(page).click();
      await expect(dialog(page)).not.toBeVisible();
    }
    // 无弹窗节点累积：任一时刻 DOM 中的 dialog 元素至多一个。
    expect(await page.locator('dialog').count()).toBeLessThanOrEqual(1);
  }

  // 循环结束后写一个真值，验证编辑路径仍正常。
  await writeFormulaToFieldA(page, 'z');
  expect(await getFormulaLatex(page, 'a')).toBe('z');
});

test('AC26 多字段隔离：字段 A 的公式不进字段 B', async ({ page }) => {
  await writeFormulaToFieldA(page, 'a+1');

  expect(await getFormulaLatex(page, 'a')).toBe('a+1');
  expect(await getFormulaLatex(page, 'b')).toBeNull();
  await expect(fieldFormulaWidget(page, 'b')).toHaveCount(0);

  // 只读展示区只跟踪字段 A。
  await expect
    .poll(() => getReadonlyState(page))
    .toEqual({ ok: true, latex: 'a+1' });

  // 字段 B 独立写回后，A 不受影响。
  await openModalOnField(page, 'b');
  await typeInModalEditor(page, 'b+1');
  await confirmModal(page);
  expect(await getFormulaLatex(page, 'b')).toBe('b+1');
  expect(await getFormulaLatex(page, 'a')).toBe('a+1');
});

test('AC27 外部改写（快照语义）：确认覆盖宿主当前值，取消不回写', async ({ page }) => {
  await writeFormulaToFieldA(page, 'x+1');

  // 确认路径：弹窗以打开时的值为基线，确认覆盖外部改写。
  await fieldFormulaWidget(page, 'a').click();
  await expect(dialog(page)).toBeVisible();
  await externalModify(page, 'a', 'y+9');
  await typeAfterGlyph(page, '1', '2');
  await confirmModal(page);
  expect(await getFormulaLatex(page, 'a')).toBe('x+12');

  // 取消路径：宿主被外部改写后取消，宿主保留外部值（不回写弹窗基线）。
  await fieldFormulaWidget(page, 'a').click();
  await expect(dialog(page)).toBeVisible();
  await externalModify(page, 'a', 'w+7');
  await cancelModal(page);
  expect(await getFormulaLatex(page, 'a')).toBe('w+7');
});

test('AC28 打开中宿主卸载：销毁无未捕获异常，无残留弹窗', async ({ page }) => {
  const errors = await collectPageErrors(page);
  await writeFormulaToFieldA(page, 'x+1');

  await openModalOnField(page, 'a');
  await expect(dialog(page)).toBeVisible();

  // 弹窗打开期间宿主卸载（模拟宿主销毁编辑器 A）。
  await page.evaluate(() => window.__fxHostTestApi.destroyEditor('a'));

  await expect(page.locator('dialog')).toHaveCount(0);
  expect(errors).toEqual([]);

  // 卸载后字段 B 仍可用。
  await openModalOnField(page, 'b');
  await typeInModalEditor(page, 'b');
  await confirmModal(page);
  expect(await getFormulaLatex(page, 'b')).toBe('b');
  expect(errors).toEqual([]);
});

test('AC29 多处只读：两处展示同值且同步更新', async ({ page }) => {
  await writeFormulaToFieldA(page, 'x+1');

  const spots = readonlySpots(page);
  const primarySvg = spots[0].locator('svg.formula-readonly__svg');
  const secondarySvg = spots[1].locator('svg.formula-readonly__svg');
  const expectMatchingRenderedViews = async (latex: string) => {
    for (const svg of [primarySvg, secondarySvg]) {
      await expect(svg).toBeVisible();
      await expect(svg).toHaveAttribute('aria-label', latex);
      // The SVG reserves space before its glyphs are ready to paint.
      await expect(svg.locator('[data-fx-formula-paint]')).toHaveCSS('opacity', '1');
    }
    expect(await primarySvg.evaluate((node) => node.outerHTML)).toBe(
      await secondarySvg.evaluate((node) => node.outerHTML),
    );
  };
  await expectMatchingRenderedViews('x+1');

  // 更新后两处同步刷新且内容一致。
  await fieldFormulaWidget(page, 'a').click();
  await expect(dialog(page)).toBeVisible();
  await typeAfterGlyph(page, '1', '2');
  await confirmModal(page);

  await expect
    .poll(() => getReadonlyState(page))
    .toEqual({ ok: true, latex: 'x+12' });
  await expectMatchingRenderedViews('x+12');
});

test('T7-A1 saves comments and inline math through the CKEditor host and reopens for editing', async ({ page }) => {
  await openModalOnField(page, 'a');
  await dialog(page).locator('input.formula-editor__input').evaluate((input) => {
    const clipboardData = new DataTransfer();
    clipboardData.setData('text/plain', '\\text{a% remove this line\n\\(x^2\\)b}');
    input.dispatchEvent(new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true }));
  });
  await confirmModal(page);
  await expect.poll(() => getFormulaLatex(page, 'a')).toBe('\\text{a\\(x^{2}\\)b}');
  const widget = fieldFormulaWidget(page, 'a');
  await expect(widget).toContainText('x');
  await widget.click();
  await expect(dialog(page)).toBeVisible();
  await typeAfterGlyph(page, 'x', 'y');
  await confirmModal(page);
  await expect.poll(() => getFormulaLatex(page, 'a')).toContain('y');
});
