import { describe, expect, it } from 'vitest';
import { createKernelSession, parseLatex, serializeFormulaDoc } from '../src/index';
import { layoutFormula } from '../src/layout/layout';
import type { FormulaLayoutBox } from '../src/layout/types';

const commands = [
  ['"', '\u00A8'],
  ["'", '\u02CA'],
  ['.', '\u02D9'],
  ['=', '\u02C9'],
  ['^', '\u02C6'],
  ['`', '\u02CB'],
  ['~', '\u02DC'],
  ['H', '\u02DD'],
  ['r', '\u02DA'],
  ['u', '\u02D8'],
  ['v', '\u02C7'],
] as const;

function parse(source: string) {
  const result = parseLatex(source);
  if (!result.ok) throw new Error(source + ': ' + JSON.stringify(result.diagnostics));
  return result.doc;
}

const canonical = (source: string) => serializeFormulaDoc(parse(source));

function flatten(box: FormulaLayoutBox): FormulaLayoutBox[] {
  return [box, ...(box.children ?? []).flatMap(flatten)];
}

function layout(source: string) {
  return flatten(layoutFormula(parse(source), {
    measureText: (text, style) => ({ width: text.length * style.fontSize * 0.5, height: style.fontSize }),
  }, { fontSize: 56 }, true).root);
}

describe('T7-B23 text accents', () => {
  it.each(commands)('supports grouped and ungrouped %s, retaining its command spelling', (command, glyph) => {
    const name = '\\' + command;
    const argument = name + '{a}';
    const bare = name + (/[A-Za-z]/.test(command) ? ' ' : '') + 'a';
    const expected = '\\text{' + argument + '}';
    expect(canonical('\\text{' + bare + '}')).toBe(expected);
    expect(canonical(expected)).toBe(expected);
    expect(canonical('\\text{' + name + '{ab}}')).toBe('\\text{' + name + '{ab}}');
    const empty = '\\text{' + name + '{}}';
    const session = createKernelSession();
    expect(session.loadLatex(empty)).toEqual({ ok: true });
    expect(session.save()).toEqual({ ok: true, latex: empty });
    expect(layout(empty).filter((box) => box.text).map((box) => box.text)).toEqual([glyph]);
    expect(parseLatex('x+' + argument)).toMatchObject({
      ok: false, diagnostics: [{ type: 'unsupported-command', position: 2 }],
    });
    expect(parseLatex('\\text{' + name + '}')).toMatchObject({
      ok: false, diagnostics: [{ type: 'unclosed-group', position: 8 }],
    });
    expect(canonical('\\text{\\noexpand' + argument + '}')).toBe('\\text{{a}}');
    expect(canonical('\\def' + name + '#1{X}\\text{' + argument + '}')).toBe('\\text{X}');
  });

  it.each(['text', 'textbf', 'textit', 'textrm', 'textsf', 'texttt', 'textmd', 'textup', 'underbar',
    'colorbox{red}', 'fcolorbox{red}{blue}'])('accepts nested accents and dotless letters in %s', (wrapper) => {
    const source = '\\' + wrapper + "{\\H{\\'{\\i}\\v{\\j}}}";
    expect(canonical(source)).toBe(source);
    const glyphs = layout(source).map((box) => box.text);
    expect(glyphs).toEqual(expect.arrayContaining(['\u02DD', '\u02CA', '\u0131', '\u02C7', '\u0237']));
  });

  it('preserves the accent subject with a control-symbol space or another text command', () => {
    expect(canonical("\\text{\\' a}")).toBe("\\text{\\'{\\space}a}");
    expect(canonical('\\text{\\H\\textbf{a}}')).toBe('\\text{\\H{\\textbf{a}}}');
    expect(canonical('\\underbar\\H{o}')).toBe('\\underbar{\\H{o}}');
    expect(canonical('\\def\\accent{\\H}\\text{\\accent o}')).toBe('\\text{\\H{o}}');
    expect(canonical('\\def\\a#1{\\H#1}\\text{\\a o}')).toBe('\\text{\\H{o}}');
  });

  it('inherits the active family, weight and style for the accent and its body', () => {
    const boxes = layout("\\textsf{\\textbf{\\textit{\\'{a}}}}");
    for (const glyph of ['\u02CA', 'a']) {
      expect(boxes.find((box) => box.text === glyph)).toMatchObject({
        fontFamily: 'Arial, Helvetica, sans-serif', fontWeight: 700, fontStyle: 'italic',
      });
    }
  });

  it('preserves caret positions for text apostrophes and KaTeX-style typography', () => {
    const source = "\\text{a'b''c'''}\\texttt{d'e''f}\\colorbox{red}{g'h''i}";
    expect(canonical(source)).toBe(source);
    expect(layout(source).flatMap((box) => box.text ?? [])).toEqual([
      'a', '\u2019', 'b', '\u201D', 'c', '\u201D', '\u2019',
      'd', '\u2019', 'e', "'", "'", 'f', 'g', '\u2019', 'h', '\u201D', 'i',
    ]);
  });
});

