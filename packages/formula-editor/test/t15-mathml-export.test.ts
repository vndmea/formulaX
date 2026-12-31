import { describe, expect, it } from 'vitest';
import { createNodeId, resetNodeIdsForTests } from '../src/kernel/ids';
import type { FormulaDoc, FormulaRow } from '../src/kernel/types';
import { toMathML } from '../src/mathml/export';
import { fromMathML } from '../src/mathml/import';

function render(source: FormulaDoc | string, annotation = false, display: 'block' | 'inline' = 'inline'): string {
  const result = toMathML(source, { annotation, display });
  expect(result.ok, JSON.stringify(result.diagnostics)).toBe(true);
  return result.ok ? result.mathml : '';
}

describe('zero-DOM MathML output', () => {
  it('defaults to inline Presentation MathML plus escaped, validated LaTeX annotation', () => {
    const source = 'x<y';
    expect(toMathML(source)).toEqual({
      ok: true, diagnostics: [],
      mathml: '<math xmlns="http://www.w3.org/1998/Math/MathML" display="inline"><semantics>'
        + '<mrow><mi>x</mi><mo>&lt;</mo><mi>y</mi></mrow>'
        + '<annotation encoding="application/x-tex">x&lt;y</annotation></semantics></math>',
    });
    expect(render('x', false, 'block')).toBe(
      '<math xmlns="http://www.w3.org/1998/Math/MathML" display="block"><mrow><mi>x</mi></mrow></math>',
    );
  });

  it('groups decimal digits and explicitly applies functions', () => {
    expect(render(String.raw`\sin x+12.5+.4`)).toContain(
      '<mi mathvariant="normal">sin</mi><mo>\u2061</mo><mi>x</mi><mo>+</mo><mn>12.5</mn><mo>+</mo><mn>.4</mn>',
    );
  });

  it('writes radicals and script slots in MathML order', () => {
    const mathml = render(String.raw`\frac{x^2}{\sqrt[3]{y_{2}}}`);
    expect(mathml).toContain('<mfrac>');
    expect(mathml).toContain('<msup><mrow><mi>x</mi></mrow><mrow><mn>2</mn></mrow></msup>');
    expect(mathml).toMatch(/<mroot><mrow><msub>.+<mn>2<\/mn>.+<\/msub><\/mrow><mrow><mn>3<\/mn><\/mrow><\/mroot>/);
    expect(render(String.raw`x_{i}^{2}`)).toContain('<msubsup>');
    expect(render(String.raw`\sqrt{x}`)).toContain('<msqrt>');
  });

  it('makes binomial fences explicit, with zero line thickness', () => {
    const mathml = render(String.raw`\binom{n}{k}`);
    expect(mathml).toContain('<mo fence="true" form="prefix" stretchy="true">(</mo><mfrac linethickness="0">');
    expect(mathml).toContain('</mfrac><mo fence="true" form="postfix" stretchy="true">)</mo>');
  });

  it('places limits with the display mode and explicit override', () => {
    expect(render(String.raw`\sum_{i=1}^{n}`, false, 'block')).toContain('<munderover>');
    expect(render(String.raw`\sum_{i=1}^{n}`)).toContain('<msubsup>');
    expect(render(String.raw`\int\limits_{0}^{1}`)).toContain('<munderover>');
    expect(render(String.raw`\sum\nolimits_{1}^{n}`, false, 'block')).toContain('<msubsup>');
  });

  it('preserves stretch, asymmetric delimiters and empty fences', () => {
    const mathml = render(String.raw`\left. x \middle| y \right]`);
    expect(mathml).not.toContain('form="prefix"');
    expect(mathml).toMatch(/form="infix" stretchy="true"/);
    expect(mathml).toContain('<mo fence="true" form="postfix" stretchy="true">]</mo>');
  });

  it('preserves accent, under decoration and labeled arrow structure', () => {
    expect(render(String.raw`\hat{x}`)).toContain('<mover accent="true">');
    expect(render(String.raw`\underline{x}`)).toContain('<munder accentunder="true">');
    expect(render(String.raw`x\xrightarrow[b]{a}y`)).toMatch(/<munderover><mo stretchy="true">→<\/mo>.+<\/munderover>/);
  });

  it('keeps table rows and empty cells and uses explicit math case brackets', () => {
    const matrix = render(String.raw`\begin{pmatrix}a&\\c&d\end{pmatrix}`);
    expect(matrix).toContain('<mtable><mtr><mtd><mrow><mi>a</mi></mrow></mtd><mtd><mrow></mrow></mtd></mtr><mtr>');
    expect(render(String.raw`\begin{aligned}a&=b\\c&=d\end{aligned}`)).toContain('<mtable columnalign="right left">');
    expect(render(String.raw`\begin{cases}a&x\\b&y\end{cases}`)).toContain('<mo fence="true" form="prefix" stretchy="true">{</mo><mtable');
  });

  it('retains text, standardized font glyphs, and normalized safe colors', () => {
    expect(render(String.raw`\text{A \& B}\mathbb{R}\mathbf{x}\color{#abc}{z}`)).toContain(
      '<mtext>A &amp; B</mtext></mrow><mrow><mi>ℝ</mi></mrow><mrow><mi>𝐱</mi></mrow><mstyle mathcolor="#AABBCC">',
    );
    expect(toMathML(String.raw`\textcolor{#ff000080}{x}`, { annotation: false })).toMatchObject({
      ok: true, diagnostics: [{ code: 'LOSSY_STYLE' }],
    });
  });

  it('replaces invalid display text and omits an unfounded LaTeX annotation', () => {
    const row: FormulaRow = { type: 'row', id: 'row', children: [
      { type: 'verbatim', id: 'text', delimiter: '|', starred: false, value: 'before\u0000<&\uD800after' },
    ] };
    const doc: FormulaDoc = { type: 'doc', id: 'doc', root: row };
    const result = toMathML(doc);
    expect(result).toMatchObject({ ok: true, diagnostics: [{ code: 'ANNOTATION_IGNORED' }, { code: 'LOSSY_STYLE' }] });
    expect(result.ok && result.mathml).toContain('<mtext>before\uFFFD&lt;&amp;\uFFFDafter</mtext>');
    expect(result.ok && result.mathml).not.toContain('<annotation');
  });

  it('rejects invalid and empty formulas and preserves the interactive node ID counter', () => {
    expect(toMathML('')).toMatchObject({ ok: false, diagnostics: [{ code: 'NO_FORMULA' }] });
    expect(toMathML(String.raw`\frac{x}{`)).toMatchObject({ ok: false, diagnostics: [{ code: 'INVALID_LATEX' }] });
    expect(toMathML('x+\\frac{a}{}')).toMatchObject({ ok: false, diagnostics: [{ code: 'INVALID_LATEX' }] });
    resetNodeIdsForTests();
    expect(createNodeId('edit')).toBe('edit-1');
    expect(toMathML(String.raw`\frac{xyz}{123}`).ok).toBe(true);
    expect(createNodeId('edit')).toBe('edit-2');
  });

  it('counts LaTeX bytes and rejects output expansion without partial markup', () => {
    expect(toMathML('x' + ' '.repeat(32767), { annotation: false }).ok).toBe(true);
    expect(toMathML('x' + ' '.repeat(32768))).toEqual({
      ok: false, diagnostics: [{ code: 'LIMIT_EXCEEDED', message: 'The formula exceeds a conversion limit.' }],
    });
    const doc: FormulaDoc = { type: 'doc', id: 'doc', root: { type: 'row', id: 'row', children: [
      { type: 'verbatim', id: 'token', delimiter: '|', starred: false, value: '&'.repeat(210000) },
    ] } };
    expect(toMathML(doc, { annotation: false })).toMatchObject({ ok: false, diagnostics: [{ code: 'LIMIT_EXCEEDED' }] });
  });

  it('retains structure through a pure Presentation export and re-import', () => {
    const mathml = render('\\frac{x}{\\sqrt{y}}');
    expect(fromMathML(mathml)).toEqual({ ok: true, latex: '\\frac{x}{\\sqrt{y}}', source: 'mathml', diagnostics: [] });
  });

  it('counts actual escaped output bytes at the serialization limit', () => {
    const skeleton = '<math xmlns="http://www.w3.org/1998/Math/MathML" display="inline"><mrow><mtext></mtext></mrow></math>';
    const room = 1024 * 1024 - skeleton.length;
    const value = '&'.repeat(Math.floor(room / 5)) + 'x'.repeat(room % 5);
    const text = { type: 'verbatim', id: 'text', delimiter: '|', starred: false, value } as const;
    const doc: FormulaDoc = { type: 'doc', id: 'doc', root: { type: 'row', id: 'row', children: [text] } };
    expect(render(doc).length).toBe(1024 * 1024);
    doc.root.children[0] = { ...text, value: value + 'x' };
    expect(toMathML(doc, { annotation: false })).toMatchObject({ ok: false, diagnostics: [{ code: 'LIMIT_EXCEEDED' }] });
  });

  it('permits the last valid AST depth and rejects an additional level', () => {
    const root: FormulaRow = { type: 'row', id: 'root', children: [{ type: 'symbol', value: 'x', id: 'outer' }] };
    const doc: FormulaDoc = { type: 'doc', id: 'doc', root };
    let row = root;
    for (let index = 0; index < 31; index++) {
      const body: FormulaRow = { type: 'row', id: 'row-' + index, children: [] };
      row.children.push({ type: 'group', id: 'group-' + index, body });
      row = body;
    }
    expect(toMathML(doc).ok).toBe(true);
    row.children.push({ type: 'symbol', value: 'y', id: 'too-deep' });
    expect(toMathML(doc)).toMatchObject({ ok: false, diagnostics: [{ code: 'LIMIT_EXCEEDED' }] });
  });

  it('bounds AST nodes and rejects cyclic rows', () => {
    const row: FormulaRow = { type: 'row', id: 'row', children: [] };
    const doc: FormulaDoc = { type: 'doc', id: 'doc', root: row };
    const symbol = { type: 'symbol', value: 'x', id: 'sym' } as const;
    row.children = Array.from({ length: 8190 }, () => symbol);
    expect(toMathML(doc, { annotation: false }).ok).toBe(true);
    row.children.push(symbol);
    expect(toMathML(doc, { annotation: false })).toMatchObject({ ok: false, diagnostics: [{ code: 'LIMIT_EXCEEDED' }] });
    row.children = [{ type: 'group', id: 'group', body: row }];
    expect(toMathML(doc)).toMatchObject({ ok: false, diagnostics: [{ code: 'LIMIT_EXCEEDED' }] });
  });
});
