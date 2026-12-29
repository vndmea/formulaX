import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { spacingVisualSamples } from '../t7-b20-spacing.cases';

const latex = String.raw;
const svg = '#formula .formula-editor__svg';
const controlSpace = '\\ ';

function input(page: Page) {
  return page.getByRole('textbox', { name: 'Formula editor' });
}

function selection(page: Page) {
  return page.evaluate(() => window.formulaDemo.editor.getSelection());
}

function save(page: Page) {
  return page.evaluate(() => window.formulaDemo.editor.save());
}

async function load(page: Page, source: string) {
  expect(await page.evaluate((value) => {
    const editor = window.formulaDemo.editor;
    editor.focus();
    return editor.loadLatex(value);
  }, source)).toEqual({ ok: true });
}

function clipboard(page: Page, paste?: string) {
  return input(page).evaluate((element, value) => {
    const clipboardData = new DataTransfer();
    if (value !== undefined) clipboardData.setData('text/plain', value);
    element.dispatchEvent(new ClipboardEvent(value === undefined ? 'copy' : 'paste', {
      clipboardData, bubbles: true, cancelable: true,
    }));
    return clipboardData.getData('text/plain');
  }, paste);
}

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await expect(input(page)).toBeAttached();
});

for (const [label, source] of spacingVisualSamples.slice(0, 11)) {
  test('T7-B20 copies, deletes, undoes and reopens ' + label, async ({ page }) => {
    await load(page, source);
    await page.keyboard.press('End');
    await page.keyboard.press('ArrowLeft');
    expect(await selection(page)).toMatchObject({ offset: 2 });
    await page.keyboard.press('Shift+ArrowLeft');
    const selected = await clipboard(page);
    expect(selected).toBe(label === 'control space' ? controlSpace : source.slice(1, -1).trimEnd());
    const highlight = page.locator(svg + ' [data-fx-role="selection"]');
    expect(Number(await highlight.getAttribute('width'))).toBeGreaterThan(0);
    expect(Number(await highlight.getAttribute('height'))).toBeGreaterThan(0);
    await page.keyboard.press('Backspace');
    expect(await save(page)).toEqual({ ok: true, latex: 'ab' });
    await page.keyboard.press('ControlOrMeta+z');
    expect(await save(page)).toEqual({ ok: true, latex: source });
    await page.keyboard.press('ControlOrMeta+Shift+z');
    expect(await save(page)).toEqual({ ok: true, latex: 'ab' });
    await clipboard(page, selected);
    expect(await save(page)).toEqual({ ok: true, latex: source });
    await page.getByRole('button', { name: 'Save LaTeX' }).click();
    await page.getByRole('button', { name: 'Reopen saved formula' }).click();
    expect(await save(page)).toEqual({ ok: true, latex: source });
  });
}

test('T7-B20 picks the visible glyph even after spacing crosses the row origin', async ({ page }) => {
  await load(page, latex`a\kern{-2em}b`);
  const b = await page.locator(svg).getByText('b', { exact: true }).boundingBox();
  const a = await page.locator(svg).getByText('a', { exact: true }).boundingBox();
  if (!a || !b) throw new Error('Missing glyphs');
  expect(a.x).toBeGreaterThan(b.x);
  await page.mouse.click(b.x + b.width * 0.8, b.y + b.height / 2);
  expect(await selection(page)).toMatchObject({ offset: 3 });
  await page.keyboard.press('ArrowLeft');
  expect(await selection(page)).toMatchObject({ offset: 2 });
  await page.keyboard.press('ArrowLeft');
  expect(await selection(page)).toMatchObject({ offset: 1 });
});

