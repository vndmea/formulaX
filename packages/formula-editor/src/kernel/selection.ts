import { getTextAccent } from './accents';
import { boxBodyMode } from './box';
import { updateCdRows } from './cd';
import { isNumberingControl, isNumberingEnv } from './multiline-env';
import { getChildRows, isLiteralPrime, slotRequired } from './nodes';
import type {
  FormulaCaretSelection,
  FormulaDoc,
  FormulaNode,
  FormulaRow,
  FormulaRowRole,
  FormulaSelection,
} from './types';

export interface FormulaRowEntry {
  row: FormulaRow;
  role: FormulaRowRole;
  parent?: { row: FormulaRow; node: FormulaNode; index: number };
}

function* visitRows(
  row: FormulaRow,
  role: FormulaRowRole = 'root',
  parent?: FormulaRowEntry['parent'],
): Generator<FormulaRowEntry> {
  yield { row, role, parent };
  for (const [index, node] of row.children.entries()) {
    for (const slot of getChildRows(node)) {
      yield* visitRows(slot.row, slot.role, { row, node, index });
    }
  }
}

export function findRowEntry(row: FormulaRow, rowId: string): FormulaRowEntry | undefined {
  for (const entry of visitRows(row)) {
    if (entry.row.id === rowId) {
      return entry;
    }
  }
  return undefined;
}

export function findRowById(row: FormulaRow, rowId: string): FormulaRow | null {
  return findRowEntry(row, rowId)?.row ?? null;
}

function* visitEmptySlots(doc: FormulaDoc): Generator<FormulaRowEntry> {
  for (const entry of visitRows(doc.root)) {
    if (slotRequired(entry.role) && entry.row.children.length === 0) yield entry;
  }
}

export function collectRequiredEmptyRows(doc: FormulaDoc): FormulaRow[] {
  const slots: FormulaRow[] = [];
  for (const { row, role, parent } of visitRows(doc.root)) {
    const node = parent?.node;
    if (node?.type === 'formulaTag') {
      if (!row.children.some((child) => child.type === 'symbol' && child.value.trim() !== '')) slots.push(row);
      continue;
    }
    if (node?.type === 'multiline' && isNumberingEnv(node.env)) {
      const cells = node.rows.find((current) => current[0] === row);
      if (cells?.every((cell) => cell.children.every(isNumberingControl))) slots.push(row);
      continue;
    }

    // An explicitly braced group may be empty. Required arguments of commands still need content.
    const emptyAccent = node?.type === 'accent' && getTextAccent(node.command);
    const explicitScriptBase = node?.type === 'scripts' && node.base === row
      && (node.explicitEmptyBase || isLiteralPrime(node.sup?.children[0]));
    if (slotRequired(role) && row.children.length === 0
      && node?.type !== 'group' && node?.type !== 'box' && !emptyAccent && !explicitScriptBase) {
      slots.push(row);
    }
  }
  return slots;
}

export function getInitialSelection(doc: FormulaDoc): FormulaCaretSelection {
  // Keep an initial insertion point inside explicit empty groups as well as required slots.
  for (const { row } of visitEmptySlots(doc)) {
    return { rowId: row.id, offset: 0 };
  }
  return { rowId: doc.root.id, offset: doc.root.children.length };
}

export function clampSelection(doc: FormulaDoc, selection: FormulaCaretSelection): FormulaCaretSelection {
  const row = findRowById(doc.root, selection.rowId);
  if (!row) {
    return getInitialSelection(doc);
  }
  const offset = Math.max(0, Math.min(selection.offset, row.children.length));
  return { rowId: row.id, offset };
}

interface FormulaRowRange {
  row: FormulaRow;
  start: number;
  end: number;
}

export interface FormulaRange extends FormulaRowRange {
  followingCells?: FormulaRowRange[];
}

function pathToRow(doc: FormulaDoc, point: FormulaCaretSelection): FormulaRowEntry[] {
  const path: FormulaRowEntry[] = [];
  let entry = findRowEntry(doc.root, point.rowId);
  while (entry) {
    path.unshift(entry);
    entry = entry.parent ? findRowEntry(doc.root, entry.parent.row.id) : undefined;
  }
  return path;
}

export function getSelectionRange(doc: FormulaDoc, selection: FormulaSelection): FormulaRange | null {
  if (!selection.anchor || samePoint(selection.anchor, selection)) {
    return null;
  }
  const anchorPath = pathToRow(doc, selection.anchor);
  const headPath = pathToRow(doc, selection);
  let depth = 0;
  while (anchorPath[depth] && anchorPath[depth].row === headPath[depth]?.row) {
    depth += 1;
  }
  const common = headPath[depth - 1];
  if (!common) {
    return null;
  }
  const anchorParent = anchorPath[depth]?.parent;
  const headParent = headPath[depth]?.parent;
  const anchorStart = anchorParent?.index ?? selection.anchor.offset;
  const headStart = headParent?.index ?? selection.offset;
  const block = anchorParent?.node;
  if (block?.type === 'multiline' && block === headParent?.node && isNumberingEnv(block.env)) {
    const cells = block.rows.flat();
    const anchorCell = cells.indexOf(anchorPath[depth].row);
    const headCell = cells.indexOf(headPath[depth].row);
    const forward = anchorCell < headCell;
    const first = forward ? anchorCell : headCell;
    const last = forward ? headCell : anchorCell;
    // 嵌套槽端点扩到所在单元格内的结构边界。
    const firstOffset = forward ? selection.anchor.offset : selection.offset;
    const lastOffset = forward ? selection.offset : selection.anchor.offset;
    const firstInner = (forward ? anchorPath : headPath)[depth + 1]?.parent;
    const lastInner = (forward ? headPath : anchorPath)[depth + 1]?.parent;
    return {
      row: cells[first],
      start: firstInner?.index ?? firstOffset,
      end: cells[first].children.length,
      followingCells: cells.slice(first + 1, last + 1).map((row, index) => ({
        row,
        start: 0,
        end: first + 1 + index === last ? (lastInner ? lastInner.index + 1 : lastOffset) : row.children.length,
      })),
    };
  }
  return {
    row: common.row,
    start: Math.min(anchorStart, headStart),
    end: Math.max(anchorStart + Number(Boolean(anchorParent)), headStart + Number(Boolean(headParent))),
  };
}

