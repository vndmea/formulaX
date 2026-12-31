import { describe, expect, it } from 'vitest';
import { fromMathML, fromOmml, importMathMarkup, toMathML } from '../src/mathml';
import type { MathMarkupCode, MathMarkupImportResult } from '../src/mathml/contracts';

const mathNS = 'http://www.w3.org/1998/Math/MathML';
const officeNS = 'http://schemas.openxmlformats.org/officeDocument/2006/math';
const math = (content: string) => '<math xmlns="' + mathNS + '">' + content + '</math>';
const office = (content: string) => '<m:oMath xmlns:m="' + officeNS + '">' + content + '</m:oMath>';
const r = (content: string) => '<m:r><m:t>' + content + '</m:t></m:r>';
const e = (content: string) => '<m:e>' + content + '</m:e>';

function latex(result: MathMarkupImportResult): string {
  expect(result.ok, JSON.stringify(result.diagnostics)).toBe(true);
  return result.latex!;
}

function fails(result: MathMarkupImportResult, code: MathMarkupCode): void {
  expect(result).toMatchObject({ ok: false, latex: null, source: null, diagnostics: [{ code }] });
}

describe('MathML and OMML text import', () => {
  it('keeps annotations by default and supports structure-only reading', () => {
    const input = math('<semantics><mfrac><mi>x</mi><mi>y</mi></mfrac>' +
      '<annotation encoding="application/x-tex">\\dfrac{x}{y}</annotation></semantics>');
    expect(fromMathML(input)).toMatchObject({ ok: true, source: 'annotation', latex: '\\dfrac{x}{y}' });
    expect(fromMathML(input, { preferAnnotation: false })).toMatchObject({
      ok: true, source: 'mathml', latex: '\\frac{x}{y}', diagnostics: [],
    });
  });

  it('reimports the exact source of representative annotated presentation exports', () => {
    for (const source of [
      '\\mathbf{a1}+\\mathbb{R}', '\\mathbf{\\alpha}', '\\sin x',
      '{}_{b}^{a}x', '\\overbrace{x}', '\\underline{x}',
      '\\textcolor{#aabbcc}{x}', '\\dfrac{x}{y}', '\\begin{cases}a&b\\\\c&d\\end{cases}',
    ]) {
      const formatted = toMathML(source);
      expect(formatted.ok, source).toBe(true);
      if (!formatted.ok) continue;
      expect(fromMathML(formatted.mathml), source).toMatchObject({ ok: true, source: 'annotation', latex: source });
    }
  });

  it('uses a verified annotation for an otherwise unsupported presentation but validates slot shape first', () => {
    const annotation = '<annotation encoding="application/x-tex">x</annotation>';
    const item = math('<semantics><ms>x</ms>' + annotation + '</semantics>');
    expect(fromMathML(item)).toMatchObject({ ok: true, source: 'annotation', latex: 'x' });
    fails(fromMathML(item, { preferAnnotation: false }), 'UNSUPPORTED_STRUCTURE');
    const malformed = math('<semantics><mfrac><mi>x</mi></mfrac>' + annotation + '</semantics>');
    fails(fromMathML(malformed), 'UNSUPPORTED_STRUCTURE');
  });

  it('reads an empty mrow as the base of prescripts only in the script slot', () => {
    const item = '<msubsup><mrow/><mi>b</mi><mi>a</mi></msubsup><mi>x</mi>';
    expect(latex(fromMathML(math(item), { preferAnnotation: false }))).toBe('{}_{b}^{a}x');
    fails(fromMathML(math('<mrow/>')), 'NO_FORMULA');
  });

  it('decodes styled MathML digits without dropping their font', () => {
    expect(latex(fromMathML(math('<mn>𝟙</mn><mi>𝛂</mi>')))).toBe('\\mathbb{1}\\mathbf{\\alpha}');
  });

  it('falls back from empty, duplicate, illegal and over-limit annotations', () => {
    const annotation = (value: string) => '<annotation encoding="application/x-tex">' + value + '</annotation>';
    for (const value of [annotation(' '), annotation('z').repeat(2), annotation('\\notACommand'), annotation('z'.repeat(32769))]) {
      expect(fromMathML(math('<semantics><mi>x</mi>' + value + '</semantics>'))).toMatchObject({
        ok: true, source: 'mathml', latex: 'x', diagnostics: [{ code: 'ANNOTATION_IGNORED' }],
      });
    }
  });

  it('uses namespaces, restores balanced roots, script slots and separator characters', () => {
    const input = '<?xml version="1.0" encoding="UTF-8"?>' +
      '<mm:math xmlns:mm="' + mathNS + '"><mm:mroot>' +
      '<mm:msubsup><mm:mi>x</mm:mi><mm:mn>1</mm:mn><mm:mn>2</mm:mn></mm:msubsup>' +
      '<mm:mn>3</mm:mn></mm:mroot></mm:math>';
    expect(latex(fromMathML(input))).toBe('\\sqrt[{3}]{x_{1}^{2}}');
    expect(latex(fromMathML(math('<mfenced open="[" close="]" separators=";"><mi>a</mi><mi>b</mi></mfenced>'))))
      .toBe('\\left[a\\char59 b\\right]');
    expect(latex(fromMathML(math('<mi>α</mi><mi>b</mi><mtext>A &amp; B</mtext>'))))
      .toBe('\\alpha b\\text{A\\space \\&\\space B}');
    expect(latex(fromMathML(math('<mo>&#8722;</mo><mn>&#x0032;</mn>')))).toBe('-2');
  });

  it('preserves matrices, operators, limits, safe styles and decorations', () => {
    const row = (a: string, b: string) => '<mtr><mtd><mi>' + a + '</mi></mtd><mtd><mi>' + b + '</mi></mtd></mtr>';
    expect(latex(fromMathML(math('<mtable>' + row('a', 'b') + row('c', 'd') + '</mtable>'))))
      .toBe('\\begin{matrix}a&b\\\\c&d\\end{matrix}');
    expect(latex(fromMathML(math('<munderover><mo>∑</mo><mi>i</mi><mi>n</mi></munderover><mi>x</mi>'))))
      .toBe('\\sum\\limits_{i}^{n}x');
    expect(latex(fromMathML(math('<mover accent="true"><mi>x</mi><mo>¯</mo></mover>')))).toBe('\\overline{x}');
    expect(latex(fromMathML(math('<mstyle mathcolor="#aabbcc"><mi>ℝ</mi></mstyle>'))))
      .toBe('\\textcolor{#aabbcc}{\\mathbb{R}}');
    expect(latex(fromMathML(math('<mi mathvariant="normal">sin</mi><mo>⁡</mo><mi>x</mi>')))).toBe('\\sin x');
  });

  it('converts native Office structures and leaves missing degree slots empty', () => {
    const fraction = '<m:f><m:num>' + r('x') + '</m:num><m:den>' + r('y') + '</m:den></m:f>';
    const radical = '<m:rad><m:radPr><m:degHide m:val="1"/></m:radPr><m:deg/>' + e(fraction) + '</m:rad>';
    expect(fromOmml(office(radical))).toMatchObject({ ok: true, source: 'omml', latex: '\\sqrt{\\frac{x}{y}}' });
    const scripts = '<m:sPre><m:sub>' + r('b') + '</m:sub><m:sup>' + r('a') + '</m:sup>' + e(r('x')) + '</m:sPre>';
    expect(latex(fromOmml(office(scripts)))).toBe('{}_{b}^{a}x');
    const nary = '<m:nary><m:naryPr><m:chr m:val="∑"/><m:limLoc m:val="undOvr"/></m:naryPr>' +
      '<m:sub>' + r('i=1') + '</m:sub><m:sup>' + r('n') + '</m:sup>' + e(r('i')) + '</m:nary>';
    expect(latex(fromOmml(office(nary)))).toBe('\\sum\\limits_{i=1}^{n}i');
  });

  it('chooses a single active HTML island and honors inheritance', () => {
    const html = '<!DOCTYPE html><html xmlns:k="' + officeNS + '"><head><meta charset="utf-8"></head>' +
      '<body><span title="ordinary text &amp; signs">intro</span>' +
      '<!-- <math><mi>ignored</mi></math> --><template><math><mi>alsoIgnored</mi></math></template>' +
      '<k:oMath><k:r><k:t>x</k:t></k:r></k:oMath></body></html>';
    expect(importMathMarkup(html)).toMatchObject({ ok: true, source: 'omml', latex: 'x' });
    expect(latex(importMathMarkup('<br><span title="math"><math><mi>x</mi></math></span>'))).toBe('x');
    fails(fromMathML('<math><mi>x</mi></math>'), 'INVALID_XML');
    fails(importMathMarkup('<math xmlns="urn:other"><mi>x</mi></math>'), 'INVALID_XML');
    fails(importMathMarkup('<x'), 'NO_FORMULA');
    fails(importMathMarkup('<math'), 'INVALID_XML');
    fails(importMathMarkup('x+1'), 'NO_FORMULA');
    fails(importMathMarkup('<p>note only</p>'), 'NO_FORMULA');
  });

  it('rejects duplicate formulas and invalid slot shapes', () => {
    fails(importMathMarkup('<div>' + math('<mi>x</mi>') + math('<mi>y</mi>') + '</div>'), 'MULTIPLE_FORMULAS');
    const paragraph = '<m:oMathPara xmlns:m="' + officeNS + '">' + office(r('x')) + office(r('y')) + '</m:oMathPara>';
    fails(fromOmml(paragraph), 'MULTIPLE_FORMULAS');
    fails(fromMathML(math('<mfrac><mi>x</mi></mfrac>')), 'UNSUPPORTED_STRUCTURE');
    fails(fromOmml(office('<m:f><m:den>' + r('x') + '</m:den><m:num>' + r('y') + '</m:num></m:f>')),
      'UNSUPPORTED_STRUCTURE');
    fails(fromMathML(math('<mi xmlns="urn:other">x</mi>')), 'UNSUPPORTED_STRUCTURE');
  });
});

