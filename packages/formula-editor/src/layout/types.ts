export interface FormulaMetricsStyle {
  fontSize: number;
  fontFamily?: string;
}

export interface FormulaMeasuredText {
  width: number;
  height: number;
}

export interface FormulaMetrics {
  measureText(text: string, style: FormulaMetricsStyle): FormulaMeasuredText;
}

export type FormulaBoxKind = 'row' | 'symbol' | 'placeholder' | 'frac';

export type FormulaPlaceholderRole = 'root' | 'numerator' | 'denominator';

export interface FormulaLayoutBox {
  kind: FormulaBoxKind;
  nodeId: string;
  x: number;
  y: number;
  width: number;
  height: number;
  text?: string;
  children?: FormulaLayoutBox[];
  placeholderRole?: FormulaPlaceholderRole;
  ruleY?: number;
}

export interface FormulaLayout {
  root: FormulaLayoutBox;
  width: number;
  height: number;
}

export interface FormulaLayoutOptions {
  fontSize?: number;
}
