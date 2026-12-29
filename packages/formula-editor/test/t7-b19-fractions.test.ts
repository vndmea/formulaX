import { describe, expect, it } from 'vitest';
import { createKernelSession, parseLatex, serializeFormulaDoc } from '../src/index';
import { fractionRuleWidth } from '../src/kernel/fraction';
import { getChildRows } from '../src/kernel/nodes';
import type { FormulaFractionNode, FormulaNode } from '../src/kernel/types';
import { layoutFormula } from '../src/layout/layout';
import { mathClassOfNode } from '../src/layout/spacing';
import type { FormulaLayoutBox } from '../src/layout/types';
import { textFontCommands } from './t7-b15-text-letters.cases';

const latex = String.raw;

const commands = [
  ['binom', latex`\binom ab`, latex`\binom{a}{b}`, false],
  ['dbinom', latex`\dbinom{a}{b}`, latex`\dbinom{a}{b}`, false],
  ['tbinom', latex`\tbinom{a}{b}`, latex`\tbinom{a}{b}`, false],
  ['cfrac', latex`\cfrac[ c ]{a}{b}`, latex`\cfrac[c]{a}{b}`, true],
  ['genfrac', latex`\genfrac{\langle}{]}{+.10 em}{ 2 }{a}{b}`, latex`\genfrac{\langle}{]}{0.1em}{2}{a}{b}`, true],
  ['over', latex`a \over b`, latex`{a\over b}`, true],
  ['atop', latex`a \atop b`, latex`{a\atop b}`, false],
  ['choose', latex`a \choose b`, latex`{a\choose b}`, false],
  ['brace', latex`a \brace b`, latex`{a\brace b}`, false],
  ['brack', latex`a \brack b`, latex`{a\brack b}`, false],
  ['above', latex`a \above .1em b`, latex`{a\above{0.1em}b}`, true],
] as const;

function parse(source: string) {
  const result = parseLatex(source);
  if (!result.ok) throw new Error(source + ': ' + JSON.stringify(result.diagnostics));
  return result.doc;
}

function asFraction(node: FormulaNode): FormulaFractionNode {
  if (node.type !== 'frac') throw new Error('Expected a fraction, got ' + node.type);
  return node;
}

function toLatex(source: string) {
  return serializeFormulaDoc(parse(source));
}

const fontSize = 32;
const metrics = { measureText: (text: string, style: { fontSize: number }) => ({
  width: text.length * style.fontSize / 2, height: style.fontSize,
}) };

function boxes(source: string, displayMode = true) {
  return layoutFormula(parse(source), metrics, { fontSize, displayMode }).root.children!;
}

function findFractionBox(box: FormulaLayoutBox): FormulaLayoutBox | undefined {
  if (box.kind === 'frac') return box;
  for (const child of box.children ?? []) {
    const match = findFractionBox(child);
    if (match) return match;
  }
  return undefined;
}

function fractionBox(source: string, displayMode = true) {
  const box = boxes(source, displayMode).map(findFractionBox).find(Boolean);
  if (!box) throw new Error('Expected a fraction box');
  return box;
}

function ruleWidth(box: FormulaLayoutBox) {
  return box.marks?.find((mark) => mark.role === 'frac-rule')?.strokeWidth ?? 0;
}

it.each(commands)('%s uses one ordinary atom, two editable rows and stable source', (name, source, expected, bar) => {
  const doc = parse(source);
  const [node] = doc.root.children;
  expect(asFraction(node).variant?.command).toBe(name);
  expect(mathClassOfNode(node)).toBe('ord');
  expect(getChildRows(node).map(({ role }) => role)).toEqual(['numerator', 'denominator']);
  expect(serializeFormulaDoc(doc)).toBe(expected);
  expect(toLatex(expected)).toBe(expected);
  expect(ruleWidth(fractionBox(source)) > 0).toBe(bar);
});

