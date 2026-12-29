import { expect, test, type Page } from '@playwright/test';
import { release } from 'node:os';
import { mathCommands, textGlyphs, visualSamples } from '../t7-b16-colon-dots.cases';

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

for (const [command, glyph] of mathCommands) {
  test('T7-B16 imports and pastes math ' + command, async ({ page }) => {
    const source = (command === 'rq' ? 'x' : '') + '\\' + command;
    const glyphs = page.locator(glyphSelector);
    const expected = command === 'rq' ? ['x', glyph] : [glyph];
    await openFormula(page, source);
    await expect(glyphs).toHaveText(expected);
    await saveAndReopen(page, source);
    await openFormula(page, 'z');
    await page.keyboard.press('ControlOrMeta+a');
    await paste(page, source);
    await expect(glyphs).toHaveText(expected);
    await saveAndReopen(page, source);
  });
}

for (const [command, glyph] of textGlyphs) {
  test('T7-B16 types and pastes the text glyph for ' + command, async ({ page }) => {
    await openFormula(page, '\\text{}');
    await page.keyboard.insertText(glyph);
    await paste(page, glyph);
    await paste(page, '\\' + command);
    await expect(page.locator(glyphSelector)).toHaveText([glyph, glyph, glyph]);
    await saveAndReopen(page, '\\text{' + ('\\' + command).repeat(3) + '}');
  });
}

test('T7-B16 updates the ellipsis when its following atom is edited', async ({ page }) => {
  const source = String.raw`a\dots`;
  await openFormula(page, source);
  const glyphs = page.locator(glyphSelector);
  await expect(glyphs).toHaveText(['a', '\u2026']);
  await page.keyboard.press('End');
  await page.keyboard.type('+b');
  await expect(glyphs).toHaveText(['a', '\u22EF', '+', 'b']);
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('Backspace');
  await expect(glyphs).toHaveText(['a', '\u2026', 'b']);
  await page.keyboard.press('ControlOrMeta+z');
  await expect(glyphs).toHaveText(['a', '\u22EF', '+', 'b']);
  await page.keyboard.press('ControlOrMeta+Shift+z');
  await expect(glyphs).toHaveText(['a', '\u2026', 'b']);
  await saveAndReopen(page, source + ' b');
});

test('T7-B16 types and pastes literal colons', async ({ page }) => {
  await openFormula(page, 'a');
  await page.keyboard.press('End');
  await page.keyboard.type(':b');
  await paste(page, ':c');
  await expect(page.locator(glyphSelector)).toHaveText(['a', ':', 'b', ':', 'c']);
  await saveAndReopen(page, 'a:b:c');
});

test('T7-B16 moves and deletes a composite relationship as one atom', async ({ page }) => {
  const source = String.raw`a\approxcoloncolon b`;
  const glyphs = page.locator(glyphSelector);
  await openFormula(page, source);
  await page.keyboard.press('End');
  await page.keyboard.press('ArrowLeft');
  expect(await selection(page)).toMatchObject({ offset: 2 });
  await page.keyboard.press('Backspace');
  await expect(glyphs).toHaveText(['a', 'b']);
  await page.keyboard.press('ControlOrMeta+z');
  expect(await selection(page)).toMatchObject({ offset: 2 });
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('Delete');
  await expect(glyphs).toHaveText(['a', 'b']);
  await page.keyboard.press('ControlOrMeta+z');
  await page.keyboard.press('Shift+ArrowRight');
  const fragment = await copy(page);
  expect(fragment).toBe(String.raw`\approxcoloncolon`);
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  const caret = await selection(page);
  expect(caret).toMatchObject({ offset: 3 });
  expect(caret?.anchor).toBeUndefined();
  await paste(page, fragment);
  await saveAndReopen(page, source + fragment);
});

test('T7-B16 preserves the prime scripts and rejects a conflicting paste atomically', async ({ page }) => {
  const canonical = String.raw`x_{i}\rq\rq`;
  for (const source of [String.raw`x_i\rq\rq`, String.raw`x\rq\rq_i`]) {
    await openFormula(page, source);
    await expect(page.locator(glyphSelector)).toHaveText(['x', 'i', '\u2032', '\u2032']);
    await saveAndReopen(page, canonical);
  }
  await openFormula(page, 'z');
  await page.keyboard.press('ControlOrMeta+a');
  await paste(page, canonical);
  await page.keyboard.press('ControlOrMeta+a');
  const before = await selection(page);
  expect(await copy(page)).toBe(canonical);
  await paste(page, String.raw`x\rq_i\rq`);
  expect(await selection(page)).toEqual(before);
  await expect(page.locator('#formula')).toContainText('Cannot paste formula at character 7.');
  expect(await copy(page)).toBe(canonical);
  await page.keyboard.press('ControlOrMeta+z');
  await expect(page.locator(glyphSelector)).toHaveText(['z']);
  await page.keyboard.press('ControlOrMeta+Shift+z');
  await saveAndReopen(page, canonical);
});

