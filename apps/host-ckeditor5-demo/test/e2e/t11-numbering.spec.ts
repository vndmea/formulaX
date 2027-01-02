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
test('numbered modal wraps on resize and keeps the editor and footer aligned', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await openBlankHost(page);
  await expect.poll(() => page.evaluate(() => window.__fxHostTestApi.ready('a'))).toBe(true);
  await page.evaluate((html) => window.__fxHostTestApi.setData('a', html), imported);
  await fieldRoot(page, 'a').locator('[data-fx-id="eq-one"] .fx-formula__content').click();

  const modal = dialog(page);
  const surface = modal.locator('.formula-editor__surface');
  const svg = surface.locator('.formula-editor__svg');
  const label = svg.locator('[data-fx-box="equationNumber"]');
  await expect(label).toHaveText('(1)');
  const wide = (await svg.boundingBox())!.height;
  await page.setViewportSize({ width: 390, height: 900 });
  await expect.poll(async () => (await svg.boundingBox())!.height).toBeGreaterThan(wide + 8);
  await expect.poll(() => modal.evaluate((element) => {
    const body = element.querySelector('.fx-host-modal__body')!;
    const surface = body.querySelector('.formula-editor__surface')!;
    const plugin = body.querySelector('.formula-editor__plugin')!;
    return {
      overflow: [element, body, surface].map((node) => node.scrollWidth - node.clientWidth),
      headerGap: plugin.getBoundingClientRect().top - body.getBoundingClientRect().top,
      editorGap: surface.getBoundingClientRect().top - plugin.getBoundingClientRect().bottom,
    };
  })).toEqual({ overflow: [0, 0, 0], headerGap: 0, editorGap: 0 });

  await expect(label).toBeInViewport();
  await expect.poll(() => surface.evaluate((element) => {
    const number = element.querySelector('[data-fx-box="equationNumber"]')!.getBoundingClientRect();
    const bounds = element.getBoundingClientRect();
    return number.left >= bounds.left && number.right <= bounds.right
      && number.top >= bounds.top && number.bottom <= bounds.bottom;
  })).toBe(true);
  const footer = modal.locator('footer');
  await expect(footer.locator('[data-action="cancel"]')).toHaveCount(0);
  await expect.poll(() => footer.evaluate((element) => {
    const bounds = element.getBoundingClientRect();
    const style = getComputedStyle(element);
    const checkbox = element.querySelector('.fx-host-modal__numbered')!.getBoundingClientRect();
    const confirm = element.querySelector('[data-action="confirm"]')!.getBoundingClientRect();
    return [
      Math.abs(checkbox.left - bounds.left - parseFloat(style.paddingLeft)),
      Math.abs(bounds.right - confirm.right - parseFloat(style.paddingRight)),
    ];
  })).toEqual([0, 0]);

  await svg.locator('text').getByText('S', { exact: true }).click();
  const caret = svg.locator('[data-fx-role="caret"]');
  const firstLine = Number(await caret.getAttribute('y1'));
  await page.keyboard.press('ArrowDown');
  await expect.poll(async () => Number(await caret.getAttribute('y1'))).toBeGreaterThan(firstLine);

  await confirmModal(page);
  await expect(fieldRoot(page, 'a').locator('[data-fx-id="eq-one"]')).toHaveAttribute('data-latex', latex);
});

test('clearing a numbered preset restores the initial blank editor geometry', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await openBlankHost(page);
  await page.locator('#insert-numbered-block').click();
  const modal = dialog(page);
  const svg = modal.locator('.formula-editor__svg');
  const placeholder = svg.locator('[data-fx-box="placeholder"] rect');
  await expect(placeholder).toBeVisible();
  const blank = await svg.getAttribute('viewBox');
  const blankWidth = await placeholder.getAttribute('width');
  await modal.getByRole('button', { name: 'Formula presets', exact: true }).click();
  await modal.getByRole('button', { name: 'Quadratic formula', exact: true }).click();
  await expect(svg.locator('[data-fx-box="equationNumber"]')).toHaveCount(1);
  await expect(modal.locator('.formula-editor__input')).toBeFocused();
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.press('Backspace');
  await expect(svg.locator('[data-fx-box="equationNumber"]')).toHaveCount(0);
  await expect(svg).toHaveAttribute('viewBox', blank!);
  await expect(placeholder).toHaveAttribute('width', blankWidth!);
  await expect(modal.getByRole('checkbox', { name: 'Show number' })).toBeChecked();
});