const scopes = [
  [latex`a+b \over c+d`, latex`{a+b\over c+d}`],
  [latex`x{a \choose b}y`, latex`x{a\choose b}y`],
  [latex`x{{a \choose b}}y`, latex`x{{a\choose b}}y`],
  [latex`{a \over b}_i^j`, latex`{a\over b}_{i}^{j}`],
  [latex`a \over b_i^j`, latex`{a\over b_{i}^{j}}`],
  [latex`\frac{a \over b}{c}`, latex`\frac{{a\over b}}{c}`],
  [latex`a \over {b \atop c}`, latex`{a\over{b\atop c}}`],
  [latex`(a \over b)[c \atop d]`, latex`({a\over b})[{c\atop d}]`],
  [latex`a \over b\\c \over d`, latex`{a\over b}\\{c\over d}`],
  [latex`\left(a \choose b\middle|c\right)`, latex`\left({a\choose b\middle|c}\right)`],
  [latex`\begin{matrix}a \atop b&c\\d&e \over f\end{matrix}`,
    latex`\begin{matrix}{a\atop b}&c\\d&{e\over f}\end{matrix}`],
  [latex`\begin{aligned}a \over b&=c\\d&=e \atop f\end{aligned}`,
    latex`\begin{aligned}{a\over b}&=c\\d&{=e\atop f}\end{aligned}`],
  [latex`\substack{a \over b\\c \atop d}`, latex`\substack{{a\over b}\\{c\atop d}}`],
  [latex`\sqrt[a \over b]{x}`, latex`\sqrt[{a\over b}]{x}`],
  [latex`\color{red}a \over b`, latex`{\color{red}a\over b}`],
  [latex`a \over \color{red}b\\c \over d`, latex`{a\over\color{red}b}\\{c\over d}`],
  [latex`\textcolor{red}{a \over b}`, latex`\textcolor{red}{{a\over b}}`],
  [latex`\color{red}{a \over b}`, latex`\color{red}{a\over b}`],
  [latex`\rm a \over b`, latex`{\rm a\over b}`],
  [latex`a \over \,`, latex`{a\over\,}`],
  [latex`a \over 2`, latex`{a\over2}`],
  [latex`a \above 1ptx`, latex`{a\above{1pt}x}`],
  [latex`a \above{} b`, latex`{a\above{0pt}b}`],
  [latex`\genfrac{.}{.}{0pt}{}{a}{b}`, latex`\genfrac{}{}{0pt}{}{a}{b}`],
  [latex`\genfrac{}{)}{}{}{a}{b}`, latex`\genfrac{}{)}{}{}{a}{b}`],
  [latex`\genfrac{\{}{\}}{-1pt}{}{a}{b}`, latex`\genfrac{\{}{\}}{-1pt}{}{a}{b}`],
  [latex`\def\over{+}a\over b`, 'a+b'],
  [latex`\def\binom#1#2{#1+#2}\binom{a}{b}`, 'a+b'],
  [latex`\newcommand{\fxop}{\over}a \fxop b`, latex`{a\over b}`],
  [latex`\newcommand{\fxsize}{1pt}a \above\fxsize b`, latex`{a\above{1pt}b}`],
  [latex`\newcommand{\fxsize}{-.1em}\genfrac{}{}{\fxsize}{}{a}{b}`,
    latex`\genfrac{}{}{-0.1em}{}{a}{b}`],
] as const;

it.each(scopes)('saves and reopens %s', (source, expected) => {
  expect(toLatex(source)).toBe(expected);
  expect(toLatex(expected)).toBe(expected);
});

it('keeps both argument atom positions and scope owners', () => {
  const outside = parse(latex`{a\over b}_i^j`).root.children[0];
  expect(outside).toMatchObject({ type: 'scripts', base: { children: [{ type: 'frac' }] } });
  const inside = asFraction(parse(latex`a\over b_i^j`).root.children[0]);
  expect(inside.denominator.children[0]).toMatchObject({ type: 'scripts' });
  const root = parse(latex`a \over b\\c \atop d`).root.children;
  expect(root.map((node) => node.type)).toEqual(['frac', 'cr', 'frac']);
  const color = asFraction(parse(latex`\color{red}a\over b`).root.children[0]);
  expect(color.numerator.children[0].type).toBe('color');
  expect(color.denominator.children[0].type).toBe('symbol');
  const group = parse(latex`\left(a\over b\middle|c\right)`).root.children[0];
  expect(group).toMatchObject({ type: 'delimiters', body: { children: [{ denominator: {
    children: [{ type: 'symbol' }, { type: 'middle' }, { type: 'symbol' }],
  } }] } });
});

it.each([
  [latex`\binom{}{b}`, 'numerator'],
  [latex`\cfrac{a}{}`, 'denominator'],
  [latex`\genfrac{}{}{}{}{}{b}`, 'numerator'],
  [latex`\over b`, 'numerator'], [latex`a\atop`, 'denominator'],
  [latex`\above{}`, 'numerator'],
] as const)('imports an empty slot and prevents save for %s', (source, role) => {
  const session = createKernelSession();
  expect(session.loadLatex(source)).toMatchObject({ ok: true });
  const empty = asFraction(session.getDoc().root.children[0])[role];
  expect(session.save()).toEqual({ ok: false, reason: 'incomplete', target: { rowId: empty.id, offset: 0 } });
});

