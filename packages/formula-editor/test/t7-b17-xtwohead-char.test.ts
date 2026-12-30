import { describe, expect, it } from 'vitest';
import { createKernelSession, parseLatex, serializeFormulaDoc } from '../src/index';
import { layoutFormula } from '../src/layout/layout';
import { mathClassOfNode } from '../src/layout/spacing';
import type { FormulaLayoutBox } from '../src/layout/types';
import { textFontCommands } from './t7-b15-text-letters.cases';

const arrows = ['xtwoheadleftarrow', 'xtwoheadrightarrow'] as const;
const fontSize = 32;
const metrics = { measureText: () => ({ width: 16, height: 32 }) };

function parse(source: string) {
  const result = parseLatex(source);
  if (!result.ok) throw new Error(source + ': ' + JSON.stringify(result.diagnostics));
  return result.doc;
}

function roundTrip(source: string, saved: string) {
  const doc = parse(source);
  expect(serializeFormulaDoc(doc)).toBe(saved);
  expect(serializeFormulaDoc(parse(saved))).toBe(saved);
  return doc.root.children;
}

function boxes(source: string) {
  return layoutFormula(parse(source), metrics, { fontSize }).root.children!;
}

function gap(left: FormulaLayoutBox, right: FormulaLayoutBox): number {
  return right.x - left.x - left.width;
}

function pathSegments(box: FormulaLayoutBox) {
  return box.marks![0].path.match(/[MHL][^MHL]+/g)!.map((segment) =>
    segment.slice(1).trim().split(' ').map(Number));
}

describe.each(arrows)('T7-B17 %s', (command) => {
  const word = '\\' + command;
  it.each([
    ['{abc}', '{abc}'],
    ['[b]{a}', '[b]{a}'],
    ['[]{a}', '[]{a}'],
    ['{}', '{}'],
    [' x', '{x}'],
  ])('round-trips %s', (input, canonical) => {
    const [node] = roundTrip(word + input, word + canonical);
    expect(node).toMatchObject({ type: 'stretchyArrow', command, above: { type: 'row' } });
    if (node.type !== 'stretchyArrow') throw new Error('missing arrow');
    expect(Boolean(node.below)).toBe(input.startsWith('['));
    expect(mathClassOfNode(node)).toBe('rel');
  });

  it('keeps nested labels and external scripts distinct', () => {
    const nested = word + '[a[b]c]{\\frac{x}{y}}';
    const [script] = roundTrip(nested + '_i^j', nested + '_{i}^{j}');
    expect(script).toMatchObject({
      type: 'scripts',
      base: { children: [{
        type: 'stretchyArrow',
        below: { children: [{ value: 'a' }, { type: 'delimiters' }, { value: 'c' }] },
        above: { children: [{ type: 'frac' }] },
      }] },
      sub: { children: [{ value: 'i' }] },
      sup: { children: [{ value: 'j' }] },
    });
    expect(mathClassOfNode(script)).toBe('rel');
  });

  it.each(['', '[b]', '[b{a}'])('reports an incomplete arrow at the original EOF for %s', (tail) => {
    const source = 'a' + word + tail;
    expect(parseLatex(source)).toMatchObject({
      ok: false, diagnostics: [{ type: 'unclosed-group', position: source.length }],
    });
  });

  it('uses the fixed label size, shaft, tips, baseline and relation gaps', () => {
    const [empty] = boxes(word + '[]{}');
    expect(empty.width).toBeCloseTo(28.416, 3);
    expect(empty.children!.map((child) => child.children![0].placeholderRole)).toEqual(['above', 'below']);
    const [a, arrow, b] = boxes('a' + word + '[b]{x}c');
    const [above, below] = arrow.children!;
    const [shaftStart, shaftEnd, outerTop, outerTip, outerBottom, , innerTip] = pathSegments(arrow);
    expect(arrow.width).toBeCloseTo(37.76, 3);
    expect(above.children![0].fontSize).toBeCloseTo(21.76, 3);
    expect(above.x - arrow.x).toBeCloseTo(10.88, 3);
    expect(above.x).toBe(below.x);
    expect(Math.abs(outerTip[0] - innerTip[0])).toBeCloseTo(5.12, 3);
    expect(Math.abs(shaftStart[0] - shaftEnd[0]) + arrow.marks![0].strokeWidth!).toBeCloseTo(arrow.width, 3);
    expect(outerBottom[1] - outerTop[1] + arrow.marks![0].strokeWidth!).toBeCloseTo(10.688, 3);
    expect(a.y + a.height / 2 - (arrow.y + shaftStart[1])).toBeCloseTo(8, 3);
    expect(arrow.y + outerTop[1] - arrow.marks![0].strokeWidth! / 2 - above.y - above.height).toBeCloseTo(fontSize / 9, 3);
    expect(below.y - (arrow.y + outerBottom[1] + arrow.marks![0].strokeWidth! / 2)).toBeCloseTo(fontSize / 9, 3);
    expect(gap(a, arrow)).toBeCloseTo(fontSize * 5 / 18, 3);
    expect(gap(arrow, b)).toBeCloseTo(fontSize * 5 / 18, 3);
    for (const label of ['{abcd}', '[abcd]{x}']) {
      const [wide] = boxes(word + label);
      expect(wide.width).toBeCloseTo(85.76, 3);
      const [, , top, tip] = pathSegments(wide);
      expect(Math.abs(top[0] - tip[0])).toBeCloseTo(Math.abs(outerTop[0] - outerTip[0]), 3);
    }
    const [p, scriptArrow, q] = boxes('a' + word + '{x}_ic');
    expect(gap(p, scriptArrow)).toBeCloseTo(fontSize * 5 / 18, 3);
    expect(gap(scriptArrow, q)).toBeCloseTo(fontSize * 5 / 18, 3);
    const [first, middle, last] = boxes('z_{a' + word + '{x}_ic}')[0].children![1].children!;
    expect(gap(first, middle)).toBeCloseTo(0, 3);
    expect(gap(middle, last)).toBeCloseTo(0, 3);
  });

  it('honors user definitions before built-in parsing', () => {
    roundTrip('\\newcommand{' + word + '}[1]{#1}' + word + '{a}', 'a');
  });
});

