import type { FormulaDoc, FormulaNode, FormulaRow } from '../types';
import { canAttachScript, closeDelimiter } from '../nodes';

export function serializeFormulaDoc(doc: FormulaDoc): string {
  return serializeRow(doc.root);
}

export function serializeRow(row: FormulaRow): string {
  return row.children.map(serializeNode).join('');
}

function braced(row: FormulaRow): string {
  return '{' + serializeRow(row) + '}';
}

function serializeNode(node: FormulaNode): string {
  switch (node.type) {
    case 'symbol':
      return node.value;
    case 'frac':
      return '\\frac' + braced(node.numerator) + braced(node.denominator);
    case 'radical':
      return '\\sqrt' + (node.index ? '[' + serializeRow(node.index) + ']' : '') + braced(node.body);
    case 'scripts': {
      const [item] = node.base.children;
      const bareBase = node.base.children.length === 1 && item?.type !== 'scripts' && canAttachScript(item);
      const base = bareBase ? serializeRow(node.base) : braced(node.base);
      const sub = node.sub ? '_' + braced(node.sub) : '';
      const sup = node.sup ? '^' + braced(node.sup) : '';
      return base + sub + sup;
    }
    case 'delimiters': {
      const open = (node.stretchy ? '\\left' : '') + node.open;
      const close = (node.stretchy ? '\\right' : '') + closeDelimiter[node.open];
      return open + serializeRow(node.body) + close;
    }
    case 'group':
      return braced(node.body);
  }
}