it.each(['frac', 'dfrac', 'tfrac'])('keeps existing %s node, layout and save', (command) => {
  const source = '\\' + command + '{a}{b}';
  const node = asFraction(parse(source).root.children[0]);
  expect(node.variant).toBeUndefined();
  expect(toLatex(source)).toBe(source);
  const box = fractionBox(source);
  const scale = command === 'tfrac' ? 0.7 : 1;
  expect(box.width).toBeCloseTo(16 * scale + 16);
  expect(box.ruleY).toBeCloseTo(fontSize * scale + 9.6);
  expect(box.marks).toBeUndefined();
});

it.each([
  [latex`\binom{a}{b}`, true, 32], [latex`\binom{a}{b}`, false, 22.4],
  [latex`\dbinom{a}{b}`, false, 32], [latex`\tbinom{a}{b}`, true, 22.4],
  [latex`\genfrac{}{}{}{0}{a}{b}`, false, 32], [latex`\genfrac{}{}{}{1}{a}{b}`, true, 22.4],
  [latex`\genfrac{}{}{}{2}{a}{b}`, true, 16], [latex`\genfrac{}{}{}{3}{a}{b}`, false, 16],
  [latex`x_{\binom{a}{b}}`, true, 15.232], [latex`x_{\dbinom{a}{b}}`, true, 21.76],
  [latex`x_{\genfrac{}{}{}{3}{a}{b}}`, true, 10.88],
  [latex`\cfrac{a}{b}`, false, 32],
] as const)('sizes both %s slots for this style', (source, display, size) => {
  for (const slot of fractionBox(source, display).children!) {
    expect(slot.children![0].fontSize).toBeCloseTo(size, 3);
  }
});

it.each([
  ['l', 8], ['c', 24], ['r', 40],
] as const)('aligns continued numerator %s without shifting the denominator', (alignment, offset) => {
  const box = fractionBox('\\cfrac[' + alignment + ']{a}{bcd}');
  const [numerator, denominator] = box.children!;
  expect(box.width).toBeCloseTo(64);
  expect(numerator.x - box.x).toBeCloseTo(offset);
  expect(denominator.x - box.x).toBeCloseTo(8);
  const wider = fractionBox('\\cfrac[' + alignment + ']{abc}{b}');
  const [wideNumerator, narrowDenominator] = wider.children!;
  expect(wideNumerator.x - wider.x).toBeCloseTo(8);
  expect(narrowDenominator.x - wider.x).toBeCloseTo(24);
});

it('reserves the continued numerator strut and grows delimiters with the stack', () => {
  const box = fractionBox(latex`\cfrac{a}{bc}`);
  const [numerator, denominator] = box.children!;
  expect(numerator.y - box.y).toBeCloseTo(11.2);
  expect(denominator.y - (numerator.y + numerator.height)).toBeCloseTo(20.2);
  const short = fractionBox(latex`\binom{a}{b}`);
  const tall = fractionBox(latex`\binom{\frac{a}{b}}{c}`);
  expect(short.marks?.map((mark) => mark.role)).toEqual(['delimiter-open', 'delimiter-close']);
  expect(tall.height).toBeGreaterThan(short.height);
  expect(tall.marks![0].path).not.toBe(short.marks![0].path);
  const oneSide = fractionBox(latex`\genfrac{}{)}{0pt}{}{a}{b}`);
  expect(oneSide.marks?.map((mark) => mark.role)).toEqual(['delimiter-close']);
  expect(oneSide.children![0].x - oneSide.x).toBeCloseTo(8);
  const [left, middle, right] = boxes(latex`x\binom{a}{b}y`);
  expect(middle.x - left.x - left.width).toBeCloseTo(0);
  expect(right.x - middle.x - middle.width).toBeCloseTo(0);
});

