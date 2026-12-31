import { describe, expect, it } from 'vitest';
import { createNodeId } from '../src/kernel/ids';
import { createKernelSession } from '../src/kernel/session';
import { parseBoundedLatex, parseLatex } from '../src/kernel/latex/parse';

function expectLimit(source: string): void {
  expect(parseBoundedLatex(source)).toMatchObject({
    ok: false, diagnostics: [{ type: 'macro-expansion-limit' }],
  });
}

describe('MathML conversion kernel budgets', () => {
  it('preserves the live node ID sequence across conversion', () => {
    const previous = Number(createNodeId('probe').split('-')[1]);
    expect(parseBoundedLatex('\\frac{x}{\\sqrt{2}}')).toMatchObject({ ok: true });
    expect(createNodeId('probe')).toBe('probe-' + String(previous + 1));
  });

  it('checks the source UTF-8 length before parsing', () => {
    const limit = 32 * 1024;
    expect(parseBoundedLatex(' '.repeat(limit - 1) + 'x').ok).toBe(true);
    expectLimit(' '.repeat(limit) + 'x');
    const comment = '%' + '中'.repeat(10922);
    expectLimit(comment + '\nx');
    expect(parseLatex(comment + '\nx').ok).toBe(true);
  });

  it('rejects excessively deep math and text without affecting normal formulas', () => {
    expect(parseBoundedLatex('{'.repeat(30) + 'x' + '}'.repeat(30)).ok).toBe(true);
    expectLimit('{'.repeat(31) + 'x' + '}'.repeat(31));
    expectLimit('\\text{' + '{'.repeat(65) + 'text' + '}'.repeat(66));
  });

  it('preserves the explicit empty base of an editable Office prescript', () => {
    const session = createKernelSession();
    expect(session.pasteLatex('{}_{b}^{a}x').ok).toBe(true);
    expect(session.save()).toEqual({ ok: true, latex: '{}_{b}^{a}x' });
    expect(session.loadLatex('x_{}').ok).toBe(true);
    expect(session.save()).toMatchObject({ ok: false, reason: 'incomplete' });
  });

  it('limits the number of nodes allocated for conversion', () => {
    expect(parseBoundedLatex('x'.repeat(8190)).ok).toBe(true);
    expectLimit('x'.repeat(8191));
    expect(parseLatex('x'.repeat(8191)).ok).toBe(true);
  });
});
