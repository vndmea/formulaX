import { describe, expect, it } from 'vitest';
import { createKernelSession } from '../src/index';
import type { FormulaDoc } from '../src/kernel/types';
import { layoutFormula } from '../src/layout/layout';
import { mathClassOfNode } from '../src/layout/spacing';
import type { FormulaLayoutBox, FormulaMetrics } from '../src/layout/types';
import { registerLiteralRejectionTests } from './symbol-atom-tests';
import { t7b12Operators } from './t7-b12-big-operators.cases';

const fontSize = 32;
const metrics: FormulaMetrics = {
  measureText: (text, style) => ({ width: text.length * style.fontSize / 2, height: style.fontSize }),
};

function roundTrip(source: string) {
  const session = createKernelSession();
  expect(session.loadLatex(source)).toEqual({ ok: true });
  expect(session.save()).toEqual({ ok: true, latex: source });
  const reopened = createKernelSession();
  expect(reopened.loadLatex(source)).toEqual({ ok: true });
  expect(reopened.save()).toEqual({ ok: true, latex: source });
  return reopened.getDoc();
}

function boxes(doc: FormulaDoc) {
  return layoutFormula(doc, metrics, { fontSize }).root.children!;
}

function gaps([left, base, right]: FormulaLayoutBox[]) {
  return [base.x - left.x - left.width, right.x - base.x - base.width];
}

function assertLimitPlacement(base: FormulaLayoutBox, stacked: boolean) {
  const [glyph, lower, upper] = base.children!;
  if (stacked) {
    expect(upper.y + upper.height).toBeLessThan(glyph.y);
    expect(lower.y).toBeGreaterThan(glyph.y + glyph.height);
    expect(lower.x + lower.width / 2).toBeCloseTo(glyph.x + glyph.width / 2, 2);
    expect(upper.x + upper.width / 2).toBeCloseTo(glyph.x + glyph.width / 2, 2);
  } else {
    expect(lower.x).toBeGreaterThan(glyph.x + glyph.width);
    expect(upper.x).toBe(lower.x);
    expect(upper.y).toBeLessThan(glyph.y + glyph.height / 2);
    expect(lower.y).toBeGreaterThan(glyph.y + glyph.height / 2);
  }
}

describe('T7-B12 big math operators', () => {
  it.each(t7b12Operators)('imports \\%s with op spacing, the registered glyph and limit placement', (command, glyph, mode, scale) => {
    const [referenceLeft, referenceRight] = gaps(boxes(roundTrip('a\\sum_{i=1}^{n}x')));
    for (const modifier of ['', 'limits', 'nolimits'] as const) {
      const spelling = '\\' + command + (modifier ? '\\' + modifier : '');
      const doc = roundTrip('a' + spelling + '_{i=1}^{n}x');
      expect(doc.root.children).toHaveLength(3);
      const node = doc.root.children[1];
      expect(node).toMatchObject({
        type: 'operator',
        command,
        sub: { children: [{ value: 'i' }, { value: '=' }, { value: '1' }] },
        sup: { children: [{ value: 'n' }] },
      });
      expect(node.type === 'operator' && node.limits).toBe(modifier || undefined);
      expect(mathClassOfNode(node)).toBe('op');
      const layout = boxes(doc);
      const [left, right] = gaps(layout);
      expect(Math.abs(left - referenceLeft)).toBeLessThanOrEqual(0.01);
      expect(Math.abs(right - referenceRight)).toBeLessThanOrEqual(0.01);
      expect(layout[1].children![0]).toMatchObject({ text: glyph, fontSize: fontSize * scale, fontStyle: 'normal' });
      assertLimitPlacement(layout[1], modifier === 'limits' || (modifier === '' && mode === 'under-over'));
    }
  });

  it('preserves three spellings and separate limit modes for U+222B', () => {
    const doc = roundTrip('a\\int_{i=1}^{n}b\\intop_{i=1}^{n}c\\smallint_{i=1}^{n}d');
    const layout = boxes(doc);
    for (const [index, command, stacked, scale] of [
      [1, 'int', false, 1], [3, 'intop', true, 1], [5, 'smallint', true, 0.85],
    ] as const) {
      expect(doc.root.children[index]).toMatchObject({ type: 'operator', command });
      expect(layout[index].children![0]).toMatchObject({ text: '\u222B', fontSize: fontSize * scale }); // U+222B
      assertLimitPlacement(layout[index], stacked);
    }
  });

  registerLiteralRejectionTests(t7b12Operators
    .filter(([name]) => name !== 'smallint')
    .map(([name, glyph]) => [name, glyph]));
});
