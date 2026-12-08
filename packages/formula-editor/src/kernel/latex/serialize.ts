import type { FormulaDoc, FormulaNode, FormulaRow } from '../types';

export function serializeFormulaDoc(doc: FormulaDoc): string {
  return serializeRow(doc.root);
}

function serializeRow(row: FormulaRow): string {
  return row.children.map(serializeNode).join('');
}

function serializeNode(node: FormulaNode): string {
  if (node.type === 'symbol') {
    return node.value;
  }
  return `\\frac{${serializeRow(node.numerator)}}{${serializeRow(node.denominator)}}`;
}
