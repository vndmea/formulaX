import { createNodeId } from './ids';
import {
  clampSelection,
  collectRequiredEmptyRows,
  findFracParent,
  findNodeLocation,
  findRowById,
  updateRow,
} from './selection';
import type {
  FormulaCaretSelection,
  FormulaCommandResult,
  FormulaDoc,
  FormulaNode,
  FormulaRow,
} from './types';

const SUPPORTED_TEXT = /^[A-Za-z0-9]$/;

export function createEmptyDoc(): FormulaDoc {
  return {
    type: 'doc',
    id: createNodeId('doc'),
    root: { type: 'row', id: createNodeId('row'), children: [] },
  };
}

export function insertTextAtSelection(
  doc: FormulaDoc,
  selection: FormulaCaretSelection,
  text: string,
): FormulaCommandResult {
  const chars = Array.from(text ?? '').filter((char) => SUPPORTED_TEXT.test(char));
  const row = findRow(doc, selection.rowId);
  if (chars.length === 0 || !row) {
    return { doc, selection: clamp(doc, selection), changed: false };
  }
  const clamped = clamp(doc, selection);
  const inserted: FormulaNode[] = chars.map((value) => ({
    type: 'symbol' as const,
    id: createNodeId('sym'),
    value,
  }));
  const nextChildren = [
    ...row.children.slice(0, clamped.offset),
    ...inserted,
    ...row.children.slice(clamped.offset),
  ];
  const nextDoc = replaceRowChildren(doc, row.id, nextChildren);
  return {
    doc: nextDoc,
    selection: { rowId: row.id, offset: clamped.offset + inserted.length },
    changed: true,
  };
}

export function insertFractionAtSelection(
  doc: FormulaDoc,
  selection: FormulaCaretSelection,
): FormulaCommandResult {
  const row = findRow(doc, selection.rowId);
  if (!row) {
    return { doc, selection: clamp(doc, selection), changed: false };
  }
  const clamped = clamp(doc, selection);
  const numerator: FormulaRow = { type: 'row', id: createNodeId('row'), children: [] };
  const denominator: FormulaRow = { type: 'row', id: createNodeId('row'), children: [] };
  const fraction: FormulaNode = {
    type: 'frac' as const,
    id: createNodeId('frac'),
    numerator,
    denominator,
  };
  const nextChildren = [
    ...row.children.slice(0, clamped.offset),
    fraction,
    ...row.children.slice(clamped.offset),
  ];
  const nextDoc = replaceRowChildren(doc, row.id, nextChildren);
  return {
    doc: nextDoc,
    selection: { rowId: numerator.id, offset: 0 },
    changed: true,
  };
}

export function deleteBackwardAtSelection(
  doc: FormulaDoc,
  selection: FormulaCaretSelection,
): FormulaCommandResult {
  const row = findRow(doc, selection.rowId);
  if (!row) {
    return { doc, selection: clamp(doc, selection), changed: false };
  }
  const clamped = clamp(doc, selection);
  if (clamped.offset === 0) {
    return { doc, selection: moveCaretLeft(doc, clamped), changed: false };
  }
  const nextChildren = [
    ...row.children.slice(0, clamped.offset - 1),
    ...row.children.slice(clamped.offset),
  ];
  const nextDoc = replaceRowChildren(doc, row.id, nextChildren);
  return {
    doc: nextDoc,
    selection: { rowId: row.id, offset: clamped.offset - 1 },
    changed: true,
  };
}

export function moveCaretLeft(
  doc: FormulaDoc,
  selection: FormulaCaretSelection,
): FormulaCaretSelection {
  const clamped = clamp(doc, selection);
  const row = findRow(doc, clamped.rowId);
  if (!row) {
    return clamped;
  }
  if (clamped.offset > 0) {
    return { rowId: clamped.rowId, offset: clamped.offset - 1 };
  }
  const frac = findFracParent(doc.root, clamped.rowId);
  if (!frac) {
    return clamped;
  }
  if (frac.denominator.id === clamped.rowId) {
    return { rowId: frac.numerator.id, offset: frac.numerator.children.length };
  }
  const location = findNodeLocation(doc.root, frac.id);
  if (location) {
    return { rowId: location.rowId, offset: location.index };
  }
  return clamped;
}

