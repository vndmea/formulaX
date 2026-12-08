import { createNodeId } from './ids';
import { canAttachScript, closeDelimiter, createRow, createSymbol, getChildRows, isFormulaCharacter } from './nodes';
import { clampSelection, findRowEntry, getSelectionRange, updateRow } from './selection';
import type {
  FormulaCaretSelection,
  FormulaCommandResult,
  FormulaDoc,
  FormulaNode,
  FormulaRow,
  FormulaSelection,
  FormulaStructure,
} from './types';

export function createEmptyDoc(): FormulaDoc {
  return { type: 'doc', id: createNodeId('doc'), root: createRow() };
}

export function replaceSelection(
  doc: FormulaDoc,
  selection: FormulaSelection,
  inserted: FormulaNode[],
): FormulaCommandResult {
  const caret = clampSelection(doc, selection);
  const range = getSelectionRange(doc, selection);
  const row = range?.row ?? findRowEntry(doc.root, caret.rowId)?.row;
  if (!row || (!range && inserted.length === 0)) {
    return { doc, selection, changed: false };
  }
  const start = range?.start ?? caret.offset;
  const end = range?.end ?? caret.offset;
  return replaceItems(doc, row, start, end, inserted, { rowId: row.id, offset: start + inserted.length });
}

export function insertTextAtSelection(
  doc: FormulaDoc,
  selection: FormulaSelection,
  text: string,
): FormulaCommandResult {
  const characters = Array.from(text);
  if (characters.length === 0 || !characters.every(isFormulaCharacter)) {
    return { doc, selection, changed: false };
  }
  return replaceSelection(doc, selection, characters.map(createSymbol));
}

export function insertFractionAtSelection(
  doc: FormulaDoc,
  selection: FormulaSelection,
): FormulaCommandResult {
  return insertStructureAtSelection(doc, selection, { type: 'frac' });
}

export function insertStructureAtSelection(
  doc: FormulaDoc,
  selection: FormulaSelection,
  structure: FormulaStructure,
): FormulaCommandResult {
  const caret = clampSelection(doc, selection);
  const range = getSelectionRange(doc, selection);
  const row = range?.row ?? findRowEntry(doc.root, caret.rowId)?.row;
  if (!row) {
    return { doc, selection, changed: false };
  }
  const start = range?.start ?? caret.offset;
  const end = range?.end ?? caret.offset;
  const chosen = range ? row.children.slice(start, end) : [];

  switch (structure.type) {
    case 'frac': {
      const numerator = createRow(chosen);
      const denominator = createRow();
      const node: FormulaNode = { type: 'frac', id: createNodeId('frac'), numerator, denominator };
      const slot = range ? denominator : numerator;
      return replaceItems(doc, row, start, end, [node], { rowId: slot.id, offset: 0 });
    }
    case 'radical': {
      const index = structure.indexed ? createRow() : undefined;
      const body = createRow(chosen);
      const node: FormulaNode = { type: 'radical', id: createNodeId('radical'), index, body };
      const slot = index ?? body;
      return replaceItems(doc, row, start, end, [node], { rowId: slot.id, offset: 0 });
    }
    case 'delimiters': {
      const body = createRow(chosen);
      const node: FormulaNode = {
        type: 'delimiters',
        id: createNodeId('delimiters'),
        open: structure.open,
        stretchy: structure.stretchy ?? false,
        body,
      };
      return replaceItems(doc, row, start, end, [node], { rowId: body.id, offset: chosen.length });
    }
    case 'scripts': {
      const baseStart = range ? start : start - 1;
      const baseItems = range ? chosen : row.children.slice(Math.max(0, baseStart), start);
      const item = baseItems.length === 1 ? baseItems[0] : undefined;
      const existing = !range && item?.type === 'scripts' ? item : undefined;
      if (baseItems.length === 0 || (!range && !canAttachScript(item)) || existing?.[structure.role]) {
        return { doc, selection, changed: false };
      }
      const script = createRow();
      const base = item?.type === 'group' ? item.body : createRow(baseItems);
      const node: FormulaNode = existing
        ? { ...existing, [structure.role]: script }
        : { type: 'scripts', id: createNodeId('scripts'), base, [structure.role]: script };
      return replaceItems(doc, row, baseStart, end, [node], { rowId: script.id, offset: 0 });
    }
  }
}

