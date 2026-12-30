import type {
  ToolbarUsage, ToolbarUsageEntry, ToolbarUsageSnapshot, ToolbarUsageStorage,
} from './types';

interface UsageCounter {
  bind(keys: ReadonlySet<string>): void;
  subscribe(listener: () => void): () => void;
  entries(): readonly ToolbarUsageEntry[];
  generation(): number;
  record(id: string, generation: number): void;
}

const counters = new WeakMap<ToolbarUsage, UsageCounter>();
const maxValue = Number.MAX_SAFE_INTEGER;
const addCount = (left: number, right: number) => Math.min(maxValue, left + right);

export function getUsageCounter(usage: ToolbarUsage): UsageCounter {
  const counter = counters.get(usage);
  if (!counter) throw new TypeError('toolbar usage must be created with createToolbarUsage.');
  return counter;
}

export function createToolbarUsage(options: { storage?: ToolbarUsageStorage } = {}): ToolbarUsage {
  let storage = options.storage;
  if (storage !== undefined && (!storage || typeof storage.load !== 'function' || typeof storage.save !== 'function')) {
    throw new TypeError('toolbar usage storage requires load and save functions.');
  }
  let keys: ReadonlySet<string> | undefined;
  let history = new Map<string, ToolbarUsageEntry>();
  let lastUsed = 0;
  let generation = 0;
  let loading = false;
  let writing = false;
  let disposed = false;
  let pending: ToolbarUsageSnapshot | undefined;
  const listeners = new Set<() => void>();

  function publish(): void {
    for (const listener of [...listeners]) {
      try {
        listener();
      } catch {
        // Persistence and other views continue if a subscriber fails.
      }
    }
  }

  function normalizeOrder(): void {
    if (lastUsed < maxValue) return;
    lastUsed = 0;
    const positions = new Map<number, number>();
    for (const value of [...history.values()].map((entry) => entry.lastUsed).sort((a, b) => a - b)) {
      if (!positions.has(value)) positions.set(value, ++lastUsed);
    }
    history = new Map([...history.entries()].map(([id, entry]) =>
      [id, { ...entry, lastUsed: positions.get(entry.lastUsed)! }],
    ));
  }

  function merge(record: ToolbarUsageEntry): void {
    normalizeOrder();
    history.set(record.id, {
      id: record.id,
      count: addCount(history.get(record.id)?.count ?? 0, record.count),
      lastUsed: ++lastUsed,
    });
  }

  function disableStorage(): void {
    storage = undefined;
    pending = undefined;
  }

  async function flush(): Promise<void> {
    if (!storage || loading || writing) return;
    writing = true;
    try {
      while (pending) {
        const snapshot = pending;
        pending = undefined;
        await storage.save(snapshot);
      }
    } catch {
      disableStorage();
    } finally {
      writing = false;
    }
  }

  function queueSave(): void {
    if (!storage || loading) return;
    pending = Object.freeze({
      version: 1,
      entries: Object.freeze([...history.values()].map((entry) => Object.freeze({ ...entry }))),
    });
    void flush();
  }

  async function load(token: number): Promise<void> {
    try {
      const result = await storage!.load();
      if (disposed || generation !== token) return;
      const local = [...history.values()].sort((a, b) => a.lastUsed - b.lastUsed);
      history = readSnapshot(result, keys!);
      lastUsed = 0;
      for (const entry of history.values()) lastUsed = Math.max(lastUsed, entry.lastUsed);
      for (const entry of local) merge(entry);
      loading = false;
      if (local.length) queueSave();
      publish();
    } catch {
      if (disposed || generation !== token) return;
      loading = false;
      disableStorage();
      publish();
    }
  }

  const usage: ToolbarUsage = Object.freeze({
    reset() {
      if (disposed || !keys) return;
      generation++;
      history.clear();
      lastUsed = 0;
      loading = false;
      queueSave();
      publish();
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      generation++;
      listeners.clear();
      history.clear();
    },
  });
  counters.set(usage, {
    bind(ids) {
      if (disposed) return;
      if (keys) {
        if (keys.size !== ids.size || [...ids].some((id) => !keys!.has(id))) {
          throw new TypeError('shared toolbar usage requires the same action registry for every binding.');
        }
        return;
      }
      keys = new Set(ids);
      if (storage) {
        loading = true;
        void load(generation);
      }
    },
    subscribe(listener) {
      if (!disposed) listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    entries: () => [...history.values()],
    generation: () => generation,
    record(id, token) {
      if (disposed || token !== generation || !keys?.has(id)) return;
      merge({ id, count: 1, lastUsed: 0 });
      queueSave();
      publish();
    },
  });
  return usage;
}

function readSnapshot(value: unknown, keys: ReadonlySet<string>): Map<string, ToolbarUsageEntry> {
  if (!value || typeof value !== 'object' || !('version' in value) || value.version !== 1
    || !('entries' in value) || !Array.isArray(value.entries)) {
    throw new TypeError('unsupported toolbar usage snapshot.');
  }
  const entries = new Map<string, ToolbarUsageEntry>();
  for (const entry of value.entries) {
    if (!entry || typeof entry.id !== 'string' || !keys.has(entry.id)
      || !Number.isSafeInteger(entry.count) || entry.count <= 0
      || !Number.isSafeInteger(entry.lastUsed) || entry.lastUsed < 0) continue;
    const previous = entries.get(entry.id);
    if (!previous || entry.lastUsed > previous.lastUsed
      || (entry.lastUsed === previous.lastUsed && entry.count > previous.count)) {
      entries.set(entry.id, { id: entry.id, count: entry.count, lastUsed: entry.lastUsed });
    }
  }
  return entries;
}

export function createLocalStorageUsageStorage(
  scope: string,
  getStorage: () => Pick<Storage, 'getItem' | 'setItem'> = () => globalThis.localStorage,
): ToolbarUsageStorage {
  if (typeof scope !== 'string' || scope.trim() === '') throw new TypeError('toolbar storage requires a non-empty scope.');
  if (typeof getStorage !== 'function') throw new TypeError('toolbar storage getter must be a function.');
  const key = 'formulax:toolbar:usage:v1:' + scope;
  return {
    load() {
      const value = getStorage().getItem(key);
      return value === null ? { version: 1, entries: [] } : JSON.parse(value);
    },
    save(snapshot) {
      getStorage().setItem(key, JSON.stringify(snapshot));
    },
  };
}
