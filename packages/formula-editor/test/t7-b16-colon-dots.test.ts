import { describe, expect, it } from 'vitest';
import { createKernelSession, parseLatex, serializeFormulaDoc } from '../src/index';
import { layoutFormula } from '../src/layout/layout';
import type { FormulaLayoutBox } from '../src/layout/types';
import { demotedBinaryModIndices, mathClassOfNode } from '../src/layout/spacing';
import { textFontCommands } from './t7-b15-text-letters.cases';
import { mathCommands, textGlyphs } from './t7-b16-colon-dots.cases';

const fontSize = 32;
const metrics = { measureText: () => ({ width: 16, height: 32 }) };

function parse(source: string) {
  const result = parseLatex(source);
  if (!result.ok) throw new Error(source + ': ' + JSON.stringify(result.diagnostics));
  return result.doc;
}

function boxes(source: string) {
  return layoutFormula(parse(source), metrics, { fontSize }).root.children!;
}

function rowContents(box: FormulaLayoutBox, slot = 0) {
  return box.children![slot].children!;
}

function gaps(nodes: readonly FormulaLayoutBox[], em = fontSize) {
  return nodes.slice(1).map((node, index) => (node.x - nodes[index].x - nodes[index].width) / em);
}

function closeTo(actual: readonly number[], expected: readonly number[]) {
  expect(actual).toHaveLength(expected.length);
  actual.forEach((value, index) => expect(value).toBeCloseTo(expected[index], 4));
}