it('mirrors arrow geometry without reflecting the labels', () => {
  const [left, right] = arrows.map((name) => boxes('\\' + name + '[below]{above}')[0]);
  const rightSegments = pathSegments(right);
  pathSegments(left).forEach(([x, y], index) => {
    expect(rightSegments[index][0]).toBeCloseTo(left.width - x, 3);
    expect(rightSegments[index][1]).toBe(y);
  });
  expect(right.children![0].x).toBe(left.children![0].x);
  expect(right.children![1].y).toBe(left.children![1].y);
});

const charCases = [
  ['\\char65', 65],
  ["\\char'101", 65],
  ['\\char"41', 65],
  ['\\char \t\r\n00065', 65],
  ['\\char"263a', 0x263A],
  ['\\char"4E2D', 0x4E2D],
  ['\\char"1f600', 0x1F600],
  ['\\char55', 55],
  ['\\char61', 61],
] as const;

describe('T7-B17 character code', () => {
  it.each(charCases)('keeps %s as one ordinary math atom', (source, code) => {
    const [node] = roundTrip(source, '\\char' + code);
    expect(node).toMatchObject({ type: 'symbol', command: 'char', value: String.fromCodePoint(code) });
    expect(mathClassOfNode(node)).toBe('ord');
  });

  describe.each(textFontCommands)('%s', (font) => {
    const prefix = '\\' + font + '{';
    it.each(charCases)('preserves the value and identity of %s', (source, code) => {
      const canonical = '\\char' + code;
      const [node] = roundTrip(prefix + source + '}', prefix + canonical + '}');
      expect(node).toMatchObject({
        type: 'text', command: font,
        content: { children: [{ type: 'symbol', command: 'char', value: String.fromCodePoint(code) }] },
      });
      const session = createKernelSession();
      session.loadLatex(prefix + '}');
      expect(session.pasteLatex(source)).toEqual({ ok: true });
      expect(session.save()).toEqual({ ok: true, latex: prefix + canonical + '}' });
    });

    it.each(arrows)('rejects the math command %s', (command) => {
      const fragment = '\\' + command + '[a]{b}';
      expect(parseLatex(prefix + fragment + '}')).toMatchObject({
        ok: false, diagnostics: [{ type: 'unsupported-command', position: prefix.length }],
      });
      const session = createKernelSession();
      session.loadLatex(prefix + '}');
      expect(session.pasteLatex(' a' + fragment)).toMatchObject({
        ok: false, diagnostics: [{ type: 'invalid-character', position: 2 }],
      });
    });
  });

  it.each([
    ['\\char65B', '\\char65B'],
    ['\\char65 B', '\\char65B'],
    ['\\char"41B', '\\char1051'],
    ['\\char"41 B', '\\char65B'],
    ["\\char'101 8", '\\char65 8'],
    ['\\char65 7^2', '\\char65 7^{2}'],
    ['\\char65_i', '\\char65_{i}'],
    ['\\char65 \\char55', '\\char65\\char55'],
    ['{\\char65}7', '{\\char65}7'],
    ['\\text{\\char65  B}', '\\text{\\char65B}'],
    ['\\text{\\char65\\space B}', '\\text{\\char65\\space B}'],
    ['\\text{\\char65 7}', '\\text{\\char65 7}'],
    ['\\def\\A{\\char65}\\A', '\\char65'],
    ['\\def\\A{\\char}\\A 65', '\\char65'],
    ['\\newcommand{\\char}{X}\\char65', 'X65'],
    ['\\newcommand{\\char}{X}\\colorbox{red}{\\char65}', '\\colorbox{red}{X65}'],
  ])('saves unambiguously for %s', (source, canonical) => {
    roundTrip(source, canonical);
  });

  it('keeps the exact glyph and ordinary spacing in math and inherits text style', () => {
    const [a, equal, b] = boxes('a\\char61b');
    expect([gap(a, equal), gap(equal, b)]).toEqual([0, 0]);
    expect(equal).toMatchObject({ text: '=', fontStyle: 'normal' });
    const [italic, bold, sans] = boxes('\\textit{\\char65}\\textbf{\\char65}\\mathsf{\\char65}');
    expect(italic.children![0].children![0]).toMatchObject({ text: 'A', fontStyle: 'italic' });
    expect(bold.children![0].children![0]).toMatchObject({ text: 'A', fontWeight: 700 });
    expect(sans.children![0].children![0]).toMatchObject({ text: 'A', fontFamily: expect.stringContaining('Arial') });
    expect(boxes('\\mathbb{\\char65}')[0].children![0].children![0].text).toBe('A');
  });

  it.each([
    ['\\char', 5], ['\\char-1', 5], ['\\char+1', 5], ['\\char{65}', 5],
    ['\\char\x60A', 5], ["\\char'8", 6], ["\\char'1018", 9], ["\\char'1019", 9],
    ['\\char" 41', 6], ['\\char"G', 6], ['\\char1114112', 5],
    ['\\char' + '9'.repeat(1024), 5],
    ['\\char' + '0'.repeat(1024) + ' ', 5],
    ["\\char'" + '7'.repeat(1024) + '8', 1030],
    ['\\text{\\char"00AD}', 12],
    ['\\text{\\char}', 11],
  ])('reports the exact offset for invalid syntax or values in %s', (source, position) => {
    expect(parseLatex(source)).toMatchObject({
      ok: false, diagnostics: [{ type: 'invalid-character', position }],
    });
  });

  it.each([
    0x0, 0x9, 0x20, 0x7F, 0xA0, 0xAD, 0x301, 0x34F, 0x378, 0x200B, 0x202E, 0x2800, 0x3164,
    0xD800, 0xDFFF, 0xE000, 0xFE0F, 0xFFFF, 0x10FFFF, 0x110000,
  ])('rejects code point %i in math and text', (code) => {
    for (const [prefix, suffix] of [['', ''], ['\\text{', '}']]) {
      expect(parseLatex(prefix + '\\char' + code + suffix)).toMatchObject({
        ok: false, diagnostics: [{ type: 'invalid-character', position: prefix.length + 5 }],
      });
    }
  });

  it('maps a bad macro body to its source digit', () => {
    const source = '\\def\\A{\\char"00AD}\\text{\\A}';
    expect(parseLatex(source)).toMatchObject({
      ok: false, diagnostics: [{ type: 'invalid-character', position: source.indexOf('00AD') }],
    });
  });

  it('preserves existing editing history, selection and document after a malformed text paste', () => {
    const session = createKernelSession();
    session.loadLatex('\\text{}');
    session.insertText('X');
    session.insertText('Y');
    session.undo();
    const doc = session.getDoc();
    const selection = session.getSelection();
    const undo = session.canUndo();
    const redo = session.canRedo();
    expect(session.pasteLatex('  a\\char"00AD ')).toMatchObject({
      ok: false, diagnostics: [{ type: 'invalid-character', position: 9 }],
    });
    expect(session.getDoc()).toBe(doc);
    expect(session.getSelection()).toEqual(selection);
    expect(session.canUndo()).toBe(undo);
    expect(session.canRedo()).toBe(redo);
  });

  it.each(['\\colorbox{red}{', '\\fcolorbox{red}{blue}{'])('keeps the literal whitelist in %s', (prefix) => {
    const session = createKernelSession();
    session.loadLatex(prefix + '}');
    for (const fragment of ['\\char65', ...arrows.map((arrow) => '\\' + arrow + '{a}')]) {
      expect(parseLatex(prefix + fragment + '}')).toMatchObject({
        ok: false, diagnostics: [{ type: 'unsupported-command', position: prefix.length }],
      });
      expect(session.pasteLatex(' a' + fragment)).toMatchObject({
        ok: false, diagnostics: [{ type: 'invalid-character', position: 2 }],
      });
    }
    expect(session.canUndo()).toBe(false);
    expect(session.pasteLatex('A')).toEqual({ ok: true });
    expect(session.save()).toEqual({ ok: true, latex: prefix + 'A}' });
  });

  it('retains nearby existing command boundaries and input sets', () => {
    roundTrip('\\twoheadleftarrow\\twoheadrightarrow', '\\twoheadleftarrow\\twoheadrightarrow');
    roundTrip('\\xleftarrow{a}', '\\xleftarrow{a}');
    roundTrip('\\xrightarrow[b]{a}', '\\xrightarrow[b]{a}');
    expect(parseLatex('\\charlie65')).toMatchObject({
      ok: false, diagnostics: [{ type: 'unsupported-command', position: 0 }],
    });
    expect(parseLatex('\u{1F600}')).toMatchObject({ ok: false, diagnostics: [{ type: 'invalid-character' }] });
  });
});
