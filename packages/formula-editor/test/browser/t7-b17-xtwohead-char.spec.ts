import { expect, test, type Locator, type Page } from '@playwright/test';
import { writeFile } from 'node:fs/promises';
import { release } from 'node:os';
import { visualSamples } from '../t7-b17-xtwohead-char.cases';

const glyphSelector = '#formula .formula-editor__svg text';
const formulaSelector = '#formula .formula-editor__svg';
const arrows = ['xtwoheadleftarrow', 'xtwoheadrightarrow'] as const;

function input(page: Page) {
  return page.getByRole('textbox', { name: 'Formula editor' });
}

async function openFormula(page: Page, source: string): Promise<void> {
  expect(await page.evaluate((latex) => {
    const editor = window.formulaDemo.editor;
    const result = editor.loadLatex(latex);
    editor.focus();
    return result;
  }, source)).toEqual({ ok: true });
}

function paste(page: Page, source: string) {
  return input(page).evaluate((element, text) => {
    const clipboardData = new DataTransfer();
    clipboardData.setData('text/plain', text);
    element.dispatchEvent(new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true }));
  }, source);
}

function copy(page: Page) {
  return input(page).evaluate((element) => {
    const clipboardData = new DataTransfer();
    element.dispatchEvent(new ClipboardEvent('copy', { clipboardData, bubbles: true, cancelable: true }));
    return clipboardData.getData('text/plain');
  });
}

function selection(page: Page) {
  return page.evaluate(() => window.formulaDemo.editor.getSelection());
}

function save(page: Page) {
  return page.evaluate(() => window.formulaDemo.editor.save());
}

async function saveAndReopen(page: Page, latex: string) {
  await page.getByRole('button', { name: 'Save LaTeX' }).click();
  await expect(page.locator('#result')).toHaveText(latex);
  await page.getByRole('button', { name: 'Reopen saved formula' }).click();
  expect(await save(page)).toEqual({ ok: true, latex });
}

async function clickRight(page: Page, target: Locator) {
  const bounds = await target.boundingBox();
  if (!bounds) throw new Error('Missing SVG target');
  await page.mouse.click(bounds.x + bounds.width * 0.8, bounds.y + bounds.height / 2);
}

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await expect(input(page)).toBeAttached();
});

for (const command of arrows) {
  const word = '\\' + command;

  test('T7-B17 edits both labels, copies and reopens ' + command, async ({ page }) => {
    await openFormula(page, 'z');
    await page.keyboard.press('ControlOrMeta+a');
    await paste(page, 'p' + word + '[b]{xy}q');
    const parent = await selection(page);
    const arrow = page.locator(formulaSelector + ' [data-fx-box="stretchyArrow"]');
    const rows = arrow.locator(':scope > [data-fx-box="row"]');
    const above = await rows.nth(0).getAttribute('data-fx-row-id');
    const below = await rows.nth(1).getAttribute('data-fx-row-id');
    expect(above).toBeTruthy();
    expect(below).toBeTruthy();
    await clickRight(page, rows.nth(0).getByText('y', { exact: true }));
    expect(await selection(page)).toMatchObject({ rowId: above, offset: 2 });
    await page.keyboard.press('ArrowDown');
    expect(await selection(page)).toMatchObject({ rowId: below, offset: 1 });
    await page.keyboard.press('ArrowUp');
    expect(await selection(page)).toMatchObject({ rowId: above, offset: 1 });
    await page.keyboard.press('Shift+ArrowRight');
    expect(await copy(page)).toBe('y');
    await paste(page, 'k');
    await page.keyboard.press('ArrowRight');
    expect(await selection(page)).toMatchObject({ rowId: below, offset: 0 });
    await page.keyboard.press('ArrowLeft');
    expect(await selection(page)).toMatchObject({ rowId: above, offset: 2 });
    await page.keyboard.press('Tab');
    expect(await selection(page)).toMatchObject({ rowId: below, offset: 0 });
    await page.keyboard.press('Shift+Tab');
    expect(await selection(page)).toMatchObject({ rowId: above, offset: 0 });
    await page.keyboard.press('Shift+Tab');
    expect(await selection(page)).toMatchObject({ rowId: parent!.rowId, offset: 1 });
    await page.keyboard.press('Shift+ArrowRight');
    expect(await copy(page)).toBe(word + '[b]{xk}');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Backspace');
    await expect(arrow).toHaveCount(1);
    expect(await copy(page)).toBe(word + '[b]{xk}');
    await page.keyboard.press('Backspace');
    await expect(arrow).toHaveCount(0);
    expect(await save(page)).toEqual({ ok: true, latex: 'pq' });
    await page.keyboard.press('ControlOrMeta+z');
    await expect(arrow).toHaveCount(1);
    await page.keyboard.press('ControlOrMeta+Shift+z');
    await expect(arrow).toHaveCount(0);
    await page.keyboard.press('ControlOrMeta+z');
    await clickRight(page, rows.nth(1).getByText('b', { exact: true }));
    await page.keyboard.press('Tab');
    expect(await selection(page)).toMatchObject({ rowId: parent!.rowId, offset: 2 });
    await saveAndReopen(page, 'p' + word + '[b]{xk}q');
  });

  test('T7-B17 uses distinct required and optional placeholders for ' + command, async ({ page }) => {
    await openFormula(page, word + '[]{}');
    const arrow = page.locator(formulaSelector + ' [data-fx-box="stretchyArrow"]');
    const slots = arrow.locator(':scope > [data-fx-box="row"]');
    const above = await slots.nth(0).getAttribute('data-fx-row-id');
    const below = await slots.nth(1).getAttribute('data-fx-row-id');
    expect(await save(page)).toEqual({ ok: false, reason: 'incomplete', target: { rowId: above, offset: 0 } });
    expect(await selection(page)).toMatchObject({ rowId: above, offset: 0 });
    await page.keyboard.type('a');
    expect(await save(page)).toEqual({ ok: true, latex: word + '[]{a}' });
    const placeholder = slots.nth(1).locator('[data-fx-box="placeholder"] rect');
    await clickRight(page, placeholder);
    expect(await selection(page)).toMatchObject({ rowId: below, offset: 0 });
    await page.keyboard.type('b');
    await page.keyboard.press('ControlOrMeta+z');
    await saveAndReopen(page, word + '[]{a}');

    await openFormula(page, word + '{a}');
    await expect(slots).toHaveCount(1);
    await clickRight(page, slots.first().getByText('a', { exact: true }));
    const onlySlot = await slots.first().getAttribute('data-fx-row-id');
    await page.keyboard.press('ArrowDown');
    expect(await selection(page)).toMatchObject({ rowId: onlySlot, offset: 1 });
    await page.keyboard.press('Tab');
    expect((await selection(page))?.rowId).not.toBe(onlySlot);
  });
}