describe('T7-B16 command and mode coverage', () => {
  it.each(mathCommands)('round-trips math %s', (command, glyph, mathClass) => {
    const source = (command === 'rq' ? 'x' : '') + '\\' + command;
    const doc = parse(source);
    const [node] = doc.root.children;
    expect(mathClassOfNode(node)).toBe(mathClass);
    expect(node).toMatchObject(command === 'rq'
      ? { type: 'scripts', sup: { children: [{ type: 'symbol', value: glyph, command }] } }
      : { type: 'symbol', value: glyph, command });
    expect(serializeFormulaDoc(doc)).toBe(source);
    expect(serializeFormulaDoc(parse(serializeFormulaDoc(doc)))).toBe(source);
  });

  describe.each(textFontCommands)('%s', (font) => {
    const prefix = '\\' + font + '{';
    it.each(mathCommands)('enforces the text-mode contract for %s', (command, glyph) => {
      const source = prefix + '\\' + command + '}';
      const allowed = textGlyphs.some(([allowed]) => allowed === command) || command === 'dotsc' || command === 'dotso';
      if (!allowed) {
        expect(parseLatex(source)).toMatchObject({
          ok: false, diagnostics: [{ type: 'unsupported-command', position: prefix.length }],
        });
        return;
      }
      const saved = serializeFormulaDoc(parse(source));
      expect(saved).toBe(source);
      expect(parse(saved).root.children[0]).toMatchObject({
        type: 'text', content: { children: [{ type: 'symbol', command, value: command === 'rq' ? '\u2019' : glyph }] },
      });
    });

    it.each(textGlyphs)('normalizes imported, typed and pasted Unicode to %s', (command, glyph) => {
      expect(serializeFormulaDoc(parse(prefix + glyph + '}'))).toBe(prefix + '\\' + command + '}');
      const session = createKernelSession();
      session.loadLatex(prefix + '}');
      const [value] = session.getDoc().root.children;
      if (value.type !== 'text') throw new Error('Expected text slot');
      session.setCaret(value.content.id, 0);
      expect(session.insertText(glyph)).toBe(true);
      expect(session.pasteLatex(glyph)).toEqual({ ok: true });
      expect(session.save()).toEqual({ ok: true, latex: prefix + ('\\' + command).repeat(2) + '}' });
    });

    it('keeps straight quotes and rejects a backtick', () => {
      expect(serializeFormulaDoc(parse(prefix + "'\"}"))).toBe(prefix + "'\"}");
      expect(parseLatex(prefix + "\x60}")).toMatchObject({
        ok: false, diagnostics: [{ type: 'invalid-character', position: prefix.length }],
      });
    });
  });

  it.each(['\\colorbox{red}{', '\\fcolorbox{red}{blue}{'])('enforces the literal color box whitelist in %s', (prefix) => {
    const session = createKernelSession();
    const source = prefix + "'\"}";
    expect(session.loadLatex(source)).toEqual({ ok: true });
    expect(session.save()).toEqual({ ok: true, latex: source });
    const before = session.getDoc();
    const [box] = before.root.children;
    if (box.type !== 'colorBox') throw new Error('Expected color box');
    session.setCaret(box.body.id, 2);
    const selection = session.getSelection();
    for (const char of [...textGlyphs.map(([, glyph]) => glyph), '\x60']) {
      expect(parseLatex(prefix + char + '}')).toMatchObject({
        ok: false, diagnostics: [{ type: 'invalid-character', position: prefix.length }],
      });
      expect(session.insertText(char)).toBe(false);
      expect(session.pasteLatex(' a' + char)).toMatchObject({
        ok: false, diagnostics: [{ type: 'invalid-character', position: 2 }],
      });
    }
    for (const [command] of mathCommands) {
      const word = '\\' + command;
      expect(parseLatex(prefix + word + '}')).toMatchObject({
        ok: false, diagnostics: [{ type: 'unsupported-command', position: prefix.length }],
      });
      expect(session.pasteLatex(' a' + word)).toMatchObject({
        ok: false, diagnostics: [{ type: 'invalid-character', position: 2 }],
      });
    }
    expect(session.insertStructure({ type: 'symbol', command: 'dots' })).toBe(false);
    expect(session.getDoc()).toBe(before);
    expect(session.getSelection()).toEqual(selection);
    expect(session.canUndo()).toBe(false);
    expect(session.insertText("'\"")).toBe(true);
    expect(session.pasteLatex("'\"")).toEqual({ ok: true });
    expect(session.save()).toEqual({ ok: true, latex: prefix + "'\"".repeat(3) + '}' });
  });

  it.each(textGlyphs)('rejects the bare Unicode for %s in math', (_, glyph) => {
    expect(parseLatex(glyph)).toMatchObject({ ok: false, diagnostics: [{ type: 'invalid-character', position: 0 }] });
    expect(createKernelSession().insertText(glyph)).toBe(false);
  });

  it.each([
    [String.raw`\newcommand{\ratio}{X}a\ratio b`, 'aXb'],
    [String.raw`\newcommand{\dots}{X}\text{\dots}`, String.raw`\text{X}`],
    [String.raw`\newcommand{\rq}{X}x\rq`, 'xX'],
    [String.raw`{\def\rq{X}x\rq}y\rq`, String.raw`{xX}y\rq`],
    [String.raw`\colonequals`, String.raw`\coloneqq`],
    [String.raw`\text{\lq abc\rq}`, String.raw`\text{\lq abc\rq}`],
    [String.raw`\text{\space\lq\space abc\rq\space}`, String.raw`\text{\space\lq\space abc\rq\space}`],
  ])('preserves expanded spelling and control-word boundaries for %s', (input, saved) => {
    expect(serializeFormulaDoc(parse(input))).toBe(saved);
    expect(serializeFormulaDoc(parse(saved))).toBe(saved);
  });

  it.each([
    [String.raw`\rq x`, 'missing-base', 0], [String.raw`x+\rq`, 'missing-base', 2],
    [String.raw`x\rq_i\rq`, 'duplicate-script', 6], [String.raw`x\rq_{ij}\rq`, 'duplicate-script', 9],
    [String.raw`x^2\rq`, 'duplicate-script', 3], [String.raw`x\rq^2\rq`, 'duplicate-script', 6],
    [String.raw`\text{\lqabc}`, 'unsupported-command', 6],
    [String.raw`\left\ratio x\right)`, 'invalid-character', 5], [String.raw`\left: x\right)`, 'invalid-character', 5],
    ['x,y', 'invalid-character', 1], ['x;y', 'invalid-character', 1],
    ["x'", 'invalid-character', 1], ['x\x60', 'invalid-character', 1],
  ])('diagnoses %s at the original position', (source, type, position) => {
    expect(parseLatex(source)).toMatchObject({ ok: false, diagnostics: [{ type, position }] });
  });

  it('uses the existing source mapping for a conflicting prime from a macro body', () => {
    const source = String.raw`\def\p{\rq}x^2\p`;
    expect(parseLatex(source)).toMatchObject({
      ok: false, diagnostics: [{ type: 'duplicate-script', position: source.indexOf('\\rq') }],
    });
  });

  it.each([
    [String.raw`x_i\rq\rq`, String.raw`x_{i}\rq\rq`, ['\u2032', '\u2032']],
    [String.raw`x\rq\rq_i`, String.raw`x_{i}\rq\rq`, ['\u2032', '\u2032']],
    [String.raw`x\rq^2`, String.raw`x\rq^{2}`, ['\u2032', '2']],
    [String.raw`x^\prime`, String.raw`x^{\prime}`, ['\u2032']],
  ])('keeps prime atoms and explicit power editable in %s', (source, saved, sup) => {
    expect(serializeFormulaDoc(parse(source))).toBe(saved);
    expect(parse(saved).root.children[0]).toMatchObject({
      type: 'scripts', sup: { children: sup.map((value) => expect.objectContaining({ value })) },
    });
  });
});

