import { serializeRow } from '../kernel/latex/serialize';
import { isNumberingEnv } from '../kernel/multiline-env';
import { getChildRows } from '../kernel/nodes';
import type { FormulaDoc, FormulaNode, FormulaRow, FormulaTagNode } from '../kernel/types';
import type { FormulaNumberingSource, FormulaNumberingSourceRow } from './types';

function hasBody(node: FormulaNode): boolean {
  switch (node.type) {
    case 'breakControl':
    case 'cr':
    case 'declaration':
    case 'formulaTag':
    case 'numberSuppression':
    case 'spacing':
      return false;
    case 'symbol':
    case 'verbatim':
      return node.value.trim().length > 0;
    case 'color':
    case 'font':
    case 'frac':
    case 'group':
    case 'inlineMath':
    case 'mathClass':
    case 'multiline':
    case 'pmb':
    case 'radical':
    case 'scripts':
    case 'substack':
    case 'text':
      return getChildRows(node).some(({ row }) => row.children.some(hasBody));
    default:
      return true;
  }
}

function tagText(tag: FormulaTagNode): string {
  const { content } = tag;
  return content.children.every((child) => child.type === 'symbol' && !child.command)
    ? content.children.map((child) => child.type === 'symbol' ? child.value : '').join('')
    : serializeRow(content);
}

function sourceRow(nodes: readonly FormulaNode[], rowIndex: number): FormulaNumberingSourceRow {
  const tag = nodes.find((node): node is FormulaTagNode => node.type === 'formulaTag');
  const text = tag && tagText(tag);
  return Object.freeze({
    rowIndex,
    hasBody: nodes.some(hasBody),
    suppressed: nodes.some((node) => node.type === 'numberSuppression'),
    ...(tag && text?.trim() ? { tag: Object.freeze({ text, starred: tag.starred }) } : {}),
  });
}

function rootRows(root: FormulaRow): FormulaNumberingSourceRow[] {
  const rows: FormulaNumberingSourceRow[] = [];
  let start = 0;
  for (const [index, node] of root.children.entries()) {
    if (node.type !== 'cr') continue;
    rows.push(sourceRow(root.children.slice(start, index), rows.length));
    start = index + 1;
  }
  rows.push(sourceRow(root.children.slice(start), rows.length));
  return rows;
}

export function inspectFormulaNumbering(
  doc: FormulaDoc,
  options: { readonly numbered?: boolean } = {},
): FormulaNumberingSource {
  const substantive = doc.root.children.filter((node) => node.type !== 'declaration'
    && node.type !== 'breakControl' && node.type !== 'spacing');
  const node = substantive.length === 1 ? substantive[0] : undefined;
  const environment = node?.type === 'multiline' && (
    isNumberingEnv(node.env) || node.env === 'gather' || node.env === 'gather*' || node.env === 'split'
  ) ? node : undefined;

  return Object.freeze({
    suppressedByHost: options.numbered === false,
    rowEligible: !!environment && /^(?:align|alignat|gather)\*?$/u.test(environment.env),
    starred: environment?.env.endsWith('*') ?? false,
    rows: Object.freeze(environment
      ? environment.rows.map((cells, index) => sourceRow(cells.flatMap((cell) => cell.children), index))
      : rootRows(doc.root)),
  });
}
