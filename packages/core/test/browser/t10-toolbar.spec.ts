import { expect, test } from '@playwright/test';

const strip = '.fx-toolbar > .fx-toolbar__strip';
const action = (id: string) => '[data-fx-toolbar-item="' + id + '"]';
const popup = (id: string) => '[data-fx-toolbar-special="' + id + '"]';

test('resize preserves focused logical groups, keyboard tabs, and a single strip', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 780 });
  await page.goto('/t10-toolbar.html');
  const ribbon = page.locator(strip);
  await expect(ribbon.locator('[data-fx-toolbar-unit]')).toHaveCount(15);
  await expect(ribbon.locator(popup('more'))).toHaveCount(0);
  await expect(ribbon.locator('.fx-toolbar__quick button')).toHaveCount(12);
  const keys = await ribbon.locator(':scope > [data-fx-toolbar-unit]').evaluateAll(
    units => units.map(unit => (unit as HTMLElement).dataset.fxToolbarUnit),
  );
  expect(keys.slice(0, 4)).toEqual(['presets', 'g.history', 'symbols', 'p.fractions']);
  expect(keys.at(-1)).toBe('p.style');
  const presets = ribbon.getByRole('button', { name: 'Formula presets', exact: true });
  await expect(presets.locator('.fx-toolbar__button-label')).toHaveText('Presets');
  await expect(presets.locator('svg path')).toHaveCount(1);
  await expect(presets.locator('svg text')).toHaveCount(0);
  await expect(presets.locator('svg')).toHaveAttribute('aria-hidden', 'true');
  await expect(presets.locator('.fx-toolbar__chevron')).toBeVisible();
  await expect(presets).toHaveCSS('display', 'grid');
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
  await expect(presets).toBeVisible();
  await expect(ribbon.locator(action('u.undo'))).toBeVisible();
  await expect(ribbon.locator(action('u.redo'))).toBeVisible();
  await expect(ribbon.locator('.fx-toolbar__quick button')).toHaveCount(12);
  await expect.poll(() => ribbon.evaluate((node) => ({
    fits: node.scrollWidth <= node.clientWidth + 1,
    rows: getComputedStyle(node).flexWrap,
  }))).toEqual({ fits: true, rows: 'nowrap' });
  const original = await page.evaluate(() => window.t10Editor.getLatex());
  await ribbon.locator(action('s.times')).click();
  const edited = await page.evaluate(() => window.t10Editor.getLatex());
  expect(edited).not.toBe(original);
  await ribbon.locator(action('u.undo')).click();
  await expect.poll(() => page.evaluate(() => window.t10Editor.getLatex())).toBe(original);
  await ribbon.locator(action('u.redo')).click();
  await expect.poll(() => page.evaluate(() => window.t10Editor.getLatex())).toBe(edited);
});

