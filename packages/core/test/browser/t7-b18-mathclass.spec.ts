import { expect, test } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';
import { join } from 'node:path';
import { visualSamples } from '../t7-b18-mathclass.cases';

const svg = '#formula .formula-editor__svg';

function input(page: Page) {
  return page.getByRole('textbox', { name: 'Formula editor' });
}

function selection(page: Page) {
  return page.evaluate(() => window.formulaDemo.editor.getSelection());
}

function save(page: Page) {
  return page.evaluate(() => window.formulaDemo.editor.save());
}

async function clickRight(page: Page, target: Locator) {
  const bounds = await target.boundingBox();
  if (!bounds) throw new Error('Missing glyph');
  await page.mouse.click(bounds.x + bounds.width * 0.8, bounds.y + bounds.height / 2);
}

async function clipboard(page: Page, value?: string) {
  return input(page).evaluate((element, paste) => {
    const clipboardData = new DataTransfer();
    if (paste !== undefined) clipboardData.setData('text/plain', paste);
    element.dispatchEvent(new ClipboardEvent(paste === undefined ? 'copy' : 'paste', {
      clipboardData, bubbles: true, cancelable: true,
    }));
    return clipboardData.getData('text/plain');
  }, value);
}

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await expect(input(page)).toBeAttached();
});

const cases = [
  { head: '\\mathord', tail: '', kind: 'mathClass', slotCount: 1 },
  { head: '\\mathop', tail: '\\limits_{a}^{b}', kind: 'customOperator', slotCount: 3 },
  { head: '\\operatorname*', tail: '_{a}^{b}', kind: 'customOperator', slotCount: 3 },
  { head: '\\operatornamewithlimits', tail: '\\nolimits_{a}^{b}', kind: 'customOperator', slotCount: 3 },
  { head: '\\stackrel', tail: '{a}', kind: 'overunder', slotCount: 2 },
  { head: '\\mod', tail: '', kind: 'mod', slotCount: 1 },
];

for (const { head, tail, kind, slotCount } of cases) {
  test('T7-B18 edits, copies, undoes and reopens ' + head, async ({ page }) => {
    const source = head + '{x}' + tail;
    const formula = page.locator(svg);
    const structure = formula.locator('[data-fx-box="' + kind + '"]');
    const slots = structure.locator(':scope > [data-fx-box="row"]');
    await page.evaluate(() => window.formulaDemo.editor.focus());
    await clipboard(page, source);
    await expect(slots).toHaveCount(slotCount);
    const outside = await selection(page);
    const ids = await slots.evaluateAll((rows) => rows.map((row) => row.getAttribute('data-fx-row-id')));
    await clickRight(page, slots.first().getByText('x', { exact: true }));
    expect(await selection(page)).toMatchObject({ rowId: ids[0], offset: 1 });
    if (slotCount > 1) {
      if (kind === 'overunder') {
        await page.keyboard.press('ArrowDown');
        expect(await selection(page)).toMatchObject({ rowId: ids[1], offset: 1 });
        await page.keyboard.press('ArrowUp');
      } else {
        await page.keyboard.press('ArrowUp');
        expect(await selection(page)).toMatchObject({ rowId: ids[2], offset: 1 });
        await page.keyboard.press('ArrowDown');
      }
      expect(await selection(page)).toMatchObject({ rowId: ids[0], offset: 1 });
      await page.keyboard.press('Tab');
      expect(await selection(page)).toMatchObject({ rowId: ids[1], offset: 0 });
      await page.keyboard.press('Shift+Tab');
      expect(await selection(page)).toMatchObject({ rowId: ids[0], offset: 0 });
    } else {
      await page.keyboard.press('Tab');
      expect(await selection(page)).toMatchObject({ rowId: outside!.rowId, offset: outside!.offset });
      await page.keyboard.press('Shift+Tab');
      expect(await selection(page)).toMatchObject({ rowId: ids[0], offset: 0 });
    }
    await page.keyboard.press('ArrowLeft');
    expect(await selection(page)).toMatchObject({ rowId: outside!.rowId, offset: 0 });
    await page.keyboard.press('ArrowRight');
    expect(await selection(page)).toMatchObject({ rowId: ids[0], offset: 0 });
    await page.keyboard.press('Shift+ArrowRight');
    expect(await clipboard(page)).toBe('x');
    await page.keyboard.press('Backspace');
    await expect(slots.first().locator('[data-fx-box="placeholder"]')).toHaveCount(1);
    expect(await save(page)).toEqual({ ok: false, reason: 'incomplete', target: { rowId: ids[0], offset: 0 } });
    await clipboard(page, 'z');
    const saved = head + '{z}' + tail;
    expect(await save(page)).toEqual({ ok: true, latex: saved });
    await page.keyboard.press('ControlOrMeta+z');
    expect(await save(page)).toMatchObject({ ok: false, reason: 'incomplete' });
    await page.keyboard.press('ControlOrMeta+Shift+z');
    expect(await save(page)).toEqual({ ok: true, latex: saved });
    await page.keyboard.press('ControlOrMeta+a');
    expect(await clipboard(page)).toBe(saved);
    await clipboard(page, saved);
    await page.getByRole('button', { name: 'Save LaTeX' }).click();
    await expect(page.locator('#result')).toHaveText(saved);
    await page.getByRole('button', { name: 'Reopen saved formula' }).click();
    expect(await save(page)).toEqual({ ok: true, latex: saved });
  });
}

