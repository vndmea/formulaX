import { expect, it } from 'vitest';
import { createFormulaEditor } from '../src/browser';
import { parseLatex } from '../src/kernel/latex/parse';
import { getChildRows } from '../src/kernel/nodes';
import { render as renderReadonly } from '../src/readonly';
import { createSvgView } from '../src/view/svg';

const metrics = {
  measureText: (text: string, { fontSize }: { fontSize: number }) => ({
    width: text.length * fontSize / 2,
    height: fontSize,
  }),
};

function render(source: string): SVGElement {
  const result = renderReadonly(source, { document, metrics, fontSize: 56 });
  if (!result.ok) throw new Error(JSON.stringify(result.diagnostics));
  return result.element;
}

it('keeps outer text and removes every kind of ink inside a phantom', () => {
  const svg = render(String.raw`a\phantom{\fcolorbox{red}{blue}{\(\frac{p}{q}\)}}b`);
  const hidden = svg.querySelector('[data-fx-command="phantom"]');
  expect(hidden?.childElementCount).toBe(0);
  expect([...svg.querySelectorAll('text')].map((text) => text.textContent)).toEqual(['a', 'b']);
  expect(svg.querySelector('line, path, rect')).toBeNull();
});

it('uses a negative viewport origin for a left lap and for a smashed upper half', () => {
  const left = render(String.raw`\mathllap{ab}c`);
  const smash = render(String.raw`\smash[t]{\frac{a}{b}}`);
  const [leftX, leftY, width] = left.getAttribute('viewBox')!.split(' ').map(Number);
  // Fixed metrics have no ink widths. Include the italic overhang beyond the logical lap.
  expect([leftX, leftY, width]).toEqual([-65, 0, 102]);
  expect(Number(smash.getAttribute('viewBox')!.split(' ')[1])).toBeLessThan(0);
  expect(smash.querySelector('[data-fx-role="frac-rule"]')).not.toBeNull();
});

it('only paints a concealed placeholder while its row is the editing target', () => {
  const parsed = parseLatex(String.raw`a\phantom{}b`);
  if (!parsed.ok) throw new Error(JSON.stringify(parsed.diagnostics));
  const { doc } = parsed;
  const body = getChildRows(doc.root.children[1])[0].row;
  const view = createSvgView(document, metrics);
  view.sync(doc, { rowId: doc.root.id, offset: 0 });
  const svg = view.getElement();
  expect(svg.querySelector('[data-fx-role="hidden-placeholder"]')).toBeNull();
  view.sync(doc, { rowId: body.id, offset: 0 });
  expect(svg.querySelector('[data-fx-role="hidden-placeholder"]')).not.toBeNull();
  expect(svg.querySelector('[data-fx-role="caret"]')).not.toBeNull();
  view.sync(doc, { rowId: doc.root.id, offset: 2 });
  expect(svg.querySelector('[data-fx-role="hidden-placeholder"]')).toBeNull();
  view.destroy();
});

it('keeps an inkless zero-width strut mountable', () => {
  const svg = render(String.raw`\mathstrut`);
  expect(Number(svg.getAttribute('width'))).toBeGreaterThan(0);
  expect(Number(svg.getAttribute('height'))).toBeGreaterThan(0);
  expect(svg.querySelector('text, path, line')).toBeNull();
});

it.each([
  { source: String.raw`\reflectbox{FJ}`, reversed: true },
  { source: String.raw`\reflectbox{\reflectbox{FJ}}`, reversed: false },
])('uses the same horizontal transform for hit testing and the caret in $source', ({ source, reversed }) => {
  const parsed = parseLatex(source);
  if (!parsed.ok) throw new Error(JSON.stringify(parsed.diagnostics));
  const { doc } = parsed;
  const outer = getChildRows(doc.root.children[0])[0].row;
  const body = reversed ? outer : getChildRows(outer.children[0])[0].row;
  const view = createSvgView(document, metrics, { fontSize: 56 });
  const svg = view.getElement();
  // jsdom has no SVG coordinate transforms. Expose one screen pixel per unit to exercise inverse placement.
  Object.defineProperty(svg, 'createSVGPoint', {
    value: () => ({ x: 0, y: 0, matrixTransform() { return this; } }),
  });
  Object.defineProperty(svg, 'getScreenCTM', { value: () => ({ inverse: () => ({}) }) });
  view.sync(doc, { rowId: body.id, offset: 0 });
  expect(svg.querySelectorAll('g[transform="translate(56 0) scale(-1 1)"]')).toHaveLength(reversed ? 1 : 2);
  expect(view.hitTest(2, 28)).toEqual({ rowId: body.id, offset: reversed ? 2 : 0 });
  expect(view.hitTest(54, 28)).toEqual({ rowId: body.id, offset: reversed ? 0 : 2 });
  expect(svg.querySelector('[data-fx-role="caret"]')?.getAttribute('x1')).toBe(reversed ? '56' : '0');
  view.destroy();
});

it('enters, crosses and exits a mirrored row from the visual side', () => {
  const host = document.createElement('div');
  document.body.appendChild(host);
  const editor = createFormulaEditor({ el: host, metrics });
  expect(editor.loadLatex(String.raw`\reflectbox{FJ}`)).toEqual({ ok: true });
  const input = host.querySelector('input')!;
  const rootRow = editor.getSelection()!.rowId;
  const mirrorRow = host.querySelector('[data-fx-command="reflectbox"] [data-fx-row-id]')!.getAttribute('data-fx-row-id');
  for (const [key, rowId, offset] of [
    ['ArrowLeft', mirrorRow, 0], ['ArrowLeft', mirrorRow, 1], ['ArrowLeft', mirrorRow, 2], ['ArrowLeft', rootRow, 0],
    ['ArrowRight', mirrorRow, 2], ['ArrowRight', mirrorRow, 1], ['ArrowRight', mirrorRow, 0], ['ArrowRight', rootRow, 1],
  ] as const) {
    input.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
    expect(editor.getSelection()).toEqual({ rowId, offset });
  }
  expect(editor.getLatex()).toBe(String.raw`\reflectbox{FJ}`);
  editor.destroy();
  host.remove();
});

it('navigates a diagram by positioned cells without changing their source order', () => {
  const parsed = parseLatex(String.raw`\begin{CD}A @= B\\ @| @|\\ C @= D\end{CD}`);
  if (!parsed.ok) throw new Error(JSON.stringify(parsed.diagnostics));
  const { doc } = parsed;
  const [a, b, c] = getChildRows(doc.root.children[0]).map(({ row }) => row.id);
  const view = createSvgView(document, metrics, { fontSize: 56 });
  view.sync(doc, { rowId: a, offset: 0 });
  expect(view.moveVisualLine({ rowId: a, offset: 0 }, 1)).toEqual({ rowId: c, offset: 0 });
  expect(view.moveVisualLine({ rowId: c, offset: 1 }, -1)).toEqual({ rowId: a, offset: 1 });
  expect(view.moveDiagramHorizontal({ rowId: a, offset: 1 }, 1)).toEqual({ rowId: b, offset: 0 });
  expect(view.moveDiagramHorizontal({ rowId: a, offset: 0 }, -1)).toEqual({ rowId: doc.root.id, offset: 0 });
  expect(view.moveDiagramHorizontal({ rowId: a, offset: 0 }, 1)).toBeNull();
  view.destroy();
});
