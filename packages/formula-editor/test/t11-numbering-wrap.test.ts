import { expect, it, vi } from 'vitest';
import { parseLatex, serializeFormulaDoc } from '../src/index';
import { layoutFormula } from '../src/layout/layout';
import { computeFormulaNumbering, createNumberingCoordinator } from '../src/numbering';
import type { FormulaMetrics } from '../src/layout/types';

const block = (id: string, latex: string, numbered?: boolean) => ({ id, latex, display: 'block' as const, numbered });
const metrics: FormulaMetrics = {
  measureText: (text, { fontSize }) => ({ width: [...text].length * fontSize / 2, height: fontSize }),
};

function parse(latex: string) {
  const outcome = parseLatex(latex);
  if (!outcome.ok) throw new Error(JSON.stringify(outcome.diagnostics));
  return outcome.doc;
}

it('counts logical rows by policy and leaves explicit tags out of the sequence', () => {
  const rows = '\\begin{align}a&=1\\\\b&=2\\notag\\\\c&=3\\tag{Q}\\\\d&=4\\end{align}';
  const items = [block('a', 'a=1'), { ...block('i', 'i=5'), display: 'inline' as const },
    block('off', 'x\\tag{X}', false), block('rows', rows), block('last', 'z=9')];
  const formatNumber = (n: number) => n === 3 ? 'Eq {n}/{n}' : 'Eq ' + n;
  const single = computeFormulaNumbering(items, { startNumber: 3, formatNumber });
  expect(single.entries.map((entry) => entry.labels.map((label) => label.text)))
    .toEqual([['Eq 3/3'], [], [], ['(Q)'], ['Eq 4']]);
  const perRow = computeFormulaNumbering(items, { startNumber: 3, mode: 'rows' });
  expect(perRow.entries.map((entry) => entry.labels.map((label) => [label.rowIndex, label.text])))
    .toEqual([[[0, '(3)']], [], [], [[0, '(4)'], [2, '(Q)'], [3, '(5)']], [[0, '(6)']]]);
  expect(perRow.nextNumber).toBe(7);
});

it('keeps invalid and duplicate data from consuming or reusing sequence values', () => {
  const onError = vi.fn();
  const result = computeFormulaNumbering([
    block('dupe', 'x'), block('dupe', 'y'), block('bad-id?', 'z'), block('bad', '\\frac{'),
    block('one', 'a'), block('over', 'b'), block('tag', 'c\\tag*{end}'),
  ], { startNumber: Number.MAX_SAFE_INTEGER, onError, formatNumber: () => { throw Error('format'); } });
  expect(result.entries.map(({ id, consumed, primary }) => [id, consumed, primary?.text]))
    .toEqual([['bad', 0, undefined], ['one', 1, '(9007199254740991)'], ['over', 0, undefined], ['tag', 0, 'end']]);
  expect(result.nextNumber).toBeNull();
  expect(onError.mock.calls.map(([error]) => error.code))
    .toEqual(['duplicate-id', 'invalid-id', 'invalid-latex', 'number-format', 'sequence-overflow']);
});

it('publishes coherent snapshots, coalesces reentry and suppresses unchanged numbering events', () => {
  const history: string[] = [];
  const onError = vi.fn();
  const coordinator = createNumberingCoordinator({
    onError,
    onMount: (item) => history.push('mount:' + item.id),
    onUnmount: (item) => history.push('unmount:' + item.id),
    onNumberingChange: (change) => {
      history.push('change:' + change.changedIds.join(','));
      expect(coordinator.getSnapshot()).toBe(change.current);
      if (change.current.entries[0]?.id === 'a') {
        coordinator.setFormulas([block('discard', 'x')]);
        coordinator.setFormulas([block('b', 'x')]);
        throw Error('listener failed');
      }
    },
  });
  coordinator.setFormulas([block('a', 'x')]);
  expect(history).toEqual(['mount:a', 'change:a', 'unmount:a', 'mount:b', 'change:b,a']);
  const stable = coordinator.getSnapshot();
  coordinator.setFormulas([block('b', 'y+z')]);
  expect(coordinator.getSnapshot()).toBe(stable);
  expect(onError).toHaveBeenCalledWith({ code: 'callback', id: undefined });
  coordinator.destroy();
  coordinator.destroy();
  expect(history.at(-1)).toBe('unmount:b');
  expect(coordinator.getSnapshot().entries).toEqual([]);
});

it('wraps a tagged equation without changing its source and anchors the tag to the final fragment', () => {
  const latex = 'a+b+c+\\frac{x}{y}+\\sqrt{z}+d+e\\tag{A}';
  const doc = parse(latex);
  const layout = layoutFormula(doc, metrics, { fontSize: 20, maxWidth: 91, wrap: { continuationIndent: 7 } });
  const wide = layoutFormula(doc, metrics, { fontSize: 20, maxWidth: 700 });
  expect(layout.lines.length).toBeGreaterThan(1);
  expect(wide.lines).toHaveLength(1);
  const anchor = layout.numberingGeometry?.rows[0];
  const finalLine = layout.lines.at(-1)!;
  expect(anchor?.baseline).toBeGreaterThan(finalLine.y);
  expect(anchor?.baseline).toBeLessThanOrEqual(finalLine.y + finalLine.height);
  expect(anchor?.labelLeft).not.toBeNull();
  expect(serializeFormulaDoc(doc)).toBe(latex);
  expect(layoutFormula(doc, metrics, { fontSize: 20, maxWidth: 91, wrap: false }).lines).toHaveLength(1);
});

it('retains an oversized delimiter group as one unit', () => {
  const doc = parse('u+v+(abcdef)+x+y');
  const layout = layoutFormula(doc, metrics, { maxWidth: 55, fontSize: 20 });
  const group = doc.root.children.findIndex((node) => node.type === 'delimiters');
  expect(layout.width).toBeGreaterThan(55);
  expect(group).toBeGreaterThan(0);
  expect(layout.lines.some(({ start, end }) => start === group - 1 && end === group + 1)).toBe(true);
});
it('uses only named colors and hex colors for numbering leaders', () => {
  const doc = parse('x');
  const colors = ['notacolor', 'inherit', 'url(#paint)', '#12345', '#123456x',
    'RebeccaPurple', 'lightgrey', 'transparent', 'currentColor', '#abc', '#abcd', '#123456', '#12345678'];
  const fills = colors.map((color) => layoutFormula(doc, metrics, {
    display: 'block', numbered: true, maxWidth: 300, leader: { char: '.', color },
  }).root.children?.find((box) => box.kind === 'numberingLeader')?.fill);
  expect(fills).toEqual([...Array<string>(5).fill('currentColor'), ...colors.slice(5)]);
});
