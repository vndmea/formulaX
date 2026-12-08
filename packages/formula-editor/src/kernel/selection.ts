import type {
  FormulaCaretSelection,
  FormulaDoc,
  FormulaFractionNode,
  FormulaRow,
  FormulaRowRole,
} from './types';

export interface FormulaRowEntry {
  row: FormulaRow;
  role: FormulaRowRole;
}

export function findRowById(row: FormulaRow, rowId: string): FormulaRow | null {
  if (row.id === rowId) {
    return row;
  }
  for (const child of row.children) {
    if (child.type !== 'frac') {
      continue;
    }
    const numerator = findRowById(child.numerator, rowId);
    if (numerator) {
      return numerator;
    }
    const denominator = findRowById(child.denominator, rowId);
    if (denominator) {
      return denominator;
    }
  }
  return null;
}

export function findFracParent(row: FormulaRow, rowId: string): FormulaFractionNode | null {
  for (const child of row.children) {
    if (child.type !== 'frac') {
      continue;
    }
    if (child.numerator.id === rowId || child.denominator.id === rowId) {
      return child;
    }
    const nestedNumerator = findFracParent(child.numerator, rowId);
    if (nestedNumerator) {
      return nestedNumerator;
    }
    const nestedDenominator = findFracParent(child.denominator, rowId);
    if (nestedDenominator) {
      return nestedDenominator;
    }
  }
  return null;
}

export function findNodeLocation(
  row: FormulaRow,
  nodeId: string,
): { rowId: string; index: number } | null {
  for (let index = 0; index < row.children.length; index += 1) {
    const child = row.children[index];
    if (child.id === nodeId) {
      return { rowId: row.id, index };
    }
    if (child.type === 'frac') {
      const numerator = findNodeLocation(child.numerator, nodeId);
      if (numerator) {
        return numerator;
      }
      const denominator = findNodeLocation(child.denominator, nodeId);
      if (denominator) {
        return denominator;
      }
    }
  }
  return null;
}

export function flattenRowsWithRoles(doc: FormulaDoc): FormulaRowEntry[] {
  const entries: FormulaRowEntry[] = [];
  const walk = (row: FormulaRow, role: FormulaRowRole): void => {
    entries.push({ row, role });
    for (const child of row.children) {
      if (child.type !== 'frac') {
        continue;
      }
      walk(child.numerator, 'numerator');
      walk(child.denominator, 'denominator');
    }
  };
  walk(doc.root, 'root');
  return entries;
}

export function collectRequiredEmptyRows(doc: FormulaDoc): FormulaRow[] {
  return flattenRowsWithRoles(doc)
    .filter((entry) => entry.role !== 'root' && entry.row.children.length === 0)
    .map((entry) => entry.row);
}

export function getInitialSelection(doc: FormulaDoc): FormulaCaretSelection {
  const firstEmptyRequired = collectRequiredEmptyRows(doc)[0];
  if (firstEmptyRequired) {
    return { rowId: firstEmptyRequired.id, offset: 0 };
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
  let changed = false;
  const children = row.children.map((child) => {
    if (child.type !== 'frac') {
      return child;
    }
    const numerator = updateRowWithin(child.numerator, rowId, updater);
    const denominator = updateRowWithin(child.denominator, rowId, updater);
    if (numerator === child.numerator && denominator === child.denominator) {
      return child;
    }
    changed = true;
    return { ...child, numerator, denominator };
  });
  return changed ? { ...row, children } : row;
}
