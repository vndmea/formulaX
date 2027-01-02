import { expect, test } from 'vitest';
import { createKernelSession, parseLatex } from '../src/index';
import { layoutFormula } from '../src/layout/layout';
import type { FormulaMetrics } from '../src/layout/types';

const metrics: FormulaMetrics = {
  measureText: (value, style) => ({ width: value.length * style.fontSize / 2, height: style.fontSize }),
};

function layout(source: string) {
  const parsed = parseLatex(source);
  if (!parsed.ok) throw new Error('Invalid test formula: ' + source);
  return layoutFormula(parsed.doc, metrics);
}

test.each([
  ['superscript', '{}^{}a', 'x^{}a'],
  ['subscript', '{}_{}a', 'x_{}a'],
  ['both scripts', '{}_{}^{}a', 'x_{}^{}a'],
  ['radical', String.raw`\sqrt{}a`, String.raw`\sqrt{x}a`],
  ['overset', String.raw`\overset{}{}a`, String.raw`\overset{}{x}a`],
  ['underset', String.raw`\underset{}{}a`, String.raw`\underset{}{x}a`],
  ['delimiters', String.raw`\left(\right)a`, String.raw`\left(x\right)a`],
  ['box', String.raw`\boxed{}a`, String.raw`\boxed{x}a`],
])('the text following an empty %s keeps its baseline on fill', (_kind, empty, filled) => {
  const before = layout(empty);
  const after = layout(filled);
  const beforeText = before.root.children!.at(-1)!;
  const afterText = after.root.children!.at(-1)!;
  expect(beforeText.text).toBe('a');
  expect(afterText.text).toBe('a');
  expect(beforeText.y).toBeCloseTo(afterText.y);
  expect(before.height).toBeCloseTo(after.height);
});

test('clearing the root resets its width even while old numbering metadata is present', () => {
  const editor = createKernelSession();
  const fresh = layoutFormula(editor.getDoc(), metrics, { maxWidth: 500 });
  const loaded = editor.loadLatex(String.raw`\Huge x+y+z+w\tag{previous}`);
  expect(loaded.ok).toBe(true);
  editor.selectAll();
  expect(editor.deleteBackward()).toBe(true);
  expect(editor.getDoc().root.children).toHaveLength(0);
  const cleared = layoutFormula(editor.getDoc(), metrics, {
    maxWidth: 500,
    numbered: true,
    numberingLabels: [{ kind: 'auto', number: 1, rowIndex: 0, text: '(1)' }],
  });
  expect(cleared.width).toBe(fresh.width);
  expect(cleared.height).toBe(fresh.height);
  expect(cleared.root.children?.map((box) => box.kind)).toEqual(['placeholder']);
});