describe('T7-B23 literal primes', () => {
  it.each([
    ["'", "'"], ["''", "''"], ["'^2", "'^{2}"], ["x'", "x'"], ["x''", "x''"], ["x'''", "x'''"],
    ["x'_0", "x_{0}'"], ["x_0'", "x_{0}'"], ["(x+y)'", "(x+y)'"], ["\\frac{a}{b}'", "\\frac{a}{b}'"],
    ["+''", "+''"], ["x'^2", "x'^{2}"], ["x'^{2}_i", "x_{i}'^{2}"], ["\\sum_i''", "\\sum_{i}''"],
    ["\\lim'", "\\lim'"], ["x\\rq'", "x\\rq'"], ["x'\\rq", "x'\\rq"], ["x^\\prime", "x^{\\prime}"],
    ["\\def\\D{''}x\\D", "x''"], ["x\\noexpand'", "x'"],
  ])('normalizes %s to %s', (source, expected) => {
    expect(canonical(source)).toBe(expected);
    expect(canonical(expected)).toBe(expected);
    const session = createKernelSession();
    expect(session.loadLatex(source)).toEqual({ ok: true });
    expect(session.save()).toEqual({ ok: true, latex: expected });
  });

  it.each([
    ["x^2'", 'duplicate-script', 3],
    ["x' '", 'duplicate-script', 3],
    ["x' ^2", 'duplicate-script', 3],
    ["x'^2'", 'duplicate-script', 4],
    ["x^'", 'invalid-character', 2],
    ["\\sum^2'", 'duplicate-script', 6],
    ['\\text{\\H\\unknown}', 'unsupported-command', 8],
  ])('rejects %s atomically on load or paste', (source, type, position) => {
    const session = createKernelSession();
    expect(session.loadLatex('xy')).toEqual({ ok: true });
    session.insertText('z');
    const before = session.getDoc();
    const selection = session.getSelection();
    for (const result of [session.loadLatex(source), session.pasteLatex(source)]) {
      expect(result).toMatchObject({ ok: false, diagnostics: [{ type, position }] });
    }
    expect(session.getDoc()).toBe(before);
    expect(session.getSelection()).toEqual(selection);
    expect(session.undo()).toBe(true);
    expect(session.save()).toEqual({ ok: true, latex: 'xy' });
    expect(session.redo()).toBe(true);
    expect(session.save()).toEqual({ ok: true, latex: 'xyz' });
  });

  it('types and deletes one prime at a time, and unwraps a base after removing the last prime', () => {
    const session = createKernelSession();
    expect(session.insertText("x'''", false)).toBe(true);
    for (const expected of ["x''", "x'", "x"]) {
      expect(session.deleteBackward()).toBe(true);
      expect(session.save()).toEqual({ ok: true, latex: expected });
    }
    expect(session.undo()).toBe(true);
    expect(session.save()).toEqual({ ok: true, latex: "x'" });
    expect(session.redo()).toBe(true);
    session.selectAll();
    expect(session.insertText("'", false)).toBe(true);
    expect(session.save()).toEqual({ ok: true, latex: "'" });
    expect(session.deleteBackward()).toBe(true);
  });

  it('attaches pasted primes to the previous atom and refuses a duplicate explicit script', () => {
    const session = createKernelSession();
    expect(session.loadLatex('x_i')).toEqual({ ok: true });
    expect(session.pasteLatex("''^2")).toEqual({ ok: true });
    expect(session.save()).toEqual({ ok: true, latex: "x_{i}''^{2}" });
    const doc = session.getDoc();
    const caret = session.getSelection();
    expect(session.pasteLatex(" '")).toMatchObject({
      ok: false, diagnostics: [{ type: 'duplicate-script', position: 1 }],
    });
    expect(session.getDoc()).toBe(doc);
    expect(session.getSelection()).toEqual(caret);
  });

  it('copies a selected superscript glyph as an explicit prime without changing the original', () => {
    const session = createKernelSession();
    expect(session.loadLatex("x''")).toEqual({ ok: true });
    const node = session.getDoc().root.children[0];
    if (node.type !== 'scripts' || !node.sup) throw new Error('expected scripts');
    session.setRange({ rowId: node.sup.id, offset: 0 }, { rowId: node.sup.id, offset: 1 });
    expect(session.copySelection()).toEqual({ ok: true, latex: '\\prime' });
    expect(session.pasteLatex('\\prime')).toEqual({ ok: true });
    const save = session.save();
    if (!save.ok) throw new Error('incomplete formula');
    expect(canonical(save.latex)).toBe(save.latex);
  });
});
