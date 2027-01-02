import { expect, test } from '@playwright/test';
import {
  openBlankHost,
  dialog,
  externalModify,
  fieldFormulaWidget,
  getFormulaLatex,
  readonlySpots,
} from './helpers';

test('shares KaTeX downloads across CK5 views, switches fonts and releases on destruction', async ({ page }) => {
  const requests: string[] = [];
  page.on('request', request => {
    const path = new URL(request.url()).pathname;
    if (path.endsWith('.woff2')) requests.push(path);
  });
  await openBlankHost(page);
  await page.waitForFunction(() => window.__fxHostTestApi?.ready('a'));
  const font = page.getByLabel('Math font');
  const widget = fieldFormulaWidget(page, 'a');
  const views = [widget, ...readonlySpots(page)];
  await externalModify(page, 'a', 'y');

  for (const view of views) {
    const glyph = view.locator('text').filter({ hasText: /^y$/ });
    await expect(glyph).toHaveAttribute('font-family', /fx-katex-/);
    await expect(glyph).not.toHaveAttribute('visibility', 'hidden');
  }
  expect(requests).toEqual(['/KaTeX_Math-Italic.woff2']);

  await widget.click();
  await expect(dialog(page).locator('.formula-editor__svg text').filter({ hasText: /^y$/ }))
    .toHaveAttribute('font-family', /fx-katex-/);
  expect(requests).toHaveLength(1);
  await page.keyboard.press('Escape');
  await expect(dialog(page)).not.toBeVisible();

  await font.selectOption('system');
  for (const view of views) {
    await expect(view.locator('text').filter({ hasText: /^y$/ })).not.toHaveAttribute('font-family', /fx-(katex|font)-/);
  }
  await expect(page.locator('[data-fx-widget-metrics]')).toHaveCount(0);
  await font.selectOption('custom');
  for (const view of views) {
    const glyph = view.locator('text').filter({ hasText: /^y$/ });
    await expect(glyph).toHaveAttribute('font-family', /fx-font-demo-custom-1-DemoItalic/);
    await expect(glyph).not.toHaveAttribute('visibility', 'hidden');
  }
  expect(await getFormulaLatex(page, 'a')).toBe('y');
  await externalModify(page, 'a', 'y+9');
  await expect(page.locator('[data-fx-widget-metrics]')).toHaveCount(1);
  await page.evaluate(() => window.__fxHostTestApi.destroyEditor('a'));
  await expect(page.locator('[data-fx-widget-metrics]')).toHaveCount(0);
  await expect.poll(() => page.evaluate(() =>
    [...document.fonts].filter(face => face.family.includes('fx-font-demo-custom-1')).length)).toBe(0);
});
