import { expect, test } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';
import { join } from 'node:path';
import { visualSamples } from '../t7-b19-fractions.cases';

const latex = String.raw;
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
  const box = await target.boundingBox();
  if (!box) throw new Error('Missing formula glyph');
  await page.mouse.click(box.x + box.width * 0.8, box.y + box.height / 2);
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

const samples = [
  [latex`\binom{a}{b}`, latex`\binom{z}{b}`],
  [latex`\dbinom{a}{b}`, latex`\dbinom{z}{b}`],
  [latex`\tbinom{a}{b}`, latex`\tbinom{z}{b}`],
  [latex`\cfrac[r]{a}{b}`, latex`\cfrac[r]{z}{b}`],
  [latex`\genfrac{[}{]}{0.1em}{2}{a}{b}`, latex`\genfrac{[}{]}{0.1em}{2}{z}{b}`],
  [latex`a\over b`, latex`{z\over b}`],
  [latex`a\atop b`, latex`{z\atop b}`],
  [latex`a\choose b`, latex`{z\choose b}`],
  [latex`a\brace b`, latex`{z\brace b}`],
  [latex`a\brack b`, latex`{z\brack b}`],
  [latex`a\above 1pt b`, latex`{z\above{1pt}b}`],
] as const;

for (const [source, expected] of samples) {
  test('T7-B19 navigates, edits and reopens ' + source, async ({ page }) => {
    const slots = page.locator(svg + ' [data-fx-box="frac"] > [data-fx-box="row"]');
    await page.evaluate(() => window.formulaDemo.editor.focus());
    await clipboard(page, source);
    await expect(slots).toHaveCount(2);
    const ids = await slots.evaluateAll((rows) => rows.map((row) => row.getAttribute('data-fx-row-id')));
    const root = await selection(page);
    await clickRight(page, slots.nth(1).getByText('b', { exact: true }));
    expect(await selection(page)).toMatchObject({ rowId: ids[1], offset: 1 });
    await page.keyboard.press('ArrowUp');
    expect(await selection(page)).toMatchObject({ rowId: ids[0], offset: 1 });
    await page.keyboard.press('ArrowDown');
    expect(await selection(page)).toMatchObject({ rowId: ids[1], offset: 1 });
    await page.keyboard.press('Shift+Tab');
    expect(await selection(page)).toMatchObject({ rowId: ids[0], offset: 0 });
    await page.keyboard.press('Shift+Tab');
    expect(await selection(page)).toMatchObject({ rowId: root!.rowId, offset: 0 });
    await clickRight(page, slots.nth(0).getByText('a', { exact: true }));
    expect(await selection(page)).toMatchObject({ rowId: ids[0], offset: 1 });
    await page.keyboard.press('Tab');
    expect(await selection(page)).toMatchObject({ rowId: ids[1], offset: 0 });
    await page.keyboard.press('Tab');
    expect(await selection(page)).toMatchObject({ rowId: root!.rowId, offset: 1 });

    await clickRight(page, slots.nth(0).getByText('a', { exact: true }));
    await page.keyboard.press('Shift+ArrowLeft');
    expect(await clipboard(page)).toBe('a');
    await page.keyboard.press('Backspace');
    await expect(slots.first().locator('[data-fx-box="placeholder"]')).toHaveCount(1);
    expect(await save(page)).toEqual({ ok: false, reason: 'incomplete', target: { rowId: ids[0], offset: 0 } });
    await clipboard(page, 'z');
    expect(await save(page)).toEqual({ ok: true, latex: expected });
    await page.keyboard.press('ControlOrMeta+z');
    expect(await save(page)).toMatchObject({ ok: false, reason: 'incomplete' });
    await page.keyboard.press('ControlOrMeta+Shift+z');
    expect(await save(page)).toEqual({ ok: true, latex: expected });
    await page.keyboard.press('ControlOrMeta+a');
    expect(await clipboard(page)).toBe(expected);

    await page.getByRole('button', { name: 'Save LaTeX' }).click();
    await expect(page.locator('#result')).toHaveText(expected);
    await page.getByRole('button', { name: 'Reopen saved formula' }).click();
    expect(await save(page)).toEqual({ ok: true, latex: expected });
  });
}

