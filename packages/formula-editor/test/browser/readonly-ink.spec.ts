import { expect, test } from '@playwright/test';
import { expectUnclippedInk } from '../readonly-pixels';

for (const fixed of [false, true]) {
  for (const fontSize of [32, 56]) {
    for (const latex of ['y', 'f(y)', 'g_i', String.raw`\reflectbox{f}`]) {
      test(`readonly ink ${latex} at ${fontSize}px with ${fixed ? 'fixed' : 'browser'} layout metrics`, async ({ page }) => {
        await page.goto('/');
        await page.evaluate(async ({ latex, fontSize, fixed }) => {
          await document.fonts.ready;
          const mount = document.createElement('div');
          mount.id = 'readonly-ink';
          mount.style.cssText = 'position:fixed;left:64px;top:64px;background:white;padding:20px;';
          document.body.append(mount);
          window.formulaDemo.renderReadonly(latex, mount, fontSize, false, fixed);
        }, { latex, fontSize, fixed });
        const svg = page.locator('#readonly-ink svg.formula-readonly__svg');
        await expect(svg.locator('text').first()).toBeVisible();
        const height = Number(await svg.getAttribute('height'));
        const maxHeight = fontSize * (latex === 'g_i' ? 1.75 : 1.35);
        expect(height).toBeLessThanOrEqual(maxHeight);
        await expectUnclippedInk(page, svg);
      });
    }
  }
}
