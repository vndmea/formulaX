import { expect, test } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';

const surface = '#formula [data-fx-role="surface"]';
const caret = surface + ' [data-fx-role="caret"]';

async function load(page: Page, latex: string): Promise<void> {
  expect(await page.evaluate((source) => window.formulaDemo.editor.loadLatex(source), latex)).toEqual({ ok: true });
}

function glyph(page: Page, text: string): Locator {
  return page.locator(surface + ' svg text').getByText(text, { exact: true });
}

async function glyphPoint(page: Page, text: string, fraction: number) {
  const box = await glyph(page, text).boundingBox();
  if (!box) throw new Error('Missing formula glyph ' + text);
  return { x: box.x + box.width * fraction, y: box.y + box.height / 2 };
}

async function clickRightBlank(page: Page, text: string): Promise<void> {
  const box = await page.locator(surface).boundingBox();
  if (!box) throw new Error('Missing editor surface');
  const point = await glyphPoint(page, text, 1);
  const x = box.x + box.width - 24;
  expect(x - point.x).toBeGreaterThan(30);
  await page.mouse.click(x, point.y);
}

async function expectSaved(page: Page, latex: string): Promise<void> {
  expect(await page.evaluate(() => window.formulaDemo.editor.save())).toEqual({ ok: true, latex });
}

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('textbox', { name: 'Formula editor' })).toBeAttached();
});

test('wide editor blank appends to short math', async ({ page }) => {
  await load(page, 'ab');
  await clickRightBlank(page, 'b');
  await page.keyboard.insertText('C');
  await expectSaved(page, 'abC');
});

test('right blank keeps each explicit line and each existing alignment row separate', async ({ page }) => {
  await load(page, 'a\\\\bbbb');
  await clickRightBlank(page, 'a');
  await page.keyboard.insertText('C');
  await expectSaved(page, 'aC\\\\bbbb');

  await load(page, '\\begin{aligned}a&b\\\\c&d\\end{aligned}');
  await clickRightBlank(page, 'b');
  await page.keyboard.insertText('C');
  await expectSaved(page, '\\begin{aligned}a&bC\\\\c&d\\end{aligned}');
  await clickRightBlank(page, 'd');
  await page.keyboard.insertText('E');
  await expectSaved(page, '\\begin{aligned}a&bC\\\\c&dE\\end{aligned}');
});

test('right blank on a soft-wrapped line stays before the next visual line', async ({ page }) => {
  const fraction = '\\frac{ABCDEFGHIJKLMNOPQRSTUV}{x}';
  await page.locator('#formula').evaluate((node) => { node.style.width = '260px'; });
  await load(page, 'q' + fraction);
  const first = await glyphPoint(page, 'q', 1);
  expect((await glyphPoint(page, 'A', 1)).y).toBeGreaterThan(first.y);
  await clickRightBlank(page, 'q');
  await page.keyboard.insertText('C');
  await expectSaved(page, 'qC' + fraction);
});

test('focused caret blinks, restarts on edits and stays hidden for selections and blur', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await load(page, 'ab');
  const line = page.locator(caret);
  await expect(line).toHaveCSS('visibility', 'hidden');
  await clickRightBlank(page, 'b');
  await expect(line).toHaveCSS('visibility', 'visible');
  await expect(line).toHaveCSS('opacity', '1');
  const opacity = () => line.evaluate((node) => getComputedStyle(node).opacity);
  // Poll faster than a half cycle so retries cannot repeatedly sample the same phase.
  await expect.poll(opacity, { intervals: [50] }).toBe('0');
  await expect.poll(opacity, { intervals: [50] }).toBe('1');

  async function pauseInHiddenPhase(): Promise<void> {
    await line.evaluate((node) => {
      const [animation] = node.getAnimations();
      animation.pause();
      animation.currentTime = 750;
    });
    await expect(line).toHaveCSS('opacity', '0');
  }

  await pauseInHiddenPhase();
  await clickRightBlank(page, 'b');
  await expect(line).toHaveCSS('opacity', '1');
  await pauseInHiddenPhase();
  await page.keyboard.insertText('C');
  await expect(line).toHaveCSS('opacity', '1');
  await expectSaved(page, 'abC');
  await pauseInHiddenPhase();
  const before = await line.getAttribute('x1');
  await page.keyboard.press('ArrowLeft');
  await expect(line).toHaveCSS('opacity', '1');
  expect(await line.getAttribute('x1')).not.toBe(before);
  await page.keyboard.press('ControlOrMeta+z');
  await expectSaved(page, 'ab');

  const start = await glyphPoint(page, 'a', 0.2);
  const end = await glyphPoint(page, 'b', 0.8);
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(end.x, end.y, { steps: 6 });
  await page.mouse.up();
  await expect(page.locator(surface + ' [data-fx-role="selection"]')).toHaveCount(2);
  await expect(line).toHaveCount(0);
  await page.keyboard.press('ArrowRight');
  await expect(line).toHaveCSS('opacity', '1');
  await page.getByRole('button', { name: 'Save LaTeX' }).focus();
  await expect(line).toHaveCSS('visibility', 'hidden');
});

test('reduced motion keeps a focused caret steady', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await load(page, 'ab');
  await clickRightBlank(page, 'b');
  const line = page.locator(caret);
  await expect(line).toHaveCSS('visibility', 'visible');
  await expect(line).toHaveCSS('opacity', '1');
  expect(await line.evaluate((node) => node.getAnimations())).toEqual([]);
});
