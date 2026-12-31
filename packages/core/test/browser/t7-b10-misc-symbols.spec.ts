import { expect, test } from '@playwright/test';
import { t7b10Symbols } from '../t7-b10-misc-symbols.cases';
import { assertSymbolAtomEditing, captureReadonlySymbolAtoms } from './symbol-atom-exercises';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('textbox', { name: 'Formula editor' })).toBeAttached();
});

const groupSize = 5;
for (let start = 0; start < t7b10Symbols.length; start += groupSize) {
  const cases = t7b10Symbols.slice(start, start + groupSize);
  const first = start + 1;
  const last = start + cases.length;
  test('T7-B10 edits and reopens miscellaneous symbols and ellipses ' + first + '–' + last, async ({ page }) => {
    for (const [command, glyph] of cases) {
      await test.step('\\' + command, async () => {
        await assertSymbolAtomEditing(page, command, glyph);
      });
    }
  });
}

test('T7-B10 captures readonly glyphs and checks their font style', async ({ page, browser }, testInfo) => {
  await captureReadonlySymbolAtoms(page, browser, testInfo, {
    name: 'T7-B10',
    cases: t7b10Symbols,
    fileName: 't7-b10-readonly-symbols.png',
    columns: 2,
  });

  const rendered = page.locator('#symbol-glyphs .formula-readonly__svg');
  for (const [index, [command]] of t7b10Symbols.entries()) {
    await expect(rendered.nth(index).locator('text').nth(1), '\\' + command).toHaveCSS('font-style', 'normal');
  }
});