export function moveCaretRight(
  doc: FormulaDoc,
  selection: FormulaCaretSelection,
): FormulaCaretSelection {
  const clamped = clamp(doc, selection);
  const row = findRow(doc, clamped.rowId);
  if (!row) {
    return clamped;
  }
  if (clamped.offset < row.children.length) {
    return { rowId: clamped.rowId, offset: clamped.offset + 1 };
  }
  const frac = findFracParent(doc.root, clamped.rowId);
  if (!frac) {
    return clamped;
  }
  if (frac.numerator.id === clamped.rowId) {
    return { rowId: frac.denominator.id, offset: 0 };
  }
  const location = findNodeLocation(doc.root, frac.id);
  if (location) {
    return { rowId: location.rowId, offset: location.index + 1 };
  }
  return clamped;
}

export function moveCaretUp(
  doc: FormulaDoc,
  selection: FormulaCaretSelection,
): FormulaCaretSelection {
  const clamped = clamp(doc, selection);
  const frac = findFracParent(doc.root, clamped.rowId);
  if (frac && frac.denominator.id === clamped.rowId) {
    return { rowId: frac.numerator.id, offset: frac.numerator.children.length };
  }
  return clamped;
}

export function moveCaretDown(
  doc: FormulaDoc,
  selection: FormulaCaretSelection,
): FormulaCaretSelection {
  const clamped = clamp(doc, selection);
  const frac = findFracParent(doc.root, clamped.rowId);
  if (frac && frac.numerator.id === clamped.rowId) {
    return { rowId: frac.denominator.id, offset: 0 };
  }
  return clamped;
}

export function moveNextPlaceholderTarget(
  doc: FormulaDoc,
  selection: FormulaCaretSelection,
): FormulaCaretSelection | null {
  return findAdjacentPlaceholder(doc, selection, true);
}

export function movePreviousPlaceholderTarget(
  doc: FormulaDoc,
  selection: FormulaCaretSelection,
): FormulaCaretSelection | null {
  return findAdjacentPlaceholder(doc, selection, false);
}

function findAdjacentPlaceholder(
  doc: FormulaDoc,
  selection: FormulaCaretSelection,
  forward: boolean,
): FormulaCaretSelection | null {
  const caret = clampSelection(doc, selection);
  const caretMarker = Symbol('caret');

  function* visit(row: FormulaRow, required: boolean): Generator<string | typeof caretMarker> {
    if (required && row.children.length === 0 && row.id !== caret.rowId) {
      yield row.id;
    }
    for (let offset = 0; offset <= row.children.length; offset += 1) {
      if (row.id === caret.rowId && offset === caret.offset) {
        yield caretMarker;
      }
      const child = row.children[offset];
      if (child?.type === 'frac') {
        yield* visit(child.numerator, true);
        yield* visit(child.denominator, true);
      }
    }
  }

  let previous: string | null = null;
  let passedCaret = false;
  for (const target of visit(doc.root, false)) {
    if (target === caretMarker) {
      if (!forward) {
        return previous === null ? null : { rowId: previous, offset: 0 };
      }
      passedCaret = true;
    } else if (passedCaret) {
      return { rowId: target, offset: 0 };
    } else {
      previous = target;
    }
  }
  return null;
}

export function findFirstRequiredEmptySlot(doc: FormulaDoc): FormulaCaretSelection | null {
  const first = collectRequiredEmptyRows(doc)[0];
  return first ? { rowId: first.id, offset: 0 } : null;
}

function replaceRowChildren(
  doc: FormulaDoc,
  rowId: string,
  children: FormulaNode[],
): FormulaDoc {
  return updateRow(doc, rowId, (row) => ({ ...row, children }));
}

function clamp(doc: FormulaDoc, selection: FormulaCaretSelection): FormulaCaretSelection {
  return clampSelection(doc, selection);
}

function findRow(doc: FormulaDoc, rowId: string): FormulaRow | null {
  return findRowById(doc.root, rowId);
}
