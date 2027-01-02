import { expect, test } from '@playwright/test';

test.use({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2 });

test('preset actions appear for the hovered or focused row and previews stay centered', async ({ page }, testInfo) => {
  await page.goto('/t10-toolbar.html');
  await page.getByRole('button', { name: 'Formula presets', exact: true }).click();
  const panel = page.getByRole('dialog', { name: 'Formula presets' });
  const add = panel.getByRole('button', { name: 'Add preset' });
  await expect(add).toBeEnabled();
  await add.focus();
  const rows = panel.locator('.fx-preset__row');
  const first = rows.first();
  const second = rows.nth(1);
  const actions = '.fx-preset__row-actions';
  await expect(panel.locator('.fx-preset')).toHaveCSS('padding', '5px');
  await expect(first.locator(actions)).toHaveCSS('opacity', '0');
  const card = first.locator('.fx-preset__card');
  await card.hover();
  await expect(first.locator(actions)).toHaveCSS('opacity', '1');
  await expect(second.locator(actions)).toHaveCSS('opacity', '0');
  const edit = first.getByRole('button', { name: /^Edit /u });
  await expect(edit).toHaveCSS('border-top-width', '0px');
  const center = await first.evaluate((row) => {
    const rect = row.getBoundingClientRect();
    const svg = row.querySelector('.fx-preset__preview > svg')!.getBoundingClientRect();
    return Math.abs(svg.left + svg.width / 2 - rect.left - rect.width / 2);
  });
  expect(center).toBeLessThanOrEqual(1);
  await page.screenshot({ path: testInfo.outputPath('presets-row-actions.png') });
  await page.mouse.move(0, 0);
  await card.focus();
  await page.keyboard.press('Tab');
  await expect(edit).toBeFocused();
  await expect(first.locator(actions)).toHaveCSS('opacity', '1');
});

test('the quick-box panel aligns left and scrolls through sticky categories', async ({ page }, testInfo) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/t10-toolbar.html');
  const box = page.locator('.fx-toolbar > .fx-toolbar__strip .fx-toolbar__quick-window');
  await box.getByRole('button', { name: 'Symbols', exact: true }).click();
  const panel = page.getByRole('region', { name: 'Symbols', exact: true });
  const tabs = panel.getByRole('tablist', { name: 'Symbols' });
  await expect(tabs).toHaveAttribute('aria-orientation', 'vertical');
  await expect(tabs.getByRole('tab', { name: 'Basic math' })).toBeFocused();
  const content = panel.locator('.fx-toolbar__tab-body');
  const [boxBounds, panelBounds, tabBounds, contentBounds] = await Promise.all(
    [box, panel, tabs, content].map((part) => part.boundingBox()),
  );
  expect(Math.abs(boxBounds!.x - panelBounds!.x)).toBeLessThanOrEqual(1);
  expect(tabBounds!.x + tabBounds!.width).toBeLessThanOrEqual(contentBounds!.x + 1);
  const greek = tabs.getByRole('tab', { name: 'Greek', exact: true });
  await greek.click();
  const section = panel.getByRole('tabpanel', { name: 'Greek', exact: true });
  const title = section.getByRole('heading', { name: 'Greek', exact: true });
  await expect(title).toHaveCSS('position', 'sticky');
  await expect.poll(() => section.evaluate((element) => {
    const frame = element.parentElement!;
    return Math.abs(element.getBoundingClientRect().top - frame.getBoundingClientRect().top);
  })).toBeLessThanOrEqual(1);
  await section.evaluate((element) => { element.parentElement!.scrollTop += 20; });
  await expect(greek).toHaveAttribute('aria-selected', 'true');
  await expect.poll(() => title.evaluate((element) => {
    const frame = element.closest('.fx-toolbar__tab-body')!;
    return Math.abs(element.getBoundingClientRect().top - frame.getBoundingClientRect().top);
  })).toBeLessThanOrEqual(1);
  await page.screenshot({ path: testInfo.outputPath('quick-box-sticky-categories.png') });
  await section.evaluate((element) => {
    element.parentElement!.scrollTop = (element.nextElementSibling as HTMLElement).offsetTop;
  });
  await expect(greek).toHaveAttribute('aria-selected', 'false');
  const selected = tabs.getByRole('tab', { selected: true });
  const nextId = await section.evaluate((element) => element.nextElementSibling!.id);
  await expect(selected).toHaveAttribute('aria-controls', nextId);
  await selected.press('End');
  const last = tabs.getByRole('tab').last();
  await expect(last).toBeFocused();
  await expect(last).toHaveAttribute('aria-selected', 'true');
  const lastId = await last.getAttribute('aria-controls');
  await page.keyboard.press('Tab');
  await expect(panel.locator('[id="' + lastId + '"]').locator('button[tabindex="0"]')).toBeFocused();

  await page.keyboard.press('Escape');
  await page.setViewportSize({ width: 320, height: 760 });
  await box.getByRole('button', { name: 'Symbols', exact: true }).click();
  const clamped = await panel.boundingBox();
  expect(clamped!.x).toBeGreaterThanOrEqual(0);
  expect(clamped!.x + clamped!.width).toBeLessThanOrEqual(320);
});

test('hover and keyboard focus show an enlarged icon without moving tool buttons', async ({ page }, testInfo) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/t10-toolbar.html');
  const grid = page.locator('.fx-toolbar > .fx-toolbar__strip .fx-toolbar__quick');
  const quick = grid.locator('[data-fx-toolbar-item="s.times"]');
  const sibling = grid.locator('[data-fx-toolbar-item="s.div"]');
  const initial = await sibling.boundingBox();
  await quick.hover();
  const tooltip = page.getByRole('tooltip');
  await expect(tooltip).toBeVisible();
  await expect(quick).toHaveAttribute('title', 'Times');
  await expect(quick).toHaveAccessibleDescription('Times');
  const quickIcon = await quick.locator('svg').boundingBox();
  const preview = tooltip.locator('.fx-toolbar__preview-icon');
  const enlarged = await preview.boundingBox();
  expect(enlarged!.width).toBeGreaterThan(quickIcon!.width * 1.25);
  expect(await sibling.boundingBox()).toEqual(initial);
  await expect(tooltip).toHaveCSS('pointer-events', 'none');
  await page.screenshot({ path: testInfo.outputPath('quick-tool-hover-preview.png') });
  await page.mouse.move(0, 0);
  await expect(tooltip).toBeHidden();
  await quick.focus();
  await page.keyboard.press('ArrowRight');
  await expect(sibling).toBeFocused();
  await expect(preview).toBeVisible();

  await page.getByRole('button', { name: 'Symbols', exact: true }).click();
  const panel = page.getByRole('region', { name: 'Symbols', exact: true });
  const inside = panel.getByRole('tabpanel', { name: 'Basic math' }).locator('button').first();
  await inside.hover();
  await expect(preview).toBeVisible();
  await expect.poll(() => tooltip.evaluate((element) => element.matches(':popover-open'))).toBe(true);
  await page.screenshot({ path: testInfo.outputPath('symbol-panel-hover-preview.png') });
});
