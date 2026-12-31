import { expect, test } from '@playwright/test';
import {
  bounds, boxSelector, clickGlyph, clipboard, expectReopen, formula, glyph, input, load, saved, selection,
} from './t7-a3-browser-fixture';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await expect(input(page)).toBeAttached();
});

test('T7-A3 mirror places glyphs and caret on their screen sides without reversing saved text', async ({ page }) => {
  const original = String.raw`\reflectbox{FJg}`;
  await load(page, original);
  const svg = formula(page);
  const g = glyph(svg, 'g');
  const F = glyph(svg, 'F');
  expect((await bounds(g)).x).toBeLessThan((await bounds(F)).x);

  await clickGlyph(page, F, .8);
  expect(await selection(page)).toMatchObject({ offset: 0 });
  await clickGlyph(page, g, .2);
  expect(await selection(page)).toMatchObject({ offset: 3 });
  await page.keyboard.press('ArrowRight');
  expect(await selection(page)).toMatchObject({ offset: 2 });
  await clipboard(page, 'x');
  const modified = String.raw`\reflectbox{FJxg}`;
  expect(await saved(page)).toBe(modified);
  await page.keyboard.press('ControlOrMeta+z');
  expect(await saved(page)).toBe(original);
  await expectReopen(page, original);

  await load(page, String.raw`\reflectbox{\reflectbox{FJg}}`);
  expect((await bounds(F)).x).toBeLessThan((await bounds(g)).x);
});

test('T7-A3 hbox normalizes inline math and paints a raised body', async ({ page }) => {
  await load(page, String.raw`\hbox{a $x$ b}+\hbox{g}+\raisebox{.25em}{g}`);
  const svg = formula(page);
  const controls = glyph(svg, 'g');
  const normal = await bounds(controls.nth(0));
  const raised = await bounds(controls.nth(1));
  await expect(svg.locator(boxSelector)).toHaveCount(3);
  await expect(svg.locator('[data-fx-box="inlineMath"]')).toHaveCount(1);
  const canonical = String.raw`\hbox{a \(x\) b}+\hbox{g}+\raisebox{0.25em}{g}`;
  expect(await saved(page)).toBe(canonical);
  expect(normal.y - raised.y).toBeCloseTo(8, 1);
  await expectReopen(page, canonical);
});

test('T7-A3 a preferred soft split and a hard split retain editable source positions', async ({ page }) => {
  await load(page, String.raw`abcdef\\g`);
  const svg = formula(page);
  const starting = await bounds(svg);
  const fourth = await bounds(glyph(svg, 'd'));
  const fifth = await bounds(glyph(svg, 'e'));
  // Allow the fourth glyph to fit, so the explicit break tests priority rather than merely width.
  const width = (fourth.x + fourth.width + fifth.x + fifth.width) / 2 - starting.x;
  await page.locator('#formula').evaluate((element, available) => {
    element.style.width = String(Math.ceil(available + 26)) + 'px';
  }, width);

  const original = String.raw`abc\allowbreak def\\g`;
  await load(page, original);
  const c = glyph(svg, 'c');
  const d = glyph(svg, 'd');
  const g = glyph(svg, 'g');
  await expect.poll(async () => (await bounds(d)).y - (await bounds(c)).y).toBeGreaterThan(10);
  expect((await bounds(g)).y - (await bounds(d)).y).toBeGreaterThan(10);

  await clickGlyph(page, c, .2);
  for (let index = 0; index < 7; index++) await page.keyboard.press('Shift+ArrowRight');
  expect(await clipboard(page)).toBe(String.raw`c\allowbreak def\\g`);
  await clipboard(page, 'x');
  expect(await saved(page)).toBe('abx');
  await page.keyboard.press('ControlOrMeta+z');
  expect(await saved(page)).toBe(original);
  expect(await clipboard(page)).toBe(String.raw`c\allowbreak def\\g`);
});
