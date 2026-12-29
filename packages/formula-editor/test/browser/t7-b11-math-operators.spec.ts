import { expect, test, type Page } from '@playwright/test';
import { t7b11Functions, t7b11LimitOperators } from '../t7-b11-math-operators.cases';
import { assertCommandAtomEditing } from './symbol-atom-exercises';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('textbox', { name: 'Formula editor' })).toBeAttached();
});

const commands = [...t7b11Functions, ...t7b11LimitOperators];
const groupSize = 5;

async function insertNamedOperator(page: Page, name: string, withLimits: boolean) {
  expect(await page.evaluate(() => {
    const editor = window.formulaDemo.editor;
    const loaded = editor.loadLatex('ax');
    if (!loaded.ok) return loaded;
    editor.focus();
    return { ok: true };
  })).toEqual({ ok: true });

  const selection = () => page.evaluate(() => window.formulaDemo.editor.getSelection());
  const save = () => page.evaluate(() => window.formulaDemo.editor.save());

  await page.keyboard.press('ArrowLeft');
  const before = await selection();
  expect(before).toMatchObject({ offset: 1 });
  expect(await page.evaluate(({ name, withLimits }) =>
    window.formulaDemo.editor.insertStructure(withLimits
      ? { type: 'operator', command: name as (typeof t7b11LimitOperators)[number] }
      : { type: 'function', name }),
  { name, withLimits })).toBe(true);

  let latex = 'a\\' + name + ' x';
  if (withLimits) {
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
    latex = 'a\\' + name + '_{i=1}^{n}x';
  } else {
    expect(await selection()).toMatchObject({ rowId: before?.rowId, offset: 2 });
    await page.keyboard.press('ControlOrMeta+z');
    expect(await selection()).toEqual(before);
    expect(await save()).toEqual({ ok: true, latex: 'ax' });
    await page.keyboard.press('ControlOrMeta+Shift+z');
  }

  expect(await save()).toEqual({ ok: true, latex });
  await page.getByRole('button', { name: 'Save LaTeX' }).click();
  await expect(page.locator('#result')).toHaveText(latex);
  await page.getByRole('button', { name: 'Reopen saved formula' }).click();
  expect(await save()).toEqual({ ok: true, latex });
}

for (let start = 0; start < commands.length; start += groupSize) {
  const names = commands.slice(start, start + groupSize);
  test('T7-B11 edits and inserts math operators ' + (start + 1) + '–' + (start + names.length), async ({ page }) => {
    for (const name of names) {
      await test.step('\\' + name, async () => {
        await assertCommandAtomEditing(page, name, name);
        await insertNamedOperator(page, name, t7b11LimitOperators.some((operator) => operator === name));
      });
    }
  });
}

test('T7-B11 captures upright names and centered limits at 56 px', async ({ page, browser }, testInfo) => {
  const withLimits = [...t7b11LimitOperators];
  await page.evaluate(({ commands, withLimits }) => {
    const sheet = document.createElement('section');
    sheet.id = 'math-operators';
    sheet.style.cssText = 'width:max-content;background:white;color:black;padding:12px;display:grid;grid-auto-flow:column;grid-template-rows:repeat(16,auto);column-gap:24px';
    document.querySelector('main')!.prepend(sheet);
    for (const name of commands) {
      const row = document.createElement('div');
      row.style.cssText = 'display:grid;grid-template-columns:125px auto;align-items:center;padding:4px';
      const label = document.createElement('code');
      label.textContent = '\\' + name;
      row.appendChild(label);
      sheet.appendChild(row);
      const source = 'a\\' + name + (withLimits.some((operator) => operator === name) ? '_{i}^{n}x' : ' x');
      window.formulaDemo.renderReadonly(source, row, 56);
    }
  }, { commands, withLimits });

  const sheet = page.locator('#math-operators');
  const rendered = sheet.locator('.formula-readonly__svg');
  await expect(rendered).toHaveCount(31);
  for (const [index, name] of commands.entries()) {
    const svg = rendered.nth(index);
    const nameGlyph = svg.getByText(name, { exact: true });
    const variable = svg.getByText('x', { exact: true });
    await expect(nameGlyph).toBeVisible();
    await expect(nameGlyph).toHaveCSS('font-style', 'normal');
    await expect(nameGlyph).toHaveCSS('font-size', '56px');
    await expect(variable).toHaveCSS('font-style', 'italic');
    if (withLimits.some((operator) => operator === name)) {
      const positioned = await svg.locator('text').evaluateAll((glyphs) =>
        Object.fromEntries(glyphs.map((glyph) => {
          const text = glyph as SVGTextElement;
          const position = new DOMPoint(text.x.baseVal.getItem(0).value, text.y.baseVal.getItem(0).value)
            .matrixTransform(text.getCTM()!);
          return [text.textContent, { center: position.x, y: position.y }];
        })),
      );
      expect(positioned.n.y).toBeLessThan(positioned[name].y);
      expect(positioned.i.y).toBeGreaterThan(positioned[name].y);
      expect(Math.abs(positioned.n.center - positioned[name].center)).toBeLessThanOrEqual(1);
      expect(Math.abs(positioned.i.center - positioned[name].center)).toBeLessThanOrEqual(1);
    }
  }

  const screenshot = testInfo.outputPath('t7-b11-readonly-operators.png');
  await sheet.screenshot({ path: screenshot });
  await testInfo.attach('T7-B11 read-only math operators', { path: screenshot, contentType: 'image/png' });
  await testInfo.attach('T7-B11 rendering environment', {
    body: JSON.stringify({ chromium: browser.version(), fontSize: 56 }),
    contentType: 'application/json',
  });
});
