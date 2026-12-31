import { describe, expect, it } from 'vitest';
import { createKernelSession, parseLatex, serializeFormulaDoc } from '../src/index';
import { layoutFormula } from '../src/layout/layout';
import type { FormulaMetrics } from '../src/layout/types';

const fontSize = 56;
const metrics: FormulaMetrics = {
  measureText: (text, style) => ({ width: text.length * style.fontSize / 2, height: style.fontSize }),
};

function read(source: string) {
  const result = parseLatex(source);
  if (!result.ok) throw Error(source + ' ' + JSON.stringify(result.diagnostics));
  return result.doc;
}

function layout(source: string, maxWidth?: number) {
  return layoutFormula(read(source), metrics, { fontSize, maxWidth });
}

describe('vertical and mirrored boxes', () => {
  it.each([
    ['\\hbox a', '\\hbox{a}'],
    ['\\hbox{a $x$ b}', '\\hbox{a \\(x\\) b}'],
    ['\\hbox{\\textbf{a $x$} b}', '\\hbox{\\textbf{a \\(x\\)} b}'],
    ['\\text{\\hbox{a \\$ b}}', '\\text{\\hbox{a \\$ b}}'],
    ['\\raisebox{-.25em}{x}', '\\raisebox{-0.25em}{x}'],
    ['\\raisebox1em{x}', '\\raisebox{1em}{x}'],
    ['\\raisebox{}{x}', '\\raisebox{0pt}{x}'],
    ['\\raisebox{+01.20em}x', '\\raisebox{1.2em}{x}'],
    ['\\vcenter x', '\\vcenter{x}'],
    ['\\reflectbox a', '\\reflectbox{a}'],
    ['\\mathreflectbox{x\\rightarrow y}', '\\mathreflectbox{x\\rightarrow y}'],
  ])('%s stabilizes on save and reopen', (source, expected) => {
    const session = createKernelSession();
    expect(session.loadLatex(source)).toEqual({ ok: true });
    expect(session.save()).toEqual({ ok: true, latex: expected });
    expect(serializeFormulaDoc(read(expected))).toBe(expected);
  });

  it.each([
    ['\\raisebox{1em}[2em]{x}', 'invalid-character', 14],
    ['\\raisebox{2qq}{x}', 'invalid-character', 11],
    ['\\raisebox{1em}', 'unclosed-group', 14],
    ['\\hbox{a $x}', 'unclosed-group', 10],
    ['\\hbox{a \\(x}', 'unclosed-group', 11],
    ['\\text{a\\vcenter{x}b}', 'unsupported-command', 7],
    ['\\text{a\\mathreflectbox{x}b}', 'unsupported-command', 7],
    ['\\text{\\hbox{$x$} $y$}', 'invalid-character', 17],
  ])('reports precise diagnostics for %s', (source, type, position) => {
    expect(parseLatex(source)).toMatchObject({ ok: false, diagnostics: [{ type, position }] });
  });

  it('measures actual offsets of the same text style and keeps the command advance', () => {
    for (const [distance, pixels] of [['0em', 0], ['.25em', 14], ['-.75em', -42]] as const) {
      const [plain, shifted] = layout('\\hbox{x}\\raisebox{' + distance + '}{x}').root.children!;
      const text = plain.children![0].children![0];
      const raised = shifted.children![0].children![0];
      expect(text.y - raised.y).toBeCloseTo(pixels, 7);
      expect(shifted.width).toBe(plain.width);
      expect(shifted.paintOverflow).toBe(true);
    }
  });

  it('centers an asymmetric body on the fraction alignment line, below the existing arrow shaft', () => {
    const [frac, arrow, centered] = layout('\\frac{g}{y}\\xrightarrow{x}\\vcenter{\\frac{\\sqrt{x}}{\\frac{g}{y}}}').root.children!;
    const body = centered.children![0];
    const shaftY = Number(arrow.marks![0].path.split(' ')[2]);
    expect(body.y + body.height / 2).toBeCloseTo(frac.ruleY! + 0.5, 7);
    expect(body.y + body.height / 2 - (arrow.y + shaftY)).toBeCloseTo(14, 7);
  });

  it('keeps box dimensions and source sequence when reflecting a row', () => {
    const [plain] = layout('\\hbox{FJg}').root.children!;
    const [reflected] = layout('\\reflectbox{FJg}').root.children!;
    expect(reflected).toMatchObject({ width: plain.width, height: plain.height, mirrorX: true });
    expect(reflected.children![0].children!.map((child) => child.text)).toEqual(['F', 'J', 'g']);
    expect(serializeFormulaDoc(read('\\reflectbox{\\reflectbox{FJg}}'))).toBe('\\reflectbox{\\reflectbox{FJg}}');
  });
});

describe('soft break control', () => {
  const endpoints = (source: string, width?: number) => layout(source, width).lines.map(({ start, end }) => [start, end]);

  it('retains control spelling and ignores its empty box for inline math spacing', () => {
    const source = 'a\\mathbin{+}\\allowbreak b\\nobreak c';
    const controlled = layout(source).root.children!.filter((box) => box.kind !== 'breakControl');
    const baseline = layout('a\\mathbin{+}bc').root.children!;
    expect(controlled.map(({ x, y }) => [x, y])).toEqual(baseline.map(({ x, y }) => [x, y]));
    expect(serializeFormulaDoc(read(source))).toBe(source);
    expect(parseLatex('\\text{a\\allowbreak b}')).toMatchObject({
      ok: false, diagnostics: [{ type: 'unsupported-command', position: 7 }],
    });
    expect(serializeFormulaDoc(read('\\text{\\(a\\nobreak b\\)}'))).toBe('\\text{\\(a\\nobreak b\\)}');
  });

  it('uses the latest allowed boundary when the current run overflows', () => {
    // T11: reserve continuation indent after the same explicit break.
    expect(endpoints('a\\allowbreak bcdef', 90)).toEqual([[0, 2], [2, 4], [4, 6], [6, 7]]);
    expect(endpoints('a\\allowbreak b\\allowbreak cde', 90)).toEqual([[0, 4], [4, 6], [6, 7]]);
    expect(endpoints('a\\allowbreak bcdef', Infinity)).toEqual([[0, 7]]);
  });

  it('joins a forbidden chain and keeps explicit glue on the left', () => {
    expect(endpoints('ab\\nobreak c\\nobreak de', 56)).toEqual([[0, 1], [1, 6], [6, 7]]);
    expect(endpoints('a\\nobreak\\quad bc', 56)).toEqual([[0, 4], [4, 5]]);
    expect(endpoints('a\\allowbreak\\nobreak bcd', 90)).toEqual([[0, 5], [5, 6]]);
    expect(endpoints('a\\nobreak\\allowbreak bcd', 90)).toEqual([[0, 5], [5, 6]]);
    expect(endpoints('a\\nobreak\\\\b', 56)).toEqual([[0, 2], [3, 4]]);
  });
});
