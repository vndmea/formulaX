import { expect, it } from 'vitest';
import { parseLatex } from '../src/index';
import { fontStyleOfNode } from '../src/layout/spacing';
import { assertMixedSymbolAtoms, registerSymbolAtomTests } from './symbol-atom-tests';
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

it.each(sameClass)('keeps \\%s and \\%s distinct in the same class', (first, second, glyph, mathClass) => {
  const reference = { rel: 'a=b=c', bin: 'a+b+c', ord: 'axbxc' } as const;
  assertMixedSymbolAtoms([[first, mathClass], [second, mathClass]], glyph, reference[mathClass]);
});

it('keeps the upward triangle distinct across three spacing classes', () => {
  assertMixedSymbolAtoms([['vartriangle', 'rel'], ['bigtriangleup', 'bin'], ['triangle', 'ord']], '\u25B3', 'a=b+cxd'); // U+25B3
});

it('keeps the downward triangle distinct across two spacing classes', () => {
  assertMixedSymbolAtoms([['bigtriangledown', 'bin'], ['triangledown', 'ord']], '\u25BD', 'a+bxc'); // U+25BD
});
