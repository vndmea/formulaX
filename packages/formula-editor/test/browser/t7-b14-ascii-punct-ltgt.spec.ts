import { expect, test, type Page } from '@playwright/test';
import { release } from 'node:os';
import { t7b14Atoms, t7b14VisualSamples } from '../t7-b14-ascii-punct-ltgt.cases';

async function loadFormula(page: Page, source: string) {
  expect(await page.evaluate((latex) => {
    const editor = window.formulaDemo.editor;
    const result = editor.loadLatex(latex);
    editor.focus();
    return result;
  }, source)).toEqual({ ok: true });
}

function pasteText(page: Page, text: string) {
  return page.getByRole('textbox', { name: 'Formula editor' }).evaluate((input, source) => {
    const clipboardData = new DataTransfer();
    clipboardData.setData('text/plain', source);
    input.dispatchEvent(new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true }));
  }, text);
}

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('textbox', { name: 'Formula editor' })).toBeAttached();
});

for (const [spelling, glyph] of t7b14Atoms) {
  test('T7-B14 edits, copies and reopens ' + spelling, async ({ page }) => {
    const glyphs = page.locator('#formula .formula-editor__svg text');
    const input = page.getByRole('textbox', { name: 'Formula editor' });
    const canonical = 'a' + spelling + (/^\\[a-z]/i.test(spelling) ? ' ' : '') + 'b';
    await loadFormula(page, 'ab');
    await page.keyboard.press('ArrowLeft');
    await pasteText(page, spelling);
    await expect(glyphs).toHaveText(['a', glyph, 'b']);
    const after = await page.evaluate(() => window.formulaDemo.editor.getSelection());
    expect(after?.offset).toBe(2);
    await page.keyboard.press('Backspace');
    await expect(glyphs).toHaveText(['a', 'b']);
    await page.keyboard.press('ControlOrMeta+z');
    await expect(glyphs).toHaveText(['a', glyph, 'b']);
    expect(await page.evaluate(() => window.formulaDemo.editor.getSelection())).toEqual(after);
    await page.keyboard.press('ArrowLeft');
    expect(await page.evaluate(() => window.formulaDemo.editor.getSelection())).toMatchObject({ offset: 1 });
    await page.keyboard.press('Shift+ArrowRight');
    const selection = await page.evaluate(() => window.formulaDemo.editor.getSelection());
    expect(selection).toMatchObject({ offset: 2, anchor: { offset: 1 } });
    const copy = await input.evaluate((element) => {
      const clipboardData = new DataTransfer();
      element.dispatchEvent(new ClipboardEvent('copy', { clipboardData, bubbles: true, cancelable: true }));
      return clipboardData.getData('text/plain');
    });
    expect(copy).toBe(spelling);
    await page.keyboard.press('Delete');
    await expect(glyphs).toHaveText(['a', 'b']);
    await page.keyboard.press('ControlOrMeta+z');
    expect(await page.evaluate(() => window.formulaDemo.editor.getSelection())).toEqual(selection);
    await page.keyboard.press('ControlOrMeta+Shift+z');
    await expect(glyphs).toHaveText(['a', 'b']);
    await page.keyboard.press('ControlOrMeta+z');
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('Delete');
    await expect(glyphs).toHaveText(['a', 'b']);
    await page.keyboard.press('ControlOrMeta+z');
    await expect(glyphs).toHaveText(['a', glyph, 'b']);

    await page.getByRole('button', { name: 'Save LaTeX' }).click();
    await expect(page.locator('#result')).toHaveText(canonical);
    await page.getByRole('button', { name: 'Reopen saved formula' }).click();
    await expect(glyphs).toHaveText(['a', glyph, 'b']);
    expect(await page.evaluate(() => window.formulaDemo.editor.save())).toEqual({ ok: true, latex: canonical });
  });
}

test('T7-B14 types factorial and opens real subscript and superscript slots', async ({ page }) => {
  await loadFormula(page, 'n');
  await page.keyboard.insertText('!');
  await page.keyboard.insertText('^');
  expect(await page.evaluate(() => window.formulaDemo.editor.save())).toMatchObject({ ok: false, reason: 'incomplete' });
  await page.keyboard.insertText('2');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.insertText('_');
  expect(await page.evaluate(() => window.formulaDemo.editor.save())).toMatchObject({ ok: false, reason: 'incomplete' });
  await page.keyboard.insertText('k');
  // The caret visits the following superscript slot before returning to the outer row.
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.insertText('x');
  expect(await page.evaluate(() => window.formulaDemo.editor.save())).toEqual({ ok: true, latex: 'n!_{k}^{2}x' });
});

