import { expect, test } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';

const ruleSelector = 'path[data-math-mark="rule"]';
const fontSize = 56;
const formula = (page: Page) => page.locator('#formula .formula-editor__svg');
const input = (page: Page) => page.getByRole('textbox', { name: 'Formula editor' });

test.use({ deviceScaleFactor: 1 });

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await expect(input(page)).toBeAttached();
});

async function renderReadonly(page: Page, source: string) {
  await page.evaluate(async ({ latex, size }) => {
    await document.fonts.ready;
    const target = document.querySelector<HTMLElement>('#second')!;
    window.formulaDemo.renderReadonly(latex, target, size);
  }, { latex: source, size: fontSize });
  return page.locator('#second .formula-readonly__svg');
}

async function measureBaselineAndInk(readonly: Locator) {
  await expect(readonly.locator('text')).toHaveText(['x', 'x']);
  await expect(readonly.locator(ruleSelector)).toHaveCount(1);
  return readonly.evaluate(async (element, selector) => {
    if (!(element instanceof SVGSVGElement)) throw new Error('Expected a read-only SVG');
    const rule = element.querySelector<SVGPathElement>(selector)!;
    const box = rule.getBBox();
    const matrix = rule.getCTM()!;
    const ruleTop = new DOMPoint(box.x, box.y).matrixTransform(matrix).y;
    const ruleBottom = new DOMPoint(box.x, box.y + box.height).matrixTransform(matrix).y;

    const letters = Array.from(element.querySelectorAll('text'), (letter) => {
      const probe = letter.cloneNode(true) as SVGTextElement;
      probe.setAttribute('visibility', 'hidden');
      letter.after(probe);
      const middleTop = probe.getBBox().y;
      probe.setAttribute('dominant-baseline', 'alphabetic');
      const alphabeticOffset = middleTop - probe.getBBox().y;
      probe.remove();

      const x = letter.x.baseVal.getItem(0).value;
      const y = letter.y.baseVal.getItem(0).value + letter.dy.baseVal.getItem(0).value;
      const baseline = new DOMPoint(x, y + alphabeticOffset).matrixTransform(letter.getCTM()!).y;
      return { baseline, fontSize: Number(letter.getAttribute('font-size')) };
    });

    async function isolatedInk(visible: 'rule' | number) {
      const clone = element.cloneNode(true) as SVGSVGElement;
      clone.querySelectorAll('text').forEach((letter, index) => {
        if (visible !== index) letter.setAttribute('visibility', 'hidden');
      });
      if (visible !== 'rule') clone.querySelector(selector)!.setAttribute('visibility', 'hidden');

      // Round the canvas bounds up without stretching the SVG's CSS-pixel coordinates.
      const bounds = clone.viewBox.baseVal;
      const width = Math.ceil(bounds.width);
      const height = Math.ceil(bounds.height);
      clone.setAttribute('width', String(width));
      clone.setAttribute('height', String(height));
      clone.setAttribute('viewBox', [bounds.x, bounds.y, width, height].join(' '));
      const image = new Image();
      image.src = 'data:image/svg+xml,' + encodeURIComponent(new XMLSerializer().serializeToString(clone));
      await image.decode();

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext('2d')!;
      context.drawImage(image, 0, 0);
      const pixels = context.getImageData(0, 0, width, height).data;
      let top = height;
      let bottom = 0;
      for (let y = 0; y < height; y += 1) {
        for (let x = 0; x < width; x += 1) {
          if (pixels[(y * width + x) * 4 + 3] > 128) {
            top = Math.min(top, y);
            bottom = Math.max(bottom, y + 1);
          }
        }
      }
      if (bottom === 0) throw new Error('Isolated SVG contains no visible ink: ' + visible);
      return { top, bottom };
    }

    const [ruleInk, leftInk, rightInk] = await Promise.all([isolatedInk('rule'), isolatedInk(0), isolatedInk(1)]);
    return { width: box.width, ruleTop, ruleBottom, letters, ruleInk, leftInk, rightInk };
  }, ruleSelector);
}

for (const [mode, latex] of [
  ['math', 'x\\rule{1em}{.2em}x'],
  ['text', '\\text{x\\rule{1em}{.2em}x}'],
] as const) {
  test('T7-A2 places a zero-rise rule on both rendered x baselines in ' + mode, async ({ page }) => {
    expect(await page.evaluate(() => devicePixelRatio)).toBe(1);
    const measured = await measureBaselineAndInk(await renderReadonly(page, latex));
    expect(Math.abs(measured.width - fontSize)).toBeLessThanOrEqual(0.05);
    expect(Math.abs(measured.ruleBottom - measured.ruleTop - 0.2 * fontSize)).toBeLessThanOrEqual(0.05);
    for (const letter of measured.letters) {
      expect(letter.fontSize).toBe(fontSize);
      expect(Math.abs(measured.ruleBottom - letter.baseline)).toBeLessThanOrEqual(0.05);
    }
    for (const ink of [measured.leftInk, measured.rightInk]) {
      expect(Math.abs(measured.ruleInk.bottom - ink.bottom)).toBeLessThanOrEqual(1);
    }
  });
}

