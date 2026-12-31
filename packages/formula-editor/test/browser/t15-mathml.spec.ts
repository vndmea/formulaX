import { expect, test } from '@playwright/test';
import type { FormulaEditorHandle } from '../../src/browser';

interface T15Window extends Window {
  mathmlEditor: FormulaEditorHandle;
}

const fraction = '\\frac{x}{y}';
const markup = '<math xmlns="http://www.w3.org/1998/Math/MathML"><mfrac><mi>x</mi><mi>y</mi></mfrac></math>';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.evaluate((source) => {
    window.formulaDemo.editor.loadLatex(source);
    const el = document.querySelector<HTMLElement>('#second')!;
    const editor = window.formulaDemo.mount({ el, mathml: true, clipboardMathML: true });
    editor.loadLatex(source);
    editor.focus();
    (window as unknown as T15Window).mathmlEditor = editor;
  }, fraction);
});

test('T15 exposes one native equation to Chromium accessibility without changing the 56px surface', async ({ page }) => {
  const surface = page.locator('#second .formula-editor__surface');
  const visual = surface.locator('svg');
  await expect(visual).toHaveAttribute('aria-hidden', 'true');
  const math = surface.locator('math');
  await expect(math.locator('mfrac')).toHaveCount(1);
  await expect(math).not.toHaveAttribute('aria-hidden');
  expect(await math.evaluate((node) => node.namespaceURI)).toBe('http://www.w3.org/1998/Math/MathML');
  const height = await surface.evaluate((node) => node.clientHeight);
  const defaultHeight = await page.locator('#formula .formula-editor__surface').evaluate((node) => node.clientHeight);
  expect(height).toBe(defaultHeight);

  const cdp = await page.context().newCDPSession(page);
  try {
    await cdp.send('Accessibility.enable');
    const { root } = await cdp.send('DOM.getDocument');
    const { nodeId: mathId } = await cdp.send('DOM.querySelector', { nodeId: root.nodeId, selector: '#second math' });
    const { nodeId: svgId } = await cdp.send('DOM.querySelector', { nodeId: root.nodeId, selector: '#second svg' });
    const { nodes: mathNodes } = await cdp.send('Accessibility.getPartialAXTree', { nodeId: mathId, fetchRelatives: false });
    const { nodes: svgNodes } = await cdp.send('Accessibility.getPartialAXTree', { nodeId: svgId, fetchRelatives: false });
    expect(mathNodes[0]?.ignored).toBe(false);
    expect(String(mathNodes[0]?.role?.value).toLowerCase()).toMatch(/math/);
    expect(svgNodes[0]?.ignored).toBe(true);
  } finally {
    await cdp.detach();
  }
});

test('T15 reads HTML MIME through real paste and writes HTML alongside unmodified LaTeX', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.press('ControlOrMeta+c');
  const contents = await page.evaluate(async () => {
    const items = await navigator.clipboard.read();
    const [first] = items;
    return {
      types: first.types,
      plain: await (await first.getType('text/plain')).text(),
      html: await (await first.getType('text/html')).text(),
    };
  });
  expect(contents.types).toEqual(expect.arrayContaining(['text/plain', 'text/html']));
  expect(contents.plain).toBe(fraction);
  expect(contents.html).toContain('<mfrac>');
  expect(contents.html).not.toContain('annotation');

  await page.evaluate(async (source) => {
    await navigator.clipboard.write([new ClipboardItem({
      'text/html': new Blob([source], { type: 'text/html' }),
      'text/plain': new Blob(['z'], { type: 'text/plain' }),
    })]);
    (window as unknown as T15Window).mathmlEditor.loadLatex('q');
    (window as unknown as T15Window).mathmlEditor.focus();
  }, markup);
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.press('ControlOrMeta+v');
  await expect(page.locator('#second math mfrac')).toHaveCount(1);
  expect(await page.evaluate(() => (window as unknown as T15Window).mathmlEditor.save()))
    .toEqual({ ok: true, latex: fraction });
  await page.keyboard.press('ControlOrMeta+z');
  expect(await page.evaluate(() => (window as unknown as T15Window).mathmlEditor.save()))
    .toEqual({ ok: true, latex: 'q' });
});