test('T7-B18 invalid name input and paste leave the document and selection unchanged', async ({ page }) => {
  await page.evaluate(() => {
    const editor = window.formulaDemo.editor;
    editor.loadLatex('\\operatornamewithlimits{F}');
    editor.focus();
  });
  await clickRight(page, page.locator(svg).getByText('F', { exact: true }));
  const before = await selection(page);
  await page.keyboard.type('2');
  await clipboard(page, 'Bar-');
  expect(await selection(page)).toEqual(before);
  expect(await save(page)).toEqual({ ok: true, latex: '\\operatornamewithlimits{F}' });
  expect(await page.evaluate(() => window.formulaDemo.editor.canUndo())).toBe(false);
});

test('T7-B18 editor displayMode: false keeps the default limit to the right', async ({ page }) => {
  const expected = '\\operatorname*{F}_{i}';
  await page.evaluate((source) => {
    window.formulaDemo.editor.loadLatex(source);
    const editor = window.formulaDemo.mount({
      el: document.querySelector<HTMLElement>('#second')!,
      layout: { displayMode: false },
    });
    editor.loadLatex(source);
  }, expected);
  for (const [id, stacked] of [['formula', true], ['second', false]] as const) {
    const operator = page.locator('#' + id + ' [data-fx-box="customOperator"]');
    const body = await operator.getByText('F', { exact: true }).boundingBox();
    const sub = await operator.getByText('i', { exact: true }).boundingBox();
    if (!body || !sub) throw new Error('Missing limit layout');
    if (stacked) {
      expect(sub.y).toBeGreaterThan(body.y + body.height);
      expect(Math.abs(sub.x - body.x)).toBeLessThan(body.width);
    } else {
      expect(sub.x).toBeGreaterThan(body.x + body.width);
    }
  }
});

test('T7-B18 renders all 27 comparison rows in the readonly entry at 56px', async ({ page }) => {
  await page.evaluate((samples) => {
    const sheet = document.createElement('main');
    sheet.id = 'b18-visual';
    sheet.style.cssText = 'display:grid;grid-auto-flow:column;grid-template-rows:repeat(14,auto);width:max-content;gap:4px 20px;background:white;color:black;padding:16px';
    for (const [label, latex, display] of samples) {
      const row = document.createElement('div');
      row.style.cssText = 'display:grid;grid-template-columns:200px 300px;align-items:center;min-height:70px';
      const name = document.createElement('code');
      name.textContent = label;
      const target = document.createElement('div');
      window.formulaDemo.renderReadonly(latex, target, 56, display);
      row.append(name, target);
      sheet.appendChild(row);
    }
    document.body.replaceChildren(sheet);
  }, visualSamples);
  const sheet = page.locator('#b18-visual');
  await expect(sheet.locator('svg')).toHaveCount(visualSamples.length);
  await expect(sheet.locator('svg text').first()).toHaveAttribute('font-size', '56');
  if (process.env.FX18_EVIDENCE) {
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    await sheet.screenshot({ path: join(process.env.FX18_EVIDENCE, 't7-b18-readonly.png') });
  }
});