test('compact toolbar gives presets and symbols layered Escape in one More dialog', async ({ page }) => {
  await page.setViewportSize({ width: 680, height: 740 });
  await page.goto('/t10-toolbar.html');
  await page.locator('#formula').evaluate((element) => { element.style.width = '80px'; });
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

test('quick symbols and lazy dialog insertion use the editor and release previews on close', async ({ page }) => {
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
  await expect(trigger).toHaveAccessibleName('预设公式');
  await expect(trigger.locator('.fx-toolbar__button-label')).toHaveText('预设');
  await trigger.click();
  const presets = root.getByRole('dialog', { name: '预设公式' });
  await expect(presets.getByRole('button', { name: '勾股定理', exact: true })).toBeVisible();
  await expect(presets.locator('[data-fx-preset-preview] svg')).toHaveCount(3);
  await page.keyboard.press('Escape');
  await expect(root.locator('[data-fx-preset-preview] svg')).toHaveCount(0);
  await expect(trigger).toBeFocused();
});

test.describe('quick symbols at DPR 2', () => {
  test.use({ deviceScaleFactor: 2 });

  test('pages through two symbol rows and opens the full palette with the keyboard', async ({ page }, testInfo) => {
    await page.setViewportSize({ width: 1280, height: 760 });
    await page.goto('/t10-toolbar.html');
    const root = page.getByRole('toolbar');
    const ribbon = root.locator('.fx-toolbar__strip').first();
    const grid = ribbon.locator('.fx-toolbar__quick');
    const previous = ribbon.getByRole('button', { name: 'Previous symbols', exact: true });
    const next = ribbon.getByRole('button', { name: 'Next symbols', exact: true });
    const expand = ribbon.getByRole('button', { name: 'Symbols', exact: true });
    await expect(grid.locator('button')).toHaveCount(12);
    await expect(previous).toHaveAttribute('disabled', '');
    await expect(previous).toHaveCSS('cursor', 'default');
    await expect(previous).toHaveCSS('opacity', '0.5');
    const appearance = (button: HTMLElement) => {
      const css = getComputedStyle(button);
      return [css.backgroundColor, css.borderColor, css.color, css.opacity];
    };
    const disabledAppearance = await previous.evaluate(appearance);
    await previous.hover({ force: true });
    expect(await previous.evaluate(appearance)).toEqual(disabledAppearance);
    await page.mouse.move(0, 0);
    await expect(next).toBeEnabled();
    const glyphs = ribbon.locator('.fx-toolbar__quick-controls svg path');
    await expect(glyphs).toHaveCount(3);
    const glyphDimensions = await glyphs.evaluateAll(paths =>
      paths.map(path => {
        const { width, height } = path.getBoundingClientRect();
        return [width, height];
      }));
    expect(glyphDimensions).toEqual([[8, 6], [8, 6], [8, 6]]);
    await page.screenshot({ path: testInfo.outputPath('quick-symbols-first-page.png') });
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
    await expect(next).toHaveAttribute('disabled', '');
    await expect(next).toHaveCSS('cursor', 'default');
    await expect(next).toHaveCSS('opacity', '0.5');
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

    const presetsTrigger = ribbon.getByRole('button', { name: 'Formula presets', exact: true });
    await presetsTrigger.click();
    await expect(root.getByRole('dialog', { name: 'Formula presets', exact: true })
      .locator('[data-fx-preset-preview] svg')).toHaveCount(3);
    await page.screenshot({ path: testInfo.outputPath('toolbar-presets.png') });
    await page.keyboard.press('Escape');

    await page.locator('#formula').evaluate(host => { host.style.width = '760px'; });
    const more = ribbon.getByRole('button', { name: 'More', exact: true });
    await expect(more).toHaveText('More');
    await expect(more.locator('svg circle')).toHaveCount(3);
    await expect(more.locator('.fx-toolbar__chevron')).toHaveCount(0);
    await more.click();
    const overflow = root.getByRole('dialog', { name: 'More', exact: true });
    await expect(overflow.getByRole('tablist')).toHaveAttribute('aria-orientation', 'vertical');
    await expect(overflow.getByRole('tab', { name: 'Style', exact: true })).toBeVisible();
    await expect(overflow.getByRole('tab', { name: 'Symbols', exact: true })).toHaveCount(0);
    await expect(overflow.getByRole('tab', { name: 'History', exact: true })).toHaveCount(0);
    await page.screenshot({ path: testInfo.outputPath('toolbar-more-1280-container-760.png') });
  });
});

test.describe('fractional ribbon widths', () => {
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

test('starts superscripts and subscripts in an empty editor and preserves existing bases', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 780 });
  await page.goto('/t10-toolbar.html');
  const scripts = page.locator(strip).locator('[data-fx-toolbar-palette="p.scripts"]');
  const current = () => page.evaluate(() => window.t10Editor.getLatex());

  for (const [id, key, latex] of [
    ['t.sup', 'Tab', 'x^{2}'],
    ['t.sub', 'ArrowDown', 'x_{2}'],
    ['t.sup', 'ArrowUp', 'x^{2}'],
    ['t.sub', 'Tab', 'x_{2}'],
  ]) {
    await page.evaluate(() => window.t10Editor.loadLatex(''));
    await scripts.click();
    await page.locator('.fx-toolbar__panel:visible').locator(action(id)).click();
    expect(await page.evaluate(() => window.t10Editor.save())).toMatchObject({ ok: false, reason: 'incomplete' });
    await page.keyboard.type('x');
    await page.keyboard.press(key);
    await page.keyboard.type('2');
    await expect.poll(current).toBe(latex);
    expect(await page.evaluate(() => window.t10Editor.save())).toEqual({ ok: true, latex });
  }

  await page.evaluate(() => window.t10Editor.loadLatex('x'));
  await scripts.click();
  await page.locator('.fx-toolbar__panel:visible').locator(action('t.sup')).click();
  await page.keyboard.type('3');
  await expect.poll(current).toBe('x^{3}');

  await page.evaluate(() => {
    window.t10Editor.loadLatex('x+y');
    window.t10Editor.focus();
  });
  await page.keyboard.press('ControlOrMeta+a');
  await scripts.click();
  await page.locator('.fx-toolbar__panel:visible').locator(action('t.sub')).click();
  await page.keyboard.type('1');
  await expect.poll(current).toBe('{x+y}_{1}');
});

test('inserts a style at the caret or applies it to a math selection', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 780 });
  await page.goto('/t10-toolbar.html');
  const style = page.locator(strip).locator('[data-fx-toolbar-palette="p.style"]');
  const current = () => page.evaluate(() => window.t10Editor.getLatex());

  await page.evaluate(() => window.t10Editor.loadLatex(''));
  await style.click();
  await page.locator('.fx-toolbar__panel:visible').locator(action('u.bold')).click();
  await page.keyboard.type('x');
  await expect.poll(current).toBe(String.raw`\mathbf{x}`);

  await page.evaluate(() => {
    window.t10Editor.loadLatex('a+b');
    window.t10Editor.focus();
  });
  await page.keyboard.press('ControlOrMeta+a');
  await style.click();
  await page.locator('.fx-toolbar__panel:visible').locator(action('u.italic')).click();
  await expect.poll(current).toBe(String.raw`\mathit{a+b}`);
});

