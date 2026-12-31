import { expect } from '@playwright/test';

export const documentWithExtension = '<p>Section <span data-fx-type="formula" data-fx-display="inline" '
  + 'data-fx-id="section" data-latex="x+1" data-fx-ext-chapter="appendix-v1" data-fx-ext-extra="ignored">stale</span></p>'
  + '<div data-fx-type="formula" data-fx-display="block" data-fx-numbered="false" data-latex="a+b">stale</div>';

export function expectHostExtensionOutput(html: string): void {
  expect(html).toContain('data-fx-id="section"');
  expect(html).toContain('data-fx-ext-chapter="appendix-v1"');
  expect(html).toContain('data-fx-numbered="false"');
  expect(html).toMatch(/data-fx-id="demo-block-[1-9][0-9]*"/u);
  expect(html).toContain('>x+1</span>');
  expect(html).not.toMatch(/data-fx-ext-extra|data-fx-tiny-meta|stale|<svg|contenteditable/u);
}
