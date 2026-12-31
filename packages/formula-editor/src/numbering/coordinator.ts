
import type {
  FormulaNumberContext, FormulaNumberingEntry, FormulaNumberingInput, FormulaNumberingOptions, FormulaNumberingSnapshot,
} from './core';
import { computeWithNumberingSources, formatNumber, reportNumberingError } from './calculate';
import { readNumberingSource, type NumberingSourceResult } from './parse-source';

export interface FormulaNumberingItem extends FormulaNumberingInput {
  readonly element?: HTMLElement;
}

export interface FormulaNumberingChange {
  readonly previous: FormulaNumberingSnapshot;
  readonly current: FormulaNumberingSnapshot;
  readonly changedIds: readonly string[];
}

export interface FormulaNumberingCoordinatorOptions extends FormulaNumberingOptions {
  readonly onMount?: (item: Readonly<FormulaNumberingItem>) => void;
  readonly onUnmount?: (item: Readonly<FormulaNumberingItem>) => void;
  readonly onNumberingChange?: (change: FormulaNumberingChange) => void;
}

export interface FormulaNumberingCoordinator {
  setOptions(options: FormulaNumberingOptions): void;
  setFormulas(items: readonly FormulaNumberingItem[]): void;
  getSnapshot(): FormulaNumberingSnapshot;
  getEntry(id: string): FormulaNumberingEntry | undefined;
  getElement(id: string): HTMLElement | undefined;
  subscribe(listener: (change: FormulaNumberingChange) => void): () => void;
  destroy(): void;
}

interface FormulaBinding {
  readonly item: FormulaNumberingItem;
  readonly connectedDocument: Document | undefined;
}

const emptySnapshot: FormulaNumberingSnapshot = Object.freeze({ entries: Object.freeze([]), nextNumber: 1 });
const disposals = new WeakMap<FormulaNumberingCoordinator, Set<() => void>>();

export function onCoordinatorDestroy(owner: FormulaNumberingCoordinator, dispose: () => void): () => void {
  const callbacks = disposals.get(owner);
  callbacks?.add(dispose);
  return () => callbacks?.delete(dispose);
}

function equivalent(a: FormulaNumberingEntry | undefined, b: FormulaNumberingEntry): boolean {
  return a !== undefined && a.display === b.display && a.numbered === b.numbered && a.consumed === b.consumed
    && a.labels.length === b.labels.length && a.labels.every((label, i) => {
      const other = b.labels[i];
      return label.kind === other.kind && label.rowIndex === other.rowIndex && label.number === other.number
        && label.text === other.text && (label.kind !== 'tag' || (other.kind === 'tag'
          && label.tagText === other.tagText && label.starred === other.starred));
    });
}

