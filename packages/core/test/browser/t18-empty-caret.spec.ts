import { expect, test } from '@playwright/test';
import type { Locator } from '@playwright/test';

async function bounds(locator: Locator) {
  return locator.evaluate((element) => {
    const { left, top, right, bottom } = element.getBoundingClientRect();
    return { left, top, right, bottom };
  });
}

async function expectCaretInside(caret: Locator, slot: Locator): Promise<void> {
  const line = await bounds(caret);
  const box = await bounds(slot);
  expect(line.left).toBeGreaterThan(box.left);
  expect(line.right).toBeLessThan(box.right);
  expect(line.top).toBeGreaterThanOrEqual(box.top);
  expect(line.bottom).toBeLessThanOrEqual(box.bottom);
}

test('superscript base stays inside the empty box and is distinct from the preceding caret', async ({ page }, testInfo) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 1280, height: 780 });
  await page.goto('/t10-toolbar.html');
  await page.evaluate(() => window.t10Editor.loadLatex(''));
  await page.locator('.fx-toolbar > .fx-toolbar__strip [data-fx-toolbar-palette="p.scripts"]').click();
  await page.locator('.fx-toolbar__panel:visible [data-fx-toolbar-item="t.sup"]').click();
  const svg = page.locator('#formula .formula-editor__svg');
  const caret = svg.locator('[data-fx-role="caret"]');
  const selection = () => page.evaluate(() => window.t10Editor.getSelection());
  const nested = await selection();
  expect(nested?.offset).toBe(0);
  const base = svg.locator('[data-fx-box="placeholder"][data-fx-row-id="' + nested?.rowId + '"] rect');
  const box = await bounds(base);
  const keyboard = await bounds(caret);
  await page.keyboard.press('ArrowLeft');
  const outer = await selection();
  expect(outer?.rowId).not.toBe(nested?.rowId);
  expect(outer?.offset).toBe(0);
  const preceding = await bounds(caret);
  const outerBox = await bounds(base);
  await page.mouse.click(outerBox.left + 0.25, outerBox.top + (outerBox.bottom - outerBox.top) * 0.25);
  const clicked = await selection();
  expect(clicked).toEqual(nested);
  expect(keyboard.left).toBeGreaterThan(box.left);
  expect(preceding.left).toBeLessThan(outerBox.left);
  await expectCaretInside(caret, base);
  await page.keyboard.press('ArrowUp');
  await page.keyboard.type('2');
  const filled = await bounds(base);
  await page.mouse.click((filled.left + filled.right) / 2, (filled.top + filled.bottom) / 2);
  expect(await selection()).toEqual(nested);
  await expectCaretInside(caret, base);
  await page.locator('#formula [data-fx-role="surface"]').screenshot({ path: testInfo.outputPath('empty-superscript-base-caret.png') });
});


interface SlotExample {
  group: string;
  name: string;
  latex: string;
  slots: number;
  tag?: boolean;
  emptyOperatorName?: boolean;
  screenshot?: string;
}

const slotExamples: readonly SlotExample[] = [
  { group: 'scripts', name: 'superscript', latex: "{}^{}", slots: 1 },
  { group: 'scripts', name: 'subscript', latex: "{}_{}", slots: 1 },
  { group: 'scripts', name: 'subscript and superscript', latex: "{}_{}^{}", slots: 2 },
  { group: 'scripts', name: 'prescripts', latex: "{}_{}^{}X", slots: 2 },
  { group: 'fractions', name: 'fraction', latex: "\\frac{}{}", slots: 2, screenshot: 'empty-fraction-caret.png' },
  { group: 'fractions', name: 'binomial', latex: "\\binom{}{}", slots: 2 },
  { group: 'fractions', name: 'nested continued fraction', latex: "\\cfrac{}{\\cfrac{}{}}", slots: 3 },
  { group: 'radicals', name: 'square root', latex: "\\sqrt{}", slots: 1 },
  { group: 'radicals', name: 'indexed root', latex: "\\sqrt[]{}", slots: 2, screenshot: 'empty-root-caret.png' },
  { group: 'operators', name: 'integral limits', latex: "\\int_{}^{}", slots: 2 },
  { group: 'operators', name: 'sum limits', latex: "\\sum_{}^{}", slots: 2 },
  { group: 'operators', name: 'custom operator', latex: "\\operatorname*{Q}\\limits_{}^{}", slots: 3, emptyOperatorName: true },
  { group: 'annotations', name: 'over- and under-annotations', latex: "\\overset{}{}+\\underset{}{}", slots: 4 },
  { group: 'annotations', name: 'wide accent', latex: "\\widehat{}", slots: 1 },
  { group: 'annotations', name: 'arrow labels', latex: "\\xrightarrow[]{}", slots: 2 },
  { group: 'wrappers', name: 'delimiters', latex: "\\left(\\right)", slots: 1 },
  { group: 'wrappers', name: 'boxed math', latex: "\\boxed{}", slots: 1 },
  { group: 'wrappers', name: 'math color', latex: "\\textcolor{red}{}", slots: 1 },
  { group: 'wrappers', name: 'color box', latex: "\\colorbox{red}{}", slots: 1 },
  { group: 'wrappers', name: 'style declaration', latex: "\\scriptstyle", slots: 1 },
  { group: 'wrappers', name: 'math font', latex: "\\mathbf{}", slots: 1 },
  { group: 'grids', name: 'matrix', latex: "\\begin{matrix}&\\\\&\\end{matrix}", slots: 4 },
  { group: 'grids', name: 'multiline alignment', latex: "\\begin{aligned}a&\\\\&b\\end{aligned}", slots: 2 },
  { group: 'grids', name: 'commutative diagram', latex: "\\begin{CD}A @>>> B\\\\ @VVV @AAA\\\\ C\\end{CD}", slots: 6 },
  { group: 'grids', name: 'formula tag', latex: "x", slots: 1, tag: true },
];

