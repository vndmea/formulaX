import { getChildRows } from '../../kernel/nodes';
import type { FormulaDoc, FormulaNode, FormulaRow } from '../../kernel/types';
import { utf8Length } from '../../xml/encoding';
import { PresentationError } from './tree';

export const MAX_OUTPUT_BYTES = 1024 * 1024;
export const MAX_ANNOTATION_BYTES = 32 * 1024;
const MAX_DEPTH = 64;
const MAX_NODES = 8192;

function checkRowsBeforeExpansion(node: FormulaNode): void {
  if (node.type === 'matrix' && node.cells.length > MAX_NODES) throw new PresentationError('LIMIT_EXCEEDED');
  if (node.type === 'substack' && node.rows.length > MAX_NODES) throw new PresentationError('LIMIT_EXCEEDED');
  if (node.type === 'multiline') {
    if (node.rows.length > MAX_NODES) throw new PresentationError('LIMIT_EXCEEDED');
    let count = 0;
    for (const row of node.rows) {
      count += row.length;
      if (count > MAX_NODES) throw new PresentationError('LIMIT_EXCEEDED');
    }
  }
}

/** Inspect each path before recursion or serialization, including nodes unused in Presentation MathML. */
export function validatePresentationInput(doc: FormulaDoc): void {
  if (doc.type !== 'doc') throw new PresentationError('INVALID_INPUT');
  let count = 1;
  let textBytes = 0;
  const active = new WeakSet<object>();
  function enter(node: FormulaRow | FormulaNode, depth: number): void {
    if (depth > MAX_DEPTH || ++count > MAX_NODES || active.has(node)) throw new PresentationError('LIMIT_EXCEEDED');
    if (!node || typeof node !== 'object') throw new PresentationError('INVALID_INPUT');
    active.add(node);
    for (const value of Object.values(node)) {
      if (typeof value !== 'string') continue;
      if (value.length > MAX_OUTPUT_BYTES - textBytes) throw new PresentationError('LIMIT_EXCEEDED');
      textBytes += utf8Length(value);
      if (textBytes > MAX_OUTPUT_BYTES) throw new PresentationError('LIMIT_EXCEEDED');
    }
  }
  function visit(row: FormulaRow, depth: number): void {
    enter(row, depth);
    if (row.type !== 'row' || !Array.isArray(row.children)) throw new PresentationError('INVALID_INPUT');
    if (row.children.length > MAX_NODES - count) throw new PresentationError('LIMIT_EXCEEDED');
    for (const node of row.children) {
      enter(node, depth + 1);
      if (node.type === 'cd') throw new PresentationError('UNSUPPORTED_STRUCTURE');
      checkRowsBeforeExpansion(node);
      const rows = getChildRows(node);
      for (const child of rows) visit(child.row, depth + 2);
      active.delete(node);
    }
    active.delete(row);
  }
  visit(doc.root, 2);
}
