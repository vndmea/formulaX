import type {
  FormulaCaretSelection,
  FormulaCommandResult,
  FormulaDoc,
  FormulaMultilineNode,
  FormulaNode,
  FormulaOverUnderNode,
  FormulaRow,
} from '../types';
import { createNodeId } from '../ids';
import { createRow } from '../nodes';
import { isNumberingControl, isNumberingEnv } from '../multiline-env';
import { findRowEntry, updateRow } from '../selection';
import { bracketNoteRole } from '../accents';

export function createEmptyDoc(): FormulaDoc {
  return { type: 'doc', id: createNodeId('doc'), root: createRow() };
}

export function isNumberingBlock(node: FormulaNode): node is FormulaMultilineNode {
  return node.type === 'multiline' && isNumberingEnv(node.env);
}

export function canReplaceWith(doc: FormulaDoc, row: FormulaRow, start: number, end: number, inserted: FormulaNode[]): boolean {
  if (inserted.length === 0) {
    return true;
  }
  const next = [...row.children.slice(0, start), ...inserted, ...row.children.slice(end)];
  if (next.some(isNumberingBlock)) {
    return row === doc.root && next.length === 1;
  }
  if (row !== doc.root && inserted.some((node) => node.type === 'cr')) {
    const owner = findRowEntry(doc.root, row.id)?.parent?.node;
    if ((owner && isNumberingBlock(owner)) || inserted.some((node) => node.type === 'cr' && node.command === 'newline')) {
      return false;
    }
  }
  if (!next.some(isNumberingControl)) {
    return true;
  }
  const tagCount = next.filter((node) => node.type === 'formulaTag').length;
  if (row === doc.root) {
    return tagCount <= 1 && !next.some((node) => node.type === 'cr' || node.type === 'numberSuppression');
  }
  const parent = findRowEntry(doc.root, row.id)?.parent?.node;
  if (!parent || !isNumberingBlock(parent) || next.some((node) => node.type === 'cr')) {
    return false;
  }
  const cells = parent.rows.find((items) => items.includes(row));
  return tagCount + (cells ?? []).reduce((count, cell) =>
    count + (cell === row ? 0 : cell.children.filter((node) => node.type === 'formulaTag').length), 0
  ) <= 1;
}

export function bracketDecoration(node: FormulaNode | undefined): FormulaOverUnderNode | undefined {
  const base = node?.type === 'scripts' && node.base.children.length === 1 ? node.base.children[0] : node;
  if (base?.type !== 'overunder') return undefined;
  const noteRole = bracketNoteRole(base.command);
  return noteRole && !(node?.type === 'scripts' && node[noteRole]) ? base : undefined;
}

export function replaceItems(
  doc: FormulaDoc,
  row: FormulaRow,
  start: number,
  end: number,
  nodes: FormulaNode[],
  selection: FormulaCaretSelection,
): FormulaCommandResult {
  const children = [...row.children.slice(0, start), ...nodes, ...row.children.slice(end)];
  return {
    doc: updateRow(doc, row.id, (oldRow) => ({ ...oldRow, children })),
    selection,
    changed: true,
  };
}
