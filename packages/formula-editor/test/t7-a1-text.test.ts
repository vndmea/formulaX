import { describe, expect, it } from 'vitest';
import { parseLatex } from '../src/kernel/latex/parse';
import { serializeFormulaDoc } from '../src/kernel/latex/serialize';
import { layoutFormula } from '../src/layout/layout';
import type { FormulaLayoutBox } from '../src/layout/types';

const latex = String.raw;
const metrics = {
  measureText: (text: string, { fontSize }: { fontSize: number }) => ({
    width: fontSize / (text === ' ' ? 4 : 2), height: fontSize,
  }),
};

function read(source: string) {
  const result = parseLatex(source);
  expect(result).toMatchObject({ ok: true });
  if (!result.ok) throw new Error(JSON.stringify(result.diagnostics));
  return result.doc;
}

describe('T7-A1 text symbols', () => {
  const glyphs = [
    ['textasciicircum', '\u005E'], ['textasciitilde', '\u007E'], ['textbackslash', '\u005C'],
    ['textbar', '\u007C'], ['textbardbl', '\u2225'], ['textbraceleft', '\u007B'],
    ['textbraceright', '\u007D'], ['textdagger', '\u2020'], ['textdaggerdbl', '\u2021'],
    ['textdegree', '\u00B0'], ['textdollar', '\u0024'], ['textellipsis', '\u2026'],
    ['textemdash', '\u2014'], ['textendash', '\u2013'], ['textgreater', '\u003E'],
    ['textless', '\u003C'], ['textquotedblleft', '\u201C'], ['textquotedblright', '\u201D'],
    ['textquoteleft', '\u2018'], ['textquoteright', '\u2019'], ['textsterling', '\u00A3'],
    ['textunderscore', '\u005F'],
  ];

  it.each(glyphs)('%s is one text symbol and is rejected in math', (command, glyph) => {
    const source = '\\text{a\\' + command + ' b}';
    const doc = read(source);
    expect(doc.root.children[0]).toMatchObject({
      type: 'text', content: { children: [{ value: 'a' }, { value: glyph, command }, { value: 'b' }] },
    });
    const saved = serializeFormulaDoc(doc);
    const canonical = command === 'textbackslash' ? '\\text{a\\textbackslash{}b}' : source;
    expect(saved).toBe(canonical);
    expect(serializeFormulaDoc(read(saved))).toBe(canonical);
    expect(parseLatex('x+\\' + command)).toMatchObject({
      ok: false, diagnostics: [{ type: 'unsupported-command', position: 2 }],
    });
  });

  it('keeps command tokens, text modes and nonbreaking advances distinct', () => {
    for (const source of [
      latex`\colorbox{red}{a\textbar b}`,
      latex`\fcolorbox{red}{blue}{a\textbar b}`,
      latex`\underbar{a\textbar b}`,
      latex`\text{a\textbar b}`,
    ]) expect(serializeFormulaDoc(read(source))).toBe(source);
    expect(serializeFormulaDoc(read(latex`\def\ts{\textbar}\text{\ts a}`))).toBe(latex`\text{\textbar a}`);
    expect(serializeFormulaDoc(read(latex`\def\textbar{Q}\text{\textbar}`))).toBe(latex`\text{Q}`);
    expect(serializeFormulaDoc(read(latex`\text{\noexpand\textbar}`))).toBe(latex`\text{\textbar}`);
    const source = latex`\text{a~~b}`;
    expect(serializeFormulaDoc(read(source))).toBe(source);
    expect(layoutFormula(read(source), metrics, { fontSize: 56 }).width
      - layoutFormula(read(latex`\text{ab}`), metrics, { fontSize: 56 }).width).toBe(28);
    expect(parseLatex('a~b')).toMatchObject({
      ok: false, diagnostics: [{ type: 'invalid-character', position: 1 }],
    });
  });

  it('centers the full body and grows the outer circle for wide text', () => {
    const doc = read(latex`\text{\textcircled ABCD}`);
    expect(serializeFormulaDoc(doc)).toBe(latex`\text{\textcircled{A}BCD}`);
    const layout = layoutFormula(read(latex`\text{\textcircled{ABCD}}`), metrics, { fontSize: 56 });
    const circle = layout.root.children?.[0].children?.[0].children?.[0];
    const body = circle?.children?.[0];
    expect(circle?.width).toBeCloseTo(124.32);
    expect(circle?.height).toBeCloseTo(124.32);
    expect(body!.x + body!.width / 2).toBeCloseTo(circle!.x + circle!.width / 2);
    expect(body!.y + body!.height / 2).toBeCloseTo(circle!.y + circle!.height / 2);
    expect(circle?.decoration?.shapes[0]).toMatchObject({ kind: 'circle' });
    const shape = circle?.decoration?.shapes[0];
    expect(shape?.kind === 'circle' && shape.strokeWidth).toBeCloseTo(2.24);
    expect(parseLatex(latex`\text{\textcircled}`)).toMatchObject({
      ok: false, diagnostics: [{ type: 'unclosed-group', position: 18 }],
    });
  });
});


