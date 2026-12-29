import { expect, test } from '@playwright/test';
import { t7b3Arrows } from '../t7-b3-arrows.cases';
import { t7b4Arrows } from '../t7-b4-arrows.cases';
import { assertRelationSymbolEditing, captureReadonlyRelations } from './relation-symbol-exercises';

const arrowBatches = [
  { name: 'T7-B3', cases: t7b3Arrows },
  { name: 'T7-B4', cases: t7b4Arrows },
] as const;

const editCases = arrowBatches.flatMap(({ name, cases }) =>
  cases.map(([command, glyph]) => ({ name, command, glyph })));

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('textbox', { name: 'Formula editor' })).toBeAttached();
});

for (const { name, command, glyph } of editCases) {
  test(name + ' edits and reopens \\' + command + ' as one symbol', async ({ page }) => {
    await assertRelationSymbolEditing(page, command, glyph);
  });
}

for (const { name, cases } of arrowBatches) {
  test(name + ' captures all readonly arrow glyphs', async ({ page, browser }, testInfo) => {
    await captureReadonlyRelations(page, browser, testInfo, {
      name,
      cases,
      fileName: name.toLowerCase() + '-readonly-arrows.png',
    });
  });
}
