import type { FormulaCommandResult, FormulaDoc, FormulaNode, FormulaRow, FormulaSelection } from '../types';
import type { FormulaRange } from '../selection';
import { clampSelection, findRowEntry, getSelectionRange } from '../selection';
import { canReplaceWith, isNumberingBlock, replaceItems } from './edit';
import { isNumberingControl } from '../multiline-env';

export function replaceSelection(
  doc: FormulaDoc,
  selection: FormulaSelection,
  inserted: FormulaNode[],
): FormulaCommandResult {
  const caret = clampSelection(doc, selection);
  const range = getSelectionRange(doc, selection);
  const row = range?.row ?? findRowEntry(doc.root, caret.rowId)?.row;
  if (!row || (!range && inserted.length === 0)) {
    return { doc, selection, changed: false };
  }
  return replaceRange(doc, selection, range ?? { row, start: caret.offset, end: caret.offset }, inserted);
}

export function replaceRange(
  doc: FormulaDoc,
  selection: FormulaSelection,
  range: FormulaRange,
  inserted: FormulaNode[],
): FormulaCommandResult {
  const { row, start, end, followingCells } = range;
  if (followingCells) {
    return replaceAcrossNumberedCells(doc, selection, range, followingCells, inserted);
  }
  if (!canReplaceWith(doc, row, start, end, inserted)) {
    return { doc, selection, changed: false };
  }
  return replaceItems(doc, row, start, end, inserted, { rowId: row.id, offset: start + inserted.length });
}

function replaceAcrossNumberedCells(
  doc: FormulaDoc,
  selection: FormulaSelection,
  range: FormulaRange,
  followingCells: NonNullable<FormulaRange['followingCells']>,
  inserted: FormulaNode[],
): FormulaCommandResult {
  const unchanged = { doc, selection, changed: false };
  const parent = findRowEntry(doc.root, range.row.id)?.parent;
  if (!parent || !isNumberingBlock(parent.node) || inserted.some(isNumberingControl) ||
      !canReplaceWith(doc, range.row, range.start, range.end, inserted)) {
    return unchanged;
  }
  const changedCells = new Map<FormulaRow, FormulaRow>();
  for (const { row, start, end } of [range, ...followingCells]) {
    const replacement = row === range.row ? inserted : [];
    const selected = row.children.slice(start, end);
    const controls = selected.filter(isNumberingControl);
    if (replacement.length || selected.length !== controls.length) {
      changedCells.set(row, {
        ...row,
        children: [...row.children.slice(0, start), ...replacement, ...controls, ...row.children.slice(end)],
      });
    }
  }
  const originalRows = parent.node.rows;
  const rows = originalRows.map((cells) => cells.map((cell) => changedCells.get(cell) ?? cell));
  // 保留物理行与编号控制，避免多格替换制造无法保存的空行。
  if (!changedCells.size || rows.some((cells, index) =>
    originalRows[index].some((cell) => changedCells.has(cell)) &&
    cells.every((cell) => cell.children.every(isNumberingControl))
  )) {
    return unchanged;
  }
  const block = { ...parent.node, rows };
  return replaceItems(doc, parent.row, parent.index, parent.index + 1, [block], {
    rowId: range.row.id,
    offset: range.start + inserted.length,
  });
}
