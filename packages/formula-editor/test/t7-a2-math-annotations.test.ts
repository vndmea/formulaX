import { describe, expect, it } from 'vitest';
import { createKernelSession, parseLatex, serializeFormulaDoc } from '../src/index';
import { layoutFormula } from '../src/layout/layout';
import type { FormulaMetrics } from '../src/layout/types';

const fontSize = 56;
const metrics: FormulaMetrics = {
  measureText: (value, style) => ({ width: Array.from(value).length * style.fontSize / 2, height: style.fontSize }),
};

function parse(source: string) {
  const result = parseLatex(source);
  if (!result.ok) throw new Error(source + ' ' + JSON.stringify(result.diagnostics));
  return result.doc;
}

function boxes(source: string, measure = metrics) {
  return layoutFormula(parse(source), measure, { fontSize }).root.children!;
}

describe.each(['boxed', 'cancel', 'bcancel', 'xcancel', 'angl', 'phase'])('math annotation %s', (name) => {
  const command = '\\' + name;
  it('retains the command and slots, and wraps a bare atom on save', () => {
    const [node] = parse(command + ' n').root.children;
    expect(node).toMatchObject({ type: 'mathAnnotation', command: name });
    expect(serializeFormulaDoc(parse(command + ' n'))).toBe(command + '{n}');
    const session = createKernelSession();
    expect(session.loadLatex(command + '{}').ok).toBe(true);
    expect(session.save()).toMatchObject({ ok: false, reason: 'incomplete' });
    expect(parseLatex('\\text{' + command + '{n}}')).toMatchObject({
      ok: false, diagnostics: [{ type: 'unsupported-command', position: 6 }],
    });
  });

  it('preserves the body alignment and measures the stroke inside the node', () => {
    const [x, annotated, y] = boxes('x' + command + '{n}y');
    const [body] = annotated.children!;
    expect(body.children![0].y + body.children![0].height / 2).toBeCloseTo(x.y + x.height / 2, 7);
    expect(x.y).toBe(y.y);
    expect(annotated.marks).toHaveLength(1);
    expect(annotated.marks![0]).toMatchObject({ role: name, strokeWidth: fontSize * 0.04 });
    expect(annotated.marks![0].path).not.toMatch(/NaN|Infinity/);
    const increase = name === 'boxed' ? .68 : name === 'phase' ? undefined : .12;
    if (increase !== undefined) expect(annotated.width - body.width).toBeCloseTo(fontSize * increase, 7);
  });
});

it('keeps the actuarial shorthand opaque while giving its argument a text slot', () => {
  const [shorthand, longhand] = ['\\angln', '\\angl{n}'].map((source) => boxes(source)[0]);
  expect(shorthand.width).toBe(longhand.width);
  expect(shorthand.height).toBe(longhand.height);
  expect(shorthand.marks![0].path).toBe(longhand.marks![0].path);
  expect(serializeFormulaDoc(parse('\\angln n'))).toBe('\\angln n');
  expect(serializeFormulaDoc(parse('\\angln{p}_i'))).toBe('\\angln p_{i}');
  const session = createKernelSession();
  expect(session.loadLatex('\\angl{a+b}')).toEqual({ ok: true });
  const [node] = session.getDoc().root.children;
  if (node.type !== 'mathAnnotation' || node.command !== 'angl') throw new Error('expected actuarial annotation');
  session.setCaret(node.body.id, 3);
  expect(session.insertText('+c')).toBe(true);
  expect(session.pasteLatex('+d')).toEqual({ ok: true });
  expect(session.save()).toEqual({ ok: true, latex: '\\angl{a+b+c+d}' });
  expect(serializeFormulaDoc(parse('\\angl{\\(\\frac{a}{b}\\)}'))).toBe('\\angl{\\(\\frac{a}{b}\\)}');
  expect(parseLatex('\\text{a+b}')).toMatchObject({ ok: false });
});

describe('rule', () => {
  it.each([
    ['\\rule1em2pt', '\\rule{1em}{2pt}'],
    ['\\rule1em{2pt}', '\\rule{1em}{2pt}'],
    ['\\rule{1em}2pt', '\\rule{1em}{2pt}'],
    ['\\rule{}{}', '\\rule{0pt}{0pt}'],
    ['\\rule[.25ex]{+01.00em}{00.5em}', '\\rule[0.25ex]{1em}{0.5em}'],
    ['\\def\\L{2pt}\\rule{\\L}{1em}', '\\rule{2pt}{1em}'],
    ['\\text{a\\rule[-.2em]{1px}{1mu}b}', '\\text{a\\rule[-0.2em]{1px}{1mu}b}'],
  ])('normalizes %s', (source, canonical) => {
    expect(serializeFormulaDoc(parse(source))).toBe(canonical);
    expect(serializeFormulaDoc(parse(canonical))).toBe(canonical);
  });

  it.each([
    ['\\text{😀\\rule{2qq}{1pt}}', 6],
    ['\\text{\\verb|😀|\\rule{2qq}{1pt}}', 22],
    ['\\rule{-1em}{2pt}', 6],
    ['\\rule[]{1em}{2pt}', 6],
    ['\\rule{1em}{-1px}', 11],
  ])('reports the first source diagnostic at UTF-16 position for %s', (source, position) => {
    expect(parseLatex(source)).toMatchObject({
      ok: false, diagnostics: [{ type: 'invalid-character', position }],
    });
  });

  it('uses the effective alphabetic offset without changing neighboring letters', () => {
    for (const offset of [undefined, 12, 19]) {
      const measure = { ...metrics, measureBaselineOffset: () => offset };
      const [left, rule, right] = boxes('x\\rule{1em}{.2em}x', measure);
      const numbers = rule.marks![0].path.split(' ');
      const bottom = Number(numbers[numbers.indexOf('V') + 1]);
      const baseline = left.y + left.height / 2 + (offset ?? 14) + 5.6;
      expect(rule.y + bottom).toBeCloseTo(baseline, 7);
      expect(rule.width).toBe(fontSize);
      expect(left.y).toBe(right.y);
    }
  });

  it.each(['\\rule{0pt}{1em}', '\\rule{1em}{0pt}', '\\rule{}{}'])('omits degenerate paint for %s', (source) => {
    const [rule] = boxes(source);
    expect(rule.kind).toBe('rule');
    expect(rule.marks).toBeUndefined();
    expect(Number.isFinite(rule.height)).toBe(true);
  });
});
