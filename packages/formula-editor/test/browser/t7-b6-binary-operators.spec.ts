import { expect, test } from '@playwright/test';
import { t7b6BinaryOperators } from '../t7-b6-binary-operators.cases';
import { assertSymbolAtomEditing, captureReadonlySymbolAtoms } from './symbol-atom-exercises';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('textbox', { name: 'Formula editor' })).toBeAttached();
});

const groupSize = 5;
for (let start = 0; start < t7b6BinaryOperators.length; start += groupSize) {
  const cases = t7b6BinaryOperators.slice(start, start + groupSize);
  const first = start + 1;
  const last = start + cases.length;
  test('T7-B6 edits and reopens binary operators ' + first + '–' + last, async ({ page }) => {
    for (const [command, glyph] of cases) {
      await test.step('\\' + command, async () => {
        await assertSymbolAtomEditing(page, command, glyph);
      });
    }
  });
}

test('T7-B6 captures all readonly binary operator glyphs', async ({ page, browser }, testInfo) => {
  await captureReadonlySymbolAtoms(page, browser, testInfo, {
    name: 'T7-B6',
    cases: t7b6BinaryOperators,
    fileName: 't7-b6-readonly-operators.png',
    columns: 2,
  });
});