it.each([
  ['pt', 3.2], ['mm', 3.2 * 7227 / 2540], ['cm', 3.2 * 7227 / 254], ['in', 3.2 * 72.27],
  ['bp', 3.212], ['pc', 38.4], ['dd', 3.2 * 1238 / 1157], ['cc', 3.2 * 14856 / 1157],
  ['nd', 3.2 * 685 / 642], ['nc', 3.2 * 1370 / 107], ['sp', 3.2 / 65536], ['px', 3.212],
  ['em', 32], ['ex', 13.792], ['mu', 32 / 18],
] as const)('validates and measures unit %s in both commands', (unit, pixels) => {
  for (const source of ['\\genfrac{}{}{1' + unit + '}{}{a}{b}', 'a\\above 1' + unit + ' b']) {
    expect(ruleWidth(fractionBox(source))).toBeCloseTo(pixels, 8);
  }
});

it('keeps a middle delimiter at slot height inside a fraction', () => {
  const [outer] = boxes(latex`\left(a\over b\middle|c\right)`);
  const fraction = findFractionBox(outer)!;
  const middle = fraction.children![1].children!.find((child) => child.kind === 'middle')!;
  expect(middle).toMatchObject({ height: 32, fontSize: 32, text: '∣' });
  expect(middle.y + middle.height).toBeLessThan(outer.y + outer.height);
  expect(outer.marks?.map((mark) => mark.role)).toEqual(['delimiter-open', 'delimiter-close']);
});

it('uses the root size for absolute and local size for relative thickness', () => {
  expect(ruleWidth(fractionBox(latex`x_{\genfrac{}{}{1pt}{}{a}{b}}`))).toBeCloseTo(3.2);
  expect(ruleWidth(fractionBox(latex`x_{\genfrac{}{}{0.1em}{}{a}{b}}`))).toBeCloseTo(2.176);
  expect(ruleWidth(fractionBox(latex`a \above{-1pt}b`))).toBe(0);
  expect(ruleWidth(fractionBox(latex`\genfrac{}{}{-0pt}{}{a}{b}`))).toBe(0);
  expect(ruleWidth(fractionBox(latex`\genfrac{}{}{}{}{a}{b}`))).toBe(1);
});

it.each(['10240pt', '1024em', '18432mu'])('renders finite positive widths at %s', (length) => {
  expect(ruleWidth(fractionBox('a\\above{' + length + '} b'))).toBe(32768);
  const node = asFraction(parse('a\\above{' + length + '} b').root.children[0]);
  const variant = node.variant;
  if (variant?.command !== 'above') throw new Error('Missing above variant');
  expect(fractionRuleWidth(variant.length, Number.MAX_VALUE, Number.MAX_VALUE)).toBe(Number.MAX_SAFE_INTEGER);
  expect(fractionRuleWidth(variant.length, Number.MIN_VALUE, Number.MIN_VALUE)).toBeGreaterThan(0);
});

const giant = '1' + '0'.repeat(308);
const tiny = '0.' + '0'.repeat(400) + '1';
const diagnostics = [
  [latex`\cfrac[]{a}{b}`, 'invalid-character', 7], [latex`\cfrac[lr]{a}{b}`, 'invalid-character', 8],
  [latex`\cfrac[l{a}{b}`, 'unclosed-group', 14], [latex`\cfrac[l]{a}`, 'unclosed-group', 12],
  [latex`\genfrac{]}{[}{}{}{a}{b}`, 'invalid-character', 9],
  [latex`\genfrac{((}{)}{}{}{a}{b}`, 'invalid-character', 10],
  [latex`\genfrac{|}{|}{}{}{a}{b}`, 'invalid-character', 9],
  [latex`\genfrac{\lBrace}{\rBrace}{}{}{a}{b}`, 'invalid-character', 9],
  [latex`\genfrac{}{}{1zz}{}{a}{b}`, 'invalid-character', 14],
  [latex`\genfrac{}{}{1ptx}{}{a}{b}`, 'invalid-character', 16],
  [latex`\genfrac{}{}{2}{}{a}{b}`, 'invalid-character', 14],
  [latex`\genfrac{}{}{}{10}{a}{b}`, 'invalid-character', 16],
  [latex`\genfrac{}{}{}{}{a}`, 'unclosed-group', 19],
  [latex`a \above 1zz b`, 'invalid-character', 10],
  [latex`a \above{2} b`, 'invalid-character', 10],
  [latex`a \above{2  } b`, 'invalid-character', 12],
  [latex`\genfrac{}{}{2  }{}{a}{b}`, 'invalid-character', 16],
  [latex`a \above`, 'unclosed-group', 8],
  [latex`\genfrac{}{}{1025em}{}{a}{b}`, 'invalid-character', 13],
  [latex`a \above{10241pt} b`, 'invalid-character', 9],
  [latex`a \above -18433mu b`, 'invalid-character', 9],
  [latex`a \above{1024.0000000000002em} b`, 'invalid-character', 9],
  [latex`\genfrac{}{}{` + giant + 'pt}{}{a}{b}', 'invalid-character', 13],
  [latex`a \above{` + giant + 'pt} b', 'invalid-character', 9],
  [latex`a \above{` + giant + '0em} b', 'invalid-character', 9],
  [latex`\genfrac{}{}{` + tiny + 'pt}{}{a}{b}', 'invalid-character', 13],
  [latex`a \above{` + tiny + 'pt} b', 'invalid-character', 9],
  [latex`\def\s{1025em}a\above\s b`, 'invalid-character', 7],
  [latex`\def\s#1{#1}a\above{\s{1025em}}b`, 'invalid-character', 23],
  [latex`a \over b \atop c`, 'invalid-character', 10],
  [latex`a \over b \above{bad} c`, 'invalid-character', 10],
  [latex`\left(a \over b\middle| c \atop d\right)`, 'invalid-character', 26],
  [latex`\def\i{\atop}a \over b \i c`, 'invalid-character', 7],
  [latex`x^\over b`, 'invalid-character', 2],
  [latex`a \over ^2`, 'missing-base', 8],
] as const;

