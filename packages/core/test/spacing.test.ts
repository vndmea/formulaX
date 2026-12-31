import { describe, expect, it } from 'vitest';
import {
  fontStyleOfNode,
  interAtomGapEm,
  leftMathClassOfNode,
  mathClassOfNode,
  rightMathClassOfNode,
} from '../src/layout/spacing';
import type { MathClass } from '../src/kernel/symbols';
import type { FormulaNode } from '../src/kernel/types';

describe('mathClassOfNode', () => {
  it('classifies typed letters and digits as ord', () => {
    expect(mathClassOfNode({ type: 'symbol', id: 'n', value: 'x' })).toBe('ord');
    expect(mathClassOfNode({ type: 'symbol', id: 'n', value: 'Z' })).toBe('ord');
    expect(mathClassOfNode({ type: 'symbol', id: 'n', value: '2' })).toBe('ord');
    expect(mathClassOfNode({ type: 'symbol', id: 'n', value: '0' })).toBe('ord');
  });

  it('classifies typed + and - as bin', () => {
    expect(mathClassOfNode({ type: 'symbol', id: 'n', value: '+' })).toBe('bin');
    expect(mathClassOfNode({ type: 'symbol', id: 'n', value: '-' })).toBe('bin');
  });

  it('classifies typed =, <, > as rel', () => {
    expect(mathClassOfNode({ type: 'symbol', id: 'n', value: '=' })).toBe('rel');
    expect(mathClassOfNode({ type: 'symbol', id: 'n', value: '<' })).toBe('rel');
    expect(mathClassOfNode({ type: 'symbol', id: 'n', value: '>' })).toBe('rel');
  });

  it('classifies command symbols by the symbol table', () => {
    expect(mathClassOfNode({ type: 'symbol', id: 'n', value: '×', command: 'times' })).toBe('bin');
    expect(mathClassOfNode({ type: 'symbol', id: 'n', value: '→', command: 'to' })).toBe('rel');
    expect(mathClassOfNode({ type: 'symbol', id: 'n', value: 'α', command: 'alpha' })).toBe('ord');
    expect(mathClassOfNode({ type: 'symbol', id: 'n', value: '≤', command: 'leq' })).toBe('rel');
    expect(mathClassOfNode({ type: 'symbol', id: 'n', value: '±', command: 'pm' })).toBe('bin');
  });

  it('classifies function and operator nodes as op', () => {
    expect(mathClassOfNode({ type: 'function', id: 'n', name: 'sin' })).toBe('op');
    expect(mathClassOfNode({ type: 'operator', id: 'n', command: 'sum' })).toBe('op');
    expect(mathClassOfNode({ type: 'operator', id: 'n', command: 'int' })).toBe('op');
  });

  it('classifies structure nodes as ord', () => {
    expect(
      mathClassOfNode({
        type: 'frac',
        id: 'n',
        numerator: { type: 'row', id: 'r1', children: [] },
        denominator: { type: 'row', id: 'r2', children: [] },
      }),
    ).toBe('ord');
    expect(
      mathClassOfNode({
        type: 'scripts',
        id: 'n',
        base: { type: 'row', id: 'r1', children: [] },
      }),
    ).toBe('ord');
    expect(
      mathClassOfNode({
        type: 'matrix',
        id: 'n',
        env: 'matrix',
        columns: 2,
        cells: [
          { type: 'row', id: 'r1', children: [] },
          { type: 'row', id: 'r2', children: [] },
        ],
      }),
    ).toBe('ord');
  });

  it('classifies delimiter groups asymmetrically by edge (`\sin(x)` spacing regression)', () => {
    const group: FormulaNode = {
      type: 'delimiters',
      id: 'n',
      open: '(',
      close: ')',
      stretchy: false,
      body: { type: 'row', id: 'r1', children: [] },
    };
    // 单一类别取左缘（开），供文档/诊断类调用方使用。
    expect(mathClassOfNode(group)).toBe('open');
    // 行内相邻间距取边缘对：op|open = 0（`\sin(` 紧贴），close|bin = 2/9。
    expect(leftMathClassOfNode(group)).toBe('open');
    expect(rightMathClassOfNode(group)).toBe('close');
    expect(interAtomGapEm('op', leftMathClassOfNode(group))).toBe(0);
    expect(interAtomGapEm(rightMathClassOfNode(group), 'bin')).toBe(2 / 9);
  });

  it('keeps structure nodes symmetric across both edges', () => {
    const frac: FormulaNode = {
      type: 'frac',
      id: 'n',
      numerator: { type: 'row', id: 'r1', children: [] },
      denominator: { type: 'row', id: 'r2', children: [] },
    };
    expect(leftMathClassOfNode(frac)).toBe('ord');
    expect(rightMathClassOfNode(frac)).toBe('ord');
    expect(leftMathClassOfNode({ type: 'function', id: 'n', name: 'sin' })).toBe('op');
    expect(rightMathClassOfNode({ type: 'function', id: 'n', name: 'sin' })).toBe('op');
  });
});

