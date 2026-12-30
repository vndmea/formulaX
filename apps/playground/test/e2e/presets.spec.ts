import { expect, test } from '@playwright/test';

test.use({ viewport: { width: 1280, height: 760 }, deviceScaleFactor: 2 });

test('T10 API loading and one-shot failures preserve the formula and can be retried', async ({ page }, testInfo) => {
  await page.goto('/');
  const mounted = await page.evaluateHandle(() => window.playgroundEditor);
  await page.evaluate(() => window.playgroundEditor.loadLatex('q+2'));
  const source = page.getByLabel('Preset storage');
  const trigger = page.getByRole('button', { name: 'Formula presets', exact: true });
  const panel = page.getByRole('dialog', { name: 'Formula presets', exact: true });

  await source.selectOption('api');
  await page.getByRole('button', { name: 'Fail next API read' }).click();
  await trigger.click();
  await expect(panel.getByRole('button', { name: 'Add preset' })).toBeDisabled();
  await panel.getByRole('button', { name: 'Reload presets' }).click();
  const add = panel.getByRole('button', { name: 'Add preset' });
  await expect(add).toBeEnabled();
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
  await expect(panel.getByRole('button', { name: 'Quadratic formula', exact: true })
    .locator('[data-fx-formula-paint]')).toHaveCSS('opacity', '1');
  await page.screenshot({ path: testInfo.outputPath('playground-presets.png') });

  await page.keyboard.press('Escape');
  await expect(panel).toBeHidden();
  await page.getByRole('button', { name: 'Fail next API write' }).click();
  await trigger.click();
  await add.click();
  const name = panel.getByRole('textbox', { name: 'Name', exact: true });
  const latex = panel.getByRole('textbox', { name: 'LaTeX', exact: true });
  await name.fill('Stored by the demo API');
  await panel.getByRole('button', { name: 'Use current formula' }).click();
  await expect(latex).toHaveValue('q+2');
  await page.screenshot({ path: testInfo.outputPath('playground-preset-edit.png') });
  await panel.getByRole('button', { name: 'Save preset' }).click();
  await expect(panel.getByRole('button', { name: 'Retry save' })).toBeEnabled();
  await expect(name).toHaveValue('Stored by the demo API');
  await panel.getByRole('button', { name: 'Retry save' }).click();
  const card = panel.getByRole('button', { name: 'Stored by the demo API', exact: true });
  await expect(card).toBeVisible();
  await expect(card.locator('[data-fx-preset-preview] svg')).toBeVisible();

  await source.selectOption('local');
  await trigger.click();
  await expect(add).toBeEnabled();
  await expect(card).toHaveCount(0);
  await source.selectOption('api');
  await trigger.click();
  await expect(card).toBeVisible();
  expect(await page.evaluate(handle => handle === window.playgroundEditor, mounted)).toBe(true);
  expect(await page.evaluate(() => window.playgroundEditor.getLatex())).toBe('q+2');
  await mounted.dispose();
});
