import { describe, expect, it } from 'vitest';
import { createKernelSession, parseLatex, serializeFormulaDoc } from '../src/index';
import { layoutFormula } from '../src/layout/layout';
import { mathClassOfNode } from '../src/layout/spacing';
import type { FormulaDoc } from '../src/kernel/types';
import { textFontCommands, textLetters, textSpaceCases } from './t7-b15-text-letters.cases';

function parse(source: string): FormulaDoc {
  const result = parseLatex(source);
  if (!result.ok) throw new Error(source + ': ' + JSON.stringify(result.diagnostics));
  return result.doc;
}

function textRow(doc: FormulaDoc) {
  const node = doc.root.children[0];
  if (node.type !== 'text') throw new Error('Expected rich text');
  return node.content;
}

const metrics = { measureText: (char: string) => ({ width: char === ' ' ? 8 : 16, height: 32 }) };

function textBoxes(source: string) {
  return layoutFormula(parse(source), metrics, { fontSize: 32 }).root.children![0].children![0].children!;
}

describe.each(textFontCommands)('T7-B15 %s text slot', (font) => {
  it.each(textLetters)('preserves %s through import, Unicode input and reopening', (command, glyph) => {
    const latex = '\\' + font + '{\\' + command + '}';
    const symbol = { type: 'symbol', command, value: glyph };
    const doc = parse(latex);
    const row = textRow(doc);
    expect(row.children).toEqual([expect.objectContaining(symbol)]);
    expect(serializeFormulaDoc(doc)).toBe(latex);
    expect(textRow(parse('\\' + font + '{' + glyph + '}')).children)
      .toEqual([expect.objectContaining(symbol)]);

    const session = createKernelSession();
    expect(session.loadLatex('\\' + font + '{}')).toEqual({ ok: true });
    session.setCaret(textRow(session.getDoc()).id, 0);
    expect(session.insertText(glyph)).toBe(true);
    expect(session.getSelection().offset).toBe(1);
    expect(session.save()).toEqual({ ok: true, latex });
    expect(session.loadLatex(latex)).toEqual({ ok: true });
    expect(session.save()).toEqual({ ok: true, latex });
    expect(textRow(session.getDoc()).children).toEqual([expect.objectContaining(symbol)]);
  });

  it('retains the five B14 control symbols as individual atoms', () => {
    const latex = '\\' + font + '{\\#\\$\\%\\&\\_ a}';
    const doc = parse(latex);
    const row = textRow(doc);
    for (const [index, glyph] of Array.from('#$%&_').entries()) {
      expect(row.children[index]).toMatchObject({ type: 'symbol', value: glyph, command: glyph });
    }
    expect(serializeFormulaDoc(doc)).toBe(latex);
  });
});

