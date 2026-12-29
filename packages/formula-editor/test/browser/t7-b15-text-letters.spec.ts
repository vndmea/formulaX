import { expect, test, type Page } from '@playwright/test';
import { release } from 'node:os';
import { textLetters, textLetterVisualSamples } from '../t7-b15-text-letters.cases';

const glyphSelector = '#formula .formula-editor__svg text';

async function openFormula(page: Page, source: string): Promise<void> {
  expect(await page.evaluate((latex) => {
    const editor = window.formulaDemo.editor;
    const result = editor.loadLatex(latex);
    editor.focus();
    return result;
  }, source)).toEqual({ ok: true });
}

function paste(page: Page, source: string) {
  return page.getByRole('textbox', { name: 'Formula editor' }).evaluate((input, text) => {
    const clipboardData = new DataTransfer();
    clipboardData.setData('text/plain', text);
    input.dispatchEvent(new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true }));
  }, source);
}

function copy(page: Page) {
  return page.getByRole('textbox', { name: 'Formula editor' }).evaluate((input) => {
    const clipboardData = new DataTransfer();
    input.dispatchEvent(new ClipboardEvent('copy', { clipboardData, bubbles: true, cancelable: true }));
    return clipboardData.getData('text/plain');
  });
}

function selection(page: Page) {
  return page.evaluate(() => window.formulaDemo.editor.getSelection());
}

async function saveAndReopen(page: Page, latex: string) {
  await page.getByRole('button', { name: 'Save LaTeX' }).click();
  await expect(page.locator('#result')).toHaveText(latex);
  await page.getByRole('button', { name: 'Reopen saved formula' }).click();
  expect(await page.evaluate(() => window.formulaDemo.editor.save())).toEqual({ ok: true, latex });
}

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('textbox', { name: 'Formula editor' })).toBeAttached();
});

for (const [command, glyph] of textLetters) {
  test('T7-B15 types and pastes ' + command, async ({ page }) => {
    const spelling = '\\' + command;
    await openFormula(page, '\\text{}');
    const glyphs = page.locator(glyphSelector);
    await page.keyboard.insertText(glyph);
    await expect(glyphs).toHaveText([glyph]);
    expect(await selection(page)).toMatchObject({ offset: 1 });
    await paste(page, spelling + ' b');
    await expect(glyphs).toHaveText([glyph, glyph, 'b']);
    expect(await selection(page)).toMatchObject({ offset: 3 });
    await paste(page, glyph);
    await expect(glyphs).toHaveText([glyph, glyph, 'b', glyph]);
    await saveAndReopen(page, '\\text{' + spelling + spelling + ' b' + spelling + '}');
    await expect(glyphs).toHaveText([glyph, glyph, 'b', glyph]);
  });
}

test('T7-B15 moves, deletes, copies and re-pastes independent text atoms', async ({ page }) => {
  const fragment = '\\ae\\space b';
  await openFormula(page, '\\text{a' + fragment + '}');
  const glyphs = page.locator(glyphSelector);
  const lastCharacter = await glyphs.getByText('b', { exact: true }).boundingBox();
  if (!lastCharacter) throw new Error('Missing final text atom');
  await page.mouse.click(lastCharacter.x + lastCharacter.width * 0.8, lastCharacter.y + lastCharacter.height / 2);
  expect(await selection(page)).toMatchObject({ offset: 4 });
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  expect(await selection(page)).toMatchObject({ offset: 2 });

  await page.keyboard.press('Backspace');
  await expect(glyphs).toHaveText(['a', '', 'b']);
  await page.keyboard.press('ControlOrMeta+z');
  expect(await selection(page)).toMatchObject({ offset: 2 });
  await page.keyboard.press('Delete');
  await expect(glyphs).toHaveText(['a', '\u00E6', 'b']);
  await page.keyboard.press('ControlOrMeta+z');
  await expect(glyphs).toHaveText(['a', '\u00E6', '', 'b']);
  await page.keyboard.press('ControlOrMeta+Shift+z');
  await expect(glyphs).toHaveText(['a', '\u00E6', 'b']);
  await page.keyboard.press('ControlOrMeta+z');

  await page.keyboard.press('ArrowLeft');
  for (let i = 0; i < 3; i += 1) await page.keyboard.press('Shift+ArrowRight');
  const before = await selection(page);
  expect(before).toMatchObject({ offset: 4, anchor: { offset: 1 } });
  expect(await copy(page)).toBe(fragment);
  for (const source of ['  \\aeb', '\\frac{1}{2}', 'A\u030A', '{x}']) {
    await paste(page, source);
    expect(await selection(page)).toEqual(before);
    await expect(glyphs).toHaveText(['a', '\u00E6', '', 'b']);
  }
  await page.keyboard.press('ArrowRight');
  await paste(page, fragment);
  await expect(glyphs).toHaveText(['a', '\u00E6', '', 'b', '\u00E6', '', 'b']);
  await saveAndReopen(page, '\\text{a' + fragment + fragment + '}');
});

