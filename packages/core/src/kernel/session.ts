import {
  closeDelimiterAtCaret,
  createEmptyDoc,
  deleteBackwardAtSelection,
  deleteForwardAtSelection,
  insertStructureAtSelection,
  insertTextAtSelection,
  moveCaretDown,
  moveCaretLeft,
  moveCaretRight,
  moveCaretUp,
  moveNextPlaceholderTarget,
  movePreviousPlaceholderTarget,
  pasteMathAtSelection,
  replaceSelection,
} from './commands';
import { FormulaHistory } from './history';
import { createNodeId } from './ids';
import { parseLatex, parseTextFragment } from './latex/parse';
import { serializeFormulaDoc, serializeTextRow } from './latex/serialize';
import { getChildRows, isOperatorNameCharacter } from './nodes';
import {
  clampSelection,
  collectRequiredEmptyRows,
  findRowEntry,
  getInitialSelection,
  getSelectionRange,
  samePoint,
  sameSelection,
  textSelectionMode,
  isActuarialTextSelection,
  textBoxSelectionScope,
} from './selection';
import { isFormulaTagCharacter } from './text';
import { isNumberingControl, isNumberingEnv } from './multiline-env';
import type {
  FormulaCaretSelection,
  FormulaCommandResult,
  FormulaDoc,
  FormulaHistoryReason,
  FormulaLoadResult,
  FormulaRow,
  FormulaSaveResult,
  FormulaSelection,
  FormulaStructure,
} from './types';

export interface KernelSessionOptions {
  now?: () => number;
}

export interface KernelSession {
  getDoc(): FormulaDoc;
  getSelection(): FormulaSelection;
  loadLatex(source: string): FormulaLoadResult;
  insertText(text: string, mergeable?: boolean): boolean;
  insertFraction(): boolean;
  insertStructure(structure: FormulaStructure): boolean;
  closeDelimiter(delimiter: ')' | ']'): boolean;
  deleteBackward(): boolean;
  deleteForward(): boolean;
  moveCaretLeft(extend?: boolean): void;
  moveCaretRight(extend?: boolean): void;
  moveCaretUp(extend?: boolean): boolean;
  moveCaretDown(extend?: boolean): boolean;
  moveNextPlaceholder(): boolean;
  movePreviousPlaceholder(): boolean;
  setCaret(rowId: string, offset: number, extend?: boolean): void;
  setRange(anchor: FormulaCaretSelection, head: FormulaCaretSelection): void;
  selectAll(): void;
  copySelection(): FormulaSaveResult;
  pasteLatex(source: string, focusFirstSlot?: boolean): FormulaLoadResult;
  undo(): boolean;
  redo(): boolean;
  canUndo(): boolean;
  canRedo(): boolean;
  save(): FormulaSaveResult;
  subscribe(listener: () => void): () => void;
}

