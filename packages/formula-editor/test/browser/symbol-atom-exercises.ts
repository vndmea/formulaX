import { platform, release } from 'node:os';
import { expect, type Browser, type Page, type TestInfo } from '@playwright/test';

export async function assertSymbolAtomEditing(page: Page, command: string, glyph: string) {
  const glyphs = page.locator('#formula .formula-editor__svg text');

  expect(await page.evaluate(() => {
    const handle = window.formulaDemo.editor;
    const result = handle.loadLatex('ab');
    handle.focus();
    return result;
  })).toEqual({ ok: true });
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('Shift+ArrowRight');
  const originalRange = await page.evaluate(() => window.formulaDemo.editor.getSelection());
  expect(originalRange).toMatchObject({ offset: 1, anchor: { offset: 0 } });
  await page.keyboard.insertText(glyph);
  expect(await page.evaluate(() => window.formulaDemo.editor.getSelection())).toEqual(originalRange);
  expect(await page.evaluate(() => window.formulaDemo.editor.save())).toEqual({ ok: true, latex: 'ab' });
  await expect(glyphs).toHaveText(['a', 'b']);

  await assertCommandAtomEditing(page, command, glyph);
}

export async function assertCommandAtomEditing(page: Page, command: string, glyph: string, canonicalCommand = command) {
  const latex = 'a\\' + command + ' b';
  const canonical = 'a\\' + canonicalCommand + ' b';
  const glyphs = page.locator('#formula .formula-editor__svg text');
  expect(await page.evaluate((source) => {
    const handle = window.formulaDemo.editor;
    const result = handle.loadLatex(source);
    handle.focus();
    return result;
  }, latex)).toEqual({ ok: true });
  await expect(glyphs).toHaveText(['a', glyph, 'b']);
  await page.keyboard.press('ArrowLeft');
  expect(await page.evaluate(() => window.formulaDemo.editor.getSelection()?.offset)).toBe(2);
  await page.keyboard.press('ArrowLeft');
  expect(await page.evaluate(() => window.formulaDemo.editor.getSelection()?.offset)).toBe(1);
  await page.keyboard.press('ArrowRight');
  expect(await page.evaluate(() => window.formulaDemo.editor.getSelection()?.offset)).toBe(2);
  await page.keyboard.press('Shift+ArrowLeft');
  const range = await page.evaluate(() => window.formulaDemo.editor.getSelection());
  expect(range).toMatchObject({ offset: 1, anchor: { offset: 2 } });

  await page.keyboard.press('Backspace');
  await expect(glyphs).toHaveText(['a', 'b']);
  expect(await page.evaluate(() => window.formulaDemo.editor.save())).toEqual({ ok: true, latex: 'ab' });
  await page.keyboard.press('ControlOrMeta+z');
  await expect(glyphs).toHaveText(['a', glyph, 'b']);
  expect(await page.evaluate(() => window.formulaDemo.editor.getSelection())).toEqual(range);

  await page.getByRole('button', { name: 'Save LaTeX' }).click();
  await expect(page.locator('#result')).toHaveText(canonical);
  await page.getByRole('button', { name: 'Reopen saved formula' }).click();
  await expect(glyphs).toHaveText(['a', glyph, 'b']);
  expect(await page.evaluate(() => window.formulaDemo.editor.save())).toEqual({ ok: true, latex: canonical });

  await page.evaluate(() => {
    const saved = window.formulaDemo.editor.save();
    if (!saved.ok) throw new Error('Unable to save the reopened formula');
    const output = document.createElement('div');
    output.id = 'reopened-symbol-readonly';
    document.querySelector('main')!.appendChild(output);
    window.formulaDemo.renderReadonly(saved.latex, output, 56);
  });
  await expect(page.locator('#reopened-symbol-readonly .formula-readonly__svg text')).toHaveText(['a', glyph, 'b']);
  await page.locator('#reopened-symbol-readonly').evaluate((output) => output.remove());
}

export async function captureReadonlySymbolAtoms(
  page: Page,
  browser: Browser,
  testInfo: TestInfo,
  {
    name,
    cases,
    fileName,
    columns = 1,
  }: { name: string; cases: readonly (readonly [string, string])[]; fileName: string; columns?: number },
) {
  const fontSize = 56;
  await page.evaluate(({ cases, fontSize, columns }) => {
    const sheet = document.createElement('section');
    sheet.id = 'symbol-glyphs';
    sheet.style.cssText = 'width:max-content;background:white;color:black;padding:12px';
    if (columns > 1) {
      sheet.style.display = 'grid';
      sheet.style.gridAutoFlow = 'column';
      sheet.style.gridTemplateRows = 'repeat(' + Math.ceil(cases.length / columns) + ', auto)';
      sheet.style.columnGap = '24px';
    }
    document.querySelector('main')!.prepend(sheet);
    for (const [command] of cases) {
      const row = document.createElement('div');
      row.style.cssText = 'display:grid;grid-template-columns:190px auto;align-items:center;padding:4px';
      const label = document.createElement('code');
      label.textContent = '\\' + command;
      row.appendChild(label);
      sheet.appendChild(row);
      window.formulaDemo.renderReadonly('a\\' + command + ' b', row, fontSize);
    }
  }, { cases, fontSize, columns });

  const sheet = page.locator('#symbol-glyphs');
  const rendered = sheet.locator('.formula-readonly__svg');
  for (const [index, [, glyph]] of cases.entries()) {
    const svg = rendered.nth(index);
    await expect(svg).toBeVisible();
    await expect(svg.locator('text')).toHaveText(['a', glyph, 'b']);
  }
  const fontStacks = await rendered.locator('text').evaluateAll((texts) =>
    [...new Set(texts.map((text) => getComputedStyle(text).fontFamily))]);
  const screenshot = testInfo.outputPath(fileName);
  await sheet.screenshot({ path: screenshot });
  await testInfo.attach(name + ' readonly glyphs', { path: screenshot, contentType: 'image/png' });
  const metadata = JSON.stringify({ os: platform() + ' ' + release(), chromium: browser.version(), fontSize, fontStacks }, null, 2);
  await testInfo.attach(name + ' readonly rendering environment', { body: metadata, contentType: 'application/json' });
}
