import { computeWithNumberingSources } from './calculate';
import { readNumberingSource, type NumberingSourceResult } from './parse-source';
import type { FormulaNumberingInput, FormulaNumberingOptions, FormulaNumberingSnapshot } from './types';

export type * from './types';
export { inspectFormulaNumbering } from './source';



export function computeFormulaNumbering(
  items: readonly FormulaNumberingInput[],
  options: FormulaNumberingOptions = {},
): FormulaNumberingSnapshot {
  const cache = new Map<string, NumberingSourceResult>();
  return computeWithNumberingSources(items, options, (latex) => {
    const cached = cache.get(latex);
    if (cached) return cached;
    const parsed = readNumberingSource(latex);
    cache.set(latex, parsed);
    return parsed;
  });
}
