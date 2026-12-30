import { expect } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';

export const boxSelector = '[data-fx-box="box"]';
export const caretSelector = '[data-fx-role="caret"]';
export const formula = (page: Page) => page.locator('#formula .formula-editor__svg');
export const input = (page: Page) => page.getByRole('textbox', { name: 'Formula editor' });

export async function load(page: Page, latex: string) {
  const result = await page.evaluate((source) => {
    const editor = window.formulaDemo.editor;
    const loaded = editor.loadLatex(source);
    editor.focus();
    return loaded;
  }, latex);
  expect(result).toEqual({ ok: true });
}

export async function saved(page: Page) {
  const result = await page.evaluate(() => window.formulaDemo.editor.save());
  if (!result.ok) throw new Error('Formula did not save: ' + JSON.stringify(result));
  return result.latex;
}

export function selection(page: Page) {
  return page.evaluate(() => window.formulaDemo.editor.getSelection());
}

export function clipboard(page: Page, paste?: string) {
  return input(page).evaluate((element, value) => {
    const data = new DataTransfer();
    if (value !== undefined) data.setData('text/plain', value);
    element.dispatchEvent(new ClipboardEvent(value === undefined ? 'copy' : 'paste', {
      clipboardData: data, bubbles: true, cancelable: true,
    }));
    return data.getData('text/plain');
  }, paste);
}

export function glyph(container: Locator, text: string) {
  return container.locator('text').filter({ hasText: new RegExp('^' + text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$') });
}

export async function bounds(element: Locator) {
  const measured = await element.boundingBox();
  if (!measured) throw new Error('Rendered SVG element has no screen rectangle');
  return measured;
}

export async function clickGlyph(page: Page, element: Locator, fraction: number) {
  const rect = await bounds(element);
  await page.mouse.click(rect.x + rect.width * fraction, rect.y + rect.height / 2);
}

export async function expectReopen(page: Page, latex: string) {
  await page.getByRole('button', { name: 'Save LaTeX' }).click();
  await page.getByRole('button', { name: 'Reopen saved formula' }).click();
  expect(await saved(page)).toBe(latex);
}
