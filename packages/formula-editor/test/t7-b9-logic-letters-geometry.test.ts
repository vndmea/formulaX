import { expect, it } from 'vitest';
import { createKernelSession, parseLatex } from '../src/index';
import { layoutFormula } from '../src/layout/layout';
import { fontStyleOfNode, mathClassOfNode } from '../src/layout/spacing';
import { registerSymbolAtomTests } from './symbol-atom-tests';
import { t7b9Symbols } from './t7-b9-logic-letters-geometry.cases';

const controls = { rel: 'a=b', bin: 'a+b', ord: 'axb' } as const;

for (const mathClass of ['rel', 'bin', 'ord'] as const) {
  const cases = t7b9Symbols
    .filter(([, , symbolClass]) => symbolClass === mathClass)
    .map(([command, glyph]) => [command, glyph] as const);
  registerSymbolAtomTests(cases, mathClass, controls[mathClass]);
}

const ordinarySymbols = t7b9Symbols.filter(([, , mathClass]) => mathClass === 'ord');
it.each(ordinarySymbols)('applies the expected font style to \\%s', (command, _glyph, _mathClass, fontStyle) => {
  const result = parseLatex('a\\' + command + ' b');
  if (!result.ok) throw new Error('Unable to parse the symbol');
  expect(fontStyleOfNode(result.doc.root.children[1])).toBe(fontStyle);
});

const sameClass = [
  ['gets', 'leftarrow', '\u2190', 'rel'], // U+2190
  ['land', 'wedge', '\u2227', 'bin'], // U+2227
  ['lor', 'vee', '\u2228', 'bin'], // U+2228
  ['lnot', 'neg', '\u00AC', 'ord'], // U+00AC
  ['hslash', 'hbar', '\u210F', 'ord'], // U+210F
  ['Box', 'square', '\u25A1', 'ord'], // U+25A1
  ['Diamond', 'lozenge', '\u25CA', 'ord'], // U+25CA
] as const;

type SymbolClass = keyof typeof controls;

function assertMixedSymbols(
  commands: readonly (readonly [string, SymbolClass])[],
  glyph: string,
  referenceLatex: string,
) {
  const letters = ['a', 'b', 'c', 'd'];
  const latex = 'a' + commands.map(([command], index) => '\\' + command + ' ' + letters[index + 1]).join('');
  const editor = createKernelSession();
  expect(editor.loadLatex(latex)).toEqual({ ok: true });
  const saved = editor.save();
  expect(saved).toEqual({ ok: true, latex });
  if (!saved.ok) throw new Error('Unable to save the mixed symbols');

  const reopened = createKernelSession();
  expect(reopened.loadLatex(saved.latex)).toEqual({ ok: true });
  const doc = reopened.getDoc();
  expect(doc.root.children).toHaveLength(commands.length * 2 + 1);
  for (const [index, [command, mathClass]] of commands.entries()) {
    const node = doc.root.children[index * 2 + 1];
    expect(node).toMatchObject({ type: 'symbol', command, value: glyph });
    expect(mathClassOfNode(node)).toBe(mathClass);
  }
  expect(reopened.save()).toEqual(saved);

  const reference = parseLatex(referenceLatex);
  if (!reference.ok) throw new Error('Unable to parse the spacing control');
  const measurer = { measureText: () => ({ width: 16, height: 32 }) };
  const actual = layoutFormula(doc, measurer, { fontSize: 32 }).root.children!;
  const expected = layoutFormula(reference.doc, measurer, { fontSize: 32 }).root.children!;
  expect(actual).toHaveLength(expected.length);
  const gap = (children: typeof actual, next: number) =>
    children[next].x - children[next - 1].x - children[next - 1].width;
  for (let next = 1; next < actual.length; next += 1) {
    expect(Math.abs(gap(actual, next) - gap(expected, next))).toBeLessThanOrEqual(0.01);
  }
}

it.each(sameClass)('keeps \\%s and \\%s distinct in the same class', (first, second, glyph, mathClass) => {
  const reference = { rel: 'a=b=c', bin: 'a+b+c', ord: 'axbxc' } as const;
  assertMixedSymbols([[first, mathClass], [second, mathClass]], glyph, reference[mathClass]);
});

it('keeps the upward triangle distinct across three spacing classes', () => {
  assertMixedSymbols([['vartriangle', 'rel'], ['bigtriangleup', 'bin'], ['triangle', 'ord']], '\u25B3', 'a=b+cxd'); // U+25B3
});

it('keeps the downward triangle distinct across two spacing classes', () => {
  assertMixedSymbols([['bigtriangledown', 'bin'], ['triangledown', 'ord']], '\u25BD', 'a+bxc'); // U+25BD
});
