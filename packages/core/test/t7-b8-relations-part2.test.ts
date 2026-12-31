import { expect, it } from 'vitest';
import { createKernelSession, parseLatex } from '../src/index';
import { layoutFormula } from '../src/layout/layout';
import { mathClassOfNode } from '../src/layout/spacing';
import { registerSymbolAtomTests } from './symbol-atom-tests';
import { t7b8Relations } from './t7-b8-relations-part2.cases';

registerSymbolAtomTests(t7b8Relations, 'rel', 'a=b');

const relationPairs = [
  ['frown', 'smallfrown', '\u2322'], // U+2322
  ['smile', 'smallsmile', '\u2323'], // U+2323
  ['bowtie', 'Join', '\u22C8'], // U+22C8
  ['vDash', 'models', '\u22A8'], // U+22A8
  ['thickapprox', 'approx', '\u2248'], // U+2248
  ['thicksim', 'sim', '\u223C'], // U+223C
  ['owns', 'ni', '\u220B'], // U+220B
  ['varpropto', 'propto', '\u221D'], // U+221D
  ['shortmid', 'mid', '\u2223'], // U+2223
  ['shortparallel', 'parallel', '\u2225'], // U+2225
] as const;

const relationAndBinaryPairs = [
  ['vartriangleleft', 'lhd', '\u22B2'], // U+22B2
  ['vartriangleright', 'rhd', '\u22B3'], // U+22B3
  ['trianglelefteq', 'unlhd', '\u22B4'], // U+22B4
  ['trianglerighteq', 'unrhd', '\u22B5'], // U+22B5
] as const;

function reopenPair(firstCommand: string, secondCommand: string, glyph: string) {
  const latex = 'a\\' + firstCommand + ' b\\' + secondCommand + ' c';
  const editor = createKernelSession();
  expect(editor.loadLatex(latex)).toEqual({ ok: true });
  const saved = editor.save();
  expect(saved).toEqual({ ok: true, latex });
  if (!saved.ok) throw new Error('Unable to save mixed symbol commands');

  const reopened = createKernelSession();
  expect(reopened.loadLatex(saved.latex)).toEqual({ ok: true });
  const doc = reopened.getDoc();
  expect(doc.root.children).toHaveLength(5);
  expect(doc.root.children[1]).toMatchObject({ type: 'symbol', command: firstCommand, value: glyph });
  expect(doc.root.children[3]).toMatchObject({ type: 'symbol', command: secondCommand, value: glyph });
  expect(reopened.save()).toEqual(saved);
  return doc;
}

it.each(relationPairs)('keeps relation commands \\%s and \\%s distinct', (first, second, glyph) => {
  const { root } = reopenPair(first, second, glyph);
  expect(mathClassOfNode(root.children[1])).toBe('rel');
  expect(mathClassOfNode(root.children[3])).toBe('rel');
});

it.each(relationAndBinaryPairs)('keeps \\%s and \\%s in separate spacing classes', (relation, binary, glyph) => {
  const doc = reopenPair(relation, binary, glyph);
  expect(mathClassOfNode(doc.root.children[1])).toBe('rel');
  expect(mathClassOfNode(doc.root.children[3])).toBe('bin');

  const reference = parseLatex('a=b+c');
  if (!reference.ok) throw new Error('Unable to parse spacing controls');
  const measurer = { measureText: () => ({ width: 16, height: 32 }) };
  const actual = layoutFormula(doc, measurer, { fontSize: 32 }).root.children!;
  const expected = layoutFormula(reference.doc, measurer, { fontSize: 32 }).root.children!;
  expect(actual).toHaveLength(5);
  expect(expected).toHaveLength(5);

  const gap = (children: typeof actual, next: number) =>
    children[next].x - children[next - 1].x - children[next - 1].width;
  expect(gap(expected, 1)).toBeGreaterThan(gap(expected, 3));
  for (let next = 1; next < actual.length; next += 1) {
    expect(Math.abs(gap(actual, next) - gap(expected, next))).toBeLessThanOrEqual(0.01);
  }
});
