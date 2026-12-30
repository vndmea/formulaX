import { expect, test } from '@playwright/test';
import {
  bounds, boxSelector, caretSelector, clickGlyph, clipboard, expectReopen, formula, glyph, input, load, saved, selection,
} from './t7-a3-browser-fixture';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await expect(input(page)).toBeAttached();
});

test('T7-A3 phantom suppresses styled content while its logical body still supports edit and undo', async ({ page }) => {
  const original = String.raw`a\phantom{g}b`;
  await load(page, original);
  const svg = formula(page);
  await expect(svg.locator(boxSelector)).toHaveCount(1);
  await expect(glyph(svg, 'g')).toHaveCount(0);
  await clickGlyph(page, glyph(svg, 'a'), .8);
  const outer = await selection(page);
  expect(outer?.offset).toBe(1);
  await page.keyboard.press('ArrowRight');
  const body = await selection(page);
  expect(body?.rowId).not.toBe(outer?.rowId);
  expect(body?.offset).toBe(0);
  await expect(svg.locator(caretSelector)).toHaveCount(1);

  await page.keyboard.press('Shift+ArrowRight');
  expect(await clipboard(page)).toBe('g');
  await clipboard(page, 'x');
  expect(await saved(page)).toBe(String.raw`a\phantom{x}b`);
  await expect(glyph(svg, 'x')).toHaveCount(0);
  await page.keyboard.press('ControlOrMeta+z');
  expect(await saved(page)).toBe(original);
  expect(await clipboard(page)).toBe('g');

  await load(page, String.raw`a\hphantom{\colorbox{red}{x}}\vphantom{\frac{x}{y}}b`);
  await expect(svg.locator(boxSelector).locator('text,path,line,rect,circle')).toHaveCount(0);
  await clickGlyph(page, glyph(svg, 'b'), .8);
  expect(await selection(page)).toMatchObject({ offset: 4 });
});

test('T7-A3 left and right lap keep both edge overflows in the viewport and hit the painted slots', async ({ page }) => {
  const latex = String.raw`\mathllap{g}a\mathrlap{y}`;
  await load(page, latex);
  const svg = formula(page);
  const left = await bounds(glyph(svg, 'g'));
  const middle = await bounds(glyph(svg, 'a'));
  const right = await bounds(glyph(svg, 'y'));
  const viewport = await bounds(svg);
  const centerX = (box: { x: number; width: number }) => box.x + box.width / 2;
  expect(centerX(left)).toBeGreaterThan(viewport.x);
  expect(centerX(left)).toBeLessThan(centerX(middle));
  expect(centerX(right)).toBeGreaterThan(centerX(middle));
  expect(centerX(right)).toBeLessThan(viewport.x + viewport.width);
  expect(await svg.evaluate((element) => (element as SVGSVGElement).viewBox.baseVal.x)).toBeLessThan(0);

  const overflowInk = await svg.evaluate(async (element) => {
    const copy = element.cloneNode(true) as SVGSVGElement;
    const view = copy.viewBox.baseVal;
    const originalWidth = view.width;
    const pad = 6;
    const width = Math.ceil(originalWidth) + 2 * pad;
    const height = Math.ceil(view.height);
    copy.setAttribute('width', String(width));
    copy.setAttribute('height', String(height));
    copy.setAttribute('viewBox', [view.x - pad, view.y, width, height].join(' '));
    copy.querySelectorAll('text,path,line,rect').forEach((shape) => {
      if (shape.tagName !== 'text' || !['g', 'y'].includes(shape.textContent ?? '')) shape.remove();
    });
    const image = new Image();
    image.src = 'data:image/svg+xml,' + encodeURIComponent(new XMLSerializer().serializeToString(copy));
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d')!;
    context.drawImage(image, 0, 0);
    const pixels = context.getImageData(0, 0, width, height).data;
    let visible = 0;
    let outside = 0;
    for (let index = 0; index < width * height; index++) {
      if (pixels[4 * index + 3] <= 64) continue;
      const x = index % width;
      if (x < pad - 1 || x >= pad + Math.ceil(originalWidth) + 1) outside++;
      else visible++;
    }
    return { visible, outside };
  });
  expect(overflowInk.visible).toBeGreaterThan(0);
  expect(overflowInk.outside).toBe(0);

  await clickGlyph(page, glyph(svg, 'g'), .8);
  await clipboard(page, 'x');
  expect(await saved(page)).toBe(String.raw`\mathllap{gx}a\mathrlap{y}`);
  await page.keyboard.press('ControlOrMeta+z');
  expect(await saved(page)).toBe(latex);

  await clickGlyph(page, glyph(svg, 'y'), .2);
  await clipboard(page, 'z');
  const modified = String.raw`\mathllap{g}a\mathrlap{zy}`;
  expect(await saved(page)).toBe(modified);
  await expectReopen(page, modified);
});

test('T7-A3 explicit empty content saves and can be filled through its slot', async ({ page }) => {
  await load(page, String.raw`a\llap{}b`);
  expect(await saved(page)).toBe(String.raw`a\llap{}b`);
  const svg = formula(page);
  const rootRow = await svg.locator('[data-fx-box="row"]').first().getAttribute('data-fx-row-id');
  await clickGlyph(page, glyph(svg, 'b'), .2);
  const outer = await selection(page);
  expect(outer).toMatchObject({ rowId: rootRow, offset: 2 });
  await page.keyboard.press('ArrowLeft');
  expect((await selection(page))?.rowId).not.toBe(outer?.rowId);
  await page.keyboard.type('q');
  expect(await saved(page)).toBe(String.raw`a\llap{q}b`);
});


test('T7-A3 hits the numerator and denominator inside a smashed fraction', async ({ page }) => {
  const original = 'a\\smash[t]{\\frac{p}{q}}b';
  await load(page, original);
  const svg = formula(page);
  for (const [symbol, replacement] of [['p', 'x'], ['q', 'y']]) {
    const target = glyph(svg, symbol);
    const row = await target.evaluate((element) => element.closest('[data-fx-row-id]')?.getAttribute('data-fx-row-id'));
    await clickGlyph(page, target, .8);
    expect(await selection(page)).toMatchObject({ rowId: row, offset: 1 });
    await page.keyboard.press('Shift+ArrowLeft');
    expect(await clipboard(page)).toBe(symbol);
    await clipboard(page, replacement);
  }
  expect(await saved(page)).toBe('a\\smash[t]{\\frac{x}{y}}b');
});
