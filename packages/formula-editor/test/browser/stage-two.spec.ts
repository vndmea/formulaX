import { expect, test } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';

const surface = '#formula .formula-editor__surface';
const glyphs = '#formula .formula-editor__svg text';

async function openFormula(page: Page, latex: string): Promise<void> {
  const loaded = await page.evaluate((source) => {
    const editor = window.formulaDemo.editor;
    const result = editor.loadLatex(source);
    editor.focus();
    return result;
  }, latex);
  expect(loaded).toEqual({ ok: true });
}

async function point(locator: Locator, ratio: number): Promise<{ x: number; y: number }> {
  const bounds = await locator.boundingBox();
  if (!bounds) {
    throw new Error('Formula element does not have a browser layout box');
  }
  return { x: bounds.x + bounds.width * ratio, y: bounds.y + bounds.height / 2 };
}

async function drag(page: Page, start: { x: number; y: number }, end: { x: number; y: number }): Promise<void> {
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(end.x, end.y, { steps: 5 });
  await page.mouse.up();
}

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('textbox', { name: 'Formula editor' })).toBeAttached();
});

test('EDITOR-003 AC01 and AC06 edit a nested fraction inside an indexed root and reopen it', async ({ page }) => {
  await openFormula(page, 'x\\sqrt[3]{\\frac{a}{b}}');
  const target = await point(page.locator(glyphs).getByText('b', { exact: true }), 0.95);
  await page.mouse.click(target.x, target.y);
  await page.keyboard.type('y');
  await page.locator('#save').click();
  await expect(page.locator('#result')).toHaveText('x\\sqrt[3]{\\frac{a}{by}}');
  await page.locator('#reopen').click();
  await expect(page.locator('#formula [data-fx-role="radical-sign"]')).toHaveCount(1);
  await expect(page.locator(glyphs)).toHaveText(['x', '3', 'a', 'b', 'y']);
});

test('EDITOR-003 AC03 inserts an indexed root and jumps to an empty body', async ({ page }) => {
  await page.evaluate(() => window.formulaDemo.editor.insertStructure({ type: 'radical', indexed: true }));
  await page.keyboard.type('3');
  await page.keyboard.press('Tab');
  await page.keyboard.type('x');
  await page.keyboard.press('Backspace');
  const result = await page.evaluate(() => {
    const editor = window.formulaDemo.editor;
    return { save: editor.save(), selection: editor.getSelection() };
  });
  expect(result.save).toEqual({ ok: false, reason: 'incomplete', target: result.selection });
  await page.keyboard.type('a');
  await page.locator('#save').click();
  await expect(page.locator('#result')).toHaveText('\\sqrt[3]{a}');
});

test('EDITOR-003 AC04 enters a paired bracket and leaves it using the closing key', async ({ page }) => {
  await openFormula(page, '');
  await page.keyboard.type('(x+1)y');
  await page.locator('#save').click();
  await expect(page.locator('#result')).toHaveText('(x+1)y');
});

test('EDITOR-003 AC05 applies keyboard and plugin scripts through the same undo steps', async ({ page }) => {
  const second = page.locator('#second');
  await page.evaluate(() => {
    const editor = window.formulaDemo.mount({
      el: document.querySelector<HTMLElement>('#second')!,
      plugins: [{
        id: 'scripts',
        actions: [{
          id: 'sup',
          label: 'Insert superscript',
          run: (commands) => { commands.insertStructure({ type: 'scripts', role: 'sup' }); },
        }],
      }],
    });
    editor.loadLatex('x');
  });
  await openFormula(page, 'x');
  await page.keyboard.type('^2');
  expect(await page.evaluate(() => window.formulaDemo.editor.save())).toEqual({ ok: true, latex: 'x^{2}' });
  await page.keyboard.press('ControlOrMeta+z');
  await page.keyboard.press('ControlOrMeta+z');
  expect(await page.evaluate(() => window.formulaDemo.editor.save())).toEqual({ ok: true, latex: 'x' });

  await second.getByRole('button', { name: 'Insert superscript' }).click();
  await page.keyboard.type('2');
  await expect(second.locator('[data-fx-box="scripts"] text')).toHaveText(['x', '2']);
  await page.keyboard.press('ControlOrMeta+z');
  await page.keyboard.press('ControlOrMeta+z');
  await expect(second.locator('[data-fx-box="scripts"]')).toHaveCount(0);
  await expect(second.locator('.formula-editor__svg text')).toHaveText('x');
});

