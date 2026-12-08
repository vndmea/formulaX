import {
  createEmptyDoc,
  deleteBackwardAtSelection,
  insertFractionAtSelection,
  insertTextAtSelection,
  moveCaretDown as moveCaretDownCommand,
  moveCaretLeft as moveCaretLeftCommand,
  moveCaretRight as moveCaretRightCommand,
  moveCaretUp as moveCaretUpCommand,
  moveNextPlaceholderTarget,
  movePreviousPlaceholderTarget,
} from './commands';
import { FormulaHistory } from './history';
import { parseLatex } from './latex/parse';
import { serializeFormulaDoc } from './latex/serialize';
import {
  clampSelection,
  collectRequiredEmptyRows,
  getInitialSelection,
} from './selection';
import type {
  FormulaCaretSelection,
  FormulaCommandResult,
  FormulaDoc,
  FormulaHistoryReason,
  FormulaLoadResult,
  FormulaSaveResult,
} from './types';

export interface KernelSessionOptions {
  now?: () => number;
}

export interface KernelSession {
  getDoc(): FormulaDoc;
  getSelection(): FormulaCaretSelection;
  loadLatex(source: string): FormulaLoadResult;
  insertText(text: string): boolean;
  insertFraction(): boolean;
  deleteBackward(): boolean;
  moveCaretLeft(): void;
  moveCaretRight(): void;
  moveCaretUp(): void;
  moveCaretDown(): void;
  moveNextPlaceholder(): boolean;
  movePreviousPlaceholder(): boolean;
  setCaret(rowId: string, offset: number): void;
  undo(): boolean;
  redo(): boolean;
  canUndo(): boolean;
  canRedo(): boolean;
  save(): FormulaSaveResult;
  subscribe(listener: () => void): () => void;
}

export function createKernelSession(options: KernelSessionOptions = {}): KernelSession {
  const now = options.now ?? (() => Date.now());
  let doc = createEmptyDoc();
  let selection = getInitialSelection(doc);
  const history = new FormulaHistory(now);
  let mergeBreaker = false;
  const listeners = new Set<() => void>();

  const notify = (): void => {
    for (const listener of listeners) {
      listener();
    }
  };

  const applyCommand = (
    result: FormulaCommandResult,
    reason: FormulaHistoryReason,
    mergeable: boolean,
  ): boolean => {
    if (result.changed) {
      history.push({
        before: { doc, selection },
        after: { doc: result.doc, selection: result.selection },
        reason,
        mergeable: mergeable && !mergeBreaker,
      });
      if (reason === 'insert') {
        mergeBreaker = false;
      }
    }
    const selectionChanged =
      result.selection.rowId !== selection.rowId || result.selection.offset !== selection.offset;
    const docChanged = result.doc !== doc;
    doc = result.doc;
    selection = result.selection;
    if (docChanged || selectionChanged) {
      notify();
    }
    return result.changed;
  };

  const moveSelection = (next: FormulaCaretSelection): void => {
    mergeBreaker = true;
    if (next.rowId === selection.rowId && next.offset === selection.offset) {
      return;
    }
    selection = next;
    notify();
  };

  const session: KernelSession = {
    getDoc(): FormulaDoc {
      return doc;
    },
    getSelection(): FormulaCaretSelection {
      return { ...selection };
    },
    loadLatex(source: string): FormulaLoadResult {
      const parsed = parseLatex(source);
      if (!parsed.ok) {
        return { ok: false, diagnostics: parsed.diagnostics };
      }
      doc = parsed.doc;
      selection = getInitialSelection(doc);
      history.clear();
      mergeBreaker = false;
      notify();
      return { ok: true };
    },
    insertText(text: string): boolean {
      return applyCommand(insertTextAtSelection(doc, selection, text), 'insert', true);
    },
    insertFraction(): boolean {
      return applyCommand(insertFractionAtSelection(doc, selection), 'structure', false);
    },
    deleteBackward(): boolean {
      return applyCommand(deleteBackwardAtSelection(doc, selection), 'delete', false);
    },
    moveCaretLeft(): void {
      moveSelection(moveCaretLeftCommand(doc, selection));
    },
    moveCaretRight(): void {
      moveSelection(moveCaretRightCommand(doc, selection));
    },
    moveCaretUp(): void {
      moveSelection(moveCaretUpCommand(doc, selection));
    },
    moveCaretDown(): void {
      moveSelection(moveCaretDownCommand(doc, selection));
    },
    moveNextPlaceholder(): boolean {
      const target = moveNextPlaceholderTarget(doc, selection);
      if (!target) {
        return false;
      }
      moveSelection(target);
      return true;
    },
    movePreviousPlaceholder(): boolean {
      const target = movePreviousPlaceholderTarget(doc, selection);
      if (!target) {
        return false;
      }
      moveSelection(target);
      return true;
    },
    setCaret(rowId: string, offset: number): void {
      const next = clampSelection(doc, { rowId, offset });
      mergeBreaker = true;
      if (next.rowId === selection.rowId && next.offset === selection.offset) {
        return;
      }
      selection = next;
      notify();
    },
    undo(): boolean {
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
    redo(): boolean {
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
    canUndo(): boolean {
      return history.canUndo();
    },
    canRedo(): boolean {
      return history.canRedo();
    },
    save(): FormulaSaveResult {
      if (doc.root.children.length === 0) {
        return { ok: false, reason: 'empty' };
      }
      const firstEmptyRequired = collectRequiredEmptyRows(doc)[0];
      if (firstEmptyRequired) {
        return { ok: false, reason: 'incomplete', target: { rowId: firstEmptyRequired.id, offset: 0 } };
      }
      return { ok: true, latex: serializeFormulaDoc(doc) };
    },
    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };

  return session;
}
