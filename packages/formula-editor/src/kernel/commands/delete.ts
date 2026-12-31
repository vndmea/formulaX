import type { FormulaCommandResult, FormulaDoc, FormulaNode, FormulaSelection } from '../types';
import type { FormulaRowEntry } from '../selection';
import { clampSelection, findRowEntry, getSelectionRange } from '../selection';
import { isLiteralPrime } from '../nodes';
import { replaceSelection } from './range';
import { moveHorizontally } from './nav';
import { replaceItems } from './edit';
import { createNodeId } from '../ids';

export function deleteBackwardAtSelection(doc: FormulaDoc, selection: FormulaSelection): FormulaCommandResult {
  return deleteAtSelection(doc, selection, -1);
}

export function deleteForwardAtSelection(doc: FormulaDoc, selection: FormulaSelection): FormulaCommandResult {
  return deleteAtSelection(doc, selection, 1);
}

function deleteAtSelection(
  doc: FormulaDoc,
  selection: FormulaSelection,
  direction: -1 | 1,
): FormulaCommandResult {
  const range = getSelectionRange(doc, selection);
  if (range) {
    if (range.start === 0 && range.end === range.row.children.length && range.row.children.some(isLiteralPrime)) {
      const parent = findRowEntry(doc.root, range.row.id)?.parent;
      if ((parent?.node.type === 'scripts' || parent?.node.type === 'operator' || parent?.node.type === 'customOperator')
        && parent.node.sup === range.row) return removePrimeSuperscript(doc, parent, []);
    }
    return replaceSelection(doc, selection, []);
  }
  const caret = clampSelection(doc, selection);
  const entry = findRowEntry(doc.root, caret.rowId);
  const row = entry?.row;
  if (!row) {
    return { doc, selection: caret, changed: false };
  }
  const index = direction === -1 ? caret.offset - 1 : caret.offset;
  const item = row.children[index];
  if (!item) {
    return { doc, selection: moveHorizontally(doc, caret, direction), changed: false };
  }
  const start = { rowId: row.id, offset: index };
  if (direction === -1 && (item.type === 'scripts' || item.type === 'operator' || item.type === 'customOperator')
    && isLiteralPrime(item.sup?.children.at(-1))) {
    return removePrimeSuperscript(doc, { node: item, row, index }, item.sup!.children.slice(0, -1));
  }
  const parent = entry?.parent;
  if (isLiteralPrime(item) && row.children.length === 1
    && (parent?.node.type === 'scripts' || parent?.node.type === 'operator' || parent?.node.type === 'customOperator')
    && parent.node.sup === row) return removePrimeSuperscript(doc, parent, []);
  if (item.type !== 'symbol' && item.type !== 'declaration') {
    const end = { rowId: row.id, offset: index + 1 };
    return { doc, changed: false, selection: direction === -1 ? { ...start, anchor: end } : { ...end, anchor: start } };
  }
  return replaceItems(doc, row, index, index + 1, [], start);
}

function removePrimeSuperscript(
  doc: FormulaDoc,
  parent: NonNullable<FormulaRowEntry['parent']>,
  remaining: FormulaNode[],
): FormulaCommandResult {
  const { node, row, index } = parent;
  if (node.type !== 'scripts' && node.type !== 'operator' && node.type !== 'customOperator') throw new Error('expected a script');
  const replacement = remaining.length === 0 && node.type === 'scripts' && !node.sub
    ? node.base.children.length > 1 ? [{ type: 'group' as const, id: createNodeId('group'), body: node.base }] : node.base.children
    : [{ ...node, sup: remaining.length > 0 ? { ...node.sup!, children: remaining } : undefined }];
  return replaceItems(doc, row, index, index + 1, replacement, { rowId: row.id, offset: index + replacement.length });
}