export function createKernelSession(options: KernelSessionOptions = {}): KernelSession {
  let doc = createEmptyDoc();
  let selection: FormulaSelection = getInitialSelection(doc);
  const history = new FormulaHistory(options.now ?? (() => Date.now()));
  let mergeBreaker = false;
  const listeners = new Set<() => void>();

  function notify(): void {
    for (const listener of listeners) {
      listener();
    }
  }

  function applyCommand(result: FormulaCommandResult, reason: FormulaHistoryReason): boolean {
    if (result.changed) {
      history.push({
        before: { doc, selection },
        after: { doc: result.doc, selection: result.selection },
        reason,
        mergeable: reason === 'insert' && !mergeBreaker,
      });
      mergeBreaker = reason !== 'insert';
    }
    const selectionChanged = !sameSelection(result.selection, selection);
    const docChanged = result.doc !== doc;
    doc = result.doc;
    selection = result.selection;
    if (docChanged || selectionChanged) {
      notify();
    }
    return result.changed;
  }

  function moveSelection(head: FormulaCaretSelection, anchor?: FormulaCaretSelection): void {
    const next = anchor && !samePoint(anchor, head) ? { ...head, anchor } : { ...head };
    mergeBreaker = true;
    if (!sameSelection(next, selection)) {
      selection = next;
      notify();
    }
  }

  function moveCaret(head: FormulaCaretSelection, extend: boolean): void {
    const anchor = extend ? selection.anchor ?? clampSelection(doc, selection) : undefined;
    moveSelection(head, anchor);
  }

  function moveHorizontal(direction: 'left' | 'right', extend: boolean): void {
    const range = extend ? null : getSelectionRange(doc, selection);
    if (range) {
      const edge = direction === 'right' ? range.followingCells?.at(-1) ?? range : range;
      moveCaret({ rowId: edge.row.id, offset: direction === 'left' ? edge.start : edge.end }, false);
      return;
    }
    const move = direction === 'left' ? moveCaretLeft : moveCaretRight;
    moveCaret(move(doc, selection), extend);
  }

  function moveVertical(direction: 'up' | 'down', extend: boolean): boolean {
    const move = direction === 'up' ? moveCaretUp : moveCaretDown;
    const target = move(doc, selection);
    if (samePoint(target, selection)) {
      return false;
    }
    moveCaret(target, extend);
    return true;
  }

  const session: KernelSession = {
    getDoc() {
      return doc;
    },
    getSelection() {
      return selection.anchor ? { ...selection, anchor: { ...selection.anchor } } : { ...selection };
    },
    loadLatex(source) {
      const parsed = parseLatex(source);
      if (!parsed.ok) {
        return parsed;
      }
      doc = parsed.doc;
      selection = getInitialSelection(doc);
      history.clear();
      mergeBreaker = false;
      notify();
      return { ok: true };
    },
    insertText(text, mergeable = true) {
      const reason = mergeable && !selection.anchor ? 'insert' : 'structure';
      return applyCommand(insertTextAtSelection(doc, selection, text), reason);
    },
    insertFraction() {
      return session.insertStructure({ type: 'frac' });
    },
    insertStructure(structure) {
      const result = insertStructureAtSelection(doc, selection, structure);
      const accepted = result.changed || !sameSelection(result.selection, selection);
      applyCommand(result, 'structure');
      return accepted;
    },
    closeDelimiter(delimiter) {
      const target = closeDelimiterAtCaret(doc, selection, delimiter);
      if (!target) {
        return false;
      }
      moveSelection(target);
      return true;
    },
    deleteBackward() {
      return applyCommand(deleteBackwardAtSelection(doc, selection), 'delete');
    },
    deleteForward() {
      return applyCommand(deleteForwardAtSelection(doc, selection), 'delete');
    },
    moveCaretLeft(extend = false) {
      moveHorizontal('left', extend);
    },
    moveCaretRight(extend = false) {
      moveHorizontal('right', extend);
    },
    moveCaretUp(extend = false) {
      return moveVertical('up', extend);
    },
    moveCaretDown(extend = false) {
      return moveVertical('down', extend);
    },
    moveNextPlaceholder() {
      const target = moveNextPlaceholderTarget(doc, selection);
      if (!target) {
        return false;
      }
      moveSelection(target);
      return true;
    },
    movePreviousPlaceholder() {
      const target = movePreviousPlaceholderTarget(doc, selection);
      if (!target) {
        return false;
      }
      moveSelection(target);
      return true;
    },
    setCaret(rowId, offset, extend = false) {
      moveCaret(clampSelection(doc, { rowId, offset }), extend);
    },
    setRange(anchor, head) {
      moveSelection(clampSelection(doc, head), clampSelection(doc, anchor));
    },
    selectAll() {
      session.setRange({ rowId: doc.root.id, offset: 0 }, { rowId: doc.root.id, offset: doc.root.children.length });
    },
    copySelection() {
      const range = getSelectionRange(doc, selection);
      if (!range) {
        return { ok: false, reason: 'empty' };
      }
      const mode = textSelectionMode(doc, selection);
      const owner = findRowEntry(doc.root, range.row.id)?.parent?.node;
      const children = [range, ...(range.followingCells ?? [])].flatMap(({ row, start, end }) =>
        row.children.slice(start, end)
      );
      if (mode === 'formulaTag') {
        return { ok: true, latex: children.map((child) => child.type === 'symbol' ? child.value : '').join('') };
      }
      const inNumberedCell = owner?.type === 'multiline' && isNumberingEnv(owner.env);
      const slice: FormulaRow = {
        ...range.row,
        children: inNumberedCell ? children.filter((child) => !isNumberingControl(child)) : children,
      };
      if (mode === 'text') {
        return { ok: true, latex: serializeTextRow(slice, true) };
      }
      if (range.followingCells && slice.children.length === 0) {
        return { ok: false, reason: 'empty' };
      }
      // 片段里悬空的 `\middle` 补空定界符包裹，保证同编辑器（及外部）粘贴可解析。
      const root = hasOrphanMiddle(slice) ? wrapOrphanMiddleRow(slice) : slice;
      return saveDoc({ ...doc, root });
    },
    pasteLatex(source, focusFirstSlot = false) {
      const mode = textSelectionMode(doc, selection);
      if (mode === 'formulaTag') {
        if (!source) return { ok: true };
        let position = 0;
        for (const character of source) {
          if (!isFormulaTagCharacter(character)) {
            return {
              ok: false,
              diagnostics: [{
                type: 'invalid-character',
                position,
                message: 'cannot paste this content in a formula label',
              }],
            };
          }
          position += character.length;
        }
        applyCommand(insertTextAtSelection(doc, selection, source), selection.anchor ? 'structure' : 'insert');
        return { ok: true };
      }
      if (mode === 'operatorName') {
        const invalid = Array.from(source).findIndex((character) => !isOperatorNameCharacter(character));
        if (invalid !== -1) {
          return {
            ok: false,
            diagnostics: [{
              type: 'invalid-character',
              position: invalid,
              message: 'an operator name only accepts ASCII letters',
            }],
          };
        }
        applyCommand(insertTextAtSelection(doc, selection, source), 'structure');
        return { ok: true };
      }
      if (!source.trim()) {
        return { ok: true };
      }
      if (mode === 'text' || mode === 'colorBox') {
        const parsed = parseTextFragment(source, mode === 'colorBox', isActuarialTextSelection(doc, selection),
          textBoxSelectionScope(doc, selection));
        if (!parsed.ok) return parsed;
        const nodes = parsed.row.children;
        if (nodes.length === 0) return { ok: true };
        const structural = nodes.some((node) => node.type !== 'symbol' && node.type !== 'spacing');
        applyCommand(replaceSelection(doc, selection, nodes), selection.anchor || structural ? 'structure' : 'insert');
        return { ok: true };
      }
      const parsed = parseLatex(source);
      if (!parsed.ok) {
        return parsed;
      }
      const nodes = parsed.doc.root.children;
      if (nodes.length === 0) return { ok: true };
      const result = pasteMathAtSelection(doc, selection, nodes);
      if (!result) {
        return { ok: false, diagnostics: [{
          type: 'duplicate-script', position: source.search(/\S/), message: 'the base already has a superscript',
        }] };
      }
      const slot = focusFirstSlot ? getChildRows(nodes[0])[0]?.row : undefined;
      const inserted = slot && result.changed && findRowEntry(result.doc.root, slot.id)
        ? { ...result, selection: { rowId: slot.id, offset: slot.children.length } }
        : result;
      return applyCommand(inserted, 'structure')
        ? { ok: true }
        : { ok: false, diagnostics: [{
          type: 'invalid-character', position: 0, message: 'this structure cannot be pasted here',
        }] };
    },
    undo() {
      const entry = history.popUndo();
      if (!entry) {
        return false;
      }
      doc = entry.before.doc;
      selection = entry.before.selection;
      mergeBreaker = true;
      notify();
      return true;
    },
    redo() {
      const entry = history.popRedo();
      if (!entry) {
        return false;
      }
      doc = entry.after.doc;
      selection = entry.after.selection;
      mergeBreaker = true;
      notify();
      return true;
    },
    canUndo() {
      return history.canUndo();
    },
    canRedo() {
      return history.canRedo();
    },
    save() {
      return saveDoc(doc);
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };

  return session;
}

/**
 * 剪贴板修复：复制片段若含「失去所属 `\left`」的 `\middle`（例如在
 * `\left(a\middle|b\right)` 内选 `a\middle|b`，或在 `\frac{a\middle|b}{c}` 的分子里选中），
 * 直接序列化会得到裸 `\middle`，再粘贴会被 `parseLatex` 的顶层规则拒绝（诊断
 * `\middle without preceding \left`）。仅此情形用空定界符 `\left. … \right.` 包住片段。
 *
 * 归属口径与解析一致：词法上最近的 `\left` 即归属，`\frac`/矩阵/花括号组不切断归属
 * （与布局的透传边界是两回事），因此只在片段自带的**伸缩定界符**处停止下钻。
 * 片段自身含完整定界符组、或不含 `\middle` 时输出保持现行行为。
 */
function hasOrphanMiddle(row: FormulaRow): boolean {
  for (const node of row.children) {
    if (node.type === 'middle') {
      return true;
    }
    if (node.type === 'delimiters' && node.stretchy) {
      continue;
    }
    if (getChildRows(node).some((child) => hasOrphanMiddle(child.row))) {
      return true;
    }
  }
  return false;
}

/** 用 `\left. … \right.`（空定界符，与 `\middle.` 同表项）包住片段行。 */
function wrapOrphanMiddleRow(row: FormulaRow): FormulaRow {
  return {
    ...row,
    children: [{
      type: 'delimiters',
      id: createNodeId('delimiters'),
      open: '.',
      close: '.',
      stretchy: true,
      body: { ...row, id: createNodeId('row'), children: row.children },
    }],
  };
}

function saveDoc(doc: FormulaDoc): FormulaSaveResult {
  if (doc.root.children.length === 0) {
    return { ok: false, reason: 'empty' };
  }
  const firstEmptyRequired = collectRequiredEmptyRows(doc)[0];
  if (firstEmptyRequired) {
    return { ok: false, reason: 'incomplete', target: { rowId: firstEmptyRequired.id, offset: 0 } };
  }
  return { ok: true, latex: serializeFormulaDoc(doc) };
}
