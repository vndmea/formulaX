import type { FormulaEditorPluginContext } from '../browser';
import { withFreshNodeIds } from '../kernel/ids';
import { parseLatex } from '../kernel/latex/parse';
import type {
  ToolbarApiPresetStorageOptions, ToolbarFormulaPreset, ToolbarInvokeResult, ToolbarLocale,
  ToolbarPresetController, ToolbarPresetDraft, ToolbarPresetMutation, ToolbarPresetMutationResult,
  ToolbarPresetPersistenceState, ToolbarPresetSnapshot, ToolbarPresetStorage, ToolbarPresetViewSnapshot,
} from './types';

interface WriteChannel {
  revision: number;
  writing?: Promise<void>;
}

type StorageAccess = Pick<Storage, 'getItem' | 'setItem'>;

const storageKey = 'formulax.toolbar.presets.v1';
const channels = new WeakMap<ToolbarPresetStorage, WriteChannel>();
const localChannels = new WeakMap<StorageAccess, Map<string, WriteChannel>>();

function channelFor(storage: ToolbarPresetStorage): WriteChannel {
  let channel = channels.get(storage);
  if (!channel) {
    channel = { revision: 0 };
    channels.set(storage, channel);
  }
  return channel;
}

export function createLocalStoragePresetStorage(storage: StorageAccess, key = storageKey): ToolbarPresetStorage {
  const adapter: ToolbarPresetStorage = {
    load() {
      const value = storage.getItem(key);
      return value === null ? null : JSON.parse(value) as unknown;
    },
    save(snapshot) {
      storage.setItem(key, JSON.stringify(snapshot));
    },
  };
  let keys = localChannels.get(storage);
  if (!keys) {
    keys = new Map();
    localChannels.set(storage, keys);
  }
  let channel = keys.get(key);
  if (!channel) {
    channel = { revision: 0 };
    keys.set(key, channel);
  }
  channels.set(adapter, channel);
  return adapter;
}

export function createApiPresetStorage(options: ToolbarApiPresetStorageOptions): ToolbarPresetStorage {
  const { url, request } = options;
  return {
    async load(signal) {
      const response = await (request ?? globalThis.fetch)(url, { method: 'GET', signal });
      if (response.status === 204 || response.status === 404) return null;
      if (response.status !== 200) throw new Error('Unable to load formula presets.');
      return response.json() as Promise<unknown>;
    },
    async save(snapshot) {
      const response = await (request ?? globalThis.fetch)(url, {
        method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(snapshot),
      });
      if (!response.ok) throw new Error('Unable to save formula presets.');
    },
  };
}

const classic = [
  ['quadratic', 'Quadratic formula', '二次公式', 'x=\\frac {-b\\pm\\sqrt {b^2-4ac}}{2a}'],
  ['binomial', 'Binomial theorem', '二项式定理', '{\\left(x+a\\right)}^n=\\sum^n_{k=0}{\\binom{n}{k}x^ka^{n-k}}'],
  ['pythagorean', 'Pythagorean theorem', '勾股定理', 'a^2+b^2=c^2'],
] as const;
const emptyEntries: readonly ToolbarFormulaPreset[] = Object.freeze([]);

function defaultEntries(locale: ToolbarLocale): readonly ToolbarFormulaPreset[] {
  return Object.freeze(classic.map(([id, english, chinese, latex]) =>
    Object.freeze({ id, name: locale === 'zh_CN' ? chinese : english, latex })));
}

type InvalidDraft = Extract<ToolbarPresetMutationResult, { status: 'invalid' }>;

function validateDraft(draft: ToolbarPresetDraft): InvalidDraft | undefined {
  if (typeof draft.name !== 'string' || !draft.name.trim()) return { status: 'invalid', field: 'name' };
  if (typeof draft.latex !== 'string' || !draft.latex.trim()) return { status: 'invalid', field: 'latex' };
  try {
    const result = withFreshNodeIds(() => parseLatex(draft.latex));
    if (!result.ok) return { status: 'invalid', field: 'latex', diagnostics: result.diagnostics };
  } catch {
    return { status: 'invalid', field: 'latex' };
  }
}

function entry(id: string, { name, latex }: ToolbarPresetDraft): ToolbarFormulaPreset {
  return Object.freeze({ id, name: name.trim(), latex });
}

