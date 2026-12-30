import { expect, test } from '@playwright/test';
import { fileURLToPath } from 'node:url';

test('T9 starts in system mode without font downloads and supports a custom URL and font pack', async ({ page }) => {
  const urls: URL[] = [];
  page.on('request', request => {
    const url = new URL(request.url());
    if (url.pathname.endsWith('.woff2')) urls.push(url);
  });
  const assets = 'https://fonts.example.test/formulax/';
  await page.route(assets + 'KaTeX_*.woff2', route => {
    const name = new URL(route.request().url()).pathname.split('/').pop()!;
    return route.fulfill({
      path: fileURLToPath(new URL('../../../../packages/formula-fonts/fonts/' + name, import.meta.url)),
      contentType: 'font/woff2',
      headers: { 'Access-Control-Allow-Origin': '*' },
    });
  });

  await page.goto('/?font=system&fontBase=' + encodeURIComponent(assets));
  const select = page.getByLabel('Math font');
  const preview = page.getByRole('region', { name: 'Read-only formula preview' });
  const inputs = [page.locator('#editor'), preview];
  await expect(select).toHaveValue('system');
  await expect(preview.locator('svg.formula-readonly__svg')).toBeVisible();
  expect(urls).toHaveLength(0);
  await page.evaluate(() => window.playgroundEditor.loadLatex('y'));
  await page.getByRole('button', { name: 'Save LaTeX' }).click();

  await select.selectOption('katex');
  for (const field of inputs) {
    const glyph = field.locator('text').filter({ hasText: /^y$/ });
    await expect(glyph).toHaveAttribute('font-family', /fx-katex-/);
    await expect(glyph).not.toHaveAttribute('visibility', 'hidden');
  }
  expect(urls.map(url => url.href)).toEqual([assets + 'KaTeX_Math-Italic.woff2']);

  await select.selectOption('custom');
  for (const field of inputs) {
    const glyph = field.locator('text').filter({ hasText: /^y$/ });
    await expect(glyph).toHaveAttribute('font-family', /fx-font-demo-custom-1-DemoItalic/);
    await expect(glyph).not.toHaveAttribute('visibility', 'hidden');
  }
  expect(await page.evaluate(() => window.playgroundEditor.getLatex())).toBe('y');
  await expect(page.locator('#saved-latex')).toHaveText('y');
});
