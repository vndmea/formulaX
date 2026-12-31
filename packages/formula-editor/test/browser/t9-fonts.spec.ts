import { expect, test } from '@playwright/test';
import type { Route } from '@playwright/test';
import { expectUnclippedInk } from '../readonly-pixels';

const paint = '[data-fx-formula-paint]';
const baked = '[data-fx-font-face]';
const corpus = [
  'y', 'f(y)', 'g_i', String.raw`\pmb{f}`, String.raw`\reflectbox{f}`,
  String.raw`\left(\frac{1}{y}\middle|g\right)`, String.raw`\overbrace{f(y)}`,
  String.raw`\mathbb{R}+\mathfrak{y}`, String.raw`y+\oiint`,
];
const dir = process.env.T9_SCREENSHOT_DIR;

for (const deviceScaleFactor of [1, 2]) {
  test.describe('device scale ' + deviceScaleFactor, () => {
    test.use({ deviceScaleFactor });
    for (const fontSize of [20, 32, 56]) {
      test('baked readonly ink and advance at ' + fontSize + 'px', async ({ page }) => {
        await page.goto('/t9-fonts.html');
        await page.evaluate(({ corpus, fontSize }) => {
          for (const latex of corpus) window.t9Demo.showReadonly(latex, fontSize);
        }, { corpus, fontSize });
        const formulas = page.locator('section > svg');
        await expect(formulas).toHaveCount(corpus.length);
        for (let i = 0; i < corpus.length; i++) {
          const svg = formulas.nth(i);
          await expect(svg.locator(baked).first()).toBeVisible();
          await expect(svg.locator(paint)).not.toHaveAttribute('opacity', '0');
          await expectUnclippedInk(page, svg, 'device');
        }
        const advance = await formulas.first().locator('text').first().evaluate((text: SVGTextElement) => text.getComputedTextLength());
        expect(Math.abs(advance - 0.49 * fontSize)).toBeLessThanOrEqual(Math.max(0.5, advance * 0.01));
        if (dir) await page.screenshot({ path: dir + '/pixels-' + fontSize + '-dpr' + deviceScaleFactor + '.png', fullPage: true });
      });
    }
  });
}

for (const display of ['reserve', 'swap'] as const) {
  test(display + ' settles two slow faces in one frame', async ({ page }) => {
    const pending: Route[] = [];
    await page.route(/\.woff2(?:\?|$)/, (route) => {
      if (route.request().resourceType() !== 'font') return route.continue();
      pending.push(route);
    });
    await page.goto('/t9-fonts.html');
    await page.evaluate((display) => { window.t9Demo.showReadonly('y+9', 56, display); }, display);
    const svg = page.locator('section > svg');
    await expect.poll(() => pending.length).toBe(2);
    const initial = await svg.boundingBox();
    const content = await svg.locator(paint).elementHandle();
    const initialPaint = async () => {
      if (display === 'reserve') await expect(svg.locator(paint)).toHaveAttribute('opacity', '0');
      else await expect(svg.locator(baked)).toHaveCount(0);
    };
    await initialPaint();
    if (dir) await page.screenshot({ path: dir + '/' + display + '-before.png' });
    await pending[1]!.continue();
    await page.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
    expect(await content!.evaluate((node) => node.isConnected)).toBe(true);
    expect(await svg.boundingBox()).toEqual(initial);
    await initialPaint();
    await pending[0]!.continue();
    await expect(svg.locator(baked)).toHaveCount(3);
    await expect(svg.locator(baked).first()).toBeVisible();
    if (display === 'reserve') expect(await svg.boundingBox()).toEqual(initial);
    expect(await content!.evaluate((node) => node.isConnected)).toBe(display === 'reserve');
    await expectUnclippedInk(page, svg);
    if (dir) await page.screenshot({ path: dir + '/' + display + '-after.png' });
  });
}

test('404 and corrupt fonts fall back without clipping', async ({ page }) => {
  await page.route(/\.woff2(?:\?|$)/, (route) => {
    if (route.request().resourceType() !== 'font') return route.continue();
    return route.request().url().includes('Math-Italic')
      ? route.fulfill({ status: 404 })
      : route.fulfill({ contentType: 'font/woff2', body: 'invalid font' });
  });
  await page.goto('/t9-fonts.html');
  await page.evaluate(() => { window.t9Demo.showReadonly('y+9', 32); });
  const svg = page.locator('section > svg');
  await expect(svg.locator('text').first()).toBeVisible();
  await expect(svg.locator(baked)).toHaveCount(0);
  await expect(svg).toHaveAttribute('aria-label', 'y+9');
  await expectUnclippedInk(page, svg);
});