test('T7-B19 attaches indices to the complete fraction or only the denominator', async ({ page }) => {
  await page.evaluate((source) => window.formulaDemo.editor.loadLatex(source), latex`{a\choose b}_i^j`);
  await expect(page.locator(svg + ' [data-fx-box="scripts"] > [data-fx-box="row"] > [data-fx-box="frac"]')).toHaveCount(1);
  expect(await save(page)).toEqual({ ok: true, latex: latex`{a\choose b}_{i}^{j}` });
  await page.evaluate((source) => window.formulaDemo.editor.loadLatex(source), latex`a\choose b_i^j`);
  await expect(page.locator(svg + ' [data-fx-box="frac"] > [data-fx-box="row"] > [data-fx-box="scripts"]')).toHaveCount(1);
  expect(await save(page)).toEqual({ ok: true, latex: latex`{a\choose b_{i}^{j}}` });
});

test('T7-B19 rejects malformed fractional paste without changing selection or undo', async ({ page }) => {
  await page.evaluate(() => {
    const editor = window.formulaDemo.editor;
    editor.loadLatex('a');
    editor.focus();
  });
  await page.keyboard.press('End');
  await clipboard(page, 'b');
  await page.keyboard.press('Shift+ArrowLeft');
  const initial = await selection(page);
  await clipboard(page, latex`a\above{1025em}b`);
  expect(await selection(page)).toEqual(initial);
  expect(await clipboard(page)).toBe('b');
  expect(await save(page)).toEqual({ ok: true, latex: 'ab' });
  await page.keyboard.press('ControlOrMeta+z');
  expect(await save(page)).toEqual({ ok: true, latex: 'a' });
});

test('T7-B19 renders 28 readonly reference rows at 56px', async ({ page }) => {
  await page.evaluate((samples) => {
    const sheet = document.createElement('main');
    sheet.id = 'b19-visual';
    sheet.style.cssText = 'display:grid;grid-auto-flow:column;grid-template-rows:repeat(14,auto);width:max-content;gap:8px 24px;background:white;color:#171717;padding:16px';
    for (const [label, source, , display] of samples) {
      const row = document.createElement('div');
      row.dataset.sample = label;
      row.style.cssText = 'display:grid;grid-template-columns:180px 340px;align-items:center;min-height:86px';
      const name = document.createElement('code');
      name.textContent = label;
      const target = document.createElement('div');
      window.formulaDemo.renderReadonly(source, target, 56, display);
      row.append(name, target);
      sheet.appendChild(row);
    }
    document.body.replaceChildren(sheet);
  }, visualSamples);

  const sheet = page.locator('#b19-visual');
  await expect(sheet.locator('svg')).toHaveCount(visualSamples.length);
  await expect(sheet.locator('[data-sample="binom display"] svg text').first()).toHaveAttribute('font-size', '56');
  await expect(sheet.locator('[data-sample="genfrac inline"] [data-fx-role="frac-rule"]')).toHaveCount(0);
  await expect(sheet.locator('[data-sample="above positive"] [data-fx-role="frac-rule"]')).toHaveAttribute('stroke-width', /^5\.6/);
  const middle = sheet.locator('[data-sample="middle in denominator"]');
  const bar = await middle.locator('[data-fx-box="middle"]').boundingBox();
  const fence = await middle.locator('[data-fx-role="delimiter-open"]').boundingBox();
  if (!bar || !fence) throw new Error('Missing middle delimiter or outer fence');
  expect(bar.y + bar.height).toBeLessThan(fence.y + fence.height);
  const tall = sheet.locator('[data-sample="choose tall"] [data-fx-box="frac"]').first();
  const tallFence = await tall.locator(':scope > [data-fx-role="delimiter-open"]').boundingBox();
  const tallNumerator = await tall.locator(':scope > [data-fx-box="row"]').first().boundingBox();
  if (!tallFence || !tallNumerator) throw new Error('Missing fence or tall numerator');
  expect(tallFence.y).toBeLessThan(tallNumerator.y);
  if (process.env.FX19_EVIDENCE) {
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    await sheet.screenshot({ path: join(process.env.FX19_EVIDENCE, 't7-b19-readonly.png') });
  }
});
