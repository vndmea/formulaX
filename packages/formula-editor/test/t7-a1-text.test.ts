import { describe, expect, it } from 'vitest';
import { parseLatex } from '../src/kernel/latex/parse';
import { createKernelSession } from '../src/kernel/session';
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
    expect(circle?.width).toBeCloseTo(Math.hypot(112, 56) + 12.32);
    expect(circle?.height).toBeCloseTo(Math.hypot(112, 56) + 12.32);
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
    expect(parseFloat(strike.marks![0].path.split(',')[1])).toBeCloseTo(28 + 0.35 * 56 - 12.068);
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


describe('T7-A1 comments and inline math', () => {
  it.each([
    ['a%removed\nb', 'ab'],
    ['a%removed\rb', 'ab'],
    ['a%ignored\u2028also ignored\r\nb', 'ab'],
    ['a%😀', 'a'],
    ['\\text{a%dropped\nb}', '\\text{ab}'],
    ['\\text{a\\%b}', '\\text{a\\%b}'],
    ['\\verb%body%%ignored\nb', '\\verb%body%b'],
    ['\\alpha%gone\nb', '\\alpha b'],
    ['\\def\\O{\\(}\\def\\C{\\)}\\text{\\O x\\C}', '\\text{\\(x\\)}'],
    ['\\text{\\(x\\)\\(y\\)}', '\\text{\\(x\\)\\(y\\)}'],
    ['\\fbox{\\(\\frac{a}{b}\\)}', '\\fbox{\\(\\frac{a}{b}\\)}'],
    ['\\text{\\(\\text{a\\(x\\)}\\)}', '\\text{\\(\\text{a\\(x\\)}\\)}'],
    ['\\text{\\verb*x\\axz}', '\\text{\\verb*x\\axz}'],
    ['\\text{~ ~}', '\\text{~ ~}'],
    ['\\text{\\textbackslash{} x}', '\\text{\\textbackslash{} x}'],
  ])('round trips %j', (source, canonical) => {
    const saved = serializeFormulaDoc(read(source));
    expect(saved).toBe(canonical);
    expect(serializeFormulaDoc(read(saved))).toBe(canonical);
  });

  it.each([
    ['\\alp%gone\nha', 'unsupported-command', 0],
    ['a%😀\r\n\\noSuchCommand', 'unsupported-command', 6],
    ['\\text{a% the } is hidden', 'unclosed-group', 24],
    ['\\text{a\\)b}', 'invalid-character', 7],
    ['\\text{a\\(x}', 'unclosed-group', 10],
    ['\\text{a\\(x', 'unclosed-group', 10],
    ['\\text{\\(x\\(y\\)\\)}', 'unsupported-command', 9],
    ['\\text{\\(\\unknown\\)}', 'unsupported-command', 8],
    ['\\def\\O{\\(}\\O x\\)', 'unsupported-command', 7],
    ['\\text{\\(% hidden \\unknown\n\\unknown\\)}', 'unsupported-command', 26],
  ])('keeps source offsets and the session atomic for %j', (source, type, position) => {
    const session = createKernelSession();
    expect(session.loadLatex('x')).toEqual({ ok: true });
    session.insertText('y');
    session.undo();
    session.selectAll();
    const before = { doc: session.getDoc(), selection: session.getSelection() };
    for (const readInput of [parseLatex, session.loadLatex, session.pasteLatex]) {
      expect(readInput(source)).toMatchObject({ ok: false, diagnostics: [{ type, position }] });
      expect(session.getDoc()).toBe(before.doc);
      expect(session.getSelection()).toEqual(before.selection);
      expect(session.canRedo()).toBe(true);
    }
  });

  it('uses textstyle initially and lets displaystyle override it inside inline math', () => {
    const doc = read('\\text{\\(\\frac{x}{y}\\)\\(\\displaystyle\\frac{x}{y}\\)}');
    const layout = layoutFormula(doc, metrics, { fontSize: 56, displayMode: true });
    const [inline, display] = layout.root.children![0].children![0].children!;
    const numeratorSize = (box: FormulaLayoutBox) => {
      const fraction = box.children![0].children!.find((child) => child.kind === 'frac');
      return fraction?.children?.[0].children?.[0].fontSize;
    };
    expect(numeratorSize(inline)).toBeCloseTo(39.2);
    expect(numeratorSize(display)).toBe(56);
  });

  it.each(['x', '\\text{x}'])('does not delete a selected row when the paste has only a comment in %j', (source) => {
    const session = createKernelSession();
    expect(session.loadLatex(source)).toEqual({ ok: true });
    const first = session.getDoc().root.children[0];
    const row = first.type === 'text' ? first.content : session.getDoc().root;
    session.setRange({ rowId: row.id, offset: 0 }, { rowId: row.id, offset: 1 });
    const selection = session.getSelection();
    expect(session.pasteLatex('% only a comment\r\n')).toEqual({ ok: true });
    expect(session.getSelection()).toEqual(selection);
    expect(session.save()).toEqual({ ok: true, latex: source });
    expect(session.canUndo()).toBe(false);
  });

  it('enters the math row, copies the whole inline atom and pastes both modes', () => {
    const session = createKernelSession();
    expect(session.loadLatex('\\text{a\\(x\\)b}')).toEqual({ ok: true });
    const node = session.getDoc().root.children[0];
    if (node.type !== 'text') throw new Error('Missing text wrapper');
    const math = node.content.children[1];
    if (math.type !== 'inlineMath') throw new Error('Missing inline math');
    session.setCaret(node.content.id, 1);
    session.moveCaretRight();
    expect(session.getSelection()).toMatchObject({ rowId: math.body.id, offset: 0 });
    expect(session.pasteLatex('\\frac{a}{b}')).toEqual({ ok: true });
    session.setCaret(node.content.id, 1);
    session.moveCaretRight(true);
    expect(session.copySelection()).toEqual({ ok: true, latex: '\\(\\frac{a}{b}x\\)' });
    expect(session.pasteLatex('\\(y\\)%remove\n\\(z\\)')).toEqual({ ok: true });
    expect(session.save()).toEqual({ ok: true, latex: '\\text{a\\(y\\)\\(z\\)b}' });
    expect(session.undo()).toBe(true);
    expect(session.save()).toEqual({ ok: true, latex: '\\text{a\\(\\frac{a}{b}x\\)b}' });
    expect(session.redo()).toBe(true);
    expect(session.loadLatex('\\text{\\(\\)}')).toEqual({ ok: true });
    expect(session.save()).toMatchObject({ ok: false, reason: 'incomplete' });
  });

  it.each(['\\colorbox{red}{', '\\fcolorbox{red}{blue}{'])('edits escaped percent in %s', (prefix) => {
    const session = createKernelSession();
    expect(session.loadLatex(prefix + 'x}')).toEqual({ ok: true });
    const box = session.getDoc().root.children[0];
    if (box.type !== 'colorBox') throw new Error('Missing color box');
    session.setCaret(box.body.id, 1);
    expect(session.pasteLatex('\\%')).toEqual({ ok: true });
    expect(session.insertText('%')).toBe(true);
    expect(session.save()).toEqual({ ok: true, latex: prefix + 'x\\%\\%}' });
  });

  it('breaks at ordinary text spaces while keeping a span joined by tilde on one line', () => {
    const layout = layoutFormula(read('\\text{x y~z w}'), metrics, { fontSize: 56, maxWidth: 81 });
    const items = layout.root.children![0].children![0].children!;
    expect(items[0].y).toBeLessThan(items[2].y);
    expect(items[2].y).toBe(items[4].y);
    expect(items[4].y).toBeLessThan(items[6].y);
  });
});
