import { expect, test } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';
import { bounds, clickGlyph, expectReopen, formula, glyph, input, load, saved, selection } from './t7-a3-browser-fixture';

const fontSize = 56;
const equationNumber = '[data-fx-role="equation-number"]';
const multiline = '[data-fx-box="multiline"]';

test.use({ deviceScaleFactor: 1 });

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await expect(input(page)).toBeAttached();
});

async function renderReadonly(page: Page, latex: string) {
  await page.evaluate(async ({ source, size }) => {
    await document.fonts.ready;
    const target = document.querySelector<HTMLElement>('#second')!;
    target.replaceChildren();
    window.formulaDemo.renderReadonly(source, target, size);
  }, { source: latex, size: fontSize });
  return page.locator('#second .formula-readonly__svg');
}

function cellLeft(element: Locator) {
  return element.evaluate((text) => {
    const cell = text.closest<SVGGElement>('[data-fx-row-id]')!;
    return new DOMPoint().matrixTransform(cell.getScreenCTM()!).x;
  });
}

test('T7-A A01 preserves column, numbers and source row gap through row editing', async ({ page }, testInfo) => {
  const source = String.raw`\begin{align}a&=b\\[0.5em]c&=d\end{align}`;
  const surface = formula(page);
  const equals = glyph(surface, '=');
  await load(page, source.replace('[0.5em]', ''));
  const plainGap = (await bounds(equals.nth(1))).y - (await bounds(equals.first())).y;
  await load(page, source);
  const top = await bounds(equals.first());
  const bottom = await bounds(equals.nth(1));
  const size = Number(await equals.first().getAttribute('font-size'));
  expect(top.x).toBeCloseTo(bottom.x, 1);
  expect(bottom.y - top.y - plainGap).toBeCloseTo(size * 0.5, 1);
  await expect(surface.locator(equationNumber)).toHaveText(['(1)', '(2)']);

  await clickGlyph(page, glyph(surface, 'b'), 0.8);
  await page.keyboard.press('Enter');
  await page.keyboard.insertText('q');
  await expect(surface.locator(equationNumber)).toHaveText(['(1)', '(2)', '(3)']);
  const withRow = await saved(page);
  expect(withRow).toContain('&q');
  expect(withRow).toContain('[0.5em]');
  expect(await cellLeft(glyph(surface, 'q'))).toBeCloseTo(await cellLeft(glyph(surface, 'b')), 1);
  await page.keyboard.press('Alt+Backspace');
  await expect(surface.locator(equationNumber)).toHaveText(['(1)', '(2)']);
  expect(await saved(page)).toBe(source);
  await page.keyboard.press('ControlOrMeta+z');
  expect(await saved(page)).toBe(withRow);
  await page.keyboard.press('ControlOrMeta+Shift+z');
  await expectReopen(page, source);

  const comparison = await renderReadonly(page, source);
  await comparison.screenshot({ path: testInfo.outputPath('A01-alignment-56px.png') });
});

test('T7-A A02 deletes the full explicit mark on the edited second row', async ({ page }) => {
  const source = String.raw`\begin{align*}a&=b\\c&=d\tag{X}\end{align*}`;
  const surface = formula(page);
  await load(page, source);
  await clickGlyph(page, glyph(surface, 'd'), 0.8);
  await page.keyboard.insertText('q');
  const withLabel = source.replace('=d', '=dq');
  expect(await saved(page)).toBe(withLabel);
  await expect(surface.locator(equationNumber)).toHaveText('(X)');

  await clickGlyph(page, glyph(surface, 'X'), 0.8);
  await page.keyboard.press('Tab');
  await page.keyboard.press('Backspace');
  expect((await selection(page))?.anchor).toBeDefined();
  await page.keyboard.press('Backspace');
  const withoutLabel = withLabel.replace(String.raw`\tag{X}`, '');
  await expect(surface.locator(equationNumber)).toHaveCount(0);
  expect(await saved(page)).toBe(withoutLabel);
  await page.keyboard.press('ControlOrMeta+z');
  expect(await saved(page)).toBe(withLabel);
  await page.keyboard.press('ControlOrMeta+Shift+z');
  await expectReopen(page, withoutLabel);
});

test('T7-A A04 removes, restores and keeps the alignat* pair limit', async ({ page }) => {
  const source = String.raw`\begin{alignat*}{2}a&=b&c&=d\tag*{X}\end{alignat*}`;
  const surface = formula(page);
  await load(page, source);
  await clickGlyph(page, glyph(surface, 'd'), 0.8);
  const before = await selection(page);
  await page.keyboard.insertText('&');
  expect(await saved(page)).toBe(source);
  expect(await selection(page)).toEqual(before);
  await page.keyboard.press('Alt+Delete');
  await page.keyboard.press('Alt+Delete');
  expect(await saved(page)).toBe(String.raw`\begin{alignat*}{2}a&=b\tag*{X}\end{alignat*}`);
  await expect(surface.locator(equationNumber)).toHaveText('X');
  await page.keyboard.press('ControlOrMeta+z');
  await page.keyboard.press('ControlOrMeta+z');
  await expectReopen(page, source);
  await expect(surface.locator(equationNumber)).toHaveText('X');
});

