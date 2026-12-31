// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createFormulaEditor } from '../src/browser';
import type { FormulaEditorPluginContext, FormulaEditorPluginState } from '../src/browser';
import type { FormulaMetrics } from '../src/layout';
import { createPresetPanel } from '../src/toolbar/preset-panel';
import { createApiPresetStorage, createLocalStoragePresetStorage, createPresetController } from '../src/toolbar/presets';
import type { ToolbarPresetMutation, ToolbarPresetSnapshot, ToolbarPresetStorage } from '../src/toolbar/types';

const metrics: FormulaMetrics = {
  measureText: (text, style) => ({ width: text.length * style.fontSize / 2, height: style.fontSize }),
};
const cleanup: (() => void)[] = [];
const add: ToolbarPresetMutation = { type: 'add', draft: { name: '  My formula  ', latex: ' x^2 ' } };
const defaultIds = ['quadratic', 'binomial', 'pythagorean'];

afterEach(() => {
  for (const dispose of cleanup.splice(0).reverse()) dispose();
  document.body.replaceChildren();
  localStorage.clear();
});

function fakeEditor(source = 'p+q') {
  const controller = new AbortController();
  cleanup.push(() => controller.abort());
  const container = document.body.appendChild(document.createElement('div'));
  let state: FormulaEditorPluginState = {
    canRedo: false, canUndo: false, composing: false, mode: 'math', selection: 'caret', hasSingleMathRange: false,
  };
  const listeners = new Set<(state: FormulaEditorPluginState) => void>();
  const context: FormulaEditorPluginContext = {
    container, signal: controller.signal, editor: { getLatex: () => source, metrics },
    commands: {
      insertLatex: vi.fn(() => ({ ok: true, changed: true }) as const),
      insertStructure: () => false, undo: () => false, redo: () => false,
      focus: () => {}, getSelectedMathLatex: () => null,
    },
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
  };
  return {
    context, controller,
    composing(value: boolean) {
      state = { ...state, composing: value };
      for (const notify of listeners) notify(state);
    },
  };
}

function future<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}