function selectionRowOwner(doc: FormulaDoc, selection: FormulaSelection): FormulaRowEntry | undefined {
  const row = getSelectionRange(doc, selection)?.row;
  let entry = findRowEntry(doc.root, row?.id ?? clampSelection(doc, selection).rowId);
  while (entry?.parent?.node.type === 'group') {
    entry = findRowEntry(doc.root, entry.parent.row.id);
  }
  return entry;
}

export function isActuarialTextSelection(doc: FormulaDoc, selection: FormulaSelection): boolean {
  const node = selectionRowOwner(doc, selection)?.parent?.node;
  return node?.type === 'mathAnnotation' && node.command === 'angl';
}

export function textBoxSelectionScope(doc: FormulaDoc, selection: FormulaSelection): 'ambient' | 'explicit' | undefined {
  const range = getSelectionRange(doc, selection);
  const path = pathToRow(doc, range ? { rowId: range.row.id, offset: 0 } : selection).reverse();
  let scope: 'ambient' | undefined;
  for (const { parent } of path) {
    const node = parent?.node;
    if (node?.type === 'inlineMath') break;
    if (node?.type === 'box' && node.command !== 'mathstrut' && node.bodyMode === 'text') {
      if (boxBodyMode(node.command) === 'text') return 'explicit';
      scope = 'ambient';
    }
  }
  return scope;
}

export function textSelectionMode(
  doc: FormulaDoc,
  selection: FormulaSelection,
): 'text' | 'colorBox' | 'operatorName' | 'formulaTag' | undefined {
  const entry = selectionRowOwner(doc, selection);
  const parentType = entry?.parent?.node.type;
  if (parentType === 'formulaTag' && entry?.role === 'content') return 'formulaTag';
  if (parentType === 'text' && entry?.role === 'content') return 'text';
  if (parentType === 'colorBox' && entry?.role === 'body') return 'colorBox';
  const node = entry?.parent?.node;
  if (node?.type === 'color' && node.textBody) return 'text';
  if (node?.type === 'box' && node.command !== 'mathstrut' && node.bodyMode === 'text') return 'text';
  if (node?.type === 'mathAnnotation' && node.command === 'angl' && entry?.role === 'body') return 'text';
  if (node?.type === 'overunder' && node.command === 'underbar' && entry?.role === 'base') return 'text';
  if (node?.type === 'accent' && getTextAccent(node.command) && entry?.role === 'base') return 'text';
  if (node?.type === 'customOperator' && node.command !== 'mathop' && entry?.role === 'body') return 'operatorName';
  return undefined;
}

export function isTextSelection(doc: FormulaDoc, selection: FormulaSelection): boolean {
  return textSelectionMode(doc, selection) === 'text';
}

export function samePoint(a: FormulaCaretSelection, b: FormulaCaretSelection): boolean {
  return a.rowId === b.rowId && a.offset === b.offset;
}

export function sameSelection(a: FormulaSelection, b: FormulaSelection): boolean {
  return samePoint(a, b) && (a.anchor && b.anchor ? samePoint(a.anchor, b.anchor) : a.anchor === b.anchor);
}

export function updateRow(
  doc: FormulaDoc,
  rowId: string,
  updater: (row: FormulaRow) => FormulaRow,
): FormulaDoc {
  const root = updateRowWithin(doc.root, rowId, updater);
  return root === doc.root ? doc : { ...doc, root };
}

function updateRowWithin(
  row: FormulaRow,
  rowId: string,
  updater: (row: FormulaRow) => FormulaRow,
): FormulaRow {
  if (row.id === rowId) {
    return updater(row);
  }
  const children = row.children.map((node) => {
    if (node.type === 'cd') return updateCdRows(node, (cell) => updateRowWithin(cell, rowId, updater));
    if (node.type === 'matrix') {
      const cells = node.cells.map((cell) => updateRowWithin(cell, rowId, updater));
      return cells.some((cell, index) => cell !== node.cells[index]) ? { ...node, cells } : node;
    }
    if (node.type === 'multiline') {
      const rows = node.rows.map((rowCells) => {
        const cells = rowCells.map((cell) => updateRowWithin(cell, rowId, updater));
        return cells.some((cell, index) => cell !== rowCells[index]) ? cells : rowCells;
      });
      return rows.some((rowCells, index) => rowCells !== node.rows[index]) ? { ...node, rows } : node;
    }
    if (node.type === 'substack') {
      const rows = node.rows.map((cell) => updateRowWithin(cell, rowId, updater));
      return rows.some((cell, index) => cell !== node.rows[index]) ? { ...node, rows } : node;
    }
    let updated = node;
    for (const slot of getChildRows(node)) {
      const child = updateRowWithin(slot.row, rowId, updater);
      if (child !== slot.row) {
        updated = { ...updated, [slot.role]: child };
      }
    }
    return updated;
  });
  return children.some((node, index) => node !== row.children[index])
    ? { ...row, children }
    : row;
}
