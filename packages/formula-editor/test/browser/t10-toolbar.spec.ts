import { expect, test } from '@playwright/test';

const strip = '.fx-toolbar > .fx-toolbar__strip';
const action = (id: string) => '[data-fx-toolbar-item="' + id + '"]';
const popup = (id: string) => '[data-fx-toolbar-special="' + id + '"]';

test('T10 resize preserves focused logical groups, keyboard tabs, and a single strip', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 780 });
  await page.goto('/t10-toolbar.html');
  const ribbon = page.locator(strip);
  await expect(ribbon.locator('[data-fx-toolbar-unit]')).toHaveCount(15);
  await expect(ribbon.locator(popup('more'))).toHaveCount(0);
  await expect(ribbon.locator('.fx-toolbar__quick button')).toHaveCount(12);
  await expect(page.locator('.fx-toolbar__measurement')).toHaveAttribute('inert', '');
  await expect(page.locator('.fx-toolbar__panel button')).toHaveCount(0);

  const style = ribbon.locator('[data-fx-toolbar-palette="p.style"]');
  await style.focus();
  await page.setViewportSize({ width: 768, height: 780 });
  const more = ribbon.locator(popup('more'));
  await expect(more).toBeFocused();
  await more.press('Enter');
  const menu = page.getByRole('dialog', { name: 'More' });
  const menuTabs = menu.getByRole('tablist', { name: 'More' });
  await expect(menuTabs).toHaveAttribute('aria-orientation', 'vertical');
  await page.keyboard.press('End');
  await expect(menuTabs.getByRole('tab', { name: 'Style' })).toBeFocused();
  await expect(menu.locator(action('u.mathbb'))).toBeVisible();
  await expect(menu.locator(action('u.mathcal'))).toBeVisible();
  await page.setViewportSize({ width: 1280, height: 780 });
  await expect(menu).toBeHidden();
  await expect(style).toBeFocused();

  await page.setViewportSize({ width: 320, height: 700 });
  await expect(more).toBeVisible();
  await expect.poll(() => ribbon.evaluate((node) => ({
    fits: node.scrollWidth <= node.clientWidth + 1,
    rows: getComputedStyle(node).flexWrap,
  }))).toEqual({ fits: true, rows: 'nowrap' });
});

