import type { FormulaDoc } from '../kernel/types';
import type { FontProvider } from './font-types';
import { layoutFormula as computeLayout } from './layout';
import type { FormulaLayout, FormulaLayoutOptions, FormulaMetrics } from './types';
import { deterministicMetrics, paintedFaceIds, withFontProvider } from './typography';

export type * from './font-types';
export type * from './types';

export interface LayoutFormulaOptions extends FormulaLayoutOptions {
  readonly metrics?: FormulaMetrics;
  readonly fontProvider?: FontProvider;
}

export interface FormulaLayoutResult extends FormulaLayout {
  readonly faceIds: readonly string[];
}

export function layoutFormula(doc: FormulaDoc, options: LayoutFormulaOptions = {}): FormulaLayoutResult {
  const { metrics = deterministicMetrics, fontProvider, ...layoutOptions } = options;
  const measured = fontProvider
    ? withFontProvider(metrics, fontProvider, layoutOptions.displayMode ?? true)
    : metrics;
  const layout = computeLayout(doc, measured, layoutOptions, true);
  return { ...layout, faceIds: fontProvider ? paintedFaceIds(layout.root) : [] };
}