test('T7-B14 types, copies and pastes literal and escaped text characters in a text slot', async ({ page }) => {
  await loadFormula(page, '\\textbf{}');
  await page.keyboard.type('#$%&_');
  const glyphs = page.locator('#formula .formula-editor__svg text');
  await expect(glyphs).toHaveText(['#', '$', '%', '&', '_']);
  expect(await glyphs.evaluateAll((nodes) => nodes.map((node) => node.getAttribute('font-weight')))).toEqual(
    ['700', '700', '700', '700', '700'],
  );
  for (let i = 0; i < 5; i += 1) await page.keyboard.press('Shift+ArrowLeft');
  const input = page.getByRole('textbox', { name: 'Formula editor' });
  const copied = await input.evaluate((element) => {
    const clipboardData = new DataTransfer();
    element.dispatchEvent(new ClipboardEvent('copy', { clipboardData, bubbles: true, cancelable: true }));
    return clipboardData.getData('text/plain');
  });
  expect(copied).toBe('\\#\\$\\%\\&\\_');
  const selection = await page.evaluate(() => window.formulaDemo.editor.getSelection());
  await pasteText(page, '\\frac{a}{b}');
  expect(await page.evaluate(() => window.formulaDemo.editor.getSelection())).toEqual(selection);
  await expect(glyphs).toHaveText(['#', '$', '%', '&', '_']);
  await pasteText(page, '#$\\%&_ ' + copied);
  await expect(glyphs).toHaveText(['#', '$', '%', '&', '_', ' ', '#', '$', '%', '&', '_']);
  await page.getByRole('button', { name: 'Save LaTeX' }).click();
  await expect(page.locator('#result')).toHaveText('\\textbf{' + copied + ' ' + copied + '}');
  await page.getByRole('button', { name: 'Reopen saved formula' }).click();
  await expect(glyphs).toHaveCount(11);
});

test('T7-B14 captures glyphs, delimiters and punctuation at 56 px', async ({ page, browser }, testInfo) => {
  const fontSize = 56;
  await page.evaluate(({ samples, fontSize }) => {
    const sheet = document.createElement('section');
    sheet.id = 'b14-glyphs';
    sheet.style.cssText = 'width:max-content;background:white;color:black;padding:16px;display:grid;grid-auto-flow:column;grid-template-rows:repeat(9,auto);column-gap:24px';
    document.querySelector('main')!.prepend(sheet);
    for (const { label, latex } of samples) {
      const row = document.createElement('div');
      row.style.cssText = 'display:grid;grid-template-columns:252px auto;align-items:center;padding:4px';
      const heading = document.createElement('code');
      heading.textContent = label;
      row.appendChild(heading);
      sheet.appendChild(row);
      window.formulaDemo.renderReadonly(latex, row, fontSize);
    }
    const control = document.createElement('div');
    control.id = 'b14-no-negative-space';
    document.querySelector('main')!.appendChild(control);
    window.formulaDemo.renderReadonly('n!b', control, fontSize);
  }, { samples: t7b14VisualSamples, fontSize });

  const sheet = page.locator('#b14-glyphs');
  const rendered = sheet.locator('.formula-readonly__svg');
  await expect(rendered).toHaveCount(t7b14VisualSamples.length);
  for (const [index, { glyphs }] of t7b14VisualSamples.entries()) {
    const actual = await rendered.nth(index).locator('text').evaluateAll((nodes) => nodes.map((node) => node.textContent));
    expect(actual.sort()).toEqual([...glyphs].sort());
  }
  const middleFences = rendered.nth(11);
  const angles = await middleFences.locator('text').evaluateAll((nodes) => nodes
    .filter((node) => node.textContent === '\u27E8' || node.textContent === '\u27E9')
    .map((node) => ({ glyph: node.textContent, x: node.getBoundingClientRect().left, size: Number(node.getAttribute('font-size')) }))
    .sort((a, b) => a.x - b.x));
  expect(angles.map((angle) => angle.glyph)).toEqual(['\u27E8', '\u27E9', '\u27E9']);
  for (const angle of angles) expect(angle.size).toBeGreaterThan(fontSize);
  const xGap = (nodes: Element[]) => {
    const dot = nodes.find((node) => node.textContent === '!');
    const right = nodes.find((node) => node.textContent === 'b');
    if (!(dot instanceof SVGTextElement) || !(right instanceof SVGTextElement)) {
      throw new Error('Missing negative-space controls');
    }
    const formulaX = (node: SVGTextElement) => {
      const rootTransform = node.ownerSVGElement!.getScreenCTM()!;
      const transform = rootTransform.inverse().multiply(node.getScreenCTM()!);
      return new DOMPoint(Number(node.getAttribute('x')), 0).matrixTransform(transform).x;
    };
    return formulaX(right) - formulaX(dot);
  };
  const withNegative = await rendered.last().locator('text').evaluateAll(xGap);
  const natural = await page.locator('#b14-no-negative-space text').evaluateAll(xGap);
  expect(natural - withNegative).toBeCloseTo(fontSize / 6, 1);
  const screenshot = testInfo.outputPath('t7-b14-readonly.png');
  await sheet.screenshot({ path: screenshot });
  await testInfo.attach('T7-B14 readonly glyphs', { path: screenshot, contentType: 'image/png' });
  const fontStacks = await rendered.locator('text').evaluateAll((nodes) =>
    [...new Set(nodes.map((node) => getComputedStyle(node).fontFamily))]);
  await testInfo.attach('T7-B14 rendering environment', {
    contentType: 'application/json',
    body: JSON.stringify({ os: release(), chromium: browser.version(), fontSize, fontStacks }),
  });
});