export function closeDelimiterAtCaret(
  doc: FormulaDoc,
  selection: FormulaSelection,
  delimiter: ')' | ']',
): FormulaCaretSelection | null {
  if (selection.anchor) {
    return null;
  }
  const entry = findRowEntry(doc.root, selection.rowId);
  const parent = entry?.parent;
  if (!parent || parent.node.type !== 'delimiters' || closeDelimiter[parent.node.open] !== delimiter
    || entry.row.children.length !== selection.offset) {
    return null;
  }
  return { rowId: parent.row.id, offset: parent.index + 1 };
}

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
  if (getSelectionRange(doc, selection)) {
    return replaceSelection(doc, selection, []);
  }
  const caret = clampSelection(doc, selection);
  const row = findRowEntry(doc.root, caret.rowId)?.row;
  if (!row) {
    return { doc, selection: caret, changed: false };
  }
  const index = direction === -1 ? caret.offset - 1 : caret.offset;
  const item = row.children[index];
  if (!item) {
    return { doc, selection: moveHorizontally(doc, caret, direction), changed: false };
  }
  const start = { rowId: row.id, offset: index };
  if (item.type !== 'symbol') {
    const end = { rowId: row.id, offset: index + 1 };
    return { doc, changed: false, selection: direction === -1 ? { ...start, anchor: end } : { ...end, anchor: start } };
  }
  return replaceItems(doc, row, index, index + 1, [], start);
}

export function moveCaretLeft(doc: FormulaDoc, selection: FormulaCaretSelection): FormulaCaretSelection {
  return moveHorizontally(doc, selection, -1);
}

export function moveCaretRight(doc: FormulaDoc, selection: FormulaCaretSelection): FormulaCaretSelection {
  return moveHorizontally(doc, selection, 1);
}

function moveHorizontally(
  doc: FormulaDoc,
  selection: FormulaCaretSelection,
  direction: -1 | 1,
): FormulaCaretSelection {
  const caret = clampSelection(doc, selection);
  const entry = findRowEntry(doc.root, caret.rowId);
  if (!entry) {
    return caret;
  }
  const offset = caret.offset + direction;
  if (offset >= 0 && offset <= entry.row.children.length) {
    return { rowId: caret.rowId, offset };
  }
  if (!entry.parent) {
    return caret;
  }
  const { node, row, index } = entry.parent;
  const slots = getChildRows(node);
  const slotIndex = slots.findIndex((slot) => slot.row.id === caret.rowId);
  const next = slots[slotIndex + direction]?.row;
  if (next) {
    return { rowId: next.id, offset: direction === -1 ? next.children.length : 0 };
  }
  return { rowId: row.id, offset: direction === -1 ? index : index + 1 };
}

export function moveCaretUp(doc: FormulaDoc, selection: FormulaCaretSelection): FormulaCaretSelection {
  return moveVertically(doc, selection, true);
}

export function moveCaretDown(doc: FormulaDoc, selection: FormulaCaretSelection): FormulaCaretSelection {
  return moveVertically(doc, selection, false);
}

function moveVertically(
  doc: FormulaDoc,
  selection: FormulaCaretSelection,
  up: boolean,
): FormulaCaretSelection {
  const caret = clampSelection(doc, selection);
  const entry = findRowEntry(doc.root, caret.rowId);
  if (!entry?.parent) {
    return caret;
  }
  const { node } = entry.parent;
  let target: FormulaRow | undefined;
  if (node.type === 'frac' && entry.role === (up ? 'denominator' : 'numerator')) {
    target = up ? node.numerator : node.denominator;
    return { rowId: target.id, offset: up ? target.children.length : 0 };
  }
  if (node.type === 'radical' && entry.role === (up ? 'body' : 'index')) {
    target = up ? node.index : node.body;
  }
  if (node.type === 'scripts') {
    if (entry.role === 'base') {
      target = up ? node.sup : node.sub;
    } else if (entry.role === (up ? 'sub' : 'sup')) {
      target = node.base;
    }
  }
  return target ? { rowId: target.id, offset: Math.min(caret.offset, target.children.length) } : caret;
}

export function moveNextPlaceholderTarget(doc: FormulaDoc, selection: FormulaCaretSelection): FormulaCaretSelection | null {
  return findAdjacentPlaceholder(doc, selection, true);
}

export function movePreviousPlaceholderTarget(doc: FormulaDoc, selection: FormulaCaretSelection): FormulaCaretSelection | null {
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
      if (child) {
        for (const slot of getChildRows(child)) {
          yield* visit(slot.row, true);
        }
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

function replaceItems(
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