describe('bounded import uses structured failures', () => {
  it('has inclusive byte, depth, node and attribute limits', () => {
    const depth = (n: number) => math('<mrow>'.repeat(n) + '<mi>x</mi>' + '</mrow>'.repeat(n));
    expect(latex(fromMathML(depth(62)))).toBe('x');
    fails(fromMathML(depth(63)), 'LIMIT_EXCEEDED');
    const comments = (n: number) => '<!---->'.repeat(n) + math('<mi>x</mi>');
    expect(latex(fromMathML(comments(8189)))).toBe('x');
    fails(fromMathML(comments(8190)), 'LIMIT_EXCEEDED');
    const attrs = (n: number) => math('<mi ' + Array.from({ length: n }, (_, index) => 'a' + index + '="0"').join(' ') + '>x</mi>');
    expect(latex(fromMathML(attrs(32)))).toBe('x');
    fails(fromMathML(attrs(33)), 'LIMIT_EXCEEDED');
    const start = '<!--';
    const end = '-->' + math('<mi>x</mi>');
    const limit = 256 * 1024 - start.length - end.length;
    const filler = '😀'.repeat(Math.floor(limit / 4)) + ' '.repeat(limit % 4);
    expect(latex(fromMathML(start + filler + end))).toBe('x');
    fails(fromMathML(start + filler + ' ' + end), 'LIMIT_EXCEEDED');
  });

  it('rejects prohibited inert constructs and never echoes submitted text', () => {
    for (const input of [
      '<!DOCTYPE math>' + math('<mi>x</mi>'),
      math('<![CDATA[x]]>'),
      math('<?processing note?><mi>x</mi>'),
      math('<mi onnote="private-marker">x</mi>'),
      math('<mi href="urn:private-marker">x</mi>'),
      math('<semantics><mi>x</mi><annotation-xml><foreignObject/></annotation-xml></semantics>'),
    ]) {
      const out = fromMathML(input);
      fails(out, 'UNSAFE_MARKUP');
      expect(JSON.stringify(out)).not.toContain('private-marker');
    }
  });

  it('rejects damaged encoding, invalid names or duplicate expanded attributes', () => {
    for (const input of [
      math('<mi>\ud800</mi>'), math('<mi>\ufffd</mi>'), math('<mi>&custom;</mi>'),
      math('<mi>&#xD800;</mi>'), math('<mi>&#0;</mi>'), math('<mi>&#65533;</mi>'),
      math('<mi xmlns=a>x</mi>'), math('<mi q:flag="1">x</mi>'),
      math('<mi xmlns:a="urn:q" xmlns:b="urn:q" a:q="0" b:q="1">x</mi>'),
      math('<mi lang="x" lang="y">x</mi>'), math('<mi>x</mn>'),
    ]) fails(fromMathML(input), 'INVALID_XML');
  });

  it('handles deterministic benign truncation and closing-tag mutations', () => {
    const valid = math('<mfrac><mi>x</mi><mn>2</mn></mfrac>');
    let seed = 6725;
    for (let run = 0; run < 160; run++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const offset = 1 + seed % (valid.length - 1);
      const truncated = fromMathML(valid.slice(0, offset));
      expect(truncated.ok).toBe(false);
      expect(truncated.latex).toBeNull();
      const invalidClose = fromMathML(valid.replace(['</mi>', '</mn>', '</mfrac>'][seed % 3], '</mrow>'));
      fails(invalidClose, 'INVALID_XML');
    }
  });
});
