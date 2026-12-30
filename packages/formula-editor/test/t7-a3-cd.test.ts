import { describe, expect, it } from 'vitest';
import { createKernelSession, parseLatex, serializeFormulaDoc } from '../src/index';
import { cdChildRows } from '../src/kernel/cd';
import { layoutFormula } from '../src/layout/layout';
import type { FormulaLayoutBox, FormulaMetrics } from '../src/layout/types';

const F = 56;
const metrics: FormulaMetrics = {
  measureText: (text, style) => ({ width: Array.from(text).length * style.fontSize / 2, height: style.fontSize }),
};
const cd = (body: string) => '\\begin{CD}' + body + '\\end{CD}';

function parse(source: string) {
  const result = parseLatex(source);
  if (!result.ok) throw new Error(source + ' ' + JSON.stringify(result.diagnostics));
  return result.doc;
}

function measure(source: string, displayMode = true) {
  return layoutFormula(parse(source), metrics, { fontSize: F, displayMode }, true).root.children!;
}

function center(box: FormulaLayoutBox): number {
  return box.x + box.width / 2;
}

describe('CD syntax, source diagnostics and editor slots', () => {
  it.each([
    ['', ''], ['A', 'A'], ['A @>>> B', 'A@>>>B'], ['A @<{x<y}<< B', 'A@<{x<y}<<B'],
    ['A @>\\text{\\verb|>|}>> B', 'A@>\\text{\\verb|>|}>>B'],
    ['A @>>> B\\cr @VgVyV @AyAgA & C @= D', 'A@>>>B\\cr@VgVyV@AyAgA&C@=D'],
    ['A @. B\\\\ @| @. \\\\ C', 'A@.B\\\\@|@.\\\\C'],
    ['A @>>> B\\\\', 'A@>>>B'], ['A \\\\ \\\\ {[}', 'A\\\\\\\\{[}'],
    ['A @>{\\begin{matrix}x>y\\end{matrix}}>> B', 'A@>{\\begin{matrix}x>y\\end{matrix}}>>B'],
  ])('round-trips protected labels and row spellings for %s', (body, expectedBody) => {
    const expected = cd(expectedBody);
    expect(serializeFormulaDoc(parse(cd(body)))).toBe(expected);
    expect(serializeFormulaDoc(parse(expected))).toBe(expected);
  });

  it('expands scoped macro labels, arrows and row separators', () => {
    const source = '\\def\\T#1{@>#1>>}\\def\\R{\\\\}\\def\\Arrow{@VVV}'
      + cd('A \\T{{x>y}} B \\R \\Arrow @AAA \\R C @= D');
    expect(serializeFormulaDoc(parse(source))).toBe(cd('A@>{x>y}>>B\\\\@VVV@AAA\\\\C@=D'));
    expect(serializeFormulaDoc(parse('\\def\\X{a}' + cd('\\def\\X{b}\\X') + '\\X'))).toBe(cd('b') + 'a');
  });

  it('preserves lexical boundaries between macro argument commands and letter delimiters', () => {
    const source = '\\def\\D#1{' + cd('A@>>>B\\\\@V#1VV@AAA\\\\C') + '}\\D{\\gamma}';
    const expected = cd('A@>>>B\\\\@V\\gamma VV@AAA\\\\C');
    expect(serializeFormulaDoc(parse(source))).toBe(expected);
    expect(serializeFormulaDoc(parse(expected))).toBe(expected);
    const fused = cd('A@>>>B\\\\@V\\gammaVV@AAA\\\\C');
    expect(parseLatex(fused)).toMatchObject({
      ok: false, diagnostics: [{ type: 'unsupported-command', position: fused.indexOf('\\gamma') }],
    });
  });

  it('separates a macro-produced row marker from a subsequent single-letter object', () => {
    const source = '\\def\\R#1{\\cr#1}' + cd('A@>>>B\\R{@VVV}\\R{C}');
    const expected = cd('A@>>>B\\cr@VVV\\cr C');
    expect(serializeFormulaDoc(parse(source))).toBe(expected);
    expect(serializeFormulaDoc(parse(expected))).toBe(expected);
    expect(parseLatex(cd('A@>>>B\\cr@VVV\\crC'))).toMatchObject({ ok: false });
  });

  it.each([
    ['\\text{a\\begin{CD}A\\end{CD}b}', 'unsupported-command', 7],
    ['\\text{\\(\\begin{CD}A\\end{CD}\\)}', 'unsupported-command', 8],
    ['\\begin{CD}A', 'unclosed-environment', 11],
    ['\\begin{CD}A\\end{matrix}', 'mismatched-environment', 11],
    [cd('A @'), 'invalid-character', 13],
    [cd('A @X B'), 'invalid-character', 13],
    [cd('A @>x> B'), 'invalid-character', 18],
    [cd('A @>x\\\\B'), 'invalid-character', 15],
    [cd('A @>x @= B'), 'invalid-character', 16],
    [cd('A @>>> B\\\\ @VfVg\\\\ C @>>> D'), 'invalid-character', 26],
    [cd('A @>>> B\\\\ X @VVV\\\\ C @= D'), 'invalid-character', 21],
    [cd('A @>>> B\\\\ @VVV X\\\\ C @= D'), 'invalid-character', 26],
    [cd('A\\\\[1em] @VVV\\\\ B'), 'invalid-character', 13],
    ['\\def\\Arrow{@X}' + cd('A \\Arrow B'), 'invalid-character', 12],
    [cd('\\text{\\verb|😀|} @X B'), 'invalid-character', 28],
  ])('diagnoses the offending source position in %s', (source, type, position) => {
    expect(parseLatex(source)).toMatchObject({ ok: false, diagnostics: [{ type, position }] });
  });

  it('edits genuine empty labels, adds protective groups, and copies and pastes the saved diagram', () => {
    const session = createKernelSession();
    const source = cd('A@>>>B\\\\@VVV@AAA\\\\C@=D');
    expect(session.loadLatex(source)).toEqual({ ok: true });
    expect(session.save()).toEqual({ ok: true, latex: source });
    const root = session.getDoc().root;
    const [node] = root.children;
    if (node.type !== 'cd') throw new Error('expected CD');
    const [object, above, below, objectB, verticalLeft] = cdChildRows(node).map(({ row }) => row);
    session.setCaret(object.id, object.children.length);
    expect(session.moveNextPlaceholder()).toBe(true);
    expect(session.getSelection()).toMatchObject({ rowId: above.id, offset: 0 });
    expect(session.pasteLatex('x>y')).toEqual({ ok: true });
    expect(session.moveNextPlaceholder()).toBe(true);
    expect(session.getSelection()).toMatchObject({ rowId: below.id, offset: 0 });
    expect(session.moveNextPlaceholder()).toBe(true);
    expect(session.getSelection()).toMatchObject({ rowId: objectB.id, offset: 0 });
    session.setCaret(verticalLeft.id, 0);
    expect(session.pasteLatex('\\gamma')).toEqual({ ok: true });
    const withLabels = cd('A@>{x>y}>>B\\\\@V\\gamma VV@AAA\\\\C@=D');
    expect(session.save()).toEqual({ ok: true, latex: withLabels });
    expect(serializeFormulaDoc(parse(withLabels))).toBe(withLabels);
    expect(session.undo()).toBe(true);
    expect(session.save()).toEqual({ ok: true, latex: cd('A@>{x>y}>>B\\\\@VVV@AAA\\\\C@=D') });
    session.setRange({ rowId: object.id, offset: 0 }, { rowId: objectB.id, offset: 1 });
    const copy = session.copySelection();
    expect(copy).toEqual(session.save());
    const destination = createKernelSession();
    if (!copy.ok) throw new Error('expected a complete CD selection');
    expect(destination.pasteLatex(copy.latex)).toEqual({ ok: true });
    expect(destination.save()).toEqual(copy);
  });
});