test('T7-B20 selects a zero advance and preserves the control space at a text boundary', async ({ page }) => {
  await load(page, latex`\kern{0em}`);
  await page.keyboard.press('End');
  await page.keyboard.press('Shift+ArrowLeft');
  await expect(page.locator(svg + ' [data-fx-role=selection]')).toHaveAttribute('width', '1');
  expect(await clipboard(page)).toBe(latex`\kern{0em}`);

  await load(page, latex`\text{a` + controlSpace + '}');
  const a = await page.locator(svg).getByText('a', { exact: true }).boundingBox();
  if (!a) throw new Error('Missing text glyph');
  await page.mouse.click(a.x + a.width * 0.75, a.y + a.height / 2);
  await page.keyboard.press('Shift+ArrowRight');
  expect(await clipboard(page)).toBe(controlSpace);
  await page.keyboard.press('Backspace');
  await clipboard(page, controlSpace);
  expect(await save(page)).toEqual({ ok: true, latex: latex`\text{a` + controlSpace + '}' });
});

test('T7-B20 keeps an unbreakable span together at narrow widths', async ({ page }) => {
  await page.locator('#formula').evaluate((node) => { node.style.width = '70px'; });
  await load(page, latex`a\nobreakspace b\nobreakspace c\\d`);
  const top = async (glyph: string) => {
    const box = await page.locator(svg).getByText(glyph, { exact: true }).boundingBox();
    if (!box) throw new Error('Missing glyph ' + glyph);
    return box.y;
  };
  expect(await top('a')).toBeCloseTo(await top('c'));
  expect(await top('d')).toBeGreaterThan(await top('c'));
});

test('T7-B20 rejects invalid scales without changing formula, selection or undo', async ({ page }) => {
  await load(page, 'ab');
  await page.keyboard.press('End');
  await clipboard(page, latex`\kern{2pt}`);
  await page.keyboard.press('Shift+ArrowLeft');
  const before = await selection(page);
  await clipboard(page, latex`\hspace{1024.01em}`);
  expect(await selection(page)).toEqual(before);
  expect(await save(page)).toEqual({ ok: true, latex: latex`ab\kern{2pt}` });
  await page.keyboard.press('ControlOrMeta+z');
  expect(await save(page)).toEqual({ ok: true, latex: 'ab' });
});

test('T7-B20 renders a 56 px comparison sheet', async ({ page }) => {
  await page.evaluate((samples) => {
    const sheet = document.createElement('main');
    sheet.id = 'b20-visual';
    sheet.style.cssText = 'display:grid;grid-auto-flow:column;grid-template-rows:repeat(12,auto);width:max-content;gap:6px 20px;background:white;color:#171717;padding:16px';
    for (const [label, source, , width] of samples) {
      const row = document.createElement('div');
      row.dataset.sample = label;
      row.style.cssText = 'display:grid;grid-template-columns:180px 340px;align-items:center;min-height:84px';
      const name = document.createElement('code');
      name.textContent = label;
      const target = document.createElement('div');
      window.formulaDemo.renderReadonly(source, target, 56);
      if (width !== undefined) {
        const sample = target.querySelector('svg');
        if (sample) target.style.maxWidth = width + 'px';
      }
      row.append(name, target);
      sheet.appendChild(row);
    }
    document.body.replaceChildren(sheet);
  }, spacingVisualSamples);
  const sheet = page.locator('#b20-visual');
  await expect(sheet.locator('svg')).toHaveCount(spacingVisualSamples.length);
  await expect(sheet.locator('[data-sample="control space"] svg text').first()).toHaveAttribute('font-size', '56');
  const evidence = process.env.FX20_EVIDENCE;
  if (evidence) {
    const rows = await sheet.locator('[data-sample]').evaluateAll((nodes) =>
      nodes.map((node) => ({ name: node.getAttribute('data-sample'), width: Number(node.querySelector('svg')!.getAttribute('width')) })));
    writeFileSync(join(evidence, 'readonly-widths.json'), JSON.stringify(rows, null, 2) + '\n');
    writeFileSync(join(evidence, 'visual-samples.json'), JSON.stringify(spacingVisualSamples, null, 2) + '\n');
    await sheet.screenshot({ path: join(evidence, 't7-b20-readonly.png') });
  }
});
