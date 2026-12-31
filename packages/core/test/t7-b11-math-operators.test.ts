import { describe, expect, it } from 'vitest';
import { createKernelSession, parseLatex, serializeFormulaDoc } from '../src/index';
import { getBigOperator } from '../src/kernel/symbols';
import { layoutFormula } from '../src/layout/layout';
import { mathClassOfNode } from '../src/layout/spacing';
import type { FormulaLayoutBox, FormulaMetrics } from '../src/layout/types';
import { t7b11Functions, t7b11LimitOperators } from './t7-b11-math-operators.cases';

const metrics: FormulaMetrics = {
  measureText: (text, style) => ({ width: text.length * style.fontSize / 2, height: style.fontSize }),
};

function parse(source: string) {
  const parsed = parseLatex(source);
  if (!parsed.ok) {
    throw new Error(JSON.stringify(parsed.diagnostics));
  }
  return parsed.doc;
}

function layout(source: string) {
  return layoutFormula(parse(source), metrics, { fontSize: 32 }).root.children!;
}

function gaps([left, operator, right]: FormulaLayoutBox[]) {
  return [operator.x - left.x - left.width, right.x - operator.x - operator.width];
}

function expectRoundTrip(source: string, canonical = source) {
  const session = createKernelSession();
  expect(session.loadLatex(source)).toEqual({ ok: true });
  expect(session.save()).toEqual({ ok: true, latex: canonical });
  expect(session.loadLatex(canonical)).toEqual({ ok: true });
  expect(session.save()).toEqual({ ok: true, latex: canonical });
  return session.getDoc();
}

const cases = [
  ...t7b11Functions.map((command) => ({ command, type: 'function' as const })),
  ...t7b11LimitOperators.map((command) => ({ command, type: 'operator' as const })),
];

describe('T7-B11 named math operators', () => {
  it.each(cases)('imports \\$command as one upright $type with op spacing', ({ command, type }) => {
    const source = 'a\\' + command + ' x';
    const { root } = expectRoundTrip(source);
    expect(root.children).toHaveLength(3);
    const node = root.children[1];
    expect(node).toMatchObject(type === 'function' ? { type, name: command } : { type, command });
    expect(mathClassOfNode(node)).toBe('op');

    const boxes = layout(source);
    const [leftGap, rightGap] = gaps(boxes);
    const [referenceLeft, referenceRight] = gaps(layout('a\\sin x'));
    expect(Math.abs(leftGap - referenceLeft)).toBeLessThanOrEqual(0.01);
    expect(Math.abs(rightGap - referenceRight)).toBeLessThanOrEqual(0.01);
    const name = type === 'function' ? boxes[1] : boxes[1].children![0];
    expect(name).toMatchObject({ text: command, fontStyle: 'normal', fontSize: 32 });
    expect(boxes[2]).toMatchObject({ text: 'x', fontStyle: 'italic' });
  });

  it.each(t7b11Functions)('keeps both scripts to the right of \\%s', (command) => {
    for (const [role, marker, value] of [['sup', '^', '2'], ['sub', '_', 'a']] as const) {
      const source = '\\' + command + marker + value + ' x';
      const canonical = '\\' + command + marker + '{' + value + '}x';
      const { root } = expectRoundTrip(source, canonical);
      expect(root.children[0]).toMatchObject({
        type: 'scripts',
        [role]: { children: [{ type: 'symbol', value }] },
      });
      const [base, script] = layout(canonical)[0].children!;
      expect(base.children).toMatchObject([{ kind: 'function', text: command }]);
      expect(script.x).toBeGreaterThan(base.x + base.width);
    }
  });

  it.each(t7b11LimitOperators)('stacks \\%s limits by default and preserves explicit overrides', (command) => {
    expect(getBigOperator(command)).toMatchObject({ glyph: command, limitsMode: 'under-over', glyphScale: 1 });

    for (const modifier of ['', 'limits', 'nolimits'] as const) {
      const source = '\\' + command + (modifier ? '\\' + modifier : '') + '_{i=1}^{n}x';
      const { root } = expectRoundTrip(source);
      expect(root.children[0]).toMatchObject({
        type: 'operator',
        command,
        sub: { children: [{ value: 'i' }, { value: '=' }, { value: '1' }] },
        sup: { children: [{ value: 'n' }] },
      });
      const node = root.children[0];
      expect(node.type === 'operator' && node.limits).toBe(modifier || undefined);
      const [name, lower, upper] = layout(source)[0].children!;
      expect(name).toMatchObject({ text: command, fontSize: 32, fontStyle: 'normal' });
      expect(upper.y).toBeLessThan(name.y + name.height / 2);
      expect(lower.y).toBeGreaterThan(name.y + name.height / 2);
      if (modifier === 'nolimits') {
        expect(lower.x).toBeGreaterThan(name.x + name.width);
        expect(upper.x).toBe(lower.x);
      } else {
        expect(upper.y + upper.height).toBeLessThan(name.y);
        expect(lower.y).toBeGreaterThan(name.y + name.height);
        expect(lower.x + lower.width / 2).toBeCloseTo(name.x + name.width / 2, 2);
        expect(upper.x + upper.width / 2).toBeCloseTo(name.x + name.width / 2, 2);
      }
    }
  });

  it.each(['arccos', 'arg', 'hom'])('normalizes operatorname{%s} to its registered function spelling', (command) => {
    const named = 'a\\operatorname{' + command + '}x';
    const registered = 'a\\' + command + ' x';
    expect(serializeFormulaDoc(parse(named))).toBe(registered);
    expect(gaps(layout(named))).toEqual(gaps(layout(registered)));
  });

  it.each(['det', 'Pr'])('renders bare operatorname{%s} with the same name and spacing', (command) => {
    const named = 'a\\operatorname{' + command + '}x';
    const registered = 'a\\' + command + ' x';
    const [leftGap, rightGap] = gaps(layout(registered));
    expect(gaps(layout(named))).toEqual([leftGap, rightGap]);
    expect(layout(named)[1]).toMatchObject({ text: command, fontStyle: 'normal' });
    expect(serializeFormulaDoc(parse(named))).toBe(named);
  });
});
