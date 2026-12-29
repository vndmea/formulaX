import { expect, test } from '@playwright/test';
import { t7b5NegatedRelations } from '../t7-b5-negated-relations.cases';
import { assertRelationSymbolEditing, captureReadonlyRelations } from './relation-symbol-exercises';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('textbox', { name: 'Formula editor' })).toBeAttached();
});

const groupSize = 5;
for (let start = 0; start < t7b5NegatedRelations.length; start += groupSize) {
  const cases = t7b5NegatedRelations.slice(start, start + groupSize);
  const first = start + 1;
  const last = start + cases.length;
  test('T7-B5 edits and reopens negated relations ' + first + '–' + last, async ({ page }) => {
    for (const [command, glyph] of cases) {
      await test.step('\\' + command, async () => {
        await assertRelationSymbolEditing(page, command, glyph);
      });
    }
  });
}

test('T7-B5 captures all readonly negated relation glyphs', async ({ page, browser }, testInfo) => {
  await captureReadonlyRelations(page, browser, testInfo, {
    name: 'T7-B5',
    cases: t7b5NegatedRelations,
    fileName: 't7-b5-readonly-relations.png',
    columns: 2,
  });
});