describe('formula presets persistence', () => {
  it('loads once on demand, localizes defaults and blocks editor actions during composition', async () => {
    const model = fakeEditor();
    const read = future<unknown>();
    const adapter = { load: vi.fn(() => read.promise), save: vi.fn() };
    const presets = createPresetController(model.context, model.controller.signal, 'zh_CN', adapter);
    const listener = vi.fn();
    presets.subscribe(() => { throw new Error('a view failed'); });
    presets.subscribe(listener);
    expect(presets.getSnapshot()).toMatchObject({ entries: [], persistence: { phase: 'loading' } });
    expect(adapter.load).not.toHaveBeenCalled();
    expect(listener).not.toHaveBeenCalled();
    const first = presets.load();
    expect(presets.load()).toBe(first);
    read.resolve(null);
    await first;
    expect(adapter.load).toHaveBeenCalledOnce();
    expect(adapter.save).not.toHaveBeenCalled();
    expect(listener).toHaveBeenCalledOnce();
    expect(presets.getSnapshot().entries.map(({ id, name }) => [id, name])).toEqual([
      ['quadratic', '二次公式'], ['binomial', '二项式定理'], ['pythagorean', '勾股定理'],
    ]);
    expect(presets.getSnapshot().entries[1].latex).toContain('^n');
    expect(presets.getSnapshot().entries[1].latex).toContain('\\binom{n}{k}');
    expect(presets.captureCurrent()).toBe('p+q');
    model.composing(true);
    expect(presets.captureCurrent()).toBeNull();
    expect(await presets.insert('quadratic')).toEqual({ status: 'unavailable' });
    model.composing(false);
    expect(await presets.insert('quadratic')).toEqual({ status: 'applied' });
    expect(model.context.commands.insertLatex).toHaveBeenCalledWith(presets.getSnapshot().entries[0].latex);
  });

  it('defers the default storage getter and keeps classic insertions usable when access is denied', async () => {
    const model = fakeEditor();
    const denied = vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => {
      throw new DOMException('Storage denied', 'SecurityError');
    });
    try {
      const controller = createPresetController(model.context, model.controller.signal, 'en');
      expect(controller.getSnapshot().entries).toEqual([]);
      expect(denied).not.toHaveBeenCalled();
      await controller.load();
      expect(denied).toHaveBeenCalledOnce();
      expect(controller.getSnapshot().entries.map(({ id }) => id)).toEqual(defaultIds);
      expect(await controller.insert('pythagorean')).toEqual({ status: 'applied' });
      expect(await controller.mutate(add)).toEqual({ status: 'unavailable' });
    } finally {
      denied.mockRestore();
    }
  });

  it('holds the last confirmed snapshot on read failure and distinguishes missing from empty storage', async () => {
    const model = fakeEditor();
    const malformed = {
      version: 1,
      entries: [{ id: 'same', name: 'a', latex: 'x' }, { id: 'same', name: 'b', latex: 'y' }],
    };
    const adapter: ToolbarPresetStorage = {
      load: vi.fn().mockReturnValueOnce({ version: 99, entries: [] })
        .mockReturnValueOnce({ version: 1, entries: [] }).mockReturnValueOnce(malformed),
      save: vi.fn(),
    };
    const presets = createPresetController(model.context, model.controller.signal, 'en', adapter);
    await presets.load();
    expect(presets.getSnapshot().entries.map(({ id }) => id)).toEqual(defaultIds);
    expect(presets.getSnapshot().persistence).toEqual({ phase: 'error', operation: 'load' });
    expect(await presets.insert('quadratic')).toEqual({ status: 'applied' });
    expect(await presets.mutate(add)).toEqual({ status: 'unavailable' });
    await presets.load();
    expect(presets.getSnapshot().entries).toEqual([]);
    await presets.load();
    expect(presets.getSnapshot()).toMatchObject({ entries: [], persistence: { phase: 'error', operation: 'load' } });
    expect(adapter.save).not.toHaveBeenCalled();
  });

  it('validates fields, retries with the same ID and commits edit, delete and restore atomically', async () => {
    const model = fakeEditor();
    const failure = future<void>();
    const writes: ToolbarPresetSnapshot[] = [];
    const storage: ToolbarPresetStorage = {
      load: () => null,
      save(snapshot) {
        writes.push(snapshot);
        if (writes.length === 1) return failure.promise;
      },
    };
    const presets = createPresetController(model.context, model.controller.signal, 'en', storage);
    await presets.load();
    expect(await presets.mutate({ type: 'add', draft: { name: '  ', latex: 'x' } }))
      .toEqual({ status: 'invalid', field: 'name' });
    expect(await presets.mutate({ type: 'add', draft: { name: 'x', latex: '\\frac{' } }))
      .toMatchObject({ status: 'invalid', field: 'latex', diagnostics: [{ position: expect.any(Number) }] });
    const saving = presets.mutate(add);
    expect(presets.getSnapshot().persistence).toEqual({ phase: 'saving' });
    expect(presets.getSnapshot().entries.map(({ id }) => id)).toEqual(defaultIds);
    expect(await presets.mutate(add)).toEqual({ status: 'unavailable' });
    expect(await presets.insert('quadratic')).toEqual({ status: 'applied' });
    failure.reject(new Error('retry'));
    expect(await saving).toEqual({ status: 'failed' });
    expect(presets.getSnapshot().entries.map(({ id }) => id)).toEqual(defaultIds);
    expect(await presets.mutate(add)).toEqual({ status: 'saved' });
    const added = presets.getSnapshot().entries.at(-1)!;
    expect(writes[0]).toEqual(writes[1]);
    expect(added).toMatchObject({ name: 'My formula', latex: ' x^2 ' });
    expect(Object.isFrozen(writes[1])).toBe(true);
    expect(Object.isFrozen(writes[1].entries)).toBe(true);
    expect(Object.isFrozen(added)).toBe(true);
    expect(await presets.mutate({ type: 'edit', id: added.id, draft: { name: 'Duplicate name', latex: 'y' } }))
      .toEqual({ status: 'saved' });
    expect(presets.getSnapshot().entries.at(-1)).toEqual({ id: added.id, name: 'Duplicate name', latex: 'y' });
    expect(await presets.mutate({ type: 'delete', id: added.id })).toEqual({ status: 'saved' });
    expect(presets.getSnapshot().entries.map(({ id }) => id)).toEqual(defaultIds);
    expect(await presets.mutate({ type: 'restore-defaults' })).toEqual({ status: 'saved' });
    expect(writes).toHaveLength(5);
  });

  it('shares local storage revisions across adapters with the same storage and key', async () => {
    const data = new Map<string, string>();
    const access = {
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => { data.set(key, value); },
    };
    const first = fakeEditor();
    const second = fakeEditor();
    const p1 = createPresetController(first.context, first.controller.signal, 'en', createLocalStoragePresetStorage(access));
    const p2 = createPresetController(second.context, second.controller.signal, 'zh_CN', createLocalStoragePresetStorage(access));
    await Promise.all([p1.load(), p2.load()]);
    const saving = p1.mutate(add);
    expect(await p2.mutate(add)).toEqual({ status: 'unavailable' });
    expect(await saving).toEqual({ status: 'saved' });
    expect(await p2.mutate(add)).toEqual({ status: 'conflict' });
    await p2.load();
    expect(p2.getSnapshot().entries[0].name).toBe('Quadratic formula');
    expect(p2.getSnapshot().entries.at(-1)?.name).toBe('My formula');
  });

  it.each([false, true])('ignores an old read after a shared write (rejects: %s)', async (rejects) => {
    const stale = future<unknown>();
    let reads = 0;
    let stored: ToolbarPresetSnapshot | null = null;
    const storage: ToolbarPresetStorage = {
      load: () => ++reads === 2 ? stale.promise : stored,
      save: (next) => { stored = next; },
    };
    const one = fakeEditor();
    const two = fakeEditor();
    const writer = createPresetController(one.context, one.controller.signal, 'en', storage);
    const reader = createPresetController(two.context, two.controller.signal, 'en', storage);
    await writer.load();
    const loading = reader.load();
    await vi.waitFor(() => expect(reads).toBe(2));
    expect(await writer.mutate(add)).toEqual({ status: 'saved' });
    if (rejects) stale.reject(new Error('stale read failed'));
    else stale.resolve(null);
    await loading;
    expect(reads).toBe(3);
    expect(reader.getSnapshot().entries.at(-1)?.name).toBe('My formula');
  });

  it('lets submitted writes settle after disposal and makes a new mount wait for that write', async () => {
    const pending = future<void>();
    let stored: ToolbarPresetSnapshot | null = null;
    const adapter = {
      load: vi.fn(() => stored),
      save: vi.fn(async (next: ToolbarPresetSnapshot) => { await pending.promise; stored = next; }),
    };
    const one = fakeEditor();
    const two = fakeEditor();
    const writer = createPresetController(one.context, one.controller.signal, 'en', adapter);
    const reader = createPresetController(two.context, two.controller.signal, 'en', adapter);
    await writer.load();
    const listener = vi.fn();
    writer.subscribe(listener);
    const saving = writer.mutate(add);
    one.controller.abort();
    const loading = reader.load();
    expect(adapter.load).toHaveBeenCalledOnce();
    pending.resolve();
    expect(await saving).toEqual({ status: 'saved' });
    await loading;
    expect(listener).toHaveBeenCalledOnce();
    expect(adapter.load).toHaveBeenCalledTimes(2);
    expect(reader.getSnapshot().entries.at(-1)?.name).toBe('My formula');
  });

  it('aborts the read and stops publications even when a storage adapter ignores abort', async () => {
    const pending = future<unknown>();
    const adapter = { load: vi.fn(() => pending.promise), save: vi.fn() };
    const model = fakeEditor();
    const presets = createPresetController(model.context, model.controller.signal, 'en', adapter);
    const listener = vi.fn();
    presets.subscribe(listener);
    const loading = presets.load();
    await vi.waitFor(() => expect(adapter.load).toHaveBeenCalledWith(model.controller.signal));
    model.controller.abort();
    await loading;
    pending.resolve(null);
    await Promise.resolve();
    expect(listener).not.toHaveBeenCalled();
    expect(presets.getSnapshot().entries).toEqual([]);
  });

  it('uses GET and PUT with the specified HTTP statuses, JSON and cancellation semantics', async () => {
    const model = fakeEditor();
    const transport = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(new Response('', { status: 404 }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(Response.json({ version: 1, entries: [] }))
      .mockResolvedValueOnce(new Response('', { status: 500 }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(new Response('', { status: 409 }));
    const url = new URL('https://example.test/presets');
    const storage = createApiPresetStorage({ url, request: transport });
    const snapshot = { version: 1, entries: [] } as const;
    expect(await storage.load(model.controller.signal)).toBeNull();
    expect(await storage.load(model.controller.signal)).toBeNull();
    expect(await storage.load(model.controller.signal)).toEqual(snapshot);
    await expect(storage.load(model.controller.signal)).rejects.toThrow('Unable to load');
    await storage.save(snapshot);
    await expect(storage.save(snapshot)).rejects.toThrow('Unable to save');
    expect(transport.mock.calls[0]).toEqual([url, { method: 'GET', signal: model.controller.signal }]);
    expect(transport.mock.calls[4]).toEqual([url, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(snapshot),
    }]);
  });
});

describe('formula preset panel', () => {
  it('keeps a draft across closed panels and releases preview SVGs with the panel', async () => {
    const model = fakeEditor('p+q');
    const controller = createPresetController(model.context, model.controller.signal, 'en', {
      load: () => null, save: () => {},
    });
    await controller.load();
    const applied = vi.fn();
    const panel = createPresetPanel(document, controller, 'en', model.context.editor, applied);
    const first = panel.mount();
    cleanup.push(first.dispose);
    document.body.append(first.element);
    expect(first.element.querySelectorAll('[data-fx-preset-preview] svg')).toHaveLength(3);
    first.focus();
    expect(document.activeElement?.getAttribute('aria-label')).toBe('Quadratic formula');
    const button = (root: HTMLElement, label: string) =>
      [...root.querySelectorAll('button')].find((control) =>
        (control.getAttribute('aria-label') ?? control.textContent) === label)!;
    button(first.element, 'Add preset').click();
    expect(document.activeElement).toBe(first.element.querySelector('input'));
    button(first.element, 'Use current formula').click();
    expect(first.element.querySelector('textarea')?.value).toBe('p+q');
    first.dispose();
    expect(first.element.querySelectorAll('[data-fx-preset-preview] svg')).toHaveLength(0);
    const second = panel.mount();
    cleanup.push(second.dispose);
    document.body.append(second.element);
    expect(second.element.querySelector('textarea')?.value).toBe('p+q');
    button(second.element, 'Save preset').click();
    await vi.waitFor(() => expect(second.element.querySelector('input')?.getAttribute('aria-invalid')).toBe('true'));
    const name = second.element.querySelector('input')!;
    expect(document.activeElement).toBe(name);
    name.value = '<saved formula>';
    name.dispatchEvent(new Event('input', { bubbles: true }));
    button(second.element, 'Save preset').click();
    await vi.waitFor(() => expect(button(second.element, '<saved formula>')).toBeDefined());
    expect(document.activeElement).toBe(button(second.element, '<saved formula>'));
    button(second.element, '<saved formula>').click();
    await vi.waitFor(() => expect(applied).toHaveBeenCalledOnce());
    expect(model.context.commands.insertLatex).toHaveBeenCalledWith('p+q');
  });

  it('provides real read-only plug-in data and stops reading after editor destruction', () => {
    const host = document.body.appendChild(document.createElement('div'));
    let context!: FormulaEditorPluginContext;
    const editor = createFormulaEditor({ el: host, metrics, plugins: [{
      id: 'preset-read-check', mount(payload) { context = payload; return () => {}; },
    }] });
    cleanup.push(editor.destroy);
    expect(editor.loadLatex('a+b')).toEqual({ ok: true });
    expect(context.editor?.getLatex()).toBe('a+b');
    expect(context.editor?.metrics).toBe(metrics);
    expect(Object.isFrozen(context.editor)).toBe(true);
    editor.destroy();
    expect(context.editor?.getLatex()).toBe('');
  });
});