test('T7-B17 pastes and deletes a supplementary scalar as one mathematical atom', async ({ page }) => {
  await openFormula(page, 'z');
  await page.keyboard.press('ControlOrMeta+a');
  await paste(page, '\\char"1f600\\char"41 7^2');
  const glyphs = page.locator(glyphSelector);
  const emoji = '\u{1F600}'; // U+1F600
  await expect(glyphs).toHaveText([emoji, 'A', '7', '2']);
  const canonical = '\\char128512\\char65 7^{2}';
  await saveAndReopen(page, canonical);
  for (let index = 0; index < 3; index += 1) await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('Shift+ArrowRight');
  expect(await copy(page)).toBe('\\char128512');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Backspace');
  await expect(glyphs).toHaveText(['A', '7', '2']);
  await page.keyboard.press('ControlOrMeta+z');
  await expect(glyphs).toHaveText([emoji, 'A', '7', '2']);
  await page.keyboard.press('ControlOrMeta+Shift+z');
  await expect(glyphs).toHaveText(['A', '7', '2']);
});

test('T7-B17 preserves explicit text space and copies the numeric source', async ({ page }) => {
  await openFormula(page, '\\textit{}');
  await paste(page, '\\char"41 7\\space\\char"1F600');
  const glyphs = page.locator(glyphSelector);
  await expect(glyphs.first()).toHaveAttribute('font-style', 'italic');
  const canonical = '\\textit{\\char65 7\\space\\char128512}';
  expect(await save(page)).toEqual({ ok: true, latex: canonical });
  await page.keyboard.press('Shift+ArrowLeft');
  expect(await copy(page)).toBe('\\char128512');
  await page.keyboard.press('Backspace');
  await expect(glyphs).toHaveCount(3);
  await page.keyboard.press('ControlOrMeta+z');
  await saveAndReopen(page, canonical);
});

test('T7-B17 rejects failed math and text pastes without changing history', async ({ page }) => {
  const missingLabel = ' a\\xtwoheadleftarrow[b]';
  for (const [source, invalid, position] of [
    ['x', " a\\char'1018", 12],
    ['x', missingLabel, missingLabel.length + 1],
    ['\\text{x}', ' a\\char"00AD', 9],
    ['\\colorbox{red}{x}', ' a\\char65', 3],
    ['\\fcolorbox{red}{blue}{x}', ' a\\xtwoheadrightarrow{x}', 3],
  ] as const) {
    await openFormula(page, source);
    if (source.startsWith('\\')) {
      await clickRight(page, page.locator(glyphSelector).getByText('x', { exact: true }));
    }
    await page.keyboard.type('z');
    await page.keyboard.press('Shift+ArrowLeft');
    const before = await selection(page);
    await paste(page, invalid);
    expect(await selection(page)).toEqual(before);
    await expect(page.locator('#formula')).toContainText('Cannot paste formula at character ' + position + '.');
    expect(await copy(page)).toBe('z');
    await page.keyboard.press('ControlOrMeta+z');
    expect(await save(page)).toEqual({ ok: true, latex: source });
    await page.keyboard.press('ControlOrMeta+Shift+z');
    expect(await save(page)).toEqual({ ok: true, latex: source.replace(/x(?=\}?$)/, 'xz') });
  }
});

