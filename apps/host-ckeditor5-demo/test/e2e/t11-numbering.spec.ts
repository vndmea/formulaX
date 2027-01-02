import { expect, test } from '@playwright/test';
import { openBlankHost, cancelModal, confirmModal, dialog, fieldRoot, openModalOnField } from './helpers';

const latex = 'S_n=\\frac{x^2+1}{2}+a_1b_1-a_2b_2+\\sqrt{1+x^2}+a_3b_3\\pm a_4b_4+a_5b_5+b_6+c_7+d_8';
const imported = '<p>See <span data-fx-type="ref" data-fx-target="eq-one">(1)</span>.</p>'
  + '<div data-fx-type="formula" data-fx-display="block" data-fx-id="eq-one" data-latex="' + latex + '"></div>'
  + '<p>End.</p>';

test('CKEditor updates numbering and references through resizing, toggling, and undo', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await openBlankHost(page);
  await expect.poll(() => page.evaluate(() => window.__fxHostTestApi.ready('a'))).toBe(true);
  await openModalOnField(page, 'a');
  const checkbox = dialog(page).getByRole('checkbox', { name: 'Show number' });
  await expect(checkbox).not.toBeChecked();
  await cancelModal(page);
  await page.locator('#insert-numbered-block').click();
  await expect(checkbox).toBeChecked();
  await cancelModal(page);
  await page.evaluate((html) => window.__fxHostTestApi.setData('a', html), imported);

  const field = fieldRoot(page, 'a');
  const formula = field.locator('[data-fx-id="eq-one"]');
  const label = formula.locator('[data-fx-box="equationNumber"]');
  const ref = field.locator('[data-fx-target="eq-one"] .fx-reference__content');
  const body = formula.locator('.formula-readonly__svg').first();
  await expect(label).toHaveText('(1)');
  await expect(ref).toHaveText('(1)');
  await expect(formula.locator('[data-fx-role="numbering-leader"]')).toHaveAttribute('stroke-linecap', 'round');
  const overlayPaint = formula.locator('.formula-readonly__numbering [data-fx-formula-paint]');
  await expect(overlayPaint).toBeAttached();
  await expect(overlayPaint).toHaveCSS('opacity', '1');
  const wide = await body.evaluate((element) => element.getBoundingClientRect().height);
  await field.evaluate((editor) => { editor.style.inlineSize = '285px'; });
  await expect.poll(() => body.evaluate((element) => element.getBoundingClientRect().height)).toBeGreaterThan(wide + 8);
  await expect(label).toHaveCount(1);
  await expect(ref).toHaveText('(1)');
  await field.evaluate((editor) => { editor.style.removeProperty('inline-size'); });
  await expect.poll(() => body.evaluate((element) => element.getBoundingClientRect().height)).toBeCloseTo(wide, 0);

  await formula.locator('.fx-formula__content').click();
  await expect(checkbox).toBeChecked();
  await checkbox.uncheck();
  await cancelModal(page);
  await expect(ref).toHaveText('(1)');
  await formula.locator('.fx-formula__content').click();
  await checkbox.uncheck();
  await confirmModal(page);
  await expect(ref).toHaveText('[??]');
  await expect(label).toHaveCount(0);
  await expect(formula).toHaveAttribute('data-latex', latex);
  await expect(formula).toHaveAttribute('data-fx-numbered', 'false');
  await field.locator('.ck-editor__editable').press('Control+z');
  await expect(ref).toHaveText('(1)');
  await expect(label).toHaveCount(1);
  const html = await page.evaluate(() => window.__fxHostTestApi.getData('a'));
  expect(html).toContain('data-fx-id="eq-one"');
  expect(html).toContain('data-fx-target="eq-one">(1)</span>');
  expect(html).not.toContain('<svg');

  await page.evaluate((html) => window.__fxHostTestApi.setData('a', html), imported.replace(latex, 'x'));
  await formula.locator('.fx-formula__content').click();
  const surface = dialog(page).locator('.formula-editor__surface');
  await surface.click();
  await page.keyboard.press('Control+a');
  await page.keyboard.press('Backspace');
  await expect(surface.locator('svg text').filter({ hasText: 'x' })).toHaveCount(0);
  await confirmModal(page);
  await expect(formula).toHaveCount(0);
  await expect(ref).toHaveText('[??]');
  await field.locator('.ck-editor__editable').press('Control+z');
  await expect(formula).toHaveAttribute('data-fx-id', 'eq-one');
  await expect(ref).toHaveText('(1)');
});

test('reference picker previews a numbered block and inserts its stable target with Enter', async ({ page }) => {
  await openBlankHost(page);
  await expect.poll(() => page.evaluate(() => window.__fxHostTestApi.ready('a'))).toBe(true);
  const field = fieldRoot(page, 'a');
  const pickerButton = field.getByRole('button', { name: 'Insert formula reference' });
  await pickerButton.click();
  const picker = page.getByRole('dialog', { name: 'Insert formula reference' });
  await expect(picker.getByText('No numbered formulas in this document.')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(picker).toBeHidden();

  await page.evaluate((html) => window.__fxHostTestApi.setData('a', html), imported);
  await field.locator('.ck-editor__editable p').last().click();
  await pickerButton.click();
  const option = picker.getByRole('button', { name: '(1)' });
  await expect(option).toBeFocused();
  const preview = option.locator('.fx-host-reference__preview');
  const svg = preview.locator('svg');
  await expect(svg).toBeVisible();
  await page.setViewportSize({ width: 320, height: 900 });
  await expect.poll(() => option.evaluate((button) => {
    const { right } = button.getBoundingClientRect();
    return right - button.closest('dialog')!.getBoundingClientRect().right;
  })).toBeLessThan(0);
  await expect.poll(() => preview.evaluate((element) => element.scrollWidth - element.clientWidth)).toBeLessThanOrEqual(1);
  await page.keyboard.press('Enter');
  await expect(picker).toBeHidden();
  await expect(field.locator('[data-fx-target="eq-one"]')).toHaveCount(2);
});