describe('T7-A1 text decorations and verbatim', () => {
  it('inherits emphasis from the effective font and preserves text arguments', () => {
    const source = latex`\textbf{\emph{a\emph{b\emph{c}}d}\textit{e\emph{f}}}`;
    const layout = layoutFormula(read(source), metrics);
    function glyphs(box: FormulaLayoutBox): Array<[string, string | undefined, number | undefined]> {
      return box.text !== undefined
        ? [[box.text, box.fontStyle, box.fontWeight]]
        : (box.children ?? []).flatMap(glyphs);
    }
    expect(glyphs(layout.root)).toEqual([
      ['a', 'italic', 700], ['b', 'normal', 700], ['c', 'italic', 700], ['d', 'italic', 700],
      ['e', 'italic', 700], ['f', 'normal', 700],
    ]);
    expect(serializeFormulaDoc(read(latex`\emph a\fbox b\text{\sout c}`))).toBe(latex`\emph{a}\fbox{b}\text{\sout{c}}`);
    expect(parseLatex(latex`\fbox{\alpha}`)).toMatchObject({
      ok: false, diagnostics: [{ type: 'unsupported-command', position: 6 }],
    });
    expect(parseLatex(latex`x+\sout{a}`)).toMatchObject({
      ok: false, diagnostics: [{ type: 'unsupported-command', position: 2 }],
    });
  });

  it('aligns a transparent fbox and a strike with their editable text bodies', () => {
    const frame = layoutFormula(read(latex`\fbox{a}`), metrics, { fontSize: 56 }).root.children![0];
    expect(frame.children![0].x - frame.x).toBeCloseTo(19.04);
    expect(frame.children![0].y - frame.y).toBeCloseTo(19.04);
    expect(frame.width - frame.children![0].width).toBeCloseTo(38.08);
    expect(frame.border?.width).toBeCloseTo(2.24);
    expect(frame.background).toBeUndefined();
    const strike = layoutFormula(read(latex`\text{\sout{ab}}`), metrics, { fontSize: 56 }).root.children![0].children![0].children![0];
    expect(strike.width).toBe(56);
    expect(strike.marks?.[0].strokeWidth).toBeCloseTo(2.24);
    expect(parseFloat(strike.marks![0].path.split(',')[1])).toBeCloseTo(28 - 12.068);
  });

  it.each([
    latex`\verb!\frac a b%{}~!`,
    '\\verb*| A\t😀  |',
    latex`\verb||`,
    latex`\verb%body%`,
    '\\verb\\{}\\',
    latex`\verb*abca`,
    latex`\verb abc `,
    latex`\text{\verb|{}|}`,
  ])('saves and reopens verbatim %s', (source) => {
    expect(serializeFormulaDoc(read(source))).toBe(source);
  });

  it('keeps body tokens opaque through macros and selects the complete verbatim atom', () => {
    expect(serializeFormulaDoc(read(latex`\def\V{\verb!\A!}\V`))).toBe(latex`\verb!\A!`);
    expect(serializeFormulaDoc(read(latex`\def\verb{Q}\verb!x!`))).toBe(latex`\verb!x!`);
    expect(serializeFormulaDoc(read(latex`\noexpand\verb!x!`))).toBe(latex`\verb!x!`);
    const doc = read('\\verb*| A\t😀  |');
    expect(doc.root.children).toHaveLength(1);
    expect(layoutFormula(doc, metrics).root.children![0].text).toBe('\u2423A    😀\u2423\u2423');
    expect(parseLatex(latex`\verb😀abc😀`)).toMatchObject({
      ok: false, diagnostics: [{ type: 'invalid-character', position: 5 }],
    });
    expect(parseLatex('x+\\verb!abc')).toMatchObject({
      ok: false, diagnostics: [{ type: 'unclosed-group', position: 11 }],
    });
  });
});

