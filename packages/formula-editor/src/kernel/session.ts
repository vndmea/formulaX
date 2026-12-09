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
  replaceSelection,
} from './commands';
import { FormulaHistory } from './history';
import { parseLatex } from './latex/parse';
import { serializeFormulaDoc } from './latex/serialize';
import { createSymbol } from './nodes';
import {
  clampSelection,
  collectRequiredEmptyRows,
  findRowEntry,
  getInitialSelection,
  getSelectionRange,
  samePoint,
  sameSelection,
} from './selection';
import { foldTextWhitespace, isTextCharacter } from './text';
import type {
  FormulaCaretSelection,
  FormulaCommandResult,
  FormulaDoc,
  FormulaHistoryReason,
  FormulaLoadResult,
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
  pasteLatex(source: string): FormulaLoadResult;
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
      moveCaret({ rowId: range.row.id, offset: direction === 'left' ? range.start : range.end }, false);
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
      return applyCommand(insertStructureAtSelection(doc, selection, structure), 'structure');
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
      const fragment = { ...doc, root: { ...range.row, children: range.row.children.slice(range.start, range.end) } };
      return saveDoc(fragment);
    },
    pasteLatex(source) {
      if (!source.trim()) {
        return { ok: true };
      }
      // 文本模式上下文（与 insertTextAtSelection 同法）：光标在 text 节点的 content
      // 槽内时，粘贴内容按文本字面集校验并折叠空白，而非走数学模式 parse——否则 \frac、
      // `+` 等越集内容会落进 text 子行破坏保存往返，顶层空格也会被数学解析器当分隔丢弃
      // （F1 判修：pasteLatex 是唯一未做文本模式上下文检查的内容进入路径）。
      const caret = clampSelection(doc, selection);
      const entry = findRowEntry(doc.root, caret.rowId);
      if (entry !== undefined && entry.parent?.node.type === 'text' && entry.role === 'content') {
        const folded = foldTextWhitespace(source);
        const characters = Array.from(folded);
        const invalidIndex = characters.findIndex((character) => !isTextCharacter(character));
        if (invalidIndex >= 0) {
          return {
            ok: false,
            diagnostics: [{
              type: 'invalid-character',
              position: invalidIndex,
              message: 'cannot paste this content in text mode',
            }],
          };
        }
        applyCommand(
          replaceSelection(doc, selection, characters.map(createSymbol)),
          selection.anchor ? 'structure' : 'insert',
        );
        return { ok: true };
      }
      const parsed = parseLatex(source);
      if (!parsed.ok) {
        return parsed;
      }
      applyCommand(replaceSelection(doc, selection, parsed.doc.root.children), 'structure');
      return { ok: true };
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
