import { expect, it } from 'vitest';
import { createKernelSession } from '../src/index';
import { registerSymbolAtomTests } from './symbol-atom-tests';
import { t7b7Relations } from './t7-b7-relations-part1.cases';

registerSymbolAtomTests(t7b7Relations, 'rel', 'a=b');

const sharedGlyphs = [
  ['le', 'leq', '\u2264'],
  ['ge', 'geq', '\u2265'],
  ['lll', 'llless', '\u22D8'],
  ['ggg', 'gggtr', '\u22D9'],
  ['Doteq', 'doteqdot', '\u2251'],
] as const;

it.each(sharedGlyphs)('keeps \\%s and \\%s distinct after reopening', (firstCommand, secondCommand, glyph) => {
  const latex = 'a\\' + firstCommand + ' b\\' + secondCommand + ' c';
  const editor = createKernelSession();
  expect(editor.loadLatex(latex)).toEqual({ ok: true });
  const saved = editor.save();
  expect(saved).toEqual({ ok: true, latex });
  if (!saved.ok) throw new Error('Unable to save shared-glyph relations');

  const reopened = createKernelSession();
  expect(reopened.loadLatex(saved.latex)).toEqual({ ok: true });
  const { children } = reopened.getDoc().root;
  expect(children).toHaveLength(5);
  expect(children[1]).toMatchObject({ type: 'symbol', command: firstCommand, value: glyph });
  expect(children[3]).toMatchObject({ type: 'symbol', command: secondCommand, value: glyph });
  expect(reopened.save()).toEqual(saved);
});
