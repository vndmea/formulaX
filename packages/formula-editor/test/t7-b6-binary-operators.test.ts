import { expect, it } from 'vitest';
import { createKernelSession } from '../src/index';
import { registerSymbolAtomTests } from './symbol-atom-tests';
import { t7b6BinaryOperators } from './t7-b6-binary-operators.cases';

registerSymbolAtomTests(t7b6BinaryOperators, 'bin', 'a+b');

const sharedGlyphs = [
  ['cdot', 'centerdot', '\u22C5'],
  ['Cap', 'doublecap', '\u22D2'],
  ['Cup', 'doublecup', '\u22D3'],
  ['setminus', 'smallsetminus', '\u2216'],
] as const;

it.each(sharedGlyphs)('keeps \\%s and \\%s distinct after reopening', (firstCommand, secondCommand, glyph) => {
  const latex = 'a\\' + firstCommand + ' b\\' + secondCommand + ' c';
  const editor = createKernelSession();
  expect(editor.loadLatex(latex)).toEqual({ ok: true });

  const saved = editor.save();
  expect(saved).toEqual({ ok: true, latex });
  if (!saved.ok) throw new Error('Unable to save shared-glyph binary operators');

  const reopened = createKernelSession();
  expect(reopened.loadLatex(saved.latex)).toEqual({ ok: true });
  const { children } = reopened.getDoc().root;
  expect(children).toHaveLength(5);
  expect(children[1]).toMatchObject({ type: 'symbol', command: firstCommand, value: glyph });
  expect(children[3]).toMatchObject({ type: 'symbol', command: secondCommand, value: glyph });
  expect(reopened.save()).toEqual(saved);
});

it('reopens \\And as a symbol inside one matrix cell and keeps the literal & as a column separator', () => {
  const editor = createKernelSession();
  expect(editor.loadLatex('\\begin{matrix}a\\And b & c\\end{matrix}')).toEqual({ ok: true });
  const saved = editor.save();
  expect(saved).toEqual({ ok: true, latex: '\\begin{matrix}a\\And b&c\\end{matrix}' });
  if (!saved.ok) throw new Error('Unable to save the matrix with \\And');

  const reopened = createKernelSession();
  expect(reopened.loadLatex(saved.latex)).toEqual({ ok: true });
  expect(reopened.getDoc().root.children).toMatchObject([{
    type: 'matrix',
    columns: 2,
    cells: [
      { children: [
        { type: 'symbol', value: 'a' },
        { type: 'symbol', command: 'And', value: '\u0026' },
        { type: 'symbol', value: 'b' },
      ] },
      { children: [{ type: 'symbol', value: 'c' }] },
    ],
  }]);
  expect(reopened.save()).toEqual(saved);
});
