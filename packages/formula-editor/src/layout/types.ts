import type { FormulaNode, FormulaRowRole } from '../kernel/types';

export interface FormulaMetricsStyle {
  fontSize: number;
  fontFamily?: string;
  fontStyle?: 'italic' | 'normal';
}

export interface FormulaMeasuredText {
  width: number;
  height: number;
}

export interface FormulaMetrics {
  measureText(text: string, style: FormulaMetricsStyle): FormulaMeasuredText;
}

export type FormulaBoxKind = 'row' | 'placeholder' | FormulaNode['type'];

export interface FormulaVisualLine {
  start: number;
  end: number;
  y: number;
  height: number;
}

export interface FormulaLayoutMark {
  role: 'frac-rule' | 'radical-sign' | 'delimiter-open' | 'delimiter-close' | 'overline' | 'underline';
  path: string;
}

export interface FormulaLayoutBox {
  kind: FormulaBoxKind;
  nodeId: string;
  x: number;
  y: number;
  width: number;
  height: number;
  text?: string;
  fontSize?: number;
  fontStyle?: 'italic' | 'normal';
  children?: FormulaLayoutBox[];
  placeholderRole?: FormulaRowRole;
  ruleY?: number;
  marks?: FormulaLayoutMark[];
  /** 宽体重音/花括号：字形按盒宽伸缩（draw 用 textLength 拉满）。 */
  stretch?: boolean;
}

/** 布局内部使用的盒子：在公共盒子之上附加基线高度（ascent）。 */
export interface MeasuredLayoutBox extends FormulaLayoutBox {
  ascent: number;
  children?: MeasuredLayoutBox[];
}

export interface FormulaLayout {
  root: FormulaLayoutBox;
  width: number;
  height: number;
  lines: FormulaVisualLine[];
}

export interface FormulaLayoutOptions {
  fontSize?: number;
  maxWidth?: number;
}
