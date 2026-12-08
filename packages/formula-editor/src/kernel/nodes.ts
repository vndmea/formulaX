import { createNodeId } from './ids';
import type {
  FormulaDelimiter,
  FormulaNode,
  FormulaRow,
  FormulaRowRole,
  FormulaSymbolNode,
} from './types';

type ChildRowRole = Exclude<FormulaRowRole, 'root'>;

export interface FormulaChildRow {
  role: ChildRowRole;
  row: FormulaRow;
}

export const closeDelimiter: Record<FormulaDelimiter, ')' | ']'> = { '(': ')', '[': ']' };

const rowRoles: Record<FormulaNode['type'], readonly ChildRowRole[]> = {
  symbol: [],
  frac: ['numerator', 'denominator'],
  radical: ['index', 'body'],
  scripts: ['base', 'sub', 'sup'],
  delimiters: ['body'],
  group: ['body'],
};

export function getChildRows(node: FormulaNode): FormulaChildRow[] {
  const fields = node as Partial<Record<ChildRowRole, FormulaRow>>;
  const rows: FormulaChildRow[] = [];
  for (const role of rowRoles[node.type]) {
    const row = fields[role];
    if (row) {
      rows.push({ role, row });
    }
  }
  return rows;
}

export function createRow(children: FormulaNode[] = []): FormulaRow {
  return { type: 'row', id: createNodeId('row'), children };
}

export function createSymbol(value: string): FormulaSymbolNode {
  return { type: 'symbol', id: createNodeId('sym'), value };
}

export function isFormulaCharacter(value: string): boolean {
  return /^[A-Za-z0-9+=-]$/.test(value);
}

export function canAttachScript(node: FormulaNode | undefined): node is FormulaNode {
  return node !== undefined && (node.type !== 'symbol' || /^[A-Za-z0-9]$/.test(node.value));
}
