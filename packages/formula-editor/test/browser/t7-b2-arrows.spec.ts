import { platform, release } from 'node:os';
import { expect, test } from '@playwright/test';

const arrows = [
  { command: 'twoheadleftarrow', glyph: '\u219E' }, // U+219E
  { command: 'twoheadrightarrow', glyph: '\u21A0' }, // U+21A0
  { command: 'leftarrowtail', glyph: '\u21A2' }, // U+21A2
  { command: 'rightarrowtail', glyph: '\u21A3' }, // U+21A3
];

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('textbox', { name: 'Formula editor' })).toBeAttached();
});

for (const { command, glyph } of arrows) {
  test(`T7-B2 edits and reopens \\${command} as one symbol`, async ({ page }) => {
    const latex = `a\\${command} b`;
    expect(await page.evaluate((source) => {
      const editor = window.formulaDemo.editor;
      const result = editor.loadLatex(source);
      editor.focus();
      return result;
    }, latex)).toEqual({ ok: true });
    const editor = page.locator('#formula');
    const glyphs = editor.locator('.formula-editor__svg text');
    await expect(glyphs).toHaveText(['a', glyph, 'b']);

    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('ArrowLeft');
    expect(await page.evaluate(() => window.formulaDemo.editor.getSelection()?.offset)).toBe(1);
    await page.keyboard.press('ArrowRight');
    expect(await page.evaluate(() => window.formulaDemo.editor.getSelection()?.offset)).toBe(2);
    await page.keyboard.press('Shift+ArrowLeft');
    const selection = await page.evaluate(() => window.formulaDemo.editor.getSelection());
    expect(selection).toMatchObject({ offset: 1, anchor: { offset: 2 } });

    await page.keyboard.insertText(glyph);
    expect(await page.evaluate(() => window.formulaDemo.editor.getSelection())).toEqual(selection);
    await expect(glyphs).toHaveText(['a', glyph, 'b']);
    await page.keyboard.press('Backspace');
    await expect(glyphs).toHaveText(['a', 'b']);
    expect(await page.evaluate(() => window.formulaDemo.editor.save())).toEqual({ ok: true, latex: 'ab' });
    await page.keyboard.press('ControlOrMeta+z');
    await expect(glyphs).toHaveText(['a', glyph, 'b']);
    expect(await page.evaluate(() => window.formulaDemo.editor.getSelection())).toEqual(selection);

    await page.getByRole('button', { name: 'Save LaTeX' }).click();
    await expect(page.locator('#result')).toHaveText(latex);
    await page.getByRole('button', { name: 'Reopen saved formula' }).click();
    await expect(glyphs).toHaveText(['a', glyph, 'b']);
    expect(await page.evaluate(() => window.formulaDemo.editor.save())).toEqual({ ok: true, latex });
  });
}

test('T7-B2 captures the visible readonly arrow glyphs', async ({ page, browser }, testInfo) => {
  const fontSize = 56;
  await page.evaluate(({ cases, fontSize }) => {
    const sheet = document.createElement('section');
    sheet.id = 'arrow-glyphs';
    sheet.style.cssText = 'width:max-content;background:white;color:black;padding:12px';
    document.querySelector('main')!.prepend(sheet);
    for (const { command } of cases) {
      const row = document.createElement('div');
      row.style.cssText = 'display:grid;grid-template-columns:180px auto;align-items:center;padding:4px';
      const label = document.createElement('code');
      label.textContent = `\\${command}`;
      row.appendChild(label);
      sheet.appendChild(row);
      window.formulaDemo.renderReadonly(`a\\${command} b`, row, fontSize);
    }
  }, { cases: arrows, fontSize });
  const sheet = page.locator('#arrow-glyphs');
  const rendered = sheet.locator('.formula-readonly__svg');
  for (const [index, { glyph }] of arrows.entries()) {
    const svg = rendered.nth(index);
    await expect(svg).toBeVisible();
    await expect(svg.locator('text')).toHaveText(['a', glyph, 'b']);
  }
  const fontStacks = await rendered.locator('text').evaluateAll((texts) =>
    [...new Set(texts.map((text) => getComputedStyle(text).fontFamily))]);
  const screenshot = testInfo.outputPath('t7-b2-readonly-arrows.png');
  await sheet.screenshot({ path: screenshot });
  await testInfo.attach('Visible readonly arrows', { path: screenshot, contentType: 'image/png' });
  await testInfo.attach('Readonly arrow rendering environment', {
    body: JSON.stringify({ os: `${platform()} ${release()}`, chromium: browser.version(), fontSize, fontStacks }, null, 2),
    contentType: 'application/json',
  });
});
