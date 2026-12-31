import type { FormulaCommandResult, FormulaDoc, FormulaNode, FormulaSelection } from '../types';
import { canAttachLiteralPrime, createRow, isLiteralPrime, isPostfixPrime } from '../nodes';
import { replaceRange, replaceSelection } from './range';
import { clampSelection, findRowEntry, getSelectionRange } from '../selection';
import { isNumberingBlock } from './edit';

export function pasteMathAtSelection(
  doc: FormulaDoc,
  selection: FormulaSelection,
  nodes: FormulaNode[],
): FormulaCommandResult | undefined {
  const [first, ...rest] = nodes;
  if (first?.type !== 'scripts' || first.base.children.length > 0 || first.sub
    || !first.sup || !isLiteralPrime(first.sup.children[0])) return replaceSelection(doc, selection, nodes);

  const caret = clampSelection(doc, selection);
  const range = getSelectionRange(doc, selection);
  const row = range?.row ?? findRowEntry(doc.root, caret.rowId)!.row;
  const start = range?.start ?? caret.offset;
  const end = range?.end ?? caret.offset;
  const previous = row.children[start - 1];
  const replacementRange = { row, start: start - 1, end, followingCells: range?.followingCells };
  if (previous?.type === 'scripts' || previous?.type === 'operator' || previous?.type === 'customOperator') {
    if (previous.sup?.children.some((node) => !isPostfixPrime(node))) return undefined;
    const sup = previous.sup
      ? { ...previous.sup, children: [...previous.sup.children, ...first.sup.children] }
      : first.sup;
    return replaceRange(doc, selection, replacementRange, [{ ...previous, sup }, ...rest]);
  }
  if (!canAttachLiteralPrime(previous) || isNumberingBlock(previous)) return replaceSelection(doc, selection, nodes);
  const base = previous.type === 'group' ? previous.body : createRow([previous]);
  return replaceRange(doc, selection, replacementRange, [{ ...first, base }, ...rest]);
}
