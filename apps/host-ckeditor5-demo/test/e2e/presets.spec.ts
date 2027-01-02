import { expect, test } from '@playwright/test';
import { openBlankHost, cancelModal, dialog, getFormulaLatex, openModalOnField, typeInModalEditor } from './helpers';

test.use({ viewport: { width: 1280, height: 760 }, deviceScaleFactor: 2 });

test('keeps browser and injected API presets separate from each host document', async ({ page }, testInfo) => {
  await openBlankHost(page);
  const host = dialog(page);
  const trigger = host.getByRole('button', { name: 'Formula presets', exact: true });
  const panel = host.getByRole('dialog', { name: 'Formula presets', exact: true });
  const localCard = panel.getByRole('button', { name: '仅在此浏览器', exact: true });
  const apiCard = panel.getByRole('button', { name: '仅在演示 API', exact: true });
  const add = panel.getByRole('button', { name: 'Add preset', exact: true });

  async function createPreset(field: 'a' | 'b', name: string): Promise<void> {
    await add.click();
    await panel.getByRole('textbox', { name: 'Name', exact: true }).fill(name);
    await panel.getByRole('button', { name: 'Use current formula', exact: true }).click();
    await expect(panel.getByRole('textbox', { name: 'LaTeX', exact: true })).toHaveValue('x+1');
    await page.screenshot({ path: testInfo.outputPath('ck-preset-edit-' + field + '.png') });
    await panel.getByRole('button', { name: 'Save preset', exact: true }).click();
    await expect(panel.getByRole('button', { name, exact: true })).toBeVisible();
  }

  await openModalOnField(page, 'a');
  await typeInModalEditor(page, 'x+1');
  await trigger.click();
  const quadratic = panel.getByRole('button', { name: 'Quadratic formula', exact: true });
  await quadratic.hover();
  const edit = panel.getByRole('button', { name: 'Edit Quadratic formula', exact: true });
  const remove = panel.getByRole('button', { name: 'Delete Quadratic formula', exact: true });
  await expect(edit).toHaveAttribute('title', 'Edit Quadratic formula');
  await expect(remove).toHaveAttribute('title', 'Delete Quadratic formula');
  await expect(edit.locator('svg')).toHaveAttribute('aria-hidden', 'true');
  await expect(remove.locator('svg')).toHaveAttribute('aria-hidden', 'true');
  const editBox = await edit.boundingBox();
  const removeBox = await remove.boundingBox();
  if (!editBox || !removeBox) throw new Error('Preset card controls are missing.');
  expect(editBox.x).toBe(removeBox.x);
  expect(editBox.y + editBox.height).toBeLessThanOrEqual(removeBox.y);
  await expect(quadratic.locator('[data-fx-formula-paint]')).toHaveCSS('opacity', '1');
  await page.screenshot({ path: testInfo.outputPath('ck-presets.png') });
  await createPreset('a', '仅在此浏览器');
  await page.keyboard.press('Escape');
  await expect(panel).toBeHidden();
  await cancelModal(page);
  expect(await getFormulaLatex(page, 'a')).toBeNull();

  await openModalOnField(page, 'b');
  await typeInModalEditor(page, 'x+1');
  await trigger.click();
  await expect(add).toBeEnabled();
  await expect(localCard).toHaveCount(0);
  await createPreset('b', '仅在演示 API');
  await page.keyboard.press('Escape');
  await cancelModal(page);
  expect(await getFormulaLatex(page, 'b')).toBeNull();

  await openModalOnField(page, 'b');
  await trigger.click();
  await expect(apiCard).toBeVisible();
  await page.keyboard.press('Escape');
  await cancelModal(page);

  await openModalOnField(page, 'a');
  await trigger.click();
  await expect(localCard).toBeVisible();
  await expect(apiCard).toHaveCount(0);
  await page.evaluate(() => window.__fxHostTestApi.destroyEditor('a'));
  await expect(host).toHaveCount(0);
  await expect(page.locator('[data-fx-preset-preview]')).toHaveCount(0);
});
