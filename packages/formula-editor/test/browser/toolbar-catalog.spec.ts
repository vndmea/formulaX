import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';
import type { FormulaEditorHandle } from '../../src/browser';
import type * as FormulaToolbar from '../../src/toolbar/index';
import { catalogCaseGroups } from '../toolbar-catalog.cases';

declare global {
  interface Window {
    catalogEditor: FormulaEditorHandle;
  }
}

const toolbarModule = '/@fs/' + fileURLToPath(new URL('../../src/toolbar/index.ts', import.meta.url)).replaceAll('\\', '/');
const toolbar = '#catalog-formula';
const special = (name: string) => toolbar + ' [data-fx-toolbar-special="' + name + '"]:visible';
const tab = (id: string) => toolbar + ' [role="tab"][data-tab="' + id + '"]:visible';
const trigger = (id: string) => toolbar + ' [data-fx-toolbar-palette="' + id + '"]:visible';
const item = (id: string) => toolbar + ' [data-fx-toolbar-item="' + id + '"]:visible';

async function openPanel(page: Page, button: Locator, group: string) {
  if (await button.isVisible()) {
    await button.click();
    return;
  }
  await page.locator(special('more')).click();
  await page.locator(tab(group)).click();
}

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.goto('/');
  await expect(page.getByRole('textbox', { name: 'Formula editor' })).toBeAttached();
  await page.evaluate(async (moduleURL) => {
    const { createFormulaToolbar } = await import(moduleURL) as typeof FormulaToolbar;
    const el = document.createElement('div');
    el.id = 'catalog-formula';
    document.body.prepend(el);
    window.catalogEditor = window.formulaDemo.mount({ el, plugins: [createFormulaToolbar({ presets: false })] });
  }, toolbarModule);
  await expect(page.locator(toolbar + ' .fx-toolbar__strip').first()).toBeVisible();
  await expect(page.locator(special('symbols'))).toBeVisible();
});

for (const { id, kind, cases } of catalogCaseGroups) {
  test('T10 ' + kind + ' ' + id + ' clicks, saves and reopens each new insertion', async ({ page }) => {
    test.setTimeout(120_000);
    for (const { id: action, expected } of cases) {
      expect(await page.evaluate(() => window.catalogEditor.loadLatex('')), action).toEqual({ ok: true });
      if (kind === 'symbol') {
        await openPanel(page, page.locator(special('symbols')), 'symbols');
        await page.locator(tab(id)).click();
      } else {
        await openPanel(page, page.locator(trigger(id)), id);
      }
      await page.locator(item(action)).click();
      const result = await page.evaluate(() => window.catalogEditor.save());
      expect(result, action).toEqual({ ok: true, latex: expected });
      expect(await page.evaluate((latex) => window.catalogEditor.loadLatex(latex), expected), action).toEqual({ ok: true });
      expect(await page.evaluate(() => window.catalogEditor.save()), action).toEqual(result);
    }
  });
}
