import { expect, test } from '@playwright/test';
import {
  cancelModal,
  confirmModal,
  dialog,
  expectToolbarButtonFocused,
  getFormulaLatex,
  openModalOnField,
  typeInModalEditor,
} from './helpers';

test.use({ deviceScaleFactor: 2 });

for (const width of [320, 768, 1280]) {
  test('T8-B keeps the panel in the CKEditor dialog at ' + width + ' px', async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height: 760 });
    await page.goto('/');
    await openModalOnField(page, 'a');

    const modal = dialog(page);
    const toolbar = modal.getByRole('toolbar');
    const sections = toolbar.locator('[data-fx-toolbar-section]');
    await expect(sections).toHaveCount(4);
    const ribbon = await sections.evaluateAll((elements) => {
      const toolbar = elements[0]?.closest('.fx-toolbar');
      const bounds = toolbar?.getBoundingClientRect();
      return {
        rows: new Set(elements.map((element) => Math.round(element.getBoundingClientRect().top))).size,
        fits: !!bounds && elements.every((element) => {
          const section = element.getBoundingClientRect();
          return section.left >= bounds.left && section.right <= bounds.right;
        }),
        overflows: !!toolbar && toolbar.scrollWidth > toolbar.clientWidth,
      };
    });
    await page.mouse.move(0, 0);
    await page.screenshot({ path: testInfo.outputPath('toolbar-default-' + width + '.png') });
    expect(ribbon.fits).toBe(true);
    expect(ribbon.overflows).toBe(false);
    if (width === 320) expect(ribbon.rows).toBeGreaterThan(1);
    else expect(ribbon.rows).toBe(1);

    const group = modal.getByRole('button', { name: '分式与根号', exact: true });
    await group.hover();
    await expect(group).toHaveCSS('background-color', 'rgb(235, 247, 230)');
    await group.focus();
    await page.keyboard.press('Enter');
    await expect(group).toHaveCSS('background-color', 'rgb(224, 240, 221)');
    await page.mouse.move(0, 0);
    const panel = modal.getByRole('region', { name: '分式与根号', exact: true });
    await expect(panel).toBeVisible();
    await expect(panel.getByRole('button', { name: '分式', exact: true })).toBeFocused();

    const box = await panel.boundingBox();
    const bounds = await modal.boundingBox();
    expect(box).not.toBeNull();
    expect(bounds).not.toBeNull();
    if (!box || !bounds) throw new Error('Panel or dialog layout unavailable.');
    expect(box.x).toBeGreaterThanOrEqual(Math.max(0, bounds.x) - 1);
    expect(box.x + box.width).toBeLessThanOrEqual(Math.min(width, bounds.x + bounds.width) + 1);
    expect(box.y).toBeGreaterThanOrEqual(Math.max(0, bounds.y) - 1);
    expect(box.y + box.height).toBeLessThanOrEqual(Math.min(760, bounds.y + bounds.height) + 1);
    const screenshot = testInfo.outputPath('toolbar-panel-' + width + '.png');
    await page.screenshot({ path: screenshot });
    await testInfo.attach('toolbar-panel-' + width, { path: screenshot, contentType: 'image/png' });

    await page.keyboard.press('Escape');
    await expect(panel).toBeHidden();
    await expect(modal).toBeVisible();
    await expect(group).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(modal).toBeHidden();
    await expectToolbarButtonFocused(page, 'a');
  });
}

test('T8-B restores frequent usage after reopening and reloading, independently per field', async ({ page }) => {
  await page.goto('/');
  const frequent = dialog(page).locator('[data-fx-toolbar-section="frequent"]');
  const ranked = frequent.locator('button[data-fx-toolbar-item]').first();
  await openModalOnField(page, 'a');
  await frequent.getByRole('button', { name: '圆周率 Pi', exact: true }).click();
  await expect(ranked).toHaveAccessibleName('圆周率 Pi');
  await cancelModal(page);

  await openModalOnField(page, 'b');
  await expect(ranked).toHaveAccessibleName('分式');
  await frequent.getByRole('button', { name: '乘号', exact: true }).click();
  await expect(ranked).toHaveAccessibleName('乘号');
  await cancelModal(page);

  await openModalOnField(page, 'a');
  await expect(ranked).toHaveAccessibleName('圆周率 Pi');
  await cancelModal(page);
  await page.reload();
  await openModalOnField(page, 'a');
  await expect(ranked).toHaveAccessibleName('圆周率 Pi');
  await cancelModal(page);
  await openModalOnField(page, 'b');
  await expect(ranked).toHaveAccessibleName('乘号');
  await page.evaluate(() => window.__fxHostTestApi.destroyEditor('b'));
  await expect(dialog(page)).toBeHidden();

  const histories = await page.evaluate(() => ['a', 'b'].map((field) =>
    JSON.parse(localStorage.getItem('formulax:toolbar:usage:v1:demo.ckeditor5.' + field) ?? '{}'),
  ));
  expect(histories[0].entries).toEqual([expect.objectContaining({ id: 's.pi', count: 1 })]);
  expect(histories[1].entries).toEqual([expect.objectContaining({ id: 's.times', count: 1 })]);
});

test('T8-B styles a selected formula and undoes one toolbar edit at a time', async ({ page }) => {
  await page.goto('/');
  await openModalOnField(page, 'a');
  const modal = dialog(page);
  const input = modal.getByRole('textbox', { name: 'Formula editor' });
  await typeInModalEditor(page, 'xy');
  await page.keyboard.press('Control+a');
  const glyph = modal.locator('.formula-editor__svg text').first();
  const fontSize = await glyph.getAttribute('font-size');
  const color = await glyph.getAttribute('fill');

  async function useItem(palette: string, label: string): Promise<void> {
    await modal.getByRole('button', { name: palette, exact: true }).click();
    await modal.getByRole('region', { name: palette, exact: true })
      .getByRole('button', { name: label, exact: true }).click();
    await expect(input).toBeFocused();
  }

  await useItem('样式', '粗体');
  await expect(glyph).toHaveAttribute('font-weight', '700');
  await page.keyboard.press('Control+z');
  await expect(glyph).not.toHaveAttribute('font-weight', '700');

  await useItem('字号', '大号');
  expect(Number(await glyph.getAttribute('font-size'))).toBeGreaterThan(Number(fontSize));
  await page.keyboard.press('Control+z');
  await expect(glyph).toHaveAttribute('font-size', fontSize!);

  await useItem('颜色', '蓝色');
  await expect(glyph).not.toHaveAttribute('fill', color!);
  await confirmModal(page);
  expect(await getFormulaLatex(page, 'a')).toBe('\\textcolor{blue}{xy}');
});
