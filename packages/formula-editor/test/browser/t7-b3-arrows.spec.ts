import { platform, release } from 'node:os';
import { expect, test } from '@playwright/test';
import { t7b3Arrows } from '../t7-b3-arrows.cases';
import { t7b4Arrows } from '../t7-b4-arrows.cases';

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
    const latex = 'a\\' + command + ' b';
    const editor = page.locator('#formula');
    const glyphs = editor.locator('.formula-editor__svg text');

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

    expect(await page.evaluate((source) => window.formulaDemo.editor.loadLatex(source), latex)).toEqual({ ok: true });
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
    await expect(page.locator('#result')).toHaveText(latex);
    await page.getByRole('button', { name: 'Reopen saved formula' }).click();
    await expect(glyphs).toHaveText(['a', glyph, 'b']);
    expect(await page.evaluate(() => window.formulaDemo.editor.save())).toEqual({ ok: true, latex });

    await page.evaluate(() => {
      const saved = window.formulaDemo.editor.save();
      if (!saved.ok) throw new Error('Unable to save the reopened formula');
      const output = document.createElement('div');
      output.id = 'reopened-arrow-readonly';
      document.querySelector('main')!.appendChild(output);
      window.formulaDemo.renderReadonly(saved.latex, output, 56);
    });
    await expect(page.locator('#reopened-arrow-readonly .formula-readonly__svg text')).toHaveText(['a', glyph, 'b']);
  });
}

for (const { name, cases } of arrowBatches) {
  test(name + ' captures all readonly arrow glyphs', async ({ page, browser }, testInfo) => {
    const fontSize = 56;
    await page.evaluate(({ cases, fontSize }) => {
      const sheet = document.createElement('section');
      sheet.id = 'arrow-glyphs';
      sheet.style.cssText = 'width:max-content;background:white;color:black;padding:12px';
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
    }, { cases, fontSize });

    const sheet = page.locator('#arrow-glyphs');
    const rendered = sheet.locator('.formula-readonly__svg');
    for (const [index, [, glyph]] of cases.entries()) {
      const svg = rendered.nth(index);
      await expect(svg).toBeVisible();
      await expect(svg.locator('text')).toHaveText(['a', glyph, 'b']);
    }
    const fontStacks = await rendered.locator('text').evaluateAll((texts) =>
      [...new Set(texts.map((text) => getComputedStyle(text).fontFamily))]);
    const screenshot = testInfo.outputPath(name.toLowerCase() + '-readonly-arrows.png');
    await sheet.screenshot({ path: screenshot });
    await testInfo.attach(name + ' readonly arrows', { path: screenshot, contentType: 'image/png' });
    const metadata = JSON.stringify({ os: platform() + ' ' + release(), chromium: browser.version(), fontSize, fontStacks }, null, 2);
    await testInfo.attach(name + ' readonly rendering environment', { body: metadata, contentType: 'application/json' });
  });
}
