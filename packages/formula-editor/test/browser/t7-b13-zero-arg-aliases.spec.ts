import { expect, test } from '@playwright/test';
import { t7b13Aliases } from '../t7-b13-zero-arg-aliases.cases';
import { assertCommandAtomEditing } from './symbol-atom-exercises';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('textbox', { name: 'Formula editor' })).toBeAttached();
});

const groupSize = 5;
for (let start = 0; start < t7b13Aliases.length; start += groupSize) {
  const cases = t7b13Aliases.slice(start, start + groupSize);
  test('T7-B13 edits and saves aliases ' + (start + 1) + '–' + (start + cases.length), async ({ page }) => {
    for (const [alias, target, glyph] of cases) {
      await test.step('\\' + alias, () => assertCommandAtomEditing(page, alias, glyph, target));
    }
  });
}

test('T7-B13 captures all alias glyphs and a delimiter pair at 56 px', async ({ page, browser }, testInfo) => {
  const fontSize = 56;
  const delimiter = '\\left\\Darr x\\right\\Uarr';
  const samples = t7b13Aliases.map(([alias]) => ({ label: '\\' + alias, latex: 'a\\' + alias + ' b' }));
  samples.push({ label: '\\left\\Darr…\\right\\Uarr', latex: delimiter });

  await page.evaluate(({ samples, fontSize }) => {
    const sheet = document.createElement('section');
    sheet.id = 'alias-glyphs';
    sheet.style.cssText = 'width:max-content;background:white;color:black;padding:16px;display:grid;grid-auto-flow:column;grid-template-rows:repeat(13,auto);column-gap:24px';
    document.querySelector('main')!.prepend(sheet);
    for (const { label, latex } of samples) {
      const row = document.createElement('div');
      row.style.cssText = 'display:grid;grid-template-columns:200px auto;align-items:center;padding:4px';
      const heading = document.createElement('code');
      heading.textContent = label;
      row.appendChild(heading);
      sheet.appendChild(row);
      window.formulaDemo.renderReadonly(latex, row, fontSize);
    }
  }, { samples, fontSize });

  const sheet = page.locator('#alias-glyphs');
  const formulas = sheet.locator('.formula-readonly__svg');
  await expect(formulas).toHaveCount(samples.length);
  for (const [index, [, , glyph]] of t7b13Aliases.entries()) {
    const svg = formulas.nth(index);
    await expect(svg.locator('text')).toHaveText(['a', glyph, 'b']);
    await expect(svg.getByText(glyph, { exact: true })).toBeVisible();
  }
  const pair = formulas.last();
  await expect(pair.locator('text')).toHaveCount(3);
  const elements = [pair.getByText('⇓', { exact: true }), pair.getByText('x', { exact: true }), pair.getByText('⇑', { exact: true })];
  const leftEdges = await Promise.all(elements.map((element) =>
    element.evaluate((node) => node.getBoundingClientRect().left)));
  expect(leftEdges[0]).toBeLessThan(leftEdges[1]);
  expect(leftEdges[1]).toBeLessThan(leftEdges[2]);

  const screenshot = testInfo.outputPath('t7-b13-readonly-aliases.png');
  await sheet.screenshot({ path: screenshot });
  await testInfo.attach('T7-B13 readonly aliases', { path: screenshot, contentType: 'image/png' });
  await testInfo.attach('T7-B13 rendering environment', {
    contentType: 'application/json',
    body: JSON.stringify({ chromium: browser.version(), fontSize }),
  });
});