test('EDITOR-004 AC01 reverses a drag selection and restores it on undo', async ({ page }) => {
  await openFormula(page, 'abcd');
  const b = page.locator(glyphs).getByText('b', { exact: true });
  const c = page.locator(glyphs).getByText('c', { exact: true });
  await drag(page, await point(c, 0.95), await point(b, 0.05));
  const original = await page.evaluate(() => window.formulaDemo.editor.getSelection());
  expect(original).toMatchObject({ offset: 1, anchor: { offset: 3 } });
  await page.keyboard.type('x');
  await expect(page.locator(glyphs)).toHaveText(['a', 'x', 'd']);
  await page.keyboard.press('ControlOrMeta+z');
  expect(await page.evaluate(() => window.formulaDemo.editor.getSelection())).toEqual(original);
  await page.keyboard.press('ControlOrMeta+Shift+z');
  await expect(page.locator(glyphs)).toHaveText(['a', 'x', 'd']);
});

test('EDITOR-004 AC02 copies a complete fraction when dragging between slots', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await openFormula(page, 'a\\frac{b}{c}d');
  const start = await point(page.locator(glyphs).getByText('b', { exact: true }), 0.1);
  await drag(page, start, await point(page.locator(glyphs).getByText('c', { exact: true }), 0.9));
  await page.keyboard.press('ControlOrMeta+c');
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe('\\frac{b}{c}');
  await drag(page, start, await point(page.locator(glyphs).getByText('d', { exact: true }), 0.95));
  await page.keyboard.press('ControlOrMeta+c');
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe('\\frac{b}{c}d');
});

test('EDITOR-004 AC03 highlights a structure before deleting it', async ({ page }) => {
  await openFormula(page, '\\frac{a}{b}');
  await page.keyboard.press('Backspace');
  await expect(page.locator('[data-fx-role="selection"]')).toHaveCount(1);
  await expect(page.locator('[data-fx-box="frac"]')).toHaveCount(1);
  await page.keyboard.press('Backspace');
  await expect(page.locator('[data-fx-box="frac"]')).toHaveCount(0);
  await page.keyboard.press('ControlOrMeta+z');
  await expect(page.locator('[data-fx-box="frac"]')).toHaveCount(1);
  await expect(page.locator('[data-fx-role="selection"]')).toHaveCount(1);
  const rule = await point(page.locator('[data-fx-role="frac-rule"]'), 0.5);
  await page.mouse.dblclick(rule.x, rule.y);
  await expect(page.locator('[data-fx-role="selection"]')).toHaveCount(1);
});

test('EDITOR-004 AC04 cuts and pastes LaTeX between editors and reports malformed paste', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await openFormula(page, '\\sqrt{x}');
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.press('ControlOrMeta+x');
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe('\\sqrt{x}');
  await expect(page.locator(glyphs)).toHaveCount(0);
  await page.evaluate(() => window.formulaDemo.mount({ el: document.querySelector<HTMLElement>('#second')! }).focus());
  await page.keyboard.press('ControlOrMeta+v');
  const second = page.locator('#second');
  await expect(second.locator('.formula-editor__svg text')).toHaveText('x');
  await page.evaluate(() => navigator.clipboard.writeText('\\sqrt{x'));
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.press('ControlOrMeta+v');
  await expect(second.getByRole('status')).toContainText('Cannot paste formula at character');
  await expect(second.locator('[data-fx-role="selection"]')).toHaveCount(1);
  await expect(second.locator('.formula-editor__svg text')).toHaveText('x');
  await page.keyboard.press('ControlOrMeta+z');
  await expect(second.locator('.formula-editor__svg text')).toHaveCount(0);
});

test('EDITOR-004 AC05 uses visual lines for vertical movement without changing LaTeX', async ({ page }) => {
  const latex = 'a+\\sqrt{x}bcdefghijklmnopqrst';
  await openFormula(page, latex);
  const svg = page.locator(`${surface} .formula-editor__svg`);
  expect(Number(await svg.getAttribute('width'))).toBeGreaterThan(195);
  await page.locator('#formula').evaluate((node) => { node.style.width = '195px'; });
  await expect.poll(async () => Number(await svg.getAttribute('width'))).toBeLessThan(195);
  const h = page.locator(glyphs).getByText('h', { exact: true });
  const hPoint = await point(h, 0.7);
  await page.mouse.click(hPoint.x, hPoint.y);
  const caret = page.locator(surface + ' [data-fx-role="caret"]');
  const y = Number(await caret.getAttribute('y1'));
  await page.keyboard.press('ArrowDown');
  expect(Number(await caret.getAttribute('y1'))).toBeGreaterThan(y);
  await page.keyboard.press('ArrowUp');
  expect(Number(await caret.getAttribute('y1'))).toBe(y);
  expect(await page.evaluate(() => window.formulaDemo.editor.save())).toEqual({ ok: true, latex });
});
