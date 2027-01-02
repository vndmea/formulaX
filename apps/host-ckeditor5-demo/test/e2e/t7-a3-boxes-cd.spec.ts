import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import {
  openBlankHost,
  confirmModal, dialog, fieldFormulaWidget, getFormulaLatex, getReadonlyState, openModalOnField, readonlySpots,
} from './helpers';

async function pasteLatex(page: Page, latex: string) {
  await dialog(page).getByRole('textbox', { name: 'Formula editor' }).evaluate((input, source) => {
    const clipboardData = new DataTransfer();
    clipboardData.setData('text/plain', source);
    input.dispatchEvent(new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData }));
  }, latex);
}

test('host persists mirrored boxes and a CD diagram, then reopens the visible mirror for editing', async ({ page }) => {
  await openBlankHost(page);
  await openModalOnField(page, 'a');
  await pasteLatex(page, String.raw`\reflectbox{FJg}+\begin{CD}A @>fgh>> B\\ @VVV @AAA\\ C\end{CD}`);
  await confirmModal(page);
  const saved = await getFormulaLatex(page, 'a');
  expect(saved).toContain(String.raw`\reflectbox{FJg}`);
  expect(saved).toContain(String.raw`\begin{CD}`);
  expect(saved).toContain('@>fgh>>');
  const widget = fieldFormulaWidget(page, 'a');
  for (const readonly of [widget, ...readonlySpots(page)]) {
    await expect(readonly.locator('[data-fx-box="cd"]')).toBeVisible();
  }
  await expect.poll(() => getReadonlyState(page)).toEqual({ ok: true, latex: saved });
  expect(await getFormulaLatex(page, 'b')).toBeNull();

  await widget.click();
  await expect(dialog(page)).toBeVisible();
  const reflectedF = dialog(page).locator('.formula-editor__svg text').filter({ hasText: /^F$/ });
  const rectangle = await reflectedF.boundingBox();
  if (!rectangle) throw new Error('Mirrored F did not render in the reopened host widget');
  await page.mouse.click(rectangle.x + .8 * rectangle.width, rectangle.y + .5 * rectangle.height);
  await pasteLatex(page, 'x');
  await confirmModal(page);

  const modified = saved?.replace(String.raw`\reflectbox{FJg}`, String.raw`\reflectbox{xFJg}`);
  expect(await getFormulaLatex(page, 'a')).toBe(modified);
  await expect.poll(() => getReadonlyState(page)).toEqual({ ok: true, latex: modified });
  await widget.click();
  await confirmModal(page);
  expect(await getFormulaLatex(page, 'a')).toBe(modified);
});
