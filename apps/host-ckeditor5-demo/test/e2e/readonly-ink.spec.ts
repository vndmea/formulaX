import { expect, test } from '@playwright/test';
import { expectUnclippedInk } from '../../../../packages/core/test/readonly-pixels';
import { openBlankHost, externalModify, fieldFormulaWidget, readonlySpots } from './helpers';

for (const latex of ['y', 'y+9', 'g_i']) {
  test(`displays all ink in both readonly panels and the CKEditor widget for ${latex}`, async ({ page }) => {
    await openBlankHost(page);
    await page.waitForFunction(() => window.__fxHostTestApi?.ready('a'));
    await externalModify(page, 'a', latex);

    const widget = fieldFormulaWidget(page, 'a');
    await expect(widget.locator('text').first()).toHaveAttribute('font-size', '20');
    await expect(widget.locator('[data-fx-formula-paint]')).not.toHaveAttribute('opacity', '0');
    await expect(widget.locator('text').first()).not.toHaveAttribute('visibility', 'hidden');
    await expectUnclippedInk(page, widget);

    for (const spot of readonlySpots(page)) {
      const svg = spot.locator('svg.formula-readonly__svg');
      await expect(svg.locator('text').first()).toHaveAttribute('font-size', '32');
      await expect(svg.locator('[data-fx-formula-paint]')).not.toHaveAttribute('opacity', '0');
      await expect(svg.locator('text').first()).not.toHaveAttribute('visibility', 'hidden');
      await expectUnclippedInk(page, svg);
    }

    const probe = 'svg[aria-hidden="true"][width="0"][height="0"]';
    await expect(page.locator('body > ' + probe)).toHaveCount(0);
    await expect(page.locator('#app > ' + probe)).toHaveCount(1);
    await expect(page.locator('[data-fx-widget-metrics]')).toHaveCount(1);
    await page.evaluate(() => window.__fxHostTestApi.destroyEditor('a'));
    await expect(page.locator('[data-fx-widget-metrics]')).toHaveCount(0);
    await expect(page.locator('#app > ' + probe)).toHaveCount(0);

  });
}
