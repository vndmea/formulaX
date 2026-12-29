import { expect, it } from 'vitest';
import { createKernelSession } from '../src/index';
import { registerSymbolAtomTests } from './symbol-atom-tests';
import { t7b5NegatedRelations } from './t7-b5-negated-relations.cases';

registerSymbolAtomTests(t7b5NegatedRelations, 'rel', 'a=b');

const sharedGlyphs = [
  ['nleqq', 'nleq', '\u2270'],
  ['nleqslant', 'nleq', '\u2270'],
  ['ngeqq', 'ngeq', '\u2271'],
  ['ngeqslant', 'ngeq', '\u2271'],
  ['lvertneqq', 'lneqq', '\u2268'],
  ['gvertneqq', 'gneqq', '\u2269'],
  ['nsubseteqq', 'nsubseteq', '\u2288'],
  ['nsupseteqq', 'nsupseteq', '\u2289'],
  ['varsubsetneq', 'subsetneq', '\u228A'],
  ['varsupsetneq', 'supsetneq', '\u228B'],
  ['varsubsetneqq', 'subsetneqq', '\u2ACB'],
  ['varsupsetneqq', 'supsetneqq', '\u2ACC'],
  ['nshortmid', 'nmid', '\u2224'],
  ['nshortparallel', 'nparallel', '\u2226'],
] as const;

it.each(sharedGlyphs)('keeps \\%s and \\%s distinct after reopening', (existing, added, glyph) => {
  const source = 'a\\' + existing + ' b\\' + added + ' c';
  const first = createKernelSession();
  const reopened = createKernelSession();

  expect(first.loadLatex(source)).toEqual({ ok: true });
  const saved = first.save();
  expect(saved).toEqual({ ok: true, latex: source });
  if (!saved.ok) throw new Error('Unable to save shared-glyph relations');

  expect(reopened.loadLatex(saved.latex)).toEqual({ ok: true });
  expect(reopened.getDoc().root.children).toHaveLength(5);
  expect(reopened.getDoc().root.children[1]).toMatchObject({ type: 'symbol', command: existing, value: glyph });
  expect(reopened.getDoc().root.children[3]).toMatchObject({ type: 'symbol', command: added, value: glyph });
  expect(reopened.save()).toEqual(saved);
});
