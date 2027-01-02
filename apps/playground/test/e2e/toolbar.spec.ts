import { expect, test } from '@playwright/test';

test.use({ deviceScaleFactor: 2 });

for (const width of [320, 768, 1280, 1800]) {
  test('scroll-free single row in the Playground at' + width + ' px', async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height: 760 });
    await page.goto('/');
    const toolbar = page.getByRole('toolbar');
    const strip = toolbar.locator(':scope > .fx-toolbar__strip');
    const more = strip.getByRole('button', { name: 'More', exact: true });
    await expect(strip.getByRole('button', { name: 'Formula presets', exact: true })).toBeVisible();
    await expect(strip).toHaveCSS('flex-wrap', 'nowrap');
    const sequence = await strip.locator(':scope > [data-fx-toolbar-unit]').evaluateAll(
      units => units.map(unit => (unit as HTMLElement).dataset.fxToolbarSection),
    );
    expect(sequence.slice(0, 3)).toEqual(['presets', 'tools', 'symbols']);
    await expect(strip.locator('.fx-toolbar__quick button')).toHaveCount(12);

    if (width <= 768) await expect(more).toBeVisible();
    if (width === 1800) await expect(more).toHaveCount(0);

    const fits = await strip.evaluate(element => {
      const bounds = element.getBoundingClientRect();
      const boxes = Array.from(element.children, child => child.getBoundingClientRect())
        .filter(box => box.width && box.height);
      return element.scrollWidth <= element.clientWidth
        && boxes.every(box => box.left >= bounds.left - 1 && box.right <= bounds.right + 1)
        && Math.max(...boxes.map(box => box.top)) <= Math.min(...boxes.map(box => box.bottom))
        && document.documentElement.scrollWidth <= window.innerWidth;
    });
    expect(fits).toBe(true);
    await expect(toolbar.getByRole('tab', { includeHidden: true })).toHaveCount(0);
    await page.screenshot({ path: testInfo.outputPath('playground-toolbar-' + width + '.png') });

    if (await more.isVisible()) {
      await more.click();
      const panel = toolbar.getByRole('dialog', { name: 'More', exact: true });
      const tabs = panel.getByRole('tablist', { name: 'More', exact: true });
      await expect(tabs).toHaveAttribute('aria-orientation', 'vertical');
      const activeTab = tabs.getByRole('tab', { selected: true });
      await expect(activeTab).toBeFocused();
      const contentId = await activeTab.getAttribute('aria-controls');
      if (!contentId) throw new Error('The selected More tab has no aria-controls target.');
      const activePanel = panel.getByRole('tabpanel').and(panel.locator('[id="' + contentId + '"]'));
      const left = await tabs.boundingBox();
      const content = await activePanel.boundingBox();
      if (!left || !content) throw new Error('Missing More tab list or active panel.');
      expect(left.x + left.width).toBeLessThanOrEqual(content.x + 1);
      await page.screenshot({ path: testInfo.outputPath('playground-more-' + width + '.png') });
      await page.keyboard.press('Escape');
      await expect(more).toBeFocused();
    }

    const symbols = strip.getByRole('button', { name: 'Symbols', exact: true });
    if (width >= 768) {
      await symbols.click();
      const panel = toolbar.getByRole('region', { name: 'Symbols', exact: true });
      await panel.getByRole('tab', { name: 'Greek', exact: true }).click();
      await expect(panel.getByRole('tabpanel', { name: 'Greek', exact: true })).toBeVisible();
      await page.screenshot({ path: testInfo.outputPath('playground-symbols-' + width + '.png') });
    }
  });
}