test('T7-B16 edits the right slots on relations, dots, mod and primes', async ({ page }) => {
  const source = String.raw`a\simcolon_i^2\dots_j\bmod_k^3 x\rq`;
  const canonical = String.raw`a\simcolon_{i}^{2}\dots_{j}\bmod_{k}^{3}x\rq`;
  await openFormula(page, source);
  await expect(page.locator(glyphSelector)).toHaveText(['a', '\u223C:', 'i', '2', '\u2026', 'j', 'mod', 'k', '3', 'x', '\u2032']);
  for (const [value, input] of [['i', '1'], ['j', '2'], ['k', '3'], ['\u2032', '4']]) {
    const glyph = page.locator(glyphSelector).getByText(value, { exact: true });
    const bounds = await glyph.boundingBox();
    if (!bounds) throw new Error('Missing script glyph: ' + value);
    await page.mouse.click(bounds.x + bounds.width * 0.8, bounds.y + bounds.height / 2);
    expect(await selection(page)).toMatchObject({ offset: 1 });
    await page.keyboard.type(input);
  }
  await saveAndReopen(page, canonical
    .replace('{i}', '{i1}').replace('{j}', '{j2}').replace('{k}', '{k3}') + '^{4}');
});

test('T7-B16 keeps explicit text spaces, straight quotes and color box isolation', async ({ page }) => {
  await openFormula(page, '\\text{}');
  await paste(page, String.raw`\space\lq\space abc\rq\space`);
  const fragment = await page.evaluate(() => window.formulaDemo.editor.save());
  expect(fragment).toEqual({ ok: true, latex: String.raw`\text{\space\lq\space abc\rq\space}` });
  const before = await selection(page);
  await paste(page, '\\ratio');
  expect(await selection(page)).toEqual(before);
  await saveAndReopen(page, String.raw`\text{\space\lq\space abc\rq\space}`);
  for (const prefix of ['\\colorbox{red}{', '\\fcolorbox{red}{blue}{']) {
    await openFormula(page, prefix + '}');
    await page.keyboard.insertText("'\"");
    const atQuotes = await selection(page);
    for (const source of ['\\lq', '\u2018', '\x60']) {
      await paste(page, source);
      expect(await selection(page)).toEqual(atQuotes);
    }
    await page.keyboard.insertText('\u2019');
    expect(await selection(page)).toEqual(atQuotes);
    await saveAndReopen(page, prefix + "'\"}");
  }
});

test('T7-B16 captures 56 px glyphs and checks composite geometry', async ({ page, browser }, testInfo) => {
  const fontSize = 56;
  await page.evaluate(async ({ samples, fontSize }) => {
    await document.fonts.ready;
    const sheet = document.createElement('section');
    sheet.id = 'b16-glyphs';
    sheet.style.cssText = 'width:max-content;background:white;color:black;padding:16px;display:grid;grid-auto-flow:column;grid-template-rows:repeat(11,auto);column-gap:24px';
    document.querySelector('main')!.prepend(sheet);
    for (const [label, source] of samples) {
      const row = document.createElement('div');
      row.style.cssText = 'display:grid;grid-template-columns:165px 285px;align-items:center;padding:4px';
      const heading = document.createElement('code');
      heading.textContent = label;
      row.appendChild(heading);
      sheet.appendChild(row);
      window.formulaDemo.renderReadonly(source, row, fontSize);
    }
  }, { samples: visualSamples, fontSize });

  const sheet = page.locator('#b16-glyphs');
  const rows = sheet.locator('.formula-readonly__svg');
  await expect(rows).toHaveCount(visualSamples.length);
  await expect(rows.nth(9).locator('text')).toHaveText(['a', '\u22EF', '+', 'b']);
  await expect(rows.nth(18).locator('text').first()).toHaveText('\u2018');
  await expect(rows.nth(19).locator('text').first()).toHaveAttribute('font-style', 'italic');
  await expect(rows.nth(20).locator('text').first()).toHaveAttribute('font-weight', '700');
  const parts = await rows.nth(5).locator('tspan').evaluateAll((nodes) =>
    nodes.map((node) => ({
      value: node.textContent, x: Number(node.getAttribute('x')), y: Number(node.getAttribute('y')),
    })));
  expect(parts.map(({ value }) => value)).toEqual(['\u2248', ':', ':']);
  expect(parts[1].x).toBeGreaterThan(parts[0].x);
  expect(parts[2].x).toBeGreaterThan(parts[1].x);
  expect(parts[0].y - parts[1].y).toBeCloseTo(0.0347 * fontSize, 4);
  expect(parts[1].y).toBe(parts[2].y);
  const png = testInfo.outputPath('t7-b16-readonly.png');
  await sheet.screenshot({ path: png });
  await testInfo.attach('t7-b16-readonly', { path: png, contentType: 'image/png' });
  await testInfo.attach('browser-and-os', { body: browser.version() + ' / ' + release(), contentType: 'text/plain' });
});
