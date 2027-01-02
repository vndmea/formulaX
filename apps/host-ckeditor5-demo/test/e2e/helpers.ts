import { expect } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';

declare global {
  interface Window {
    __fxHostTestApi: {
      ready(field: 'a' | 'b'): boolean;
      getData(field: 'a' | 'b'): string;
      setData(field: 'a' | 'b', html: string): void;
      getFormulaLatex(field: 'a' | 'b'): string | null;
      externalModify(field: 'a' | 'b', latex: string): void;
      getReadonlyState(): { ok: boolean; latex: string } | null;
      getReadonlyRenderCount(): number;
      destroyEditor(field: 'a' | 'b'): Promise<void>;
    };
  }
}

/**
 * 宿主演示页共享助手。
 *
 * 断言原则：只走可观察结果与语义选择器——
 * - Dialog: use its native open state and accessible button names.
 * - 弹窗内内核编辑器：`.formula-editor__surface`（role=textbox）、
 *   `.formula-editor__svg text`（既有内核浏览器 DOM 契约）。
 * - 宿主字段：CKEditor 框架 DOM（.ck-toolbar 按钮 / .ck-editor__editable）。
 */

export type FieldId = 'a' | 'b';

export async function openBlankHost(page: Page, url = '/'): Promise<void> {
  const separator = url.includes('?') ? '&' : '?';
  await page.goto(url + separator + 'document=empty');
  await page.waitForFunction(() => window.__fxHostTestApi?.ready('a') && window.__fxHostTestApi.ready('b'));
}

export function fieldRoot(page: Page, field: FieldId): Locator {
  // CKEditor 5 v46 隐藏源元素（#editor-x → display:none）并把 UI 挂载到其相邻
  // 兄弟 .ck-editor 包装，故按「源元素 + 相邻 .ck-editor」定位字段根。
  return page.locator(`#editor-${field} + .ck-editor`);
}

/** 公式按钮排在引用按钮之前。 */
export function formulaToolbarButton(page: Page, field: FieldId): Locator {
  return fieldRoot(page, field).locator('.ck-toolbar button').first();
}

/** 字段内嵌的公式 widget（只读 SVG 所在处）。 */
export function fieldFormulaWidget(page: Page, field: FieldId): Locator {
  return fieldRoot(page, field).locator('.ck-editor__editable .formula-readonly__svg');
}

export function dialog(page: Page): Locator {
  return page.locator('dialog[open]');
}

export function confirmButton(page: Page): Locator {
  return page.getByRole('button', { name: 'Confirm' });
}

export function cancelButton(page: Page): Locator {
  return page.getByRole('button', { name: 'Cancel' });
}

export function closeButton(page: Page): Locator {
  return page.getByRole('button', { name: 'Close' });
}

/** 弹窗内的内核编辑器表面（初始焦点落点）。 */
export function modalEditorSurface(page: Page): Locator {
  return dialog(page).locator('.formula-editor__surface');
}

export async function openModalOnField(page: Page, field: FieldId): Promise<void> {
  await formulaToolbarButton(page, field).click();
  await expect(dialog(page)).toBeVisible();
}

/** 在弹窗内内核编辑器中输入（点击表面获得焦点后真实键入）。 */
export async function typeInModalEditor(page: Page, text: string): Promise<void> {
  await modalEditorSurface(page).click();
  await page.keyboard.type(text);
}

/**
 * 在弹窗内既有公式中某个字形右侧点击并把光标定位其后，再键入文本
 * （沿用编辑器套件 clickAfterGlyph 的既有交互契约）。
 */
export async function typeAfterGlyph(page: Page, glyph: string, text: string): Promise<void> {
  const formula = dialog(page);
  const bounds = await formula
    .locator('.formula-editor__svg text')
    .getByText(glyph, { exact: true })
    .first()
    .boundingBox();
  if (!bounds) {
    throw new Error('Formula glyph is missing: ' + glyph);
  }
  await page.mouse.click(bounds.x + bounds.width * 0.8, bounds.y + bounds.height / 2);
  await page.keyboard.type(text);
}

export async function confirmModal(page: Page): Promise<void> {
  await confirmButton(page).click();
  await expect(dialog(page)).not.toBeVisible();
}

export async function cancelModal(page: Page): Promise<void> {
  await cancelButton(page).click();
  await expect(dialog(page)).not.toBeVisible();
}

export async function getFormulaLatex(page: Page, field: FieldId): Promise<string | null> {
  return page.evaluate((field) => window.__fxHostTestApi.getFormulaLatex(field), field);
}

export async function externalModify(page: Page, field: FieldId, latex: string): Promise<void> {
  await page.evaluate(
    ({ field, latex }) => window.__fxHostTestApi.externalModify(field, latex),
    { field, latex },
  );
}

export async function getReadonlyState(
  page: Page,
): Promise<{ ok: boolean; latex: string } | null> {
  return page.evaluate(() => window.__fxHostTestApi.getReadonlyState());
}

/** 演示页两处只读展示定位器。 */
export function readonlySpots(page: Page): Locator[] {
  return [page.locator('#readonly-primary'), page.locator('#readonly-secondary')];
}

export async function getReadonlyRenderCount(page: Page): Promise<number> {
  return page.evaluate(() => window.__fxHostTestApi.getReadonlyRenderCount());
}

/** 弹窗打开后焦点是否仍在弹窗内（原生 dialog 顶层语义的焦点陷阱）。 */
export async function focusInsideDialog(page: Page): Promise<boolean> {
  return page.evaluate(() => {
    const active = document.activeElement;
    return Boolean(active && active.closest('dialog'));
  });
}

/** 焦点是否已回到字段的工具栏触发按钮上（确认/取消关闭后的焦点返回）。 */
export function expectToolbarButtonFocused(page: Page, field: FieldId): Promise<void> {
  return expect(formulaToolbarButton(page, field)).toBeFocused();
}

/** 焦点是否落在含公式 SVG 的 widget 上（widget 重开弹窗的触发器）。 */
export async function focusOnFormulaWidget(page: Page, field: FieldId): Promise<boolean> {
  return page.evaluate((field) => {
    const active = document.activeElement as HTMLElement | null;
    if (!active) {
      return false;
    }
    if (!document.querySelector(`#editor-${field} + .ck-editor`)?.contains(active)) {
      return false;
    }
    return (
      active.matches('svg.formula-readonly__svg') ||
      Boolean(active.querySelector(':scope svg.formula-readonly__svg, :scope .formula-readonly__svg'))
    );
  }, field);
}

export async function collectPageErrors(page: Page): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', (error) => {
    errors.push(String(error));
  });
  return errors;
}
