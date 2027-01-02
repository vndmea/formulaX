// @vitest-environment jsdom
import { writeFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createFormulaEditor } from '../src/browser';
import { builtins, itemKinds } from '../src/toolbar/catalog';
import type { FormulaEditorHandle } from '../src/browser';
import { createToolbar, createLocalStorageUsageStorage, createToolbarUsage } from '../src/toolbar';
import type {
  ToolbarActionContext, ToolbarItem, ToolbarOptions, ToolbarRendererContext, ToolbarUsage, ToolbarUsageSnapshot, ToolbarViewGroup, ToolbarViewItem, ToolbarViewPalette,
} from '../src/toolbar';

const cleanup: (() => void)[] = [];

afterEach(() => {
  for (const dispose of cleanup.splice(0).reverse()) dispose();
  document.body.replaceChildren();
});

function mount(options: ToolbarOptions = {}, usage?: ToolbarUsage): {
  ui: ToolbarRendererContext;
  editor: FormulaEditorHandle;
  host: HTMLElement;
} {
  const host = document.body.appendChild(document.createElement('div'));
  let ui!: ToolbarRendererContext;
  const editor = createFormulaEditor({
    el: host,
    plugins: [createToolbar({ ...options, render: (context) => { ui = context; return () => {}; } }, { usage })],
  });
  cleanup.push(editor.destroy);
  return { ui, editor, host };
}

function children(ui: ToolbarRendererContext, id: string): string[] {
  function flatten(child: ToolbarViewItem | ToolbarViewGroup | ToolbarViewPalette): string[] {
    if (!('children' in child)) return [child.id];
    return child.children.flatMap(flatten);
  }
  return ui.getSnapshot().sections.find((section) => section.id === id)?.children.flatMap(flatten) ?? [];
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<T>((pass, fail) => { resolve = pass; reject = fail; });
  return { promise, resolve, reject };
}

async function tick(): Promise<void> {
  await Promise.resolve();
  await Promise.resolve();
}

const items: ToolbarItem[] = ['demo.a', 'demo.b', 'demo.c'].map((id) => ({
  id, kind: 'tools', label: id, run: () => ({ status: 'applied' }),
}));
const fixture: ToolbarOptions = {
  register: items,
  layout: [{ id: 'frequent' }, { id: 'tools', children: items.map(({ id }) => ({ type: 'item' as const, id })) }],
  frequent: { seed: ['demo.c'] },
};

function entry(id: string, count: number, lastUsed: number) {
  return { id, count, lastUsed };
}

