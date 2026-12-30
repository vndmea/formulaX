import { expect, test } from '@playwright/test';
import {
  clickGlyph, clipboard, expectReopen, formula, glyph, input, load, saved, selection,
} from './t7-a3-browser-fixture';

const diagramSelector = '[data-fx-box="cd"]';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await expect(input(page)).toBeAttached();
});

test('T7-A3 CD edits a long label and navigates visible objects in a sparse grid', async ({ page }) => {
  const from = String.raw`\begin{CD}A @>fgh>> B\\ @VVV @AAA\\ C\end{CD}`;
  await load(page, from);
  const diagram = formula(page).locator(diagramSelector);
  await expect(diagram).toHaveCount(1);
  const canonical = await saved(page);
  expect(canonical).toContain('@>fgh>>');
  expect(canonical).toContain('@VVV');

  const firstLabel = glyph(diagram, 'f');
  const labelRow = await firstLabel.evaluate((letter) => letter.closest('[data-fx-box="row"]')
    ?.getAttribute('data-fx-row-id'));
  expect(labelRow).toBeTruthy();
  await clickGlyph(page, glyph(diagram, 'A'), .8);
  await page.keyboard.press('Tab');
  expect(await selection(page)).toMatchObject({ rowId: labelRow, offset: 0 });

  for (let index = 0; index < 3; index++) await page.keyboard.press('Shift+ArrowRight');
  expect(await clipboard(page)).toBe('fgh');
  await clipboard(page, 'x');
  const modified = canonical.replace('@>fgh>>', '@>x>>');
  expect(await saved(page)).toBe(modified);
  await page.keyboard.press('ControlOrMeta+z');
  expect(await saved(page)).toBe(canonical);
  expect(await clipboard(page)).toBe('fgh');

  await clickGlyph(page, glyph(diagram, 'C'), .8);
  await clipboard(page, 'Z');
  const final = await saved(page);
  expect(final).toBe(canonical.replace('C\\end{CD}', 'CZ\\end{CD}'));
  await expectReopen(page, final);
});

test('T7-A3 CD rejects an unfinished arrow without changing the document or selection', async ({ page }) => {
  const original = String.raw`x+\begin{CD}A @>>> B\end{CD}`;
  await load(page, original);
  const canonical = await saved(page);
  const before = await selection(page);
  const invalid = await page.evaluate(({ latex }) => window.formulaDemo.editor.loadLatex(latex), {
    latex: String.raw`\begin{CD}A @>x> B\end{CD}`,
  });
  expect(invalid).toMatchObject({ ok: false, diagnostics: [{ type: 'invalid-character', position: 18 }] });
  expect(await selection(page)).toEqual(before);
  expect(await saved(page)).toBe(canonical);
  await expect(formula(page).locator(diagramSelector)).toHaveCount(1);
});

test('T7-A3 CD ArrowDown and ArrowUp target objects in the same visible column', async ({ page }) => {
  await load(page, String.raw`\begin{CD}A @= B\\ @| @|\\ C @= D\end{CD}`);
  const diagram = formula(page).locator(diagramSelector);
  const top = glyph(diagram, 'A');
  const bottom = glyph(diagram, 'C');
  const rowId = (element: Element) => element.closest('[data-fx-box="row"]')?.getAttribute('data-fx-row-id');
  const upperRow = await top.evaluate(rowId);
  const lowerRow = await bottom.evaluate(rowId);
  expect(upperRow).toBeTruthy();
  expect(lowerRow).toBeTruthy();
  expect(upperRow).not.toBe(lowerRow);

  await clickGlyph(page, top, .8);
  expect(await selection(page)).toMatchObject({ rowId: upperRow, offset: 1 });
  await page.keyboard.press('ArrowDown');
  expect(await selection(page)).toMatchObject({ rowId: lowerRow, offset: 1 });
  await page.keyboard.press('ArrowUp');
  expect(await selection(page)).toMatchObject({ rowId: upperRow, offset: 1 });
});