test('T7-B15 retains text shortcuts and math copyright scripts', async ({ page }) => {
  await openFormula(page, '\\text{}');
  await page.keyboard.type('#$%&_');
  await page.keyboard.press('Tab');
  await saveAndReopen(page, '\\text{\\#\\$\\%\\&\\_}');
  await openFormula(page, '\\copyright_i^2');
  const glyphs = page.locator(glyphSelector);
  expect((await glyphs.allTextContents()).sort()).toEqual(['\u00A9', 'i', '2'].sort());
  await expect(glyphs.filter({ hasText: '\u00A9' })).toHaveAttribute('font-style', 'normal');
  await saveAndReopen(page, '\\copyright_{i}^{2}');
});

test('T7-B15 captures 56 px text and measures real space advance', async ({ page, browser }, testInfo) => {
  const fontSize = 56;
  await page.evaluate(async ({ samples, fontSize }) => {
    await document.fonts.ready;
    const sheet = document.createElement('section');
    sheet.id = 'b15-glyphs';
    sheet.style.cssText = 'width:max-content;background:white;color:black;padding:16px;display:grid;grid-auto-flow:column;grid-template-rows:repeat(10,auto);column-gap:24px';
    document.querySelector('main')!.prepend(sheet);
    for (const sample of samples) {
      const row = document.createElement('div');
      row.style.cssText = 'display:grid;grid-template-columns:160px auto;align-items:center;padding:4px';
      const heading = document.createElement('code');
      heading.textContent = sample.label;
      row.appendChild(heading);
      sheet.appendChild(row);
      window.formulaDemo.renderReadonly(sample.latex, row, fontSize);
    }
    const advances = document.createElement('section');
    advances.id = 'b15-advances';
    sheet.after(advances);
    for (const font of ['text', 'textbf', 'textit', 'textsf', 'texttt']) {
      for (const body of ['AB', 'A B', 'A\\space B']) {
        const row = document.createElement('div');
        advances.appendChild(row);
        window.formulaDemo.renderReadonly('\\' + font + '{' + body + '}', row, fontSize);
      }
    }
  }, { samples: textLetterVisualSamples, fontSize });

  const sheet = page.locator('#b15-glyphs');
  const rendered = sheet.locator('.formula-readonly__svg');
  await expect(rendered).toHaveCount(textLetterVisualSamples.length);
  for (const [index, sample] of textLetterVisualSamples.entries()) {
    const measured = await rendered.nth(index).locator('text').evaluateAll((nodes) =>
      nodes.map((node) => ({
        glyph: node.textContent,
        width: (node as SVGTextElement).getBBox().width,
        height: (node as SVGTextElement).getBBox().height,
      })));
    expect(measured.map(({ glyph }) => glyph).sort()).toEqual([...sample.glyphs].sort());
    for (const { glyph, width, height } of measured) {
      if (glyph !== ' ') {
        expect(width).toBeGreaterThan(0);
        expect(height).toBeGreaterThan(0);
      }
    }
  }
  await expect(rendered.nth(13).locator('text').last()).toHaveAttribute('font-weight', '700');
  await expect(rendered.nth(14).locator('text').last()).toHaveAttribute('font-style', 'italic');
  await expect(rendered.nth(15).locator('text').last()).toHaveAttribute('font-family', 'Arial, Helvetica, sans-serif');
  await expect(rendered.nth(16).locator('text').last()).toHaveAttribute('font-family', 'Consolas, Menlo, monospace');

  const advances = await page.locator('#b15-advances .formula-readonly__svg').evaluateAll((rows) =>
    rows.map((row) => {
      function x(char: string) {
        const text = Array.from(row.querySelectorAll('text')).find((node) => node.textContent === char)!;
        const svg = text.ownerSVGElement!;
        const transform = svg.getScreenCTM()!.inverse().multiply(text.getScreenCTM()!);
        return new DOMPoint(Number(text.getAttribute('x')), 0).matrixTransform(transform).x;
      }
      return x('B') - x('A');
    }),
  );
  for (let index = 0; index < advances.length; index += 3) {
    expect(advances[index + 1] - advances[index]).toBeGreaterThan(0);
    expect(advances[index + 2]).toBeCloseTo(advances[index + 1], 2);
  }
  const screenshot = testInfo.outputPath('t7-b15-readonly.png');
  await sheet.screenshot({ path: screenshot });
  await testInfo.attach('T7-B15 readonly glyphs', { path: screenshot, contentType: 'image/png' });
  await testInfo.attach('T7-B15 real browser space advances', {
    contentType: 'application/json',
    body: JSON.stringify({
      os: release(), chromium: browser.version(), fontSize,
      fonts: ['text', 'textbf', 'textit', 'textsf', 'texttt'], advances,
    }),
  });
});