describe('toolbar registration and controlled actions', () => {
  it('uses one complete layout by default and accepts the legacy standard name', () => {
    const undef = mount();
    const standard = mount({ preset: 'standard' });
    const full = mount({ preset: 'full', exclude: ['s.times'], register: [{
      id: 'demo.symbol', kind: 'symbols', label: 'Custom symbol', run: () => ({ status: 'applied' }),
    }] });
    const ids = (ui: ToolbarRendererContext) => ['templates', 'symbols', 'tools'].flatMap((id) => children(ui, id));
    const defaults = ids(undef.ui);
    expect(ids(standard.ui)).toEqual(defaults);
    expect(new Set(defaults).size).toBe(defaults.length);
    expect(defaults.length).toBeGreaterThan(526);
    expect(undef.ui.getSnapshot().sections.map(({ id }) => id)).toEqual(['templates', 'symbols', 'tools']);
    expect(children(undef.ui, 'tools')).toEqual([
      'u.undo', 'u.redo', 'u.bold', 'u.italic', 'u.roman', 'u.sans', 'u.mono', 'u.mathbb', 'u.mathcal',
    ]);
    expect(full.ui.getSnapshot().symbolPicker?.quickIds[0]).toBeNull();
    const quick = undef.ui.getSnapshot().symbolPicker?.quickIds;
    expect(quick).toHaveLength(36);
    expect(new Set(quick).size).toBe(36);
    expect(quick).not.toContain(null);
    expect(standard.ui.getSnapshot().symbolPicker?.quickIds).toEqual(quick);
    expect(full.ui.getSnapshot().symbolPicker?.tabs.at(-1)).toMatchObject({ id: 'custom', ids: ['demo.symbol'] });
    expect(full.ui.getSnapshot().symbolPicker?.tabs.flatMap(({ ids }) => ids).sort()).toEqual(children(full.ui, 'symbols').sort());
    expect(full.ui.presets).toBeUndefined();
  });

  it('keeps the old shorthand for an explicit layout, and permits opting into presets', () => {
    const standard = mount({ layout: [{ id: 'tools' }] });
    const full = mount({ preset: 'full', layout: [{ id: 'tools' }], presets: {} });
    expect(children(standard.ui, 'tools')).toContain('u.large');
    expect(children(standard.ui, 'tools')).toContain('u.green');
    expect(children(standard.ui, 'tools')).not.toContain('u.mono');
    expect(children(full.ui, 'tools')).toContain('u.mono');
    expect(full.ui.getSnapshot().symbolPicker).toBeUndefined();
    expect(full.ui.presets?.getSnapshot().persistence.phase).toBe('loading');
  });


  it('supports relocation, localization, override, exclusion and registration without storage', async () => {
    const storage = { load: vi.fn(), save: vi.fn() };
    const { editor, ui } = mount({
      locale: 'zh_CN',
      register: [{
        id: 'demo.custom', kind: 'tools', label: '自定义动作',
        run: ({ commands }) => commands.insertLatex('z').ok ? { status: 'applied' } : { status: 'rejected' },
      }],
      frequent: { storage },
      exclude: ['t.fraction'],
      overrides: { 's.pi': { label: '自定义圆周率' } },
      layout: [{
        id: 'templates',
        children: [{ type: 'item', id: 'demo.custom' }, { type: 'group', id: 'g.mix', children: [
          { type: 'item', id: 's.pi' }, { type: 'item', id: 't.fraction' },
        ] }],
      }],
    });
    expect(children(ui, 'templates')).toEqual(['demo.custom', 's.pi']);
    const group = ui.getSnapshot().sections[0].children[1];
    expect('children' in group && group.children[0].label).toBe('自定义圆周率');
    expect(await ui.invoke('t.fraction')).toEqual({ status: 'unavailable' });
    expect(await ui.invoke('s.pi')).toEqual({ status: 'applied' });
    expect(await ui.invoke('demo.custom')).toEqual({ status: 'applied' });
    expect(editor.getLatex()).toBe('\\pi z');
    ui.resetFrequent();
    expect(storage.load).not.toHaveBeenCalled();
    expect(storage.save).not.toHaveBeenCalled();
  });

  it('validates before mount and supports an explicit frequent-only whitelist', async () => {
    const storage = { load: vi.fn(), save: vi.fn() };
    expect(() => createToolbar({
      frequent: { storage },
      layout: [{ id: 'tools', children: [{ type: 'item', id: 'invalid' }] }],
      exclude: ['u.redo'],
    })).toThrow('layout[0].children[0].id: unknown action invalid');
    expect(() => createToolbar({ layout: [{ id: 'frequent' }, { id: 'frequent' }] })).toThrow('duplicate section');
    expect(() => createToolbar({ frequent: { seed: ['s.pi', 's.pi'] } })).toThrow('duplicate seed');
    expect(() => createToolbar({ overrides: { 's.pi': { run: () => {} } } } as ToolbarOptions)).toThrow('cannot override run');
    expect(storage.load).not.toHaveBeenCalled();

    const { ui } = mount({
      layout: [{ id: 'frequent', ids: ['s.pi', 't.fraction'], kinds: ['symbols'] }],
    });
    expect(children(ui, 'frequent')).toEqual(['s.pi']);
    expect(await ui.invoke('s.pi')).toEqual({ status: 'applied' });
    expect(await ui.invoke('t.fraction')).toEqual({ status: 'unavailable' });
  });
});

it('audits every built-in action on a fresh formula', async () => {
  const actions = builtins('en');
  const { ui, editor } = mount({
    layout: itemKinds.map(id => ({
      id, children: actions.filter(item => item.kind === id).map(item => ({ type: 'item', id: item.id })),
    })),
  });
  const contextual = new Set(['u.insert-row', 'u.delete-row', 'u.insert-column', 'u.delete-column']);
  const results = [];
  const failures: string[] = [];

  for (const { id, label } of actions) {
    editor.loadLatex('');
    const before = editor.getSelection();
    const { status } = await ui.invoke(id);
    const latex = editor.getLatex();
    const selection = editor.getSelection();
    const caret = selection?.rowId === before?.rowId ? 'root' : 'slot';
    const expected = id === 'u.undo' || id === 'u.redo' ? 'unavailable' : contextual.has(id) ? 'noop' : 'applied';
    if (status !== expected || (status === 'applied' && !latex)) failures.push(id + ': ' + status);
    if ((id === 't.sup' || id === 't.sub' || (id.startsWith('u.') && expected === 'applied')) && caret !== 'slot') {
      failures.push(id + ': caret stayed in root');
    }
    results.push({ id, label, status, latex, caret, offset: selection?.offset });
  }

  const report = process.env.FORMULAX_TOOLBAR_AUDIT;
  if (report) writeFileSync(report, JSON.stringify(results, null, 2) + '\n');
  expect(failures).toEqual([]);
}, 30_000);

