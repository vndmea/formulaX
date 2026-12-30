import { parseLatex } from './kernel/latex/parse';
import { withFreshNodeIds } from './kernel/ids';
import type { FormulaDiagnostic } from './kernel/types';
import { DEFAULT_FONT_SIZE, layoutFormula } from './layout/layout';
import type { FormulaMetrics } from './layout/types';
import { createFormulaSvgRoot, drawFormulaContent } from './view/draw';
import { readonlyViewBounds } from './view/readonly-geometry';

export interface RenderFormulaOptions {
  document: Document;
  metrics: FormulaMetrics;
  fontSize?: number;
  maxWidth?: number;
  displayMode?: boolean;
}

export type RenderFormulaResult =
  | { ok: true; element: SVGElement }
  | { ok: false; diagnostics: FormulaDiagnostic[] };

export function renderFormula(latex: string, options: RenderFormulaOptions): RenderFormulaResult {
  if (typeof latex !== 'string') {
    throw new TypeError('renderFormula requires a LaTeX string.');
  }
  if (!options || typeof options !== 'object') {
    throw new TypeError('renderFormula requires an options object.');
  }
  const { document, metrics } = options;
  const DocumentClass = document?.defaultView?.Document ?? globalThis.Document;
  if (!DocumentClass || !(document instanceof DocumentClass)) {
    throw new TypeError('renderFormula requires options.document to be a Document.');
  }
  if (!metrics || typeof metrics.measureText !== 'function') {
    throw new TypeError('renderFormula requires options.metrics to provide measureText.');
  }

  const parsed = withFreshNodeIds(() => parseLatex(latex));
  if (!parsed.ok) {
    return { ok: false, diagnostics: parsed.diagnostics };
  }
  const fontSize = options.fontSize ?? DEFAULT_FONT_SIZE;
  const layout = layoutFormula(
    parsed.doc, metrics, { fontSize, maxWidth: options.maxWidth, displayMode: options.displayMode }, true,
  );
  const svg = createFormulaSvgRoot(document, readonlyViewBounds(document, layout, metrics, fontSize));
  svg.setAttribute('class', 'formula-readonly__svg');
  svg.setAttribute('role', 'img');
  svg.style.flexShrink = '0';
  svg.appendChild(drawFormulaContent(document, layout, fontSize).content);
  return { ok: true, element: svg };
}