export function createNumberingCoordinator(initial: FormulaNumberingCoordinatorOptions = {}): FormulaNumberingCoordinator {
  const listeners = new Set<(change: FormulaNumberingChange) => void>();
  const cleanup = new Set<() => void>();
  let options: FormulaNumberingOptions = { ...initial };
  let formulas: readonly FormulaNumberingItem[] = [];
  let bindings = new Map<string, FormulaBinding>();
  let entries = new Map<string, FormulaNumberingEntry>();
  let snapshot = emptySnapshot;
  let cache = new Map<string, NumberingSourceResult>();
  let labelCache = new Map<string, string>();
  let pendingItems: readonly FormulaNumberingItem[] | undefined;
  let pendingOptions: FormulaNumberingOptions | undefined;
  let active = false;
  let destroyed = false;
  let destroyRequested = false;

  function notify<T>(callback: ((value: T) => void) | undefined, value: T, id?: string): void {
    try {
      callback?.(value);
    } catch {
      reportNumberingError(options.onError, { code: 'callback', id });
    }
  }

  function flush(): void {
    if (active || destroyed) return;
    active = true;
    try {
      while (!destroyed && (pendingItems || pendingOptions || destroyRequested)) {
        if (destroyRequested) {
          destroyed = true;
          const previous = bindings;
          bindings = new Map();
          entries.clear();
          cache.clear();
          labelCache.clear();
          formulas = [];
          pendingItems = undefined;
          pendingOptions = undefined;
          snapshot = emptySnapshot;
          listeners.clear();
          for (const { item } of previous.values()) notify(initial.onUnmount, item, item.id);
          for (const dispose of cleanup) dispose();
          cleanup.clear();
          break;
        }
        if (pendingOptions) {
          options = pendingOptions;
          pendingOptions = undefined;
          labelCache.clear();
        }
        formulas = pendingItems ?? formulas;
        pendingItems = undefined;
        const nextCache = new Map<string, NumberingSourceResult>();
        const nextLabels = new Map<string, string>();
        const computed = computeWithNumberingSources(formulas, options, (latex) => {
          const result = nextCache.get(latex) ?? cache.get(latex) ?? readNumberingSource(latex);
          nextCache.set(latex, result);
          return result;
        }, (number: number, context: FormulaNumberContext) => {
          const key = JSON.stringify([number, context.id, context.display, context.rowIndex, context.mode]);
          const label = nextLabels.get(key) ?? labelCache.get(key) ?? formatNumber(number, context, options);
          nextLabels.set(key, label);
          return label;
        });
        cache = nextCache;
        labelCache = nextLabels;
        const previous = snapshot;
        const previousBindings = bindings;
        const indexed = new Map(formulas.map((item) => [item.id, item]));
        const oldIndices = new Map(previous.entries.map((entry, index) => [entry.id, index]));
        const changedIds: string[] = [];
        bindings = new Map();
        const current = computed.entries.map((entry, index) => {
          const existing = entries.get(entry.id);
          const unchanged = equivalent(existing, entry);
          const item = indexed.get(entry.id)!;
          const previousBinding = previousBindings.get(entry.id);
          const connectedDocument = item.element?.isConnected ? item.element.ownerDocument : undefined;
          if (!unchanged || previousBinding?.item.element !== item.element
            || previousBinding?.connectedDocument !== connectedDocument || oldIndices.get(entry.id) !== index) {
            changedIds.push(entry.id);
          }
          bindings.set(entry.id, { item, connectedDocument });
          return unchanged ? existing! : entry;
        });
        for (const { id } of previous.entries) if (!bindings.has(id)) changedIds.push(id);
        entries = new Map(current.map((entry) => [entry.id, entry]));
        if (changedIds.length || previous.nextNumber !== computed.nextNumber) {
          snapshot = Object.freeze({ entries: Object.freeze(current), nextNumber: computed.nextNumber });
        }
        for (const { item } of previousBindings.values()) {
          const next = bindings.get(item.id);
          if (!next || next.item.element !== item.element) notify(initial.onUnmount, item, item.id);
        }
        for (const { item } of bindings.values()) {
          const previousBinding = previousBindings.get(item.id);
          if (!previousBinding || previousBinding.item.element !== item.element) notify(initial.onMount, item, item.id);
        }
        if (snapshot !== previous) {
          const change = Object.freeze({ previous, current: snapshot, changedIds: Object.freeze(changedIds) });
          notify(initial.onNumberingChange, change);
          for (const listener of [...listeners]) if (listeners.has(listener)) notify(listener, change);
        }
      }
    } finally {
      active = false;
    }
  }

  const coordinator: FormulaNumberingCoordinator = {
    setOptions(value) {
      if (destroyed || destroyRequested) return;
      pendingOptions = { ...value };
      flush();
    },
    setFormulas(value) {
      if (destroyed || destroyRequested) return;
      pendingItems = value.map((item) => Object.freeze({ ...item }));
      flush();
    },
    getSnapshot: () => snapshot,
    getEntry: (id) => entries.get(id),
    getElement: (id) => bindings.get(id)?.item.element,
    subscribe(listener) {
      if (!destroyed && !destroyRequested) listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    destroy() {
      if (destroyed || destroyRequested) return;
      destroyRequested = true;
      flush();
    },
  };
  disposals.set(coordinator, cleanup);
  return coordinator;
}
