import type { FormulaHistoryEntry, FormulaHistoryReason, FormulaHistorySnapshot } from './types';

export const MERGE_INTERVAL_MS = 800;
export const MAX_HISTORY_DEPTH = 100;

export interface FormulaHistoryPushOptions {
  before: FormulaHistorySnapshot;
  after: FormulaHistorySnapshot;
  reason: FormulaHistoryReason;
  mergeable: boolean;
}

export class FormulaHistory {
  private readonly undoStack: FormulaHistoryEntry[] = [];
  private readonly redoStack: FormulaHistoryEntry[] = [];

  constructor(private readonly now: () => number) {}

  push(options: FormulaHistoryPushOptions): void {
    const last = this.undoStack[this.undoStack.length - 1];
    const mergeIntervalStart = this.now();
    if (
      options.mergeable
      && options.reason === 'insert'
      && last
      && last.reason === 'insert'
      && last.after.selection.rowId === options.before.selection.rowId
      && last.after.selection.offset === options.before.selection.offset
      && mergeIntervalStart - last.timestamp < MERGE_INTERVAL_MS
    ) {
      last.after = options.after;
      last.timestamp = mergeIntervalStart;
    } else {
      this.undoStack.push({ ...options, timestamp: mergeIntervalStart });
      if (this.undoStack.length > MAX_HISTORY_DEPTH) {
        this.undoStack.shift();
      }
    }
    this.redoStack.length = 0;
  }

  popUndo(): FormulaHistoryEntry | null {
    const entry = this.undoStack.pop();
    if (!entry) {
      return null;
    }
    this.redoStack.push(entry);
    return entry;
  }

  popRedo(): FormulaHistoryEntry | null {
    const entry = this.redoStack.pop();
    if (!entry) {
      return null;
    }
    this.undoStack.push(entry);
    return entry;
  }

  canUndo(): boolean {
    return this.undoStack.length > 0;
  }

  canRedo(): boolean {
    return this.redoStack.length > 0;
  }

  clear(): void {
    this.undoStack.length = 0;
    this.redoStack.length = 0;
  }
}