it.each(diagnostics)('diagnoses %s at its original position atomically', (source, type, position) => {
  const expected = { ok: false, diagnostics: [{ type, position }] };
  expect(parseLatex(source)).toMatchObject(expected);

  const session = createKernelSession();
  session.loadLatex('a');
  session.setCaret(session.getDoc().root.id, 1);
  session.pasteLatex('b');
  const doc = session.getDoc();
  session.setCaret(doc.root.id, 1);
  session.moveCaretRight(true);
  const selection = session.getSelection();
  expect(session.pasteLatex(source)).toMatchObject(expected);
  expect(session.loadLatex(source)).toMatchObject(expected);
  expect(session.getDoc()).toEqual(doc);
  expect(session.getSelection()).toEqual(selection);
  expect(session.canUndo()).toBe(true);
  expect(session.undo()).toBe(true);
  expect(session.save()).toEqual({ ok: true, latex: 'a' });
});

it('keeps the same logical column between new fraction slots', () => {
  const session = createKernelSession();
  session.loadLatex(latex`\binom{abc}{de}`);
  const node = asFraction(session.getDoc().root.children[0]);
  session.setCaret(node.numerator.id, 1);
  expect(session.moveCaretDown()).toBe(true);
  expect(session.getSelection()).toMatchObject({ rowId: node.denominator.id, offset: 1 });
  expect(session.moveCaretUp()).toBe(true);
  expect(session.getSelection()).toMatchObject({ rowId: node.numerator.id, offset: 1 });
  session.setCaret(node.numerator.id, 3);
  expect(session.moveCaretDown()).toBe(true);
  expect(session.getSelection()).toMatchObject({ rowId: node.denominator.id, offset: 2 });
});

it('classifies new fraction commands with the existing expandable fraction family', () => {
  expect(toLatex(latex`\noexpand\binom{a}{b}`)).toBe('{a}{b}');
  expect(toLatex(latex`a\noexpand\over b`)).toBe('ab');
});

const textPrefixes = [
  ...textFontCommands.map((name) => '\\' + name + '{'),
  latex`\colorbox{red}{`, latex`\fcolorbox{red}{blue}{`,
];

describe.each(commands)('%s math-only mode', (_name, source) => {
  it.each(textPrefixes)('rejects import/paste in %s', (prefix) => {
    const session = createKernelSession();
    session.loadLatex(prefix + 'x}');
    const slot = getChildRows(session.getDoc().root.children[0])[0].row;
    session.setCaret(slot.id, 1);
    const selection = session.getSelection();
    const offset = source.indexOf('\\');
    expect(session.loadLatex(prefix + source + '}')).toMatchObject({
      ok: false, diagnostics: [{ type: 'unsupported-command', position: prefix.length + offset }],
    });
    expect(session.pasteLatex(source)).toMatchObject({
      ok: false, diagnostics: [{ type: 'invalid-character', position: offset }],
    });
    expect(session.getSelection()).toEqual(selection);
    expect(session.save()).toEqual({ ok: true, latex: prefix + 'x}' });
    expect(session.canUndo()).toBe(false);
  });
});
