import { expect, it } from 'vitest';
import { parseLatex } from '../src/kernel/latex/parse';
import { getChildRows } from '../src/kernel/nodes';
import { renderFormula } from '../src/readonly';
import { createSvgView } from '../src/view/svg';

const metrics = {
  measureText: (text: string, { fontSize }: { fontSize: number }) => ({
    width: text.length * fontSize / 2,
    height: fontSize,
  }),
};

function render(source: string): SVGElement {
  const result = renderFormula(source, { document, metrics, fontSize: 56 });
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
  expect([leftX, leftY, width]).toEqual([-56, 0, 84]);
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
