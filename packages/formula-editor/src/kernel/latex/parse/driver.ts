import { createCursorReaders } from './cursor';
import { createRowReaders } from './row';
import { createAtomReaders } from './atoms';
import { createEnvironmentReaders } from './env';
import { createGridReaders } from './grid';
import { createDelimiterReaders } from './delims';
import { createFractionReaders } from './frac';
import { createTextReaders, readTextRow } from './text';
import { createAnnotationReaders } from './annotations';
import type { FormulaRow } from '../../types';
import type { LatexBudget } from '../budget';
import type { ParseReaders, ParseState, TextBoxScope, TextReadMode } from './context';

export function readExpandedRow(
  src: string,
  posMap: readonly number[],
  stretchMap: ReadonlyMap<number, number>,
  textMode?: TextReadMode,
  allowPlus = false,
  boxScope?: TextBoxScope,
  budget?: LatexBudget,
): FormulaRow {
  const state: ParseState = {
    src,
    posMap,
    stretchMap,
    cursor: 0,
    infixRows: new WeakSet(),
    inArrowLabel: false,
    inlineMathDepth: 0,
    cdRowDepth: 0,
    cdLabelDelimiter: undefined,
    leftRightDepth: 0,
  };

  // Reader factories allocate closures without reading any input. The getter
  // supplies the other syntax readers only after the complete set is assembled.
  const readers = (): ParseReaders => operations;
  const operations: ParseReaders = {
    ...createCursorReaders(state),
    ...createRowReaders(state, readers),
    ...createAtomReaders(state, readers),
    ...createEnvironmentReaders(state, readers),
    ...createGridReaders(state, readers),
    ...createDelimiterReaders(state, readers),
    ...createFractionReaders(state, readers),
    ...createTextReaders(state, readers),
    ...createAnnotationReaders(state, readers),
  };
  if (budget) {
    const parseAtom = operations.parseAtom;
    operations.parseAtom = (...args) => budget.withinDepth(posMap[state.cursor] ?? 0, () => parseAtom(...args));
  }
  return textMode
    ? readTextRow(src, src.length - src.trimStart().length, textMode, false, operations.readInlineMath, allowPlus, boxScope).row
    : operations.parseRow([], { numbering: { scope: 'root' } }, true);
}