test('T7-B17 renders numeric punctuation as text without mutating SVG structure', async ({ page }) => {
  await openFormula(page, '\\char60\\char38\\char62\\char92\\char123\\char95\\char125');
  const svg = page.locator(formulaSelector);
  await expect(svg.locator('text')).toHaveText(['<', '&', '>', '\\', '{', '_', '}']);
  await expect(svg.locator('[data-fx-box="symbol"]')).toHaveCount(7);
  await expect(svg.locator('text *')).toHaveCount(0);
  await expect(svg.locator('foreignObject, script')).toHaveCount(0);
  expect(await save(page)).toEqual({ ok: true, latex: '\\char60\\char38\\char62\\char92\\char123\\char95\\char125' });
});

test('T7-B17 captures 56 px reference glyphs and identifies fallback fonts', async ({ page, browser }, testInfo) => {
  await page.evaluate(async (samples) => {
    await document.fonts.ready;
    const sheet = document.createElement('section');
    sheet.id = 'b17-glyphs';
    sheet.style.cssText = 'width:max-content;background:white;color:black;padding:16px;display:grid;grid-auto-flow:column;grid-template-rows:repeat(11,auto);column-gap:24px';
    document.querySelector('main')!.prepend(sheet);
    for (const [index, [label, source]] of samples.entries()) {
      const row = document.createElement('div');
      row.dataset.b17Sample = String(index);
      row.style.cssText = 'display:grid;grid-template-columns:150px 310px;align-items:center;padding:4px';
      const heading = document.createElement('code');
      heading.textContent = label;
      row.appendChild(heading);
      sheet.appendChild(row);
      window.formulaDemo.renderReadonly(source, row, 56);
    }
    await document.fonts.ready;
  }, visualSamples);

  const sheet = page.locator('#b17-glyphs');
  const rows = sheet.locator('.formula-readonly__svg');
  await expect(rows).toHaveCount(visualSamples.length);
  for (const index of [6, 7]) {
    const placeholder = rows.nth(index).locator('[data-fx-box="placeholder"] rect');
    await expect(placeholder).toHaveAttribute('y', '0.5');
  }
  const coloredArrow = rows.nth(10).locator('[data-fx-role="stretchy-arrow"]');
  await expect(coloredArrow).toHaveAttribute('stroke', 'red');
  await expect(coloredArrow).toHaveCSS('stroke', 'rgb(255, 0, 0)');
  await expect(rows.nth(14).locator('text').first()).toHaveAttribute('font-style', 'italic');
  await expect(rows.nth(15).locator('text').first()).toHaveAttribute('font-weight', '700');
  await expect(rows.nth(16).locator('text').first()).toHaveAttribute('font-family', /Consolas/);
  await expect(rows.nth(20).locator('text')).toHaveText(['<', '&', '>']);

  const protocol = await page.context().newCDPSession(page);
  await protocol.send('DOM.enable');
  await protocol.send('CSS.enable');
  const { root } = await protocol.send('DOM.getDocument');
  const fallback = [];
  for (const index of [17, 18, 19]) {
    const selector = '[data-b17-sample="' + index + '"] text';
    const { nodeId } = await protocol.send('DOM.querySelector', { nodeId: root.nodeId, selector });
    const { fonts } = await protocol.send('CSS.getPlatformFontsForNode', { nodeId });
    const glyph = page.locator(selector);
    const bounds = await glyph.boundingBox();
    expect(bounds?.width).toBeGreaterThan(0);
    expect(fonts.some((font) => font.glyphCount > 0)).toBe(true);
    fallback.push({ label: visualSamples[index][0], value: await glyph.textContent(), fonts, bounds });
  }
  await protocol.detach();
  const png = testInfo.outputPath('t7-b17-readonly.png');
  await sheet.screenshot({ path: png });
  await testInfo.attach('t7-b17-readonly', { path: png, contentType: 'image/png' });
  const fontReport = testInfo.outputPath('font-fallback.json');
  await writeFile(fontReport, JSON.stringify({ browser: browser.version(), os: release(), fallback }, null, 2));
  await testInfo.attach('font-fallback', { path: fontReport, contentType: 'application/json' });
});