describe('interAtomGapEm', () => {
  it('returns the ord row gaps', () => {
    expect(interAtomGapEm('ord', 'op')).toBe(1 / 6);
    expect(interAtomGapEm('ord', 'bin')).toBe(2 / 9);
    expect(interAtomGapEm('ord', 'rel')).toBe(5 / 18);
  });

  it('returns the op row gaps', () => {
    expect(interAtomGapEm('op', 'ord')).toBe(1 / 6);
    expect(interAtomGapEm('op', 'op')).toBe(1 / 6);
    expect(interAtomGapEm('op', 'bin')).toBe(2 / 9);
    expect(interAtomGapEm('op', 'rel')).toBe(5 / 18);
    expect(interAtomGapEm('op', 'close')).toBe(1 / 6);
  });

  it('returns the bin row gaps', () => {
    expect(interAtomGapEm('bin', 'ord')).toBe(2 / 9);
    expect(interAtomGapEm('bin', 'op')).toBe(2 / 9);
    expect(interAtomGapEm('bin', 'bin')).toBe(2 / 9);
    expect(interAtomGapEm('bin', 'rel')).toBe(5 / 18);
    expect(interAtomGapEm('bin', 'open')).toBe(2 / 9);
  });

  it('returns the rel row gaps', () => {
    expect(interAtomGapEm('rel', 'ord')).toBe(5 / 18);
    expect(interAtomGapEm('rel', 'op')).toBe(5 / 18);
    expect(interAtomGapEm('rel', 'bin')).toBe(5 / 18);
    expect(interAtomGapEm('rel', 'rel')).toBe(5 / 18);
  });

  it('returns the close row gaps', () => {
    expect(interAtomGapEm('close', 'op')).toBe(1 / 6);
    expect(interAtomGapEm('close', 'bin')).toBe(2 / 9);
    expect(interAtomGapEm('close', 'rel')).toBe(5 / 18);
  });

  it('returns zero for the unspecified pairs', () => {
    expect(interAtomGapEm('ord', 'ord')).toBe(0);
    expect(interAtomGapEm('ord', 'open')).toBe(0);
    expect(interAtomGapEm('ord', 'close')).toBe(0);
    expect(interAtomGapEm('op', 'open')).toBe(0);
    expect(interAtomGapEm('bin', 'close')).toBe(0);
    expect(interAtomGapEm('rel', 'open')).toBe(0);
    expect(interAtomGapEm('rel', 'close')).toBe(0);
    expect(interAtomGapEm('close', 'ord')).toBe(0);
    expect(interAtomGapEm('close', 'open')).toBe(0);
    expect(interAtomGapEm('close', 'close')).toBe(0);
  });

  it('returns zero for every open row pair', () => {
    const classes: MathClass[] = ['ord', 'op', 'bin', 'rel', 'open', 'close'];
    for (const right of classes) {
      expect(interAtomGapEm('open', right)).toBe(0);
    }
  });
});

describe('fontStyleOfNode', () => {
  it('italicizes only single typed letters', () => {
    expect(fontStyleOfNode({ type: 'symbol', id: 'n', value: 'x' })).toBe('italic');
    expect(fontStyleOfNode({ type: 'symbol', id: 'n', value: 'Z' })).toBe('italic');
    expect(fontStyleOfNode({ type: 'symbol', id: 'n', value: '2' })).toBe('normal');
    expect(fontStyleOfNode({ type: 'symbol', id: 'n', value: '=' })).toBe('normal');
  });

  it('italicizes only greek lowercase command symbols', () => {
    expect(fontStyleOfNode({ type: 'symbol', id: 'n', value: 'α', command: 'alpha' })).toBe('italic');
    expect(fontStyleOfNode({ type: 'symbol', id: 'n', value: 'Γ', command: 'Gamma' })).toBe('normal');
    expect(fontStyleOfNode({ type: 'symbol', id: 'n', value: '×', command: 'times' })).toBe('normal');
    expect(fontStyleOfNode({ type: 'symbol', id: 'n', value: '→', command: 'to' })).toBe('normal');
  });

  it('keeps function, operator, and structure nodes upright', () => {
    expect(fontStyleOfNode({ type: 'function', id: 'n', name: 'sin' })).toBe('normal');
    expect(fontStyleOfNode({ type: 'operator', id: 'n', command: 'sum' })).toBe('normal');
    expect(
      fontStyleOfNode({
        type: 'frac',
        id: 'n',
        numerator: { type: 'row', id: 'r1', children: [] },
        denominator: { type: 'row', id: 'r2', children: [] },
      }),
    ).toBe('normal');
  });
});