test('T10 compact toolbar gives presets and symbols layered Escape in one More dialog', async ({ page }) => {
  await page.setViewportSize({ width: 680, height: 740 });
  await page.goto('/t10-toolbar.html');
  await page.locator('#formula').evaluate((element) => { element.style.width = '105px'; });
  const more = page.locator(strip).locator(popup('more'));
  await expect(more).toBeVisible();
  await expect(page.locator(strip).locator(popup('presets'))).toHaveCount(0);
  await more.click();
  const menu = page.getByRole('dialog', { name: 'More' });
  const presets = menu.getByRole('tab', { name: 'Formula presets' });
  await expect(presets).toBeFocused();
  await expect(menu.getByRole('button', { name: 'Binomial theorem', exact: true })).toBeVisible();
  await menu.getByRole('button', { name: 'Add preset' }).click();
  const name = menu.getByRole('textbox', { name: 'Name' });
  await expect(name).toBeFocused();
  await name.fill('Draft');
  await page.keyboard.press('Escape');
  await expect(name).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(presets).toBeFocused();

  await menu.getByRole('tab', { name: 'Symbols' }).click();
  const inner = menu.getByRole('tablist', { name: 'Symbols' });
  await inner.getByRole('tab', { name: 'Basic math' }).focus();
  await page.keyboard.press('ArrowRight');
  await expect(inner.getByRole('tab', { name: 'Greek' })).toBeFocused();
  await expect(menu.locator(action('s.beta'))).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(menu.getByRole('tab', { name: 'Symbols' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(more).toBeFocused();
  await expect(menu).toBeHidden();
});

test('T10 quick symbols and lazy dialog insertion use the editor and release previews on close', async ({ page }) => {
  await page.goto('/t10-toolbar.html?zh=1');
  const root = page.getByRole('toolbar', { name: '公式工具栏' });
  const ribbon = root.locator('.fx-toolbar__strip').first();
  await expect(ribbon.locator(action('s.times'))).toBeVisible();
  await ribbon.locator(action('s.times')).focus();
  await page.keyboard.press('ArrowDown');
  await expect(ribbon.locator(action('s.neq'))).toBeFocused();
  await ribbon.locator(popup('symbols')).click();
  const symbols = root.getByRole('region', { name: '符号' });
  await symbols.getByRole('tab', { name: '希腊字母' }).click();
  await symbols.locator(action('s.beta')).click();
  await expect.poll(() => page.evaluate(() => window.t10Editor.getLatex())).toContain('\\beta');
  await expect(symbols).toBeHidden();
  const trigger = ribbon.locator(popup('presets'));
  await trigger.click();
  const presets = root.getByRole('dialog', { name: '预设公式' });
  await expect(presets.getByRole('button', { name: '勾股定理', exact: true })).toBeVisible();
  await expect(presets.locator('[data-fx-preset-preview] svg')).toHaveCount(3);
  await page.keyboard.press('Escape');
  await expect(root.locator('[data-fx-preset-preview] svg')).toHaveCount(0);
  await expect(trigger).toBeFocused();
});

test.describe('T10 quick symbols at DPR 2', () => {
  test.use({ deviceScaleFactor: 2 });

  test('T10 pages through two symbol rows and opens the full palette with the keyboard', async ({ page }, testInfo) => {
    await page.setViewportSize({ width: 1280, height: 760 });
    await page.goto('/t10-toolbar.html');
    const root = page.getByRole('toolbar');
    const ribbon = root.locator('.fx-toolbar__strip').first();
    const grid = ribbon.locator('.fx-toolbar__quick');
    const previous = ribbon.getByRole('button', { name: 'Previous symbols', exact: true });
    const next = ribbon.getByRole('button', { name: 'Next symbols', exact: true });
    const expand = ribbon.getByRole('button', { name: 'Symbols', exact: true });
    await expect(grid.locator('button')).toHaveCount(12);
    await expect(previous).toBeDisabled();
    await expect(next).toBeEnabled();
    const gridId = await grid.getAttribute('id');
    if (!gridId) throw new Error('Quick symbol grid has no ID.');
    await expect(previous).toHaveAttribute('aria-controls', gridId);
    await expect(next).toHaveAttribute('aria-controls', gridId);
    const controls = ribbon.locator('.fx-toolbar__quick-controls');
    await expect(controls.getByRole('button')).toHaveCount(3);
    const boxes = await controls.getByRole('button').evaluateAll(buttons =>
      buttons.map(button => ({ x: button.getBoundingClientRect().x, y: button.getBoundingClientRect().y })));
    expect(boxes.map(({ x }) => x)).toEqual([boxes[0].x, boxes[0].x, boxes[0].x]);
    expect(boxes[0].y).toBeLessThan(boxes[1].y);
    expect(boxes[1].y).toBeLessThan(boxes[2].y);

    await grid.locator(action('s.times')).focus();
    await page.keyboard.press('PageDown');
    await expect(grid.locator(action('s.beta'))).toBeFocused();
    await expect(previous).toBeEnabled();
    await expect(next).toBeEnabled();
    await next.press('Enter');
    await expect(grid.locator(action('s.in'))).toBeVisible();
    await expect(grid.locator('button')).toHaveCount(12);
    await expect(next).toBeDisabled();
    await next.press('ArrowDown');
    await expect(expand).toBeFocused();
    await page.screenshot({ path: testInfo.outputPath('quick-symbols-last-page.png') });

    await expand.press('Enter');
    await expect(expand).toHaveAttribute('aria-expanded', 'true');
    const panel = root.getByRole('region', { name: 'Symbols', exact: true });
    await expect(panel.getByRole('tab', { name: 'Basic math' })).toBeFocused();
    await page.screenshot({ path: testInfo.outputPath('quick-symbols-expanded.png') });
    await page.keyboard.press('Escape');
    await expect(expand).toBeFocused();
    await expect(expand).toHaveAttribute('aria-expanded', 'false');
    await previous.click();
    await expect(grid.locator(action('s.beta'))).toBeVisible();
    await grid.locator(action('s.beta')).press('PageUp');
    await expect(grid.locator(action('s.times'))).toBeFocused();
    await expect(previous).toBeDisabled();

    await page.locator('#formula').evaluate(host => { host.style.width = '760px'; });
    const more = ribbon.getByRole('button', { name: 'More', exact: true });
    await more.click();
    const overflow = root.getByRole('dialog', { name: 'More', exact: true });
    await expect(overflow.getByRole('tablist')).toHaveAttribute('aria-orientation', 'vertical');
    await expect(overflow.getByRole('tab', { name: 'Style', exact: true })).toBeVisible();
    await expect(overflow.getByRole('tab', { name: 'Symbols', exact: true })).toHaveCount(0);
    await page.screenshot({ path: testInfo.outputPath('toolbar-more-1280-container-760.png') });
  });
});

test.describe('T10 fractional ribbon widths', () => {
  test.use({ deviceScaleFactor: 2 });

  test('rounds the room down and the measured controls up in device pixels', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 740 });
    await page.goto('/t10-toolbar.html');
    await page.addStyleTag({ content: '#formula .fx-toolbar__unit { margin-inline: 0.125px; }' });
    const ribbon = page.locator(strip);
    const more = ribbon.locator(popup('more'));
    await expect(ribbon.locator('[data-fx-toolbar-unit]')).toHaveCount(15);
    const sizes = await ribbon.evaluate((element) => {
      const host = document.getElementById('formula')!;
      const measured = [...host.querySelectorAll<HTMLElement>('[data-measure]')]
        .filter(({ dataset }) => dataset.measure && !['more', 'symbol-button'].includes(dataset.measure));
      const widths = measured.map((cell) => {
        const style = getComputedStyle(cell);
        return cell.getBoundingClientRect().width + parseFloat(style.marginInlineStart) + parseFloat(style.marginInlineEnd);
      });
      const gap = parseFloat(getComputedStyle(element).columnGap);
      const raw = widths.reduce((total, width) => total + width, 0) + (widths.length - 1) * gap;
      const scaled = widths.reduce((total, width) => total + Math.ceil(width * devicePixelRatio), 0)
        + (widths.length - 1) * Math.ceil(gap * devicePixelRatio);
      const inset = host.getBoundingClientRect().width - element.getBoundingClientRect().width;
      return {
        roomWithFractions: inset + raw,
        roomWithWholeDevicePixels: inset + scaled / devicePixelRatio,
      };
    });
    expect(sizes.roomWithWholeDevicePixels).toBeGreaterThan(sizes.roomWithFractions + 1);
    for (const fraction of [0.75, 0.25, 0.75]) {
      const width = sizes.roomWithFractions + fraction * (sizes.roomWithWholeDevicePixels - sizes.roomWithFractions);
      await page.locator('#formula').evaluate((host, next) => { host.style.width = next + 'px'; }, width);
      await expect(more).toBeVisible();
      await expect.poll(() => ribbon.evaluate((node) => node.scrollWidth <= node.clientWidth)).toBe(true);
    }
    await page.locator('#formula').evaluate((host, next) => {
      host.style.width = (next + 1) + 'px';
    }, sizes.roomWithWholeDevicePixels);
    await expect(more).toHaveCount(0);
    await expect(ribbon.locator('[data-fx-toolbar-unit]')).toHaveCount(15);
  });
});