for (const example of slotExamples) {
  test(`${example.group}: empty slots have an inset caret and accept clicks (${example.name})`, async ({ page }, testInfo) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    const loaded = await page.evaluate(({ latex, tag }) => {
      const editor = window.formulaDemo.editor;
      const result = editor.loadLatex(latex);
      if (tag && result.ok && !editor.insertStructure({ type: 'formulaTag' })) throw new Error('Cannot insert tag');
      return result;
    }, example);
    expect(loaded).toEqual({ ok: true });
    const surface = page.locator('#formula [data-fx-role="surface"]');
    if (example.emptyOperatorName) {
      const token = await bounds(surface.locator('text').getByText('Q', { exact: true }));
      await page.mouse.click(token.left + (token.right - token.left) * 0.9, (token.top + token.bottom) / 2);
      await page.keyboard.press('Backspace');
    }
    const slots = surface.locator('[data-fx-box="placeholder"]');
    expect(await slots.count(), example.name).toBe(example.slots);
    const caret = surface.locator('[data-fx-role="caret"]');
    for (const [index, slot] of (await slots.all()).entries()) {
      const rowId = await slot.getAttribute('data-fx-row-id');
      const rect = slot.locator('rect');
      const box = await bounds(rect);
      for (const [horizontal, vertical] of [[0.5, 0.5], [0.1, 0.25], [0.9, 0.75]]) {
        await page.mouse.click(box.left + (box.right - box.left) * horizontal,
          box.top + (box.bottom - box.top) * vertical);
        expect(await page.evaluate(() => window.formulaDemo.editor.getSelection()), `${example.name}, slot ${index + 1}`)
          .toEqual({ rowId, offset: 0 });
        await expectCaretInside(caret, rect);
      }
      if (index === 0 && example.screenshot) {
        await surface.screenshot({ path: testInfo.outputPath(example.screenshot) });
      }
    }
  });
}

test('typing after an empty superscript keeps the text in place when the base is filled', async ({ page }, testInfo) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 1280, height: 780 });
  await page.goto('/t10-toolbar.html');
  await page.evaluate(() => window.t10Editor.loadLatex(''));
  await page.locator('.fx-toolbar > .fx-toolbar__strip [data-fx-toolbar-palette="p.scripts"]').click();
  await page.locator('.fx-toolbar__panel:visible [data-fx-toolbar-item="t.sup"]').click();
  const baseSelection = await page.evaluate(() => window.t10Editor.getSelection());
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.type('a');
  const svg = page.locator('#formula .formula-editor__svg');
  const trailing = svg.locator('text').getByText('a', { exact: true });
  const before = await bounds(trailing);
  const base = svg.locator('[data-fx-box="placeholder"][data-fx-row-id="' + baseSelection?.rowId + '"] rect');
  const surface = page.locator('#formula [data-fx-role="surface"]');
  await surface.screenshot({ path: testInfo.outputPath('superscript-before-base-fill.png') });
  await base.click();
  await page.keyboard.type('x');
  const after = await bounds(trailing);
  const baseGlyph = await bounds(svg.locator('text').getByText('x', { exact: true }));
  expect(Math.abs(after.top - before.top)).toBeLessThanOrEqual(1);
  expect(Math.abs(after.top - baseGlyph.top)).toBeLessThanOrEqual(1);
  await surface.screenshot({ path: testInfo.outputPath('superscript-after-base-fill.png') });
});

test('clearing each long toolbar preset restores the initial empty document and SVG', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 780 });
  await page.goto('/t10-toolbar.html');
  await page.evaluate(() => window.t10Editor.loadLatex(''));
  const svg = page.locator('#formula .formula-editor__svg');
  const measure = () => svg.evaluate((element) => ({
    viewBox: element.getAttribute('viewBox'),
    width: element.getAttribute('width'),
    placeholder: element.querySelector('[data-fx-box="placeholder"] rect')?.getAttribute('width'),
  }));
  const empty = await measure();
  expect(empty.placeholder).toBe('80');
  const toolbar = page.locator('.fx-toolbar > .fx-toolbar__strip');
  const panel = page.getByRole('dialog', { name: 'Formula presets', exact: true });
  for (const preset of ['Quadratic formula', 'Binomial theorem']) {
    await toolbar.getByRole('button', { name: 'Formula presets', exact: true }).click();
    await panel.getByRole('button', { name: preset, exact: true }).click();
    await expect(page.locator('#formula .formula-editor__input')).toBeFocused();
    expect(await page.evaluate(() => window.t10Editor.getLatex())).not.toBe('');
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.press('Backspace');
    await expect.poll(() => page.evaluate(() => window.t10Editor.getLatex())).toBe('');
    await expect.poll(measure).toEqual(empty);
  }
});
