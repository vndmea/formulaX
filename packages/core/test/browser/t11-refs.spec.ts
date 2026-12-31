import { expect, test } from '@playwright/test';
import type * as ReferenceFixture from './t11-refs-fixture';

test('T11 reference follows the same target when it connects and disconnects', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(async () => {
    const fixtureUrl = '/t11-refs-fixture.ts';
    const fixture = await import(fixtureUrl) as typeof ReferenceFixture;
    fixture.setupReferenceReconnect();
  });

  const reference = page.locator('#reconnect-reference');
  await expect(reference).toHaveText('(1)');
  await expect(reference).not.toHaveAttribute('role', 'link');
  await page.getByRole('button', { name: 'Connect the formula', exact: true }).click();
  await expect(page.getByRole('link', { name: '(1)' })).toHaveAttribute('tabindex', '0');
  await reference.press('Enter');
  await expect(page.locator('#reconnect-formula')).toHaveClass('fx-formula--highlight');
  await page.getByRole('button', { name: 'Disconnect the formula' }).click();
  await expect(reference).toHaveText('(1)');
  await expect(reference).not.toHaveAttribute('role', 'link');
  await expect(reference).not.toHaveAttribute('tabindex');
});