describe('T7-B16 math layout', () => {
  it.each([
    ['a:b', [5 / 18, 5 / 18]],
    [String.raw`a\colon b`, [0, 1 / 6]],
    [String.raw`a\colon=b`, [0, 5 / 18, 5 / 18]],
    [String.raw`a\colon_i b`, [0, 1 / 6]],
    [String.raw`a\cdotp\ldotp b`, [0, 1 / 6, 1 / 6]],
    ['a+b', [2 / 9, 2 / 9]],
  ])('uses ordered class spacing in %s', (source, expected) => closeTo(gaps(boxes(source)), expected));

  it.each(mathCommands.slice(1, 7))('raises and positions every colon in %s', (command, glyph) => {
    const symbol = '\\' + command;
    const [before, relation, after] = boxes('a' + symbol + ' b');
    closeTo(gaps([before, relation, after]), [5 / 18, 5 / 18]);
    const parts = relation.glyphs!;
    expect(parts.map((part) => part.text).join('')).toBe(glyph);
    const referenceY = before.y + before.height / 2;
    for (const part of parts) {
      expect(relation.y + part.y - referenceY).toBeCloseTo(part.text === ':' ? -fontSize * 0.0347 : 0, 4);
    }
    function verifyParts(glyphs: typeof parts, em: number) {
      closeTo(glyphs.slice(1).map((part, index) => part.x - glyphs[index].x), [
        16 - 1.2 * em / 18, 16 - 0.9 * em / 18,
      ].slice(0, glyphs.length - 1));
    }
    verifyParts(parts, fontSize);
    const [scriptBefore, scripted, scriptAfter] = boxes('a' + symbol + '_i^2 b');
    closeTo(gaps([scriptBefore, scripted, scriptAfter]), [5 / 18, 5 / 18]);
    expect(rowContents(scripted)[0].text).toBe(glyph);
    const nested = rowContents(boxes('x_{a' + symbol + '_i^2 b}')[0], 1);
    closeTo(gaps(nested, fontSize * 0.68), [0, 0]);
    verifyParts(rowContents(nested[1])[0].glyphs!, fontSize * 0.68);
  });

  it.each([
    [String.raw`a\dots+b`, '\u22EF'], [String.raw`a\dots=b`, '\u22EF'],
    [String.raw`a\dots\cdot b`, '\u22EF'], [String.raw`a\dots\int b`, '\u22EF'],
    [String.raw`a\dots\sum b`, '\u22EF'], [String.raw`\def\next{+}a\dots\next b`, '\u22EF'],
    [String.raw`a\dots b`, '\u2026'], [String.raw`a\dots`, '\u2026'],
    [String.raw`a\dots\,=b`, '\u2026'], [String.raw`a\dots{=}b`, '\u2026'],
    [String.raw`a\dots\\=b`, '\u2026'], [String.raw`a\dots\sin b`, '\u2026'],
    [String.raw`a\dotsc+b`, '\u2026'], [String.raw`a\dotso+b`, '\u2026'],
  ])('picks the ellipsis using one neighbor in %s', (source, glyph) => expect(boxes(source)[1].text).toBe(glyph));

  it('applies low-dot glue before a supported close or period, including scripts', () => {
    closeTo(gaps(boxes(String.raw`a\dotsc.b`)), [0, 1 / 6, 0]);
    closeTo(gaps(boxes(String.raw`a\dots\rangle`)), [0, 1 / 6]);
    closeTo(gaps(rowContents(boxes(String.raw`x_{a\dotso.}`)[0], 1), fontSize * 0.68), [0, 1 / 6]);
    const [group] = boxes(String.raw`(a\dotso)`);
    expect(group.children![0].width).toBeCloseTo(32 + fontSize / 6, 4);
    const [invisible] = boxes(String.raw`\left(a\dotso\right.`);
    expect(invisible.children![0].width).toBeCloseTo(32, 4);
    const scripted = boxes(String.raw`a\dots^2.b`);
    expect(rowContents(scripted[1])[0].text).toBe('\u2026');
    closeTo(gaps(scripted), [0, 0, 0]);
    closeTo(gaps(boxes(String.raw`a\dotsc\,.b`)), [0, 0, 0, 0]);
    expect(serializeFormulaDoc(parse(String.raw`a\dotsc.b`))).toBe(String.raw`a\dotsc.b`);
  });

  it('reserves vertical-dot ascent without adding width or shifting the glyph baseline', () => {
    const [a, dots] = boxes(String.raw`a\vdots`);
    expect(dots).toMatchObject({ width: 16, height: 64, textY: 48, text: '\u22EE' });
    expect(dots.y + dots.textY!).toBe(a.y + a.height / 2);
    const [textDots] = rowContents(boxes(String.raw`\textit{\vdots}`)[0]);
    expect(textDots).toMatchObject({ width: 16, height: 32, fontStyle: 'italic', text: '\u22EE' });
  });

  it.each([
    [String.raw`a\bmod+b`, ['ord', 'bin', 'bin', 'ord'], [2 / 9, 2 / 9, 2 / 9], [5 / 18, 5 / 18, 2 / 9]],
    [String.raw`a\bmod\bmod b`, ['ord', 'bin', 'ord', 'ord'], [2 / 9, 2 / 9, 0], [5 / 18, 1 / 3, 1 / 18]],
    [String.raw`\bmod\bmod b`, ['ord', 'bin', 'ord'], [2 / 9, 2 / 9], [1 / 3, 5 / 18]],
    [String.raw`a\bmod b`, ['ord', 'bin', 'ord'], [2 / 9, 2 / 9], [5 / 18, 5 / 18]],
    [String.raw`\bmod a`, ['ord', 'ord'], [0], [1 / 18]],
    [String.raw`a\bmod=b`, ['ord', 'ord', 'rel', 'ord'], [0, 5 / 18, 5 / 18], [1 / 18, 1 / 3, 5 / 18]],
  ])('keeps effective classes and both kinds of gap in %s', (source, classes, outer, total) => {
    const nodes = parse(source).root.children;
    const demoted = demotedBinaryModIndices(nodes);
    expect(nodes.map((node, index) => demoted.has(index) ? 'ord' : mathClassOfNode(node))).toEqual(classes);
    const items = boxes(source);
    closeTo(gaps(items), outer);
    const pads = items.map((box) => box.text === 'mod' ? (box.width - 16) / (2 * fontSize) : 0);
    closeTo(gaps(items).map((gap, index) => gap + pads[index] + pads[index + 1]), total);
  });

  it('keeps mod fixed pads in scripts and uses semantic neighbors across explicit spaces', () => {
    const [script] = boxes(String.raw`x_{a\bmod\bmod b}`);
    const items = rowContents(script, 1);
    const em = fontSize * 0.68;
    closeTo(gaps(items, em), [0, 0, 0]);
    const pads = items.map((box) => box.text === 'mod' ? (box.width - 16) / (2 * em) : 0);
    closeTo(gaps(items, em).map((gap, index) => gap + pads[index] + pads[index + 1]), [5 / 18, 5 / 9, 5 / 18]);
    const [a, mod, b] = boxes(String.raw`a\bmod_i^2 b`);
    closeTo(gaps([a, mod, b]), [2 / 9, 2 / 9]);
    expect(rowContents(mod)[0].width).toBeCloseTo(16 + 2 * fontSize / 18, 4);
    expect([...demotedBinaryModIndices(parse(String.raw`a\,\bmod\,b`).root.children)]).toEqual([]);
    expect([...demotedBinaryModIndices(parse(String.raw`a\,\bmod\,=b`).root.children)]).toEqual([2]);
    expect([...demotedBinaryModIndices(parse(String.raw`a\\\bmod b`).root.children)]).toEqual([2]);
    closeTo(gaps(boxes(String.raw`a\operatorname{mod} b`)), [1 / 6, 1 / 6]);
    closeTo(gaps(rowContents(boxes(String.raw`x_{a:b\colon c}`)[0], 1), em), [0, 0, 0, 0]);
  });
});