describe('T7-B15 whitespace, macros and diagnostics', () => {
  it.each(textSpaceCases)('keeps the visible atoms and advance of %s', (source, canonical, text) => {
    const doc = parse(source);
    expect(textRow(doc).children).toEqual(Array.from(text, (value) => expect.objectContaining({ value })));
    expect(serializeFormulaDoc(doc)).toBe(canonical);
    expect(serializeFormulaDoc(parse(canonical))).toBe(canonical);
    const boxes = textBoxes(source);
    const canonicalBoxes = textBoxes(canonical);
    expect(boxes.map(({ text, x, width }) => [text, x, width]))
      .toEqual(canonicalBoxes.map(({ text, x, width }) => [text, x, width]));
    expect(boxes.filter((item) => item.text === ' ').map((item) => item.width))
      .toEqual(Array.from(text).filter((char) => char === ' ').map(() => 8));
  });

  it.each([
    ['\\newcommand{\\ae}{X}\\text{\\ae b}', '\\text{X b}'],
    ['\\newcommand{\\copyright}{X}\\copyright', 'X'],
  ])('keeps gullet precedence for %s', (source, canonical) => {
    expect(serializeFormulaDoc(parse(source))).toBe(canonical);
  });

  it.each(textLetters)('separates math and the two color boxes from text for %s', (command, glyph) => {
    if (command !== 'copyright') {
      expect(parseLatex('x\\' + command)).toMatchObject({
        ok: false, diagnostics: [{ type: 'unsupported-command', position: 1 }],
      });
    }
    expect(parseLatex(glyph)).toMatchObject({
      ok: false, diagnostics: [{ type: 'invalid-character', position: 0 }],
    });
    for (const prefix of ['\\colorbox{red}{', '\\fcolorbox{red}{blue}{']) {
      for (const [source, type] of [['\\' + command, 'unsupported-command'], [glyph, 'invalid-character']]) {
        expect(parseLatex(prefix + source + '}')).toMatchObject({
          ok: false, diagnostics: [{ type, position: prefix.length }],
        });
      }
      const session = createKernelSession();
      expect(session.loadLatex(prefix + 'x}')).toEqual({ ok: true });
      const doc = session.getDoc();
      const box = doc.root.children[0];
      if (box.type !== 'colorBox') throw new Error('Expected a color box');
      session.setCaret(box.body.id, 1);
      expect(session.insertText(glyph)).toBe(false);
      for (const source of ['\\' + command, glyph, '\\#', '\\$', '\\%', '\\&', '\\_']) {
        expect(session.pasteLatex(' x' + source)).toMatchObject({
          ok: false, diagnostics: [{ type: 'invalid-character', position: 2 }],
        });
      }
      expect(session.getDoc()).toBe(doc);
      expect(session.getSelection()).toEqual({ rowId: box.body.id, offset: 1 });
      expect(session.canUndo()).toBe(false);
    }
  });

  it.each([
    ['\\text{\\aeb}', 'unsupported-command', 6],
    ['\\text{x\\spaceb}', 'unsupported-command', 7],
    ['\\text{x\\frac{1}{2}}', 'unsupported-command', 7],
    ['\\text{x{+}}', 'invalid-character', 8],
    ['\\text{A\u030A}', 'invalid-character', 7], // U+030A combining ring
    ['\\text{a\u030A}', 'invalid-character', 7],
    ['\\text{\\textcopyright}', 'unsupported-command', 6],
    ['\\TextOrMath{a}{b}', 'unsupported-command', 0],
    ['\\colorbox{red}{\\space}', 'unsupported-command', 15],
  ])('keeps the first original offset for %s', (source, type, position) => {
    expect(parseLatex(source)).toMatchObject({ ok: false, diagnostics: [{ type, position }] });
  });

  // T7-B20 enables control space in text and \space in math. The color box still uses literal text.
  it.each(['\\text{\\ }', '\\space'])('preserves the explicit space enabled by T7-B20 in %s', (source) => {
    const result = parseLatex(source);
    if (!result.ok) throw new Error(JSON.stringify(result.diagnostics));
    expect(serializeFormulaDoc(result.doc)).toBe(source);
  });

  it('copies and re-pastes visible whitespace, and rejects invalid paste or import atomically', () => {
    const session = createKernelSession();
    expect(session.loadLatex('\\text{a}')).toEqual({ ok: true });
    const id = textRow(session.getDoc()).id;
    session.setCaret(id, 1);
    expect(session.insertText('\u00E6 b')).toBe(true);
    session.setRange({ rowId: id, offset: 1 }, { rowId: id, offset: 4 });
    const source = '\\ae\\space b';
    expect(session.copySelection()).toEqual({ ok: true, latex: source });
    const doc = session.getDoc();
    const range = session.getSelection();
    for (const [bad, position] of [
      ['  \\aeb', 2], ['\\ae \t\r\n\\frac{1}{2}', 7], [' a   {+}', 6], ['A\u030A', 1],
      ['\\newcommand{\\ae}{X}', 0], ['\\>', 0],
    ] as const) {
      expect(session.pasteLatex(bad)).toMatchObject({
        ok: false, diagnostics: [{ type: 'invalid-character', position }],
      });
    }
    expect(session.loadLatex('\\text{\\aeb}')).toMatchObject({ ok: false });
    expect(session.getDoc()).toBe(doc);
    expect(session.getSelection()).toEqual(range);
    expect(session.undo()).toBe(true);
    expect(session.save()).toEqual({ ok: true, latex: '\\text{a}' });
    expect(session.canUndo()).toBe(false);
    expect(session.redo()).toBe(true);
    session.setCaret(id, 4);
    expect(session.pasteLatex(source)).toEqual({ ok: true });
    expect(session.save()).toEqual({ ok: true, latex: '\\text{a' + source + source + '}' });
    expect(textRow(session.getDoc()).children).toHaveLength(7);
  });

  it('retains math copyright as an upright ordinary atom with scripts and spacing', () => {
    const latex = 'a+\\copyright_i^2=b';
    const doc = parse(latex);
    const scripted = doc.root.children[2];
    expect(scripted).toMatchObject({
      type: 'scripts',
      base: { children: [{ type: 'symbol', value: '\u00A9', command: 'copyright' }] },
      sub: { children: [{ value: 'i' }] },
      sup: { children: [{ value: '2' }] },
    });
    expect(mathClassOfNode(scripted)).toBe('ord');
    const boxes = layoutFormula(doc, metrics, { fontSize: 32 }).root.children!;
    expect(boxes[2].children![0].children![0]).toMatchObject({ text: '\u00A9', fontStyle: 'normal' });
    expect(boxes[2].x - boxes[1].x - boxes[1].width).toBeCloseTo(32 * 2 / 9);
    expect(boxes[3].x - boxes[2].x - boxes[2].width).toBeCloseTo(32 * 5 / 18);
    expect(serializeFormulaDoc(doc)).toBe('a+\\copyright_{i}^{2}=b');
    expect(parseLatex(serializeFormulaDoc(doc))).toMatchObject({ ok: true });
  });
});