describe('CD 56 px layout', () => {
  it('keeps its own row spacing and renders arrow directions independently of row parity', () => {
    const diagramSource = cd('A @VVV B\\\\ @>>> @| \\\\ C @. D');
    const matrixSource = '\\begin{matrix}a\\\\b\\end{matrix}';
    const [plain, matrix] = measure(diagramSource + matrixSource);
    const [custom, tallerMatrix] = measure('\\def\\arraystretch{2}' + diagramSource + matrixSource);
    expect([custom.width, custom.height]).toEqual([plain.width, plain.height]);
    expect(tallerMatrix.height).toBeGreaterThan(matrix.height);
    const [, vertical, , horizontal, parallel, , gap] = plain.children!;
    expect(vertical.marks![0].path).toMatch(/ V /);
    expect(horizontal.marks![0].path).toMatch(/ H /);
    expect(parallel.marks![0].path.match(/ V /g)).toHaveLength(2);
    expect(gap.marks).toBeUndefined();
  });

  it('centers a shared column despite asymmetric labels and computes the actual shaft length', () => {
    const [diagram] = measure(cd('A @>abcdefghijk>q> B\\\\ @V\\frac{a}{b}VqV @AAA \\\\ C @= D'));
    const [a, horizontal, b, down, up, c, double] = diagram.children!;
    const [above, below] = horizontal.children!;
    const [left, right] = down.children!;
    const stroke = horizontal.marks![0].strokeWidth!;
    const pathShaft = horizontal.marks![0].path.match(/^M ([\d.]+) ([\d.]+) H ([\d.]+)/)!;
    expect(Number(pathShaft[3]) - Number(pathShaft[1]) + stroke).toBeCloseTo(Math.max(3 * F, above.width + 5 * F / 6), 7);
    expect(center(horizontal) - center(above)).toBeCloseTo(5 * F / 36, 7);
    expect(below.y - (above.y + above.height)).toBeCloseTo(F * (0.522 + 2 / 9), 7);
    expect(center(a)).toBeCloseTo(center(c), 7);
    expect(center(a)).toBeCloseTo(center(down), 7);
    expect(center(b)).toBeCloseTo(center(up), 7);
    expect(center(double)).toBeCloseTo(center(horizontal), 7);
    expect(right.y + right.height / 2).toBeCloseTo(left.y + left.height / 2, 7);
    expect(down.height).toBeCloseTo(Math.max(F * 1.8, left.height + F * 0.22, right.height + F * 0.22), 6);
    expect(down.marks![0].path).not.toEqual(up.marks![0].path);
    expect(double.marks![0].path.match(/ H /g)).toHaveLength(2);
  });

  it('keeps display geometry in inline hosts and aligns the full composite to the row, below the standalone arrow', () => {
    const diagramSource = cd('A @>>> B\\\\ @VVV @AAA\\\\ C @= D');
    const [display] = measure(diagramSource);
    const [inline] = measure(diagramSource, false);
    expect([inline.width, inline.height]).toEqual([display.width, display.height]);
    const [fraction, , arrow, , vcenter, , diagram] = measure(
      '\\frac{g}{y}+\\xrightarrow{x}+\\vcenter{\\frac{\\sqrt{x}}{\\frac{g}{y}}}+' + diagramSource,
    );
    const rowAxis = fraction.ruleY! + 0.5;
    const onlyShaft = arrow.marks![0].path.match(/^M [\d.]+ ([\d.]+) H/)!;
    expect(vcenter.y + vcenter.height / 2).toBeCloseTo(rowAxis, 7);
    expect(diagram.y + diagram.height / 2).toBeCloseTo(rowAxis, 7);
    expect(rowAxis - (arrow.y + Number(onlyShaft[1]))).toBeCloseTo(14, 7);
  });
});