test('updates discard old leases and timeout keeps valid fallback', async ({ page }) => {
  const pending: Route[] = [];
  await page.route(/\.woff2(?:\?|$)/, (route) => {
      if (route.request().resourceType() !== 'font') return route.continue();
      pending.push(route);
    });
  await page.goto('/t9-fonts.html');
  const mounted = await page.evaluateHandle(() => window.t9Demo.showReadonly('y', 32, 'reserve', 800));
  const svg = page.locator('section > svg');
  await expect.poll(() => pending.length).toBe(1);
  const invalid = await mounted.evaluate((handle) => handle.update('\\frac{'));
  expect(invalid.ok).toBe(false);
  await expect(svg).toHaveAttribute('aria-label', 'y');
  await mounted.evaluate((handle) => handle.update('9'));
  await expect.poll(() => pending.length).toBe(2);
  await expect(svg).toHaveAttribute('aria-label', '9');
  await expect(svg.locator('text')).toBeVisible();
  await expect(svg.locator(baked)).toHaveCount(0);
  await mounted.evaluate((handle) => { handle.destroy(); handle.destroy(); });
  await Promise.all(pending.map((route) => route.continue()));
  await expect(svg).toHaveCount(0);
});

test('default browser and readonly paths request no font assets', async ({ page }) => {
  const urls: string[] = [];
  page.on('request', (request) => { if (request.resourceType() === 'font') urls.push(request.url()); });
  await page.goto('/');
  await page.waitForFunction(() => Boolean(window.formulaDemo));
  await page.evaluate(() => {
    const mount = document.body.appendChild(document.createElement('section'));
    window.formulaDemo.renderReadonly('y+9', mount, 20, false, false);
  });
  await expect(page.locator('section > svg text').first()).toBeVisible();
  expect(urls).toEqual([]);
});


test('late editor fonts keep focus, current LaTeX and undo intact', async ({ page }) => {
  const pending: Route[] = [];
  await page.route(/\.woff2(?:\?|$)/, (route) => {
    if (route.request().resourceType() !== 'font') return route.continue();
    pending.push(route);
  });
  await page.goto('/t9-fonts.html');
  const editor = await page.evaluateHandle(() => window.t9Demo.showEditor('y', 'reserve'));
  await editor.evaluate((handle) => handle.focus());
  await page.keyboard.type('9');
  const focus = await page.evaluateHandle(() => document.activeElement);
  const initial = await editor.evaluate((handle) => handle.getLatex());
  expect(initial).toContain('9');
  await expect.poll(() => pending.length).toBe(2);
  await Promise.all(pending.map((route) => route.continue()));
  await expect(page.locator('section svg').locator(baked).first()).toBeVisible();
  expect(await focus.evaluate((element) => element === document.activeElement)).toBe(true);
  expect(await editor.evaluate((handle) => handle.getLatex())).toBe(initial);
  await page.keyboard.press('Control+z');
  expect(await editor.evaluate((handle) => handle.getLatex())).toBe('y');
});

test('CSP blocks WOFF2 and reserve still reveals system paint', async ({ page }) => {
  await page.route('**/t9-fonts.html', async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, headers: { ...response.headers(), 'content-security-policy': "font-src 'none'" } });
  });
  await page.goto('/t9-fonts.html');
  await page.evaluate(() => { window.t9Demo.showReadonly('f(y)', 32); });
  const svg = page.locator('section > svg');
  await expect(svg.locator(paint)).not.toHaveAttribute('opacity', '0');
  await expect(svg.locator('text').first()).toBeVisible();
  await expect(svg.locator(baked)).toHaveCount(0);
  await expectUnclippedInk(page, svg);
});

for (const entry of [{ latex: 'y', requests: 1, bytes: 16440 }, { latex: 'y+9', requests: 2, bytes: 42712 }]) {
  test('cold browser requests only the used packaged faces for ' + entry.latex, async ({ page }) => {
    const responses: Promise<number>[] = [];
    page.on('response', (response) => {
      if (response.request().resourceType() === 'font') responses.push(response.body().then((body) => body.length));
    });
    await page.goto('/t9-fonts.html');
    await page.evaluate((latex) => { window.t9Demo.showReadonly(latex, 32); }, entry.latex);
    const svg = page.locator('section > svg');
    await expect(svg.locator(baked).first()).toBeVisible();
    expect(responses).toHaveLength(entry.requests);
    expect((await Promise.all(responses)).reduce((total, bytes) => total + bytes, 0)).toBe(entry.bytes);
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('DOM.enable');
    await cdp.send('CSS.enable');
    const { root } = await cdp.send('DOM.getDocument');
    const { nodeId } = await cdp.send('DOM.querySelector', { nodeId: root.nodeId, selector: baked });
    const { fonts } = await cdp.send('CSS.getPlatformFontsForNode', { nodeId });
    expect(fonts.some((font) => font.isCustomFont && font.glyphCount > 0)).toBe(true);
    await cdp.detach();
  });
}