function readEntries(value: unknown, locale: ToolbarLocale): readonly ToolbarFormulaPreset[] {
  if (value === null || value === undefined) return defaultEntries(locale);
  if (typeof value !== 'object' || !('version' in value) || value.version !== 1
    || !('entries' in value) || !Array.isArray(value.entries)) {
    throw new TypeError('Unsupported formula preset snapshot.');
  }

  const ids = new Set<string>();
  const records: unknown[] = value.entries;
  return Object.freeze(Array.from(records, (record) => {
    if (!record || typeof record !== 'object' || !('id' in record) || typeof record.id !== 'string'
      || !record.id.trim() || ids.has(record.id) || !('name' in record) || typeof record.name !== 'string'
      || !('latex' in record) || typeof record.latex !== 'string') {
      throw new TypeError('Invalid formula preset entry.');
    }
    const draft = { name: record.name, latex: record.latex };
    if (validateDraft(draft)) throw new TypeError('Invalid formula preset name or LaTeX.');
    ids.add(record.id);
    return entry(record.id, draft);
  }));
}

let nextId = 0;

export function createPresetController(
  context: FormulaEditorPluginContext,
  signal: AbortSignal,
  locale: ToolbarLocale,
  storage?: ToolbarPresetStorage,
): ToolbarPresetController {
  let adapter = storage;
  let entries = emptyEntries;
  let loadedRevision: number | undefined;
  let persistence: ToolbarPresetPersistenceState = { phase: 'loading' };
  let loading: Promise<void> | undefined;
  let saving: Promise<ToolbarPresetMutationResult> | undefined;
  let proposedAddition: ToolbarFormulaPreset | undefined;
  let previous: ToolbarPresetViewSnapshot | undefined;
  const listeners = new Set<(snapshot: ToolbarPresetViewSnapshot) => void>();

  function getSnapshot(): ToolbarPresetViewSnapshot {
    const canInsert = !signal.aborted && !context.getState().composing;
    const canCapture = canInsert && Boolean(context.editor);
    if (previous && previous.entries === entries && previous.persistence === persistence
      && previous.canInsert === canInsert && previous.canCapture === canCapture) return previous;
    return previous = Object.freeze({ entries, persistence, canInsert, canCapture });
  }

  function publish(): void {
    if (signal.aborted) return;
    const before = previous;
    const snapshot = getSnapshot();
    if (before === snapshot) return;
    for (const listener of [...listeners]) {
      if (signal.aborted || previous !== snapshot) break;
      if (!listeners.has(listener)) continue;
      try {
        listener(snapshot);
      } catch {
        // One listener cannot interrupt the editor or other views.
      }
    }
  }

  function phase(next: ToolbarPresetPersistenceState): void {
    persistence = Object.freeze(next);
    publish();
  }

  persistence = Object.freeze(persistence);
  const unsubscribe = signal.aborted ? undefined : context.subscribe(publish);
  signal.addEventListener('abort', () => {
    unsubscribe?.();
    listeners.clear();
  }, { once: true });

  function getAdapter(): ToolbarPresetStorage {
    if (adapter) return adapter;
    const storage = context.container.ownerDocument.defaultView?.localStorage;
    if (!storage) throw new Error('Local formula preset storage is unavailable.');
    return adapter = createLocalStoragePresetStorage(storage);
  }

  async function read(): Promise<void> {
    if (signal.aborted) return;
    try {
      const source = getAdapter();
      const channel = channelFor(source);
      // A write that begins during the GET invalidates that GET even if it
      // finishes last. Repeat from the confirmed channel revision.
      while (!signal.aborted) {
        if (channel.writing) {
          await channel.writing;
          continue;
        }
        const revision = channel.revision;
        let value: unknown;
        try {
          value = await source.load(signal);
        } catch (error) {
          if (signal.aborted) return;
          if (revision !== channel.revision || channel.writing) continue;
          throw error;
        }
        if (signal.aborted) return;
        if (revision !== channel.revision || channel.writing) continue;
        entries = readEntries(value, locale);
        loadedRevision = revision;
        phase({ phase: 'ready' });
        return;
      }
    } catch {
      if (signal.aborted) return;
      if (loadedRevision === undefined) entries = defaultEntries(locale);
      phase({ phase: 'error', operation: 'load' });
    }
  }

  function load(): Promise<void> {
    if (signal.aborted) return Promise.resolve();
    if (saving) return saving.then(() => load());
    if (loading) return loading;
    let stopWaiting!: () => void;
    const stopped = new Promise<void>((resolve) => { stopWaiting = resolve; });
    signal.addEventListener('abort', stopWaiting, { once: true });
    loading = Promise.race([Promise.resolve().then(read), stopped]).finally(() => {
      signal.removeEventListener('abort', stopWaiting);
      loading = undefined;
    });
    if (persistence.phase !== 'loading') phase({ phase: 'loading' });
    return loading;
  }

  function captureCurrent(): string | null {
    if (!getSnapshot().canCapture) return null;
    try {
      const source = context.editor?.getLatex();
      return source?.trim() ? source : null;
    } catch {
      return null;
    }
  }

  async function insert(id: string): Promise<ToolbarInvokeResult> {
    if (!getSnapshot().canInsert) return { status: 'unavailable' };
    const chosen = entries.find((preset) => preset.id === id);
    if (!chosen) return { status: 'unavailable' };
    try {
      const result = context.commands.insertLatex(chosen.latex);
      if (signal.aborted) return { status: 'unavailable' };
      if (result.ok) return { status: result.changed ? 'applied' : 'noop' };
      if (result.reason === 'invalid') return { status: 'rejected', diagnostics: result.diagnostics };
      return { status: 'unavailable' };
    } catch {
      return { status: 'failed' };
    }
  }

  function nextEntries(mutation: ToolbarPresetMutation): readonly ToolbarFormulaPreset[] | ToolbarPresetMutationResult {
    if (mutation.type === 'restore-defaults') return defaultEntries(locale);
    if (mutation.type === 'delete') {
      if (!entries.some(({ id }) => id === mutation.id)) return { status: 'conflict' };
      return Object.freeze(entries.filter(({ id }) => id !== mutation.id));
    }

    const invalid = validateDraft(mutation.draft);
    if (invalid) return invalid;
    if (mutation.type === 'edit') {
      if (!entries.some(({ id }) => id === mutation.id)) return { status: 'conflict' };
      const replacement = entry(mutation.id, mutation.draft);
      return Object.freeze(entries.map((preset) => preset.id === mutation.id ? replacement : preset));
    }

    const { name, latex } = mutation.draft;
    if (!proposedAddition || proposedAddition.name !== name.trim() || proposedAddition.latex !== latex
      || entries.some(({ id }) => id === proposedAddition?.id)) {
      let id: string;
      do {
        id = 'preset-' + (++nextId).toString(36);
      } while (entries.some((preset) => preset.id === id));
      proposedAddition = entry(id, mutation.draft);
    }
    return Object.freeze([...entries, proposedAddition]);
  }

  async function mutate(mutation: ToolbarPresetMutation): Promise<ToolbarPresetMutationResult> {
    if (signal.aborted || !adapter || loadedRevision === undefined || saving || persistence.phase === 'loading'
      || (persistence.phase === 'error' && persistence.operation === 'load')) return { status: 'unavailable' };
    const source = adapter;
    const channel = channelFor(source);
    if (channel.writing) return { status: 'unavailable' };
    if (loadedRevision !== channel.revision) return { status: 'conflict' };
    const next = nextEntries(mutation);
    if ('status' in next) return next;

    const snapshot: ToolbarPresetSnapshot = Object.freeze({ version: 1, entries: next });
    const write = Promise.resolve().then(() => source.save(snapshot)).then(() => true, () => false);
    const result = write.then((ok): ToolbarPresetMutationResult => {
      saving = undefined;
      channel.writing = undefined;
      if (ok) {
        loadedRevision = ++channel.revision;
        entries = next;
        if (mutation.type === 'add') proposedAddition = undefined;
        phase({ phase: 'ready' });
        return { status: 'saved' };
      }
      phase({ phase: 'error', operation: 'save' });
      return { status: 'failed' };
    });
    saving = result;
    channel.writing = result.then(() => undefined);
    phase({ phase: 'saving' });
    return result;
  }

  return Object.freeze<ToolbarPresetController>({
    getSnapshot,
    subscribe(listener) {
      if (!signal.aborted) listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    load,
    captureCurrent,
    insert,
    mutate,
  });
}