test('T7-A A05 centers the body at 56 px and keeps the equation a single cell', async ({ page }, testInfo) => {
  const source = String.raw`\begin{equation}a^2+b^2=c^2\end{equation}`;
  const svg = await renderReadonly(page, source);
  await expect(svg.locator(equationNumber)).toHaveText('(1)');
  await expect(svg.locator(multiline + ' > [data-fx-box="row"]')).toHaveCount(1);
  await expect(glyph(svg, '=')).toHaveAttribute('font-size', String(fontSize));
  const layout = await svg.locator(multiline).evaluate((block, labelSelector) => {
    const body = block.querySelector<SVGGElement>(':scope > [data-fx-box="row"]')!;
    const label = block.querySelector<SVGGElement>(labelSelector)!;
    const bodyBounds = body.getBBox();
    const origin = new DOMPoint().matrixTransform((block as SVGGElement).getScreenCTM()!);
    const labelOrigin = new DOMPoint().matrixTransform(label.getScreenCTM()!);
    const midpoint = new DOMPoint(bodyBounds.x + bodyBounds.width / 2, bodyBounds.y + bodyBounds.height / 2)
      .matrixTransform(body.getScreenCTM()!);
    const labelBounds = label.getBoundingClientRect();
    return { left: origin.x, labelLeft: labelOrigin.x, bodyX: midpoint.x, bodyY: midpoint.y,
      labelY: labelBounds.y + labelBounds.height / 2 };
  }, equationNumber);
  expect(Math.abs(layout.bodyX - (layout.left + layout.labelLeft - fontSize) / 2)).toBeLessThanOrEqual(2);
  expect(Math.abs(layout.bodyY - layout.labelY)).toBeLessThanOrEqual(5);
  await svg.screenshot({ path: testInfo.outputPath('A05-equation-56px.png') });

  const surface = formula(page);
  await load(page, source);
  await clickGlyph(page, glyph(surface, '2').first(), 0.8);
  await page.keyboard.press('Backspace');
  await page.keyboard.insertText('3');
  await page.keyboard.press('Tab');
  const edited = String.raw`\begin{equation}a^{3}+b^{2}=c^{2}\end{equation}`;
  const before = await selection(page);
  await page.keyboard.press('Enter');
  await page.keyboard.insertText('&');
  expect(await selection(page)).toEqual(before);
  await expectReopen(page, edited);
  await expect(surface.locator(equationNumber)).toHaveText('(1)');
});

test('T7-A A06 exits the nested alignment into the unnumbered outer equation', async ({ page }) => {
  const source = String.raw`\begin{equation*}\begin{aligned}a&=b\\c&=d\end{aligned}\end{equation*}`;
  const surface = formula(page);
  await load(page, source);
  await clickGlyph(page, glyph(surface, 'c'), 0.8);
  await page.keyboard.insertText('x');
  const innerEdit = source.replace('c&', 'cx&');
  expect(await saved(page)).toBe(innerEdit);
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await page.keyboard.insertText('Q');
  await expectReopen(page, innerEdit.replace(String.raw`\end{aligned}`, String.raw`\end{aligned}Q`));
  await expect(surface.locator(equationNumber)).toHaveCount(0);
});

test('T7-A A08 keeps suppression while editing and brings back the number when removed', async ({ page }) => {
  const source = String.raw`\begin{equation}x\notag\end{equation}`;
  const surface = formula(page);
  await load(page, source);
  await clickGlyph(page, glyph(surface, 'x'), 0.8);
  await page.keyboard.insertText('y');
  const withSuppression = source.replace('}x', '}xy');
  expect(await saved(page)).toBe(withSuppression);
  await expect(surface.locator(equationNumber)).toHaveCount(0);
  await page.keyboard.press('Delete');
  await page.keyboard.press('Delete');
  await expect(surface.locator(equationNumber)).toHaveText('(1)');
  await page.keyboard.press('ControlOrMeta+z');
  await expect(surface.locator(equationNumber)).toHaveCount(0);
  await expectReopen(page, withSuppression);
});

test('T7-A A09 and A10 render literal marks with and without parentheses at 56 px', async ({ page }, testInfo) => {
  for (const [command, expected] of [['tag', '(3.1c)'], ['tag*', '3.1c']]) {
    const svg = await renderReadonly(page, '\\' + command + '{3.1c}a^2+b^2=c^2');
    const label = svg.locator(equationNumber);
    await expect(label).toHaveText(expected);
    const gap = await svg.evaluate((element, selector) => {
      const operand = Array.from(element.querySelectorAll('text'))
        .find((text) => text.textContent === 'c' && !text.closest(selector))!;
      return element.querySelector(selector)!.getBoundingClientRect().left - operand.getBoundingClientRect().right;
    }, equationNumber);
    expect(gap).toBeGreaterThan(fontSize * 0.5);
    await svg.screenshot({ path: testInfo.outputPath(command === 'tag' ? 'A09-tag-56px.png' : 'A10-tag-star-56px.png') });
  }
});
