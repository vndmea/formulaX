import { expect, test } from '@playwright/test';
import type { Locator } from '@playwright/test';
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

function controlledPanel(trigger: Locator, root: Locator): Promise<Locator> {
  return trigger.getAttribute('aria-controls').then(id => {
    if (!id) throw new Error('No panel ID for toolbar trigger.');
    return root.locator('[id="' + id + '"]');
  });
}

async function showPalette(root: Locator, label: string): Promise<Locator> {
  const trigger = root.getByRole('button', { name: label, exact: true });
  if (await trigger.isVisible()) {
    await trigger.click();
    return controlledPanel(trigger, root);
  }
  const more = root.getByRole('button', { name: '更多', exact: true });
  await more.click();
  const panel = await controlledPanel(more, root);
  const tab = panel.getByRole('tab', { name: label, exact: true });
  await tab.click();
  return controlledPanel(tab, panel);
}

async function expectPanelInsideModal(panel: Locator, modal: Locator, width: number): Promise<void> {
  const box = await panel.boundingBox();
  const bounds = await modal.boundingBox();
  if (!box || !bounds) throw new Error('Panel or dialog layout unavailable.');
  expect(box.x).toBeGreaterThanOrEqual(Math.max(0, bounds.x) - 1);
  expect(box.x + box.width).toBeLessThanOrEqual(Math.min(width, bounds.x + bounds.width) + 1);
  expect(box.y).toBeGreaterThanOrEqual(Math.max(0, bounds.y) - 1);
  expect(box.y + box.height).toBeLessThanOrEqual(Math.min(760, bounds.y + bounds.height) + 1);
}

for (const width of [320, 768, 1280, 1800]) {
  test('T10 keeps a single toolbar row in the CKEditor dialog at ' + width + ' px', async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height: 760 });
    await page.goto('/');
    await openModalOnField(page, 'a');

    const modal = dialog(page);
    const toolbar = modal.getByRole('toolbar');
    await expect(toolbar.getByRole('button', { name: '预设公式', exact: true })).toBeVisible();
    await expect(toolbar.locator('[data-fx-toolbar-section="frequent"]')).toHaveCount(0);
    const more = toolbar.getByRole('button', { name: '更多', exact: true });
    if (width <= 768) await expect(more).toBeVisible();
    if (width === 1800) await expect(more).toBeHidden();
    const strip = toolbar.locator(':scope > .fx-toolbar__strip');
    await expect(strip).toHaveCSS('flex-wrap', 'nowrap');
    const sequence = await strip.locator(':scope > [data-fx-toolbar-unit]').evaluateAll(
      units => units.map(unit => (unit as HTMLElement).dataset.fxToolbarSection),
    );
    expect(sequence.slice(0, 3)).toEqual(['presets', 'tools', 'symbols']);
    await expect(strip.locator('.fx-toolbar__quick button')).toHaveCount(12);

    const fits = await strip.evaluate(element => {
      const visible = Array.from(element.children, child => child.getBoundingClientRect())
        .filter(box => box.width && box.height);
      return element.scrollWidth <= element.clientWidth
        && Math.max(...visible.map(box => box.top)) <= Math.min(...visible.map(box => box.bottom));
    });
    expect(fits).toBe(true);
    await page.mouse.move(0, 0);
    await page.screenshot({ path: testInfo.outputPath('toolbar-default-' + width + '.png') });

    if (await more.isVisible()) {
      await more.focus();
      await page.keyboard.press('Enter');
      const panel = await controlledPanel(more, modal);
      const tabs = panel.getByRole('tablist');
      await expect(tabs).toHaveAttribute('aria-orientation', 'vertical');
      await expect(tabs.getByRole('tab', { selected: true })).toBeFocused();
      await page.keyboard.press('End');
      await expect(tabs.getByRole('tab').last()).toBeFocused();
      await page.keyboard.press('Home');
      await expect(tabs.getByRole('tab').first()).toBeFocused();
      await expectPanelInsideModal(panel, modal, width);
      const screenshot = testInfo.outputPath('toolbar-more-' + width + '.png');
      await page.screenshot({ path: screenshot });
      await testInfo.attach('toolbar-more-' + width, { path: screenshot, contentType: 'image/png' });
      await page.keyboard.press('Escape');
      await expect(panel).toBeHidden();
      await expect(more).toBeFocused();
    } else {
      const group = toolbar.getByRole('button', { name: '分式与根号', exact: true });
      await group.focus();
      await page.keyboard.press('Enter');
      const panel = await controlledPanel(group, modal);
      await expect(panel.getByRole('button', { name: '分式', exact: true })).toBeFocused();
      await expectPanelInsideModal(panel, modal, width);
      await page.keyboard.press('Escape');
      await expect(panel).toBeHidden();
      await expect(group).toBeFocused();
    }
    await expect(modal).toBeVisible();
    if (width >= 768) {
      const symbols = strip.getByRole('button', { name: '符号', exact: true });
      await symbols.click();
      const panel = await controlledPanel(symbols, modal);
      await panel.getByRole('tab', { name: '希腊字母', exact: true }).click();
      await expect(panel.getByRole('tabpanel', { name: '希腊字母', exact: true })).toBeVisible();
      await page.screenshot({ path: testInfo.outputPath('toolbar-symbols-' + width + '.png') });
      await page.keyboard.press('Escape');
      await expect(symbols).toBeFocused();
    }
    await page.keyboard.press('Escape');
    await expect(modal).toBeHidden();
    await expectToolbarButtonFocused(page, 'a');
  });
}

test('T10 restores explicitly configured frequent usage independently per host field', async ({ page }) => {
  await page.goto('/?frequent=1');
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

test('T10 retains size and color in explicit legacy layout and undoes one toolbar edit at a time', async ({ page }) => {
  await page.goto('/?frequent=1');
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


test('T10 default Style offers both new math faces without default size or color actions', async ({ page }) => {
  await page.setViewportSize({ width: 1800, height: 760 });
  await page.goto('/');
  await openModalOnField(page, 'a');
  const modal = dialog(page);
  await expect(modal.getByRole('button', { name: '字号', exact: true })).toHaveCount(0);
  await expect(modal.getByRole('button', { name: '颜色', exact: true })).toHaveCount(0);
  await typeInModalEditor(page, 'xy');
  await page.keyboard.press('Control+a');

  const styles = await showPalette(modal, '样式');
  await expect(styles.locator('[data-fx-toolbar-item="u.mathbb"]')).toBeEnabled();
  await styles.locator('[data-fx-toolbar-item="u.mathcal"]').click();
  await expect(modal.getByRole('textbox', { name: 'Formula editor' })).toBeFocused();
  await confirmModal(page);
  expect(await getFormulaLatex(page, 'a')).toBe('\\mathcal{xy}');
});