test('T7-A2 preserves the full signed rule rise and its ink below text', async ({ page }) => {
  const measured = await measureBaselineAndInk(await renderReadonly(page, '\\text{x\\rule[-.75em]{1em}{.2em}x}'));
  for (const letter of measured.letters) {
    expect(Math.abs(measured.ruleTop - letter.baseline - 30.8)).toBeLessThanOrEqual(0.05);
    expect(Math.abs(measured.ruleBottom - letter.baseline - 42)).toBeLessThanOrEqual(0.05);
  }
  expect(Math.abs(measured.ruleInk.top - measured.ruleTop)).toBeLessThanOrEqual(1);
  expect(Math.abs(measured.ruleInk.bottom - measured.ruleBottom)).toBeLessThanOrEqual(1);
});

async function load(page: Page, latex: string) {
  expect(await page.evaluate((source) => {
    const editor = window.formulaDemo.editor;
    const result = editor.loadLatex(source);
    editor.focus();
    return result;
  }, latex)).toEqual({ ok: true });
}

async function save(page: Page, latex: string) {
  expect(await page.evaluate(() => window.formulaDemo.editor.save())).toEqual({ ok: true, latex });
}

function selection(page: Page) {
  return page.evaluate(() => window.formulaDemo.editor.getSelection());
}

function clipboard(page: Page, paste?: string) {
  return input(page).evaluate((element, value) => {
    const data = new DataTransfer();
    if (value !== undefined) data.setData('text/plain', value);
    element.dispatchEvent(new ClipboardEvent(value === undefined ? 'copy' : 'paste', {
      clipboardData: data, bubbles: true, cancelable: true,
    }));
    return data.getData('text/plain');
  }, paste);
}

async function clickAfterGlyph(page: Page, glyph: Locator) {
  const bounds = await glyph.boundingBox();
  if (!bounds) throw new Error('Missing rendered glyph');
  await page.mouse.click(bounds.x + bounds.width * 0.8, bounds.y + bounds.height / 2);
}

test('T7-A2 selects, deletes, restores and replaces a text rule as one atom', async ({ page }) => {
  const command = '\\rule{1em}{0.2em}';
  const original = '\\text{x' + command + 'y}';
  await load(page, original);
  const rule = formula(page).locator(ruleSelector);
  await expect(rule).toHaveCount(1);
  await clickAfterGlyph(page, formula(page).getByText('x', { exact: true }));
  await page.keyboard.press('Shift+ArrowRight');
  expect(await clipboard(page)).toBe(command);

  await page.keyboard.press('Backspace');
  await expect(rule).toHaveCount(0);
  await save(page, '\\text{xy}');
  await page.keyboard.press('ControlOrMeta+z');
  await save(page, original);
  expect(await clipboard(page)).toBe(command);

  const replacement = '\\text{x\\rule[-1pt]{2em}{0.2em}y}';
  await clipboard(page, '\\rule[-1pt]{2em}{.2em}');
  await save(page, replacement);
  await page.getByRole('button', { name: 'Save LaTeX' }).click();
  await page.getByRole('button', { name: 'Reopen saved formula' }).click();
  await save(page, replacement);
});

for (const command of ['boxed', 'pmod']) {
  test('T7-A2 enters, edits and exits the ' + command + ' body', async ({ page }) => {
    const opening = 'a\\' + command + '{';
    await load(page, opening + 'x}b');
    await clickAfterGlyph(page, formula(page).getByText('a', { exact: true }));
    const outer = await selection(page);
    expect(outer).toMatchObject({ offset: 1 });
    await page.keyboard.press('ArrowRight');
    const body = await selection(page);
    expect(body).toMatchObject({ offset: 0 });
    expect(body?.rowId).not.toBe(outer?.rowId);
    await page.keyboard.press('Shift+ArrowRight');
    expect(await clipboard(page)).toBe('x');
    await clipboard(page, 'y');
    await save(page, opening + 'y}b');
    await page.keyboard.press('ArrowRight');
    expect(await selection(page)).toMatchObject({ rowId: outer?.rowId, offset: 2 });
  });
}

test('T7-A2 edits both labels of a new stretchy arrow', async ({ page }) => {
  await load(page, 'a\\xhookrightarrow[]{}b');
  const arrow = formula(page).locator('[data-fx-box="stretchyArrow"]');
  const slots = arrow.locator(':scope > [data-fx-box="row"]');
  await expect(slots).toHaveCount(2);
  const above = await slots.nth(0).getAttribute('data-fx-row-id');
  const below = await slots.nth(1).getAttribute('data-fx-row-id');
  expect(above).toBeTruthy();
  expect(below).toBeTruthy();

  expect(await page.evaluate(() => window.formulaDemo.editor.save())).toEqual({
    ok: false, reason: 'incomplete', target: { rowId: above, offset: 0 },
  });
  await page.keyboard.type('x');
  await save(page, 'a\\xhookrightarrow[]{x}b');
  await page.keyboard.press('Tab');
  expect(await selection(page)).toMatchObject({ rowId: below, offset: 0 });
  await page.keyboard.type('y');
  await page.keyboard.press('Shift+Tab');
  expect(await selection(page)).toMatchObject({ rowId: above, offset: 0 });
  await save(page, 'a\\xhookrightarrow[y]{x}b');
});
