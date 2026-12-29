import { expect, it } from 'vitest';
import { parseLatex } from '../src/index';
import { fontStyleOfNode } from '../src/layout/spacing';
import { assertMixedSymbolAtoms, registerSymbolAtomTests } from './symbol-atom-tests';
import { t7b10Symbols } from './t7-b10-misc-symbols.cases';

registerSymbolAtomTests(t7b10Symbols, 'ord', 'axb', { '\u2026': 'dots' });

it.each(t7b10Symbols)('renders \\%s upright in math mode', (command) => {
  const result = parseLatex('a\\' + command + ' b');
  if (!result.ok) throw new Error('Unable to parse the symbol');
  expect(fontStyleOfNode(result.doc.root.children[1])).toBe('normal');
});

const sameClassPairs = [
  ['mathsterling', 'pounds', '\u00A3'], // U+00A3
  ['circledR', 'textregistered', '\u00AE'], // U+00AE
  ['mathellipsis', 'ldots', '\u2026'], // U+2026
] as const;

it.each(sameClassPairs)('keeps the spellings of \\%s and \\%s', (first, second, glyph) => {
  assertMixedSymbolAtoms([[first, 'ord'], [second, 'ord']], glyph, 'axbxc');
});

const crossClassPairs = [
  ['perp', 'bot', '\u22A5', 'rel', 'a=bxc'], // U+22A5
  ['dagger', 'dag', '\u2020', 'bin', 'a+bxc'], // U+2020
  ['ddagger', 'ddag', '\u2021', 'bin', 'a+bxc'], // U+2021
] as const;

it.each(crossClassPairs)('keeps the spellings and spacing of \\%s and \\%s', (existing, added, glyph, mathClass, control) => {
  assertMixedSymbolAtoms([[existing, mathClass], [added, 'ord']], glyph, control);
});
