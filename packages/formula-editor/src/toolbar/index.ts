import type { FormulaEditorMountedCommands, FormulaEditorMountPlugin, FormulaEditorPluginContext } from '../browser';
import { resolveToolbar } from './layout';
import type { ResolvedToolbar } from './layout';
import { createPresetController } from './presets';
import { createDefaultToolbarRenderer } from './renderer';
import type {
  ToolbarFormulaPresetOptions, ToolbarGroup, ToolbarInvokeResult, ToolbarOptions, ToolbarRenderer, ToolbarUsage,
  ToolbarViewGroup, ToolbarViewItem, ToolbarViewPalette, ToolbarViewSnapshot,
} from './types';
import { createToolbarUsage, getUsageCounter } from './usage';

export type * from './types';
export { createApiPresetStorage, createLocalStoragePresetStorage } from './presets';
export { createLocalStorageUsageStorage, createToolbarUsage } from './usage';

export function createFormulaToolbar(
  options: ToolbarOptions = {},
  lifetime: { usage?: ToolbarUsage } = {},
): FormulaEditorMountPlugin {
  const resolved = resolveToolbar(options);
  if (lifetime.usage !== undefined && options.frequent?.storage !== undefined) {
    throw new TypeError('toolbar.frequent.storage cannot be used with a shared usage object.');
  }
  const automatic = options.layout === undefined && options.render === undefined;
  const presetOptions = options.presets === false ? undefined : options.presets ?? (automatic ? {} : undefined);
  if (presetOptions !== undefined && (typeof presetOptions !== 'object' || presetOptions === null ||
    Array.isArray(presetOptions))) {
    throw new TypeError('toolbar.presets: expected false or an object.');
  }
  const storage = presetOptions?.storage;
  if (storage !== undefined && (!storage || typeof storage.load !== 'function' || typeof storage.save !== 'function')) {
    throw new TypeError('toolbar.presets.storage: expected load and save functions.');
  }
  return {
    id: 'formula-toolbar',
    slot: options.slot,
    mount: (context) => mountToolbar(
      context, resolved,
      options.render ?? createDefaultToolbarRenderer(resolved.locale, automatic, context.editor),
      presetOptions, lifetime.usage,
    ),
  };
}

