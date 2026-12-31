import type { FormulaNode, FormulaRow, FormulaRowRole, MathFontFamily } from '../kernel/types';
import type { DeclarationStyle } from './declarations';
import type { TextStyle } from './text';
import type { FormulaMetrics, FormulaSoftWrap, FormulaVisualLine, MeasuredLayoutBox } from './types';

export type MeasuredBox = MeasuredLayoutBox;

export interface RowOptions {
  wrap?: FormulaSoftWrap;
  labelBudget?: ReadonlyMap<number, number>;
  knownTags?: ReadonlyMap<string, MeasuredBox>;
  topLevelBox?: MeasuredBox;
}

export type MeasureRow = (
  row: FormulaRow,
  role: FormulaRowRole,
  fontSize: number,
  metrics: FormulaMetrics,
  rootFontSize: number,
  maxWidth?: number,
  textStyle?: TextStyle,
  mathFamily?: MathFontFamily,
  leadingBinrel?: boolean,
  middleHeight?: number,
  scriptStyle?: boolean,
  hasClosingDelimiter?: boolean,
  displayMode?: boolean,
  declarationStyle?: DeclarationStyle,
  soft?: RowOptions,
) => { box: MeasuredBox; lines: FormulaVisualLine[] };

export type MeasureNode = (
  node: FormulaNode,
  fontSize: number,
  metrics: FormulaMetrics,
  rootFontSize: number,
  textStyle?: TextStyle,
  mathFamily?: MathFontFamily,
  middleHeight?: number,
  scriptStyle?: boolean,
  next?: FormulaNode,
  displayMode?: boolean,
  declarationStyle?: DeclarationStyle,
  availableWidth?: number,
) => MeasuredBox;

export interface LayoutContext {
  readonly layoutRow: MeasureRow;
  readonly layoutNode: MeasureNode;
  readonly readonlyLayout: boolean;
  readonly suppressLocalLabels: boolean;
  /**
   * Two-pass delimiter measurement reuses its boundary subtrees in the second pass.
   * Each top-level call owns this map, including calls reentered from a metrics callback.
   * Nested delimiter groups restore the previous map when their second pass ends.
   */
  boundaryReuse?: ReadonlyMap<string, MeasuredBox>;
}
