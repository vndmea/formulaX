import { readExpandedRow } from './parse/driver';
import { ParseError } from './parse/cursor';
import type { TextBoxScope, TextReadMode } from './parse/context';
import type { FormulaDiagnostic, FormulaDoc, FormulaRow } from '../types';
import { createNodeId, withIsolatedNodeIds } from '../ids';
import { LatexBudget, LatexLimitError, maxFormulaNodes } from './budget';
import { expandLatex } from './gullet';
import { getChildRows } from '../nodes';

export type ParseLatexResult =
  | { ok: true; doc: FormulaDoc }
  | { ok: false; diagnostics: FormulaDiagnostic[] };

type ParseTextFragmentResult =
  | { ok: true; row: FormulaRow }
  | { ok: false; diagnostics: FormulaDiagnostic[] };

export function parseTextFragment(source: string, literal = false, allowPlus = false, boxScope?: TextBoxScope): ParseTextFragmentResult {
  const result = parseSource(source, literal ? 'literal' : 'paste', allowPlus, boxScope);
  if (!result.ok) return result;
  const row = result.doc.root;
  const first = source.search(/\S/);
  if (row.children.length === 0 && source[first] === '\\') {
    return { ok: false, diagnostics: [{ type: 'invalid-character', position: first, message: 'no text to paste' }] };
  }
  return { ok: true, row };
}

export function parseLatex(source: string): ParseLatexResult {
  return parseSource(source);
}

export function parseBoundedLatex(source: string): ParseLatexResult {
  const budget = new LatexBudget();
  try {
    budget.checkSource(source);
    return withIsolatedNodeIds(maxFormulaNodes, () => {
      throw new LatexLimitError(0);
    }, () => parseSource(source, undefined, false, undefined, budget));
  } catch (error) {
    if (!(error instanceof LatexLimitError)) throw error;
    return {
      ok: false,
      diagnostics: [{ type: 'macro-expansion-limit', position: Math.min(source.length, error.position), message: error.message }],
    };
  }
}

function checkStructureDepth(row: FormulaRow, budget: LatexBudget, depth: number): void {
  budget.assertDepth(depth, 0);
  for (const node of row.children) {
    budget.assertDepth(depth + 1, 0);
    for (const child of getChildRows(node)) checkStructureDepth(child.row, budget, depth + 2);
  }
}

function parseSource(
  source: string, textMode?: TextReadMode, allowPlus = false, boxScope?: TextBoxScope, budget?: LatexBudget,
): ParseLatexResult {
  const expansion = expandLatex(source ?? '', budget);
  if (!expansion.ok) {
    return { ok: false, diagnostics: expansion.diagnostics };
  }
  const src = expansion.text;
  const posMap = expansion.posMap;
  const stretchMap = expansion.stretchMap;
  const sourceEnd = (source ?? '').length;
  try {
    const root = readExpandedRow(src, posMap, stretchMap, textMode, allowPlus, boxScope, budget);
    if (budget) checkStructureDepth(root, budget, 2);
    return { ok: true, doc: { type: 'doc', id: createNodeId('doc'), root } };
  } catch (error) {
    if (error instanceof ParseError) {
      // 诊断位置在展开后 text 坐标系：经 posMap 重映射回源（EOF 越界回退源末）。
      const position = error.position < src.length ? posMap[error.position] : sourceEnd;
      return { ok: false, diagnostics: [{ type: error.type, position, message: error.message }] };
    }
    throw error;
  }
}
