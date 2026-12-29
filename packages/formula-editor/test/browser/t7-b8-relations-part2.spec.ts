import { expect, test } from '@playwright/test';
import { t7b8Relations } from '../t7-b8-relations-part2.cases';
import { assertSymbolAtomEditing, captureReadonlySymbolAtoms } from './symbol-atom-exercises';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('textbox', { name: 'Formula editor' })).toBeAttached();
});

const groupSize = 5;
for (let start = 0; start < t7b8Relations.length; start += groupSize) {
  const cases = t7b8Relations.slice(start, start + groupSize);
  const first = start + 1;
  const last = start + cases.length;
  test('T7-B8 edits and reopens collection, geometry, and logic relations ' + first + '–' + last, async ({ page }) => {
    for (const [command, glyph] of cases) {
      await test.step('\\' + command, async () => {
        await assertSymbolAtomEditing(page, command, glyph);
      });
    }
  });
}

test('T7-B8 captures all readonly collection, geometry, and logic relation glyphs', async ({ page, browser }, testInfo) => {
  await captureReadonlySymbolAtoms(page, browser, testInfo, {
    name: 'T7-B8',
    cases: t7b8Relations,
    fileName: 't7-b8-readonly-relations.png',
    columns: 2,
  });
});
