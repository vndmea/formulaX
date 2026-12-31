import { withFreshNodeIds } from '../kernel/ids';
import { parseLatex } from '../kernel/latex/parse';
import type { FormulaDiagnostic } from '../kernel/types';
import type { FormulaNumberingSource } from './types';
import { inspectFormulaNumbering } from './source';

export type NumberingSourceResult =
  | { readonly ok: true; readonly source: FormulaNumberingSource }
  | { readonly ok: false; readonly diagnostics: readonly FormulaDiagnostic[] };

export function readNumberingSource(latex: string): NumberingSourceResult {
  const parsed = withFreshNodeIds(() => parseLatex(latex));
  return parsed.ok
    ? { ok: true, source: inspectFormulaNumbering(parsed.doc) }
    : { ok: false, diagnostics: Object.freeze(parsed.diagnostics.map((diagnostic) => Object.freeze(diagnostic))) };
}
