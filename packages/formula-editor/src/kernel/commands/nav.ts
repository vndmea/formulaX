import type { FormulaCaretSelection, FormulaDoc, FormulaNode, FormulaRow } from '../types';
import type { FormulaRowEntry } from '../selection';
import { clampSelection, findRowEntry, textSelectionMode } from '../selection';
import { bracketDecoration, isNumberingBlock } from './edit';
import { getChildRows, isLiteralPrime, slotRequired } from '../nodes';
import { bracketNoteRole, getTextAccent, hasGeometricDecoration } from '../accents';
import { getText } from '../text';

export function moveCaretLeft(doc: FormulaDoc, selection: FormulaCaretSelection): FormulaCaretSelection {
  return moveHorizontally(doc, selection, -1);
}

export function moveCaretRight(doc: FormulaDoc, selection: FormulaCaretSelection): FormulaCaretSelection {
  return moveHorizontally(doc, selection, 1);
}

export function moveHorizontally(
  doc: FormulaDoc,
  selection: FormulaCaretSelection,
  direction: -1 | 1,
): FormulaCaretSelection {
  const caret = clampSelection(doc, selection);
  const entry = findRowEntry(doc.root, caret.rowId);
  if (!entry) {
    return caret;
  }
  const sibling = entry.row.children[caret.offset - Number(direction === -1)];
  const siblingSlots = sibling && (sibling.type === 'formulaTag' || isNumberingBlock(sibling))
    ? getChildRows(sibling)
    : editableCommandRows(doc, entry.row, sibling);
  const inside = direction === 1 ? siblingSlots?.[0]?.row : siblingSlots?.at(-1)?.row;
  if (inside) return { rowId: inside.id, offset: direction === 1 ? 0 : inside.children.length };
  const offset = caret.offset + direction;
  if (offset >= 0 && offset <= entry.row.children.length) {
    return { rowId: caret.rowId, offset };
  }
  if (!entry.parent) {
    return caret;
  }
  const { node, row, index } = decorationParent(doc, entry);
  const slots = decoratedBracketSlots(node) ?? getChildRows(node);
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
  if (node.type === 'matrix' && entry.role === 'cell') {
    // 矩阵内上/下移到同列相邻行的单元；边界处回落到既有视觉行规则。
    const position = node.cells.findIndex((cell) => cell.id === caret.rowId);
    const targetIndex = position + (up ? -node.columns : node.columns);
    const cell = position >= 0 ? node.cells[targetIndex] : undefined;
    return cell
      ? { rowId: cell.id, offset: Math.min(caret.offset, cell.children.length) }
      : caret;
  }
  if (node.type === 'multiline' && entry.role === 'cell') {
    // 多行对齐内上/下移到相邻行的同列单元（行参差，目标行无该列则回落）。
    for (let row = 0; row < node.rows.length; row += 1) {
      const column = node.rows[row].findIndex((cell) => cell.id === caret.rowId);
      if (column >= 0) {
        const target = node.rows[row + (up ? -1 : 1)]?.[column];
        return target
          ? { rowId: target.id, offset: Math.min(caret.offset, target.children.length) }
          : caret;
      }
    }
  }
  if (node.type === 'substack' && entry.role === 'cell') {
    // \substack 内上/下移到相邻行（单列）。
    const position = node.rows.findIndex((cell) => cell.id === caret.rowId);
    const target = node.rows[position + (up ? -1 : 1)];
    return target
      ? { rowId: target.id, offset: Math.min(caret.offset, target.children.length) }
      : caret;
  }
  if (node.type === 'operator') {
    target = up
      ? (entry.role === 'sub' ? node.sup : undefined)
      : (entry.role === 'sup' ? node.sub : undefined);
  }
  if (node.type === 'customOperator') {
    if (entry.role === 'body') {
      target = up ? node.sup : node.sub;
    } else if (entry.role === (up ? 'sub' : 'sup')) {
      target = node.body;
    }
  }
  if (node.type === 'overunder' && node.command === 'stackrel' && entry.role === (up ? 'base' : 'note')) {
    target = up ? node.note : node.base;
  }
  if (node.type === 'overunder' && node.note) {
    const noteRole = bracketNoteRole(node.command);
    if (noteRole) {
      const towardNote = up === (noteRole === 'sup');
      if (entry.role === (towardNote ? 'base' : 'note')) target = towardNote ? node.note : node.base;
    }
  }
  if (node.type === 'stretchyArrow' && entry.role === (up ? 'below' : 'above')) {
    target = up ? node.above : node.below;
  }
  if (node.type === 'frac' && entry.role === (up ? 'denominator' : 'numerator')) {
    target = up ? node.numerator : node.denominator;
    if (!node.variant) return { rowId: target.id, offset: up ? target.children.length : 0 };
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
  const caret = clampSelection(doc, selection);
  const entry = findRowEntry(doc.root, caret.rowId);
  const commandTarget = moveCommandTab(doc, entry, caret.offset, true);
  if (commandTarget) return commandTarget;
  const parent = entry?.parent;
  if (parent) {
    const { node, row, index } = parent;
    // 矩阵内 Tab 按行主序移到下一单元，末单元移出矩阵（C3-13 落点）。
    if (node.type === 'matrix') {
      const position = node.cells.findIndex((cell) => cell.id === caret.rowId);
      if (position >= 0) {
        const next = node.cells[position + 1];
        if (next) {
          return { rowId: next.id, offset: 0 };
        }
        return { rowId: row.id, offset: index + 1 };
      }
    }
    // 多行对齐/子栈内 Tab 按行主序移到下一单元格，末单元格移出（matrix 同口径）。
    if (node.type === 'formulaTag') {
      return { rowId: row.id, offset: index + 1 };
    }
    if (node.type === 'multiline') {
      const tag = entry?.row.children.slice(caret.offset).find((item) => item.type === 'formulaTag');
      if (tag) {
        return { rowId: tag.content.id, offset: 0 };
      }
      const flat = node.rows.flat();
      const position = flat.findIndex((cell) => cell.id === caret.rowId);
      if (position >= 0) {
        const next = flat[position + 1];
        if (next) {
          return { rowId: next.id, offset: 0 };
        }
        return { rowId: row.id, offset: index + 1 };
      }
    }
    if (node.type === 'substack') {
      const position = node.rows.findIndex((cell) => cell.id === caret.rowId);
      if (position >= 0) {
        const next = node.rows[position + 1];
        if (next) {
          return { rowId: next.id, offset: 0 };
        }
        return { rowId: row.id, offset: index + 1 };
      }
    }
    // 运算符限位：sub → sup；末限位 Tab 落到后继项行内容（无后继项时为运算符后行内位置）。
    if (node.type === 'operator') {
      if (entry?.role === 'sub' && node.sup) {
        return { rowId: node.sup.id, offset: 0 };
      }
      return { rowId: row.id, offset: index + 1 };
    }
  }
  const tag = entry?.row.children.slice(caret.offset).find((item) => item.type === 'formulaTag');
  return tag ? { rowId: tag.content.id, offset: 0 } : findAdjacentPlaceholder(doc, selection, true);
}

export function movePreviousPlaceholderTarget(doc: FormulaDoc, selection: FormulaCaretSelection): FormulaCaretSelection | null {
  const caret = clampSelection(doc, selection);
  const entry = findRowEntry(doc.root, caret.rowId);
  return moveCommandTab(doc, entry, caret.offset, false) ?? findAdjacentPlaceholder(doc, selection, false);
}

function editableCommandRows(doc: FormulaDoc, row: FormulaRow, node: FormulaNode | undefined) {
  const bracketSlots = decoratedBracketSlots(node);
  if (bracketSlots) return bracketSlots;
  if (node?.type === 'scripts' && node.sup?.children.some(isLiteralPrime)) {
    return getChildRows(node).filter((slot) => slot.role !== 'base' || slot.row.children.length > 0);
  }
  if (node?.type === 'mathClass' || node?.type === 'mod' || node?.type === 'customOperator' || node?.type === 'inlineMath'
    || node?.type === 'mathAnnotation' || node?.type === 'box' || node?.type === 'cd'
    || (node?.type === 'overunder' && node.command === 'stackrel')
    || (node?.type === 'frac' && node.variant) || (node && hasGeometricDecoration(node))
    || (node?.type === 'accent' && getTextAccent(node.command))) {
    return getChildRows(node);
  }
  if (node?.type === 'text' && (node.command === 'textmd' || node.command === 'textup' || getText(node.command)?.bareArgument
    || node.content.children.some((child) => child.type === 'declaration' || child.type === 'group' || child.type === 'text' || child.type === 'inlineMath' || child.type === 'box'
      || (child.type === 'accent' && getTextAccent(child.command))))) {
    return getChildRows(node);
  }
  if ((node?.type === 'text' || node?.type === 'group') && textSelectionMode(doc, { rowId: row.id, offset: 0 }) === 'text') {
    return getChildRows(node);
  }
  return undefined;
}

function decoratedBracketSlots(node: FormulaNode | undefined) {
  if (node?.type !== 'scripts') return undefined;
  const bracket = bracketDecoration(node);
  if (!bracket) return undefined;
  return [...getChildRows(bracket), ...getChildRows(node).slice(1)];
}

function decorationParent(doc: FormulaDoc, entry: FormulaRowEntry) {
  const parent = entry.parent!;
  if (bracketDecoration(parent.node)) {
    const outer = findRowEntry(doc.root, parent.row.id)?.parent;
    if (outer?.node.type === 'scripts' && bracketDecoration(outer.node) === parent.node) return outer;
  }
  return parent;
}

function moveCommandTab(
  doc: FormulaDoc,
  entry: FormulaRowEntry | undefined,
  offset: number,
  forward: boolean,
): FormulaCaretSelection | null {
  if (!entry) return null;
  const nodeAtCaret = entry.row.children[offset - Number(!forward)];
  const childSlots = editableCommandRows(doc, entry.row, nodeAtCaret);
  const childTarget = forward ? childSlots?.[0]?.row : childSlots?.at(-1)?.row;
  const parent = entry.parent && decorationParent(doc, entry);
  // Within a text scope, enter an adjacent nested wrapper or group before leaving the parent.
  if (childTarget && (nodeAtCaret?.type === 'text' || nodeAtCaret?.type === 'group' || nodeAtCaret?.type === 'box'
    || (nodeAtCaret?.type === 'overunder' && nodeAtCaret.command === 'underbar'))
    && textSelectionMode(doc, { rowId: entry.row.id, offset }) === 'text') {
    return { rowId: childTarget.id, offset: 0 };
  }
  if (parent) {
    const { node, row, index } = parent;
    const slots = node.type === 'stretchyArrow' ? getChildRows(node) : editableCommandRows(doc, row, node);
    if (slots) {
      const current = slots.findIndex((slot) => slot.row.id === entry.row.id);
      if (current !== -1) {
        const adjacent = slots[current + (forward ? 1 : -1)]?.row;
        return adjacent
          ? { rowId: adjacent.id, offset: 0 }
          : { rowId: row.id, offset: index + Number(forward) };
      }
    }
  }
  return childTarget ? { rowId: childTarget.id, offset: 0 } : null;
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
          yield* visit(slot.row, slotRequired(slot.role));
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
