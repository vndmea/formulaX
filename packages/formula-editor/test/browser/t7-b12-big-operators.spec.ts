import { expect, test, type Page } from '@playwright/test';
import { t7b12Operators } from '../t7-b12-big-operators.cases';
import { assertSymbolAtomEditing } from './symbol-atom-exercises';

type OperatorName = (typeof t7b12Operators)[number][0];

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('textbox', { name: 'Formula editor' })).toBeAttached();
});

async function insertAndFillOperator(page: Page, command: OperatorName) {
  expect(await page.evaluate(() => {
    const editor = window.formulaDemo.editor;
    const result = editor.loadLatex('ax');
    editor.focus();
    return result;
  })).toEqual({ ok: true });

  const selection = () => page.evaluate(() => window.formulaDemo.editor.getSelection());
  const save = () => page.evaluate(() => window.formulaDemo.editor.save());
  await page.keyboard.press('ArrowLeft');
  const before = await selection();
  expect(before).toMatchObject({ offset: 1 });
  expect(await page.evaluate((name) =>
    window.formulaDemo.editor.insertStructure({ type: 'operator', command: name }), command)).toBe(true);

  const lower = await selection();
  expect(lower).toMatchObject({ offset: 0 });
  expect(lower?.rowId).not.toBe(before?.rowId);
  await page.keyboard.insertText('i=1');
  await page.keyboard.press('ArrowRight');
  const upper = await selection();
  expect(upper).toMatchObject({ offset: 0 });
  expect(upper?.rowId).not.toBe(lower?.rowId);
  expect(upper?.rowId).not.toBe(before?.rowId);
  await page.keyboard.press('ArrowLeft');
  expect(await selection()).toMatchObject({ rowId: lower?.rowId, offset: 3 });
  await page.keyboard.press('ArrowRight');
  expect(await selection()).toEqual(upper);
  await page.keyboard.insertText('n');
  await page.keyboard.press('ArrowRight');
  expect(await selection()).toMatchObject({ rowId: before?.rowId, offset: 2 });

  const latex = 'a\\' + command + '_{i=1}^{n}x';
  expect(await save()).toEqual({ ok: true, latex });
  await page.getByRole('button', { name: 'Save LaTeX' }).click();
  await expect(page.locator('#result')).toHaveText(latex);
  await page.getByRole('button', { name: 'Reopen saved formula' }).click();
  expect(await save()).toEqual({ ok: true, latex });
}

const groupSize = 5;
for (let start = 0; start < t7b12Operators.length; start += groupSize) {
  const cases = t7b12Operators.slice(start, start + groupSize);
  test('T7-B12 edits and inserts big operators ' + (start + 1) + '–' + (start + cases.length), async ({ page }) => {
    for (const [command, glyph] of cases) {
      await test.step('\\' + command, async () => {
        await assertSymbolAtomEditing(page, command, glyph);
        await insertAndFillOperator(page, command);
      });
    }
  });
}

test('T7-B12 captures all 17 glyphs, limit styles and the integral control at 56 px', async ({ page, browser }, testInfo) => {
  const cases = [...t7b12Operators, ['int', '\u222B', 'sub-sup', 1] as const]; // U+222B control
  const fontSize = 56;
  await page.evaluate(({ cases, fontSize }) => {
    const sheet = document.createElement('section');
    sheet.id = 'big-operator-glyphs';
    sheet.style.cssText = 'width:max-content;background:white;color:black;padding:16px;display:grid;grid-auto-flow:column;grid-template-rows:repeat(9,auto);column-gap:24px';
    document.querySelector('main')!.prepend(sheet);
    for (const [command] of cases) {
      const row = document.createElement('div');
      row.style.cssText = 'display:grid;grid-template-columns:132px auto;align-items:center;padding:4px';
      const label = document.createElement('code');
      label.textContent = '\\' + command;
      row.appendChild(label);
      sheet.appendChild(row);
      window.formulaDemo.renderReadonly('a\\' + command + '_{i=1}^{n}x', row, fontSize);
    }
  }, { cases, fontSize });

  const sheet = page.locator('#big-operator-glyphs');
  const rendered = sheet.locator('.formula-readonly__svg');
  await expect(rendered).toHaveCount(cases.length);
  for (const [index, [, glyph, , scale]] of cases.entries()) {
    const svg = rendered.nth(index);
    await expect(svg.locator('text')).toHaveText(['a', glyph, 'i', '=', '1', 'n', 'x']);
    const base = svg.getByText(glyph, { exact: true });
    await expect(base).toBeVisible();
    await expect(base).toHaveCSS('font-style', 'normal');
    const renderedSize = await base.evaluate((element) => parseFloat(getComputedStyle(element).fontSize));
    expect(renderedSize).toBeCloseTo(fontSize * scale, 2);
  }

  const screenshot = testInfo.outputPath('t7-b12-readonly-operators.png');
  await sheet.screenshot({ path: screenshot });
  await testInfo.attach('T7-B12 read-only big operators', { path: screenshot, contentType: 'image/png' });
  await testInfo.attach('T7-B12 rendering environment', {
    body: JSON.stringify({ chromium: browser.version(), fontSize }),
    contentType: 'application/json',
  });
});