for (const locale of ['en', 'zh'] as const) {
  test('toolbar labels have room for descenders in ' + locale, async ({ page }) => {
    await page.setViewportSize({ width: 1320, height: 780 });
    await page.goto('/t10-toolbar.html' + (locale === 'zh' ? '?zh' : ''));
    const ribbon = page.locator(strip);
    const spacing = ribbon.locator('[data-fx-toolbar-palette="p.spacing-boxes"] .fx-toolbar__button-label');
    await expect(spacing).toBeVisible();
    await expect(spacing).toHaveCSS('line-height', '16px');
    await expect.poll(() => spacing.evaluate((label) => label.clientHeight - label.scrollHeight)).toBeGreaterThanOrEqual(0);
    await page.setViewportSize({ width: 320, height: 780 });
    const more = ribbon.locator(popup('more'));
    await expect(more).toBeVisible();
    await expect.poll(() => more.evaluate((button) => {
      const unit = button.previousElementSibling!;
      const gap = parseFloat(getComputedStyle(button.parentElement!).columnGap);
      const spacing = button.getBoundingClientRect().left - unit.getBoundingClientRect().right;
      return spacing > 0 && spacing <= gap + 0.5;
    })).toBe(true);
    const label = more.locator('.fx-toolbar__button-label');
    await expect(label).toHaveText(locale === 'zh' ? '更多' : 'More');
    await expect(label).toHaveCSS('line-height', '16px');
    await expect.poll(() => label.evaluate((element) => element.clientHeight - element.scrollHeight)).toBeGreaterThanOrEqual(0);

    await more.click();
    const tab = page.getByRole('tab', { name: locale === 'zh' ? '空白、盒与规则' : 'Spacing, boxes and rules', exact: true });
    await expect(tab).toBeVisible();
    await expect.poll(() => tab.evaluate((element) => element.clientHeight - element.scrollHeight)).toBeGreaterThanOrEqual(0);

    await page.goto('/t10-toolbar.html?regular' + (locale === 'zh' ? '&zh' : ''));
    const regular = page.getByRole('toolbar').locator('.fx-toolbar__button--palette .fx-toolbar__button-label');
    await expect(regular).toHaveText(locale === 'zh' ? '空白 间距' : 'Gap styles');
    await expect(regular).toHaveCSS('line-height', '16px');
    await expect.poll(() => regular.evaluate((element) => element.clientHeight)).toBeGreaterThanOrEqual(32);
  });
}