describe('toolbar usage', () => {
  it('merges pending local actions with validated historical counts and ranks with seed fallback', async () => {
    const load = deferred<unknown>();
    const save = vi.fn();
    const { ui } = mount({ ...fixture, frequent: { ...fixture.frequent, storage: { load: () => load.promise, save } } });
    expect(children(ui, 'frequent')).toEqual(['demo.c']);
    await ui.invoke('demo.b');
    await ui.invoke('demo.a');
    expect(children(ui, 'frequent')).toEqual(['demo.a', 'demo.b', 'demo.c']);
    expect(save).not.toHaveBeenCalled();
    load.resolve({ version: 1, entries: [
      entry('demo.a', 2, 1), entry('demo.b', 2, 2), entry('demo.b', 99, 0), entry('demo.unknown', 200, 999),
    ] });
    await tick();
    const snapshot: ToolbarUsageSnapshot = save.mock.calls[0][0];
    expect(Object.isFrozen(snapshot.entries)).toBe(true);
    expect(snapshot.entries).toEqual([entry('demo.a', 3, 4), entry('demo.b', 3, 3)]);
    expect(children(ui, 'frequent')).toEqual(['demo.a', 'demo.b', 'demo.c']);
  });

  it('discards old load and action on reset, then serializes the latest snapshot', async () => {
    const load = deferred<unknown>();
    const firstSave = deferred<void>();
    const oldAction = deferred<{ status: 'applied' }>();
    const save = vi.fn().mockReturnValueOnce(firstSave.promise);
    const register = [{ ...items[0], run: () => oldAction.promise }, items[1], items[2]];
    const { ui } = mount({ ...fixture, register, frequent: { ...fixture.frequent, storage: { load: () => load.promise, save } } });
    const pending = ui.invoke('demo.a');
    expect(await ui.invoke('demo.a')).toEqual({ status: 'unavailable' });
    ui.resetFrequent();
    expect(save).toHaveBeenCalledExactlyOnceWith({ version: 1, entries: [] });
    oldAction.resolve({ status: 'applied' });
    load.resolve({ version: 1, entries: [entry('demo.a', 9, 9)] });
    await pending;
    await ui.invoke('demo.b');
    await ui.invoke('demo.b');
    expect(children(ui, 'frequent')).toEqual(['demo.b', 'demo.c']);
    expect(save).toHaveBeenCalledTimes(1);
    firstSave.resolve(undefined);
    await tick();
    expect(save).toHaveBeenLastCalledWith({ version: 1, entries: [entry('demo.b', 2, 2)] });
  });

  it('drops late actions from old bindings and preserves shared memory across editor mounts', async () => {
    const usage = createToolbarUsage();
    const pendingAction = deferred<void>();
    let staleInsert: unknown;
    const config = {
      ...fixture,
      register: [{
        ...items[0],
        run: async ({ commands }: ToolbarActionContext) => {
          await pendingAction.promise;
          staleInsert = commands.insertLatex('x');
          return { status: 'applied' as const };
        },
      }, items[1], items[2]],
    };
    const first = mount(config, usage);
    await first.ui.invoke('demo.b');
    const pending = first.ui.invoke('demo.a');
    first.editor.destroy();
    const second = mount(config, usage);
    pendingAction.resolve(undefined);
    expect(await pending).toEqual({ status: 'unavailable' });
    expect(staleInsert).toEqual({ ok: false, reason: 'disposed' });
    expect(children(second.ui, 'frequent')).toEqual(['demo.b', 'demo.c']);
    usage.dispose();
  });

  it('degrades to memory on failures and leaves unmerged historical storage alone on disposal', async () => {
    const load = deferred<unknown>();
    const save = vi.fn();
    const usage = createToolbarUsage({ storage: { load: () => load.promise, save } });
    const { ui, editor } = mount(fixture, usage);
    await ui.invoke('demo.b');
    editor.destroy();
    usage.dispose();
    load.resolve({ version: 1, entries: [] });
    await tick();
    expect(save).not.toHaveBeenCalled();

    const brokenSave = vi.fn().mockRejectedValue(new Error('unavailable'));
    const broken = mount({ ...fixture, frequent: { storage: { load: () => ({ version: 1, entries: [] }), save: brokenSave } } });
    await tick();
    await broken.ui.invoke('demo.b');
    await broken.ui.invoke('demo.a');
    expect(brokenSave).toHaveBeenCalledTimes(1);
    expect(children(broken.ui, 'frequent')).toEqual(['demo.a', 'demo.b']);
  });

  it('lazily stores per-scope counts, reports action failures and removes the busy flag', async () => {
    const entries = new Map<string, string>();
    const getStorage = vi.fn(() => ({
      getItem: (key: string) => entries.get(key) ?? null,
      setItem: (key: string, value: string) => { entries.set(key, value); },
    }));
    const a = createLocalStorageUsageStorage('test.a', getStorage);
    const b = createLocalStorageUsageStorage('test.b', getStorage);
    expect(getStorage).not.toHaveBeenCalled();
    const register = [items[0], items[1], {
      ...items[2],
      run: async () => { throw new Error('action failure'); },
    }];
    const toolbar = mount({ ...fixture, register, frequent: { storage: a } });
    await tick();
    expect(await toolbar.ui.invoke('demo.c')).toEqual({ status: 'failed' });
    const child = toolbar.ui.getSnapshot().sections.find(({ id }) => id === 'tools')!.children[2] as ToolbarViewItem;
    expect(child.busy).toBe(false);
    expect(entries.size).toBe(0);
    await toolbar.ui.invoke('demo.b');
    expect(entries.has('formulax:toolbar:usage:v1:test.a')).toBe(true);
    expect(await b.load()).toEqual({ version: 1, entries: [] });
  });
});