function mountToolbar(
  context: FormulaEditorPluginContext,
  configuration: ResolvedToolbar,
  render: ToolbarRenderer,
  presetOptions?: ToolbarFormulaPresetOptions,
  sharedUsage?: ToolbarUsage,
): () => void {
  const { items, sections, staticIds, frequent } = configuration;
  const usage = frequent ? sharedUsage ?? createToolbarUsage({ storage: frequent.storage }) : undefined;
  const counter = usage ? getUsageCounter(usage) : undefined;
  const document = context.container.ownerDocument;
  const controller = new (document.defaultView?.AbortController ?? globalThis.AbortController)();
  const { signal } = controller;
  const presets = presetOptions
    ? createPresetController(context, signal, configuration.locale, presetOptions.storage)
    : undefined;
  const busy = new Set<string>();
  const listeners = new Set<(snapshot: ToolbarViewSnapshot) => void>();
  let visible = new Set(staticIds);
  let snapshot: ToolbarViewSnapshot;
  let signature: string | undefined;
  let removeRenderer: (() => void) | undefined;
  let disposed = false;

  const commands: FormulaEditorMountedCommands = {
    insertStructure: (structure) => !signal.aborted && context.commands.insertStructure(structure),
    insertLatex: (source) => signal.aborted
      ? { ok: false, reason: 'disposed' }
      : context.commands.insertLatex(source),
    undo: () => !signal.aborted && context.commands.undo(),
    redo: () => !signal.aborted && context.commands.redo(),
    focus: () => { if (!signal.aborted) context.commands.focus(); },
    getSelectedMathLatex: () => signal.aborted ? null : context.commands.getSelectedMathLatex(),
  };
  Object.freeze(commands);

  function ranked(): string[] {
    if (!frequent || !counter) return [];
    const sorted = counter.entries()
      .filter(({ id }) => frequent.candidates.has(id))
      .sort((a, b) => b.count - a.count || b.lastUsed - a.lastUsed || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
    return [...new Set([...sorted.map(({ id }) => id), ...frequent.seed])].slice(0, frequent.limit);
  }

  function enabled(id: string, state = context.getState()): boolean {
    if (state.composing || busy.has(id)) return false;
    try {
      return items.get(id)?.enabled?.(state) ?? true;
    } catch {
      return false;
    }
  }

  function update(): void {
    if (signal.aborted) return;
    const order = ranked();
    visible = new Set([...staticIds, ...order]);
    const viewItems = new Map<string, ToolbarViewItem>();
    const state = context.getState();
    for (const id of visible) {
      const item = items.get(id)!;
      viewItems.set(id, Object.freeze({
        id, kind: item.kind, label: item.label, icon: item.icon, tooltip: item.tooltip,
        disabled: !enabled(id, state), busy: busy.has(id),
      }));
    }
    const nextSignature = JSON.stringify([
      order, [...viewItems.values()].map(({ disabled, busy: pending }) => [disabled, pending]),
    ]);
    if (nextSignature === signature) return;
    signature = nextSignature;

    function viewGroup(group: ToolbarGroup): ToolbarViewGroup {
      return Object.freeze({
        ...group,
        children: Object.freeze(group.children.map(({ id }) => viewItems.get(id)!)),
      });
    }

    snapshot = Object.freeze({
      symbolPicker: configuration.symbolPicker,
      sections: Object.freeze(sections.map((section) => {
        if (section.id === 'frequent') {
          return Object.freeze({ ...section, children: Object.freeze(order.map((id) => viewItems.get(id)!)) });
        }
        const children = section.children.map((node): ToolbarViewItem | ToolbarViewGroup | ToolbarViewPalette => {
          if (node.type === 'item') return viewItems.get(node.id)!;
          if (node.type === 'group') return viewGroup(node);
          return Object.freeze({
            ...node,
            children: Object.freeze(
              node.children.map((child) => child.type === 'item' ? viewItems.get(child.id)! : viewGroup(child)),
            ),
          });
        });
        return Object.freeze({ ...section, children: Object.freeze(children) });
      })),
    });
    const updated = snapshot;
    for (const listener of [...listeners]) {
      if (!listeners.has(listener)) continue;
      try {
        listener(updated);
      } catch {
        // Rendering failures cannot interrupt the editor or other views.
      }
    }
  }

  async function invoke(id: string): Promise<ToolbarInvokeResult> {
    if (signal.aborted || !visible.has(id) || !enabled(id)) return { status: 'unavailable' };
    const item = items.get(id)!;
    const generation = counter?.generation() ?? 0;
    busy.add(id);
    update();
    try {
      if (signal.aborted) return { status: 'unavailable' };
      const result = await item.run(Object.freeze({ commands, signal, getState: context.getState }));
      if (signal.aborted) return { status: 'unavailable' };
      if (result.status === 'applied') counter?.record(id, generation);
      else if (result.status !== 'noop' && result.status !== 'rejected') return { status: 'failed' };
      return result;
    } catch {
      return { status: 'failed' };
    } finally {
      busy.delete(id);
      update();
    }
  }

  counter?.bind(new Set(items.keys()));
  const unsubscribeEditor = context.subscribe(update);
  const unsubscribeUsage = counter?.subscribe(update);

  function abort(): void {
    controller.abort();
  }

  function dispose(): void {
    if (disposed) return;
    disposed = true;
    abort();
    context.signal.removeEventListener('abort', abort);
    unsubscribeEditor();
    unsubscribeUsage?.();
    listeners.clear();
    busy.clear();
    if (!sharedUsage) usage?.dispose();
    removeRenderer?.();
  }

  try {
    context.signal.addEventListener('abort', abort, { once: true });
    update();
    removeRenderer = render(Object.freeze({
      container: context.container,
      presets,
      signal,
      getSnapshot: () => snapshot,
      subscribe(listener: (snapshot: ToolbarViewSnapshot) => void) {
        const notify = (next: ToolbarViewSnapshot) => listener(next);
        if (!signal.aborted) listeners.add(notify);
        return () => { listeners.delete(notify); };
      },
      invoke,
      resetFrequent: () => { if (!signal.aborted) usage?.reset(); },
      focusEditor: commands.focus,
    }));
    if (typeof removeRenderer !== 'function') throw new TypeError('toolbar renderer must return a disposal function.');
    if (signal.aborted) dispose();
    return dispose;
  } catch (error) {
    dispose();
    throw error;
  }
}
